import { create } from "zustand";
import { api } from "../lib/api";
import type { HealthReport, OllamaModels, ProviderList, WorkspaceInfo } from "../lib/types";

export interface ModelOption {
  provider: string;
  model: string;
  label: string;
  local: boolean;
}

interface SystemState {
  online: boolean | null;
  providers: ProviderList | null;
  ollama: OllamaModels | null;
  workspace: WorkspaceInfo | null;
  health: HealthReport | null;
  execution: { enabled: boolean; languages: string[]; timeout_seconds: number } | null;
  reindexing: boolean;
  load: () => Promise<void>;
  reindex: () => Promise<void>;
}

export const useSystem = create<SystemState>()((set, get) => ({
  online: null,
  providers: null,
  ollama: null,
  workspace: null,
  health: null,
  execution: null,
  reindexing: false,

  load: async () => {
    // Each piece lands as soon as it arrives: the health probe can take seconds
    // when optional infrastructure times out, and must not hold up the rest.
    await Promise.allSettled([
      api.providers().then(
        (providers) => set({ online: true, providers }),
        () => set({ online: false }),
      ),
      api.ollamaModels().then(
        (ollama) => set({ ollama }),
        () => set({ ollama: null }),
      ),
      api.workspace().then(
        (workspace) => set({ workspace }),
        () => set({ workspace: get().workspace }),
      ),
      api.health().then(
        (health) => set({ health }),
        () => set({ health: null }),
      ),
      api.execution().then(
        (execution) => set({ execution }),
        () => set({ execution: null }),
      ),
    ]);
  },

  reindex: async () => {
    set({ reindexing: true });
    try {
      await api.reindex();
      set({ workspace: await api.workspace() });
    } finally {
      set({ reindexing: false });
    }
  },
}));

/** Every model the user can pick: configured cloud defaults plus local Ollama models. */
export function modelOptions(providers: ProviderList | null, ollama: OllamaModels | null): ModelOption[] {
  if (!providers) return [];
  const options: ModelOption[] = [];
  for (const p of providers.providers) {
    if (!p.configured) continue;
    if (p.local) {
      const local = ollama?.reachable ? ollama.models : [];
      if (local.length === 0) options.push({ provider: p.id, model: p.default_model, label: p.default_model, local: true });
      for (const m of local) options.push({ provider: p.id, model: m.name, label: m.name, local: true });
    } else {
      options.push({ provider: p.id, model: p.default_model, label: p.default_model, local: false });
    }
  }
  return options;
}

/** Shorten "WhiteRabbitNeo/WhiteRabbitNeo-2.5-Qwen-2.5-Coder-7B:latest" to something readable. */
export function shortModel(model: string): string {
  const base = model.split("/").pop() ?? model;
  return base.replace(/:latest$/, "");
}
