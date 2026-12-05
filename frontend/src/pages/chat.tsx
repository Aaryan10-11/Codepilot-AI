import { useEffect, useRef } from "react";
import { PanelRight } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { ChatEmptyState } from "../components/chat/empty-state";
import { Composer } from "../components/chat/composer";
import { InsightsPanel } from "../components/chat/insights-panel";
import { MessageView } from "../components/chat/message";
import { Topbar } from "../components/shell/topbar";
import { IconButton, Skeleton } from "../components/ui/primitives";
import { MODES } from "../lib/utils";
import { useChat } from "../stores/chat";
import { usePrefs } from "../stores/prefs";
import { useSystem } from "../stores/system";

export function ChatPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { messages, loading, error, title, sessionId, open, reset, streaming } = useChat();
  const { insightsOpen, setInsightsOpen } = usePrefs();
  const online = useSystem((s) => s.online);
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  useEffect(() => {
    if (id) void open(id);
    else if (sessionId && !streaming) reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // A first message on "/" creates a session: give it its own URL straight away.
  useEffect(() => {
    if (!id && sessionId && streaming) navigate(`/chat/${sessionId}`, { replace: true });
  }, [id, sessionId, streaming, navigate]);

  useEffect(() => {
    if (id && error && !messages.length && !loading) navigate("/", { replace: true });
  }, [id, error, messages.length, loading, navigate]);

  // Keep the view pinned to the bottom while streaming, unless the user scrolled up.
  useEffect(() => {
    const el = scroller.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const lastUser = [...messages].reverse().find((m) => m.role === "user");
  const mode = MODES.find((m) => m.id === lastUser?.mode);
  const empty = !id && messages.length === 0;

  return (
    <div className="flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          crumbs={empty ? ["Chat", "New chat"] : [mode?.label ?? "Chat", title]}
          actions={
            <IconButton label={insightsOpen ? "Hide insights" : "Show insights"} active={insightsOpen} className="hidden xl:inline-flex" onClick={() => setInsightsOpen(!insightsOpen)}>
              <PanelRight className="h-4 w-4" />
            </IconButton>
          }
        />
        {online === false ? (
          <div className="border-b border-[#3a2026] bg-[#1d1114] px-6 py-2 text-xs text-fg-2">
            The API server is not reachable on <span className="num">:8000</span>. Start it with <span className="num text-fg">uv run uvicorn codepilot.app:create_app --factory</span> in{" "}
            <span className="num">backend/</span>.
          </div>
        ) : null}

        <div
          ref={scroller}
          onScroll={(e) => {
            const el = e.currentTarget;
            stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
          }}
          className="flex min-h-0 flex-1 flex-col overflow-y-auto"
        >
          {empty ? (
            <ChatEmptyState />
          ) : (
            <div className="mx-auto w-full max-w-[820px] space-y-8 px-6 pt-8 pb-10">
              {loading ? (
                <div className="space-y-3">
                  <Skeleton className="ml-auto h-10 w-2/3" />
                  <Skeleton className="w-1/2" />
                  <Skeleton className="w-3/4" />
                  <Skeleton className="w-2/3" />
                </div>
              ) : (
                messages.map((m) => <MessageView key={m.id} message={m} />)
              )}
              {error && !loading ? <p className="text-sm text-negative">{error}</p> : null}
            </div>
          )}
        </div>

        <div className="shrink-0 px-6 pb-5">
          <div className="mx-auto w-full max-w-[820px]">
            {empty && error ? <p className="mb-2 text-xs text-negative">{error}</p> : null}
            <Composer autoFocus />
            <p className="mt-2 text-center text-2xs text-muted">
              <span className="num">Enter</span> to send · <span className="num">Shift+Enter</span> for a new line · answers can be wrong, run the code.
            </p>
          </div>
        </div>
      </div>
      {insightsOpen ? <InsightsPanel /> : null}
    </div>
  );
}
