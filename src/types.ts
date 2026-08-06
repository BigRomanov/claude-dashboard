export interface TurnDetail {
  turn_number: number;
  input_tokens: number;
  output_tokens: number;
  cache_read: number;
  cache_written: number;
  iterations: number;
  tool_calls: string[];
  timestamp: string | null;
}

export interface SessionData {
  session_id: string;
  project_name: string;
  project_dir_name: string;
  title: string | null;
  model: string | null;
  cwd: string | null;
  git_branch: string | null;
  service_tier: string | null;
  speed: string | null;
  total_input_tokens: number;
  total_output_tokens: number;
  total_cache_read: number;
  total_cache_written: number;
  cache_ephemeral_5m: number;
  cache_ephemeral_1h: number;
  web_search_requests: number;
  web_fetch_requests: number;
  context_tokens: number;
  context_limit: number;
  context_percent: number;
  turn_count: number;
  user_message_count: number;
  total_tool_calls: number;
  tool_call_breakdown: Record<string, number>;
  last_activity: string | null;
  first_activity: string | null;
  is_active: boolean;
  turns: TurnDetail[];
}

export interface DashboardData {
  sessions: SessionData[];
}
