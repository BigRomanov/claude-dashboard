#!/usr/bin/env python3
"""Generate a Pagani-style red gauge dial icon for Claude Dash."""

import math
from PIL import Image, ImageDraw, ImageFilter

SIZE = 1024
CENTER = SIZE // 2
BEZEL_WIDTH = SIZE * 0.08
INNER_BEZEL = SIZE * 0.03
DIAL_INSET = BEZEL_WIDTH + INNER_BEZEL


def lerp(a, b, t):
    return a + (b - a) * t


def clamp(v, lo=0, hi=255):
    return max(lo, min(hi, int(v)))


def draw_radial_gradient(img, cx, cy, r_outer, colors_stops):
    """Draw a radial gradient. colors_stops: [(r,g,b,a, stop), ...]"""
    draw = ImageDraw.Draw(img, "RGBA")
    for radius in range(int(r_outer), 0, -1):
        t = 1.0 - radius / r_outer
        # find the two stops we're between
        c = colors_stops[0][:4]
        for i in range(len(colors_stops) - 1):
            s0, s1 = colors_stops[i], colors_stops[i + 1]
            if s0[4] <= t <= s1[4]:
                lt = (t - s0[4]) / (s1[4] - s0[4]) if s1[4] != s0[4] else 0
                c = tuple(clamp(lerp(s0[j], s1[j], lt)) for j in range(4))
                break
        draw.ellipse(
            [cx - radius, cy - radius, cx + radius, cy + radius],
            fill=c,
        )


def draw_conic_bezel(img, cx, cy, r_outer, r_inner, highlights=True):
    """Draw a brushed-aluminum conic gradient bezel ring."""
    draw = ImageDraw.Draw(img, "RGBA")
    bezel_colors = [
        (51, 51, 58),
        (11, 11, 13),
        (67, 67, 74),
        (17, 17, 20),
        (43, 43, 49),
        (11, 11, 13),
        (51, 51, 58),
    ]
    n = len(bezel_colors)
    for angle_deg in range(360):
        a = math.radians(angle_deg + 205)
        t = angle_deg / 360.0
        idx = t * (n - 1)
        i0 = int(idx)
        i1 = min(i0 + 1, n - 1)
        lt = idx - i0
        r = clamp(lerp(bezel_colors[i0][0], bezel_colors[i1][0], lt))
        g = clamp(lerp(bezel_colors[i0][1], bezel_colors[i1][1], lt))
        b = clamp(lerp(bezel_colors[i0][2], bezel_colors[i1][2], lt))

        for radius in range(int(r_inner), int(r_outer)):
            x = cx + radius * math.cos(a)
            y = cy + radius * math.sin(a)
            draw.point((int(x), int(y)), fill=(r, g, b, 255))


def draw_screws(draw, cx, cy, radius, count, screw_r):
    for i in range(count):
        angle = math.radians((i / count) * 360)
        sx = cx + radius * math.cos(angle)
        sy = cy + radius * math.sin(angle)
        # screw body
        for dr in range(int(screw_r), 0, -1):
            t = dr / screw_r
            gray = clamp(lerp(29, 230, t * t))
            draw.ellipse(
                [sx - dr, sy - dr, sx + dr, sy + dr],
                fill=(gray, gray, clamp(gray + 2), 255),
            )


def draw_ticks(draw, cx, cy, gauge_r, cfg):
    """Draw tick marks around the gauge."""
    min_v, max_v, minor_step, label_step, redline = cfg
    steps = round((max_v - min_v) / minor_step)
    for i in range(steps + 1):
        v = min_v + i * minor_step
        frac = (v - min_v) / (max_v - min_v)
        angle_deg = -135 + frac * 270
        angle = math.radians(angle_deg - 90)
        is_major = round(v - min_v) % label_step == 0
        is_hot = v >= redline

        tick_len = gauge_r * 0.11 if is_major else gauge_r * 0.06
        tick_w = 3 if is_major else 1.5
        outer_r = gauge_r * 0.97
        inner_r = outer_r - tick_len

        if is_hot:
            color = (220, 160, 80, 230)
        else:
            color = (255, 236, 228, 200)

        x1 = cx + inner_r * math.cos(angle)
        y1 = cy + inner_r * math.sin(angle)
        x2 = cx + outer_r * math.cos(angle)
        y2 = cy + outer_r * math.sin(angle)
        draw.line([(x1, y1), (x2, y2)], fill=color, width=max(1, int(tick_w * SIZE / 360)))


