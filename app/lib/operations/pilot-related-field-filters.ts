import type { StructuredFieldFilter } from "@/lib/ai/structured-search-filters";
import { fieldFiltersFromStructured } from "@/lib/ai/structured-search-filters";
import {
  applyFieldFilters,
  type FieldFilter,
  type RelatedFieldFilter,
} from "@/lib/operations/pilot-record-filters";
import { resolveObjectSchema } from "@/lib/operations/resolve-object-schema";
import { lookupRelationshipType } from "@/lib/workspace/object-links";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import {
  getReverseLookupRelations,
  type ReverseLookupRelation,
} from "@/lib/workspace/related-records";
import type { SupabaseClient } from "@supabase/supabase-js";

import { listPilotRecords } from "@/lib/workspace/pilot-records";
import { PILOT_SEARCH_LIMITS } from "@/lib/operations/pilot-search-config";

export type StructuredRelatedFieldFilter = {
  related_object: string;
  via?: string[];
  exists?: boolean;
  field_filters?: StructuredFieldFilter[];
};

function findFieldByHint(
  schema: CustomObjectSchemaListItem,
  hint: string,
): { apiName: string; targetSchemaId: string } | null {
  const normalized = hint.trim().toLowerCase().replace(/\s+/g, "_");
  for (const field of schema.fields) {
    if (field.type !== "lookup" || !field.lookup?.targetSchemaId) {
      continue;
    }
    if (
      field.apiName.toLowerCase() === normalized ||
      field.name.toLowerCase().replace(/\s+/g, "_") === normalized
    ) {
      return {
        apiName: field.apiName,
        targetSchemaId: field.lookup.targetSchemaId,
      };
    }
  }
  return null;
}

/** Resolve lookup path from source schema to related schema (upstream). */
export function resolveUpstreamLookupPath(
  sourceSchema: CustomObjectSchemaListItem,
  targetSchemaId: string,
  schemas: CustomObjectSchemaListItem[],
  viaHints?: string[],
): string[] | null {
  if (viaHints?.length) {
    let currentSchema: CustomObjectSchemaListItem | undefined = sourceSchema;
    const path: string[] = [];

    for (const hint of viaHints) {
      if (!currentSchema) return null;
      const field = findFieldByHint(currentSchema, hint);
      if (!field) return null;
      path.push(field.apiName);
      currentSchema = schemas.find((schema) => schema.id === field.targetSchemaId);
    }

    return currentSchema?.id === targetSchemaId ? path : null;
  }

  const queue: { schemaId: string; path: string[] }[] = [
    { schemaId: sourceSchema.id, path: [] },
  ];
  const visited = new Set<string>();

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current.schemaId)) continue;
    visited.add(current.schemaId);

    if (current.schemaId === targetSchemaId && current.path.length > 0) {
      return current.path;
    }

    const schema = schemas.find((item) => item.id === current.schemaId);
    if (!schema) continue;

    for (const field of schema.fields) {
      if (field.type !== "lookup" || !field.lookup?.targetSchemaId) {
        continue;
      }
      const nextId = field.lookup.targetSchemaId;
      if (visited.has(nextId)) continue;
      queue.push({
        schemaId: nextId,
        path: [...current.path, field.apiName],
      });
    }
  }

  return null;
}

export function resolveDownstreamRelations(
  sourceSchema: CustomObjectSchemaListItem,
  childSchemaId: string,
  schemas: CustomObjectSchemaListItem[],
): ReverseLookupRelation[] {
  return getReverseLookupRelations(sourceSchema, schemas).filter(
    (relation) => relation.childSchemaId === childSchemaId,
  );
}

export function resolveRelationForRelatedFilter(
  sourceSchema: CustomObjectSchemaListItem,
  relatedSchema: CustomObjectSchemaListItem,
  schemas: CustomObjectSchemaListItem[],
  viaHints?: string[],
): { direction: "upstream" | "downstream"; viaFieldApiNames: string[] } | null {
  if (viaHints?.length) {
    const path = resolveUpstreamLookupPath(
      sourceSchema,
      relatedSchema.id,
      schemas,
      viaHints,
    );
    return path ? { direction: "upstream", viaFieldApiNames: path } : null;
  }

  const upstreamPath = resolveUpstreamLookupPath(
    sourceSchema,
    relatedSchema.id,
    schemas,
  );
  if (upstreamPath?.length) {
    return { direction: "upstream", viaFieldApiNames: upstreamPath };
  }

  const downstream = resolveDownstreamRelations(sourceSchema, relatedSchema.id, schemas);
  if (downstream.length > 0) {
    return { direction: "downstream", viaFieldApiNames: [] };
  }

  return null;
}

