export type Mode = "code" | "debug" | "explain" | "review" | "refactor" | "dsa";
export type AgentId = "context" | "solver" | "reviewer";
export type AgentStatus = "idle" | "running" | "completed" | "failed" | "skipped";

export interface AgentTrace {
  agent: AgentId;
  status: AgentStatus;
  detail: string | null;
  duration_ms: number | null;
}

export interface ContextFile {
  path: string;
  language: string;
  start_line: number;
  end_line: number;
  score: number;
  preview: string;
}

export interface ReviewFinding {
  severity: "critical" | "major" | "minor" | "info";
  message: string;
}

export interface ReviewReport {
  verdict: "approved" | "changes_requested" | "not_applicable";
  summary: string;
  approach: string;
  time_complexity: string;
  space_complexity: string;
  findings: ReviewFinding[];
}

export interface Usage {
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  created_at: number;
  status: "completed" | "error" | "stopped" | "streaming";
  mode?: Mode | null;
  provider?: string | null;
  model?: string | null;
  error?: string | null;
  agents?: AgentTrace[];
  context?: ContextFile[];
  review?: ReviewReport | null;
  usage?: Usage | null;
  duration_ms?: number | null;
}

export interface SessionSummary {
  id: string;
  title: string;
  mode: Mode;
  created_at: number;
  updated_at: number;
  message_count: number;
  preview: string;
}

export interface Session {
  id: string;
  title: string;
  mode: Mode;
  created_at: number;
  updated_at: number;
  messages: ChatMessage[];
}

export interface ProviderSummary {
  id: string;
  configured: boolean;
  default_model: string;
  local: boolean;
}

export interface ProviderList {
  default_provider: string;
  effective_provider: string | null;
  providers: ProviderSummary[];
}

export interface OllamaModels {
  reachable: boolean;
  base_url: string;
  models: Array<{ name: string; size: number | null; parameter_size: string | null; family: string | null }>;
  error?: string;
}

export interface WorkspaceInfo {
  name: string;
  root: string;
  files: number;
  chunks: number;
  languages: Record<string, number>;
  indexed_at: number | null;
  duration_ms: number | null;
  retrieval: string;
}

export interface WorkspaceFile {
  path: string;
  language: string;
  size: number;
  lines: number;
}

export interface RetrievedChunk {
  id: string;
  path: string;
  language: string;
  start_line: number;
  end_line: number;
  score: number;
  coverage: number;
  content: string;
}

export interface RunResult {
  status: "passed" | "failed" | "error" | "timeout";
  language: string;
  stdout: string;
  stderr: string;
  exit_code: number | null;
  duration_ms: number;
}

export interface HealthReport {
  status: "ok" | "degraded" | "unavailable";
  version: string;
  environment: string;
  uptime_seconds: number;
  components: Array<{ name: string; status: string; required: boolean; latency_ms: number | null; detail: string | null }>;
}

export interface AgentStats {
  sessions: number;
  runs: number;
  tokens: number;
  approved: number;
  changes_requested: number;
  agents: Record<AgentId, { runs: number; completed: number; failed: number; avg_ms: number | null }>;
  recent: Array<{
    session_id: string;
    session_title: string;
    message_id: string;
    created_at: number;
    mode: Mode | null;
    model: string | null;
    provider: string | null;
    status: string;
    duration_ms: number | null;
    tokens: number | null;
    verdict: string | null;
    agents: AgentTrace[];
  }>;
}

/** Server-Sent Events emitted by POST /v1/sessions/{id}/runs. */
export type RunEvent =
  | { type: "run.accepted"; session_id: string; session_title: string; user_message: ChatMessage; assistant_message_id: string }
  | { type: "run.started"; provider: string; model: string }
  | { type: "agent.status"; agent: AgentTrace }
  | { type: "context.files"; files: ContextFile[] }
  | { type: "solver.delta"; text: string }
  | { type: "reviewer.report"; review: ReviewReport }
  | { type: "run.usage"; usage: Usage; duration_ms: number }
  | { type: "run.completed"; message: ChatMessage }
  | { type: "run.failed"; error: { code: string; message: string }; message: ChatMessage };
