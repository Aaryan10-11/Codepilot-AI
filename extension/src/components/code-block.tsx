import { createContext, useContext, useState } from "react";
import { Check, Copy, CornerDownLeft, Loader2, Play } from "lucide-react";
import { codeTheme, Highlighter, prismLanguage } from "../lib/highlight";
import { cn } from "./ui";

/** Lets code blocks write into LeetCode's editor without prop drilling. */
export interface EditorBridge {
  canInsert: boolean;
  insert: (code: string, run: boolean) => Promise<{ ok: boolean; message: string }>;
}

export const EditorContext = createContext<EditorBridge>({ canInsert: false, insert: async () => ({ ok: false, message: "" }) });

const NOT_CODE = new Set(["text", "plaintext", "txt", "", "output", "console"]);

export function CodeBlock({ language, code }: { language: string; code: string }) {
  const bridge = useContext(EditorContext);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState<"insert" | "run" | null>(null);
  const [note, setNote] = useState<{ ok: boolean; message: string } | null>(null);
  const lines = code.split("\n").length;
  // Only offer to insert real multi-line code, not example input/output.
  const insertable = bridge.canInsert && lines >= 3 && !NOT_CODE.has(language.toLowerCase());

  const copy = async () => {
    await navigator.clipboard.writeText(code).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const insert = async (run: boolean) => {
    setBusy(run ? "run" : "insert");
    try {
      setNote(await bridge.insert(code, run));
    } catch (e) {
      setNote({ ok: false, message: (e as Error).message });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="not-prose my-3 overflow-hidden rounded-lg border border-line-soft bg-surface">
      <div className="flex h-8 items-center gap-0.5 border-b border-line-soft pr-1 pl-3">
        <span className="num text-2xs text-muted">{language || "text"}</span>
        <div className="ml-auto flex items-center gap-0.5">
          <ToolbarButton onClick={() => void copy()} label={copied ? "Copied" : "Copy"}>
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          </ToolbarButton>
          {insertable ? (
            <>
              <ToolbarButton onClick={() => void insert(false)} label="Insert" disabled={busy !== null} title="Replace the code in LeetCode's editor">
                {busy === "insert" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CornerDownLeft className="h-3.5 w-3.5" />}
              </ToolbarButton>
              <ToolbarButton onClick={() => void insert(true)} label="Insert & Run" disabled={busy !== null} title="Insert, then run LeetCode's sample tests">
                {busy === "run" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
              </ToolbarButton>
            </>
          ) : null}
        </div>
      </div>
      <div className="max-h-[420px] overflow-auto py-2.5">
        <Highlighter
          language={prismLanguage(language)}
          style={codeTheme}
          showLineNumbers={lines > 1}
          lineNumberStyle={{ minWidth: "2.2em", paddingRight: "1em", color: "#4f5158", textAlign: "right", userSelect: "none" }}
          customStyle={{ margin: 0, padding: "0 12px 0 4px", background: "transparent" }}
        >
          {code}
        </Highlighter>
      </div>
      {note ? <p className={cn("border-t border-line-soft px-3 py-2 text-2xs", note.ok ? "text-positive-ink" : "text-negative")}>{note.message}</p> : null}
    </div>
  );
}

function ToolbarButton({ onClick, label, title, children, disabled }: { onClick: () => void; label: string; title?: string; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title ?? label}
      className="inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-2xs text-muted transition-colors hover:bg-raised hover:text-fg disabled:opacity-60"
    >
      {children}
      <span>{label}</span>
    </button>
  );
}
