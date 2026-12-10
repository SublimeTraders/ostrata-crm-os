export const CHECKBOX_FIELD_TYPE = "checkbox" as const;

const TRUTHY = new Set(["true", "1", "yes", "y", "on", "checked"]);
const FALSY = new Set(["false", "0", "no", "n", "off", "unchecked"]);

export function isCheckboxFieldType(type: string): boolean {
  return type === CHECKBOX_FIELD_TYPE || type === "boolean";
}

export function parseCheckboxValue(raw: string | undefined | null): boolean {
  const normalized = raw?.trim().toLowerCase() ?? "";
  if (!normalized) {
    return false;
  }
  if (TRUTHY.has(normalized)) {
    return true;
  }
  if (FALSY.has(normalized)) {
    return false;
  }
  return false;
}

export function formatCheckboxStoredValue(checked: boolean): string {
  return checked ? "true" : "false";
}

export function formatCheckboxDisplay(value: unknown): string {
  if (value === undefined || value === null) {
    return "";
  }
  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }
  const raw = String(value).trim();
  if (!raw) {
    return "";
  }
  return parseCheckboxValue(raw) ? "Yes" : "No";
}

export function normalizeCheckboxValueForSave(raw: string | undefined): string {
  return formatCheckboxStoredValue(parseCheckboxValue(raw));
}
