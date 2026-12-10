"use client";

import * as React from "react";

import { Button } from "@/components/ui/button";

type TelegramWebApp = {
  ready: () => void;
  expand: () => void;
  initData: string;
  initDataUnsafe: { start_param?: string };
  colorScheme?: "light" | "dark";
  themeParams: Record<string, string | undefined>;
  openTelegramLink?: (url: string) => void;
  close: () => void;
};

declare global {
  interface Window {
    Telegram?: { WebApp: TelegramWebApp };
  }
}

/** Poll until telegram-web-app.js exposes initData (may load after hydration). */
function waitForTelegramWebApp(timeoutMs = 8000, intervalMs = 50): Promise<TelegramWebApp | null> {
  return new Promise((resolve) => {
    const deadline = Date.now() + timeoutMs;
    const tick = () => {
      const webApp = window.Telegram?.WebApp;
      if (webApp?.initData) {
        resolve(webApp);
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

const AUTH_FLAG = "ostrata-tg-authed";
const START_PARAM_FLAG = "ostrata-tg-start-consumed";

type ShellError =
  | { kind: "not-telegram" }
  | { kind: "not-linked" }
  | { kind: "generic"; message: string };

type TelegramMiniAppShellProps = {
  children: React.ReactNode;
  /** Called once after auth; receives unconsumed start_param (record deep link) or null. */
  onReady?: (startParam: string | null) => void;
};

function getBotUsername(): string | null {
  return process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME?.trim() || null;
}

export function TelegramMiniAppShell({ children, onReady }: TelegramMiniAppShellProps) {
  const [ready, setReady] = React.useState(false);
  const [error, setError] = React.useState<ShellError | null>(null);
  const [attempt, setAttempt] = React.useState(0);

  React.useEffect(() => {
    let cancelled = false;

    async function boot() {
      const webApp = await waitForTelegramWebApp();
      if (!webApp) {
        if (!cancelled) setError({ kind: "not-telegram" });
        return;
      }

      webApp.ready();
      webApp.expand();

      const scheme = webApp.colorScheme === "light" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", scheme);

      const consumeStartParam = (): string | null => {
        const param = webApp.initDataUnsafe.start_param ?? null;
        if (!param) return null;
        if (sessionStorage.getItem(START_PARAM_FLAG)) return null;
        sessionStorage.setItem(START_PARAM_FLAG, "1");
        return param;
      };

      // Already authenticated this session — skip the auth round trip on navigation.
      if (sessionStorage.getItem(AUTH_FLAG)) {
        if (cancelled) return;
        onReady?.(consumeStartParam());
        setReady(true);
        return;
      }

      let authResponse: Response;
      try {
        authResponse = await fetch("/api/integrations/telegram/miniapp-auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ initData: webApp.initData }),
        });
      } catch {
        if (!cancelled) setError({ kind: "generic", message: "Network error. Check your connection." });
        return;
      }

      const authJson = (await authResponse.json()) as { ok?: boolean; error?: string };
      if (cancelled) return;

      if (!authResponse.ok || !authJson.ok) {
        if (authResponse.status === 403) {
          setError({ kind: "not-linked" });
        } else {
          setError({ kind: "generic", message: authJson.error ?? "Authentication failed." });
        }
        return;
      }

      sessionStorage.setItem(AUTH_FLAG, "1");
      onReady?.(consumeStartParam());
      setReady(true);
    }

    void boot();
    return () => {
      cancelled = true;
    };
  }, [onReady, attempt]);

  function retry() {
    sessionStorage.removeItem(AUTH_FLAG);
    setError(null);
    setReady(false);
    setAttempt((n) => n + 1);
  }

  function openBotChat() {
    const username = getBotUsername();
    if (!username) return;
    const url = `https://t.me/${username}`;
    const webApp = window.Telegram?.WebApp;
    if (webApp?.openTelegramLink) {
      webApp.openTelegramLink(url);
    } else {
      window.open(url, "_blank");
    }
  }

  return (
    <div className="telegram-mini-app">
        {error ? (
          <div className="telegram-mini-app-error">
            {error.kind === "not-telegram" ? (
              <>
                <p className="telegram-mini-app-error-title">Open from Telegram</p>
                <p className="telegram-mini-app-error-body">
                  This app only works inside Telegram. Open the bot and tap the app button.
                </p>
              </>
            ) : error.kind === "not-linked" ? (
              <>
                <p className="telegram-mini-app-error-title">Account not connected</p>
                <p className="telegram-mini-app-error-body">
                  Your Telegram is not linked to OSTRATA. In OSTRATA open Personal space →
                  Connect and tap “Connect Telegram”, then come back here.
                </p>
                <div className="telegram-mini-app-error-actions">
                  {getBotUsername() ? (
                    <Button type="button" size="sm" onClick={openBotChat}>
                      Open bot chat
                    </Button>
                  ) : null}
                  <Button type="button" size="sm" variant="secondary" onClick={retry}>
                    Try again
                  </Button>
                </div>
              </>
            ) : (
              <>
                <p className="telegram-mini-app-error-title">Something went wrong</p>
                <p className="telegram-mini-app-error-body">{error.message}</p>
                <div className="telegram-mini-app-error-actions">
                  <Button type="button" size="sm" variant="secondary" onClick={retry}>
                    Try again
                  </Button>
                </div>
              </>
            )}
          </div>
        ) : ready ? (
          children
        ) : (
          <p className="telegram-mini-app-status">Loading…</p>
        )}
      </div>
  );
}
