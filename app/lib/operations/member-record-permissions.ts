import type { AppLocale } from "@/i18n/config";
import {
  pilotPermissionDeniedCreate,
  pilotPermissionDeniedDelete,
  pilotPermissionDeniedUpdate,
  pilotPermissionDeniedView,
} from "@/lib/ai/pilot-ui-messages";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { PermissionCapabilities } from "@/lib/workspace/permission-profiles";
import {
  canCreateRecord,
  canDeleteRecord,
  canUpdateRecord,
  canViewSchema,
  filterVisibleSchemas,
  getFieldPermissionsForSchema,
  getSchemaRecordPermissions,
  stripUnreadableCustomData,
} from "@/lib/workspace/permission-resolution";

import { filterFieldsForPilotDisplay } from "@/lib/operations/record-display";
import type {
  PilotRecordCard,
  PilotRecordListField,
  PilotRecordListMeta,
  PilotRecordPermissions,
  SchemaFieldPermissionFlags,
  SchemaRecordPermissions,
} from "@/lib/operations/types";

export function buildPilotRecordPermissions(
  capabilities: PermissionCapabilities,
  schemas: CustomObjectSchemaListItem[],
): PilotRecordPermissions {
  const bySchemaId: Record<string, SchemaRecordPermissions> = {};
  const fieldsBySchemaId: Record<string, Record<string, SchemaFieldPermissionFlags>> = {};

  for (const schema of schemas) {
    bySchemaId[schema.id] = getSchemaRecordPermissions(capabilities, schema.id);
    fieldsBySchemaId[schema.id] = getFieldPermissionsForSchema(
      capabilities,
      schema.id,
      schema.fields,
    );
  }

  const visibleSchemas = filterVisibleSchemas(schemas, capabilities);

  return {
    canCreate: visibleSchemas.some((schema) => canCreateRecord(capabilities, schema.id)),
    canUpdate: visibleSchemas.some((schema) => canUpdateRecord(capabilities, schema.id)),
    canDelete: visibleSchemas.some((schema) => canDeleteRecord(capabilities, schema.id)),
    bySchemaId,
    fieldsBySchemaId,
  };
}

/** Fail-closed default for schemas missing from the permissions map. */
const NO_SCHEMA_ACCESS: SchemaRecordPermissions = {
  canView: false,
  canCreate: false,
  canUpdate: false,
  canDelete: false,
};

export function getEffectiveSchemaPermissions(
  permissions: PilotRecordPermissions,
  schemaId: string,
): SchemaRecordPermissions {
  return permissions.bySchemaId[schemaId] ?? NO_SCHEMA_ACCESS;
}

export function filterPilotRecordListFields(
  schemaId: string,
  schemaName: string,
  fields: PilotRecordListField[],
  permissions: PilotRecordPermissions,
  schemaApiName?: string,
): PilotRecordListField[] {
  const fieldPerms = permissions.fieldsBySchemaId[schemaId];
  if (!fieldPerms) {
    // Schema unknown to the permissions map — expose nothing.
    return [];
  }

  return filterFieldsForPilotDisplay(schemaName, fields, schemaApiName).filter(
    (field) => fieldPerms[field.apiName]?.canRead !== false,
  );
}

export function applyPermissionsToRecordCard(
  card: PilotRecordCard,
  schema: CustomObjectSchemaListItem,
  capabilities: PermissionCapabilities,
): PilotRecordCard {
  return {
    ...card,
    customData: stripUnreadableCustomData(
      schema.id,
      schema.fields,
      card.customData,
      capabilities,
    ),
  };
}

export function applyPermissionsToListMeta(
  meta: PilotRecordListMeta,
  schemas: CustomObjectSchemaListItem[],
  capabilities: PermissionCapabilities,
): PilotRecordListMeta {
  const schemaById = new Map(schemas.map((s) => [s.id, s]));
  const permissions = buildPilotRecordPermissions(capabilities, schemas);

  const filterFields = (schemaId: string, schemaName: string, fields: PilotRecordListField[]) =>
    filterPilotRecordListFields(schemaId, schemaName, fields, permissions);

  const records = meta.records
    .filter((record) => {
      const schemaId = record.schemaId || meta.schemaId;
      return getEffectiveSchemaPermissions(permissions, schemaId).canView;
    })
    .map((record) => {
      const schemaId = record.schemaId || meta.schemaId;
      const schema = schemaById.get(schemaId);
      if (!schema) {
        return record;
      }
      return {
        ...record,
        customData: stripUnreadableCustomData(
          schema.id,
          schema.fields,
          record.customData,
          capabilities,
        ),
      };
    });

  const fields = meta.fields
    ? filterFields(meta.schemaId, meta.schemaName, meta.fields)
    : meta.fields;

  const fieldsBySchemaId = meta.fieldsBySchemaId
    ? Object.fromEntries(
        Object.entries(meta.fieldsBySchemaId).map(([schemaId, schemaFields]) => {
          const schema = schemaById.get(schemaId);
          const name = schema?.name ?? schemaId;
          return [schemaId, filterFields(schemaId, name, schemaFields)];
        }),
      )
    : meta.fieldsBySchemaId;

  return {
    ...meta,
    records,
    fields,
    fieldsBySchemaId,
    totalCount: records.length,
  };
}

export function assertCanViewSchema(
  capabilities: PermissionCapabilities,
  schemaId: string,
  locale: AppLocale = "en",
): string | null {
  if (!canViewSchema(capabilities, schemaId)) {
    return pilotPermissionDeniedView(locale);
  }
  return null;
}

export function assertCanCreateRecord(
  capabilities: PermissionCapabilities,
  schemaId: string,
  locale: AppLocale = "en",
): string | null {
  if (!canCreateRecord(capabilities, schemaId)) {
    return pilotPermissionDeniedCreate(locale);
  }
  return null;
}

export function assertCanUpdateRecord(
  capabilities: PermissionCapabilities,
  schemaId: string,
  locale: AppLocale = "en",
): string | null {
  if (!canUpdateRecord(capabilities, schemaId)) {
    return pilotPermissionDeniedUpdate(locale);
  }
  return null;
}

export function assertCanDeleteRecord(
  capabilities: PermissionCapabilities,
  schemaId: string,
  locale: AppLocale = "en",
): string | null {
  if (!canDeleteRecord(capabilities, schemaId)) {
    return pilotPermissionDeniedDelete(locale);
  }
  return null;
}
