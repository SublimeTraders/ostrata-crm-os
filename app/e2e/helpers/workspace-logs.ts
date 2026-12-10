import type { AppLocale } from "@/i18n/config";
import { APP_PATH_LOCALE_MAP } from "@/lib/i18n/marketing-slugs";

export function workspaceLogsPath(locale: AppLocale): string {
  return APP_PATH_LOCALE_MAP["/dashboard/logs"][locale];
}

export const WORKSPACE_LOGS_HEADING = {
  en: /^logs$/i,
  fr: /^journaux$/i,
} as const satisfies Record<AppLocale, RegExp>;

export const WORKSPACE_LOGS_TAB_LABELS = {
  en: { activity: /^activity$/i, mcp: /^mcp$/i },
  fr: { activity: /^activité$/i, mcp: /^mcp$/i },
} as const satisfies Record<AppLocale, { activity: RegExp; mcp: RegExp }>;
