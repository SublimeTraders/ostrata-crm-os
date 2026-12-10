import {
  buildCombinedRecordListMeta,
  type PilotCrossSchemaHit,
} from "@/lib/operations/record-display";
import type { PilotRecordListMeta } from "@/lib/operations/types";
import {
  getChildLookupFieldsToParent,
  type RelatedRecordsForNameIntent,
  stripObjectTypeWordsFromNamePhrase,
} from "@/lib/operations/pilot-name-search-intent";
import { PILOT_SEARCH_LIMITS } from "@/lib/operations/pilot-search-config";
import {
  buildTextSearchFilter,
  recordMatchesTextSearch,
} from "@/lib/operations/pilot-text-search";
import { createClient } from "@/lib/supabase/server";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";
import { listPilotRecords } from "@/lib/workspace/pilot-records";
import { listRelatedRecords } from "@/lib/workspace/related-records";
import { applyPermissionsToListMeta } from "@/lib/operations/member-record-permissions";
import {
  getMemberPermissionCapabilities,
  type PermissionCapabilities,
} from "@/lib/workspace/member-permissions";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";
import {
  canViewSchema,
  filterVisibleSchemas,
} from "@/lib/workspace/permission-resolution";
import { getWorkspaceDefaultCurrency } from "@/lib/workspace/workspace-settings";
import type { SupabaseClient } from "@supabase/supabase-js";

export type AnchorRelatedSearchResult =
  | { ok: true; meta: PilotRecordListMeta; count: number; filterDescription: string }
  | { ok: false; error: string };

function hitKey(schemaId: string, recordId: string): string {
  return `${schemaId}:${recordId}`;
}

function findAnchorsOnParent(
  parentSchema: CustomObjectSchemaListItem,
  records: PilotRecordListItem[],
  anchorName: string,
): PilotRecordListItem[] {
  const filter = buildTextSearchFilter(
    stripObjectTypeWordsFromNamePhrase(anchorName, parentSchema.name),
    "matching",
    "record_name",
  );
  if (!filter) return [];
  return records.filter((record) =>
    recordMatchesTextSearch(parentSchema, record, filter),
  );
}

async function loadRelatedForAnchor(
  supabase: SupabaseClient,
  organizationId: string,
  intent: RelatedRecordsForNameIntent,
  parentSchema: CustomObjectSchemaListItem,
  anchor: PilotRecordListItem,
  capabilities: PermissionCapabilities,
): Promise<PilotCrossSchemaHit[]> {
  const hits: PilotCrossSchemaHit[] = [];
  if (!canViewSchema(capabilities, intent.childSchema.id)) {
    return hits;
  }

  const lookupFields = getChildLookupFieldsToParent(
    intent.childSchema,
    parentSchema,
  );

  for (const field of lookupFields) {
    const related = await listRelatedRecords(supabase, {
      organizationId,
      parentRecordId: anchor.id,
      childSchema: intent.childSchema,
      fieldApiName: field.apiName,
      limit: 50,
    });
    if (!related.ok) continue;
    for (const record of related.records) {
      hits.push({ schema: intent.childSchema, record });
    }
  }

  return hits;
}

/**
 * Find parent record(s) by name, then return related child records (e.g. contacts for a company).
 */
export async function searchRelatedRecordsForNamedAnchor(
  schemas: CustomObjectSchemaListItem[],
  intent: RelatedRecordsForNameIntent,
): Promise<AnchorRelatedSearchResult> {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const capabilities = await getMemberPermissionCapabilities(
    supabase,
    membership.organizationId,
    membership.userId,
  );

  const visibleSchemas = filterVisibleSchemas(schemas, capabilities);
  const parentSchemas = intent.parentSchemas.filter((schema) =>
    visibleSchemas.some((visible) => visible.id === schema.id),
  );

  if (parentSchemas.length === 0) {
    return {
      ok: false,
      error: "You do not have permission to view the parent records for this search.",
    };
  }

  if (!canViewSchema(capabilities, intent.childSchema.id)) {
    return {
      ok: false,
      error: `You do not have permission to view ${intent.childSchema.name}.`,
    };
  }

  const byKey = new Map<string, PilotCrossSchemaHit>();
  const anchorsFound: PilotCrossSchemaHit[] = [];

  for (const parentSchema of parentSchemas) {
    if (!canViewSchema(capabilities, parentSchema.id)) continue;

    const listResult = await listPilotRecords(supabase, {
      organizationId: membership.organizationId,
      schema: parentSchema,
      limit: PILOT_SEARCH_LIMITS.perSchemaFilteredFetch,
      filters: {
        textSearch:
          buildTextSearchFilter(
            stripObjectTypeWordsFromNamePhrase(intent.anchorName, parentSchema.name),
            "matching",
            "record_name",
          ) ?? undefined,
      },
    });

    if (!listResult.ok) continue;

    const anchors = findAnchorsOnParent(
      parentSchema,
      listResult.records,
      intent.anchorName,
    );

    for (const anchor of anchors) {
      const anchorHit = { schema: parentSchema, record: anchor };
      anchorsFound.push(anchorHit);

      const relatedHits = await loadRelatedForAnchor(
        supabase,
        membership.organizationId,
        intent,
        parentSchema,
        anchor,
        capabilities,
      );

      for (const hit of relatedHits) {
        byKey.set(hitKey(hit.schema.id, hit.record.id), hit);
      }
    }
  }

  if (anchorsFound.length === 0) {
    const parentLabels = parentSchemas.map((schema) => schema.name).join(" or ");
    return {
      ok: false,
      error: `No ${parentLabels} record found named "${intent.anchorName}". Check spelling or try a broader search.`,
    };
  }

  const childHits = [...byKey.values()];
  if (childHits.length === 0) {
    const anchorLabel = anchorsFound[0]!.record.name;
    return {
      ok: false,
      error: `Found **${anchorLabel}**, but no related ${intent.childSchema.name.toLowerCase()} are linked yet.`,
    };
  }

  const sorted = childHits.sort((a, b) => {
    const ta = a.record.updatedAt ? Date.parse(a.record.updatedAt) : 0;
    const tb = b.record.updatedAt ? Date.parse(b.record.updatedAt) : 0;
    return tb - ta;
  });

  const displayLimit = PILOT_SEARCH_LIMITS.globalDisplayLimit;
  const trimmed = sorted.slice(0, displayLimit);
  const anchorName = anchorsFound[0]!.record.name;

  const workspaceDefaultCurrency = await getWorkspaceDefaultCurrency(
    supabase,
    membership.organizationId,
  );

  const meta = applyPermissionsToListMeta(
    buildCombinedRecordListMeta(visibleSchemas, trimmed, {
      hasMore: sorted.length > displayLimit,
      workspaceDefaultCurrency,
    }),
    visibleSchemas,
    capabilities,
  );

  const filterDescription = `${intent.childSchema.name.toLowerCase()} for "${anchorName}"`;

  return {
    ok: true,
    meta,
    count: trimmed.length,
    filterDescription,
  };
}
