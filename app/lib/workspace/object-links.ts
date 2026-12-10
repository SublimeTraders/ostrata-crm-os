import type { SupabaseClient } from "@supabase/supabase-js";

import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";
import { assertWorkspaceMemberUserId } from "@/lib/workspace/user-lookup";
import { isUserLookupField } from "@/lib/workspace/users-schema";

export type LookupFieldValue = {
  recordId: string;
  recordName: string;
  targetSchemaId: string;
};

export function isLookupField(field: Pick<SchemaFieldDefinition, "type" | "lookup">): boolean {
  return field.type === "lookup" && field.lookup != null;
}

export function lookupRelationshipType(fieldApiName: string): string {
  return fieldApiName;
}

/**
 * Build the lookup map for {@link syncLookupLinksForRecord} on sparse updates.
 *
 * Partial payloads (MCP / REST PATCH) only include changed fields. Sync deletes
 * then reinserts every non-user lookup: omitted lookups must be filled from the
 * existing custom_data, or every untouched relationship is wiped while the
 * record's custom_data still shows the parent ids.
 */
export function mergeLookupValuesForLinkSync(
  schema: Pick<CustomObjectSchemaListItem, "fields">,
  patchValues: Record<string, string>,
  existingCustomData?: Record<string, unknown>,
): Record<string, string> {
  const merged: Record<string, string> = { ...patchValues };

  for (const field of schema.fields.filter(isLookupField)) {
    if (Object.prototype.hasOwnProperty.call(merged, field.apiName)) {
      continue;
    }
    const previous = existingCustomData?.[field.apiName];
    merged[field.apiName] = typeof previous === "string" ? previous : "";
  }

  return merged;
}

function isUserTargetedLookup(
  field: SchemaFieldDefinition,
  usersSchemaId: string | null | undefined,
): boolean {
  if (isUserLookupField(field, usersSchemaId)) {
    return true;
  }
  // Owner / Assignee are always member lookups even before Users schema id is known.
  return field.apiName === "owner" || field.apiName === "assignee";
}

export async function validateLookupLinkTargets(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    schema: CustomObjectSchemaListItem;
    values: Record<string, string>;
    usersSchemaId?: string | null;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const recordTargets: { field: SchemaFieldDefinition; targetId: string }[] = [];

  for (const field of input.schema.fields.filter(isLookupField)) {
    const targetId = input.values[field.apiName]?.trim() ?? "";
    if (!targetId) {
      continue;
    }

    if (isUserTargetedLookup(field, input.usersSchemaId)) {
      const ok = await assertWorkspaceMemberUserId(supabase, input.organizationId, targetId);
      if (!ok) {
        return { ok: false, error: `${field.name} must be a workspace member.` };
      }
      continue;
    }

    recordTargets.push({ field, targetId });
  }

  if (recordTargets.length === 0) {
    return { ok: true };
  }

  const uniqueIds = [...new Set(recordTargets.map((item) => item.targetId))];
  const { data: rows, error } = await supabase
    .from("custom_records")
    .select("id, schema_id")
    .eq("org_id", input.organizationId)
    .in("id", uniqueIds);

  if (error) {
    console.error("[object-links] validate targets", error);
    return { ok: false, error: error.message };
  }

  const rowById = new Map((rows ?? []).map((row) => [row.id, row.schema_id as string]));

  for (const { field, targetId } of recordTargets) {
    const targetSchemaId = rowById.get(targetId);
    if (!targetSchemaId) {
      return {
        ok: false,
        error: `${field.name} points to a record that no longer exists. Clear ${field.name} and save again.`,
      };
    }

    const expectedSchemaId = field.lookup?.targetSchemaId?.trim();
    if (expectedSchemaId && targetSchemaId !== expectedSchemaId) {
      return {
        ok: false,
        error: `${field.name} references a record from the wrong object type. Choose a different record.`,
      };
    }
  }

  return { ok: true };
}

export async function syncLookupLinksForRecord(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    fromRecordId: string;
    schema: CustomObjectSchemaListItem;
    values: Record<string, string>;
    usersSchemaId?: string | null;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const validation = await validateLookupLinkTargets(supabase, input);
  if (!validation.ok) {
    return validation;
  }

  const lookupFields = input.schema.fields.filter(isLookupField);

  for (const field of lookupFields) {
    if (isUserTargetedLookup(field, input.usersSchemaId)) {
      // User lookups live only in custom_data — never write object_links.
      continue;
    }

    const relationshipType = lookupRelationshipType(field.apiName);
    const targetId = input.values[field.apiName]?.trim() ?? "";

    const { error: deleteError } = await supabase
      .from("object_links")
      .delete()
      .eq("org_id", input.organizationId)
      .eq("from_record_id", input.fromRecordId)
      .eq("relationship_type", relationshipType);

    if (deleteError) {
      console.error("[object-links] sync delete", deleteError);
      return { ok: false, error: deleteError.message };
    }

    if (!targetId) {
      continue;
    }

    const { error: insertError } = await supabase.from("object_links").insert({
      org_id: input.organizationId,
      from_record_id: input.fromRecordId,
      to_record_id: targetId,
      relationship_type: relationshipType,
    });

    if (insertError) {
      console.error("[object-links] sync insert", insertError);
      return { ok: false, error: insertError.message };
    }
  }

  return { ok: true };
}

