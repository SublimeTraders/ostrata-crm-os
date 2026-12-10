export const PERCENT_FIELD_TYPE = "percent" as const;

export function isPercentFieldType(type: string): boolean {
  return type === PERCENT_FIELD_TYPE;
}

/** Stored as a plain number string (e.g. `10` = 10%). */
export function formatPercentAmount(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    return "";
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    return trimmed;
  }

  const formatted = Number.isInteger(parsed)
    ? String(parsed)
    : String(Math.round(parsed * 100) / 100);

  return `${formatted}%`;
}
