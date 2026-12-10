import type { PilotDriveListFile } from "@/lib/operations/types";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import {
  DEFAULT_OBJECT_SCHEMAS,
  type DefaultObjectSchemaTemplate,
} from "@/lib/workspace/default-object-schemas";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";
import { toApiName } from "@/lib/workspace/api-name";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";

export const TEST_FIELD_META = {
  maxLength: null,
  createdBy: "system",
  updatedBy: "system",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
} as const;

export function makeTestSchemaField(
  partial: Pick<SchemaFieldDefinition, "name" | "apiName" | "type"> &
    Partial<Omit<SchemaFieldDefinition, "name" | "apiName" | "type">>,
): SchemaFieldDefinition {
  return {
    required: false,
    ...TEST_FIELD_META,
    ...partial,
  };
}

export function makeTestCustomObjectSchema(
  partial: Pick<CustomObjectSchemaListItem, "id" | "name" | "apiName"> &
    Partial<Omit<CustomObjectSchemaListItem, "id" | "name" | "apiName">>,
): CustomObjectSchemaListItem {
  return {
    fields: [],
    createdBy: null,
    updatedBy: null,
    createdAt: null,
    updatedAt: null,
    isDefault: true,
    attachmentsEnabled: false,
    ...partial,
  };
}

export function fieldsFromDefaultTemplate(
  template: DefaultObjectSchemaTemplate,
): SchemaFieldDefinition[] {
  return template.fields.map((field) =>
    makeTestSchemaField({
      name: field.name,
      apiName: field.apiName ?? toApiName(field.name),
      type: field.type,
      required: field.required,
      ...(field.selectOptions ? { selectOptions: [...field.selectOptions] } : {}),
      ...(field.currencyCode ? { currencyCode: field.currencyCode } : {}),
      ...(field.currencyDecimals !== undefined
        ? { currencyDecimals: field.currencyDecimals }
        : {}),
    }),
  );
}

export function makeTestSchemaFromDefaults(
  templateName: string,
  id?: string,
): CustomObjectSchemaListItem {
  const template = DEFAULT_OBJECT_SCHEMAS.find((schema) => schema.name === templateName);
  if (!template) {
    throw new Error(`Unknown default schema template: ${templateName}`);
  }
  return makeTestCustomObjectSchema({
    id: id ?? toApiName(template.name),
    name: template.name,
    apiName: toApiName(template.name),
    fields: fieldsFromDefaultTemplate(template),
  });
}

export function makeTestSchemasFromDefaults(): CustomObjectSchemaListItem[] {
  return DEFAULT_OBJECT_SCHEMAS.map((template, index) =>
    makeTestCustomObjectSchema({
      id: `s-${index}`,
      name: template.name,
      apiName: toApiName(template.name),
      fields: fieldsFromDefaultTemplate(template),
    }),
  );
}

export function makeTestPilotRecordListItem(
  partial: Pick<PilotRecordListItem, "id" | "name"> &
    Partial<Omit<PilotRecordListItem, "id" | "name">>,
): PilotRecordListItem {
  return {
    customData: {},
    createdAt: null,
    updatedAt: null,
    createdBy: null,
    updatedBy: null,
    ...partial,
  };
}

export function makeTestPilotDriveListFile(
  partial: Pick<PilotDriveListFile, "id" | "name" | "mimeType"> &
    Partial<Omit<PilotDriveListFile, "id" | "name" | "mimeType">>,
): PilotDriveListFile {
  return {
    modifiedTime: null,
    webViewLink: null,
    excerpt: null,
    ...partial,
  };
}
