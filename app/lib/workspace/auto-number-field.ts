export const DEFAULT_AUTO_NUMBER_FORMAT = "AUTO-{0000}" as const;
export const DEFAULT_AUTO_NUMBER_START = 1 as const;

export type AutoNumberFieldConfig = {
  format: string;
  start: number;
};

function hasSequenceToken(format: string): boolean {
  return /\{0+\}/.test(format);
}

export function normalizeAutoNumberFormat(format?: string): string {
  const trimmed = format?.trim() ?? "";
  if (!trimmed) {
    return DEFAULT_AUTO_NUMBER_FORMAT;
  }
  if (!hasSequenceToken(trimmed)) {
    return `${trimmed}-{0000}`;
  }
  return trimmed;
}

export function normalizeAutoNumberStart(start?: number): number {
  if (typeof start !== "number" || !Number.isFinite(start)) {
    return DEFAULT_AUTO_NUMBER_START;
  }
  return Math.max(1, Math.floor(start));
}

export function parseAutoNumberFromRecord(
  record: Record<string, unknown>,
): AutoNumberFieldConfig | undefined {
  if (!record.auto_number || typeof record.auto_number !== "object") {
    return undefined;
  }

  const source = record.auto_number as Record<string, unknown>;
  const rawFormat = typeof source.format === "string" ? source.format : undefined;
  const rawStart = typeof source.start === "number" ? source.start : undefined;

  return {
    format: normalizeAutoNumberFormat(rawFormat),
    start: normalizeAutoNumberStart(rawStart),
  };
}

export function renderAutoNumberValue(format: string, sequence: number): string {
  return format.replace(/\{(0+)\}/, (_match, zeroes: string) =>
    String(sequence).padStart(zeroes.length, "0"),
  );
}
