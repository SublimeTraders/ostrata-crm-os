import { localizeHref } from "@/lib/i18n/marketing-slugs";
import { sendBrevoTransactionalEmail } from "@/lib/notifications/brevo";

export type NotificationLocale = "en" | "fr";

export function normalizeNotificationLocale(
  value: string | null | undefined,
): NotificationLocale {
  return value === "fr" ? "fr" : "en";
}

/** Logical app path (may include query) localized for email CTAs. */
export function emailPath(
  logicalPath: string,
  locale: NotificationLocale | string | null | undefined,
): string {
  return localizeHref(logicalPath, normalizeNotificationLocale(locale));
}

/**
 * Resolves the app origin for email links. When `requestOrigin` is provided
 * (e.g. member invites), it takes precedence; otherwise the origin is built
 * from env only.
 */
export function resolveAppOrigin(requestOrigin: string | null = null): string {
  if (requestOrigin?.trim()) {
    return requestOrigin.trim().replace(/\/$/, "");
  }

  const site = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "");
  if (site) {
    return site;
  }

  const vercel = process.env.VERCEL_URL?.trim().replace(/\/$/, "");
  if (vercel) {
    return vercel.startsWith("http://") || vercel.startsWith("https://")
      ? vercel
      : `https://${vercel}`;
  }

  return "http://localhost:3000";
}

function toAbsoluteUrl(path: string, requestOrigin: string | null = null): string {
  if (path.startsWith("http://") || path.startsWith("https://")) {
    return path;
  }
  return `${resolveAppOrigin(requestOrigin)}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Absolute CTA URL with locale-prefixed / translated path for FR emails. */
export function emailAbsoluteUrl(
  logicalPath: string,
  locale: NotificationLocale | string | null | undefined,
  requestOrigin: string | null = null,
): string {
  return toAbsoluteUrl(emailPath(logicalPath, locale), requestOrigin);
}

export async function sendSafe(
  name: string,
  input: Parameters<typeof sendBrevoTransactionalEmail>[0],
): Promise<void> {
  const result = await sendBrevoTransactionalEmail(input);
  if (result.ok || result.error === "missing_brevo_config") {
    return;
  }

  console.error(`[notifications] ${name}`, result.error);
}
