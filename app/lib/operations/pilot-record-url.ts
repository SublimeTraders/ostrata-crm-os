import type { AppLocale } from "@/i18n/config";

const PILOT_RECORD_OPERATIONS_PATHS = new Set([
  "/dashboard/operations",
  "/fr/tableau-de-bord/operations",
]);

export function getPilotRecordOperationsBasePath(locale: AppLocale): string {
  return locale === "fr" ? "/fr/tableau-de-bord/operations" : "/dashboard/operations";
}

export function buildPilotRecordOperationsPath(
  locale: AppLocale,
  schemaId: string,
  recordId: string,
): string {
  const params = new URLSearchParams({ schemaId, recordId });
  return `${getPilotRecordOperationsBasePath(locale)}?${params.toString()}`;
}

export function parsePilotRecordOperationsDeepLink(
  href: string,
): { schemaId: string; recordId: string } | null {
  try {
    const url = href.startsWith("/")
      ? new URL(href, "http://local")
      : new URL(href);
    if (!PILOT_RECORD_OPERATIONS_PATHS.has(url.pathname)) {
      return null;
    }
    const schemaId = url.searchParams.get("schemaId")?.trim();
    const recordId = url.searchParams.get("recordId")?.trim();
    if (!schemaId || !recordId) {
      return null;
    }
    return { schemaId, recordId };
  } catch {
    return null;
  }
}
