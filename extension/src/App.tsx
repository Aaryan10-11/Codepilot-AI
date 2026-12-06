import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, Code2, ExternalLink, Lightbulb, Lock, RefreshCw, RotateCcw, SearchCode, Settings as SettingsIcon, Sparkles, Square, Wrench } from "lucide-react";
import { EditorContext, type EditorBridge } from "./components/code-block";
import { MessageView } from "./components/message";
import { SettingsView } from "./components/settings";
import { Badge, Button, cn, difficultyTone, IconButton, Logo, Skeleton } from "./components/ui";
import { useApiStatus, useConversation, useLeetCodeTab } from "./hooks";
import { createApi } from "./lib/api";
import { inExtension, insertCode, type Problem } from "./lib/leetcode";
import { ACTIONS, buildFollowUp, buildPrompt, type Action } from "./lib/prompts";
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type Settings } from "./lib/storage";

const ACTION_ICONS = { hint: Lightbulb, solve: Sparkles, review: SearchCode, fix: Wrench } as const;

export function App() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [ready, setReady] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    void loadSettings().then((s) => {
      setSettings(s);
      setReady(true);
    });
  }, []);

  const api = useMemo(() => createApi(settings.apiBase), [settings.apiBase]);
  const { online, check } = useApiStatus(api);
  const { state, refresh } = useLeetCodeTab();
  const problem = state.kind === "problem" ? state.problem : null;
  const convo = useConversation(api, settings, ready ? problem : null);

  const bridge = useMemo<EditorBridge>(
    () => ({
      canInsert: inExtension && state.kind === "problem",
      insert: async (code, run) => {
        if (state.kind !== "problem") return { ok: false, message: "Open the problem tab first." };
        const result = await insertCode(state.tabId, code, run);
        void refresh();
        return result;
      },
    }),
    [state, refresh],
  );

  return (
    <EditorContext.Provider value={bridge}>
      <div className="flex h-full flex-col bg-ground">
        {settingsOpen ? (
          <SettingsView
            settings={settings}
            onClose={() => setSettingsOpen(false)}
            onSave={async (s) => {
              await saveSettings(s);
              setSettings(s);
              void check();
            }}
          />
        ) : (
          <>
            <header className="flex h-11 shrink-0 items-center gap-2 border-b border-line-soft pr-2 pl-3">
              <Logo className="h-5 w-5" />
              <span className="text-sm font-semibold tracking-tight text-fg">CodePilot</span>
              <span className="num rounded border border-line px-1 text-2xs text-muted">LeetCode</span>
              <span className="ml-auto flex items-center gap-1.5 text-2xs text-muted" title={online ? "API server connected" : "API server not reachable"}>
                <span className={cn("h-1.5 w-1.5 rounded-full", online ? "bg-positive-ink" : online === false ? "bg-negative" : "bg-muted")} />
                {online ? "Online" : online === false ? "Offline" : "…"}
              </span>
              <IconButton label="New conversation" onClick={() => void convo.reset()} disabled={!convo.messages.length}>
                <RotateCcw className="h-3.5 w-3.5" />
              </IconButton>
              <IconButton label="Settings" onClick={() => setSettingsOpen(true)}>
                <SettingsIcon className="h-3.5 w-3.5" />
              </IconButton>
            </header>

            {online === false ? (
              <div className="shrink-0 border-b border-[#3a2026] bg-[#1d1114] px-3 py-2 text-2xs leading-relaxed text-fg-2">
                Can't reach the API at <span className="num text-fg">{settings.apiBase || "/v1"}</span>. Start it with{" "}
                <span className="num text-fg">uv run uvicorn codepilot.app:create_app --factory</span> in <span className="num">backend/</span>, or change the address in{" "}
                <button type="button" className="underline underline-offset-2 hover:text-fg" onClick={() => setSettingsOpen(true)}>
                  Settings
                </button>
                .
              </div>
            ) : null}

            {state.kind === "loading" ? (
              <LoadingCard />
            ) : state.kind === "not-leetcode" ? (
              <Notice
                icon={<Code2 className="h-4 w-4" />}
                title="Open a LeetCode problem"
                body="CodePilot reads the problem, your selected language and the code in the editor, then helps with hints, reviews or a full solution."
                action={
                  <Button variant="primary" onClick={() => void openUrl("https://leetcode.com/problemset/")}>
                    Browse problems <ExternalLink className="h-3.5 w-3.5" />
                  </Button>
                }
              />
            ) : state.kind === "contest" ? (
              <Notice
                icon={<Lock className="h-4 w-4" />}
                title="Paused during contests"
                body="LeetCode does not allow AI assistance in contests. CodePilot turns itself off on contest pages; open the problem from the problem set after the contest ends."
              />
            ) : state.kind === "error" ? (
              <Notice
                icon={<Code2 className="h-4 w-4" />}
                title="Could not read this problem"
                body={state.message}
                action={
                  <Button onClick={() => void refresh()}>
                    <RefreshCw className="h-3.5 w-3.5" /> Try again
                  </Button>
                }
              />
            ) : (
              <ProblemView problem={state.problem} convo={convo} refresh={refresh} online={online} />
            )}
          </>
        )}
      </div>
    </EditorContext.Provider>
  );
}

