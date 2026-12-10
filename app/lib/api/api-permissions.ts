import type { PermissionCapabilities } from "@/lib/workspace/permission-profiles";
import {
  SYSTEM_PERMISSION_PROFILE_IDS,
} from "@/lib/workspace/permission-profiles";
import {
  canCreateRecord,
  canDeleteRecord,
  canUpdateRecord,
  canViewSchema,
  filterReadableFields,
  filterVisibleSchemas,
  sanitizeRecordValues,
  stripUnreadableCustomData,
} from "@/lib/workspace/permission-resolution";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";

export function canBulkImport(auth: {
  profileId: string;
  capabilities: PermissionCapabilities;
}): boolean {
  return (
    auth.profileId === SYSTEM_PERMISSION_PROFILE_IDS.WORKSPACE_ADMIN ||
    auth.capabilities.setup?.access === true
  );
}

export function canCreateObject(capabilities: PermissionCapabilities): boolean {
  return capabilities.object?.create !== false;
}

export function canUpdateObject(capabilities: PermissionCapabilities): boolean {
  return capabilities.object?.update !== false;
}

export function canDeleteObject(capabilities: PermissionCapabilities): boolean {
  return capabilities.object?.delete !== false;
}

export function canCreateField(capabilities: PermissionCapabilities): boolean {
  return capabilities.field?.create !== false;
}

export function canUpdateField(capabilities: PermissionCapabilities): boolean {
  return capabilities.field?.update !== false;
}

export function canDeleteField(capabilities: PermissionCapabilities): boolean {
  return capabilities.field?.delete !== false;
}

export function assertCanViewAnySchema(
  capabilities: PermissionCapabilities,
  schemas: CustomObjectSchemaListItem[],
): boolean {
  return filterVisibleSchemas(schemas, capabilities).length > 0;
}

export {
  canCreateRecord,
  canDeleteRecord,
  canUpdateRecord,
  canViewSchema,
  filterReadableFields,
  filterVisibleSchemas,
  sanitizeRecordValues,
  stripUnreadableCustomData,
};

export function customDataToStringMap(
  customData: Record<string, unknown>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(customData)) {
    if (value === null || value === undefined) {
      continue;
    }
    out[key] = typeof value === "string" ? value : String(value);
  }
  return out;
}

export function serializeApiField(field: SchemaFieldDefinition) {
  return {
    apiName: field.apiName,
    name: field.name,
    type: field.type,
    required: field.required ?? false,
    ...(field.selectOptions && { options: field.selectOptions }),
    ...(field.lookup && {
      lookup: {
        targetSchemaId: field.lookup.targetSchemaId,
      },
    }),
  };
}

export function serializeApiObject(
  schema: CustomObjectSchemaListItem,
  capabilities: PermissionCapabilities,
) {
  const fields = filterReadableFields(schema.id, schema.fields, capabilities).map(
    serializeApiField,
  );

  return {
    apiName: schema.apiName,
    name: schema.name,
    isDefault: schema.isDefault,
    attachmentsEnabled: schema.attachmentsEnabled,
    fields,
    createdAt: schema.createdAt,
    updatedAt: schema.updatedAt,
  };
}

export function serializeApiRecord(
  record: {
    id: string;
    name: string;
    customData: Record<string, unknown>;
    createdAt: string | null;
    updatedAt: string | null;
  },
  schema: CustomObjectSchemaListItem,
  capabilities: PermissionCapabilities,
) {
  const asStrings = customDataToStringMap(record.customData);
  const fields = stripUnreadableCustomData(
    schema.id,
    schema.fields,
    asStrings,
    capabilities,
  );

  return {
    id: record.id,
    name: record.name,
    fields,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}
