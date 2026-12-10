import { isQuoteComputedReadonlyField } from "@/lib/operations/quote-totals";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";

const LEGACY_ID_HEADER_RE =
  /(number|id|ref|code|case|quote|order|contract|ticket|sku)/i;

export function isImportMappableField(
  schemaName: string,
  field: SchemaFieldDefinition,
): boolean {
  if (field.type === "auto_number") {
    return false;
  }
  if (isQuoteComputedReadonlyField(schemaName, field.apiName)) {
    return false;
  }
  return true;
}

export function listImportMappableFields(
  schema: Pick<CustomObjectSchemaListItem, "name" | "fields">,
): SchemaFieldDefinition[] {
  return schema.fields.filter((field) => isImportMappableField(schema.name, field));
}

export function looksLikeLegacyIdColumn(header: string, sampleValues: string[]): boolean {
  if (LEGACY_ID_HEADER_RE.test(header)) {
    return true;
  }
  const samples = sampleValues.filter(Boolean).slice(0, 5);
  if (samples.length === 0) {
    return false;
  }
  return samples.every((value) => /^[A-Za-z]{2,5}-[\d]+$/.test(value.trim()) || /^\d{4,}$/.test(value.trim()));
}

export function autoNumberMappingWarning(input: {
  fileColumn: string;
  field: SchemaFieldDefinition;
  sampleValues: string[];
}): string | null {
  if (input.field.type !== "auto_number") {
    return null;
  }
  if (!looksLikeLegacyIdColumn(input.fileColumn, input.sampleValues)) {
    return null;
  }
  return `${input.field.name} is auto-generated in OSTRATA. Map "${input.fileColumn}" to a text field if you need to keep legacy values.`;
}
