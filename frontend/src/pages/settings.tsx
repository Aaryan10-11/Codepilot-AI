import { useState } from "react";
import { Cpu, Loader2, RefreshCw } from "lucide-react";
import { Topbar } from "../components/shell/topbar";
import { ModelPicker } from "../components/ui/model-picker";
import { Badge, Button, Toggle } from "../components/ui/primitives";
import { api, ApiError } from "../lib/api";
import { cn, formatBytes, formatMs, MODES, PROVIDER_LABELS } from "../lib/utils";
import { usePrefs } from "../stores/prefs";
import { shortModel, useSystem } from "../stores/system";

const ENV_KEYS: Record<string, string> = {
  openai: "OPENAI_API_KEY",
  anthropic: "ANTHROPIC_API_KEY",
  google: "GEMINI_API_KEY",
  deepseek: "DEEPSEEK_API_KEY",
  ollama: "CODEPILOT_LLM__OLLAMA__BASE_URL",
};

export function SettingsPage() {
  const { providers, ollama, health, execution, load, online } = useSystem();
  const prefs = usePrefs();
  const [verifying, setVerifying] = useState<string | null>(null);
  const [verified, setVerified] = useState<Record<string, { ok: boolean; text: string }>>({});
  const [refreshing, setRefreshing] = useState(false);

  const verify = async (id: string) => {
    setVerifying(id);
    try {
      const r = await api.verifyProvider(id);
      setVerified((v) => ({ ...v, [id]: { ok: true, text: `Responded in ${formatMs(r.latency_ms)}` } }));
    } catch (e) {
      setVerified((v) => ({ ...v, [id]: { ok: false, text: e instanceof ApiError ? e.message : "Verification failed" } }));
    } finally {
      setVerifying(null);
    }
  };

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  return (
    <>
      <Topbar
        crumbs={["Settings"]}
        actions={
          <Button variant="ghost" size="sm" onClick={() => void refresh()} disabled={refreshing}>
            <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} /> Refresh
          </Button>
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[920px] px-6 py-8 lg:px-8">
          <h1 className="text-xl font-semibold tracking-tight text-fg">Settings</h1>
          <p className="mt-1 text-sm text-muted">Models, agent defaults and the state of the API server.</p>

          <Section title="Defaults" description="Applied to new messages. Stored in this browser.">
            <Row label="Model" hint="Automatic uses the first configured cloud provider, otherwise local Ollama.">
              <ModelPicker direction="down" />
            </Row>
            <Row label="Default mode">
              <div role="tablist" className="flex flex-wrap gap-4">
                {MODES.map((m) => (
                  <button key={m.id} type="button" role="tab" aria-selected={prefs.mode === m.id} className="tab !h-7 !text-xs" onClick={() => prefs.setMode(m.id)}>
                    {m.label}
                  </button>
                ))}
              </div>
            </Row>
            <Row label="Codebase context" hint="The Context agent retrieves relevant files from the indexed workspace.">
              <Toggle checked={prefs.useContext} onChange={prefs.setUseContext} label="Codebase context" />
            </Row>
            <Row label="Reviewer agent" hint="Checks each answer and reports complexity and findings.">
              <Toggle checked={prefs.review} onChange={prefs.setReview} label="Reviewer agent" />
            </Row>
          </Section>

          <Section
            title="Model providers"
            description={
              <>
                Keys are read by the API server from the environment or <span className="num">backend/.env</span>, never sent to the browser.
              </>
            }
          >
            {(providers?.providers ?? []).map((p) => {
              const v = verified[p.id];
              const effective = providers?.effective_provider === p.id;
              return (
                <div key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5">
                  <div className="min-w-[180px] flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-fg">{PROVIDER_LABELS[p.id] ?? p.id}</span>
                      {effective ? <Badge tone="accent">In use</Badge> : null}
                    </div>
                    <p className="num mt-0.5 text-2xs text-muted">
                      {p.configured ? shortModel(p.default_model) : `Set ${ENV_KEYS[p.id] ?? "an API key"} to enable`}
                    </p>
                    {v ? <p className={cn("mt-1 text-2xs", v.ok ? "text-positive-ink" : "text-negative")}>{v.text}</p> : null}
                  </div>
                  <Badge tone={p.configured ? "positive" : "neutral"} dot>
                    {p.configured ? (p.local ? "Local" : "Configured") : "Not configured"}
                  </Badge>
                  <Button variant="secondary" size="sm" disabled={!p.configured || verifying === p.id} onClick={() => void verify(p.id)} className="w-[74px]">
                    {verifying === p.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Verify"}
                  </Button>
                </div>
              );
            })}
            {!providers ? <p className="px-4 py-4 text-sm text-muted">{online === false ? "The API server is not reachable." : "Loading…"}</p> : null}
          </Section>

          <Section
            title="Local models"
            description={
              <>
                Served by Ollama at <span className="num">{ollama?.base_url ?? "localhost:11434"}</span>.
              </>
            }
          >
            {ollama?.reachable ? (
              ollama.models.length ? (
                ollama.models.map((m) => (
                  <div key={m.name} className="flex items-center gap-3 px-4 py-3">
                    <Cpu className="h-4 w-4 text-muted" />
                    <span className="num min-w-0 flex-1 truncate text-xs text-fg-2" title={m.name}>
                      {shortModel(m.name)}
                    </span>
                    {m.parameter_size ? <span className="num text-2xs text-muted">{m.parameter_size}</span> : null}
                    {m.family ? <span className="num hidden text-2xs text-muted sm:inline">{m.family}</span> : null}
                    {m.size ? <span className="num w-16 text-right text-2xs text-muted">{formatBytes(m.size)}</span> : null}
                  </div>
                ))
              ) : (
                <p className="px-4 py-3.5 text-sm text-muted">
                  Ollama is running but has no models. Pull one with <span className="num text-fg-2">ollama pull qwen2.5-coder:7b</span>.
                </p>
              )
            ) : (
              <p className="px-4 py-3.5 text-sm text-muted">
                Ollama is not reachable{ollama?.error ? ` (${ollama.error})` : ""}. Install it from ollama.com and run <span className="num text-fg-2">ollama serve</span>.
              </p>
            )}
          </Section>

          <Section title="System" description="Live status reported by the API server.">
            <Row label="API server">
              <Badge tone={online ? (health?.status === "ok" ? "positive" : "warning") : "negative"} dot>
                {online ? (health ? `${health.status} · v${health.version}` : "online") : "offline"}
              </Badge>
            </Row>
            {health ? (
              <Row label="Environment">
                <span className="num text-xs text-fg-2">
                  {health.environment} · up {formatMs(health.uptime_seconds * 1000)}
                </span>
              </Row>
            ) : null}
            <Row label="Code runner" hint={execution?.enabled ? `Languages: ${execution.languages.join(", ")}` : "Set CODEPILOT_EXECUTION__ENABLED=true to enable."}>
              <Badge tone={execution?.enabled ? "positive" : "neutral"} dot>
                {execution?.enabled ? `Enabled · ${execution.timeout_seconds}s limit` : "Disabled"}
              </Badge>
            </Row>
            {health?.components.map((c) => (
              <Row key={c.name} label={c.name} hint={c.detail ?? undefined}>
                <span className="flex items-center gap-2">
                  {c.latency_ms != null ? <span className="num text-2xs text-muted">{formatMs(c.latency_ms)}</span> : null}
                  <Badge tone={c.status === "up" ? "positive" : c.required ? "negative" : "neutral"} dot>
                    {c.status === "up" ? "up" : c.required ? "down" : "not running · optional"}
                  </Badge>
                </span>
              </Row>
            ))}
          </Section>
        </div>
      </div>
    </>
  );
}

function Section({ title, description, children }: { title: string; description?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="mt-8 grid gap-4 md:grid-cols-[220px_1fr]">
      <div>
        <h2 className="text-sm font-semibold text-fg">{title}</h2>
        {description ? <p className="mt-1 text-xs leading-relaxed text-muted">{description}</p> : null}
      </div>
      <div className="divide-y divide-line-soft rounded-lg border border-line-soft bg-surface">{children}</div>
    </section>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5">
      <div className="min-w-[160px] flex-1">
        <p className="text-sm text-fg">{label}</p>
        {hint ? <p className="mt-0.5 text-2xs text-muted">{hint}</p> : null}
      </div>
      {children}
    </div>
  );
}
