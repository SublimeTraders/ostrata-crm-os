import { toApiName } from "@/lib/workspace/api-name";

/** MCP describe_object uses nested `lookup` + `options`; REST create uses flat keys. */

export type NormalizedSelectOption = {
  label: string;
  apiName: string;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

export function normalizeSelectOptionList(raw: unknown): NormalizedSelectOption[] | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (!Array.isArray(raw)) {
    return [];
  }

  const options: NormalizedSelectOption[] = [];
  for (const item of raw) {
    const row = asRecord(item);
    if (!row) {
      continue;
    }
    const labelSource =
      typeof row.label === "string"
        ? row.label
        : typeof row.name === "string"
          ? row.name
          : "";
    const apiName = typeof row.apiName === "string" ? row.apiName : "";
    const label = labelSource.trim() || apiName.trim();
    if (!label) {
      continue;
    }
    options.push({
      label,
      apiName: apiName.trim() || toApiName(label),
    });
  }
  return options;
}

/**
 * Maps MCP tool payloads onto the REST create/update field body.
 * Accepts nested `lookup.targetObjectApiName`, flat `lookupTargetObjectApiName`,
 * `options` (label or name), and `selectOptions`.
 */
export function normalizeIncomingFieldBody(body: unknown): unknown {
  const input = asRecord(body);
  if (!input) {
    return body;
  }

  const next: Record<string, unknown> = { ...input };
  const lookup = asRecord(next.lookup);
  const nestedTarget =
    typeof lookup?.targetObjectApiName === "string" ? lookup.targetObjectApiName.trim() : "";
  const flatTarget =
    typeof next.lookupTargetObjectApiName === "string"
      ? next.lookupTargetObjectApiName.trim()
      : "";

  if (!flatTarget && nestedTarget) {
    next.lookupTargetObjectApiName = nestedTarget;
  }
  delete next.lookup;

  const fromSelect = normalizeSelectOptionList(next.selectOptions);
  const fromOptions = normalizeSelectOptionList(next.options);
  delete next.options;

  if (fromSelect !== undefined || fromOptions !== undefined) {
    const preferred =
      fromSelect && fromSelect.length > 0 ? fromSelect : (fromOptions ?? fromSelect);
    next.selectOptions = preferred;
  }

  return next;
}