export async function loadLookupValuesForRecords(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    recordIds: string[];
    lookupFields: SchemaFieldDefinition[];
    customDataByRecordId?: Map<string, Record<string, unknown>>;
    usersSchemaId?: string | null;
  },
): Promise<Map<string, Record<string, LookupFieldValue>>> {
  const result = new Map<string, Record<string, LookupFieldValue>>();
  if (input.recordIds.length === 0 || input.lookupFields.length === 0) {
    return result;
  }

  const recordLookupFields = input.lookupFields.filter(
    (field) => !isUserTargetedLookup(field, input.usersSchemaId),
  );
  const userLookupFields = input.lookupFields.filter((field) =>
    isUserTargetedLookup(field, input.usersSchemaId),
  );

  const linkedByRecord = new Map<string, Record<string, LookupFieldValue>>();

  // Hydrate user lookups from custom_data only
  for (const recordId of input.recordIds) {
    const customData = input.customDataByRecordId?.get(recordId);
    if (!customData) continue;
    const byField = linkedByRecord.get(recordId) ?? {};
    for (const field of userLookupFields) {
      const storedRaw = customData[field.apiName];
      const storedId = typeof storedRaw === "string" ? storedRaw.trim() : "";
      if (!storedId) continue;
      const displayRaw = customData[`${field.apiName}__display`];
      byField[field.apiName] = {
        recordId: storedId,
        recordName: typeof displayRaw === "string" ? displayRaw.trim() : "",
        targetSchemaId: field.lookup?.targetSchemaId ?? input.usersSchemaId ?? "",
      };
    }
    if (Object.keys(byField).length > 0) {
      linkedByRecord.set(recordId, byField);
    }
  }

  if (recordLookupFields.length === 0) {
    for (const [recordId, byField] of linkedByRecord.entries()) {
      result.set(recordId, byField);
    }
    return result;
  }

  const relationshipTypes = recordLookupFields.map((field) =>
    lookupRelationshipType(field.apiName),
  );

  const { data: links, error: linksError } = await supabase
    .from("object_links")
    .select("from_record_id, to_record_id, relationship_type")
    .eq("org_id", input.organizationId)
    .in("from_record_id", input.recordIds)
    .in("relationship_type", relationshipTypes);

  if (linksError) {
    console.error("[object-links] load links", linksError);
    return result;
  }

  for (const link of links ?? []) {
    const field = recordLookupFields.find(
      (item) => lookupRelationshipType(item.apiName) === link.relationship_type,
    );
    if (!field?.lookup) {
      continue;
    }

    const byField = linkedByRecord.get(link.from_record_id) ?? {};
    byField[field.apiName] = {
      recordId: link.to_record_id,
      recordName: "",
      targetSchemaId: field.lookup.targetSchemaId,
    };
    linkedByRecord.set(link.from_record_id, byField);
  }

  const targetIds = new Set<string>();
  for (const byField of linkedByRecord.values()) {
    for (const [apiName, value] of Object.entries(byField)) {
      const field = input.lookupFields.find((item) => item.apiName === apiName);
      if (field && isUserTargetedLookup(field, input.usersSchemaId)) {
        continue;
      }
      targetIds.add(value.recordId);
    }
  }

  for (const recordId of input.recordIds) {
    const customData = input.customDataByRecordId?.get(recordId);
    if (!customData) {
      continue;
    }

    const byField = linkedByRecord.get(recordId) ?? {};

    for (const field of recordLookupFields) {
      if (byField[field.apiName]) {
        continue;
      }

      const storedRaw = customData[field.apiName];
      const storedId = typeof storedRaw === "string" ? storedRaw.trim() : "";
      if (!storedId) {
        continue;
      }

      byField[field.apiName] = {
        recordId: storedId,
        recordName: (() => {
          const displayRaw = customData[`${field.apiName}__display`];
          return typeof displayRaw === "string" ? displayRaw.trim() : "";
        })(),
        targetSchemaId: field.lookup?.targetSchemaId ?? "",
      };
      targetIds.add(storedId);
    }

    if (Object.keys(byField).length > 0) {
      linkedByRecord.set(recordId, byField);
    }
  }

  if (targetIds.size === 0) {
    for (const [recordId, byField] of linkedByRecord.entries()) {
      result.set(recordId, byField);
    }
    return result;
  }

  const { data: targets, error: targetsError } = await supabase
    .from("custom_records")
    .select("id, name, schema_id")
    .eq("org_id", input.organizationId)
    .in("id", [...targetIds]);

  if (targetsError) {
    console.error("[object-links] load targets", targetsError);
    return result;
  }

  const targetById = new Map(
    (targets ?? []).map((row) => [
      row.id,
      { name: row.name, schemaId: row.schema_id as string },
    ]),
  );

  for (const [recordId, byField] of linkedByRecord.entries()) {
    const resolved: Record<string, LookupFieldValue> = {};

    for (const [apiName, value] of Object.entries(byField)) {
      const field = input.lookupFields.find((item) => item.apiName === apiName);
      if (field && isUserTargetedLookup(field, input.usersSchemaId)) {
        resolved[apiName] = value;
        continue;
      }

      const target = targetById.get(value.recordId);
      if (!target) {
        continue;
      }

      resolved[apiName] = {
        recordId: value.recordId,
        recordName: value.recordName || target.name,
        targetSchemaId: value.targetSchemaId || target.schemaId,
      };
    }

    if (Object.keys(resolved).length > 0) {
      result.set(recordId, resolved);
    }
  }

  return result;
}

export function applyLookupValuesToCustomData(
  customData: Record<string, unknown>,
  lookupValues: Record<string, LookupFieldValue>,
): Record<string, unknown> {
  const next = { ...customData };
  for (const [apiName, value] of Object.entries(lookupValues)) {
    next[apiName] = value.recordId;
    next[`${apiName}__display`] = value.recordName;
    next[`${apiName}__schema_id`] = value.targetSchemaId;
  }
  return next;
}
