import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, type Api, type ChatMessage, type Mode, type RunEvent } from "./lib/api";
import { classifyUrl, inExtension, readProblem, SAMPLE_PROBLEM, type Problem, type TabState } from "./lib/leetcode";
import { loadSessionFor, saveSessionFor, type Settings } from "./lib/storage";

/** Follows the active tab of this window and reads the LeetCode problem in it. */
export function useLeetCodeTab() {
  const [state, setState] = useState<TabState>({ kind: "loading" });
  const token = useRef(0);
  const current = useRef<{ tabId: number; slug: string } | null>(null);

  const refresh = useCallback(async (delay = 0): Promise<Problem | null> => {
    const mine = ++token.current;
    if (!inExtension) {
      setState({ kind: "problem", tabId: -1, problem: SAMPLE_PROBLEM });
      return SAMPLE_PROBLEM;
    }
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const where = classifyUrl(tab?.url);
    if (!tab?.id || where.kind === "other") {
      current.current = null;
      setState({ kind: "not-leetcode" });
      return null;
    }
    if (where.kind === "contest") {
      current.current = null;
      setState({ kind: "contest", url: tab.url ?? "" });
      return null;
    }
    const changed = current.current?.slug !== where.slug || current.current?.tabId !== tab.id;
    if (changed) setState({ kind: "loading" });
    current.current = { tabId: tab.id, slug: where.slug };
    // LeetCode swaps the editor in after a client-side navigation; give it a moment.
    if (delay) await new Promise((r) => setTimeout(r, delay));
    try {
      const problem = await readProblem(tab.id, where.slug, tab.url ?? "");
      if (mine === token.current) setState({ kind: "problem", tabId: tab.id, problem });
      return problem;
    } catch (e) {
      if (mine === token.current) setState({ kind: "error", slug: where.slug, message: (e as Error).message });
      return null;
    }
  }, []);

  useEffect(() => {
    void refresh();
    if (!inExtension) return;
    const onActivated = () => void refresh();
    const onUpdated = (tabId: number, info: chrome.tabs.TabChangeInfo, tab: chrome.tabs.Tab) => {
      if (!tab.active) return;
      if (info.url) void refresh(900);
      else if (info.status === "complete" && tabId === current.current?.tabId) void refresh(400);
      else if (info.status === "complete" && !current.current) void refresh(400);
    };
    chrome.tabs.onActivated.addListener(onActivated);
    chrome.tabs.onUpdated.addListener(onUpdated);
    return () => {
      chrome.tabs.onActivated.removeListener(onActivated);
      chrome.tabs.onUpdated.removeListener(onUpdated);
    };
  }, [refresh]);

  return { state, refresh };
}

const idleAgents = () =>
  (["context", "solver", "reviewer"] as const).map((agent) => ({ agent, status: "idle" as const, detail: null, duration_ms: null }));

/** One conversation per problem, saved on the API server (it also shows up in the web app's History). */
export function useConversation(api: Api, settings: Settings, problem: Problem | null) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);
  const slug = problem?.slug ?? null;

  // Switching problems: stop any run and load that problem's conversation.
  useEffect(() => {
    controller.current?.abort();
    setMessages([]);
    setSessionId(null);
    setError(null);
    if (!slug) return;
    let cancelled = false;
    setLoading(true);
    (async () => {
      const id = await loadSessionFor(slug);
      if (!id) return;
      try {
        const session = await api.session(id);
        if (!cancelled) {
          setSessionId(id);
          setMessages(session.messages);
        }
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) await saveSessionFor(slug, null);
      }
    })().finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [slug, api]);

  const send = useCallback(
    async (content: string, opts: { mode: Mode; review: boolean; target: "leetcode" | null; title: string }) => {
      if (!slug || streaming) return;
      setError(null);
      let id = sessionId;
      if (!id) {
        try {
          id = (await api.createSession(opts.title, opts.mode)).id;
          setSessionId(id);
          await saveSessionFor(slug, id);
        } catch (e) {
          setError((e as Error).message);
          return;
        }
      }

      const now = Date.now() / 1000;
      const userId = `u-${now}`;
      let assistantId = `a-${now}`;
      setMessages((m) => [
        ...m,
        { id: userId, role: "user", content, created_at: now, status: "completed", mode: opts.mode },
        { id: assistantId, role: "assistant", content: "", created_at: now, status: "streaming", mode: opts.mode, agents: idleAgents(), review: null },
      ]);
      const patch = (fn: (m: ChatMessage) => Partial<ChatMessage>) => setMessages((all) => all.map((m) => (m.id === assistantId ? { ...m, ...fn(m) } : m)));

      const onEvent = (e: RunEvent) => {
        switch (e.type) {
          case "run.accepted": {
            // React runs this updater later, so compare against the id captured now.
            const localId = assistantId;
            setMessages((all) => all.map((m) => (m.id === userId ? e.user_message : m.id === localId ? { ...m, id: e.assistant_message_id } : m)));
            assistantId = e.assistant_message_id;
            break;
          }
          case "run.started":
            patch(() => ({ provider: e.provider, model: e.model }));
            break;
          case "agent.status":
            patch((m) => ({ agents: (m.agents ?? idleAgents()).map((a) => (a.agent === e.agent.agent ? e.agent : a)) }));
            break;
          case "solver.delta":
            patch((m) => ({ content: m.content + e.text }));
            break;
          case "reviewer.report":
            patch(() => ({ review: e.review }));
            break;
          case "run.usage":
            patch(() => ({ usage: e.usage, duration_ms: e.duration_ms }));
            break;
          case "run.completed":
            patch(() => ({ ...e.message }));
            break;
          case "run.failed":
            patch(() => ({ ...e.message, status: "error", error: e.error.message }));
            break;
        }
      };

      const ctrl = new AbortController();
      controller.current = ctrl;
      setStreaming(true);
      try {
        await api.streamRun(
          id,
          { content, mode: opts.mode, provider: settings.provider, model: settings.model, review: opts.review && settings.review, target: opts.target },
          onEvent,
          ctrl.signal,
        );
      } catch (e) {
        patch(() => ({ status: "error", error: (e as Error).message }));
      } finally {
        patch((m) => (m.status === "streaming" ? { status: ctrl.signal.aborted ? "stopped" : "completed" } : {}));
        if (controller.current === ctrl) controller.current = null;
        setStreaming(false);
      }
    },
    [api, sessionId, settings.model, settings.provider, settings.review, slug, streaming],
  );

  const stop = useCallback(() => controller.current?.abort(), []);

  const reset = useCallback(async () => {
    controller.current?.abort();
    setMessages([]);
    setSessionId(null);
    setError(null);
    if (slug) await saveSessionFor(slug, null);
  }, [slug]);

  return { messages, streaming, loading, error, send, stop, reset, sessionId };
}

/** Polls the API until it answers, so the panel can show online/offline. */
export function useApiStatus(api: Api) {
  const [online, setOnline] = useState<boolean | null>(null);
  const check = useCallback(async () => {
    try {
      await api.providers();
      setOnline(true);
    } catch {
      setOnline(false);
    }
  }, [api]);
  useEffect(() => {
    void check();
    // Re-check often while offline so the panel recovers as soon as the API starts.
    const t = window.setInterval(() => void check(), online === false ? 3_000 : 15_000);
    return () => window.clearInterval(t);
  }, [check, online]);
  return { online, check };
}
