import type { AppLocale } from "@/i18n/config";
import { buildPilotRecordOperationsPath } from "@/lib/operations/pilot-record-url";

const STANDARD_VIEW_PATH_RE =
  /^\/(?:fr\/)?(?:dashboard\/views|tableau-de-bord\/vues)\/standard\/([^/]+)\/?$/;

export function getStandardViewBasePath(locale: AppLocale, viewId: string): string {
  const id = encodeURIComponent(viewId);
  return locale === "fr"
    ? `/fr/tableau-de-bord/vues/standard/${id}`
    : `/dashboard/views/standard/${id}`;
}

/** Deep link that opens a Standard View with the record panel expanded. */
export function buildStandardViewRecordPath(
  locale: AppLocale,
  viewId: string,
  recordId: string,
): string {
  const params = new URLSearchParams({ record: recordId });
  return `${getStandardViewBasePath(locale, viewId)}?${params.toString()}`;
}

/**
 * Prefer Standard View for the target object; fall back to Operations
 * when that object has no Standard View in the workspace.
 */
export function buildLookupRecordHref(input: {
  locale: AppLocale;
  schemaId: string;
  recordId: string;
  /** schemaId → standard view id */
  viewIdBySchemaId: ReadonlyMap<string, string>;
}): string {
  const viewId = input.viewIdBySchemaId.get(input.schemaId);
  if (viewId) {
    return buildStandardViewRecordPath(input.locale, viewId, input.recordId);
  }
  return buildPilotRecordOperationsPath(input.locale, input.schemaId, input.recordId);
}

/** Same-object Open stays in the current view; other objects navigate. */
export function resolveLinkedRecordOpen(input: {
  targetSchemaId: string;
  currentSchemaId: string;
  recordId: string;
  locale: AppLocale;
  viewIdBySchemaId: ReadonlyMap<string, string>;
}): { kind: "same-panel"; recordId: string } | { kind: "href"; href: string } {
  if (input.targetSchemaId === input.currentSchemaId) {
    return { kind: "same-panel", recordId: input.recordId };
  }
  return {
    kind: "href",
    href: buildLookupRecordHref({
      locale: input.locale,
      schemaId: input.targetSchemaId,
      recordId: input.recordId,
      viewIdBySchemaId: input.viewIdBySchemaId,
    }),
  };
}

/** Operations Open: Standard view overlay when pinned, else thread card. */
export function resolveOperationsRecordOpen(input: {
  schemaId: string;
  viewIdBySchemaId: ReadonlyMap<string, string>;
}): { kind: "standard-view"; viewId: string } | { kind: "thread" } {
  const viewId = input.viewIdBySchemaId.get(input.schemaId);
  if (viewId) {
    return { kind: "standard-view", viewId };
  }
  return { kind: "thread" };
}

export function parseStandardViewRecordDeepLink(
  hrefOrSearch: string,
): { viewId: string | null; recordId: string } | null {
  try {
    if (hrefOrSearch.startsWith("?")) {
      const params = new URLSearchParams(hrefOrSearch);
      const recordId = params.get("record")?.trim();
      if (!recordId) return null;
      return { viewId: null, recordId };
    }
    const url = hrefOrSearch.startsWith("/")
      ? new URL(hrefOrSearch, "http://local")
      : new URL(hrefOrSearch);
    const match = url.pathname.match(STANDARD_VIEW_PATH_RE);
    const recordId = url.searchParams.get("record")?.trim();
    if (!recordId) return null;
    return {
      viewId: match?.[1] ? decodeURIComponent(match[1]) : null,
      recordId,
    };
  } catch {
    return null;
  }
}

/** Relative path for sharing a record (Standard View when available, else Operations). */
export function buildRecordSharePath(input: {
  locale: AppLocale;
  schemaId: string;
  recordId: string;
  viewIdBySchemaId: ReadonlyMap<string, string>;
}): string {
  return buildLookupRecordHref(input);
}

/** Absolute URL for clipboard copy. */
export function buildRecordShareUrl(input: {
  origin: string;
  locale: AppLocale;
  schemaId: string;
  recordId: string;
  viewIdBySchemaId: ReadonlyMap<string, string>;
}): string {
  const path = buildRecordSharePath(input);
  return `${input.origin.replace(/\/$/, "")}${path}`;
}

export function buildViewIdBySchemaId(
  views: ReadonlyArray<{ id: string; schemaId: string }>,
): Map<string, string> {
  const map = new Map<string, string>();
  for (const view of views) {
    if (!map.has(view.schemaId)) {
      map.set(view.schemaId, view.id);
    }
  }
  return map;
}
