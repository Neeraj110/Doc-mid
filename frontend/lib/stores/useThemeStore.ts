"use client";

import { create } from "zustand";

export type ColorSchemePreference = "system" | "light" | "dark";
export type ResolvedColorScheme = "light" | "dark";

const STORAGE_KEY = "color-scheme";

function getSystemScheme(): ResolvedColorScheme {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function getStoredPreference(): ColorSchemePreference {
  if (typeof window === "undefined") return "system";
  try {
    const val = window.localStorage.getItem(STORAGE_KEY);
    if (val === "light" || val === "dark") {
      return val;
    }
  } catch {
    // Ignore storage access errors
  }
  return "system";
}

function applySchemeToDocument(pref: ColorSchemePreference): void {
  if (typeof document === "undefined") return;
  const metaValue = pref === "system" ? "light dark" : pref;
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute("content", metaValue);
  }
  document.documentElement.style.removeProperty("color-scheme");
}

interface ThemeStoreState {
  preference: ColorSchemePreference;
  systemScheme: ResolvedColorScheme;
  resolvedScheme: ResolvedColorScheme;
  initialized: boolean;
  init: () => () => void;
  setPreference: (pref: ColorSchemePreference) => void;
  toggleTheme: () => void;
}

export const useThemeStore = create<ThemeStoreState>((set, get) => ({
  preference: "system",
  systemScheme: "light",
  resolvedScheme: "light",
  initialized: false,

  init: () => {
    const syncFromEnvironment = () => {
      const preference = getStoredPreference();
      const systemScheme = getSystemScheme();
      const resolvedScheme =
        preference === "system" ? systemScheme : preference;
      applySchemeToDocument(preference);
      set({
        preference,
        systemScheme,
        resolvedScheme,
        initialized: true,
      });
    };

    syncFromEnvironment();

    const mql = window.matchMedia("(prefers-color-scheme: dark)");
    const handleMediaChange = (e: MediaQueryListEvent) => {
      const nextSystem: ResolvedColorScheme = e.matches ? "dark" : "light";
      const { preference } = get();
      set({
        systemScheme: nextSystem,
        resolvedScheme: preference === "system" ? nextSystem : preference,
      });
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY || e.key === null) {
        syncFromEnvironment();
      }
    };

    mql.addEventListener("change", handleMediaChange);
    window.addEventListener("storage", handleStorage);

    return () => {
      mql.removeEventListener("change", handleMediaChange);
      window.removeEventListener("storage", handleStorage);
    };
  },

  setPreference: (pref) => {
    try {
      if (pref === "system") {
        window.localStorage.removeItem(STORAGE_KEY);
      } else {
        window.localStorage.setItem(STORAGE_KEY, pref);
      }
    } catch {
      // Apply in-memory even if localStorage is restricted
    }

    const systemScheme = getSystemScheme();
    const resolvedScheme = pref === "system" ? systemScheme : pref;
    applySchemeToDocument(pref);
    set({
      preference: pref,
      systemScheme,
      resolvedScheme,
    });
  },

  toggleTheme: () => {
    const { preference, setPreference } = get();
    const systemScheme = getSystemScheme();
    const currentlyRendered =
      preference === "system" ? systemScheme : preference;
    const target: ResolvedColorScheme =
      currentlyRendered === "dark" ? "light" : "dark";

    if (target !== systemScheme) {
      setPreference(target);
    } else {
      setPreference("system");
    }
  },
}));
