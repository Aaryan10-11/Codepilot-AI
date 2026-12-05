import { useEffect, useRef, useState } from "react";
import { ArrowUp, Square } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { Mode } from "../../lib/types";
import { cn, MODES } from "../../lib/utils";
import { useChat } from "../../stores/chat";
import { usePrefs } from "../../stores/prefs";
import { useSystem } from "../../stores/system";
import { useUI } from "../../stores/ui";
import { ModelPicker } from "../ui/model-picker";
import { Toggle } from "../ui/primitives";

const PLACEHOLDERS: Record<Mode, string> = {
  code: "Describe what you want to build…",
  debug: "Paste the failing code and the error…",
  explain: "Paste code or name a concept to explain…",
  review: "Paste code for a senior-engineer review…",
  refactor: "Paste code to restructure…",
  dsa: "Describe a problem, e.g. “Design an LRU cache with O(1) get and put”…",
};

export function Composer({ autoFocus }: { autoFocus?: boolean }) {
  const [text, setText] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);
  const navigate = useNavigate();
  const { mode, setMode, review, setReview, useContext, setUseContext } = usePrefs();
  const { send, stop, streaming, sessionId } = useChat();
  const online = useSystem((s) => s.online);
  const draft = useUI((s) => s.draft);
  const setDraft = useUI((s) => s.setDraft);

  const resize = () => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 280)}px`;
  };

  const submit = async (value = text, modeOverride?: Mode) => {
    if (!value.trim() || streaming) return;
    setText("");
    requestAnimationFrame(resize);
    const id = await send(value, modeOverride);
    if (id && id !== sessionId) navigate(`/chat/${id}`, { replace: !sessionId });
  };

  // Drafts handed over from Codebase / Problems / the empty state.
  useEffect(() => {
    if (!draft) return;
    if (draft.mode) setMode(draft.mode);
    setDraft(null);
    if (draft.autoSend) {
      void submit(draft.text, draft.mode);
    } else {
      setText(draft.text);
      requestAnimationFrame(() => {
        resize();
        ref.current?.focus();
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);

  return (
    <div className="rounded-xl border border-line bg-surface shadow-[0_8px_30px_rgba(0,0,0,0.25)] transition-colors focus-within:border-[#34343a]">
      <div role="tablist" aria-label="Mode" className="scrollbar-none flex items-center gap-4 overflow-x-auto border-b border-line-soft px-4">
        {MODES.map((m) => (
          <button key={m.id} type="button" role="tab" aria-selected={mode === m.id} title={m.hint} className="tab shrink-0 !h-9 !text-xs" onClick={() => setMode(m.id)}>
            {m.label}
          </button>
        ))}
      </div>
      <textarea
        ref={ref}
        value={text}
        rows={2}
        onChange={(e) => {
          setText(e.target.value);
          resize();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            void submit();
          }
        }}
        placeholder={PLACEHOLDERS[mode]}
        aria-label="Message"
        className="block max-h-[280px] min-h-[56px] w-full resize-none bg-transparent px-4 pt-3 pb-1 text-sm leading-relaxed text-fg placeholder:text-muted focus:outline-none"
      />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 pt-1 pb-3">
        <label className="flex cursor-pointer items-center gap-2 pl-1 text-xs text-fg-2" title="Retrieve relevant files from the indexed workspace">
          <Toggle checked={useContext} onChange={setUseContext} label="Use codebase context" />
          Codebase context
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-xs text-fg-2" title="Have the Reviewer agent check the answer">
          <Toggle checked={review} onChange={setReview} label="Reviewer agent" />
          Reviewer
        </label>
        <div className="ml-auto flex items-center gap-2">
          <ModelPicker />
          {streaming ? (
            <button
              type="button"
              onClick={stop}
              aria-label="Stop generating"
              className="flex h-8 items-center gap-1.5 rounded-md border border-line bg-raised px-3 text-xs font-medium text-fg hover:bg-hover"
            >
              <Square className="h-3 w-3 fill-current" /> Stop
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void submit()}
              disabled={!text.trim() || online === false}
              aria-label="Send message"
              className={cn("flex h-8 w-8 items-center justify-center rounded-md bg-fg text-ground transition-opacity hover:bg-white disabled:opacity-30")}
            >
              <ArrowUp className="h-4 w-4" strokeWidth={2.25} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
