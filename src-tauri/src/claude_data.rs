use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};

// ── Session transcript types ────────────────────────────────────────────────

#[derive(Debug, Deserialize)]
struct TranscriptEntry {
    #[serde(rename = "type")]
    entry_type: String,
    #[serde(rename = "aiTitle")]
    ai_title: Option<String>,
    #[serde(rename = "gitBranch")]
    git_branch: Option<String>,
    message: Option<MessageData>,
    cwd: Option<String>,
    timestamp: Option<String>,
}

#[derive(Debug, Deserialize)]
struct MessageData {
    role: Option<String>,
    model: Option<String>,
    usage: Option<MessageUsage>,
    content: Option<Vec<ContentBlock>>,
}

#[derive(Debug, Deserialize)]
struct ContentBlock {
    #[serde(rename = "type")]
    block_type: Option<String>,
    name: Option<String>,
}

#[derive(Debug, Deserialize)]
struct MessageUsage {
    input_tokens: Option<u64>,
    output_tokens: Option<u64>,
    cache_creation_input_tokens: Option<u64>,
    cache_read_input_tokens: Option<u64>,
    service_tier: Option<String>,
    speed: Option<String>,
    server_tool_use: Option<ServerToolUse>,
    cache_creation: Option<CacheCreation>,
    iterations: Option<Vec<Iteration>>,
}

#[derive(Debug, Deserialize)]
struct ServerToolUse {
    web_search_requests: Option<u64>,
    web_fetch_requests: Option<u64>,
}

#[derive(Debug, Deserialize)]
struct CacheCreation {
    ephemeral_5m_input_tokens: Option<u64>,
    ephemeral_1h_input_tokens: Option<u64>,
}

#[derive(Debug, Deserialize)]
#[allow(dead_code)]
struct Iteration {
    input_tokens: Option<u64>,
    output_tokens: Option<u64>,
    cache_read_input_tokens: Option<u64>,
    cache_creation_input_tokens: Option<u64>,
}

