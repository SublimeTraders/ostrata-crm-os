import type { WebhookFieldMapping } from "@/lib/workspace/webhook-types";

function readPathValue(source: unknown, path: string): unknown {
  const trimmed = path.trim();
  if (!trimmed) {
    return undefined;
  }

  const segments = trimmed.split(".").filter(Boolean);
  let current: unknown = source;

  for (const segment of segments) {
    if (current === null || current === undefined) {
      return undefined;
    }
    if (typeof current !== "object") {
      return undefined;
    }
    current = (current as Record<string, unknown>)[segment];
  }

  return current;
}

function stringifyMappedValue(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => stringifyMappedValue(item) ?? "").filter(Boolean).join(", ");
  }
  return JSON.stringify(value);
}

export function applyWebhookFieldMapping(
  payload: unknown,
  mapping: WebhookFieldMapping,
): Record<string, string> {
  const result: Record<string, string> = {};

  for (const [fieldApiName, jsonPath] of Object.entries(mapping)) {
    const raw = readPathValue(payload, jsonPath);
    const value = stringifyMappedValue(raw);
    if (value !== null && value !== "") {
      result[fieldApiName] = value;
    }
  }

  return result;
}

export function resolveMatchFieldValue(
  payload: unknown,
  mapping: WebhookFieldMapping,
  matchFieldApiName: string,
): string | null {
  const mapped = applyWebhookFieldMapping(payload, mapping);
  const direct = mapped[matchFieldApiName]?.trim();
  if (direct) {
    return direct;
  }
  const path = mapping[matchFieldApiName];
  if (path) {
    const value = stringifyMappedValue(readPathValue(payload, path));
    return value?.trim() || null;
  }
  return null;
}