function describeRelatedFieldFilter(filter: RelatedFieldFilter): string {
  const fieldParts = filter.fields.map((field) => field.userPhrase).join(", ");
  if (filter.direction === "upstream") {
    const via = filter.viaFieldApiNames.join(" → ");
    return fieldParts
      ? `${filter.relatedSchemaName} (${via}): ${fieldParts}`
      : `${filter.relatedSchemaName} (${via})`;
  }

  const prefix = filter.exists ? "has" : "no";
  return fieldParts
    ? `${prefix} ${filter.relatedSchemaName.toLowerCase()} where ${fieldParts}`
    : `${prefix} ${filter.relatedSchemaName.toLowerCase()}`;
}

export function buildRelatedFieldFilter(
  sourceSchema: CustomObjectSchemaListItem,
  spec: StructuredRelatedFieldFilter,
  schemas: CustomObjectSchemaListItem[],
): RelatedFieldFilter | null {
  const relatedName = spec.related_object?.trim();
  if (!relatedName) return null;

  const relatedResolved = resolveObjectSchema(schemas, relatedName);
  if ("error" in relatedResolved) return null;

  const relation = resolveRelationForRelatedFilter(
    sourceSchema,
    relatedResolved.schema,
    schemas,
    spec.via,
  );
  if (!relation) return null;

  const { fields } = fieldFiltersFromStructured(
    relatedResolved.schema,
    { field_filters: spec.field_filters },
  );

  const filter: RelatedFieldFilter = {
    relatedSchemaId: relatedResolved.schema.id,
    relatedSchemaName: relatedResolved.schema.name,
    viaFieldApiNames: relation.viaFieldApiNames,
    direction: relation.direction,
    fields,
    exists: spec.exists !== false,
    requiresFieldCriteria: (spec.field_filters?.length ?? 0) > 0,
    userPhrase: "",
  };

  filter.userPhrase = describeRelatedFieldFilter(filter);
  return filter;
}

export function buildRelatedFieldFilters(
  sourceSchema: CustomObjectSchemaListItem,
  specs: StructuredRelatedFieldFilter[] | undefined,
  schemas: CustomObjectSchemaListItem[],
): RelatedFieldFilter[] {
  const built: RelatedFieldFilter[] = [];
  for (const spec of specs ?? []) {
    const filter = buildRelatedFieldFilter(sourceSchema, spec, schemas);
    if (filter) {
      built.push(filter);
    }
  }
  return built;
}

export function getLookupTargetId(
  record: PilotRecordListItem,
  fieldApiName: string,
): string | null {
  const stored = record.customData[fieldApiName];
  if (typeof stored === "string" && stored.trim()) {
    return stored.trim();
  }
  return null;
}

/** Map source record id → terminal related record id by walking lookup path via object_links. */
export async function resolveTerminalRelatedIdsForRecords(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    records: PilotRecordListItem[];
    viaFieldApiNames: string[];
  },
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  if (input.records.length === 0 || input.viaFieldApiNames.length === 0) {
    return result;
  }

  let currentBySource = new Map<string, string>(
    input.records.map((record) => [record.id, record.id]),
  );
  const recordById = new Map(input.records.map((record) => [record.id, record]));

  for (const fieldApiName of input.viaFieldApiNames) {
    const relationshipType = lookupRelationshipType(fieldApiName);
    const fromIds = [...new Set(currentBySource.values())];
    if (fromIds.length === 0) {
      return result;
    }

    const { data: links, error } = await supabase
      .from("object_links")
      .select("from_record_id, to_record_id")
      .eq("org_id", input.organizationId)
      .in("from_record_id", fromIds)
      .eq("relationship_type", relationshipType);

    if (error) {
      console.error("[pilot-related-field-filters] resolve path links", error);
      return result;
    }

    const targetByFrom = new Map<string, string>();
    for (const link of links ?? []) {
      targetByFrom.set(link.from_record_id, link.to_record_id);
    }

    const nextBySource = new Map<string, string>();
    for (const [sourceId, currentId] of currentBySource) {
      const currentRecord = recordById.get(currentId);
      const directTarget =
        currentRecord && currentId === sourceId
          ? getLookupTargetId(currentRecord, fieldApiName)
          : null;
      const linkedTarget = targetByFrom.get(currentId);
      const nextId = linkedTarget ?? directTarget;
      if (nextId) {
        nextBySource.set(sourceId, nextId);
      }
    }

    currentBySource = nextBySource;
  }

  for (const [sourceId, terminalId] of currentBySource) {
    result.set(sourceId, terminalId);
  }

  return result;
}

