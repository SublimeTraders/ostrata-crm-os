export function getTelegramBotToken(): string | null {
  return process.env.TELEGRAM_BOT_TOKEN?.trim() || null;
}

export function getTelegramWebhookSecret(): string | null {
  return process.env.TELEGRAM_WEBHOOK_SECRET?.trim() || null;
}

export function getTelegramBotUsername(): string | null {
  return (
    process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME?.trim() ||
    process.env.TELEGRAM_BOT_USERNAME?.trim() ||
    null
  );
}

export function isTelegramIntegrationConfigured(): boolean {
  return Boolean(getTelegramBotToken() && getTelegramBotUsername());
}

export function getTelegramBotDeepLink(startParam?: string): string | null {
  const username = getTelegramBotUsername();
  if (!username) return null;
  const base = `https://t.me/${username}`;
  if (!startParam) return base;
  return `${base}?start=${encodeURIComponent(startParam)}`;
}

/** Public origin for Telegram Web App / inline keyboard links. */
export function getTelegramAppBaseUrl(): string {
  const site = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (site) return site.replace(/\/$/, "");
  const explicit = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (explicit) return explicit.replace(/\/$/, "");
  return "http://localhost:3000";
}
