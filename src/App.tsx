import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { DashboardData } from "./types";

// ── Helpers ─────────────────────────────────────────────────────────────────

function fmt(n: number): string {
  if (n >= 1e6) return (n / 1e6).toFixed(1) + "M";
  if (n >= 1e3) return (n / 1e3).toFixed(1) + "K";
  return String(n);
}

function timeAgo(iso: string | null): string {
  if (!iso) return "-";
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}

function statusColor(pct: number): string {
  if (pct < 50) return "oklch(0.75 0.16 150)";
  if (pct < 80) return "oklch(0.8 0.15 85)";
  return "oklch(0.63 0.24 27)";
}

// ── Gauge math ──────────────────────────────────────────────────────────────

interface GaugeCfg {
  min: number;
  max: number;
  minor: number;
  label: number;
  redline: number;
}

interface GaugeGeo {
  outer: number;
  major: number;
  minor: number;
  labelR: number;
}

interface Tick {
  transform: string;
  w: number;
  h: number;
  color: string;
}

interface Label {
  transform: string;
  text: string;
}

interface GaugeData {
  ticks: Tick[];
  labels: Label[];
  needleTransform: string;
  arcBg: string;
}

function buildTicks(cfg: GaugeCfg, geo: GaugeGeo) {
  const steps = Math.round((cfg.max - cfg.min) / cfg.minor);
  const ticks: Tick[] = [];
  const labels: Label[] = [];
  for (let i = 0; i <= steps; i++) {
    const v = cfg.min + i * cfg.minor;
    const angle = -135 + ((v - cfg.min) / (cfg.max - cfg.min)) * 270;
    const isMajor = Math.round(v - cfg.min) % cfg.label === 0;
    const len = isMajor ? geo.major : geo.minor;
    const w = isMajor ? 3 : 1.6;
    const hot = v >= cfg.redline;
    ticks.push({
      transform: `translate(-50%,-50%) rotate(${angle}deg) translateY(-${geo.outer - len / 2}px)`,
      w,
      h: len,
      color: hot ? "var(--hot)" : "var(--mark)",
    });
    if (isMajor) {
      labels.push({
        transform: `translate(-50%,-50%) rotate(${angle}deg) translateY(-${geo.labelR}px) rotate(${-angle}deg)`,
        text: String(v),
      });
    }
  }
  return { ticks, labels };
}

function buildGauge(cfg: GaugeCfg, value: number, geo: GaugeGeo, color: string): GaugeData {
  const frac = Math.max(0, Math.min(1, (value - cfg.min) / (cfg.max - cfg.min)));
  const angle = -135 + frac * 270;
  const { ticks, labels } = buildTicks(cfg, geo);
  const fill = (frac * 0.75).toFixed(4);
  const arcBg = `conic-gradient(from 225deg, ${color} 0turn, ${color} ${fill}turn, rgba(255,255,255,0.05) ${fill}turn, rgba(255,255,255,0.05) 0.75turn, transparent 0.75turn)`;
  return { ticks, labels, needleTransform: `translate(-50%,-100%) rotate(${angle}deg)`, arcBg };
}

function screwPositions(count: number, radius: number) {
  return Array.from({ length: count }, (_, i) => {
    const ang = (i / count) * 360;
    return `translate(-50%,-50%) rotate(${ang}deg) translateY(-${radius}px)`;
  });
}

const BIG_GEO: GaugeGeo = { outer: 150, major: 16, minor: 9, labelR: 118 };
const SMALL_GEO: GaugeGeo = { outer: 78, major: 12, minor: 7, labelR: 58 };
const SESS_CFG: GaugeCfg = { min: 0, max: 12, minor: 1, label: 2, redline: 10 };
const CTX_CFG: GaugeCfg = { min: 0, max: 200, minor: 10, label: 20, redline: 160 };
const TURNS_CFG: GaugeCfg = { min: 0, max: 250, minor: 25, label: 50, redline: 200 };
const OUT_CFG: GaugeCfg = { min: 0, max: 300, minor: 25, label: 100, redline: 250 };
const SCREWS_BIG = screwPositions(12, 168);
const SCREWS_SMALL = screwPositions(9, 88);

