"use client";

/**
 * Shared PWA install preference (snooze / installed) for Chrome + iOS guides.
 */

export const PWA_INSTALL_STORAGE_KEY = "ostrata-pwa-install";
export const PWA_INSTALL_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

export type PwaInstallPreference =
  | { status: "installed" }
  | { status: "snoozed"; until: number };

export function isStandaloneDisplay(): boolean {
  if (typeof window === "undefined") return false;
  if (window.matchMedia("(display-mode: standalone)").matches) return true;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true;
}

/** iPhone / iPod / iPad (incl. iPadOS desktop UA). */
export function isAppleTouchDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  if (/iPhone|iPod|iPad/i.test(ua)) return true;
  // iPadOS 13+ can report as Mac with touch.
  if (
    navigator.platform === "MacIntel" &&
    typeof navigator.maxTouchPoints === "number" &&
    navigator.maxTouchPoints > 1
  ) {
    return true;
  }
  return false;
}

export function readPwaInstallPreference(): PwaInstallPreference | null {
  try {
    const value = localStorage.getItem(PWA_INSTALL_STORAGE_KEY);
    if (!value) return null;
    if (value === "installed") {
      return { status: "installed" };
    }
    if (value === "dismissed") {
      const migrated: PwaInstallPreference = {
        status: "snoozed",
        until: Date.now() + PWA_INSTALL_SNOOZE_MS,
      };
      localStorage.setItem(PWA_INSTALL_STORAGE_KEY, JSON.stringify(migrated));
      return migrated;
    }
    const parsed = JSON.parse(value) as PwaInstallPreference;
    if (parsed?.status === "installed") return parsed;
    if (
      parsed?.status === "snoozed" &&
      typeof parsed.until === "number" &&
      Number.isFinite(parsed.until)
    ) {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

export function isPwaInstallSuppressed(): boolean {
  const stored = readPwaInstallPreference();
  if (!stored) return false;
  if (stored.status === "installed") return true;
  return stored.until > Date.now();
}

export function writePwaInstalled() {
  try {
    localStorage.setItem(
      PWA_INSTALL_STORAGE_KEY,
      JSON.stringify({ status: "installed" } satisfies PwaInstallPreference),
    );
  } catch {
    // ignore
  }
}

export function writePwaSnooze() {
  try {
    localStorage.setItem(
      PWA_INSTALL_STORAGE_KEY,
      JSON.stringify({
        status: "snoozed",
        until: Date.now() + PWA_INSTALL_SNOOZE_MS,
      } satisfies PwaInstallPreference),
    );
  } catch {
    // ignore
  }
}
