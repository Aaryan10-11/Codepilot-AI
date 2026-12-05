import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Cloud, Cpu } from "lucide-react";
import { Link } from "react-router-dom";
import { cn, PROVIDER_LABELS } from "../../lib/utils";
import { usePrefs } from "../../stores/prefs";
import { modelOptions, shortModel, useSystem } from "../../stores/system";

/** Resolves what will actually run when the user leaves the choice on "auto". */
export function useActiveModel() {
  const { provider, model } = usePrefs();
  const { providers, ollama } = useSystem();
  const options = modelOptions(providers, ollama);
  const explicit = options.find((o) => o.provider === provider && o.model === model);
  if (explicit) return { ...explicit, auto: false };
  const effective = providers?.effective_provider;
  const fallback = options.find((o) => o.provider === effective) ?? options[0];
  return fallback ? { ...fallback, auto: true } : null;
}

export function ModelPicker({ align = "right", direction = "up", className }: { align?: "left" | "right"; direction?: "up" | "down"; className?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { setModel } = usePrefs();
  const { providers, ollama } = useSystem();
  const options = modelOptions(providers, ollama);
  const active = useActiveModel();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const groups = Object.entries(
    options.reduce<Record<string, typeof options>>((acc, o) => {
      (acc[o.provider] ??= []).push(o);
      return acc;
    }, {}),
  );

  return (
    <div ref={ref} className={cn("relative", className)}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex h-8 max-w-[240px] items-center gap-2 rounded-md border border-line bg-raised px-2.5 text-xs text-fg-2 transition-colors hover:bg-hover hover:text-fg"
      >
        {active?.local ? <Cpu className="h-3.5 w-3.5 shrink-0 text-muted" /> : <Cloud className="h-3.5 w-3.5 shrink-0 text-muted" />}
        <span className="truncate">{active ? shortModel(active.model) : "No model available"}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted" />
      </button>
      {open ? (
        <div
          role="listbox"
          className={cn(
            "rise absolute z-50 w-[300px] overflow-hidden rounded-lg border border-line bg-raised p-1 shadow-[0_16px_40px_rgba(0,0,0,0.45)]",
            align === "right" ? "right-0" : "left-0",
            direction === "up" ? "bottom-10" : "top-10",
          )}
        >
          <button
            type="button"
            onClick={() => {
              setModel(null, null);
              setOpen(false);
            }}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs hover:bg-hover"
          >
            <div className="min-w-0 flex-1">
              <div className="text-fg">Automatic</div>
              <div className="text-muted">First configured cloud provider, else local</div>
            </div>
            {active?.auto ? <Check className="h-3.5 w-3.5 text-fg" /> : null}
          </button>
          {groups.map(([provider, items]) => (
            <div key={provider} className="mt-1 border-t border-line-soft pt-1">
              <div className="px-2.5 py-1.5 text-2xs font-medium tracking-[0.06em] text-muted uppercase">{PROVIDER_LABELS[provider] ?? provider}</div>
              {items.map((o) => {
                const selected = !active?.auto && active?.provider === o.provider && active?.model === o.model;
                return (
                  <button
                    key={`${o.provider}:${o.model}`}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => {
                      setModel(o.provider, o.model);
                      setOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-hover"
                  >
                    <span className="num min-w-0 flex-1 truncate text-fg-2">{shortModel(o.model)}</span>
                    {selected ? <Check className="h-3.5 w-3.5 text-fg" /> : null}
                  </button>
                );
              })}
            </div>
          ))}
          {options.filter((o) => !o.local).length === 0 ? (
            <Link to="/settings" onClick={() => setOpen(false)} className="mt-1 block border-t border-line-soft px-2.5 py-2 text-xs text-muted hover:text-fg">
              Add a cloud API key in Settings →
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
