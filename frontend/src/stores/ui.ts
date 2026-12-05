import { create } from "zustand";

interface UIState {
  paletteOpen: boolean;
  mobileNavOpen: boolean;
  /** Text to drop into the composer (from Codebase/Problems "Ask" actions). */
  draft: { text: string; mode?: import("../lib/types").Mode; autoSend?: boolean } | null;
  setPaletteOpen: (open: boolean) => void;
  setMobileNavOpen: (open: boolean) => void;
  setDraft: (draft: UIState["draft"]) => void;
}

export const useUI = create<UIState>()((set) => ({
  paletteOpen: false,
  mobileNavOpen: false,
  draft: null,
  setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
  setMobileNavOpen: (mobileNavOpen) => set({ mobileNavOpen }),
  setDraft: (draft) => set({ draft }),
}));
