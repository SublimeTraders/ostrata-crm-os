import { filterFieldsForLayoutDisplay } from "@/lib/workspace/layout-field-visibility";
import { filterFieldsForPilotDisplay } from "@/lib/operations/record-display";
import { isImportMappableField } from "@/lib/import/import-field-rules";
import { isAddressFieldType } from "@/lib/workspace/address-field";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";
import { fieldTypeLabel } from "@/lib/workspace/field-types";

const WEBHOOK_MATCH_FIELD_TYPES = new Set([
  "text_short",
  "text_long",
  "email",
  "phone",
  "url",
  "number",
  "percent",
  "select",
  "date",
  "datetime",
  "currency",
  "country",
  "lookup",
]);

function normalizeFieldType(type: string): string {
  if (type.startsWith("select:")) {
    return "select";
  }
  return type;
}

function isWebhookMappableField(
  schemaName: string,
  field: SchemaFieldDefinition,
): boolean {
  if (!isImportMappableField(schemaName, field)) {
    return false;
  }
  if (isAddressFieldType(field.type)) {
    return false;
  }
  return true;
}

export function listWebhookMappableFields(
  schema: Pick<CustomObjectSchemaListItem, "name" | "apiName" | "fields">,
): SchemaFieldDefinition[] {
  const mappable = schema.fields.filter((field) =>
    isWebhookMappableField(schema.name, field),
  );

  const visibleApiNames = new Set(
    filterFieldsForLayoutDisplay(
      filterFieldsForPilotDisplay(
        schema.name,
        mappable.map((field) => ({
          apiName: field.apiName,
          name: field.name,
          type: field.type,
        })),
        schema.apiName,
      ),
      schema.fields,
    ).map((field) => field.apiName),
  );

  return mappable.filter((field) => visibleApiNames.has(field.apiName));
}

export function listWebhookMatchFields(
  schema: Pick<CustomObjectSchemaListItem, "name" | "apiName" | "fields">,
): SchemaFieldDefinition[] {
  return listWebhookMappableFields(schema).filter((field) =>
    WEBHOOK_MATCH_FIELD_TYPES.has(normalizeFieldType(field.type)),
  );
}

export function webhookFieldOptionLabel(field: SchemaFieldDefinition): string {
  const typeLabel = fieldTypeLabel(field.type);
  return `${field.name} · ${typeLabel}`;
}
