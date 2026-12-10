import { resolveSearchFilters } from "@/lib/ai/augment-search-filters";
import type { StructuredSearchFilters } from "@/lib/ai/structured-search-filters";
import {
  applyPilotPostFetchFilters,
  describePilotFilters,
  pilotFiltersNeedPostFetch,
} from "@/lib/operations/pilot-record-filters";
import type { PilotRecordFilters } from "@/lib/operations/pilot-record-filters";
import {
  isAccountDossierRequest,
  isGlobalExpandRelatedSearchIntent,
  parseAccountDossierAnchorName,
  parseBareNameSearchPhrase,
  parseGlobalNameSearchPhrase,
  stripObjectTypeWordsFromNamePhrase,
} from "@/lib/operations/pilot-name-search-intent";
import { PILOT_SEARCH_LIMITS, MCP_SEARCH_LIMITS } from "@/lib/operations/pilot-search-config";
import {
  buildTextSearchFilter,
  recordMatchesTextSearch,
  type TextSearchMatchScope,
} from "@/lib/operations/pilot-text-search";
import {
  buildCombinedRecordListMeta,
  type PilotCrossSchemaHit,
} from "@/lib/operations/record-display";
import type { PilotRecordListMeta } from "@/lib/operations/types";
import { createClient } from "@/lib/supabase/server";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";
import { listPilotRecords } from "@/lib/workspace/pilot-records";
import {
  getReverseLookupRelations,
  listRelatedRecords,
} from "@/lib/workspace/related-records";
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

export type CrossSchemaSearchInput = {
  schemas: CustomObjectSchemaListItem[];
  structured?: StructuredSearchFilters;
  userMessage?: string;
};

export type CrossSchemaSearchResult =
  | {
      ok: true;
      meta: PilotRecordListMeta;
      count: number;
      filterDescription: string | null;
      offset?: number;
      limit?: number;
      hasMore?: boolean;
    }
  | { ok: false; error: string };

function hasActiveFilters(filters: PilotRecordFilters): boolean {
  return (
    Boolean(filters.dateRange) ||
    filters.fields.length > 0 ||
    Boolean(filters.textSearch?.phrases.length) ||
    pilotFiltersNeedPostFetch(filters)
  );
}

function compareByUpdatedAt(a: PilotCrossSchemaHit, b: PilotCrossSchemaHit): number {
  const ta = a.record.updatedAt ? Date.parse(a.record.updatedAt) : 0;
  const tb = b.record.updatedAt ? Date.parse(b.record.updatedAt) : 0;
  return tb - ta;
}

function hitKey(hit: PilotCrossSchemaHit): string {
  return `${hit.schema.id}:${hit.record.id}`;
}

function isAnchorNameMatch(
  schema: CustomObjectSchemaListItem,
  record: PilotRecordListItem,
  namePhrase: string,
): boolean {
  const filter = buildTextSearchFilter(namePhrase, "matching", "record_name");
  if (!filter) return false;
  return recordMatchesTextSearch(schema, record, filter);
}

async function expandHitsWithRelatedRecords(
  supabase: SupabaseClient,
  organizationId: string,
  visibleSchemas: CustomObjectSchemaListItem[],
  capabilities: PermissionCapabilities,
  hits: PilotCrossSchemaHit[],
  namePhrase: string,
): Promise<PilotCrossSchemaHit[]> {
  const byKey = new Map<string, PilotCrossSchemaHit>();
  for (const hit of hits) {
    byKey.set(hitKey(hit), hit);
  }

  const anchors = hits.filter((hit) =>
    isAnchorNameMatch(hit.schema, hit.record, namePhrase),
  );
  const anchorLimit = 5;

  for (const anchor of anchors.slice(0, anchorLimit)) {
    const relations = getReverseLookupRelations(anchor.schema, visibleSchemas);
    for (const relation of relations) {
      const childSchema = visibleSchemas.find((s) => s.id === relation.childSchemaId);
      if (!childSchema || !canViewSchema(capabilities, childSchema.id)) {
        continue;
      }

      const related = await listRelatedRecords(supabase, {
        organizationId,
        parentRecordId: anchor.record.id,
        childSchema,
        fieldApiName: relation.fieldApiName,
        limit: 30,
      });

      if (!related.ok) continue;

      for (const record of related.records) {
        const key = `${childSchema.id}:${record.id}`;
        if (!byKey.has(key)) {
          byKey.set(key, { schema: childSchema, record });
        }
      }
    }
  }

  return [...byKey.values()];
}