// ── Output types ────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize)]
pub struct TurnDetail {
    pub turn_number: u32,
    pub input_tokens: u64,
    pub output_tokens: u64,
    pub cache_read: u64,
    pub cache_written: u64,
    pub iterations: u32,
    pub tool_calls: Vec<String>,
    pub timestamp: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct SessionData {
    pub session_id: String,
    pub project_name: String,
    pub project_dir_name: String,
    pub title: Option<String>,
    pub model: Option<String>,
    pub cwd: Option<String>,
    pub git_branch: Option<String>,
    pub service_tier: Option<String>,
    pub speed: Option<String>,
    pub total_input_tokens: u64,
    pub total_output_tokens: u64,
    pub total_cache_read: u64,
    pub total_cache_written: u64,
    pub cache_ephemeral_5m: u64,
    pub cache_ephemeral_1h: u64,
    pub web_search_requests: u64,
    pub web_fetch_requests: u64,
    pub context_tokens: u64,
    pub context_limit: u64,
    pub context_percent: u8,
    pub turn_count: u32,
    pub user_message_count: u32,
    pub total_tool_calls: u32,
    pub tool_call_breakdown: HashMap<String, u32>,
    pub last_activity: Option<String>,
    pub first_activity: Option<String>,
    pub is_active: bool,
    pub turns: Vec<TurnDetail>,
}

#[derive(Debug, Clone, Serialize)]
pub struct DashboardData {
    pub sessions: Vec<SessionData>,
}

// ── Parsing ─────────────────────────────────────────────────────────────────

fn claude_dir() -> PathBuf {
    dirs::home_dir()
        .expect("no home dir")
        .join(".claude")
}

fn fix_json(line: &str) -> String {
    line.replace(":,", ":null,").replace(":}", ":null}")
}

fn parse_session_transcript(path: &Path, file_mod_time: Option<chrono::DateTime<Utc>>) -> Option<SessionData> {
    let content = fs::read_to_string(path).ok()?;
    let file_name = path.file_stem()?.to_str()?.to_string();

    let project_dir = path.parent()?;
    let project_dir_name = project_dir.file_name()?.to_str()?.to_string();
    let project_name = project_dir_name
        .trim_start_matches('-')
        .rsplit_once('-')
        .map(|(_, last)| last.to_string())
        .unwrap_or_else(|| project_dir_name.trim_start_matches('-').to_string());

    let mut title: Option<String> = None;
    let mut model: Option<String> = None;
    let mut cwd: Option<String> = None;
    let mut git_branch: Option<String> = None;
    let mut service_tier: Option<String> = None;
    let mut speed: Option<String> = None;

    let mut total_input: u64 = 0;
    let mut total_output: u64 = 0;
    let mut total_cache_read: u64 = 0;
    let mut total_cache_written: u64 = 0;
    let mut cache_5m: u64 = 0;
    let mut cache_1h: u64 = 0;
    let mut web_searches: u64 = 0;
    let mut web_fetches: u64 = 0;

    let mut turn_count: u32 = 0;
    let mut user_message_count: u32 = 0;
    let mut total_tool_calls: u32 = 0;
    let mut tool_breakdown: HashMap<String, u32> = HashMap::new();

    let mut last_activity: Option<String> = None;
    let mut first_activity: Option<String> = None;

    let mut turns: Vec<TurnDetail> = Vec::new();

    for line in content.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let fixed = fix_json(line);
        let entry: TranscriptEntry = match serde_json::from_str(&fixed) {
            Ok(e) => e,
            Err(_) => continue,
        };

        match entry.entry_type.as_str() {
            "ai-title" => {
                if let Some(t) = entry.ai_title {
                    title = Some(t);
                }
            }
            "assistant" => {
                if let Some(ref msg) = entry.message {
                    if let Some(ref m) = msg.model {
                        if m != "<synthetic>" {
                            model = Some(m.clone());
                        }
                    }

                    let is_turn = msg.role.as_deref() == Some("assistant");
                    let mut turn_input: u64 = 0;
                    let mut turn_output: u64 = 0;
                    let mut turn_cache_read: u64 = 0;
                    let mut turn_cache_written: u64 = 0;
                    let mut turn_iterations: u32 = 0;

                    if let Some(ref u) = msg.usage {
                        turn_input = u.input_tokens.unwrap_or(0);
                        turn_output = u.output_tokens.unwrap_or(0);
                        turn_cache_read = u.cache_read_input_tokens.unwrap_or(0);
                        turn_cache_written = u.cache_creation_input_tokens.unwrap_or(0);

                        total_input += turn_input;
                        total_output += turn_output;
                        total_cache_read += turn_cache_read;
                        total_cache_written += turn_cache_written;

                        if let Some(ref st) = u.service_tier {
                            service_tier = Some(st.clone());
                        }
                        if let Some(ref sp) = u.speed {
                            speed = Some(sp.clone());
                        }
                        if let Some(ref cc) = u.cache_creation {
                            cache_5m += cc.ephemeral_5m_input_tokens.unwrap_or(0);
                            cache_1h += cc.ephemeral_1h_input_tokens.unwrap_or(0);
                        }
                        if let Some(ref stu) = u.server_tool_use {
                            web_searches += stu.web_search_requests.unwrap_or(0);
                            web_fetches += stu.web_fetch_requests.unwrap_or(0);
                        }
                        if let Some(ref iters) = u.iterations {
                            turn_iterations = iters.len() as u32;
                        }
                    }

                    let mut turn_tools: Vec<String> = Vec::new();
                    if let Some(ref content_blocks) = msg.content {
                        for block in content_blocks {
                            if block.block_type.as_deref() == Some("tool_use") {
                                if let Some(ref name) = block.name {
                                    turn_tools.push(name.clone());
                                    *tool_breakdown.entry(name.clone()).or_insert(0) += 1;
                                    total_tool_calls += 1;
                                }
                            }
                        }
                    }

                    if is_turn {
                        turn_count += 1;
                        turns.push(TurnDetail {
                            turn_number: turn_count,
                            input_tokens: turn_input,
                            output_tokens: turn_output,
                            cache_read: turn_cache_read,
                            cache_written: turn_cache_written,
                            iterations: turn_iterations,
                            tool_calls: turn_tools,
                            timestamp: entry.timestamp.clone(),
                        });
                    }
                }
                if entry.timestamp.is_some() {
                    last_activity = entry.timestamp.clone();
                    if first_activity.is_none() {
                        first_activity = entry.timestamp.clone();
                    }
                }
                if entry.cwd.is_some() {
                    cwd = entry.cwd.clone();
                }
            }
            "user" => {
                user_message_count += 1;
                if entry.git_branch.is_some() {
                    git_branch = entry.git_branch.clone();
                }
                if entry.cwd.is_some() {
                    cwd = entry.cwd.clone();
                }
                if entry.timestamp.is_some() {
                    last_activity = entry.timestamp.clone();
                    if first_activity.is_none() {
                        first_activity = entry.timestamp.clone();
                    }
                }
            }
            _ => {}
        }
    }

