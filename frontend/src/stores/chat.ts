import { create } from "zustand";
import { ApiError, api, streamRun } from "../lib/api";
import type { AgentTrace, ChatMessage, Mode, RunEvent, RunResult } from "../lib/types";
import { usePrefs } from "./prefs";
import { useSessions } from "./sessions";

export interface LastRun {
  code: string;
  result: RunResult | null;
  running: boolean;
  error?: string;
}

interface ChatState {
  sessionId: string | null;
  title: string;
  messages: ChatMessage[];
  loading: boolean;
  streaming: boolean;
  error: string | null;
  lastRun: LastRun | null;
  open: (id: string) => Promise<void>;
  reset: () => void;
  send: (content: string, mode?: Mode) => Promise<string | null>;
  stop: () => void;
  runCode: (language: string, code: string) => Promise<RunResult | null>;
}

let controller: AbortController | null = null;

const idleAgents = (): AgentTrace[] =>
  (["context", "solver", "reviewer"] as const).map((agent) => ({ agent, status: "idle", detail: null, duration_ms: null }));

export const useChat = create<ChatState>()((set, get) => ({
  sessionId: null,
  title: "New chat",
  messages: [],
  loading: false,
  streaming: false,
  error: null,
  lastRun: null,

  open: async (id) => {
    if (get().sessionId === id && get().messages.length) return;
    if (get().streaming && get().sessionId === id) return;
    set({ sessionId: id, loading: true, error: null, messages: [] });
    try {
      const session = await api.session(id);
      if (get().sessionId !== id) return;
      set({ title: session.title, messages: session.messages, loading: false });
    } catch (error) {
      set({ loading: false, error: (error as Error).message });
    }
  },

  reset: () => {
    if (get().streaming) get().stop();
    set({ sessionId: null, title: "New chat", messages: [], error: null, loading: false });
  },

  send: async (raw, modeOverride) => {
    const content = raw.trim();
    if (!content || get().streaming) return null;
    const prefs = usePrefs.getState();
    const mode = modeOverride ?? prefs.mode;
    set({ error: null });

    let sessionId = get().sessionId;
    if (!sessionId) {
      try {
        const created = await api.createSession(mode);
        sessionId = created.id;
        useSessions.getState().upsert(created);
        set({ sessionId, title: created.title });
      } catch (error) {
        set({ error: (error as Error).message });
        return null;
      }
    }

    const now = Date.now() / 1000;
    const userId = `local-u-${now}`;
    const assistantId = `local-a-${now}`;
    set((s) => ({
      streaming: true,
      messages: [
        ...s.messages,
        { id: userId, role: "user", content, created_at: now, status: "completed", mode },
        {
          id: assistantId,
          role: "assistant",
          content: "",
          created_at: now,
          status: "streaming",
          mode,
          provider: prefs.provider,
          model: prefs.model,
          agents: idleAgents(),
          context: [],
          review: null,
        },
      ],
    }));

    let currentAssistantId = assistantId;
    const patchAssistant = (patch: (m: ChatMessage) => Partial<ChatMessage>) =>
      set((s) => ({ messages: s.messages.map((m) => (m.id === currentAssistantId ? { ...m, ...patch(m) } : m)) }));

    const onEvent = (event: RunEvent) => {
      switch (event.type) {
        case "run.accepted":
          set((s) => ({
            title: event.session_title,
            messages: s.messages.map((m) => (m.id === userId ? event.user_message : m.id === assistantId ? { ...m, id: event.assistant_message_id } : m)),
          }));
          currentAssistantId = event.assistant_message_id;
          useSessions.getState().upsert({ id: event.session_id, title: event.session_title, mode, preview: content.slice(0, 140) });
          break;
        case "run.started":
          patchAssistant(() => ({ provider: event.provider, model: event.model }));
          break;
        case "agent.status":
          patchAssistant((m) => ({ agents: (m.agents ?? idleAgents()).map((a) => (a.agent === event.agent.agent ? event.agent : a)) }));
          break;
        case "context.files":
          patchAssistant(() => ({ context: event.files }));
          break;
        case "solver.delta":
          patchAssistant((m) => ({ content: m.content + event.text }));
          break;
        case "reviewer.report":
          patchAssistant(() => ({ review: event.review }));
          break;
        case "run.usage":
          patchAssistant(() => ({ usage: event.usage, duration_ms: event.duration_ms }));
          break;
        case "run.completed":
          patchAssistant(() => ({ ...event.message }));
          break;
        case "run.failed":
          patchAssistant(() => ({ ...event.message, status: "error", error: event.error.message }));
          break;
      }
    };

    controller = new AbortController();
    try {
      await streamRun(
        { sessionId, content, mode, provider: prefs.provider, model: prefs.model, review: prefs.review, useContext: prefs.useContext },
        onEvent,
        controller.signal,
      );
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "The run failed unexpectedly.";
      patchAssistant(() => ({ status: "error", error: message }));
    } finally {
      patchAssistant((m) => (m.status === "streaming" ? { status: controller?.signal.aborted ? "stopped" : "completed" } : {}));
      controller = null;
      set({ streaming: false });
      void useSessions.getState().refresh();
    }
    return sessionId;
  },

  stop: () => {
    controller?.abort();
  },

  runCode: async (language, code) => {
    set({ lastRun: { code, result: null, running: true } });
    try {
      const result = await api.run(language, code);
      set({ lastRun: { code, result, running: false } });
      return result;
    } catch (error) {
      set({ lastRun: { code, result: null, running: false, error: (error as Error).message } });
      return null;
    }
  },
}));
