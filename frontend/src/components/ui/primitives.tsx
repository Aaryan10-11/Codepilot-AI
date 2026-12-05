import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";
import { Check, CircleDashed, Loader2, Minus, X } from "lucide-react";
import { cn } from "../../lib/utils";
import type { AgentStatus } from "../../lib/types";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md";

export function Button({
  variant = "secondary",
  size = "md",
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors disabled:opacity-45",
        size === "sm" ? "h-7 px-2.5 text-xs" : "h-8 px-3 text-sm",
        variant === "primary" && "bg-fg text-ground hover:bg-white",
        variant === "secondary" && "border border-line bg-raised text-fg hover:bg-hover",
        variant === "ghost" && "text-fg-2 hover:bg-raised hover:text-fg",
        variant === "danger" && "border border-line bg-raised text-negative hover:bg-hover",
        className,
      )}
      {...props}
    />
  );
}

export function IconButton({
  label,
  className,
  children,
  active,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; children: ReactNode; active?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      className={cn(
        "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-raised hover:text-fg",
        active && "bg-raised text-fg",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function Panel({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-[var(--radius-card)] border border-line-soft bg-surface", className)} {...props} />;
}

export function PanelHeader({ title, meta, action, className }: { title: ReactNode; meta?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-h-11 items-center gap-2 border-b border-line-soft px-4", className)}>
      <h3 className="text-[13px] font-semibold text-fg">{title}</h3>
      {meta ? <span className="num text-xs text-muted">{meta}</span> : null}
      {action ? <div className="ml-auto flex items-center gap-1">{action}</div> : null}
    </div>
  );
}

export function SectionLabel({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between px-1 pb-2">
      <span className="text-2xs font-medium tracking-[0.06em] text-muted uppercase">{children}</span>
      {action}
    </div>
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

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="num inline-flex h-5 min-w-5 items-center justify-center rounded border border-line bg-raised px-1 text-2xs text-muted">{children}</kbd>;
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

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  className,
}: {
  tabs: Array<{ id: T; label: ReactNode }>;
  value: T;
  onChange: (id: T) => void;
  className?: string;
}) {
  return (
    <div role="tablist" className={cn("flex items-center gap-5 border-b border-line-soft", className)}>
      {tabs.map((tab) => (
        <button key={tab.id} type="button" role="tab" aria-selected={tab.id === value} className="tab" onClick={() => onChange(tab.id)}>
          {tab.label}
        </button>
      ))}
    </div>
  );
}

export function AgentStatusIcon({ status, className }: { status: AgentStatus; className?: string }) {
  const base = cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-full", className);
  switch (status) {
    case "running":
      return (
        <span className={cn(base, "text-fg")}>
          <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} />
        </span>
      );
    case "completed":
      return (
        <span className={cn(base, "bg-[#17261f] text-positive-ink")}>
          <Check className="h-3 w-3" strokeWidth={2.5} />
        </span>
      );
    case "failed":
      return (
        <span className={cn(base, "bg-[#2a171c] text-negative")}>
          <X className="h-3 w-3" strokeWidth={2.5} />
        </span>
      );
    case "skipped":
      return (
        <span className={cn(base, "bg-raised text-muted")}>
          <Minus className="h-3 w-3" strokeWidth={2.5} />
        </span>
      );
    default:
      return (
        <span className={cn(base, "text-muted")}>
          <CircleDashed className="h-3.5 w-3.5" strokeWidth={1.75} />
        </span>
      );
  }
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton h-3", className)} />;
}

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      {icon ? <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-raised text-muted">{icon}</div> : null}
      <p className="text-sm font-medium text-fg">{title}</p>
      {body ? <p className="mt-1 max-w-sm text-sm text-muted">{body}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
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
