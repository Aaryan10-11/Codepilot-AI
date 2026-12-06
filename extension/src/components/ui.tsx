import type { ButtonHTMLAttributes, ReactNode } from "react";

export function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#ededef" />
      <path d="M12.5 10.5 7 16l5.5 5.5" fill="none" stroke="#141416" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M17.5 21.5h7.5" fill="none" stroke="#4a8ad6" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

type Variant = "primary" | "secondary" | "ghost";

export function Button({ variant = "secondary", className, type = "button", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-md px-3 text-sm font-medium whitespace-nowrap transition-colors disabled:opacity-45",
        variant === "primary" && "bg-fg text-ground hover:bg-white",
        variant === "secondary" && "border border-line bg-raised text-fg hover:bg-hover",
        variant === "ghost" && "text-fg-2 hover:bg-raised hover:text-fg",
        className,
      )}
      {...props}
    />
  );
}

export function IconButton({ label, className, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn("inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-raised hover:text-fg disabled:opacity-40", className)}
      {...props}
    >
      {children}
    </button>
  );
}

type Tone = "neutral" | "positive" | "negative" | "warning" | "accent";

export function Badge({ tone = "neutral", children, dot, className }: { tone?: Tone; children: ReactNode; dot?: boolean; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-1.5 rounded-full px-2 text-2xs font-medium whitespace-nowrap",
        tone === "neutral" && "bg-raised text-fg-2",
        tone === "positive" && "bg-[#17261f] text-positive-ink",
        tone === "negative" && "bg-[#2a171c] text-negative",
        tone === "warning" && "bg-[#2a2416] text-warning",
        tone === "accent" && "bg-[#15202e] text-accent-ink",
        className,
      )}
    >
      {dot ? <span className="h-1.5 w-1.5 rounded-full bg-current" /> : null}
      {children}
    </span>
  );
}

export function difficultyTone(difficulty: string): Tone {
  return difficulty === "Easy" ? "positive" : difficulty === "Medium" ? "warning" : difficulty === "Hard" ? "negative" : "neutral";
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn("relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors", checked ? "bg-fg" : "bg-hover")}
    >
      <span className={cn("absolute h-3 w-3 rounded-full transition-transform", checked ? "translate-x-3.5 bg-ground" : "translate-x-0.5 bg-muted")} />
    </button>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton h-3", className)} />;
}

export function formatMs(ms: number) {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`;
}

export function shortModel(model: string) {
  return (model.split("/").pop() ?? model).replace(/:latest$/, "");
}
