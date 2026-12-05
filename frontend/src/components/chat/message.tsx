import { memo, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CircleStop, Copy, Check, FileCode2 } from "lucide-react";
import { Link } from "react-router-dom";
import { splitSections } from "../../lib/sections";
import type { ChatMessage, ReviewReport } from "../../lib/types";
import { clockTime, cn, formatMs, formatNumber, MODES } from "../../lib/utils";
import { shortModel } from "../../stores/system";
import { Badge, Logo, Skeleton } from "../ui/primitives";
import { Markdown } from "./markdown";

export const MessageView = memo(function MessageView({ message }: { message: ChatMessage }) {
  return message.role === "user" ? <UserMessage message={message} /> : <AssistantMessage message={message} />;
});

function UserMessage({ message }: { message: ChatMessage }) {
  const mode = MODES.find((m) => m.id === message.mode);
  return (
    <div className="rise flex justify-end">
      <div className="max-w-[min(680px,90%)]">
        <div className="mb-1.5 flex items-center justify-end gap-2 text-2xs text-muted">
          {mode ? <span className="font-medium tracking-[0.06em] uppercase">{mode.label}</span> : null}
          <span className="num">{clockTime(message.created_at)}</span>
        </div>
        <div className="rounded-lg border border-line-soft bg-raised px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap text-fg">{message.content}</div>
      </div>
    </div>
  );
}

function AssistantMessage({ message }: { message: ChatMessage }) {
  const streaming = message.status === "streaming";
  const { lead, sections } = useMemo(() => splitSections(message.content), [message.content]);
  const tabbed = sections.length >= 2;
  const [tab, setTab] = useState(0);
  const [pinned, setPinned] = useState(false);
  const [copied, setCopied] = useState(false);

  // While streaming, follow the newest section unless the user picked a tab.
  useEffect(() => {
    if (streaming && !pinned && sections.length) setTab(sections.length - 1);
  }, [streaming, pinned, sections.length]);
  useEffect(() => {
    if (!streaming && !pinned) setTab(0);
  }, [streaming, pinned]);

  const active = sections[Math.min(tab, sections.length - 1)];
  const waiting = streaming && !message.content;
  const runningAgent = message.agents?.find((a) => a.status === "running");

  const copy = async () => {
    await navigator.clipboard.writeText(message.content).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <article className="rise group">
      <header className="mb-3 flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <Logo className="h-6 w-6" />
        <span className="text-sm font-semibold text-fg">CodePilot</span>
        {message.model ? <span className="num truncate text-xs text-muted">{shortModel(message.model)}</span> : null}
        <span className="ml-auto flex items-center gap-3 text-2xs text-muted">
          {message.duration_ms ? <span className="num">{formatMs(message.duration_ms)}</span> : null}
          {message.usage ? <span className="num">{formatNumber(message.usage.total_tokens)} tok</span> : null}
          {!streaming && message.content ? (
            <button type="button" onClick={() => void copy()} className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 hover:text-fg focus-visible:opacity-100">
              {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copied ? "Copied" : "Copy"}
            </button>
          ) : null}
        </span>
      </header>

      {message.context && message.context.length > 0 ? (
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          <span className="text-2xs text-muted">Grounded in</span>
          {message.context.map((f) => (
            <Link
              key={`${f.path}:${f.start_line}`}
              to={`/codebase?path=${encodeURIComponent(f.path)}&line=${f.start_line}`}
              className="num inline-flex h-6 items-center gap-1.5 rounded-md border border-line-soft bg-surface px-2 text-2xs text-fg-2 hover:border-line hover:text-fg"
            >
              <FileCode2 className="h-3 w-3 text-muted" />
              {f.path.split("/").pop()}
              <span className="text-muted">
                {f.start_line}–{f.end_line}
              </span>
            </Link>
          ))}
        </div>
      ) : null}

      {waiting ? (
        <div className="space-y-2.5 py-1">
          <p className="flex items-center gap-2 text-xs text-muted">
            <span className="pulse h-1.5 w-1.5 rounded-full bg-fg-2" />
            {runningAgent?.detail ?? (runningAgent ? `${runningAgent.agent} agent working…` : "Starting…")}
          </p>
          <Skeleton className="w-[72%]" />
          <Skeleton className="w-[54%]" />
          <Skeleton className="w-[63%]" />
        </div>
      ) : tabbed ? (
        <div className="overflow-hidden rounded-lg border border-line-soft bg-surface">
          {lead ? <Markdown content={lead} className="border-b border-line-soft px-5 pt-4 pb-1" /> : null}
          <div role="tablist" className="scrollbar-none flex items-center gap-5 overflow-x-auto border-b border-line-soft px-5">
            {sections.map((s, i) => (
              <button
                key={`${s.title}-${i}`}
                type="button"
                role="tab"
                aria-selected={i === tab}
                className="tab shrink-0"
                onClick={() => {
                  setTab(i);
                  setPinned(true);
                }}
              >
                {s.title}
                {streaming && i === sections.length - 1 ? <span className="pulse ml-1.5 inline-block h-1 w-1 rounded-full bg-fg-2 align-middle" /> : null}
              </button>
            ))}
          </div>
          <div className="px-5 pt-4 pb-3">
            <Markdown content={active?.body || "_Writing…_"} streaming={streaming && tab === sections.length - 1} />
          </div>
        </div>
      ) : (
        <Markdown content={message.content} streaming={streaming} />
      )}

      {message.status === "error" ? (
        <div className="mt-3 flex items-start gap-2.5 rounded-lg border border-[#3a2026] bg-[#1d1114] px-3.5 py-3 text-sm text-fg-2">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-negative" />
          <div>
            <p className="font-medium text-fg">The run failed</p>
            <p className="mt-0.5 text-muted">{message.error ?? "Unknown error."}</p>
          </div>
        </div>
      ) : null}
      {message.status === "stopped" ? (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted">
          <CircleStop className="h-3.5 w-3.5" /> Stopped before the answer finished.
        </p>
      ) : null}

      {message.review ? <KeyPoints review={message.review} /> : streaming && message.agents?.find((a) => a.agent === "reviewer" && a.status === "running") ? <ReviewPending /> : null}
    </article>
  );
}

