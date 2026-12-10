"use client";

import { useEffect } from "react";

import { ensurePwaInstallListener } from "@/components/pwa/pwa-deferred-prompt";

/** Registers the installability service worker. No fetch intercept, no install UI. */
export function PwaRegister() {
  useEffect(() => {
    ensurePwaInstallListener();

    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }
    void navigator.serviceWorker
      .register("/sw.js")
      .then((registration) => {
        void registration.update();
      })
      .catch(() => {
        // Registration can fail on non-HTTPS local origins; ignore.
      });
  }, []);

  return null;
}
