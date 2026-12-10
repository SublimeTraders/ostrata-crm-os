"use client";

import { useServerInsertedHTML } from "next/navigation";
import { useRef } from "react";

const TELEGRAM_WEB_APP_SRC = "https://telegram.org/js/telegram-web-app.js";

/** Loads Telegram Web App SDK before paint without a <script> in the React tree (React 19). */
export function TelegramWebAppScript() {
  const inserted = useRef(false);

  useServerInsertedHTML(() => {
    if (inserted.current) return null;
    inserted.current = true;
    return <script src={TELEGRAM_WEB_APP_SRC} />;
  });

  return null;
}