function ProblemView({
  problem,
  convo,
  refresh,
  online,
}: {
  problem: Problem;
  convo: ReturnType<typeof useConversation>;
  refresh: (delay?: number) => Promise<Problem | null>;
  online: boolean | null;
}) {
  const [draft, setDraft] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [rereading, setRereading] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const input = useRef<HTMLTextAreaElement>(null);
  const empty = convo.messages.length === 0 && !convo.loading;
  const codeLines = problem.code.trim() ? problem.code.trimEnd().split("\n").length : 0;

  useEffect(() => {
    const el = scroller.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [convo.messages]);

  useEffect(() => setNotice(null), [problem.slug]);

  const title = `LeetCode · ${problem.id}. ${problem.title}`;

  /** Re-read the page right before sending, so the code and language are current. */
  const fresh = useCallback(async () => {
    setRereading(true);
    const p = (await refresh()) ?? problem;
    setRereading(false);
    return p.slug === problem.slug ? p : problem;
  }, [problem, refresh]);

  const run = async (action: Action) => {
    setNotice(null);
    const p = await fresh();
    if (action.needsCode && p.untouched) {
      setNotice(`There's no code of yours to ${action.id === "review" ? "review" : "fix"} yet. Write a solution in the editor first, or ask for a hint.`);
      return;
    }
    stick.current = true;
    await convo.send(buildPrompt(p, action, convo.messages.length === 0), { mode: action.mode, review: action.review, target: "leetcode", title });
  };

  const ask = async () => {
    const question = draft.trim();
    if (!question || convo.streaming) return;
    setDraft("");
    const p = await fresh();
    stick.current = true;
    await convo.send(buildFollowUp(p, question, convo.messages.length === 0), { mode: "explain", review: false, target: null, title });
  };

  useEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [draft]);

  return (
    <>
      <section className="shrink-0 border-b border-line-soft px-3 py-2.5">
        <div className="flex items-center gap-2">
          <span className="num text-xs text-muted">{problem.id}.</span>
          <h1 className="min-w-0 flex-1 truncate text-sm font-semibold text-fg" title={problem.title}>
            {problem.title}
          </h1>
          <Badge tone={difficultyTone(problem.difficulty)}>{problem.difficulty}</Badge>
        </div>
        <div className="mt-1.5 flex items-center gap-2 text-2xs text-muted">
          <span className="num inline-flex h-5 items-center gap-1 rounded border border-line-soft bg-surface px-1.5 text-fg-2">
            <Code2 className="h-3 w-3 text-muted" />
            {problem.language?.name ?? "Unknown language"}
          </span>
          <span className="num">{problem.untouched ? "Starter code" : `Your code · ${codeLines} lines`}</span>
          {problem.tags.length ? <span className="hidden min-w-0 truncate min-[420px]:inline">· {problem.tags.slice(0, 3).join(", ")}</span> : null}
          <IconButton label="Re-read the page" className="ml-auto h-6 w-6" onClick={() => void fresh()} disabled={rereading}>
            <RefreshCw className={cn("h-3 w-3", rereading && "animate-spin")} />
          </IconButton>
        </div>
        {problem.paidOnly && !problem.statement ? <p className="mt-2 text-2xs text-warning">Premium problem: the statement is only available to premium accounts.</p> : null}
      </section>

      <div
        ref={scroller}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}
        className="min-h-0 flex-1 overflow-y-auto"
      >
        {convo.loading ? (
          <div className="space-y-2.5 p-4">
            <Skeleton className="ml-auto h-8 w-1/2" />
            <Skeleton className="w-3/4" />
            <Skeleton className="w-2/3" />
          </div>
        ) : empty ? (
          <div className="px-3 py-4">
            <p className="px-1 text-sm text-fg">How do you want to work on it?</p>
            <p className="mt-0.5 px-1 text-2xs text-muted">Each action reads your editor first, so it always sees your latest code.</p>
            <div className="mt-3 grid grid-cols-1 gap-2 min-[380px]:grid-cols-2">
              {ACTIONS.map((a) => {
                const Icon = ACTION_ICONS[a.id];
                const disabled = a.needsCode && problem.untouched;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => void run(a)}
                    disabled={convo.streaming || online === false}
                    className={cn(
                      "group rounded-lg border p-3 text-left transition-colors disabled:opacity-45",
                      a.id === "solve" ? "border-line bg-raised hover:bg-hover" : "border-line-soft bg-surface hover:border-line hover:bg-raised",
                    )}
                  >
                    <span className="flex items-center gap-2 text-sm font-medium text-fg">
                      <Icon className="h-3.5 w-3.5 text-muted group-hover:text-fg" />
                      {a.label}
                    </span>
                    <span className={cn("mt-1 block text-2xs leading-snug", disabled ? "text-muted/70" : "text-muted")}>{disabled ? "Write some code first" : a.description}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="space-y-5 px-3 py-4">
            {convo.messages.map((m) => (
              <MessageView key={m.id} message={m} />
            ))}
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-line-soft px-3 pt-2 pb-3">
        {notice || convo.error ? <p className="mb-2 text-2xs leading-relaxed text-warning">{notice ?? convo.error}</p> : null}
        {!empty ? (
          <div className="scrollbar-none mb-2 flex gap-1.5 overflow-x-auto">
            {ACTIONS.map((a) => {
              const Icon = ACTION_ICONS[a.id];
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => void run(a)}
                  disabled={convo.streaming || online === false}
                  className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md border border-line-soft bg-surface px-2 text-2xs text-fg-2 transition-colors hover:border-line hover:text-fg disabled:opacity-45"
                >
                  <Icon className="h-3 w-3 text-muted" />
                  {a.label}
                </button>
              );
            })}
          </div>
        ) : null}
        <div className="flex items-end gap-2 rounded-lg border border-line bg-surface p-1.5 pl-2.5 focus-within:border-[#34343a]">
          <textarea
            ref={input}
            rows={1}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void ask();
              }
            }}
            placeholder="Ask about this problem…"
            className="max-h-[140px] min-h-[26px] flex-1 resize-none bg-transparent py-1 text-sm text-fg placeholder:text-muted focus:outline-none"
          />
          {convo.streaming ? (
            <IconButton label="Stop" onClick={convo.stop} className="bg-raised text-fg">
              <Square className="h-3 w-3 fill-current" />
            </IconButton>
          ) : (
            <button
              type="button"
              aria-label="Send"
              title="Send (Enter)"
              onClick={() => void ask()}
              disabled={!draft.trim() || online === false}
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-fg text-ground transition-colors hover:bg-white disabled:bg-hover disabled:text-muted"
            >
              <ArrowUp className="h-3.5 w-3.5" strokeWidth={2.25} />
            </button>
          )}
        </div>
      </div>
    </>
  );
}

function LoadingCard() {
  return (
    <div className="space-y-2.5 border-b border-line-soft px-3 py-3">
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="w-1/3" />
    </div>
  );
}

function Notice({ icon, title, body, action }: { icon: React.ReactNode; title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
      <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-raised text-muted">{icon}</div>
      <p className="text-sm font-medium text-fg">{title}</p>
      <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted">{body}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

async function openUrl(url: string) {
  if (inExtension) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) await chrome.tabs.update(tab.id, { url });
    else await chrome.tabs.create({ url });
  } else window.open(url, "_blank", "noopener");
}