// ── Gauge Components ────────────────────────────────────────────────────────

function BigGauge({
  gauge,
  flickDur,
  leatherLeft,
  scriptLabel,
  unitLabel,
  digitalValue,
  digitalSub,
}: {
  gauge: GaugeData;
  flickDur: string;
  leatherLeft: string;
  scriptLabel: string;
  unitLabel: string;
  digitalValue: string;
  digitalSub?: React.ReactNode;
}) {
  return (
    <>
      {/* Outer bezel */}
      <div style={{ position: "absolute", inset: 0, borderRadius: "50%", background: "conic-gradient(from 205deg,#33333a,#0b0b0d,#43434a,#111114,#2b2b31,#0b0b0d,#33333a)", boxShadow: "0 22px 44px -14px rgba(0,0,0,.85), inset 0 2px 4px rgba(255,255,255,.28), inset 0 -8px 20px rgba(0,0,0,.7)" }} />
      {/* Inner bezel */}
      <div style={{ position: "absolute", inset: 11, borderRadius: "50%", background: "conic-gradient(from 30deg,#1a1a1e,#4a4a52,#141418,#3a3a42,#1a1a1e)", boxShadow: "inset 0 2px 3px rgba(255,255,255,.22), inset 0 -3px 6px rgba(0,0,0,.6)" }} />
      {/* Screws */}
      {SCREWS_BIG.map((t, i) => (
        <div key={i} style={{ position: "absolute", left: "50%", top: "50%", width: 9, height: 9, borderRadius: "50%", background: "radial-gradient(circle at 40% 35%,#e6e6e6,#7a7a80 55%,#1d1d21)", boxShadow: "inset 0 -1px 1px rgba(0,0,0,.6),0 1px 1px rgba(0,0,0,.5)", transform: t }} />
      ))}
      {/* Dial face */}
      <div style={{ position: "absolute", inset: 26, borderRadius: "50%", background: "radial-gradient(circle at 50% 34%, oklch(0.56 0.22 26/.98), oklch(0.34 0.19 24/.98) 54%, oklch(0.11 0.07 20) 100%)", boxShadow: "inset 0 0 40px rgba(255,70,40,.35), inset 0 0 90px rgba(0,0,0,.65), 0 0 30px rgba(255,60,30,.14)", animation: `flick ${flickDur} infinite`, overflow: "hidden" }}>
        {/* Leather texture */}
        <div style={{ position: "absolute", left: leatherLeft, top: "40%", transform: "translate(-50%,-50%)", width: 118, height: 76, opacity: 0.4, backgroundImage: "radial-gradient(circle,rgba(0,0,0,.8) 2.4px,transparent 3px)", backgroundSize: "19px 19px", borderRadius: "50%", WebkitMask: "radial-gradient(circle,#000 60%,transparent 72%)", mask: "radial-gradient(circle,#000 60%,transparent 72%)" }} />
        {/* Top sheen */}
        <div style={{ position: "absolute", inset: 0, borderRadius: "50%", background: "radial-gradient(120% 60% at 50% 6%, rgba(255,255,255,.16), transparent 42%)" }} />
      </div>
      {/* Value arc */}
      <div style={{ position: "absolute", inset: 0, borderRadius: "50%", background: gauge.arcBg, WebkitMask: "radial-gradient(circle, transparent 0 127px, #000 128px 137px, transparent 138px)", mask: "radial-gradient(circle, transparent 0 127px, #000 128px 137px, transparent 138px)", filter: "drop-shadow(0 0 5px rgba(255,120,80,.5))" }} />
      {/* Ticks */}
      {gauge.ticks.map((t, i) => (
        <div key={i} style={{ position: "absolute", left: "50%", top: "50%", borderRadius: 2, boxShadow: "0 0 6px rgba(255,120,80,.55)", width: t.w, height: t.h, background: t.color, transform: t.transform }} />
      ))}
      {/* Labels */}
      {gauge.labels.map((l, i) => (
        <div key={i} style={{ position: "absolute", left: "50%", top: "50%", fontFamily: "'Rajdhani',sans-serif", fontWeight: 600, fontSize: 19, color: "var(--mark)", textShadow: "0 0 8px rgba(255,90,50,.6)", transform: l.transform }}>{l.text}</div>
      ))}
      {/* Script label */}
      <div style={{ position: "absolute", left: 0, right: 0, top: "25%", textAlign: "center", fontFamily: "'Parisienne',cursive", fontSize: 26, color: "rgba(255,224,214,.82)", textShadow: "0 0 10px rgba(255,80,50,.5)" }}>{scriptLabel}</div>
      {/* Unit caption */}
      <div style={{ position: "absolute", left: 0, right: 0, top: "58%", textAlign: "center", fontFamily: "'Cinzel',serif", fontSize: 9, letterSpacing: 4, color: "rgba(255,210,200,.55)" }}>{unitLabel}</div>
      {/* Digital window */}
      <div style={{ position: "absolute", left: "50%", top: "75%", transform: "translate(-50%,-50%)", textAlign: "center" }}>
        <div style={{ fontFamily: "'JetBrains Mono',monospace", fontWeight: 500, fontSize: 22, lineHeight: 1, color: "rgba(255,240,230,.9)", textShadow: "0 0 10px rgba(255,90,50,.5)", letterSpacing: 1 }}>{digitalValue}</div>
        {digitalSub}
      </div>
      {/* Needle */}
      <div style={{ position: "absolute", left: "50%", top: "50%", width: 5, height: 126, transformOrigin: "50% 100%", borderRadius: "3px 3px 1px 1px", background: "linear-gradient(90deg,#4a4a4f,#f2f2f2 46%,#fff 50%,#c6c6c6 54%,#3f3f44)", boxShadow: "0 0 12px rgba(255,120,80,.4)", transform: gauge.needleTransform, transition: "transform 1.3s cubic-bezier(.2,1,.32,1)" }} />
      {/* Hub */}
      <div style={{ position: "absolute", left: "50%", top: "50%", width: 40, height: 40, borderRadius: "50%", transform: "translate(-50%,-50%)", background: "radial-gradient(circle at 40% 34%,#efefef,#8c8c92 46%,#26262b 100%)", boxShadow: "0 3px 7px rgba(0,0,0,.65),inset 0 1px 2px rgba(255,255,255,.6)" }} />
      <div style={{ position: "absolute", left: "50%", top: "50%", width: 8, height: 8, borderRadius: "50%", transform: "translate(-50%,-50%)", background: "radial-gradient(circle at 40% 35%,#fff,#555)" }} />
    </>
  );
}

