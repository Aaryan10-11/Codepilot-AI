import { useState } from "react";
import { Check, Copy, Loader2, Maximize2, Minimize2, Play } from "lucide-react";
import { codeTheme, Highlighter, prismLanguage } from "../../lib/highlight";
import type { RunResult } from "../../lib/types";
import { cn, languageLabel, runnableLanguage } from "../../lib/utils";
import { useChat } from "../../stores/chat";
import { useSystem } from "../../stores/system";
import { RunOutput } from "../run-output";

export function CodeBlock({ language, code, showLineNumbers = true }: { language: string; code: string; showLineNumbers?: boolean }) {
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const runCode = useChat((s) => s.runCode);
  const execution = useSystem((s) => s.execution);
  const runnable = runnableLanguage(language);
  const canRun = Boolean(runnable && execution?.enabled && execution.languages.includes(runnable));
  const lines = code.split("\n").length;
  const collapsible = lines > 28;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard can be blocked by the browser; leave the label unchanged.
    }
  };

  const run = async () => {
    if (!runnable) return;
    setRunning(true);
    setRunError(null);
    const r = await runCode(runnable, code);
    if (r) setResult(r);
    else setRunError(useChat.getState().lastRun?.error ?? "Run failed");
    setRunning(false);
  };

  return (
    <div className="not-prose my-3 overflow-hidden rounded-lg border border-line-soft bg-surface">
      <div className="flex h-9 items-center gap-1 border-b border-line-soft pr-1.5 pl-3">
        <span className="num text-xs text-muted">{languageLabel(language)}</span>
        <span className="num ml-2 text-2xs text-muted/70">{lines} lines</span>
        <div className="ml-auto flex items-center gap-0.5">
          <ToolbarButton onClick={() => void copy()} label={copied ? "Copied" : "Copy"}>
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          </ToolbarButton>
          {canRun ? (
            <ToolbarButton onClick={() => void run()} label={running ? "Running" : "Run"} disabled={running}>
              {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            </ToolbarButton>
          ) : null}
          {collapsible ? (
            <ToolbarButton onClick={() => setExpanded((v) => !v)} label={expanded ? "Collapse" : "Expand"} iconOnly>
              {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </ToolbarButton>
          ) : null}
        </div>
      </div>
      <div className={cn("overflow-auto py-3", collapsible && !expanded && "max-h-[460px]")}>
        <Highlighter
          language={prismLanguage(language)}
          style={codeTheme}
          showLineNumbers={showLineNumbers && lines > 1}
          lineNumberStyle={{ minWidth: "2.6em", paddingRight: "1.2em", color: "#4f5158", textAlign: "right", userSelect: "none" }}
          customStyle={{ margin: 0, padding: "0 16px 0 8px", background: "transparent" }}
        >
          {code}
        </Highlighter>
      </div>
      {result || runError ? <RunOutput result={result} error={runError} onClose={() => (setResult(null), setRunError(null))} /> : null}
    </div>
  );
}

function ToolbarButton({
  onClick,
  label,
  children,
  disabled,
  iconOnly,
}: {
  onClick: () => void;
  label: string;
  children: React.ReactNode;
  disabled?: boolean;
  iconOnly?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs text-muted transition-colors hover:bg-raised hover:text-fg disabled:opacity-60"
    >
      {children}
      {iconOnly ? null : <span>{label}</span>}
    </button>
  );
}
