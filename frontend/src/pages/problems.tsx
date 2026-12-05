import { useEffect, useMemo, useState } from "react";
import { Loader2, MessageSquareText, Play, RotateCcw, Search } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { CodeEditor } from "../components/editor/code-editor";
import { RunOutput } from "../components/run-output";
import { Topbar } from "../components/shell/topbar";
import { Markdown } from "../components/chat/markdown";
import { Badge, Button, Kbd } from "../components/ui/primitives";
import { PROBLEMS, type Difficulty, type Problem } from "../data/problems";
import { api } from "../lib/api";
import type { RunResult } from "../lib/types";
import { cn } from "../lib/utils";
import { useChat } from "../stores/chat";
import { useSystem } from "../stores/system";
import { useUI } from "../stores/ui";

const STORAGE = "codepilot-solutions";
const TONE: Record<Difficulty, "positive" | "warning" | "negative"> = { Easy: "positive", Medium: "warning", Hard: "negative" };

function loadSolutions(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(STORAGE) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

export function ProblemsPage() {
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState("");
  const [difficulty, setDifficulty] = useState<Difficulty | "All">("All");
  const problem = PROBLEMS.find((p) => p.id === params.get("id")) ?? PROBLEMS[0];
  const [solutions, setSolutions] = useState(loadSolutions);
  const code = solutions[problem.id] ?? problem.starter;
  const [result, setResult] = useState<RunResult | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const execution = useSystem((s) => s.execution);
  const setDraft = useUI((s) => s.setDraft);
  const navigate = useNavigate();

  useEffect(() => {
    setResult(null);
    setRunError(null);
  }, [problem.id]);

  useEffect(() => {
    localStorage.setItem(STORAGE, JSON.stringify(solutions));
  }, [solutions]);

  const visible = useMemo(
    () =>
      PROBLEMS.filter(
        (p) =>
          (difficulty === "All" || p.difficulty === difficulty) &&
          (p.title.toLowerCase().includes(filter.toLowerCase()) || p.topics.some((t) => t.toLowerCase().includes(filter.toLowerCase()))),
      ),
    [filter, difficulty],
  );

  const run = async () => {
    setRunning(true);
    setRunError(null);
    try {
      setResult(await api.run("python", code));
    } catch (e) {
      setResult(null);
      setRunError((e as Error).message);
    } finally {
      setRunning(false);
    }
  };

  const ask = (kind: "hint" | "review" | "solve") => {
    const header = `Problem: ${problem.title} (${problem.difficulty})\n\n${problem.statement}`;
    const text =
      kind === "hint"
        ? `${header}\n\nGive me a hint toward the optimal approach without writing the full solution.`
        : kind === "review"
          ? `${header}\n\nReview my solution for correctness, edge cases and complexity:\n\n\`\`\`python\n${code}\n\`\`\``
          : `${header}\n\nSolve it in Python with the optimal approach and explain the trade-offs.`;
    useChat.getState().reset();
    setDraft({ text, mode: "dsa", autoSend: true });
    navigate("/");
  };

  return (
    <>
      <Topbar crumbs={["Problems", problem.title]} />
      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-[260px] shrink-0 flex-col border-r border-line-soft lg:flex">
          <div className="space-y-2.5 p-3">
            <div className="flex h-8 items-center gap-2 rounded-md border border-line-soft bg-surface px-2.5">
              <Search className="h-3.5 w-3.5 text-muted" />
              <input
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Filter by title or topic"
                className="min-w-0 flex-1 bg-transparent text-xs text-fg placeholder:text-muted focus:outline-none"
              />
            </div>
            <div role="tablist" className="flex gap-4 border-b border-line-soft px-1">
              {(["All", "Easy", "Medium", "Hard"] as const).map((d) => (
                <button key={d} type="button" role="tab" aria-selected={difficulty === d} className="tab !h-8 !text-xs" onClick={() => setDifficulty(d)}>
                  {d}
                </button>
              ))}
            </div>
          </div>
          <ul className="flex-1 overflow-y-auto px-2 pb-3">
            {visible.map((p, i) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => setParams({ id: p.id })}
                  className={cn(
                    "flex w-full items-start gap-3 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-raised",
                    p.id === problem.id && "bg-raised",
                  )}
                >
                  <span className="num mt-px w-5 shrink-0 text-2xs text-muted">{String(i + 1).padStart(2, "0")}</span>
                  <span className="min-w-0 flex-1">
                    <span className={cn("block truncate text-xs", p.id === problem.id ? "text-fg" : "text-fg-2")}>{p.title}</span>
                    <span className="mt-0.5 block truncate text-2xs text-muted">{p.topics.join(" · ")}</span>
                  </span>
                  <span className={cn("mt-px text-2xs", p.difficulty === "Easy" ? "text-positive-ink" : p.difficulty === "Medium" ? "text-warning" : "text-negative")}>
                    {p.difficulty}
                  </span>
                </button>
              </li>
            ))}
            {visible.length === 0 ? <li className="px-3 py-6 text-center text-xs text-muted">No problems match.</li> : null}
          </ul>
        </aside>

        <div className="grid min-h-0 min-w-0 flex-1 grid-rows-[auto_1fr] lg:grid-cols-[minmax(320px,0.9fr)_1.1fr] lg:grid-rows-1">
          <Statement problem={problem} onAsk={ask} />
          <section className="flex min-h-[420px] min-w-0 flex-col border-t border-line-soft lg:border-t-0 lg:border-l">
            <div className="flex h-11 shrink-0 items-center gap-2 border-b border-line-soft px-3">
              <span className="num text-xs text-muted">solution.py</span>
              <div className="ml-auto flex items-center gap-1.5">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSolutions((s) => ({ ...s, [problem.id]: problem.starter }))}
                  title="Reset to starter code"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset
                </Button>
                <Button variant="secondary" size="sm" onClick={() => ask("review")}>
                  <MessageSquareText className="h-3.5 w-3.5" /> Review my code
                </Button>
                <Button variant="primary" size="sm" onClick={() => void run()} disabled={running || !execution?.enabled} title="Run (Ctrl+Enter)">
                  {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />} Run
                </Button>
              </div>
            </div>
            <div className="min-h-0 flex-1">
              <CodeEditor language="python" value={code} onChange={(v) => setSolutions((s) => ({ ...s, [problem.id]: v }))} onRun={() => void run()} />
            </div>
            <div className="max-h-[40%] shrink-0 overflow-auto border-t border-line-soft">
              {result || runError ? (
                <RunOutput result={result} error={runError} className="bg-surface" />
              ) : (
                <p className="flex h-10 items-center gap-2 px-3 text-2xs text-muted">
                  {execution?.enabled ? (
                    <>
                      <Kbd>Ctrl</Kbd>
                      <Kbd>Enter</Kbd> runs the self-check at the bottom of the file.
                    </>
                  ) : (
                    "The code runner is disabled on this server."
                  )}
                </p>
              )}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}

