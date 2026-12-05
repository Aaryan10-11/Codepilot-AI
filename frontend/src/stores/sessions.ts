import { create } from "zustand";
import { api } from "../lib/api";
import type { SessionSummary } from "../lib/types";

interface SessionsState {
  sessions: SessionSummary[];
  loaded: boolean;
  refresh: () => Promise<void>;
  upsert: (summary: Partial<SessionSummary> & { id: string }) => void;
  remove: (id: string) => Promise<void>;
  rename: (id: string, title: string) => Promise<void>;
}

export const useSessions = create<SessionsState>()((set, get) => ({
  sessions: [],
  loaded: false,

  refresh: async () => {
    try {
      const { sessions } = await api.sessions();
      set({ sessions, loaded: true });
    } catch {
      set({ loaded: true });
    }
  },

  upsert: (summary) => {
    const existing = get().sessions.find((s) => s.id === summary.id);
    const now = Date.now() / 1000;
    const merged: SessionSummary = {
      title: "New chat",
      mode: "code",
      created_at: now,
      message_count: 0,
      preview: "",
      ...existing,
      ...summary,
      updated_at: summary.updated_at ?? now,
    };
    set({ sessions: [merged, ...get().sessions.filter((s) => s.id !== summary.id)] });
  },

  remove: async (id) => {
    await api.deleteSession(id);
    set({ sessions: get().sessions.filter((s) => s.id !== id) });
  },

  rename: async (id, title) => {
    const updated = await api.renameSession(id, title);
    set({ sessions: get().sessions.map((s) => (s.id === id ? { ...s, ...updated } : s)) });
  },
}));
