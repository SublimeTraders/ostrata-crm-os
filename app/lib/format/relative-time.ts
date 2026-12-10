import type { AppLocale } from "@/i18n/config";

function resolveIntlLocale(locale: AppLocale): string {
  return locale === "fr" ? "fr-FR" : "en-GB";
}

/** Single source of truth for relative timestamps shown across the UI. */
export function formatRelativeTimeFromTimestamp(
  timestamp: number,
  locale: AppLocale = "en",
): string {
  if (!timestamp || Number.isNaN(timestamp)) {
    return "";
  }

  const diff = Date.now() - timestamp;
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) {
    return locale === "fr" ? "À l'instant" : "Just now";
  }

  const rtf = new Intl.RelativeTimeFormat(resolveIntlLocale(locale), {
    numeric: "auto",
  });

  if (minutes < 60) {
    return rtf.format(-minutes, "minute");
  }

  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return rtf.format(-hours, "hour");
  }

  const days = Math.floor(hours / 24);
  if (days < 7) {
    return rtf.format(-days, "day");
  }

  return new Date(timestamp).toLocaleDateString(resolveIntlLocale(locale), {
    month: "short",
    day: "numeric",
  });
}

export function formatRelativeTimeFromIso(
  iso: string | null,
  locale: AppLocale = "en",
): string {
  if (!iso) return "";
  const timestamp = Date.parse(iso);
  if (Number.isNaN(timestamp)) return "";
  return formatRelativeTimeFromTimestamp(timestamp, locale);
}

/** Relative "Edited …" labels for list cards (e.g. "Edited yesterday"). */
export function formatEditedAtLabel(
  iso: string | null | undefined,
  locale: AppLocale = "en",
): string {
  if (!iso) {
    return "";
  }

  const timestamp = Date.parse(iso);
  if (Number.isNaN(timestamp)) {
    return "";
  }

  const diff = Date.now() - timestamp;
  const minutes = Math.floor(diff / 60_000);
  const editedPrefix = locale === "fr" ? "Modifié" : "Edited";

  if (minutes < 1) {
    return locale === "fr" ? "Modifié à l'instant" : "Edited just now";
  }

  const rtf = new Intl.RelativeTimeFormat(resolveIntlLocale(locale), {
    numeric: "auto",
  });

  if (minutes < 60) {
    return locale === "fr"
      ? `${editedPrefix} ${rtf.format(-minutes, "minute")}`
      : `${editedPrefix} ${minutes}m ago`;
  }

  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return locale === "fr"
      ? `${editedPrefix} ${rtf.format(-hours, "hour")}`
      : `${editedPrefix} ${hours}h ago`;
  }

  const days = Math.floor(hours / 24);
  if (days === 1) {
    return locale === "fr" ? "Modifié hier" : "Edited yesterday";
  }
  if (days < 7) {
    return locale === "fr"
      ? `${editedPrefix} ${rtf.format(-days, "day")}`
      : `${editedPrefix} ${days} days ago`;
  }

  const weeks = Math.floor(days / 7);
  if (weeks < 5) {
    return locale === "fr"
      ? `${editedPrefix} ${rtf.format(-weeks, "week")}`
      : `${editedPrefix} ${weeks} week${weeks === 1 ? "" : "s"} ago`;
  }

  return `${editedPrefix} ${new Date(timestamp).toLocaleDateString(resolveIntlLocale(locale), {
    month: "short",
    day: "numeric",
  })}`;
}
