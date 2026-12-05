import { FileCode2, FolderGit2, Play, RefreshCw, Search, ShieldCheck, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import type { AgentId, AgentTrace, ChatMessage } from "../../lib/types";
import { cn, formatMs, formatNumber, timeAgo } from "../../lib/utils";
import { useChat } from "../../stores/chat";
import { usePrefs } from "../../stores/prefs";
import { useSystem } from "../../stores/system";
import { RunOutput } from "../run-output";
import { AgentStatusIcon, SectionLabel } from "../ui/primitives";

const AGENTS: Record<AgentId, { label: string; role: string; icon: typeof Search }> = {
  context: { label: "Context", role: "Retrieves relevant code", icon: Search },
  solver: { label: "Solver", role: "Writes the answer", icon: Sparkles },
  reviewer: { label: "Reviewer", role: "Checks correctness & complexity", icon: ShieldCheck },
};

export function InsightsPanel() {
  const messages = useChat((s) => s.messages);
  const lastRun = useChat((s) => s.lastRun);
  const { review, useContext } = usePrefs();
  const last = [...messages].reverse().find((m) => m.role === "assistant");

  return (
    <aside className="hidden w-[300px] shrink-0 flex-col gap-6 overflow-y-auto border-l border-line-soft px-4 py-5 xl:flex">
      <section>
        <SectionLabel>Agent pipeline</SectionLabel>
        <AgentList message={last} review={review} useContext={useContext} />
      </section>

      <section>
        <SectionLabel action={last?.context?.length ? <span className="num text-2xs text-muted">{last.context.length}</span> : null}>Context</SectionLabel>
        {last?.context?.length ? (
          <ul className="space-y-1">
            {last.context.map((f) => (
              <li key={`${f.path}:${f.start_line}`}>
                <Link
                  to={`/codebase?path=${encodeURIComponent(f.path)}&line=${f.start_line}`}
                  className="flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-raised"
                  title={f.path}
                >
                  <FileCode2 className="h-3.5 w-3.5 shrink-0 text-muted" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs text-fg-2">{f.path.split("/").pop()}</span>
                    <span className="num block truncate text-2xs text-muted">
                      {f.path.split("/").slice(0, -1).join("/") || "."} · L{f.start_line}–{f.end_line}
                    </span>
                  </span>
                  <ScoreBar value={f.score} />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-1 text-xs leading-relaxed text-muted">
            {!useContext
              ? "Codebase context is off for new messages."
              : last
                ? "No workspace file was relevant enough to include."
                : "Files the Context agent retrieves will appear here."}
          </p>
        )}
      </section>

      <section>
        <SectionLabel>Code runner</SectionLabel>
        {lastRun ? (
          lastRun.running ? (
            <p className="flex items-center gap-2 px-1 text-xs text-muted">
              <span className="pulse h-1.5 w-1.5 rounded-full bg-fg-2" /> Running…
            </p>
          ) : (
            <RunOutput result={lastRun.result} error={lastRun.error} className="overflow-hidden rounded-lg border border-line-soft bg-surface" />
          )
        ) : (
          <RunnerHint />
        )}
      </section>

      <WorkspaceCard />
    </aside>
  );
}

function AgentList({ message, review, useContext }: { message?: ChatMessage; review: boolean; useContext: boolean }) {
  const traces: AgentTrace[] =
    message?.agents ??
    (["context", "solver", "reviewer"] as const).map((agent) => ({ agent, status: "idle" as const, detail: null, duration_ms: null }));
  return (
    <ol className="relative space-y-0.5">
      {traces.map((t, i) => {
        const meta = AGENTS[t.agent];
        const disabled = !message && ((t.agent === "reviewer" && !review) || (t.agent === "context" && !useContext));
        return (
          <li key={t.agent} className={cn("relative flex gap-3 rounded-md px-2 py-2", t.status === "running" && "bg-raised")}>
            {i < traces.length - 1 ? <span className="absolute top-8 bottom-[-6px] left-[17.5px] w-px bg-line" aria-hidden="true" /> : null}
            <AgentStatusIcon status={t.status} className="relative z-10 mt-px bg-ground" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className={cn("text-xs font-medium", disabled ? "text-muted" : "text-fg")}>{meta.label}</span>
                <span className="num ml-auto text-2xs text-muted">{t.duration_ms != null ? formatMs(t.duration_ms) : t.status === "running" ? "…" : disabled ? "off" : ""}</span>
              </div>
              <p className="mt-0.5 line-clamp-2 text-2xs leading-relaxed text-muted">{t.detail ?? meta.role}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function ScoreBar({ value }: { value: number }) {
  return (
    <span className="flex w-10 shrink-0 flex-col items-end gap-1" title={`Relevance ${(value * 100).toFixed(0)}%`}>
      <span className="num text-2xs text-muted">{(value * 100).toFixed(0)}</span>
      <span className="h-px w-full bg-line">
        <span className="block h-px bg-fg-2" style={{ width: `${Math.max(6, value * 100)}%` }} />
      </span>
    </span>
  );
}

function RunnerHint() {
  const execution = useSystem((s) => s.execution);
  return (
    <div className="flex items-start gap-2.5 px-1 text-xs leading-relaxed text-muted">
      <Play className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      {execution?.enabled ? (
        <span>
          Press <span className="text-fg-2">Run</span> on any Python or JavaScript block. Output shows here, sandboxed with a {execution.timeout_seconds}s limit.
        </span>
      ) : (
        <span>The code runner is disabled on this server.</span>
      )}
    </div>
  );
}

function WorkspaceCard() {
  const { workspace, reindex, reindexing } = useSystem();
  const top = workspace
    ? Object.entries(workspace.languages)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
    : [];
  const total = top.reduce((n, [, c]) => n + c, 0) || 1;
  return (
    <section>
      <SectionLabel>Project</SectionLabel>
      <div className="rounded-lg border border-line-soft bg-surface p-3.5">
        <div className="flex items-center gap-2">
          <FolderGit2 className="h-4 w-4 text-muted" />
          <Link to="/codebase" className="truncate text-sm font-medium text-fg hover:underline">
            {workspace?.name ?? "Workspace"}
          </Link>
          <button
            type="button"
            onClick={() => void reindex()}
            disabled={reindexing}
            className="ml-auto rounded p-1 text-muted hover:bg-raised hover:text-fg"
            aria-label="Re-index workspace"
            title="Re-index workspace"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", reindexing && "animate-spin")} />
          </button>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-y-2 text-2xs">
          <dt className="text-muted">Files</dt>
          <dd className="num text-right text-fg-2">{formatNumber(workspace?.files)}</dd>
          <dt className="text-muted">Chunks</dt>
          <dd className="num text-right text-fg-2">{formatNumber(workspace?.chunks)}</dd>
          <dt className="text-muted">Retrieval</dt>
          <dd className="num text-right text-fg-2">{workspace?.retrieval ?? "—"}</dd>
          <dt className="text-muted">Indexed</dt>
          <dd className="num text-right text-fg-2">{workspace?.indexed_at ? timeAgo(workspace.indexed_at) : "—"}</dd>
        </dl>
        {top.length ? (
          <>
            <div className="mt-3 flex h-1 gap-0.5 overflow-hidden rounded-full">
              {top.map(([lang, count], i) => (
                <span key={lang} style={{ width: `${(count / total) * 100}%`, opacity: 1 - i * 0.22 }} className="h-full bg-fg-2" />
              ))}
            </div>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
              {top.map(([lang, count]) => (
                <span key={lang} className="text-2xs text-muted">
                  {lang} <span className="num text-fg-2">{count}</span>
                </span>
              ))}
            </div>
          </>
        ) : null}
      </div>
    </section>
  );
}