function filtersForGlobalNameSearch(
  schema: CustomObjectSchemaListItem,
  namePhrase: string,
  matchScope: TextSearchMatchScope = "record_name",
): PilotRecordFilters {
  const stripped = stripObjectTypeWordsFromNamePhrase(namePhrase, schema.name);
  const textSearch = buildTextSearchFilter(stripped, "matching", matchScope);
  return {
    fields: [],
    textSearch: textSearch ?? undefined,
  };
}

async function collectSchemaHits(input: {
  organizationId: string;
  supabase: SupabaseClient;
  capabilities: PermissionCapabilities;
  visibleSchemas: CustomObjectSchemaListItem[];
  structured?: StructuredSearchFilters;
  userMessage?: string;
  globalNamePhrase: string | null;
  nameSearchScope?: TextSearchMatchScope;
  pagination?: { limit: number; offset: number };
}): Promise<{ hits: PilotCrossSchemaHit[]; filterDescription: string | null }> {
  const hits: PilotCrossSchemaHit[] = [];
  let filterDescription: string | null = null;
  const pagination = input.pagination;
  const neededHits = pagination
    ? pagination.offset + pagination.limit
    : PILOT_SEARCH_LIMITS.globalDisplayLimit;
  const schemaCount = Math.max(input.visibleSchemas.length, 1);
  const perSchemaBoost = pagination
    ? Math.ceil(neededHits / schemaCount) + 5
    : 0;

  for (const schema of input.visibleSchemas) {
    if (!canViewSchema(input.capabilities, schema.id)) {
      continue;
    }
    const filters = input.globalNamePhrase
      ? filtersForGlobalNameSearch(
          schema,
          input.globalNamePhrase,
          input.nameSearchScope ?? "record_name",
        )
      : resolveSearchFilters(schema, input.structured, input.userMessage, {
          trustStructuredFilters: true,
          schemas: input.visibleSchemas,
        });
    if (!filterDescription && hasActiveFilters(filters)) {
      filterDescription = describePilotFilters(filters);
    }

    const postFilter = hasActiveFilters(filters);
    const baseLimit = postFilter
      ? PILOT_SEARCH_LIMITS.perSchemaFilteredFetch
      : PILOT_SEARCH_LIMITS.perSchemaBrowseFetch;
    const limit = pagination
      ? Math.min(
          Math.max(baseLimit, perSchemaBoost),
          MCP_SEARCH_LIMITS.crossSchemaMaxPerType,
        )
      : baseLimit;

    const listResult = await listPilotRecords(input.supabase, {
      organizationId: input.organizationId,
      schema,
      limit,
      filters: postFilter
        ? {
            dateRange: filters.dateRange,
            fieldFilters: filters.fields,
            textSearch: filters.textSearch,
          }
        : undefined,
    });

    if (!listResult.ok) {
      continue;
    }

    let records = listResult.records;
    if (pilotFiltersNeedPostFetch(filters)) {
      records = await applyPilotPostFetchFilters(input.supabase, {
        organizationId: input.organizationId,
        parentSchema: schema,
        records,
        filters,
        schemas: input.visibleSchemas,
      });
    }

    for (const record of records) {
      hits.push({ schema, record });
    }
  }

  return { hits, filterDescription };
}

/**
 * Search every workspace object type, merge by recency, return one combined list meta.
 */