export async function fetchMatchingRelatedRecordIds(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    relatedSchema: CustomObjectSchemaListItem;
    fieldFilters: FieldFilter[];
    schemas: CustomObjectSchemaListItem[];
    requiresFieldCriteria?: boolean;
  },
): Promise<Set<string>> {
  if (input.fieldFilters.length === 0) {
    if (input.requiresFieldCriteria) {
      return new Set();
    }

    const listResult = await listPilotRecords(supabase, {
      organizationId: input.organizationId,
      schema: input.relatedSchema,
      limit: PILOT_SEARCH_LIMITS.perSchemaFilteredFetch,
    });
    if (!listResult.ok) return new Set();
    return new Set(listResult.records.map((record) => record.id));
  }

  const listResult = await listPilotRecords(supabase, {
    organizationId: input.organizationId,
    schema: input.relatedSchema,
    limit: PILOT_SEARCH_LIMITS.perSchemaFilteredFetch,
    filters: {
      fieldFilters: input.fieldFilters,
    },
  });

  if (!listResult.ok) return new Set();

  const refined = applyFieldFilters(
    input.relatedSchema,
    listResult.records,
    input.fieldFilters,
  );

  return new Set(refined.map((record) => record.id));
}

export function filterRecordsByUpstreamRelatedIds(
  records: PilotRecordListItem[],
  terminalRelatedIds: Map<string, string>,
  matchingRelatedIds: Set<string>,
): PilotRecordListItem[] {
  return records.filter((record) => {
    const relatedId = terminalRelatedIds.get(record.id);
    if (!relatedId) return false;
    return matchingRelatedIds.has(relatedId);
  });
}

export function filterRecordsByDownstreamParentIds(
  records: PilotRecordListItem[],
  matchingParentIds: Set<string>,
  exists: boolean,
): PilotRecordListItem[] {
  return records.filter((record) => {
    const hasMatch = matchingParentIds.has(record.id);
    return exists ? hasMatch : !hasMatch;
  });
}

async function filterRecordsByUpstreamRelatedFilter(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    sourceSchema: CustomObjectSchemaListItem;
    records: PilotRecordListItem[];
    filter: RelatedFieldFilter;
    schemas: CustomObjectSchemaListItem[];
  },
): Promise<PilotRecordListItem[]> {
  const relatedSchema = input.schemas.find(
    (schema) => schema.id === input.filter.relatedSchemaId,
  );
  if (!relatedSchema) return [];

  const matchingRelatedIds = await fetchMatchingRelatedRecordIds(supabase, {
    organizationId: input.organizationId,
    relatedSchema,
    fieldFilters: input.filter.fields,
    schemas: input.schemas,
    requiresFieldCriteria: input.filter.requiresFieldCriteria,
  });

  if (matchingRelatedIds.size === 0) {
    return [];
  }

  const terminalRelatedIds = await resolveTerminalRelatedIdsForRecords(supabase, {
    organizationId: input.organizationId,
    records: input.records,
    viaFieldApiNames: input.filter.viaFieldApiNames,
  });

  return filterRecordsByUpstreamRelatedIds(
    input.records,
    terminalRelatedIds,
    matchingRelatedIds,
  );
}

