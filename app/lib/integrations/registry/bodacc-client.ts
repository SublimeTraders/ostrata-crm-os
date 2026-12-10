import { registryFetchJson } from "./registry-fetch";
import {
  bodaccRecordsResponseSchema,
  type BodaccRecord,
} from "./types";
import { normalizeSiren } from "./vies-client";

export const BODACC_RECORDS_URL =
  "https://bodacc-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/annonces-commerciales/records";

export type FetchBodaccAnnouncementsInput = {
  siren: string;
  since?: string;
  limit?: number;
  skipRateLimit?: boolean;
  timeoutMs?: number;
};

export type BodaccClient = {
  searchBySiren(
    siren: string,
    options?: Omit<FetchBodaccAnnouncementsInput, "siren">,
  ): Promise<{ records: BodaccRecord[] }>;
};

function buildBodaccUrl(input: FetchBodaccAnnouncementsInput): string {
  const normalized = normalizeSiren(input.siren);
  if (!normalized) {
    throw new Error("Invalid SIREN for BODACC query.");
  }

  const url = new URL(BODACC_RECORDS_URL);
  const whereParts = [`registre = '${normalized}'`];

  if (input.since?.trim()) {
    whereParts.push(`dateparution >= '${input.since.trim()}'`);
  }

  url.searchParams.set("where", whereParts.join(" AND "));
  url.searchParams.set("order_by", "dateparution desc");
  url.searchParams.set("limit", String(Math.min(Math.max(input.limit ?? 20, 1), 100)));

  return url.toString();
}

function sirenFromRegistre(registre: string[] | null | undefined): string | null {
  for (const entry of registre ?? []) {
    const normalized = normalizeSiren(entry);
    if (normalized) return normalized;
  }
  return null;
}

/** Normalize v2.1 flat records and legacy v1 `{ recordid, fields }` shapes. */
export function normalizeBodaccRecord(record: BodaccRecord): BodaccRecord {
  const recordId = record.recordid?.trim() || record.id?.trim() || "";
  const dateparution = record.dateparution ?? record.fields?.dateparution ?? null;

  return {
    ...record,
    id: record.id ?? recordId,
    recordid: recordId,
    dateparution,
    typeavis: record.typeavis ?? record.fields?.typeavis ?? null,
    typeavis_lib: record.typeavis_lib ?? record.fields?.typeavis_lib ?? null,
    familleavis_lib: record.familleavis_lib ?? record.fields?.familleavis_lib ?? null,
    fields: {
      numerosiren: record.fields?.numerosiren ?? sirenFromRegistre(record.registre),
      typeavis: record.typeavis ?? record.fields?.typeavis ?? null,
      typeavis_lib: record.typeavis_lib ?? record.fields?.typeavis_lib ?? null,
      dateparution,
      familleavis_lib: record.familleavis_lib ?? record.fields?.familleavis_lib ?? null,
    },
  };
}

export function getBodaccRecordId(record: BodaccRecord): string {
  return record.recordid?.trim() || record.id?.trim() || "";
}

/** Query BODACC commercial announcements for a SIREN. */
export async function fetchBodaccAnnouncementsBySiren(
  input: FetchBodaccAnnouncementsInput,
): Promise<BodaccRecord[]> {
  const normalized = normalizeSiren(input.siren);
  if (!normalized) return [];

  const response = await registryFetchJson({
    url: buildBodaccUrl(input),
    skipRateLimit: input.skipRateLimit,
    timeoutMs: input.timeoutMs,
    parse: (json) => bodaccRecordsResponseSchema.parse(json),
  });

  return response.results.map(normalizeBodaccRecord);
}

export function createBodaccClient(): BodaccClient {
  return {
    searchBySiren: async (siren, options) => ({
      records: await fetchBodaccAnnouncementsBySiren({ siren, ...options }),
    }),
  };
}

/** Format a short human-readable BODACC event label. */
export function formatBodaccEventSummary(record: BodaccRecord): string {
  const typeLabel =
    record.familleavis_lib ??
    record.fields?.familleavis_lib ??
    record.typeavis_lib ??
    record.fields?.typeavis_lib ??
    record.familleavis ??
    record.typeavis ??
    "Annonce";
  const date = record.dateparution ?? record.fields?.dateparution ?? "date inconnue";
  return `${typeLabel} — ${date}`;
}

/** Alias used by enrichment service. */
export const bodaccRecordSummary = formatBodaccEventSummary;

/** Parse BODACC publication date as ISO timestamp when possible. */
export function bodaccPublishedAt(record: BodaccRecord): string | null {
  const raw = record.dateparution ?? record.fields?.dateparution;
  if (!raw?.trim()) return null;

  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) {
    return raw;
  }
  return new Date(parsed).toISOString();
}
