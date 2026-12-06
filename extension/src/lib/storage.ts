/**
 * Settings and per-problem session ids, in chrome.storage.local when running as
 * an extension and localStorage when the panel runs as a plain page (npm run dev).
 */
import { inExtension } from "./leetcode";

export interface Settings {
  /** Where the CodePilot API runs. Empty in dev, where Vite proxies /v1. */
  apiBase: string;
  provider: string | null;
  model: string | null;
  review: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  apiBase: inExtension ? "http://127.0.0.1:8000" : "",
  provider: null,
  model: null,
  review: true,
};

async function get<T>(key: string, fallback: T): Promise<T> {
  if (inExtension) {
    const stored = await chrome.storage.local.get(key);
    return (stored[key] as T | undefined) ?? fallback;
  }
  try {
    const raw = localStorage.getItem(`codepilot-ext:${key}`);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

async function set<T>(key: string, value: T): Promise<void> {
  if (inExtension) await chrome.storage.local.set({ [key]: value });
  else localStorage.setItem(`codepilot-ext:${key}`, JSON.stringify(value));
}

export const loadSettings = async () => ({ ...DEFAULT_SETTINGS, ...(await get<Partial<Settings>>("settings", {})) });
export const saveSettings = (s: Settings) => set("settings", s);

export const loadSessionFor = async (slug: string) => (await get<Record<string, string>>("sessions", {}))[slug] ?? null;
export async function saveSessionFor(slug: string, id: string | null) {
  const all = await get<Record<string, string>>("sessions", {});
  if (id) all[slug] = id;
  else delete all[slug];
  await set("sessions", all);
}

/**
 * Extension pages can only call hosts listed in the manifest. Ask for a custom
 * API host at the moment the user saves it (must run from a click).
 */
export async function ensureHostPermission(apiBase: string): Promise<boolean> {
  if (!inExtension || !apiBase) return true;
  let origin: string;
  try {
    origin = `${new URL(apiBase).origin}/*`;
  } catch {
    return false;
  }
  if (await chrome.permissions.contains({ origins: [origin] })) return true;
  return chrome.permissions.request({ origins: [origin] });
}
