import { useEffect, useState } from "react";
import { getStore } from "./idb";
import { Observable } from "./observable";

export interface UserPreferences {
  sidebarCollapsed: boolean;
  rememberFiles: boolean;
  keepFileCopies: boolean;
  exportFormats: Record<string, string>;
}

const DEFAULT_PREFS: UserPreferences = {
  sidebarCollapsed: false,
  rememberFiles: true,
  keepFileCopies: false,
  exportFormats: {},
};

const PREFS_KEY = "preferences";
export const preferences = new Observable<UserPreferences>(DEFAULT_PREFS);
let loaded = false;

export async function loadPreferences(): Promise<UserPreferences> {
  try {
    const saved = await (await getStore()).get<Partial<UserPreferences>>("kv", PREFS_KEY);
    preferences.set({ ...DEFAULT_PREFS, ...(saved && typeof saved === "object" ? saved : {}) });
  } catch {
    preferences.set(DEFAULT_PREFS);
  }
  loaded = true;
  return preferences.get();
}

export function ensurePreferencesLoaded() {
  if (!loaded) void loadPreferences();
}

export function usePreferences(): UserPreferences {
  const [val, setVal] = useState<UserPreferences>(() => preferences.get());
  useEffect(() => {
    ensurePreferencesLoaded();
    setVal(preferences.get());
    return preferences.subscribe(() => setVal(preferences.get()));
  }, []);
  return val;
}

export async function updatePreferences(patch: Partial<UserPreferences>) {
  const next = { ...preferences.get(), ...patch };
  preferences.set(next);
  await (await getStore()).put("kv", PREFS_KEY, next);
}
