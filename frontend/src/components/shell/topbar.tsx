import type { ReactNode } from "react";
import { Menu, Search } from "lucide-react";
import { useUI } from "../../stores/ui";
import { IconButton, Kbd } from "../ui/primitives";

export function Topbar({ crumbs, actions }: { crumbs: ReactNode[]; actions?: ReactNode }) {
  const { setPaletteOpen, setMobileNavOpen } = useUI();
  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line-soft px-4 lg:px-6">
      <IconButton label="Open navigation" className="lg:hidden" onClick={() => setMobileNavOpen(true)}>
        <Menu className="h-4 w-4" />
      </IconButton>
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
        {crumbs.map((crumb, i) => (
          <span key={i} className="flex min-w-0 items-center gap-2">
            {i > 0 ? <span className="text-line">/</span> : null}
            <span className={i === crumbs.length - 1 ? "truncate font-medium text-fg" : "shrink-0 text-muted"}>{crumb}</span>
          </span>
        ))}
      </nav>
      <div className="ml-auto flex items-center gap-2">
        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          className="hidden h-8 w-60 items-center gap-2 rounded-md border border-line-soft bg-surface px-2.5 text-xs text-muted transition-colors hover:border-line hover:text-fg-2 md:flex"
        >
          <Search className="h-3.5 w-3.5" />
          Search chats, pages, files…
          <span className="ml-auto flex gap-1">
            <Kbd>Ctrl</Kbd>
            <Kbd>K</Kbd>
          </span>
        </button>
        <IconButton label="Search" className="md:hidden" onClick={() => setPaletteOpen(true)}>
          <Search className="h-4 w-4" />
        </IconButton>
        {actions}
      </div>
    </header>
  );
}
