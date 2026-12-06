/**
 * Client for the CodePilot API. Mirrors frontend/src/lib/api.ts, with the base
 * URL taken from the extension's settings instead of a same-origin proxy.
 */

export type Mode = "code" | "debug" | "explain" | "review" | "refactor" | "dsa";
export type AgentStatus = "idle" | "running" | "completed" | "failed" | "skipped";

export interface AgentTrace {
  agent: "context" | "solver" | "reviewer";
  status: AgentStatus;
  detail: string | null;
  duration_ms: number | null;
}

export interface ReviewReport {
  verdict: "approved" | "changes_requested" | "not_applicable";
  summary: string;
  approach: string;
  time_complexity: string;
  space_complexity: string;
  findings: Array<{ severity: "critical" | "major" | "minor" | "info"; message: string }>;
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
  status: "completed" | "streaming" | "error" | "stopped";
  mode?: Mode;
  provider?: string | null;
  model?: string | null;
  agents?: AgentTrace[];
  review?: ReviewReport | null;
  usage?: Usage | null;
  duration_ms?: number | null;
  error?: string | null;
}

export interface Session {
  id: string;
  title: string;
  messages: ChatMessage[];
}

export interface ProviderList {
  providers: Array<{ id: string; configured: boolean; local: boolean; default_model: string }>;
  effective_provider: string;
}

export interface OllamaModels {
  reachable: boolean;
  models: Array<{ name: string }>;
}

export type RunEvent =
  | { type: "run.accepted"; session_id: string; session_title: string; user_message: ChatMessage; assistant_message_id: string }
  | { type: "run.started"; provider: string; model: string }
  | { type: "agent.status"; agent: AgentTrace }
  | { type: "context.files"; files: unknown[] }
  | { type: "solver.delta"; text: string }
  | { type: "reviewer.report"; review: ReviewReport }
  | { type: "run.usage"; usage: Usage; duration_ms: number }
  | { type: "run.completed"; message: ChatMessage }
  | { type: "run.failed"; message: ChatMessage; error: { code: string; message: string } };

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const unreachable = (base: string) => `The CodePilot API is not reachable at ${base || "this address"}. Start the backend, or change the address in Settings.`;

export function createApi(base: string) {
  const root = `${base.replace(/\/+$/, "")}/v1`;

  async function request<T>(path: string, init?: RequestInit): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${root}${path}`, {
        ...init,
        headers: { ...(init?.body ? { "Content-Type": "application/json" } : {}), ...(init?.headers ?? {}) },
      });
    } catch {
      throw new ApiError(0, unreachable(base));
    }
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
      throw new ApiError(res.status, body?.error?.message ?? `Request failed (${res.status})`);
    }
    return (res.status === 204 ? undefined : await res.json()) as T;
  }

  return {
    providers: () => request<ProviderList>("/providers"),
    ollamaModels: () => request<OllamaModels>("/providers/ollama/models"),
    createSession: (title: string, mode: Mode) => request<{ id: string; title: string }>("/sessions", { method: "POST", body: JSON.stringify({ title, mode }) }),
    session: (id: string) => request<Session>(`/sessions/${id}`),
    deleteSession: (id: string) => request<void>(`/sessions/${id}`, { method: "DELETE" }),

    /** Stream one agent run as Server-Sent Events; resolves when the stream ends. */
    async streamRun(
      sessionId: string,
      body: { content: string; mode: Mode; provider: string | null; model: string | null; review: boolean; target: "leetcode" | null },
      onEvent: (event: RunEvent) => void,
      signal: AbortSignal,
    ): Promise<void> {
      let res: Response;
      try {
        res = await fetch(`${root}/sessions/${sessionId}/runs`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
          body: JSON.stringify({ ...body, use_context: false }),
          signal,
        });
      } catch (error) {
        if ((error as Error).name === "AbortError") return;
        throw new ApiError(0, unreachable(base));
      }
      if (!res.ok || !res.body) {
        const err = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new ApiError(res.status, err?.error?.message ?? `Request failed (${res.status})`);
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let cut = buffer.indexOf("\n\n");
          while (cut !== -1) {
            const data = buffer
              .slice(0, cut)
              .split("\n")
              .filter((l) => l.startsWith("data:"))
              .map((l) => l.slice(5).trimStart())
              .join("\n");
            buffer = buffer.slice(cut + 2);
            if (data) {
              try {
                onEvent(JSON.parse(data) as RunEvent);
              } catch {
                // Skip a malformed frame.
              }
            }
            cut = buffer.indexOf("\n\n");
          }
        }
      } catch (error) {
        if ((error as Error).name !== "AbortError") throw error;
      }
    },
  };
}

export type Api = ReturnType<typeof createApi>;
