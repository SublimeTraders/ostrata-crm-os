/** Reserved field API names (system-seeded; unique per object, not across objects). */
export const RESERVED_FIELD_API_NAMES = new Set(["name"]);

/** Words from a label: lowercase letters and digits, split on other characters. */
export function wordsFromLabel(label: string): string[] {
  return label.toLowerCase().match(/[a-z0-9]+/g) ?? [];
}

/** Suggested API name from a label (underscores between word groups). */
export function toApiName(label: string): string {
  const words = wordsFromLabel(label);
  if (words.length === 0) {
    return "";
  }
  if (words.length === 1) {
    return words[0];
  }
  return words.join("_");
}

/**
 * API name rules:
 * - lowercase letters and digits
 * - must start with a letter
 * - underscore only when joining multiple word groups
 */
export function isValidApiName(apiName: string): boolean {
  if (!apiName) {
    return false;
  }
  if (!apiName.includes("_")) {
    return /^[a-z][a-z0-9]*$/.test(apiName);
  }
  return /^[a-z][a-z0-9]*(_[a-z0-9]+)+$/.test(apiName);
}

/** Normalizes typed API name input (strips invalid characters). */
export function normalizeApiNameInput(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "")
    .replace(/_+/g, "_");
}

export function normalizeApiName(apiName: string): string {
  return normalizeApiNameInput(apiName.trim());
}
