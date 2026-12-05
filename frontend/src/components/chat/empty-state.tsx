import { ArrowUpRight } from "lucide-react";
import type { Mode } from "../../lib/types";
import { formatNumber } from "../../lib/utils";
import { useSystem } from "../../stores/system";
import { useUI } from "../../stores/ui";
import { useActiveModel } from "../ui/model-picker";

const SUGGESTIONS: Array<{ mode: Mode; label: string; prompt: string }> = [
  { mode: "dsa", label: "DSA", prompt: "Design an LRU cache with O(1) get and put. Explain the trade-offs." },
  { mode: "explain", label: "Explain", prompt: "How does the provider registry in this project pick and retry an LLM provider?" },
  { mode: "debug", label: "Debug", prompt: "Why does this raise KeyError?\n\ncounts = {}\nfor w in 'a b a'.split():\n    counts[w] += 1" },
  { mode: "review", label: "Review", prompt: "Review this function for correctness and style:\n\ndef avg(xs):\n    return sum(xs) / len(xs)" },
];

export function ChatEmptyState() {
  const setDraft = useUI((s) => s.setDraft);
  const workspace = useSystem((s) => s.workspace);
  const online = useSystem((s) => s.online);
  const active = useActiveModel();

  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-1 flex-col justify-center px-6 pt-10 pb-6">
      <p className="text-2xs font-medium tracking-[0.08em] text-muted uppercase">Multi-agent coding assistant</p>
      <h1 className="mt-2 text-[26px] font-semibold tracking-tight text-fg">What are we building today?</h1>
      <p className="mt-2 max-w-[560px] text-sm leading-relaxed text-muted">
        A Context agent pulls relevant code from your workspace, the Solver writes the answer, and a Reviewer checks it for correctness and complexity.
      </p>

      <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-3 border-y border-line-soft py-3.5">
        <Stat label="Model" value={active ? `${active.model.split("/").pop()?.replace(/:latest$/, "")}` : online === false ? "Backend offline" : "—"} />
        <Stat label="Runtime" value={active ? (active.local ? "Local · Ollama" : "Cloud") : "—"} />
        <Stat label="Indexed files" value={formatNumber(workspace?.files)} />
        <Stat label="Chunks" value={formatNumber(workspace?.chunks)} />
      </dl>

      <div className="mt-6 grid gap-2 sm:grid-cols-2">
        {SUGGESTIONS.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => setDraft({ text: s.prompt, mode: s.mode, autoSend: true })}
            className="group flex flex-col items-start gap-1.5 rounded-lg border border-line-soft bg-surface px-4 py-3 text-left transition-colors hover:border-line hover:bg-[#121215]"
          >
            <span className="flex w-full items-center text-2xs font-medium tracking-[0.06em] text-muted uppercase">
              {s.label}
              <ArrowUpRight className="ml-auto h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
            </span>
            <span className="line-clamp-2 text-sm text-fg-2 group-hover:text-fg">{s.prompt.split("\n")[0]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-2xs text-muted">{label}</dt>
      <dd className="num mt-0.5 max-w-[220px] truncate text-sm text-fg">{value}</dd>
    </div>
  );
}