function Statement({ problem, onAsk }: { problem: Problem; onAsk: (kind: "hint" | "review" | "solve") => void }) {
  return (
    <section className="min-h-0 overflow-y-auto px-6 py-6">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={TONE[problem.difficulty]} dot>
          {problem.difficulty}
        </Badge>
        {problem.topics.map((t) => (
          <Badge key={t}>{t}</Badge>
        ))}
      </div>
      <h1 className="mt-3 text-xl font-semibold tracking-tight text-fg">{problem.title}</h1>
      <Markdown content={problem.statement} className="mt-3" />

      <h2 className="mt-6 text-2xs font-medium tracking-[0.06em] text-muted uppercase">Examples</h2>
      <div className="mt-2 space-y-2">
        {problem.examples.map((ex, i) => (
          <div key={i} className="rounded-lg border border-line-soft bg-surface px-3.5 py-3 text-xs">
            <div className="grid grid-cols-[56px_1fr] gap-y-1.5">
              <span className="text-muted">Input</span>
              <span className="num text-fg-2">{ex.input}</span>
              <span className="text-muted">Output</span>
              <span className="num text-fg">{ex.output}</span>
              {ex.note ? (
                <>
                  <span className="text-muted">Note</span>
                  <span className="text-fg-2">{ex.note}</span>
                </>
              ) : null}
            </div>
          </div>
        ))}
      </div>

      <h2 className="mt-6 text-2xs font-medium tracking-[0.06em] text-muted uppercase">Constraints</h2>
      <ul className="mt-2 space-y-1">
        {problem.constraints.map((c) => (
          <li key={c} className="num text-xs text-fg-2">
            {c}
          </li>
        ))}
      </ul>

      <div className="mt-8 border-t border-line-soft pt-5">
        <p className="text-xs text-muted">Stuck? The DSA agents answer with approach, complexity and trade-offs.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => onAsk("hint")}>
            Get a hint
          </Button>
          <Button variant="ghost" size="sm" onClick={() => onAsk("solve")}>
            Show the optimal solution
          </Button>
        </div>
      </div>
    </section>
  );
}
