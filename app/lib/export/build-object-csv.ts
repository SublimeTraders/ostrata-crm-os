import { buildCsv } from "@/lib/workspace/workspace-logs-export";
import {
  ADDRESS_PART_KEYS,
  addressSubfieldKey,
  isAddressFieldType,
} from "@/lib/workspace/address-field";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";
import { sanitizeExportCellValue } from "@/lib/export/encode-export-text";

export type ExportRecordRow = {
  id: string;
  name: string;
  customData: Record<string, unknown>;
  createdAt: string | null;
  updatedAt: string | null;
  createdBy: string | null;
  updatedBy: string | null;
};

const SYSTEM_HEADERS = [
  "id",
  "name",
  "created_at",
  "updated_at",
  "created_by",
  "updated_by",
] as const;

export function buildExportColumnHeaders(schema: CustomObjectSchemaListItem): string[] {
  const fieldHeaders: string[] = [];
  for (const field of schema.fields) {
    if (isAddressFieldType(field.type)) {
      for (const part of ADDRESS_PART_KEYS) {
        fieldHeaders.push(addressSubfieldKey(field.apiName, part));
      }
      continue;
    }
    fieldHeaders.push(field.apiName);
  }
  return [...SYSTEM_HEADERS, ...fieldHeaders];
}

function formatPrimitive(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }
  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }
  if (typeof value === "string") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => formatPrimitive(item)).filter(Boolean).join("; ");
  }
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return "";
    }
  }
  return String(value);
}

function readFieldValue(
  field: SchemaFieldDefinition,
  customData: Record<string, unknown>,
): string {
  if (isAddressFieldType(field.type)) {
    const parts = ADDRESS_PART_KEYS.map((part) =>
      formatPrimitive(customData[addressSubfieldKey(field.apiName, part)]),
    );
    return parts.join("|");
  }

  const raw = customData[field.apiName];
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const record = raw as Record<string, unknown>;
    if ("id" in record && typeof record.id === "string") {
      return record.id;
    }
  }

  return formatPrimitive(raw);
}

export function buildObjectCsv(input: {
  schema: CustomObjectSchemaListItem;
  records: ExportRecordRow[];
  replaceCarriageReturns: boolean;
}): string {
  const headers = buildExportColumnHeaders(input.schema);
  const rows = input.records.map((record) => {
    const systemCells = [
      record.id,
      record.name,
      record.createdAt ?? "",
      record.updatedAt ?? "",
      record.createdBy ?? "",
      record.updatedBy ?? "",
    ];

    const fieldCells = input.schema.fields.flatMap((field) => {
      if (isAddressFieldType(field.type)) {
        return ADDRESS_PART_KEYS.map((part) =>
          sanitizeExportCellValue(
            formatPrimitive(record.customData[addressSubfieldKey(field.apiName, part)]),
            input.replaceCarriageReturns,
          ),
        );
      }
      return [
        sanitizeExportCellValue(
          readFieldValue(field, record.customData),
          input.replaceCarriageReturns,
        ),
      ];
    });

    return [...systemCells, ...fieldCells].map((cell) =>
      sanitizeExportCellValue(cell, input.replaceCarriageReturns),
    );
  });

  return buildCsv([...headers], rows);
}
