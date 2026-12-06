import { memo, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Check, CircleStop, Copy } from "lucide-react";
import type { ChatMessage, ReviewReport } from "../lib/api";
import { displayUserMessage } from "../lib/prompts";
import { splitSections } from "../lib/sections";
import { Markdown } from "./markdown";
import { Badge, cn, formatMs, Logo, shortModel, Skeleton } from "./ui";

export const MessageView = memo(function MessageView({ message }: { message: ChatMessage }) {
  return message.role === "user" ? <UserMessage message={message} /> : <AssistantMessage message={message} />;
});

function UserMessage({ message }: { message: ChatMessage }) {
  const { headline, question } = displayUserMessage(message.content);
  // "1. Two Sum · Solve · Python3" → show the action and language; the problem is in the header.
  const [, action, lang] = headline.split(" · ");
  return (
    <div className="rise flex justify-end">
      <div className="max-w-[90%] rounded-lg border border-line-soft bg-raised px-3 py-2 text-sm text-fg">
        {action ? (
          <p className="flex items-center gap-2">
            <span className="font-medium">{action === "Question" ? "Question" : action}</span>
            {lang ? <span className="num text-2xs text-muted">{lang}</span> : null}
          </p>
        ) : null}
        {question || !action ? <p className={cn("whitespace-pre-wrap text-fg-2", action && "mt-1")}>{question ?? headline}</p> : null}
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

  useEffect(() => {
    if (streaming && !pinned && sections.length) setTab(sections.length - 1);
  }, [streaming, pinned, sections.length]);
  useEffect(() => {
    if (!streaming && !pinned) setTab(0);
  }, [streaming, pinned]);

  const active = sections[Math.min(tab, sections.length - 1)];
  const running = message.agents?.find((a) => a.status === "running");

  const copy = async () => {
    await navigator.clipboard.writeText(message.content).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <article className="rise group">
      <header className="mb-2 flex items-center gap-2">
        <Logo className="h-5 w-5" />
        <span className="text-xs font-semibold text-fg">CodePilot</span>
        {message.model ? <span className="num min-w-0 truncate text-2xs text-muted">{shortModel(message.model)}</span> : null}
        <span className="ml-auto flex shrink-0 items-center gap-2.5 text-2xs text-muted">
          {message.duration_ms ? <span className="num">{formatMs(message.duration_ms)}</span> : null}
          {!streaming && message.content ? (
            <button type="button" onClick={() => void copy()} className="flex items-center gap-1 hover:text-fg">
              {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copied ? "Copied" : "Copy"}
            </button>
          ) : null}
        </span>
      </header>

      {streaming && !message.content ? (
        <div className="space-y-2.5 py-1">
          <p className="flex items-center gap-2 text-xs text-muted">
            <span className="pulse h-1.5 w-1.5 rounded-full bg-fg-2" />
            {running?.detail ?? "Starting…"}
          </p>
          <Skeleton className="w-[72%]" />
          <Skeleton className="w-[54%]" />
          <Skeleton className="w-[63%]" />
        </div>
      ) : tabbed ? (
        <div className="overflow-hidden rounded-lg border border-line-soft bg-surface">
          {lead ? <Markdown content={lead} className="border-b border-line-soft px-3.5 pt-3 pb-1" /> : null}
          <div role="tablist" className="scrollbar-none flex items-center gap-4 overflow-x-auto border-b border-line-soft px-3.5">
            {sections.map((s, i) => (
              <button
                key={`${s.title}-${i}`}
                type="button"
                role="tab"
                aria-selected={i === tab}
                className="tab !h-8 shrink-0 !text-xs"
                onClick={() => {
                  setTab(i);
                  setPinned(true);
                }}
              >
                {s.title}
                {streaming && i === sections.length - 1 ? <span className="pulse ml-1 inline-block h-1 w-1 rounded-full bg-fg-2" /> : null}
              </button>
            ))}
          </div>
          <div className="px-3.5 pt-3 pb-2">
            <Markdown content={active?.body || "_Writing…_"} streaming={streaming && tab === sections.length - 1} />
          </div>
        </div>
      ) : (
        <Markdown content={message.content} streaming={streaming} />
      )}

      {message.status === "error" ? (
        <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-[#3a2026] bg-[#1d1114] px-3 py-2.5 text-xs text-fg-2">
          <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0 text-negative" />
          <div>
            <p className="font-medium text-fg">The run failed</p>
            <p className="mt-0.5 text-muted">{message.error ?? "Unknown error."}</p>
          </div>
        </div>
      ) : null}
      {message.status === "stopped" ? (
        <p className="mt-2.5 flex items-center gap-1.5 text-2xs text-muted">
          <CircleStop className="h-3 w-3" /> Stopped before the answer finished.
        </p>
      ) : null}

      {message.review && message.review.verdict !== "not_applicable" ? (
        <KeyPoints review={message.review} />
      ) : streaming && message.agents?.some((a) => a.agent === "reviewer" && a.status === "running") ? (
        <p className="mt-3 flex items-center gap-2 rounded-lg border border-line-soft bg-surface px-3 py-2.5 text-2xs text-muted">
          <span className="pulse h-1.5 w-1.5 rounded-full bg-fg-2" /> Reviewer is checking the answer…
        </p>
      ) : null}
    </article>
  );
}

function KeyPoints({ review }: { review: ReviewReport }) {
  const verdict = review.verdict === "approved" ? { tone: "positive" as const, label: "Approved" } : { tone: "warning" as const, label: "Changes requested" };
  const rows = [
    { k: "Approach", v: review.approach },
    { k: "Time", v: review.time_complexity, mono: true },
    { k: "Space", v: review.space_complexity, mono: true },
    { k: "Why", v: review.summary },
  ].filter((r) => r.v);
  return (
    <section className="mt-3 rounded-lg border border-line-soft bg-surface">
      <div className="flex items-center gap-2 border-b border-line-soft px-3 py-2">
        <h4 className="text-xs font-semibold text-fg">Key points</h4>
        <span className="text-2xs text-muted">Reviewer</span>
        <Badge tone={verdict.tone} dot className="ml-auto">
          {verdict.label}
        </Badge>
      </div>
      <dl className="divide-y divide-line-soft">
        {rows.map((r) => (
          <div key={r.k} className="grid grid-cols-[68px_1fr] gap-2 px-3 py-2 text-xs">
            <dt className="text-muted">{r.k}</dt>
            <dd className={cn("text-fg-2", r.mono && "num text-fg")}>{r.v}</dd>
          </div>
        ))}
      </dl>
      {review.findings.length ? (
        <ul className="space-y-1.5 border-t border-line-soft px-3 py-2.5">
          {review.findings.map((f, i) => (
            <li key={i} className="flex items-start gap-2 text-xs text-fg-2">
              <Badge tone={f.severity === "critical" || f.severity === "major" ? "negative" : f.severity === "minor" ? "warning" : "neutral"} className="mt-px w-[52px] justify-center">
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