function SmallGauge({
  gauge,
  flickDur,
  unitLabel,
  digitalValue,
}: {
  gauge: GaugeData;
  flickDur: string;
  unitLabel: string;
  digitalValue: string;
}) {
  return (
    <>
      <div style={{ position: "absolute", inset: 0, borderRadius: "50%", background: "conic-gradient(from 205deg,#33333a,#0b0b0d,#43434a,#111114,#2b2b31,#0b0b0d,#33333a)", boxShadow: "0 16px 30px -12px rgba(0,0,0,.85), inset 0 2px 3px rgba(255,255,255,.25), inset 0 -6px 14px rgba(0,0,0,.7)" }} />
      {SCREWS_SMALL.map((t, i) => (
        <div key={i} style={{ position: "absolute", left: "50%", top: "50%", width: 7, height: 7, borderRadius: "50%", background: "radial-gradient(circle at 40% 35%,#e6e6e6,#7a7a80 55%,#1d1d21)", boxShadow: "inset 0 -1px 1px rgba(0,0,0,.6)", transform: t }} />
      ))}
      <div style={{ position: "absolute", inset: 16, borderRadius: "50%", background: "radial-gradient(circle at 50% 34%, oklch(0.56 0.22 26/.98), oklch(0.33 0.19 24/.98) 54%, oklch(0.1 0.06 20) 100%)", boxShadow: "inset 0 0 24px rgba(255,70,40,.35), inset 0 0 50px rgba(0,0,0,.65)", animation: `flick ${flickDur} infinite`, overflow: "hidden" }}>
        <div style={{ position: "absolute", inset: 0, borderRadius: "50%", background: "radial-gradient(120% 60% at 50% 6%, rgba(255,255,255,.15), transparent 42%)" }} />
      </div>
      <div style={{ position: "absolute", inset: 0, borderRadius: "50%", background: gauge.arcBg, WebkitMask: "radial-gradient(circle, transparent 0 68px, #000 69px 76px, transparent 77px)", mask: "radial-gradient(circle, transparent 0 68px, #000 69px 76px, transparent 77px)", filter: "drop-shadow(0 0 4px rgba(255,120,80,.5))" }} />
      {gauge.ticks.map((t, i) => (
        <div key={i} style={{ position: "absolute", left: "50%", top: "50%", borderRadius: 2, width: t.w, height: t.h, background: t.color, boxShadow: "0 0 4px rgba(255,120,80,.5)", transform: t.transform }} />
      ))}
      {gauge.labels.map((l, i) => (
        <div key={i} style={{ position: "absolute", left: "50%", top: "50%", fontFamily: "'Rajdhani',sans-serif", fontWeight: 600, fontSize: 12, color: "var(--mark)", textShadow: "0 0 6px rgba(255,90,50,.5)", transform: l.transform }}>{l.text}</div>
      ))}
      <div style={{ position: "absolute", left: 0, right: 0, top: "30%", textAlign: "center", fontFamily: "'Cinzel',serif", fontSize: 8, letterSpacing: 3, color: "rgba(255,210,200,.55)" }}>{unitLabel}</div>
      <div style={{ position: "absolute", left: "50%", top: "74%", transform: "translate(-50%,-50%)", textAlign: "center" }}>
        <div style={{ fontFamily: "'JetBrains Mono',monospace", fontWeight: 500, fontSize: 14, lineHeight: 1, color: "rgba(255,240,230,.9)", textShadow: "0 0 8px rgba(255,90,50,.5)", letterSpacing: 1 }}>{digitalValue}</div>
      </div>
      <div style={{ position: "absolute", left: "50%", top: "50%", width: 4, height: 66, transformOrigin: "50% 100%", borderRadius: 2, background: "linear-gradient(90deg,#4a4a4f,#f2f2f2 46%,#fff 50%,#c6c6c6 54%,#3f3f44)", boxShadow: "0 0 8px rgba(255,120,80,.4)", transform: gauge.needleTransform, transition: "transform 1.2s cubic-bezier(.2,1,.32,1)" }} />
      <div style={{ position: "absolute", left: "50%", top: "50%", width: 26, height: 26, borderRadius: "50%", transform: "translate(-50%,-50%)", background: "radial-gradient(circle at 40% 34%,#efefef,#8c8c92 46%,#26262b 100%)", boxShadow: "0 2px 5px rgba(0,0,0,.65),inset 0 1px 2px rgba(255,255,255,.6)" }} />
    </>
  );
}

