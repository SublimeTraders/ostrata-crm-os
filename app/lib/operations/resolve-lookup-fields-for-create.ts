import {
  lookupDisplayKey,
  lookupSchemaIdKey,
} from "@/lib/operations/record-display";
import {
  finalizeLookupCandidate,
  pickBestLookupMatches,
} from "@/lib/operations/enrich-lookup-fields-from-text";
import { normalizeLookupSearchQuery } from "@/lib/operations/normalize-lookup-query";
import { isLookupField } from "@/lib/workspace/object-links";
import { searchLookupRecords } from "@/lib/workspace/pilot-records";
import { isUsersSchema } from "@/lib/workspace/users-schema";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { SupabaseClient } from "@supabase/supabase-js";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(value: string): boolean {
  return UUID_RE.test(value.trim());
}

export type ResolveLookupFieldsResult =
  | { ok: true; values: Record<string, string> }
  | { ok: false; error: string };

/**
 * Resolve lookup field display names to record ids before create/link sync.
 */
export async function resolveLookupFieldValuesForCreate(
  supabase: SupabaseClient,
  organizationId: string,
  schema: CustomObjectSchemaListItem,
  values: Record<string, string>,
  options?: { allSchemas?: CustomObjectSchemaListItem[] },
): Promise<ResolveLookupFieldsResult> {
  const next = { ...values };
  const schemaById = new Map(
    (options?.allSchemas ?? [schema]).map((item) => [item.id, item]),
  );

  for (const field of schema.fields) {
    if (!isLookupField(field) || !field.lookup?.targetSchemaId) {
      continue;
    }

    const raw = next[field.apiName]?.trim() ?? "";
    if (!raw || isUuid(raw)) {
      continue;
    }

    const targetSchema = schemaById.get(field.lookup.targetSchemaId);
    const targetObjectName = targetSchema?.name;
    const query = normalizeLookupSearchQuery(field, raw, targetObjectName);

    const search = await searchLookupRecords(supabase, {
      organizationId,
      targetSchemaId: field.lookup.targetSchemaId,
      query,
      limit: 25,
      fieldApiName: field.apiName,
      usersLookup: targetSchema ? isUsersSchema(targetSchema) : undefined,
    });

    if (!search.ok) {
      return {
        ok: false,
        error: `Could not search ${field.name}: ${search.error}`,
      };
    }

    const matches = pickBestLookupMatches(query, search.records);
    const displayHint = query || raw;

    if (matches.length === 0) {
      // Keep the user's text as a display hint for Pilot review when lookup
      // did not resolve — the draft form can still show "bnp paribas" to search.
      next[lookupDisplayKey(field.apiName)] = displayHint;
      delete next[field.apiName];
      delete next[lookupSchemaIdKey(field.apiName)];
      continue;
    }

    if (matches.length > 1) {
      if (!field.required) {
        next[lookupDisplayKey(field.apiName)] = displayHint;
        delete next[field.apiName];
        delete next[lookupSchemaIdKey(field.apiName)];
        continue;
      }
      const names = matches
        .slice(0, 5)
        .map((row) => row.name)
        .join(", ");
      const suffix = matches.length > 5 ? ", …" : "";
      return {
        ok: false,
        error: `Several records match ${field.name} "${raw}" (${names}${suffix}). Ask which one to use.`,
      };
    }

    const match = matches[0]!;
    next[field.apiName] = match.id;
    next[lookupDisplayKey(field.apiName)] = match.name;
    next[lookupSchemaIdKey(field.apiName)] = field.lookup.targetSchemaId;
  }

  return { ok: true, values: next };
}
