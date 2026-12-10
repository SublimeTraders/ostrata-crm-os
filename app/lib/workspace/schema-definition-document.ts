import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";
import { parseSchemaDefinition } from "@/lib/workspace/schema-definition";
import { serializeSchemaField } from "@/lib/workspace/schema-field-builders";

export type SchemaDefinitionMeta = {
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  attachmentsEnabled: boolean;
};

export type ParsedSchemaDefinitionDocument = {
  fields: SchemaFieldDefinition[];
  meta: SchemaDefinitionMeta | null;
};

function parseMetaRecord(value: unknown): SchemaDefinitionMeta | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const record = value as Record<string, unknown>;
  const createdBy =
    typeof record.created_by === "string" && record.created_by.trim()
      ? record.created_by.trim()
      : null;
  const updatedBy =
    typeof record.updated_by === "string" && record.updated_by.trim()
      ? record.updated_by.trim()
      : createdBy;
  const createdAt =
    typeof record.created_at === "string" && record.created_at ? record.created_at : null;
  const updatedAt =
    typeof record.updated_at === "string" && record.updated_at ? record.updated_at : createdAt;
  const attachmentsEnabled =
    typeof record.attachments_enabled === "boolean" ? record.attachments_enabled : true;

  if (!createdBy && !updatedBy && !createdAt && !updatedAt && attachmentsEnabled === true) {
    return null;
  }

  return { createdBy, updatedBy, createdAt, updatedAt, attachmentsEnabled };
}

export function parseSchemaDefinitionDocument(
  value: unknown,
  options?: { objectName?: string; objectCreatedAt?: string; objectUpdatedAt?: string },
): ParsedSchemaDefinitionDocument {
  if (Array.isArray(value)) {
    return {
      fields: parseSchemaDefinition(value, options),
      meta: null,
    };
  }

  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (Array.isArray(record.fields)) {
      return {
        fields: parseSchemaDefinition(record.fields, options),
        meta: parseMetaRecord(record.meta),
      };
    }
  }

  return { fields: [], meta: null };
}

export function serializeSchemaDefinitionDocument(
  fields: SchemaFieldDefinition[],
  meta?: Partial<SchemaDefinitionMeta> | null,
): unknown {
  const hasMeta =
    meta != null &&
    (meta.createdBy != null ||
      meta.updatedBy != null ||
      meta.createdAt != null ||
      meta.updatedAt != null ||
      meta.attachmentsEnabled !== undefined);

  if (!hasMeta) {
    return fields.map(serializeSchemaField);
  }

  return {
    fields: fields.map(serializeSchemaField),
    meta: {
      ...(meta.createdBy != null ? { created_by: meta.createdBy } : {}),
      ...(meta.updatedBy != null ? { updated_by: meta.updatedBy } : {}),
      ...(meta.createdAt != null ? { created_at: meta.createdAt } : {}),
      ...(meta.updatedAt != null ? { updated_at: meta.updatedAt } : {}),
      ...(meta.attachmentsEnabled !== undefined
        ? { attachments_enabled: meta.attachmentsEnabled }
        : {}),
    },
  };
}

export function mergeSchemaDefinitionMeta(
  existing: SchemaDefinitionMeta | null,
  patch: Partial<SchemaDefinitionMeta>,
): SchemaDefinitionMeta {
  return {
    createdBy: patch.createdBy ?? existing?.createdBy ?? null,
    updatedBy: patch.updatedBy ?? existing?.updatedBy ?? null,
    createdAt: patch.createdAt ?? existing?.createdAt ?? null,
    updatedAt: patch.updatedAt ?? existing?.updatedAt ?? null,
    attachmentsEnabled: patch.attachmentsEnabled ?? existing?.attachmentsEnabled ?? true,
  };
}
