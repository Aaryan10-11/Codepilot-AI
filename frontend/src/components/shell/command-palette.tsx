import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bot, Code2, CornerDownLeft, FileCode2, FolderTree, History, MessageSquare, Plus, Settings, SquareTerminal } from "lucide-react";
import { api } from "../../lib/api";
import type { WorkspaceFile } from "../../lib/types";
import { cn, timeAgo } from "../../lib/utils";
import { useChat } from "../../stores/chat";
import { useSessions } from "../../stores/sessions";
import { useUI } from "../../stores/ui";

interface Item {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: typeof Bot;
  run: () => void;
}

export function CommandPalette() {
  const { paletteOpen, setPaletteOpen } = useUI();
  const navigate = useNavigate();
  const sessions = useSessions((s) => s.sessions);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const [files, setFiles] = useState<WorkspaceFile[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen(!useUI.getState().paletteOpen);
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "o") {
        e.preventDefault();
        useChat.getState().reset();
        navigate("/");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate, setPaletteOpen]);

  useEffect(() => {
    if (!paletteOpen) return;
    setQuery("");
    setIndex(0);
    window.setTimeout(() => inputRef.current?.focus(), 0);
    if (files.length === 0) {
      api
        .files()
        .then((r) => setFiles(r.files))
        .catch(() => undefined);
    }
  }, [paletteOpen, files.length]);

  const items = useMemo<Item[]>(() => {
    const go = (to: string) => () => navigate(to);
    const pages: Item[] = [
      { id: "new", group: "Actions", label: "New chat", icon: Plus, run: () => (useChat.getState().reset(), navigate("/")) },
      { id: "p-agents", group: "Pages", label: "Agent Studio", icon: Bot, run: go("/agents") },
      { id: "p-code", group: "Pages", label: "Codebase", icon: FolderTree, run: go("/codebase") },
      { id: "p-prob", group: "Pages", label: "Problems", icon: Code2, run: go("/problems") },
      { id: "p-play", group: "Pages", label: "Playground", icon: SquareTerminal, run: go("/playground") },
      { id: "p-hist", group: "Pages", label: "History", icon: History, run: go("/history") },
      { id: "p-set", group: "Pages", label: "Settings", icon: Settings, run: go("/settings") },
    ];
    const chats: Item[] = sessions.map((s) => ({
      id: `s-${s.id}`,
      group: "Chats",
      label: s.title,
      hint: timeAgo(s.updated_at),
      icon: MessageSquare,
      run: go(`/chat/${s.id}`),
    }));
    const q = query.trim().toLowerCase();
    const fileItems: Item[] = q
      ? files
          .filter((f) => f.path.toLowerCase().includes(q))
          .slice(0, 8)
          .map((f) => ({ id: `f-${f.path}`, group: "Files", label: f.path, hint: `${f.lines} lines`, icon: FileCode2, run: go(`/codebase?path=${encodeURIComponent(f.path)}`) }))
      : [];
    const all = [...pages, ...chats.slice(0, q ? 50 : 6), ...fileItems];
    return q ? all.filter((i) => i.group === "Files" || i.label.toLowerCase().includes(q)) : all;
  }, [sessions, files, query, navigate]);

  if (!paletteOpen) return null;

  const choose = (item: Item | undefined) => {
    if (!item) return;
    setPaletteOpen(false);
    item.run();
  };

  let lastGroup = "";
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/60 px-4 pt-[12vh]" onMouseDown={() => setPaletteOpen(false)}>
      <div
        role="dialog"
        aria-label="Command palette"
        className="rise w-full max-w-[560px] overflow-hidden rounded-xl border border-line bg-raised shadow-[0_24px_60px_rgba(0,0,0,0.55)]"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIndex(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setPaletteOpen(false);
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setIndex((i) => Math.min(i + 1, items.length - 1));
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setIndex((i) => Math.max(i - 1, 0));
            }
            if (e.key === "Enter") choose(items[index]);
          }}
          placeholder="Search chats, pages and files…"
          className="h-12 w-full border-b border-line bg-transparent px-4 text-sm text-fg outline-none placeholder:text-muted"
        />
        <div className="max-h-[50vh] overflow-y-auto p-1.5">
          {items.length === 0 ? <p className="px-3 py-6 text-center text-sm text-muted">No matches</p> : null}
          {items.map((item, i) => {
            const header = item.group !== lastGroup ? item.group : null;
            lastGroup = item.group;
            const Icon = item.icon;
            return (
              <div key={item.id}>
                {header ? <div className="px-2.5 pt-2.5 pb-1 text-2xs font-medium tracking-[0.06em] text-muted uppercase">{header}</div> : null}
                <button
                  type="button"
                  onMouseEnter={() => setIndex(i)}
                  onClick={() => choose(item)}
                  className={cn("flex h-9 w-full items-center gap-3 rounded-md px-2.5 text-left text-sm", i === index ? "bg-hover text-fg" : "text-fg-2")}
                >
                  <Icon className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.75} />
                  <span className={cn("min-w-0 flex-1 truncate", item.group === "Files" && "num text-xs")}>{item.label}</span>
                  {item.hint ? <span className="num text-2xs text-muted">{item.hint}</span> : null}
                  {i === index ? <CornerDownLeft className="h-3.5 w-3.5 text-muted" /> : null}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
