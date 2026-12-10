"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

function waitForTelegramInitData(timeoutMs = 8000, intervalMs = 50): Promise<string | null> {
  return new Promise((resolve) => {
    const deadline = Date.now() + timeoutMs;
    const tick = () => {
      const initData = window.Telegram?.WebApp?.initData;
      if (initData) {
        resolve(initData);
        return;
      }
      if (Date.now() >= deadline) {
        resolve(null);
        return;
      }
      window.setTimeout(tick, intervalMs);
    };
    tick();
  });
}

/** If BotFather points at site root, send Telegram WebView users to /telegram. */
export function TelegramWebAppRedirect() {
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const initData = await waitForTelegramInitData();
      if (!initData || cancelled) {
        return;
      }

      const startParam = window.Telegram?.WebApp?.initDataUnsafe?.start_param;
      if (startParam?.startsWith("record_")) {
        router.replace(`/telegram/record/${startParam.slice("record_".length)}`);
        return;
      }

      router.replace("/telegram");
    })();

    return () => {
      cancelled = true;
    };
  }, [router]);

  return null;
}
