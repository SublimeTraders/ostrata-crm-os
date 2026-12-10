"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import {
  THEME_COOKIE_MAX_AGE_SECONDS,
  THEME_STORAGE_KEY,
} from "@/components/theme/theme-init-script";

/** Resolved theme applied to `data-theme`. */
export type OstrataTheme = "dark" | "light";

/** Stored preference — `system` follows OS. */
export type OstrataThemePreference = OstrataTheme | "system";

type ThemeState = {
  preference: OstrataThemePreference;
  theme: OstrataTheme;
};

type ThemeContextValue = {
  theme: OstrataTheme;
  preference: OstrataThemePreference;
  setPreference: (preference: OstrataThemePreference) => void;
  toggleTheme: () => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

const STORAGE_KEY = THEME_STORAGE_KEY;

const listeners = new Set<() => void>();

/** In-memory state after first client read / user change. */
let clientState: ThemeState | null = null;

function emit() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSystemTheme(): OstrataTheme {
  if (typeof window === "undefined") return "dark";
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function resolveTheme(preference: OstrataThemePreference): OstrataTheme {
  return preference === "system" ? getSystemTheme() : preference;
}

function readStoredPreference(): OstrataThemePreference {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "light" || saved === "dark" || saved === "system") return saved;
  } catch {
    /* ignore */
  }
  return "system";
}

function persistThemeCookie(preference: OstrataThemePreference) {
  if (typeof document === "undefined") return;
  try {
    const parts = [
      `${STORAGE_KEY}=${preference}`,
      "path=/",
      `max-age=${THEME_COOKIE_MAX_AGE_SECONDS}`,
      "SameSite=Lax",
    ];
    if (window.location.protocol === "https:") {
      parts.push("Secure");
    }
    document.cookie = parts.join("; ");
  } catch {
    /* ignore */
  }
}

function applyThemeToDocument(theme: OstrataTheme) {
  const root = document.documentElement;
  if (root.getAttribute("data-theme") !== theme) {
    root.setAttribute("data-theme", theme);
  }
  if (root.style.colorScheme !== theme) {
    root.style.colorScheme = theme;
  }
}

/** Telegram mini app owns `data-theme` from Telegram's color scheme. */
function themeIsExternallyOwned(): boolean {
  return /(?:^|\/)telegram(?:\/|$)/.test(window.location.pathname);
}

/** Re-apply resolved theme to `<html>`. Next.js hydration / refresh resets `data-theme` to the SSR default. */
function syncDocumentTheme() {
  if (typeof document === "undefined" || themeIsExternallyOwned()) return;
  applyThemeToDocument(getClientSnapshot().theme);
}

function applyPreference(preference: OstrataThemePreference) {
  const theme = resolveTheme(preference);
  clientState = { preference, theme };
  applyThemeToDocument(theme);
  try {
    localStorage.setItem(STORAGE_KEY, preference);
  } catch {
    /* ignore */
  }
  persistThemeCookie(preference);
  emit();
}

function getClientSnapshot(): ThemeState {
  if (!clientState) {
    const preference = readStoredPreference();
    const theme = resolveTheme(preference);
    clientState = { preference, theme };
    persistThemeCookie(preference);
  }
  // Keep DOM in lockstep with React. Next.js resets `data-theme` on html during
  // hydration / RSC refresh of force-dynamic pages (e.g. Google integrations).
  if (typeof document !== "undefined") {
    applyThemeToDocument(clientState.theme);
  }
  return clientState;
}

/** SSR fallback — must be a stable reference (React caches by Object.is). */
const SERVER_SNAPSHOT: ThemeState = { preference: "system", theme: "dark" };

function getServerSnapshot(): ThemeState {
  return SERVER_SNAPSHOT;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const state = useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);

  useLayoutEffect(() => {
    const root = document.documentElement;
    const observer = new MutationObserver(() => {
      syncDocumentTheme();
    });
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme", "style"] });
    syncDocumentTheme();
    const raf = window.requestAnimationFrame(() => {
      syncDocumentTheme();
    });
    window.addEventListener("pageshow", syncDocumentTheme);
    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(raf);
      window.removeEventListener("pageshow", syncDocumentTheme);
    };
  }, []);

  useEffect(() => {
    if (state.preference !== "system") return;

    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = () => {
      if (!clientState || clientState.preference !== "system") return;
      const next = resolveTheme("system");
      if (next === clientState.theme) return;
      clientState = { preference: "system", theme: next };
      applyThemeToDocument(next);
      emit();
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [state.preference]);

  const setPreference = useCallback((preference: OstrataThemePreference) => {
    applyPreference(preference);
  }, []);

  const toggleTheme = useCallback(() => {
    const current = getClientSnapshot().theme;
    applyPreference(current === "dark" ? "light" : "dark");
  }, []);

  const value = useMemo(
    () => ({
      theme: state.theme,
      preference: state.preference,
      setPreference,
      toggleTheme,
    }),
    [state.theme, state.preference, setPreference, toggleTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within ThemeProvider");
  }
  return ctx;
}
