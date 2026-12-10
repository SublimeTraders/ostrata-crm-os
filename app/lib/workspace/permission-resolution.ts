import {
  lookupDisplayKey,
  lookupSchemaIdKey,
} from "@/lib/operations/record-display";
import {
  copyAddressValuesToOutput,
  isAddressFieldType,
  isAddressHelperKey,
} from "@/lib/workspace/address-field";
import { isAiFieldType, aiFieldStorageKeys } from "@/lib/workspace/ai-field";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type {
  FieldPermission,
  ObjectPermission,
  PermissionCapabilities,
} from "@/lib/workspace/permission-profiles";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";

export type ObjectRecordAction = "view" | "create" | "update" | "delete";

function recordFlag(
  capabilities: PermissionCapabilities,
  action: "create" | "update" | "delete",
): boolean {
  return capabilities.record?.[action] !== false;
}

function objectOverride(
  capabilities: PermissionCapabilities,
  schemaId: string,
): ObjectPermission | undefined {
  return capabilities.objects?.[schemaId];
}

function resolveObjectAction(
  capabilities: PermissionCapabilities,
  schemaId: string,
  action: ObjectRecordAction,
): boolean {
  const override = objectOverride(capabilities, schemaId);
  if (action === "view") {
    if (override?.view !== undefined) {
      return override.view;
    }
    // Prefer the explicit global view flag; legacy profiles without it fall
    // back to deriving visibility from the write flags.
    if (capabilities.record?.view !== undefined) {
      return capabilities.record.view;
    }
    return (
      recordFlag(capabilities, "create") ||
      recordFlag(capabilities, "update") ||
      recordFlag(capabilities, "delete")
    );
  }

  const recordKey = action;
  if (override?.[recordKey] !== undefined) {
    return override[recordKey]!;
  }
  return recordFlag(capabilities, recordKey);
}

export function canViewSchema(
  capabilities: PermissionCapabilities,
  schemaId: string,
): boolean {
  return resolveObjectAction(capabilities, schemaId, "view");
}

export function canCreateRecord(
  capabilities: PermissionCapabilities,
  schemaId: string,
): boolean {
  return canViewSchema(capabilities, schemaId) &&
    resolveObjectAction(capabilities, schemaId, "create");
}

export function canUpdateRecord(
  capabilities: PermissionCapabilities,
  schemaId: string,
): boolean {
  return canViewSchema(capabilities, schemaId) &&
    resolveObjectAction(capabilities, schemaId, "update");
}

export function canDeleteRecord(
  capabilities: PermissionCapabilities,
  schemaId: string,
): boolean {
  return canViewSchema(capabilities, schemaId) &&
    resolveObjectAction(capabilities, schemaId, "delete");
}

function fieldOverride(
  capabilities: PermissionCapabilities,
  schemaId: string,
  fieldApiName: string,
): FieldPermission | undefined {
  return capabilities.fields?.[schemaId]?.[fieldApiName];
}

export function canReadField(
  capabilities: PermissionCapabilities,
  schemaId: string,
  fieldApiName: string,
): boolean {
  if (!canViewSchema(capabilities, schemaId)) {
    return false;
  }
  const override = fieldOverride(capabilities, schemaId, fieldApiName);
  if (override?.read === false) {
    return false;
  }
  return true;
}

export function canEditField(
  capabilities: PermissionCapabilities,
  schemaId: string,
  fieldApiName: string,
): boolean {
  if (!canUpdateRecord(capabilities, schemaId)) {
    return false;
  }
  if (!canReadField(capabilities, schemaId, fieldApiName)) {
    return false;
  }
  const override = fieldOverride(capabilities, schemaId, fieldApiName);
  if (override?.edit === false) {
    return false;
  }
  return true;
}

export function filterVisibleSchemas(
  schemas: CustomObjectSchemaListItem[],
  capabilities: PermissionCapabilities,
  options?: { guestStandardOnly?: boolean },
): CustomObjectSchemaListItem[] {
  return schemas.filter((schema) => {
    if (!canViewSchema(capabilities, schema.id)) {
      return false;
    }
    if (options?.guestStandardOnly && !schema.isDefault) {
      return false;
    }
    return true;
  });
}

export function filterReadableFields(
  schemaId: string,
  fields: SchemaFieldDefinition[],
  capabilities: PermissionCapabilities,
): SchemaFieldDefinition[] {
  return fields.filter((field) => canReadField(capabilities, schemaId, field.apiName));
}

export function filterEditableFields(
  schemaId: string,
  fields: SchemaFieldDefinition[],
  capabilities: PermissionCapabilities,
): SchemaFieldDefinition[] {
  return fields.filter((field) => canEditField(capabilities, schemaId, field.apiName));
}

