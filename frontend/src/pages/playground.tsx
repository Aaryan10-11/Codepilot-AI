import { useEffect, useState } from "react";
import { Loader2, MessageSquareText, Play } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { CodeEditor } from "../components/editor/code-editor";
import { RunOutput } from "../components/run-output";
import { Topbar } from "../components/shell/topbar";
import { Button, Kbd } from "../components/ui/primitives";
import { api } from "../lib/api";
import type { RunResult } from "../lib/types";
import { useChat } from "../stores/chat";
import { useSystem } from "../stores/system";
import { useUI } from "../stores/ui";

type Lang = "python" | "javascript";

const SAMPLES: Record<Lang, string> = {
  python: `from collections import Counter

words = "the quick brown fox jumps over the lazy dog the end".split()
for word, count in Counter(words).most_common(3):
    print(f"{word:>6}  {count}")
`,
  javascript: `const fib = (n) => (n < 2 ? n : fib(n - 1) + fib(n - 2));

console.log(Array.from({ length: 12 }, (_, i) => fib(i)).join(", "));
`,
};

const STORAGE = "codepilot-playground";

export function PlaygroundPage() {
  const saved = (() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE) ?? "null") as { language: Lang; code: Record<Lang, string>; stdin: string } | null;
    } catch {
      return null;
    }
  })();
  const [language, setLanguage] = useState<Lang>(saved?.language ?? "python");
  const [code, setCode] = useState<Record<Lang, string>>(saved?.code ?? SAMPLES);
  const [stdin, setStdin] = useState(saved?.stdin ?? "");
  const [result, setResult] = useState<RunResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const execution = useSystem((s) => s.execution);
  const setDraft = useUI((s) => s.setDraft);
  const navigate = useNavigate();

  useEffect(() => {
    localStorage.setItem(STORAGE, JSON.stringify({ language, code, stdin }));
  }, [language, code, stdin]);

  const run = async () => {
    setRunning(true);
    setError(null);
    try {
      setResult(await api.run(language, code[language], stdin));
    } catch (e) {
      setResult(null);
      setError((e as Error).message);
    } finally {
      setRunning(false);
    }
  };

  const explain = () => {
    useChat.getState().reset();
    const output = result ? `\n\nIt printed:\n\`\`\`\n${(result.stdout + result.stderr).slice(0, 2000)}\n\`\`\`` : "";
    setDraft({ text: `Explain what this ${language} code does and how to improve it:\n\n\`\`\`${language}\n${code[language]}\n\`\`\`${output}`, mode: "explain", autoSend: true });
    navigate("/");
  };

  return (
    <>
      <Topbar
        crumbs={["Playground", language === "python" ? "main.py" : "main.js"]}
        actions={
          <>
            <Button variant="ghost" size="sm" onClick={explain} className="hidden sm:inline-flex">
              <MessageSquareText className="h-3.5 w-3.5" /> Ask CodePilot
            </Button>
            <Button variant="primary" size="sm" onClick={() => void run()} disabled={running || !execution?.enabled}>
              {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />} Run
            </Button>
          </>
        }
      />
      <div className="grid min-h-0 flex-1 grid-rows-[1fr_auto] lg:grid-cols-[1fr_380px] lg:grid-rows-1">
        <section className="flex min-h-[360px] min-w-0 flex-col">
          <div className="flex h-10 shrink-0 items-center gap-5 border-b border-line-soft px-4" role="tablist">
            {(["python", "javascript"] as const).map((l) => (
              <button key={l} type="button" role="tab" aria-selected={language === l} className="tab !h-10 !text-xs" onClick={() => setLanguage(l)}>
                {l === "python" ? "Python" : "JavaScript"}
                {execution && !execution.languages.includes(l) ? <span className="text-2xs text-muted">(unavailable)</span> : null}
              </button>
            ))}
            <span className="ml-auto hidden items-center gap-1 text-2xs text-muted sm:flex">
              <Kbd>Ctrl</Kbd>
              <Kbd>Enter</Kbd> to run
            </span>
          </div>
          <div className="min-h-0 flex-1">
            <CodeEditor language={language} value={code[language]} onChange={(v) => setCode((c) => ({ ...c, [language]: v }))} onRun={() => void run()} />
          </div>
        </section>
        <aside className="flex min-h-0 flex-col border-t border-line-soft lg:border-t-0 lg:border-l">
          <div className="border-b border-line-soft p-4">
            <label htmlFor="stdin" className="text-2xs font-medium tracking-[0.06em] text-muted uppercase">
              Standard input
            </label>
            <textarea
              id="stdin"
              value={stdin}
              onChange={(e) => setStdin(e.target.value)}
              rows={4}
              placeholder="Optional input piped to the program"
              className="num mt-2 block w-full resize-y rounded-md border border-line-soft bg-surface px-3 py-2 text-xs text-fg placeholder:text-muted focus:border-line focus:outline-none"
            />
          </div>
          <div className="min-h-0 flex-1 overflow-auto">
            {result || error ? (
              <RunOutput result={result} error={error} className="h-full" />
            ) : (
              <div className="p-4 text-xs leading-relaxed text-muted">
                {execution?.enabled ? (
                  <>
                    Code runs in an isolated subprocess on the API host with a <span className="num text-fg-2">{execution.timeout_seconds}s</span> limit. Output
                    appears here.
                  </>
                ) : (
                  "The code runner is disabled on this server. Set CODEPILOT_EXECUTION__ENABLED=true to turn it on."
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}
