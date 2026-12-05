import type { Mode } from "./types";

export function cn(...inputs: Array<string | false | null | undefined>): string {
  return inputs.filter(Boolean).join(" ");
}

export function formatMs(ms: number | null | undefined): string {
  if (ms == null) return "—";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  const m = Math.floor(ms / 60_000);
  return `${m}m ${Math.round((ms % 60_000) / 1000)}s`;
}

export function formatNumber(n: number | null | undefined): string {
  if (n == null) return "—";
  return new Intl.NumberFormat("en-US").format(n);
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(1)} GB`;
}

/** "2m ago", "3h ago", "Mar 4" — times are unix seconds. */
export function timeAgo(seconds: number): string {
  const diff = Date.now() / 1000 - seconds;
  if (diff < 45) return "just now";
  if (diff < 3600) return `${Math.round(diff / 60)}m ago`;
  if (diff < 86_400) return `${Math.round(diff / 3600)}h ago`;
  if (diff < 604_800) return `${Math.round(diff / 86_400)}d ago`;
  return new Date(seconds * 1000).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function clockTime(seconds: number): string {
  return new Date(seconds * 1000).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

export const MODES: Array<{ id: Mode; label: string; hint: string }> = [
  { id: "code", label: "Code", hint: "Write new code" },
  { id: "debug", label: "Debug", hint: "Find and fix a bug" },
  { id: "explain", label: "Explain", hint: "Explain code or a concept" },
  { id: "review", label: "Review", hint: "Senior-engineer code review" },
  { id: "refactor", label: "Refactor", hint: "Improve structure, keep behaviour" },
  { id: "dsa", label: "DSA", hint: "Algorithm problem, interview style" },
];

export const PROVIDER_LABELS: Record<string, string> = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  google: "Google Gemini",
  deepseek: "DeepSeek",
  ollama: "Ollama (local)",
};

export function languageLabel(language: string): string {
  const map: Record<string, string> = {
    python: "Python",
    py: "Python",
    javascript: "JavaScript",
    js: "JavaScript",
    typescript: "TypeScript",
    ts: "TypeScript",
    tsx: "TSX",
    jsx: "JSX",
    bash: "Bash",
    sh: "Shell",
    json: "JSON",
    yaml: "YAML",
    toml: "TOML",
    markdown: "Markdown",
    css: "CSS",
    html: "HTML",
    java: "Java",
    cpp: "C++",
    c: "C",
    go: "Go",
    rust: "Rust",
    sql: "SQL",
  };
  return map[language.toLowerCase()] ?? language;
}

export function runnableLanguage(language: string): "python" | "javascript" | null {
  const l = language.toLowerCase();
  if (l === "python" || l === "py" || l === "python3") return "python";
  if (l === "javascript" || l === "js" || l === "node") return "javascript";
  return null;
}
