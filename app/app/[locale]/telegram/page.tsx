"use client";

import { useRouter } from "next/navigation";
import * as React from "react";

import { TelegramChatView } from "@/components/telegram/telegram-chat-view";
import { TelegramMiniAppShell } from "@/components/telegram/telegram-mini-app-shell";
import { TelegramTabBar } from "@/components/telegram/telegram-tab-bar";

export default function TelegramIndexPage() {
  const router = useRouter();
  const [redirecting, setRedirecting] = React.useState(false);

  const handleReady = React.useCallback(
    (startParam: string | null) => {
      if (startParam?.startsWith("record_")) {
        setRedirecting(true);
        router.replace(`/telegram/record/${startParam.slice("record_".length)}`);
      }
    },
    [router],
  );

  return (
    <TelegramMiniAppShell onReady={handleReady}>
      {redirecting ? (
        <p className="telegram-mini-app-status">Opening record…</p>
      ) : (
        <>
          <TelegramChatView />
          <TelegramTabBar />
        </>
      )}
    </TelegramMiniAppShell>
  );
}