const LOOKUP_DISPLAY_SUFFIX = "_display";
const LOOKUP_SCHEMA_SUFFIX = "_schema_id";

function isLookupHelperKey(key: string, fieldApiName: string): boolean {
  return (
    key === lookupDisplayKey(fieldApiName) ||
    key === lookupSchemaIdKey(fieldApiName) ||
    key === `__${fieldApiName}${LOOKUP_DISPLAY_SUFFIX}` ||
    key === `__${fieldApiName}${LOOKUP_SCHEMA_SUFFIX}`
  );
}

/** Remove non-readable custom_data keys (and lookup helpers for hidden fields). */
export function stripUnreadableCustomData(
  schemaId: string,
  fields: SchemaFieldDefinition[],
  customData: Record<string, string>,
  capabilities: PermissionCapabilities,
): Record<string, string> {
  const readableApiNames = new Set(
    filterReadableFields(schemaId, fields, capabilities).map((f) => f.apiName),
  );

  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(customData)) {
    const field = fields.find((item) => {
      if (item.apiName === key) {
        return true;
      }
      if (isLookupHelperKey(key, item.apiName)) {
        return true;
      }
      if (isAddressFieldType(item.type) && isAddressHelperKey(key, item.apiName)) {
        return true;
      }
      if (isAiFieldType(item.type)) {
        return aiFieldStorageKeys(item.apiName, item.type).includes(key);
      }
      return false;
    });
    if (field && readableApiNames.has(field.apiName)) {
      out[key] = value;
    }
  }
  return out;
}

/** Drop value keys the member cannot edit (used before record update/create). */
export function sanitizeRecordValues(
  schemaId: string,
  fields: SchemaFieldDefinition[],
  values: Record<string, string>,
  capabilities: PermissionCapabilities,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const field of fields) {
    if (isAiFieldType(field.type)) {
      continue;
    }
    const apiName = field.apiName;
    if (!canEditField(capabilities, schemaId, apiName)) {
      continue;
    }

    if (isAddressFieldType(field.type)) {
      copyAddressValuesToOutput(apiName, values, out);
      continue;
    }

    if (field.type === "lookup") {
      const displayKey = lookupDisplayKey(apiName);
      const schemaKey = lookupSchemaIdKey(apiName);
      if (apiName in values) {
        out[apiName] = values[apiName]!;
      }
      if (displayKey in values) {
        out[displayKey] = values[displayKey]!;
      }
      if (schemaKey in values) {
        out[schemaKey] = values[schemaKey]!;
      }
      const legacyDisplayKey = `__${apiName}${LOOKUP_DISPLAY_SUFFIX}`;
      const legacySchemaKey = `__${apiName}${LOOKUP_SCHEMA_SUFFIX}`;
      if (legacyDisplayKey in values) {
        out[legacyDisplayKey] = values[legacyDisplayKey]!;
      }
      if (legacySchemaKey in values) {
        out[legacySchemaKey] = values[legacySchemaKey]!;
      }
      continue;
    }

    if (!(apiName in values)) {
      continue;
    }
    out[apiName] = values[apiName]!;
  }
  return out;
}

export function getSchemaRecordPermissions(
  capabilities: PermissionCapabilities,
  schemaId: string,
): {
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
} {
  return {
    canView: canViewSchema(capabilities, schemaId),
    canCreate: canCreateRecord(capabilities, schemaId),
    canUpdate: canUpdateRecord(capabilities, schemaId),
    canDelete: canDeleteRecord(capabilities, schemaId),
  };
}

export function getFieldPermissionsForSchema(
  capabilities: PermissionCapabilities,
  schemaId: string,
  fields: SchemaFieldDefinition[],
): Record<string, { canRead: boolean; canEdit: boolean }> {
  const out: Record<string, { canRead: boolean; canEdit: boolean }> = {};
  for (const field of fields) {
    out[field.apiName] = {
      canRead: canReadField(capabilities, schemaId, field.apiName),
      canEdit: canEditField(capabilities, schemaId, field.apiName),
    };
  }
  return out;
}

/** Apply global record.* to every schema in the objects map (matrix editor shortcut). */
export function applyRecordDefaultsToAllObjects(
  capabilities: PermissionCapabilities,
  schemaIds: string[],
): PermissionCapabilities {
  const view =
    capabilities.record?.view ??
    (recordFlag(capabilities, "create") ||
      recordFlag(capabilities, "update") ||
      recordFlag(capabilities, "delete"));
  const objects: Record<string, ObjectPermission> = {};
  for (const schemaId of schemaIds) {
    objects[schemaId] = {
      view,
      create: recordFlag(capabilities, "create"),
      update: recordFlag(capabilities, "update"),
      delete: recordFlag(capabilities, "delete"),
    };
  }
  return { ...capabilities, objects };
}
