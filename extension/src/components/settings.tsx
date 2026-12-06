import { useEffect, useState } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
import { createApi } from "../lib/api";
import { DEFAULT_SETTINGS, ensureHostPermission, type Settings } from "../lib/storage";
import { Badge, Button, IconButton, shortModel, Toggle } from "./ui";

interface ModelOption {
  provider: string;
  model: string;
}

export function SettingsView({ settings, onSave, onClose }: { settings: Settings; onSave: (s: Settings) => Promise<void>; onClose: () => void }) {
  const [draft, setDraft] = useState(settings);
  const [models, setModels] = useState<ModelOption[]>([]);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [testing, setTesting] = useState(false);

  const test = async (base = draft.apiBase) => {
    setTesting(true);
    const api = createApi(base);
    try {
      const [providers, ollama] = await Promise.all([api.providers(), api.ollamaModels().catch(() => null)]);
      const options: ModelOption[] = [];
      for (const p of providers.providers) {
        if (!p.configured) continue;
        const local = p.local && ollama?.reachable ? ollama.models.map((m) => m.name) : [p.default_model];
        for (const model of local) options.push({ provider: p.id, model });
      }
      setModels(options);
      setStatus({ ok: true, text: `Connected · using ${providers.effective_provider} by default` });
    } catch (e) {
      setModels([]);
      setStatus({ ok: false, text: (e as Error).message });
    } finally {
      setTesting(false);
    }
  };

  useEffect(() => {
    void test(settings.apiBase);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async () => {
    const base = draft.apiBase.trim().replace(/\/+$/, "");
    if (!(await ensureHostPermission(base))) {
      setStatus({ ok: false, text: "Chrome did not grant access to that address." });
      return;
    }
    await onSave({ ...draft, apiBase: base });
    onClose();
  };

  const value = draft.provider && draft.model ? `${draft.provider}::${draft.model}` : "";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-line-soft px-2">
        <IconButton label="Back" onClick={onClose}>
          <ArrowLeft className="h-4 w-4" />
        </IconButton>
        <h1 className="text-sm font-semibold text-fg">Settings</h1>
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4">
        <Field label="API server" hint="Where the CodePilot backend runs. Local by default; use your hosted URL to run it anywhere.">
          <div className="flex gap-2">
            <input
              value={draft.apiBase}
              onChange={(e) => setDraft({ ...draft, apiBase: e.target.value })}
              placeholder="http://127.0.0.1:8000"
              spellCheck={false}
              className="num h-8 min-w-0 flex-1 rounded-md border border-line bg-surface px-2.5 text-xs text-fg placeholder:text-muted focus:border-accent focus:outline-none"
            />
            <Button onClick={() => void test()} disabled={testing} className="w-[60px]">
              {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Test"}
            </Button>
          </div>
          {status ? (
            <Badge tone={status.ok ? "positive" : "negative"} dot className="mt-2 h-auto max-w-full py-0.5 whitespace-normal">
              {status.text}
            </Badge>
          ) : null}
        </Field>

        <Field label="Model" hint="Automatic uses the backend's default: a configured cloud provider, otherwise local Ollama.">
          <select
            value={value}
            onChange={(e) => {
              const [provider, model] = e.target.value ? e.target.value.split("::") : [null, null];
              setDraft({ ...draft, provider, model });
            }}
            className="num h-8 w-full rounded-md border border-line bg-surface px-2 text-xs text-fg focus:border-accent focus:outline-none"
          >
            <option value="">Automatic</option>
            {models.map((m) => (
              <option key={`${m.provider}::${m.model}`} value={`${m.provider}::${m.model}`}>
                {shortModel(m.model)} · {m.provider}
              </option>
            ))}
          </select>
        </Field>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm text-fg">Reviewer agent</p>
            <p className="mt-0.5 text-2xs text-muted">Checks solutions and reports complexity. Adds a few seconds.</p>
          </div>
          <Toggle checked={draft.review} onChange={(review) => setDraft({ ...draft, review })} label="Reviewer agent" />
        </div>
      </div>

      <div className="flex shrink-0 gap-2 border-t border-line-soft px-4 py-3">
        <Button variant="ghost" onClick={() => setDraft(DEFAULT_SETTINGS)}>
          Reset
        </Button>
        <Button variant="primary" className="ml-auto" onClick={() => void save()}>
          Save
        </Button>
      </div>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-sm text-fg">{label}</p>
      <p className="mt-0.5 mb-2 text-2xs leading-relaxed text-muted">{hint}</p>
      {children}
    </div>
  );
}