async function filterRecordsByDownstreamRelatedFilter(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    sourceSchema: CustomObjectSchemaListItem;
    records: PilotRecordListItem[];
    filter: RelatedFieldFilter;
    schemas: CustomObjectSchemaListItem[];
  },
): Promise<PilotRecordListItem[]> {
  const childSchema = input.schemas.find(
    (schema) => schema.id === input.filter.relatedSchemaId,
  );
  if (!childSchema) return [];

  const relations = resolveDownstreamRelations(
    input.sourceSchema,
    childSchema.id,
    input.schemas,
  );
  if (relations.length === 0) return [];

  const relationshipTypes = [
    ...new Set(relations.map((relation) => lookupRelationshipType(relation.fieldApiName))),
  ];

  let matchingChildIds: Set<string>;

  if (input.filter.fields.length === 0) {
    if (input.filter.requiresFieldCriteria) {
      return [];
    }

    const listResult = await listPilotRecords(supabase, {
      organizationId: input.organizationId,
      schema: childSchema,
      limit: PILOT_SEARCH_LIMITS.perSchemaFilteredFetch,
    });
    if (!listResult.ok || listResult.records.length === 0) {
      return input.filter.exists ? [] : input.records;
    }
    matchingChildIds = new Set(listResult.records.map((record) => record.id));
  } else {
    const listResult = await listPilotRecords(supabase, {
      organizationId: input.organizationId,
      schema: childSchema,
      limit: PILOT_SEARCH_LIMITS.perSchemaFilteredFetch,
      filters: {
        fieldFilters: input.filter.fields,
      },
    });
    if (!listResult.ok || listResult.records.length === 0) {
      return input.filter.exists ? [] : input.records;
    }
    matchingChildIds = new Set(listResult.records.map((record) => record.id));
  }

  const parentRecordIds = input.records.map((record) => record.id);
  const { data: links, error } = await supabase
    .from("object_links")
    .select("from_record_id, to_record_id, relationship_type")
    .eq("org_id", input.organizationId)
    .in("to_record_id", parentRecordIds)
    .in("relationship_type", relationshipTypes)
    .in("from_record_id", [...matchingChildIds]);

  if (error) {
    console.error("[pilot-related-field-filters] downstream links", error);
    return input.filter.exists ? [] : input.records;
  }

  const matchingParentIds = new Set<string>();
  const allowedTypes = new Set(relationshipTypes);

  for (const link of links ?? []) {
    if (!allowedTypes.has(link.relationship_type)) continue;
    if (!matchingChildIds.has(link.from_record_id)) continue;
    matchingParentIds.add(link.to_record_id);
  }

  return filterRecordsByDownstreamParentIds(
    input.records,
    matchingParentIds,
    input.filter.exists,
  );
}

export async function filterRecordsByRelatedFieldFilter(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    sourceSchema: CustomObjectSchemaListItem;
    records: PilotRecordListItem[];
    filter: RelatedFieldFilter;
    schemas: CustomObjectSchemaListItem[];
  },
): Promise<PilotRecordListItem[]> {
  if (input.filter.direction === "upstream") {
    return filterRecordsByUpstreamRelatedFilter(supabase, input);
  }
  return filterRecordsByDownstreamRelatedFilter(supabase, input);
}

export async function filterRecordsByRelatedFieldFilters(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    sourceSchema: CustomObjectSchemaListItem;
    records: PilotRecordListItem[];
    filters: RelatedFieldFilter[];
    schemas: CustomObjectSchemaListItem[];
  },
): Promise<PilotRecordListItem[]> {
  let result = input.records;
  for (const filter of input.filters) {
    result = await filterRecordsByRelatedFieldFilter(supabase, {
      organizationId: input.organizationId,
      sourceSchema: input.sourceSchema,
      records: result,
      filter,
      schemas: input.schemas,
    });
  }
  return result;
}

/** In-memory check when related rows are already loaded (tests). */
export function recordMatchesRelatedFieldFiltersInMemory(
  sourceRecord: PilotRecordListItem,
  relatedRecordsById: Map<string, PilotRecordListItem>,
  filter: RelatedFieldFilter,
  sourceSchema: CustomObjectSchemaListItem,
  schemas: CustomObjectSchemaListItem[],
): boolean {
  const relatedSchema = schemas.find((schema) => schema.id === filter.relatedSchemaId);
  if (!relatedSchema) return false;

  if (filter.direction === "upstream") {
    let currentRecord: PilotRecordListItem | undefined = sourceRecord;
    let currentSchema = sourceSchema;

    for (const fieldApiName of filter.viaFieldApiNames) {
      if (!currentRecord) return false;
      const relatedId = getLookupTargetId(currentRecord, fieldApiName);
      if (!relatedId) return false;
      const nextRecord = relatedRecordsById.get(relatedId);
      if (!nextRecord) return false;
      currentRecord = nextRecord;
      const field = currentSchema.fields.find((item) => item.apiName === fieldApiName);
      const targetSchemaId = field?.lookup?.targetSchemaId;
      currentSchema =
        schemas.find((schema) => schema.id === targetSchemaId) ?? currentSchema;
    }

    if (!currentRecord) return false;
    if (filter.fields.length === 0) return true;
    return applyFieldFilters(relatedSchema, [currentRecord], filter.fields).length > 0;
  }

  return false;
}
