export type ExportEncodingId = "utf-8" | "iso-8859-1" | "windows-1252" | "utf-16le";

export type ExportEncodingOption = {
  id: ExportEncodingId;
  labelKey: ExportEncodingId;
};

export const DEFAULT_EXPORT_ENCODING: ExportEncodingId = "utf-8";

export const EXPORT_ENCODING_OPTIONS: ExportEncodingOption[] = [
  { id: "utf-8", labelKey: "utf-8" },
  { id: "iso-8859-1", labelKey: "iso-8859-1" },
  { id: "windows-1252", labelKey: "windows-1252" },
  { id: "utf-16le", labelKey: "utf-16le" },
];

const ALLOWED = new Set<string>(EXPORT_ENCODING_OPTIONS.map((option) => option.id));

export function normalizeExportEncoding(value: string | null | undefined): ExportEncodingId {
  const trimmed = value?.trim().toLowerCase();
  if (trimmed && ALLOWED.has(trimmed)) {
    return trimmed as ExportEncodingId;
  }
  return DEFAULT_EXPORT_ENCODING;
}

export function isValidExportEncoding(value: string): boolean {
  return ALLOWED.has(value.trim().toLowerCase());
}
