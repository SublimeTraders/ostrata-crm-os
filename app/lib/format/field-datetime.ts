import type { AppLocale } from "@/i18n/config";

const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const WALL_DATETIME_RE =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?$/;

function intlLocale(locale: AppLocale): string {
  return locale === "fr" ? "fr-FR" : "en-GB";
}

/** Parse stored CRM date/datetime without shifting a wall time through UTC. */
export function parseStoredFieldDate(raw: string): Date | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  const dateOnly = DATE_ONLY_RE.exec(trimmed);
  if (dateOnly) {
    const year = Number(dateOnly[1]);
    const month = Number(dateOnly[2]);
    const day = Number(dateOnly[3]);
    const date = new Date(year, month - 1, day);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  const wall = WALL_DATETIME_RE.exec(trimmed);
  if (wall) {
    const date = new Date(
      Number(wall[1]),
      Number(wall[2]) - 1,
      Number(wall[3]),
      Number(wall[4]),
      Number(wall[5]),
      Number(wall[6] ?? 0),
    );
    return Number.isNaN(date.getTime()) ? null : date;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatDateParts(date: Date, locale: AppLocale): string {
  return date.toLocaleDateString(intlLocale(locale), {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatDateTimeParts(date: Date, locale: AppLocale): string {
  return date.toLocaleString(intlLocale(locale), {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

/** Friendly date for `date` fields (no time). */
export function formatFieldDateForDisplay(
  raw: string | null | undefined,
  locale: AppLocale = "en",
): string {
  const trimmed = raw?.trim() ?? "";
  if (!trimmed) {
    return "";
  }
  const date = parseStoredFieldDate(trimmed);
  if (!date) {
    return trimmed;
  }
  return formatDateParts(date, locale);
}

/** Friendly datetime for `datetime` fields. Date-only values omit the time. */
export function formatFieldDateTimeForDisplay(
  raw: string | null | undefined,
  locale: AppLocale = "en",
): string {
  const trimmed = raw?.trim() ?? "";
  if (!trimmed) {
    return "";
  }
  const date = parseStoredFieldDate(trimmed);
  if (!date) {
    return trimmed;
  }
  if (!WALL_DATETIME_RE.test(trimmed) && !trimmed.includes("T")) {
    return formatDateParts(date, locale);
  }
  return formatDateTimeParts(date, locale);
}