// ── Main App ────────────────────────────────────────────────────────────────

export default function App() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  async function refresh() {
    try {
      const d = await invoke<DashboardData>("get_dashboard");
      setData(d);
      if (!selectedId && d.sessions.length > 0) {
        setSelectedId(d.sessions[0].session_id);
      }
      setError(null);
    } catch (e) {
      setError(String(e));
    }
  }

  useEffect(() => {
    refresh();
    const t = setTimeout(() => setReady(true), 160);
    const interval = setInterval(refresh, 5000);
    const unlisten = listen("usage-updated", () => refresh());
    return () => {
      clearTimeout(t);
      clearInterval(interval);
      unlisten.then((f) => f());
    };
  }, []);

  const sessions = (data?.sessions ?? []).filter((s) => s.is_active);
  const sel = sessions.find((s) => s.session_id === selectedId) ?? sessions[0] ?? null;

  const pct = sel ? Math.round((sel.context_tokens / 200000) * 100) : 0;
  const ctxColor = statusColor(pct);

  const sessGauge = useMemo(
    () => buildGauge(SESS_CFG, ready ? sessions.length : 0, BIG_GEO, "oklch(0.7 0.2 40)"),
    [ready, sessions.length],
  );
  const ctxGauge = useMemo(
    () => buildGauge(CTX_CFG, ready && sel ? sel.context_tokens / 1000 : 0, BIG_GEO, ctxColor),
    [ready, sel?.context_tokens, ctxColor],
  );
  const turnsGauge = useMemo(
    () => buildGauge(TURNS_CFG, ready && sel ? sel.turn_count : 0, SMALL_GEO, "oklch(0.63 0.2 30)"),
    [ready, sel?.turn_count],
  );
  const outGauge = useMemo(
    () => buildGauge(OUT_CFG, ready && sel ? sel.total_output_tokens / 1000 : 0, SMALL_GEO, "oklch(0.63 0.2 30)"),
    [ready, sel?.total_output_tokens],
  );

  if (error) {
    return (
      <div style={{ padding: 40, fontFamily: "'Rajdhani',sans-serif", color: "#e9e4df" }}>
        <h1 style={{ color: "var(--r)" }}>Error</h1>
        <pre style={{ fontSize: 14, color: "#8a8480" }}>{error}</pre>
      </div>
    );
  }

  if (!data) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh", fontFamily: "'Rajdhani',sans-serif", color: "#8a8480" }}>
        Loading...
      </div>
    );
  }

  const modelDisplay = sel?.model?.replace("claude-", "") ?? "—";
  const titleDisplay = sel?.title ?? sel?.project_name ?? "—";
  const pathDisplay = sel?.cwd ?? "—";
  const timeDisplay = sel ? timeAgo(sel.last_activity) : "—";

  return (
    <div style={{
      minHeight: "100vh",
      width: "100%",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      fontFamily: "'Rajdhani',sans-serif",
      color: "#e9e4df",
      padding: "22px 18px 30px",
      background: "radial-gradient(125% 95% at 50% 12%, #1a1a1f 0%, #0b0b0d 55%, #050506 100%), repeating-linear-gradient(45deg, rgba(255,255,255,0.016) 0 2px, transparent 2px 5px), repeating-linear-gradient(-45deg, rgba(255,255,255,0.016) 0 2px, transparent 2px 5px)",
      boxShadow: "inset 0 0 260px 60px rgba(0,0,0,0.9)",
    }}>

      {/* ── Top bar ─────────────────────────────────────────────────────── */}
      <div style={{ width: "100%", maxWidth: 1180, display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 6px 14px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ fontFamily: "'Cinzel',serif", fontSize: 15, letterSpacing: 5, color: "#cfc7bf" }}>CLAUDE&nbsp;CODE</div>
          <div style={{ width: 1, height: 16, background: "rgba(255,255,255,.15)" }} />
          <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 10, letterSpacing: 2, color: "rgba(255,120,80,.75)" }}>DINAMICA · CLI</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 9, fontFamily: "'JetBrains Mono',monospace", fontSize: 10, letterSpacing: 2, color: "#8a8480" }}>
          <span>SESSION MONITOR</span>
          <span style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--r)", animation: "livepulse 1.8s infinite" }} />
          <span style={{ color: "#cfc7bf" }}>LIVE</span>
        </div>
      </div>

      {/* ── Instrument cluster ──────────────────────────────────────────── */}
      <div style={{ position: "relative", width: 1180, height: 660, maxWidth: "100%", flexShrink: 0 }}>

        {/* Steering wheel hub hint */}
        <div style={{ position: "absolute", left: "50%", bottom: -260, transform: "translateX(-50%)", width: 820, height: 520, borderRadius: "50%", background: "radial-gradient(circle at 50% 30%, #202024 0%, #0c0c0e 46%, transparent 60%)", boxShadow: "0 -20px 60px -20px rgba(0,0,0,.7)" }} />

        {/* LEFT BIG GAUGE — Sessions */}
        <div style={{ position: "absolute", left: 95, top: 64, width: 360, height: 360 }}>
          <BigGauge
            gauge={sessGauge}
            flickDur="6s"
            leatherLeft="32%"
            scriptLabel="Sessions"
            unitLabel="ACTIVE · COUNT"
            digitalValue={String(sessions.length)}
            digitalSub={
              <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 9, letterSpacing: 2, color: "rgba(255,190,175,.7)", marginTop: 2 }}>SESSIONS</div>
            }
          />
        </div>

        {/* RIGHT BIG GAUGE — Context */}
        <div style={{ position: "absolute", right: 95, top: 64, width: 360, height: 360 }}>
          <BigGauge
            gauge={ctxGauge}
            flickDur="6.5s"
            leatherLeft="68%"
            scriptLabel="Context"
            unitLabel="TOKENS × 1000"
            digitalValue={sel ? fmt(sel.context_tokens) : "0"}
            digitalSub={
              <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 11, letterSpacing: 1, marginTop: 3, color: ctxColor }}>{pct}% · 200K</div>
            }
          />
        </div>

        {/* CENTER NAMEPLATE */}
        <div style={{
          position: "absolute", left: "50%", top: 78, transform: "translateX(-50%)",
          width: 250, height: 296, borderRadius: 26, padding: "26px 20px 20px",
          display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "space-between",
          background: "linear-gradient(160deg,#1c1c20 0%,#0a0a0c 55%,#161619 100%)",
          border: "1px solid rgba(255,255,255,.06)",
          boxShadow: "0 20px 40px -16px rgba(0,0,0,.85), inset 0 1px 2px rgba(255,255,255,.18), inset 0 0 60px rgba(255,50,30,.05)",
        }}>
          {/* Inner border ring */}
          <div style={{ position: "absolute", inset: 6, borderRadius: 20, border: "1px solid rgba(255,255,255,.05)", pointerEvents: "none" }} />
          {/* Accent bar */}
          <div style={{ width: 70, height: 5, borderRadius: 3, background: "linear-gradient(90deg,transparent,rgba(255,120,80,.6),transparent)" }} />
          {/* Claude title */}
          <div style={{ textAlign: "center" }}>
            <div style={{ fontFamily: "'Parisienne',cursive", fontSize: 44, lineHeight: 0.9, color: "#f3ede8", textShadow: "0 0 16px rgba(255,80,50,.4)" }}>Claude</div>
            <div style={{ fontFamily: "'Parisienne',cursive", fontSize: 22, color: "rgba(255,220,210,.72)", marginTop: 2 }}>{modelDisplay}</div>
          </div>
          {/* Session info */}
          <div style={{ textAlign: "center", width: "100%" }}>
            <div style={{ fontFamily: "'Rajdhani',sans-serif", fontWeight: 600, fontSize: 15, color: "#efe9e3", lineHeight: 1.15, padding: "0 4px", textWrap: "pretty" }}>{titleDisplay}</div>
            <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 9, color: "#8a8480", marginTop: 5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{pathDisplay}</div>
            <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 9, color: "rgba(255,120,80,.7)", marginTop: 3 }}>{timeDisplay}</div>
          </div>
          {/* Anthropic pill */}
          <div style={{
            display: "flex", alignItems: "center", gap: 8, padding: "5px 16px", borderRadius: 20,
            background: "linear-gradient(180deg,#26262b,#131316)", border: "1px solid rgba(255,255,255,.08)",
            boxShadow: "inset 0 1px 1px rgba(255,255,255,.2)",
          }}>
            <span style={{ fontFamily: "'Cinzel',serif", fontSize: 12, letterSpacing: 4, color: "#d8d0c8" }}>ANTHROPIC</span>
          </div>
        </div>

        {/* SMALL LEFT GAUGE — Turns */}
        <div style={{ position: "absolute", left: 297, top: 378, width: 194, height: 194 }}>
          <SmallGauge gauge={turnsGauge} flickDur="7s" unitLabel="TURNS" digitalValue={sel ? String(sel.turn_count) : "0"} />
        </div>

        {/* SMALL RIGHT GAUGE — Output */}
        <div style={{ position: "absolute", right: 297, top: 378, width: 194, height: 194 }}>
          <SmallGauge gauge={outGauge} flickDur="7.5s" unitLabel={"OUT · K"} digitalValue={sel ? fmt(sel.total_output_tokens) : "0"} />
        </div>
      </div>

      {/* ── Session ticker ──────────────────────────────────────────────── */}
      <div style={{ width: "100%", maxWidth: 1180, marginTop: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, padding: "0 2px" }}>
          <div style={{ fontFamily: "'Cinzel',serif", fontSize: 10, letterSpacing: 4, color: "#cfc7bf" }}>ACTIVE SESSIONS</div>
          <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 10, color: "rgba(255,120,80,.7)" }}>({sessions.length})</div>
          <div style={{ flex: 1, height: 1, background: "linear-gradient(90deg,rgba(255,120,80,.3),transparent)" }} />
        </div>
        <div className="tk" style={{ display: "flex", gap: 12, overflowX: "auto", padding: "4px 2px 12px" }}>
          {sessions.map((s) => {
            const sPct = Math.round((s.context_tokens / 200000) * 100);
            const sColor = statusColor(sPct);
            const active = s.session_id === selectedId;
            return (
              <div
                key={s.session_id}
                onClick={() => setSelectedId(s.session_id)}
                style={{
                  cursor: "pointer", flex: "0 0 232px", padding: "13px 15px", borderRadius: 12,
                  background: active ? "linear-gradient(160deg,#241416,#120b0c)" : "linear-gradient(160deg,#161619,#0d0d0f)",
                  border: `1px solid ${active ? "oklch(0.6 0.22 30/.9)" : "rgba(255,255,255,.07)"}`,
                  boxShadow: active ? "0 0 22px -4px oklch(0.6 0.22 30/.55), inset 0 1px 1px rgba(255,255,255,.06)" : "0 6px 14px -8px rgba(0,0,0,.7)",
                  transition: "all .2s ease",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                  <div style={{ fontFamily: "'Rajdhani',sans-serif", fontWeight: 600, fontSize: 14, color: "#efe9e3", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s.title || s.project_name}</div>
                  <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 9, color: "#8a8480", whiteSpace: "nowrap" }}>{timeAgo(s.last_activity)}</div>
                </div>
                <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 9, color: "#77716c", margin: "5px 0 9px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s.cwd}</div>
                <div style={{ height: 5, borderRadius: 3, background: "rgba(255,255,255,.08)", overflow: "hidden" }}>
                  <div style={{ height: "100%", width: `${sPct}%`, borderRadius: 3, background: sColor, boxShadow: `0 0 8px ${sColor}` }} />
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: 7, fontFamily: "'JetBrains Mono',monospace", fontSize: 9, color: "#8a8480" }}>
                  <span>{fmt(s.context_tokens)} · {sPct}%</span>
                  <span>{s.turn_count}t · {fmt(s.total_output_tokens)}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