export async function searchRecordsAcrossSchemasWithContext(input: {
  organizationId: string;
  supabase: SupabaseClient;
  capabilities: PermissionCapabilities;
  schemas: CustomObjectSchemaListItem[];
  structured?: StructuredSearchFilters;
  userMessage?: string;
  limit?: number;
  offset?: number;
}): Promise<CrossSchemaSearchResult> {
  if (input.schemas.length === 0) {
    return { ok: false, error: "No object types in this workspace." };
  }

  const visibleSchemas = filterVisibleSchemas(input.schemas, input.capabilities);
  if (visibleSchemas.length === 0) {
    return { ok: false, error: "You do not have permission to view any object types." };
  }

  const globalNamePhrase = input.userMessage
    ? parseGlobalNameSearchPhrase(input.userMessage, visibleSchemas) ??
      parseAccountDossierAnchorName(input.userMessage, visibleSchemas) ??
      parseBareNameSearchPhrase(input.userMessage, visibleSchemas)
    : null;
  const expandRelated = Boolean(
    globalNamePhrase &&
      (isGlobalExpandRelatedSearchIntent(input.userMessage ?? "", visibleSchemas) ||
        isAccountDossierRequest(input.userMessage ?? "")),
  );

  const limit = Math.min(
    Math.max(input.limit ?? PILOT_SEARCH_LIMITS.globalDisplayLimit, 1),
    MCP_SEARCH_LIMITS.maxLimit,
  );
  const offset = Math.min(
    Math.max(input.offset ?? 0, 0),
    MCP_SEARCH_LIMITS.maxOffset,
  );
  const pagination = { limit, offset };

  const collectInput = {
    organizationId: input.organizationId,
    supabase: input.supabase,
    capabilities: input.capabilities,
    visibleSchemas,
    structured: input.structured,
    userMessage: input.userMessage,
    globalNamePhrase,
    pagination,
  };

  let { hits, filterDescription } = await collectSchemaHits(collectInput);

  if (globalNamePhrase && hits.length === 0) {
    const broad = await collectSchemaHits({
      ...collectInput,
      nameSearchScope: "all_fields",
    });
    hits = broad.hits;
    if (hits.length > 0) {
      filterDescription = `matching "${globalNamePhrase}"`;
    }
  }

  let mergedHits = hits;
  if (expandRelated && globalNamePhrase) {
    mergedHits = await expandHitsWithRelatedRecords(
      input.supabase,
      input.organizationId,
      visibleSchemas,
      input.capabilities,
      hits,
      globalNamePhrase,
    );
    filterDescription = `named "${globalNamePhrase}" and related records`;
  }

  const sorted = mergedHits.sort(compareByUpdatedAt);
  const page = sorted.slice(offset, offset + limit);
  const hasMore = sorted.length > offset + limit;

  const workspaceDefaultCurrency = await getWorkspaceDefaultCurrency(
    input.supabase,
    input.organizationId,
  );

  const meta = applyPermissionsToListMeta(
    buildCombinedRecordListMeta(visibleSchemas, page, {
      hasMore,
      workspaceDefaultCurrency,
    }),
    visibleSchemas,
    input.capabilities,
  );

  return {
    ok: true,
    meta,
    count: page.length,
    filterDescription,
    offset,
    limit,
    hasMore,
  };
}

export async function searchRecordsAcrossSchemas(
  input: CrossSchemaSearchInput,
): Promise<CrossSchemaSearchResult> {
  if (input.schemas.length === 0) {
    return { ok: false, error: "No object types in this workspace." };
  }

  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const capabilities = await getMemberPermissionCapabilities(
    supabase,
    membership.organizationId,
    membership.userId,
  );

  return searchRecordsAcrossSchemasWithContext({
    organizationId: membership.organizationId,
    supabase,
    capabilities,
    schemas: input.schemas,
    structured: input.structured,
    userMessage: input.userMessage,
  });
}
