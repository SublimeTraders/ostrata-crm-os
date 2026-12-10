import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";

export function parseHiddenFromLayoutFromRecord(
  record: Record<string, unknown>,
  required: boolean,
): boolean {
  if (required) {
    return false;
  }
  return record.hidden_from_layout === true;
}

export function isFieldHiddenFromLayout(
  field: Pick<SchemaFieldDefinition, "hiddenFromLayout" | "required">,
): boolean {
  if (field.required) {
    return false;
  }
  return field.hiddenFromLayout === true;
}

export function canHideFieldFromLayout(
  field: Pick<SchemaFieldDefinition, "required">,
): boolean {
  return !field.required;
}

export function normalizeSchemaFieldLayoutVisibility(
  field: SchemaFieldDefinition,
): SchemaFieldDefinition {
  if (!field.hiddenFromLayout) {
    return field;
  }
  if (field.required) {
    const next = { ...field };
    delete next.hiddenFromLayout;
    return next;
  }
  return field;
}

export function filterSchemaFieldsForLayoutDisplay(
  fields: SchemaFieldDefinition[],
): SchemaFieldDefinition[] {
  return fields.filter((field) => !isFieldHiddenFromLayout(field));
}

export function filterFieldsForLayoutDisplay<T extends { apiName: string }>(
  fields: T[],
  schemaFields: Pick<SchemaFieldDefinition, "apiName" | "hiddenFromLayout" | "required">[],
): T[] {
  const hiddenApiNames = new Set(
    schemaFields.filter(isFieldHiddenFromLayout).map((field) => field.apiName),
  );
  if (hiddenApiNames.size === 0) {
    return fields;
  }
  return fields.filter((field) => !hiddenApiNames.has(field.apiName));
}