function ReviewPending() {
  return (
    <div className="mt-4 rounded-lg border border-line-soft bg-surface px-4 py-3.5">
      <p className="flex items-center gap-2 text-xs text-muted">
        <span className="pulse h-1.5 w-1.5 rounded-full bg-fg-2" /> Reviewer is checking the answer…
      </p>
    </div>
  );
}

export function KeyPoints({ review, compact }: { review: ReviewReport; compact?: boolean }) {
  const verdict =
    review.verdict === "approved"
      ? { tone: "positive" as const, label: "Approved" }
      : review.verdict === "changes_requested"
        ? { tone: "warning" as const, label: "Changes requested" }
        : { tone: "neutral" as const, label: "Reviewed" };
  const rows = [
    { k: "Approach", v: review.approach },
    { k: "Time", v: review.time_complexity, mono: true },
    { k: "Space", v: review.space_complexity, mono: true },
  ].filter((r) => r.v);

  return (
    <section className={cn("rounded-lg border border-line-soft bg-surface", compact ? "" : "mt-4")}>
      <div className="flex items-center gap-2 border-b border-line-soft px-4 py-2.5">
        <h4 className="text-[13px] font-semibold text-fg">Key points</h4>
        <span className="text-2xs text-muted">from the Reviewer agent</span>
        <Badge tone={verdict.tone} dot className="ml-auto">
          {verdict.label}
        </Badge>
      </div>
      <dl className="divide-y divide-line-soft">
        {rows.map((r) => (
          <div key={r.k} className="grid grid-cols-[88px_1fr] gap-3 px-4 py-2.5 text-sm">
            <dt className="text-muted">{r.k}</dt>
            <dd className={cn("text-fg-2", r.mono && "num text-fg")}>{r.v}</dd>
          </div>
        ))}
        {review.summary ? (
          <div className="grid grid-cols-[88px_1fr] gap-3 px-4 py-2.5 text-sm">
            <dt className="text-muted">Why it works</dt>
            <dd className="text-fg-2">{review.summary}</dd>
          </div>
        ) : null}
      </dl>
      {review.findings.length ? (
        <ul className="space-y-1.5 border-t border-line-soft px-4 py-3">
          {review.findings.map((f, i) => (
            <li key={i} className="flex items-start gap-2.5 text-sm text-fg-2">
              <Badge tone={f.severity === "critical" || f.severity === "major" ? "negative" : f.severity === "minor" ? "warning" : "neutral"} className="mt-px w-[58px] justify-center">
                {f.severity}
              </Badge>
              <span>{f.message}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
