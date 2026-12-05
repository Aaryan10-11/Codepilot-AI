import { useEffect, useState } from "react";
import { ArrowRight, RefreshCw, Search, ShieldCheck, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { Topbar } from "../components/shell/topbar";
import { AgentStatusIcon, Badge, Button, EmptyState, Skeleton } from "../components/ui/primitives";
import { api } from "../lib/api";
import type { AgentId, AgentStats } from "../lib/types";
import { cn, formatMs, formatNumber, MODES, timeAgo } from "../lib/utils";
import { usePrefs } from "../stores/prefs";
import { shortModel } from "../stores/system";
import { useActiveModel } from "../components/ui/model-picker";

const AGENTS: Array<{ id: AgentId; name: string; icon: typeof Search; role: string; how: string; config: (p: { review: boolean; useContext: boolean }) => string }> = [
  {
    id: "context",
    name: "Context",
    icon: Search,
    role: "Retrieval",
    how: "Ranks 40-line windows of the indexed workspace with BM25 and keeps at most four chunks that clear a relevance gate, so unrelated questions are not polluted with project code.",
    config: (p) => (p.useContext ? "Enabled · top 4 chunks" : "Disabled in composer"),
  },
  {
    id: "solver",
    name: "Solver",
    icon: Sparkles,
    role: "Generation",
    how: "Streams the answer from the selected model with a mode-specific brief (Code, Debug, Explain, Review, Refactor, DSA) and structured sections the UI renders as tabs.",
    config: () => "Temperature 0.2 · 2,048 max tokens",
  },
  {
    id: "reviewer",
    name: "Reviewer",
    icon: ShieldCheck,
    role: "Verification",
    how: "Reads the finished answer and returns a JSON verdict with approach, time and space complexity and findings. A reviewer failure never discards the answer.",
    config: (p) => (p.review ? "Enabled · JSON verdict" : "Disabled in composer"),
  },
];

export function AgentsPage() {
  const [stats, setStats] = useState<AgentStats | null>(null);
  const [loading, setLoading] = useState(true);
  const prefs = usePrefs();
  const active = useActiveModel();

  const load = async () => {
    setLoading(true);
    try {
      setStats(await api.agentStats());
    } catch {
      setStats(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const approval = stats && stats.approved + stats.changes_requested > 0 ? stats.approved / (stats.approved + stats.changes_requested) : null;

  return (
    <>
      <Topbar
        crumbs={["Agent Studio"]}
        actions={
          <Button variant="ghost" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} /> Refresh
          </Button>
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[1120px] px-6 py-8 lg:px-8">
          <p className="text-2xs font-medium tracking-[0.08em] text-muted uppercase">Pipeline</p>
          <h1 className="mt-1.5 text-xl font-semibold tracking-tight text-fg">Three agents, one answer</h1>
          <p className="mt-1.5 max-w-[640px] text-sm text-muted">
            Every chat message runs through the same pipeline. Running on <span className="num text-fg-2">{active ? shortModel(active.model) : "—"}</span>
            {active?.local ? " locally via Ollama" : ""}.
          </p>

          <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line-soft bg-line-soft md:grid-cols-4">
            <Kpi label="Runs" value={formatNumber(stats?.runs)} loading={loading && !stats} />
            <Kpi label="Sessions" value={formatNumber(stats?.sessions)} loading={loading && !stats} />
            <Kpi label="Tokens" value={formatNumber(stats?.tokens)} loading={loading && !stats} />
            <Kpi label="Reviewer approval" value={approval == null ? "—" : `${Math.round(approval * 100)}%`} loading={loading && !stats} />
          </dl>

          <div className="mt-8 grid gap-4 lg:grid-cols-3">
            {AGENTS.map((a, i) => {
              const s = stats?.agents[a.id];
              const Icon = a.icon;
              return (
                <article key={a.id} className="relative flex flex-col rounded-lg border border-line-soft bg-surface">
                  <div className="flex items-center gap-3 border-b border-line-soft px-4 py-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-md border border-line bg-raised text-fg-2">
                      <Icon className="h-4 w-4" />
                    </span>
                    <div>
                      <h2 className="text-sm font-semibold text-fg">{a.name}</h2>
                      <p className="text-2xs text-muted">
                        Step {i + 1} · {a.role}
                      </p>
                    </div>
                    {i < AGENTS.length - 1 ? <ArrowRight className="absolute top-5 -right-3.5 z-10 hidden h-3.5 w-3.5 text-muted lg:block" /> : null}
                  </div>
                  <p className="flex-1 px-4 py-3.5 text-xs leading-relaxed text-fg-2">{a.how}</p>
                  <dl className="grid grid-cols-3 border-t border-line-soft text-center">
                    <Metric label="Runs" value={formatNumber(s?.runs)} />
                    <Metric label="Avg" value={formatMs(s?.avg_ms)} />
                    <Metric label="Failed" value={formatNumber(s?.failed)} tone={s?.failed ? "text-negative" : undefined} />
                  </dl>
                  <p className="border-t border-line-soft px-4 py-2.5 text-2xs text-muted">{a.config(prefs)}</p>
                </article>
              );
            })}
          </div>

          <section className="mt-10">
            <div className="flex items-baseline gap-3">
              <h2 className="text-sm font-semibold text-fg">Recent runs</h2>
              <span className="num text-2xs text-muted">{stats?.recent.length ?? 0}</span>
            </div>
            <div className="mt-3 overflow-x-auto rounded-lg border border-line-soft bg-surface">
              {loading && !stats ? (
                <div className="space-y-3 p-4">
                  {Array.from({ length: 5 }, (_, i) => (
                    <Skeleton key={i} />
                  ))}
                </div>
              ) : !stats?.recent.length ? (
                <EmptyState title="No runs yet" body="Send a message in Chat and its pipeline trace will be recorded here." action={<Link to="/" className="text-xs text-fg underline underline-offset-4">Open chat</Link>} />
              ) : (
                <table className="w-full min-w-[760px] text-xs">
                  <thead>
                    <tr className="border-b border-line-soft text-left text-2xs text-muted">
                      <th className="px-4 py-2.5 font-medium">Session</th>
                      <th className="px-3 py-2.5 font-medium">Mode</th>
                      <th className="px-3 py-2.5 font-medium">Agents</th>
                      <th className="px-3 py-2.5 font-medium">Model</th>
                      <th className="px-3 py-2.5 font-medium">Verdict</th>
                      <th className="px-3 py-2.5 text-right font-medium">Tokens</th>
                      <th className="px-3 py-2.5 text-right font-medium">Duration</th>
                      <th className="px-4 py-2.5 text-right font-medium">When</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.recent.map((r) => (
                      <tr key={r.message_id} className="border-b border-line-soft last:border-0 hover:bg-[#131316]">
                        <td className="max-w-[260px] px-4 py-2.5">
                          <Link to={`/chat/${r.session_id}`} className="block truncate text-fg-2 hover:text-fg">
                            {r.session_title}
                          </Link>
                        </td>
                        <td className="px-3 py-2.5 text-muted">{MODES.find((m) => m.id === r.mode)?.label ?? "—"}</td>
                        <td className="px-3 py-2.5">
                          <span className="flex items-center gap-1">
                            {r.agents.map((a) => (
                              <span key={a.agent} title={`${a.agent}: ${a.status}`}>
                                <AgentStatusIcon status={a.status} className="h-4 w-4 [&_svg]:h-2.5 [&_svg]:w-2.5" />
                              </span>
                            ))}
                          </span>
                        </td>
                        <td className="num max-w-[180px] truncate px-3 py-2.5 text-muted">{r.model ? shortModel(r.model) : "—"}</td>
                        <td className="px-3 py-2.5">
                          {r.verdict === "approved" ? (
                            <Badge tone="positive" dot>
                              Approved
                            </Badge>
                          ) : r.verdict === "changes_requested" ? (
                            <Badge tone="warning" dot>
                              Changes
                            </Badge>
                          ) : r.status === "error" ? (
                            <Badge tone="negative" dot>
                              Failed
                            </Badge>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>
                        <td className="num px-3 py-2.5 text-right text-fg-2">{formatNumber(r.tokens)}</td>
                        <td className="num px-3 py-2.5 text-right text-fg-2">{formatMs(r.duration_ms)}</td>
                        <td className="num px-4 py-2.5 text-right text-muted">{timeAgo(r.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}

function Kpi({ label, value, loading }: { label: string; value: string; loading?: boolean }) {
  return (
    <div className="bg-surface px-4 py-3.5">
      <dt className="text-2xs text-muted">{label}</dt>
      <dd className="num mt-1 text-xl text-fg">{loading ? <Skeleton className="mt-2 h-4 w-16" /> : value}</dd>
    </div>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="border-r border-line-soft px-2 py-2.5 last:border-0">
      <dt className="text-2xs text-muted">{label}</dt>
      <dd className={cn("num mt-0.5 text-sm text-fg", tone)}>{value}</dd>
    </div>
  );
}
