import { X } from "lucide-react";
import type { RunResult } from "../lib/types";
import { formatMs } from "../lib/utils";
import { Badge } from "./ui/primitives";

export function RunOutput({ result, error, onClose, className }: { result: RunResult | null; error?: string | null; onClose?: () => void; className?: string }) {
  const tone = error ? "negative" : result?.status === "passed" ? "positive" : result?.status === "timeout" ? "warning" : "negative";
  const label = error ? "Error" : result?.status === "passed" ? "Exited 0" : result?.status === "timeout" ? "Timed out" : `Exited ${result?.exit_code ?? "?"}`;
  return (
    <div className={className ?? "border-t border-line-soft bg-[#0c0c0e]"}>
      <div className="flex h-8 items-center gap-2 px-3">
        <span className="text-2xs font-medium tracking-[0.06em] text-muted uppercase">Output</span>
        <Badge tone={tone} dot>
          {label}
        </Badge>
        {result ? <span className="num text-2xs text-muted">{formatMs(result.duration_ms)}</span> : null}
        {onClose ? (
          <button type="button" onClick={onClose} className="ml-auto rounded p-1 text-muted hover:text-fg" aria-label="Close output">
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>
      <pre className="num max-h-64 overflow-auto px-3 pb-3 text-xs leading-relaxed whitespace-pre-wrap text-fg-2">
        {error ? <span className="text-negative">{error}</span> : null}
        {result?.stdout}
        {result?.stderr ? <span className="text-negative">{result.stderr}</span> : null}
        {result && !result.stdout && !result.stderr ? <span className="text-muted">(no output)</span> : null}
      </pre>
    </div>
  );
}
