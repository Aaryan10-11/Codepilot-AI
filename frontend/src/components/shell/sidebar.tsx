import { useEffect } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { Bot, Code2, FolderTree, History, MessageSquare, Plus, Settings, SquareTerminal, X } from "lucide-react";
import { cn, timeAgo } from "../../lib/utils";
import { useChat } from "../../stores/chat";
import { useSessions } from "../../stores/sessions";
import { useSystem } from "../../stores/system";
import { useUI } from "../../stores/ui";
import { Logo } from "../ui/primitives";
import { useActiveModel } from "../ui/model-picker";

const NAV = [
  { to: "/", label: "Chat", icon: MessageSquare, end: true, match: (p: string) => p === "/" || p.startsWith("/chat") },
  { to: "/agents", label: "Agent Studio", icon: Bot },
  { to: "/codebase", label: "Codebase", icon: FolderTree },
  { to: "/problems", label: "Problems", icon: Code2 },
  { to: "/playground", label: "Playground", icon: SquareTerminal },
  { to: "/history", label: "History", icon: History },
];

export function Sidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { sessions, loaded, refresh } = useSessions();
  const activeSession = useChat((s) => s.sessionId);
  const streaming = useChat((s) => s.streaming);
  const { mobileNavOpen, setMobileNavOpen } = useUI();
  const online = useSystem((s) => s.online);
  const active = useActiveModel();

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname, setMobileNavOpen]);

  const newChat = () => {
    useChat.getState().reset();
    navigate("/");
  };

  return (
    <>
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-[248px] flex-col border-r border-line-soft bg-ground transition-transform duration-200 lg:static lg:translate-x-0",
          mobileNavOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-14 items-center gap-2.5 px-4">
          <Logo className="h-7 w-7" />
          <span className="text-[15px] font-semibold tracking-tight">CodePilot</span>
          <span className="num rounded border border-line px-1 text-2xs text-muted">AI</span>
          <button type="button" className="ml-auto rounded p-1 text-muted hover:text-fg lg:hidden" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-3 pt-1 pb-3">
          <button
            type="button"
            onClick={newChat}
            className="flex h-9 w-full items-center gap-2 rounded-md border border-line bg-raised px-3 text-sm font-medium text-fg transition-colors hover:bg-hover"
          >
            <Plus className="h-4 w-4" strokeWidth={2} />
            New chat
            <span className="num ml-auto text-2xs text-muted">Ctrl ⇧ O</span>
          </button>
        </div>

        <nav aria-label="Primary" className="flex flex-col gap-0.5 px-3">
          {NAV.map((item) => {
            const Icon = item.icon;
            const isActive = item.match ? item.match(location.pathname) : location.pathname.startsWith(item.to);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "nav-item relative flex h-9 items-center gap-3 rounded-md px-3 text-sm transition-colors",
                  isActive ? "bg-raised text-fg" : "text-fg-2 hover:bg-raised/60 hover:text-fg",
                )}
              >
                <Icon className={cn("h-4 w-4", isActive ? "text-fg" : "text-muted")} strokeWidth={1.75} />
                {item.label}
              </NavLink>
            );
          })}
        </nav>

        <div className="mt-6 flex min-h-0 flex-1 flex-col px-3">
          <div className="flex items-center justify-between px-3 pb-1.5">
            <span className="text-2xs font-medium tracking-[0.06em] text-muted uppercase">Recent</span>
            <Link to="/history" className="text-2xs text-muted hover:text-fg">
              View all
            </Link>
          </div>
          <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1 pb-2">
            {!loaded ? (
              <div className="space-y-2 px-3 pt-2">
                <div className="skeleton h-3 w-4/5" />
                <div className="skeleton h-3 w-3/5" />
                <div className="skeleton h-3 w-2/3" />
              </div>
            ) : sessions.length === 0 ? (
              <p className="px-3 pt-1 text-xs text-muted">Your conversations will appear here.</p>
            ) : (
              sessions.slice(0, 14).map((s) => {
                const isActive = s.id === activeSession && location.pathname.startsWith("/chat");
                return (
                  <Link
                    key={s.id}
                    to={`/chat/${s.id}`}
                    className={cn(
                      "group flex h-8 items-center gap-2 rounded-md px-3 text-[13px] transition-colors",
                      isActive ? "bg-raised text-fg" : "text-fg-2 hover:bg-raised/60 hover:text-fg",
                    )}
                    title={s.title}
                  >
                    <span className="min-w-0 flex-1 truncate">{s.title}</span>
                    {isActive && streaming ? (
                      <span className="pulse h-1.5 w-1.5 rounded-full bg-accent" aria-label="Running" />
                    ) : (
                      <span className="num hidden text-2xs text-muted group-hover:inline">{timeAgo(s.updated_at)}</span>
                    )}
                  </Link>
                );
              })
            )}
          </div>
        </div>

        <div className="border-t border-line-soft p-3">
          <NavLink
            to="/settings"
            className={({ isActive }) =>
              cn("flex items-center gap-3 rounded-md px-3 py-2 transition-colors", isActive ? "bg-raised" : "hover:bg-raised/60")
            }
          >
            <span className="relative flex h-2 w-2 shrink-0">
              <span className={cn("h-2 w-2 rounded-full", online === null ? "bg-muted" : online ? "bg-positive" : "bg-negative")} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs text-fg">{online === false ? "Backend offline" : active ? active.label.split("/").pop()?.replace(/:latest$/, "") : "No model"}</div>
              <div className="truncate text-2xs text-muted">{online === false ? "Start the API on :8000" : active?.local ? "Local · Ollama" : active ? "Cloud" : "Configure a provider"}</div>
            </div>
            <Settings className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.75} />
          </NavLink>
        </div>
      </aside>
      {mobileNavOpen ? <div className="fixed inset-0 z-30 bg-black/60 lg:hidden" onClick={() => setMobileNavOpen(false)} aria-hidden="true" /> : null}
    </>
  );
}