    let last_turn_input = turns.last().map(|t| {
        t.input_tokens + t.cache_read + t.cache_written
    }).unwrap_or(0);

    let context_limit: u64 = 200_000;
    let context_tokens = last_turn_input.min(context_limit);
    let context_percent = ((context_tokens as f64 / context_limit as f64) * 100.0)
        .min(100.0) as u8;

    let active_cutoff = Utc::now() - chrono::Duration::minutes(5);
    let is_active = file_mod_time
        .map(|t| t > active_cutoff)
        .unwrap_or(false);

    Some(SessionData {
        session_id: file_name,
        project_name,
        project_dir_name,
        title,
        model,
        cwd,
        git_branch,
        service_tier,
        speed,
        total_input_tokens: total_input,
        total_output_tokens: total_output,
        total_cache_read,
        total_cache_written,
        cache_ephemeral_5m: cache_5m,
        cache_ephemeral_1h: cache_1h,
        web_search_requests: web_searches,
        web_fetch_requests: web_fetches,
        context_tokens,
        context_limit,
        context_percent,
        turn_count,
        user_message_count,
        total_tool_calls,
        tool_call_breakdown: tool_breakdown,
        last_activity,
        first_activity,
        is_active,
        turns,
    })
}

pub fn find_sessions() -> Vec<SessionData> {
    let projects_dir = claude_dir().join("projects");
    if !projects_dir.exists() {
        return Vec::new();
    }

    let cutoff = Utc::now() - chrono::Duration::hours(72);
    let mut sessions: Vec<SessionData> = Vec::new();

    if let Ok(entries) = fs::read_dir(&projects_dir) {
        for entry in entries.flatten() {
            let project_path = entry.path();
            if !project_path.is_dir() {
                continue;
            }
            if let Ok(files) = fs::read_dir(&project_path) {
                for file in files.flatten() {
                    let path = file.path();
                    if path.extension().and_then(|e| e.to_str()) != Some("jsonl") {
                        continue;
                    }
                    let mut file_mod_time: Option<chrono::DateTime<Utc>> = None;
                    if let Ok(meta) = fs::metadata(&path) {
                        if let Ok(modified) = meta.modified() {
                            let mod_time: chrono::DateTime<Utc> = modified.into();
                            if mod_time < cutoff {
                                continue;
                            }
                            file_mod_time = Some(mod_time);
                        }
                    }
                    if let Some(session) = parse_session_transcript(&path, file_mod_time) {
                        if session.turn_count > 0 {
                            sessions.push(session);
                        }
                    }
                }
            }
        }
    }

    sessions.sort_by(|a, b| {
        b.last_activity
            .as_deref()
            .unwrap_or("")
            .cmp(&a.last_activity.as_deref().unwrap_or(""))
    });
    sessions
}

pub fn build_dashboard() -> DashboardData {
    DashboardData {
        sessions: find_sessions(),
    }
}
