import { useEffect, useMemo, useState } from "react";
import { Check, MessageSquare, Pencil, Search, Trash2, X } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { Topbar } from "../components/shell/topbar";
import { Button, EmptyState, IconButton, Skeleton } from "../components/ui/primitives";
import type { Mode } from "../lib/types";
import { cn, formatNumber, MODES, timeAgo } from "../lib/utils";
import { useChat } from "../stores/chat";
import { useSessions } from "../stores/sessions";

export function HistoryPage() {
  const { sessions, loaded, refresh, remove, rename } = useSessions();
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<Mode | "all">("all");
  const [editing, setEditing] = useState<{ id: string; title: string } | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const rows = useMemo(() => {
    const q = query.toLowerCase();
    return sessions.filter((s) => (mode === "all" || s.mode === mode) && (s.title.toLowerCase().includes(q) || s.preview.toLowerCase().includes(q)));
  }, [sessions, query, mode]);

  const saveTitle = async () => {
    if (!editing) return;
    const title = editing.title.trim();
    if (title) await rename(editing.id, title).catch(() => undefined);
    if (useChat.getState().sessionId === editing.id && title) useChat.setState({ title });
    setEditing(null);
  };

  const del = async (id: string) => {
    await remove(id).catch(() => undefined);
    if (useChat.getState().sessionId === id) useChat.getState().reset();
    setConfirming(null);
  };

  return (
    <>
      <Topbar crumbs={["History"]} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[1040px] px-6 py-8 lg:px-8">
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-fg">Conversations</h1>
              <p className="mt-1 text-sm text-muted">
                <span className="num">{formatNumber(sessions.length)}</span> saved on the API server.
              </p>
            </div>
            <div className="ml-auto flex h-8 w-full items-center gap-2 rounded-md border border-line-soft bg-surface px-2.5 sm:w-72">
              <Search className="h-3.5 w-3.5 text-muted" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search titles and messages"
                className="min-w-0 flex-1 bg-transparent text-xs text-fg placeholder:text-muted focus:outline-none"
              />
            </div>
          </div>

          <div role="tablist" className="mt-5 flex gap-5 overflow-x-auto border-b border-line-soft">
            {[{ id: "all" as const, label: "All" }, ...MODES].map((m) => (
              <button key={m.id} type="button" role="tab" aria-selected={mode === m.id} className="tab shrink-0 !text-xs" onClick={() => setMode(m.id)}>
                {m.label}
                <span className="num text-2xs text-muted">{m.id === "all" ? sessions.length : sessions.filter((s) => s.mode === m.id).length}</span>
              </button>
            ))}
          </div>

          <div className="mt-4 overflow-hidden rounded-lg border border-line-soft bg-surface">
            {!loaded ? (
              <div className="space-y-3 p-4">
                {Array.from({ length: 6 }, (_, i) => (
                  <Skeleton key={i} />
                ))}
              </div>
            ) : rows.length === 0 ? (
              <EmptyState
                icon={<MessageSquare className="h-4 w-4" />}
                title={sessions.length ? "No conversations match" : "No conversations yet"}
                body={sessions.length ? "Try a different search or mode." : "Your chats are saved automatically."}
                action={
                  sessions.length ? null : (
                    <Button variant="primary" size="sm" onClick={() => navigate("/")}>
                      Start a chat
                    </Button>
                  )
                }
              />
            ) : (
              <ul className="divide-y divide-line-soft">
                {rows.map((s) => (
                  <li key={s.id} className="group flex items-center gap-4 px-4 py-3 hover:bg-[#131316]">
                    <span className="w-16 shrink-0 text-2xs font-medium tracking-[0.06em] text-muted uppercase">{MODES.find((m) => m.id === s.mode)?.label}</span>
                    <div className="min-w-0 flex-1">
                      {editing?.id === s.id ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void saveTitle();
                          }}
                          className="flex items-center gap-1"
                        >
                          <input
                            autoFocus
                            value={editing.title}
                            onChange={(e) => setEditing({ id: s.id, title: e.target.value })}
                            onKeyDown={(e) => e.key === "Escape" && setEditing(null)}
                            className="h-7 min-w-0 flex-1 rounded-md border border-line bg-raised px-2 text-sm text-fg focus:outline-none"
                          />
                          <IconButton label="Save title" type="submit" className="h-7 w-7">
                            <Check className="h-3.5 w-3.5" />
                          </IconButton>
                          <IconButton label="Cancel" className="h-7 w-7" onClick={() => setEditing(null)}>
                            <X className="h-3.5 w-3.5" />
                          </IconButton>
                        </form>
                      ) : (
                        <Link to={`/chat/${s.id}`} className="block">
                          <span className="block truncate text-sm text-fg">{s.title}</span>
                          <span className="mt-0.5 block truncate text-xs text-muted">{s.preview || "Empty conversation"}</span>
                        </Link>
                      )}
                    </div>
                    <span className="num hidden w-16 shrink-0 text-right text-xs text-muted sm:block">{s.message_count} msg</span>
                    <span className="num hidden w-20 shrink-0 text-right text-xs text-muted sm:block">{timeAgo(s.updated_at)}</span>
                    <div className={cn("flex w-[72px] shrink-0 justify-end gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100", confirming === s.id && "opacity-100")}>
                      {confirming === s.id ? (
                        <Button variant="danger" size="sm" onClick={() => void del(s.id)} onBlur={() => setConfirming(null)} autoFocus>
                          Delete
                        </Button>
                      ) : (
                        <>
                          <IconButton label="Rename" className="h-7 w-7" onClick={() => setEditing({ id: s.id, title: s.title })}>
                            <Pencil className="h-3.5 w-3.5" />
                          </IconButton>
                          <IconButton label="Delete" className="h-7 w-7 hover:text-negative" onClick={() => setConfirming(s.id)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </IconButton>
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
