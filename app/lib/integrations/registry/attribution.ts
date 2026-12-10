import type { BodaccRecord } from "./types";

const BODACC_SOURCE_LABEL = "BODACC / DILA";
const ETALAB_LICENCE_URL = "https://www.etalab.gouv.fr/licence-ouverte-open-licence";

export type BodaccAttributionInput = Pick<
  BodaccRecord,
  "id" | "dateparution" | "url_complete" | "commercant"
> & {
  downloadUrl?: string | null;
};

/** Build Etalab-compliant attribution text for displayed or exported BODACC data. */
export function formatBodaccAttribution(record: BodaccAttributionInput): string {
  const publicationDate = record.dateparution?.trim() || "date inconnue";
  const detailUrl =
    record.url_complete?.trim() ||
    record.downloadUrl?.trim() ||
    "https://www.bodacc.fr/";

  const company = record.commercant?.trim();
  const companyPart = company ? ` (${company})` : "";

  return `Source: ${BODACC_SOURCE_LABEL}${companyPart} — publication ${publicationDate}, ${detailUrl}. Licence Ouverte Etalab v2.0 (${ETALAB_LICENCE_URL}).`;
}

/** Short inline attribution suitable for UI footers. */
export function formatBodaccAttributionShort(record: BodaccAttributionInput): string {
  const publicationDate = record.dateparution?.trim() || "date inconnue";
  return `Source: ${BODACC_SOURCE_LABEL} — ${publicationDate}`;
}

/** Dataset download URL for BODACC annonces commerciales on data.gouv.fr. */
export function bodaccDatasetDownloadUrl(): string {
  return "https://www.data.gouv.fr/fr/datasets/bodacc/";
}

export const BODACC_ATTRIBUTION_LINE =
  "Source: BODACC / DILA — Licence Ouverte Etalab v2.0";
