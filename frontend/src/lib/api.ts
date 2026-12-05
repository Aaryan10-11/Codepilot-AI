import type {
  AgentStats,
  HealthReport,
  Mode,
  OllamaModels,
  ProviderList,
  RetrievedChunk,
  RunEvent,
  RunResult,
  Session,
  SessionSummary,
  WorkspaceFile,
  WorkspaceInfo,
} from "./types";

const BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "/v1";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

async function parseError(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
  const code = body?.error?.code ?? "http_error";
  const message =
    body?.error?.message ??
    (response.status === 502 || response.status === 504 ? "The backend is not reachable. Is the API server running on :8000?" : `Request failed (${response.status})`);
  return new ApiError(response.status, code, message);
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, {
      ...init,
      headers: { ...(init?.body ? { "Content-Type": "application/json" } : {}), ...(init?.headers ?? {}) },
    });
  } catch {
    throw new ApiError(0, "network_error", "The backend is not reachable. Is the API server running on :8000?");
  }
  if (!response.ok) throw await parseError(response);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

const post = <T>(path: string, body?: unknown) =>
  request<T>(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });

export const api = {
  health: () => request<HealthReport>("/health"),
  providers: () => request<ProviderList>("/providers"),
  verifyProvider: (id: string) => post<{ provider_id: string; latency_ms: number }>(`/providers/${id}/verify`),
  ollamaModels: () => request<OllamaModels>("/providers/ollama/models"),

  sessions: () => request<{ sessions: SessionSummary[] }>("/sessions"),
  session: (id: string) => request<Session>(`/sessions/${id}`),
  createSession: (mode: Mode) => post<SessionSummary>("/sessions", { mode }),
  renameSession: (id: string, title: string) => request<SessionSummary>(`/sessions/${id}`, { method: "PATCH", body: JSON.stringify({ title }) }),
  deleteSession: (id: string) => request<void>(`/sessions/${id}`, { method: "DELETE" }),

  workspace: () => request<WorkspaceInfo>("/workspace"),
  reindex: () => post<{ files: number; chunks: number; duration_ms: number }>("/workspace/reindex"),
  files: () => request<{ files: WorkspaceFile[] }>("/workspace/files"),
  file: (path: string) => request<WorkspaceFile & { content: string }>(`/workspace/file?path=${encodeURIComponent(path)}`),
  retrieve: (query: string, topK = 10) => request<{ query: string; chunks: RetrievedChunk[] }>(`/context/retrieve?query=${encodeURIComponent(query)}&top_k=${topK}`),

  execution: () => request<{ enabled: boolean; languages: string[]; timeout_seconds: number }>("/execution"),
  run: (language: string, code: string, stdin = "") => post<RunResult>("/execution/run", { language, code, stdin }),

  agentStats: () => request<AgentStats>("/agents/stats"),
};

export interface StartRunInput {
  sessionId: string;
  content: string;
  mode: Mode;
  provider?: string | null;
  model?: string | null;
  review: boolean;
  useContext: boolean;
}

/** Stream one agent run; resolves when the stream ends. */
export async function streamRun(input: StartRunInput, onEvent: (event: RunEvent) => void, signal: AbortSignal): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`${BASE}/sessions/${input.sessionId}/runs`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
      body: JSON.stringify({
        content: input.content,
        mode: input.mode,
        provider: input.provider || null,
        model: input.model || null,
        review: input.review,
        use_context: input.useContext,
      }),
      signal,
    });
  } catch (error) {
    if ((error as Error).name === "AbortError") return;
    throw new ApiError(0, "network_error", "The backend is not reachable. Is the API server running on :8000?");
  }
  if (!response.ok || !response.body) throw await parseError(response);

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let boundary = buffer.indexOf("\n\n");
      while (boundary !== -1) {
        const frame = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        const data = frame
          .split("\n")
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trimStart())
          .join("\n");
        if (data) {
          try {
            onEvent(JSON.parse(data) as RunEvent);
          } catch {
            // Ignore a malformed frame; the next one carries on.
          }
        }
        boundary = buffer.indexOf("\n\n");
      }
    }
  } catch (error) {
    if ((error as Error).name !== "AbortError") throw error;
  }
}
