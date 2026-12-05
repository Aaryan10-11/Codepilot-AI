import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Mode } from "../lib/types";

interface PrefsState {
  /** null = let the backend pick (first configured cloud provider, else Ollama). */
  provider: string | null;
  model: string | null;
  mode: Mode;
  review: boolean;
  useContext: boolean;
  insightsOpen: boolean;
  setModel: (provider: string | null, model: string | null) => void;
  setMode: (mode: Mode) => void;
  setReview: (review: boolean) => void;
  setUseContext: (useContext: boolean) => void;
  setInsightsOpen: (open: boolean) => void;
}

export const usePrefs = create<PrefsState>()(
  persist(
    (set) => ({
      provider: null,
      model: null,
      mode: "code",
      review: true,
      useContext: true,
      insightsOpen: true,
      setModel: (provider, model) => set({ provider, model }),
      setMode: (mode) => set({ mode }),
      setReview: (review) => set({ review }),
      setUseContext: (useContext) => set({ useContext }),
      setInsightsOpen: (insightsOpen) => set({ insightsOpen }),
    }),
    { name: "codepilot-prefs", version: 2 },
  ),
);
