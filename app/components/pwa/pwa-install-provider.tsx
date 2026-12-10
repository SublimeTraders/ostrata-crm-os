"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";

import {
  clearDeferredInstallPrompt,
  ensurePwaInstallListener,
  subscribeDeferredInstallPrompt,
  type BeforeInstallPromptEvent,
} from "@/components/pwa/pwa-deferred-prompt";
import {
  isAppleTouchDevice,
  isPwaInstallSuppressed,
  isStandaloneDisplay,
  writePwaInstalled,
  writePwaSnooze,
} from "@/components/pwa/pwa-install-preference";
import { toLogicalPathname } from "@/lib/i18n/auth-paths";

export type PwaInstallSurface = "chrome" | "ios" | "unavailable";
export type PwaInstallStep = "offer" | "confirm" | "success";

type PwaInstallContextValue = {
  /** True when this device already runs Ostrata as an installed app. */
  isStandalone: boolean;
  /** Show Install app in the user menu (not standalone). */
  showMenuInstall: boolean;
  open: boolean;
  surface: PwaInstallSurface | null;
  step: PwaInstallStep;
  busy: boolean;
  openInstall: () => void;
  dismiss: () => void;
  markIosInstalled: () => void;
  installChrome: () => Promise<void>;
};

const PwaInstallContext = createContext<PwaInstallContextValue | null>(null);

const SUCCESS_CLOSE_MS = 1800;

function isDashboardPath(pathname: string | null): boolean {
  if (!pathname) return false;
  const logical = toLogicalPathname(pathname);
  return logical === "/dashboard" || logical.startsWith("/dashboard/");
}

export function PwaInstallProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [standalone, setStandalone] = useState(false);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [appleTouch, setAppleTouch] = useState(false);
  const [open, setOpen] = useState(false);
  const [surface, setSurface] = useState<PwaInstallSurface | null>(null);
  const [step, setStep] = useState<PwaInstallStep>("offer");
  const [autoArmed, setAutoArmed] = useState(false);

  const busy = step === "confirm";

  useEffect(() => {
    setStandalone(isStandaloneDisplay());
    setAppleTouch(isAppleTouchDevice());
    ensurePwaInstallListener();

    const syncStandalone = () => {
      if (isStandaloneDisplay()) {
        setStandalone(true);
        writePwaInstalled();
        setOpen(false);
        setStep("offer");
        setSurface(null);
      }
    };

    window.addEventListener("visibilitychange", syncStandalone);
    const media = window.matchMedia("(display-mode: standalone)");
    media.addEventListener("change", syncStandalone);

    const unsubscribe = subscribeDeferredInstallPrompt((event) => {
      setDeferredPrompt(event);
    });

    // Allow auto-prompt once per mount after client hydration.
    setAutoArmed(true);

    return () => {
      unsubscribe();
      window.removeEventListener("visibilitychange", syncStandalone);
      media.removeEventListener("change", syncStandalone);
    };
  }, []);

  // Auto-open on dashboard only (respects snooze). Manual open bypasses snooze.
  useEffect(() => {
    if (!autoArmed || standalone || open) return;
    if (!isDashboardPath(pathname)) return;
    if (isPwaInstallSuppressed()) return;

    if (appleTouch) {
      setSurface("ios");
      setStep("offer");
      setOpen(true);
      return;
    }

    if (deferredPrompt) {
      setSurface("chrome");
      setStep("offer");
      setOpen(true);
    }
  }, [appleTouch, autoArmed, deferredPrompt, open, pathname, standalone]);

  const closeAndReset = useCallback(() => {
    setOpen(false);
    setSurface(null);
    setStep("offer");
  }, []);

  const dismiss = useCallback(() => {
    if (busy) return;
    writePwaSnooze();
    closeAndReset();
  }, [busy, closeAndReset]);

  const openInstall = useCallback(() => {
    if (isStandaloneDisplay()) {
      setStandalone(true);
      return;
    }
    setStep("offer");
    if (isAppleTouchDevice()) {
      setSurface("ios");
      setOpen(true);
      return;
    }
    if (deferredPrompt) {
      setSurface("chrome");
      setOpen(true);
      return;
    }
    setSurface("unavailable");
    setOpen(true);
  }, [deferredPrompt]);

  const markIosInstalled = useCallback(() => {
    writePwaInstalled();
    setStep("success");
    window.setTimeout(() => {
      closeAndReset();
    }, SUCCESS_CLOSE_MS);
  }, [closeAndReset]);

  const installChrome = useCallback(async () => {
    if (!deferredPrompt || busy) return;
    setStep("confirm");
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === "accepted") {
        writePwaInstalled();
        clearDeferredInstallPrompt();
        setDeferredPrompt(null);
        setStep("success");
        window.setTimeout(() => {
          closeAndReset();
        }, SUCCESS_CLOSE_MS);
        return;
      }
      // Prompt consumed by Chrome even when declined — keep event cleared.
      clearDeferredInstallPrompt();
      setDeferredPrompt(null);
      writePwaSnooze();
      closeAndReset();
    } catch {
      clearDeferredInstallPrompt();
      setDeferredPrompt(null);
      writePwaSnooze();
      closeAndReset();
    }
  }, [busy, closeAndReset, deferredPrompt]);

  const value = useMemo<PwaInstallContextValue>(
    () => ({
      isStandalone: standalone,
      showMenuInstall: !standalone,
      open,
      surface,
      step,
      busy,
      openInstall,
      dismiss,
      markIosInstalled,
      installChrome,
    }),
    [
      standalone,
      open,
      surface,
      step,
      busy,
      openInstall,
      dismiss,
      markIosInstalled,
      installChrome,
    ],
  );

  return (
    <PwaInstallContext.Provider value={value}>{children}</PwaInstallContext.Provider>
  );
}

export function usePwaInstall() {
  const ctx = useContext(PwaInstallContext);
  if (!ctx) {
    throw new Error("usePwaInstall must be used within PwaInstallProvider");
  }
  return ctx;
}

/** Safe for chrome outside the provider (returns null). */
export function useOptionalPwaInstall() {
  return useContext(PwaInstallContext);
}
