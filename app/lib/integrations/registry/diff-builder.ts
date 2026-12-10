import type { EnrichmentDiffField, EnrichmentDiffResult, EnrichmentPatch, RegistryFieldSource } from "./types";

function readFieldValue(customData: Record<string, unknown>, fieldApiName: string): string | null {
  const value = customData[fieldApiName];
  if (value == null) {
    return null;
  }
  const text = String(value).trim();
  return text || null;
}

function valuesEqual(current: string | null, incoming: string): boolean {
  return (current ?? "") === incoming.trim();
}

function shouldAutoApply(current: string | null, provenance: RegistryFieldSource | undefined): boolean {
  if (!current) {
    return true;
  }
  return provenance === "registry";
}

/**
 * Split an incoming registry patch into fields to apply now, skip (unchanged), or defer (manual conflict).
 */
export function buildEnrichmentDiff(
  current: Record<string, unknown>,
  incoming: EnrichmentPatch,
  provenance: Record<string, RegistryFieldSource>,
): EnrichmentDiffResult {
  const applied: EnrichmentDiffField[] = [];
  const skipped: EnrichmentDiffField[] = [];
  const pending: EnrichmentDiffField[] = [];

  for (const [fieldApiName, rawIncoming] of Object.entries(incoming)) {
    const incoming = rawIncoming.trim();
    if (!incoming) {
      continue;
    }

    const currentValue = readFieldValue(current, fieldApiName);
    const entry: EnrichmentDiffField = {
      fieldApiName,
      current: currentValue,
      incoming,
    };

    if (valuesEqual(currentValue, incoming)) {
      skipped.push(entry);
      continue;
    }

    if (shouldAutoApply(currentValue, provenance[fieldApiName])) {
      applied.push(entry);
    } else {
      pending.push(entry);
    }
  }

  return { applied, skipped, pending };
}

export function patchFromDiffFields(fields: EnrichmentDiffField[]): EnrichmentPatch {
  const patch: EnrichmentPatch = {};
  for (const field of fields) {
    patch[field.fieldApiName] = field.incoming;
  }
  return patch;
}

export function provenanceFieldKeysForPatch(patch: EnrichmentPatch): string[] {
  return Object.keys(patch);
}
