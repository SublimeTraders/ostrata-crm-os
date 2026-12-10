import type { SupabaseClient } from "@supabase/supabase-js";

import { lookupRelationshipType } from "@/lib/workspace/object-links";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";

export type ReverseLookupRelation = {
  childSchemaId: string;
  childSchemaName: string;
  fieldApiName: string;
  fieldLabel: string;
};

/** Lookup fields on other objects that point at `parentSchema`. */
export function getReverseLookupRelations(
  parentSchema: Pick<CustomObjectSchemaListItem, "id">,
  schemas: CustomObjectSchemaListItem[],
): ReverseLookupRelation[] {
  const relations: ReverseLookupRelation[] = [];

  for (const schema of schemas) {
    if (schema.id === parentSchema.id) {
      continue;
    }

    for (const field of schema.fields) {
      if (field.type !== "lookup" || !field.lookup) {
        continue;
      }
      if (field.lookup.targetSchemaId !== parentSchema.id) {
        continue;
      }

      relations.push({
        childSchemaId: schema.id,
        childSchemaName: schema.name,
        fieldApiName: field.apiName,
        fieldLabel: field.name,
      });
    }
  }

  return relations;
}

export async function countRelatedRecordsByRelation(
  supabase: SupabaseClient,
  organizationId: string,
  parentRecordId: string,
  relations: ReverseLookupRelation[],
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (relations.length === 0) {
    return counts;
  }

  const relationshipTypes = [...new Set(relations.map((relation) => lookupRelationshipType(relation.fieldApiName)))];
  const relationKeyToTarget = new Map<string, string>();
  for (const relation of relations) {
    relationKeyToTarget.set(
      `${lookupRelationshipType(relation.fieldApiName)}::${relation.childSchemaId}`,
      `${lookupRelationshipType(relation.fieldApiName)}`,
    );
  }

  const { data: links, error } = await supabase
    .from("object_links")
    .select("from_record_id, relationship_type")
    .eq("org_id", organizationId)
    .eq("to_record_id", parentRecordId)
    .in("relationship_type", relationshipTypes);

  if (error) {
    console.error("[related-records] count links", error);
    return counts;
  }

  const childIds = [...new Set((links ?? []).map((link) => link.from_record_id))];
  if (childIds.length === 0) {
    return counts;
  }

  const { data: childRows, error: childError } = await supabase
    .from("custom_records")
    .select("id, schema_id")
    .eq("org_id", organizationId)
    .in("id", childIds);

  if (childError) {
    console.error("[related-records] count child records", childError);
    return counts;
  }

  const schemaByRecordId = new Map((childRows ?? []).map((row) => [row.id, row.schema_id as string]));

  for (const link of links ?? []) {
    const childSchemaId = schemaByRecordId.get(link.from_record_id);
    if (!childSchemaId) {
      continue;
    }
    const relationKey = `${link.relationship_type}::${childSchemaId}`;
    const relationshipType = relationKeyToTarget.get(relationKey);
    if (!relationshipType) {
      continue;
    }
    counts.set(relationKey, (counts.get(relationKey) ?? 0) + 1);
  }

  return counts;
}

export async function listRelatedRecords(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    parentRecordId: string;
    childSchema: CustomObjectSchemaListItem;
    fieldApiName: string;
    limit?: number;
  },
): Promise<{ ok: true; records: PilotRecordListItem[] } | { ok: false; error: string }> {
  const relationshipType = lookupRelationshipType(input.fieldApiName);
  const limit = input.limit ?? 50;

  const { data: links, error: linksError } = await supabase
    .from("object_links")
    .select("from_record_id")
    .eq("org_id", input.organizationId)
    .eq("to_record_id", input.parentRecordId)
    .eq("relationship_type", relationshipType)
    .limit(limit);

  if (linksError) {
    return { ok: false, error: linksError.message };
  }

  const childIds = [...new Set((links ?? []).map((row) => row.from_record_id))];
  if (childIds.length === 0) {
    return { ok: true, records: [] };
  }

  const { data: rows, error: recordsError } = await supabase
    .from("custom_records")
    .select("id, name, custom_data, created_at, updated_at, created_by, updated_by")
    .eq("org_id", input.organizationId)
    .eq("schema_id", input.childSchema.id)
    .in("id", childIds)
    .order("updated_at", { ascending: false });

  if (recordsError) {
    return { ok: false, error: recordsError.message };
  }

  const records: PilotRecordListItem[] = (rows ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    customData:
      row.custom_data && typeof row.custom_data === "object"
        ? (row.custom_data as Record<string, unknown>)
        : {},
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    createdBy: row.created_by,
    updatedBy: row.updated_by,
  }));

  return { ok: true, records };
}