def draw_needle(draw, cx, cy, length, angle_deg, width=4):
    """Draw a chrome needle."""
    angle = math.radians(angle_deg - 90)
    tip_x = cx + length * math.cos(angle)
    tip_y = cy + length * math.sin(angle)
    # perpendicular for width
    perp = angle + math.pi / 2
    hw = width / 2
    base_l = (cx + hw * math.cos(perp), cy + hw * math.sin(perp))
    base_r = (cx - hw * math.cos(perp), cy - hw * math.sin(perp))
    # Draw as polygon
    draw.polygon([base_l, (tip_x, tip_y), base_r], fill=(230, 230, 235, 255))
    # highlight line down center
    draw.line([(cx, cy), (tip_x, tip_y)], fill=(255, 255, 255, 180), width=max(1, width // 3))


def draw_arc(img, cx, cy, r_outer, r_inner, frac, color_rgb):
    """Draw the value arc using conic sweep."""
    draw = ImageDraw.Draw(img, "RGBA")
    start_deg = 225
    sweep_deg = frac * 270
    for angle_deg_i in range(int(sweep_deg * 2)):
        angle_deg = start_deg + angle_deg_i / 2.0
        angle = math.radians(angle_deg)
        for r in range(int(r_inner), int(r_outer)):
            x = cx + r * math.cos(angle)
            y = cy + r * math.sin(angle)
            alpha = 200 if r > (r_inner + r_outer) / 2 else 160
            draw.point((int(x), int(y)), fill=(*color_rgb, alpha))


def generate_icon(size=1024):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img, "RGBA")
    cx, cy = size // 2, size // 2
    radius = size // 2 - 8

    # === Outer bezel (conic gradient ring) ===
    bezel_inner = radius - int(size * 0.075)
    draw_conic_bezel(img, cx, cy, radius, bezel_inner)

    # Bezel shadow/highlight
    draw.ellipse(
        [cx - radius, cy - radius, cx + radius, cy + radius],
        outline=(255, 255, 255, 40),
        width=2,
    )

    # === Inner bezel ring ===
    inner2 = bezel_inner - int(size * 0.025)
    draw_conic_bezel(img, cx, cy, bezel_inner, inner2)

    # === Screws ===
    screw_radius = radius - int(size * 0.04)
    draw_screws(draw, cx, cy, screw_radius, 12, size * 0.012)

    # === Red dial face ===
    dial_r = inner2
    # Dark red radial gradient
    draw_radial_gradient(
        img, cx, int(cy - dial_r * 0.16), dial_r,
        [
            (180, 50, 30, 250, 0.0),
            (120, 35, 25, 250, 0.35),
            (80, 25, 20, 250, 0.54),
            (25, 12, 10, 255, 1.0),
        ],
    )

    # Top highlight sheen
    for r in range(int(dial_r * 0.8), 0, -1):
        t = r / (dial_r * 0.8)
        alpha = clamp(40 * t * t)
        draw.ellipse(
            [cx - r, cy - int(dial_r * 0.65) - r // 3, cx + r, cy - int(dial_r * 0.65) + r // 3],
            fill=(255, 255, 255, alpha),
        )

    # === Value arc (showing ~65% fill) ===
    frac = 0.65
    arc_outer = dial_r - int(size * 0.02)
    arc_inner = arc_outer - int(size * 0.025)
    draw_arc(img, cx, cy, arc_outer, arc_inner, frac, (220, 140, 50))

    # === Tick marks ===
    tick_cfg = (0, 200, 10, 20, 160)
    draw_ticks(draw, cx, cy, dial_r, tick_cfg)

    # === Needle (pointing to ~65%) ===
    needle_angle = -135 + frac * 270
    needle_len = dial_r * 0.75
    draw_needle(draw, cx, cy, needle_len, needle_angle, width=int(size * 0.008))

    # === Hub cap ===
    hub_r = int(size * 0.045)
    draw_radial_gradient(
        img, cx, cy, hub_r,
        [
            (240, 240, 240, 255, 0.0),
            (200, 200, 205, 255, 0.3),
            (140, 140, 146, 255, 0.46),
            (38, 38, 43, 255, 1.0),
        ],
    )
    # Hub center dot
    dot_r = int(size * 0.01)
    draw_radial_gradient(
        img, cx, cy, dot_r,
        [
            (255, 255, 255, 255, 0.0),
            (85, 85, 85, 255, 1.0),
        ],
    )

    # === Subtle outer glow ===
    glow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    glow_draw = ImageDraw.Draw(glow, "RGBA")
    glow_draw.ellipse(
        [cx - radius - 4, cy - radius - 4, cx + radius + 4, cy + radius + 4],
        fill=(255, 60, 30, 25),
    )
    glow = glow.filter(ImageFilter.GaussianBlur(radius=12))
    img = Image.alpha_composite(glow, img)

    return img


if __name__ == "__main__":
    import os
    import struct
    import subprocess

    icon_dir = os.path.join(os.path.dirname(__file__), "..", "src-tauri", "icons")
    os.makedirs(icon_dir, exist_ok=True)

    master = generate_icon(1024)

    # Save PNGs at required sizes
    sizes = {
        "32x32.png": 32,
        "128x128.png": 128,
        "128x128@2x.png": 256,
        "icon.png": 512,
    }
    for name, sz in sizes.items():
        resized = master.resize((sz, sz), Image.LANCZOS)
        resized.save(os.path.join(icon_dir, name))
        print(f"  Saved {name} ({sz}x{sz})")

    # Save 1024px for icns generation
    master.save(os.path.join(icon_dir, "icon_1024.png"))

    # Generate .icns using iconutil (macOS)
    iconset_dir = os.path.join(icon_dir, "icon.iconset")
    os.makedirs(iconset_dir, exist_ok=True)
    icns_sizes = [
        ("icon_16x16.png", 16),
        ("icon_16x16@2x.png", 32),
        ("icon_32x32.png", 32),
        ("icon_32x32@2x.png", 64),
        ("icon_128x128.png", 128),
        ("icon_128x128@2x.png", 256),
        ("icon_256x256.png", 256),
        ("icon_256x256@2x.png", 512),
        ("icon_512x512.png", 512),
        ("icon_512x512@2x.png", 1024),
    ]
    for name, sz in icns_sizes:
        resized = master.resize((sz, sz), Image.LANCZOS)
        resized.save(os.path.join(iconset_dir, name))

    result = subprocess.run(
        ["iconutil", "-c", "icns", iconset_dir, "-o", os.path.join(icon_dir, "icon.icns")],
        capture_output=True,
        text=True,
    )
    if result.returncode == 0:
        print("  Saved icon.icns")
    else:
        print(f"  iconutil failed: {result.stderr}")

    # Cleanup
    import shutil
    shutil.rmtree(iconset_dir, ignore_errors=True)
    os.remove(os.path.join(icon_dir, "icon_1024.png"))

    print("Done!")
