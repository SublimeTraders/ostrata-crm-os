import {
  formatCheckboxDisplay,
  isCheckboxFieldType,
} from "@/lib/workspace/checkbox-field";
import {
  ADDRESS_PART_KEYS,
  addressSubfieldKey,
  isAddressFieldType,
} from "@/lib/workspace/address-field";
import { formatCurrencyAmount, isCurrencyFieldType } from "@/lib/workspace/currency-field";
import { formatPercentAmount, isPercentFieldType } from "@/lib/workspace/percent-field";
import {
  applyComputedQuoteLineTotal,
  ensureQuoteComputedPilotFields,
  isQuoteItemsSchemaName,
} from "@/lib/operations/quote-totals";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";

import { CONTACTS_REMOVED_FIELD_API_NAMES } from "@/lib/workspace/contacts-schema";

import {
  looksLikeEmailValue,
  looksLikeUrlValue,
  shouldHydrateRecordNameIntoFieldValues,
} from "@/lib/operations/field-values";
import type { AppLocale } from "@/i18n/config";
import { formatRelativeTimeFromIso } from "@/lib/format/relative-time";
import {
  formatFieldDateForDisplay,
  formatFieldDateTimeForDisplay,
} from "@/lib/format/field-datetime";
import { applyEventDateTimeDefaults } from "@/lib/operations/resolve-relative-datetime";
import { normalizePilotRecordValuesForDisplay } from "@/lib/operations/normalize-pilot-record-values";
import {
  EVENT_END_DATETIME_FIELD,
  EVENT_START_DATETIME_FIELD,
  EVENTS_OBJECT_NAME,
  EVENTS_PILOT_HIDDEN_FIELD_API_NAMES,
} from "@/lib/workspace/events-schema";
import { buildPilotRecordSystemFields } from "@/lib/operations/pilot-record-system-fields";
import { filterFieldsForLayoutDisplay } from "@/lib/workspace/layout-field-visibility";
import { aiFieldStorageKeys, isAiFieldType } from "@/lib/workspace/ai-field";
import { REMINDER_SENT_AT_FIELD_API_NAME } from "@/lib/workspace/users-schema";

import type {
  PilotRecordCard,
  PilotRecordCreatedMeta,
  PilotRecordListField,
  PilotRecordListMeta,
} from "./types";

const NAME_FIELD_API_NAMES = new Set(["name", "title", "first_name", "last_name"]);

const CONTACTS_HIDDEN_FIELD_API_NAMES = new Set<string>(CONTACTS_REMOVED_FIELD_API_NAMES);

function normalizeSchemaName(schemaName: string): string {
  return schemaName.trim().toLowerCase();
}

function foldAccents(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "");
}

function isSchemaApiOrName(
  schemaName: string,
  candidates: readonly string[],
  schemaApiName?: string,
): boolean {
  const api = schemaApiName?.trim().toLowerCase() ?? "";
  if (api && candidates.includes(api)) {
    return true;
  }
  const normalized = normalizeSchemaName(schemaName);
  const folded = foldAccents(normalized);
  return candidates.some((candidate) => candidate === normalized || candidate === folded);
}

/** Hide legacy/wrong fields when rendering Pilot record UI. */
export function filterFieldsForPilotDisplay(
  schemaName: string,
  fields: PilotRecordListField[],
  schemaApiName?: string,
): PilotRecordListField[] {
  let next = fields;
  if (isSchemaApiOrName(schemaName, ["contacts"], schemaApiName)) {
    next = next.filter((field) => !CONTACTS_HIDDEN_FIELD_API_NAMES.has(field.apiName));
  }
  if (
    isSchemaApiOrName(
      schemaName,
      [normalizeSchemaName(EVENTS_OBJECT_NAME), "events"],
      schemaApiName,
    )
  ) {
    next = next.filter((field) => !EVENTS_PILOT_HIDDEN_FIELD_API_NAMES.has(field.apiName));
  }
  if (isSchemaApiOrName(schemaName, ["tasks", "taches"], schemaApiName)) {
    next = next.filter((field) => field.apiName !== REMINDER_SENT_AT_FIELD_API_NAME);
  }
  return next;
}

/** Values for inline edit — merges record name into primary name/title field. */
export function buildInitialRecordValues(
  record: Pick<PilotRecordCard, "name" | "customData">,
  fields: PilotRecordListField[],
  schemaName?: string,
): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [key, value] of Object.entries(record.customData)) {
    if (key.endsWith("__display") || key.endsWith("__schema_id")) {
      continue;
    }
    values[key] = stringifyFieldValue(value);
  }

  for (const field of fields) {
    if (field.type !== "lookup" || !field.lookup) {
      continue;
    }
    const display = getLookupDisplayName(record.customData, field.apiName);
    if (display) {
      values[lookupDisplayKey(field.apiName)] = display;
    }
    const targetSchemaId = getLookupTargetSchemaId(
      record.customData,
      field.apiName,
      field.lookup.targetSchemaId,
    );
    if (targetSchemaId) {
      values[lookupSchemaIdKey(field.apiName)] = targetSchemaId;
    }
  }

  const objectType = schemaName?.trim().toLowerCase();
  const hydrateName = shouldHydrateRecordNameIntoFieldValues(record.name, schemaName);

  if (hydrateName) {
    for (const field of fields) {
      if (
        (field.apiName === "name" || field.apiName === "title") &&
        !values[field.apiName]
      ) {
        // Contacts.title is job title — never copy the record display name into it.
        if (objectType === "contacts" && field.apiName === "title") {
          continue;
        }
        values[field.apiName] = record.name;
      }
    }

    if (objectType === "contacts" && !values.first_name && !values.last_name) {
      const display = record.name.trim();
      if (!looksLikeEmailValue(display) && !looksLikeUrlValue(display)) {
        const parts = display.split(/\s+/);
        if (parts.length >= 2) {
          values.last_name = parts.pop() ?? "";
          values.first_name = parts.join(" ");
        } else if (parts.length === 1) {
          values.first_name = parts[0] ?? "";
        }
      }
    }
  }

  let prepared = values;
  if (schemaName === EVENTS_OBJECT_NAME) {
    const start = prepared[EVENT_START_DATETIME_FIELD]?.trim();
    const end = prepared[EVENT_END_DATETIME_FIELD]?.trim();
    if (start && !end) {
      prepared = applyEventDateTimeDefaults(prepared);
    }
  }

  const normalized = normalizePilotRecordValuesForDisplay(fields, prepared);
  if (schemaName && isQuoteItemsSchemaName(schemaName)) {
    return applyComputedQuoteLineTotal(normalized);
  }
  return normalized;
}

/** @deprecated Use getSelectOptionLabels with field metadata. */
export function parseSelectFieldOptions(type: string): string[] {
  if (!type.startsWith("select:")) return [];
  return type
    .slice("select:".length)
    .split("·")
    .map((option) => option.trim())
    .filter(Boolean);
}

export function getSelectLabelsForPilotField(
  field: Pick<PilotRecordListField, "type" | "selectOptions">,
): string[] {
  if (field.selectOptions?.length) {
    return field.selectOptions.map((option) => option.label);
  }
  return parseSelectFieldOptions(field.type);
}

export function stringifyFieldValue(value: unknown): string {
  if (value === undefined || value === null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return "";
}

export function formatFieldValueForDisplay(
  field: Pick<SchemaFieldDefinition, "type" | "currencyCode" | "currencyDecimals">,
  value: unknown,
  workspaceDefaultCurrency?: string,
  locale: AppLocale = "en",
): string {
  const raw = stringifyFieldValue(value);
  if (!raw) {
    return "";
  }
  if (isCurrencyFieldType(field.type)) {
    return formatCurrencyAmount(raw, {
      currencyCode: field.currencyCode,
      currencyDecimals: field.currencyDecimals,
      workspaceDefaultCurrency,
    });
  }
  if (isCheckboxFieldType(field.type)) {
    return formatCheckboxDisplay(value);
  }
  if (isPercentFieldType(field.type)) {
    return formatPercentAmount(raw);
  }
  if (field.type === "date") {
    return formatFieldDateForDisplay(raw, locale);
  }
  if (field.type === "datetime") {
    return formatFieldDateTimeForDisplay(raw, locale);
  }
  return raw;
}

export function lookupDisplayKey(apiName: string): string {
  return `${apiName}__display`;
}

export function lookupSchemaIdKey(apiName: string): string {
  return `${apiName}__schema_id`;
}

export function getLookupDisplayName(
  customData: Record<string, unknown>,
  apiName: string,
): string {
  return stringifyFieldValue(customData[lookupDisplayKey(apiName)]);
}

export function getLookupTargetSchemaId(
  customData: Record<string, unknown>,
  apiName: string,
  fallback?: string,
): string | undefined {
  const fromData = stringifyFieldValue(customData[lookupSchemaIdKey(apiName)]);
  return fromData || fallback;
}

export function formatRecordRelativeTime(
  iso: string | null,
  locale: AppLocale = "en",
): string {
  return formatRelativeTimeFromIso(iso, locale);
}

function isNameField(field: SchemaFieldDefinition): boolean {
  if (field.apiName === "first_name" || field.apiName === "last_name") {
    return false;
  }
  return NAME_FIELD_API_NAMES.has(field.apiName);
}

function pickBadgeField(
  schemaName: string,
  fields: SchemaFieldDefinition[],
): SchemaFieldDefinition | undefined {
  const objectType = normalizeSchemaName(schemaName);

  if (objectType === "contacts") {
    return fields.find((field) => field.apiName === "email");
  }

  if (objectType === "deals") {
    return fields.find((field) => field.apiName === "stage");
  }

  if (objectType === "tasks") {
    return (
      fields.find((field) => field.apiName === "status") ??
      fields.find((field) => field.apiName === "priority")
    );
  }

  return (
    fields.find((field) => field.apiName === "status") ??
    fields.find((field) => field.apiName === "priority") ??
    fields.find((field) => field.apiName === "stage")
  );
}

function pickMetaFields(
  schemaName: string,
  fields: SchemaFieldDefinition[],
  customData: Record<string, unknown>,
  badgeField?: SchemaFieldDefinition,
): SchemaFieldDefinition[] {
  const meta: SchemaFieldDefinition[] = [];
  const objectType = normalizeSchemaName(schemaName);

  for (const field of fields) {
    if (isNameField(field)) continue;
    if (objectType === "contacts" && CONTACTS_HIDDEN_FIELD_API_NAMES.has(field.apiName)) {
      continue;
    }
    if (badgeField && field.apiName === badgeField.apiName) continue;
    const value =
      field.type === "lookup"
        ? getLookupDisplayName(customData, field.apiName)
        : stringifyFieldValue(customData[field.apiName]);
    if (!value) continue;
    meta.push(field);
    if (meta.length >= 2) break;
  }

  return meta;
}

export function buildRecordCardDisplayFromFields(
  schemaName: string,
  fields: Pick<
    SchemaFieldDefinition,
    "apiName" | "name" | "type" | "currencyCode" | "currencyDecimals"
  >[],
  record: Pick<PilotRecordListItem, "name" | "customData" | "updatedAt">,
  workspaceDefaultCurrency?: string,
): Pick<PilotRecordCard, "metaLine" | "badge" | "relativeTime"> {
  const schemaFields = fields as SchemaFieldDefinition[];
  const badgeField = pickBadgeField(schemaName, schemaFields);
  const metaFields = pickMetaFields(schemaName, schemaFields, record.customData, badgeField);

  const metaLine = metaFields
    .map((field) => {
      if (field.type === "lookup") {
        return getLookupDisplayName(record.customData, field.apiName);
      }
      return formatFieldValueForDisplay(
        field,
        record.customData[field.apiName],
        workspaceDefaultCurrency,
      );
    })
    .filter(Boolean)
    .join(" · ");

  const badge = badgeField
    ? stringifyFieldValue(record.customData[badgeField.apiName])
    : undefined;

  return {
    metaLine: metaLine || undefined,
    badge: badge || undefined,
    relativeTime: formatRecordRelativeTime(record.updatedAt),
  };
}

export function buildRecordCardDisplay(
  schema: CustomObjectSchemaListItem,
  record: Pick<PilotRecordListItem, "name" | "customData" | "updatedAt">,
  workspaceDefaultCurrency?: string,
): Pick<PilotRecordCard, "metaLine" | "badge" | "relativeTime"> {
  return buildRecordCardDisplayFromFields(
    schema.name,
    schema.fields,
    record,
    workspaceDefaultCurrency,
  );
}

export function serializeRecordForMeta(
  schema: CustomObjectSchemaListItem,
  record: PilotRecordListItem,
  workspaceDefaultCurrency?: string,
): PilotRecordCard {
  const customData: Record<string, string> = {};
  for (const field of schema.fields) {
    if (isAiFieldType(field.type)) {
      for (const key of aiFieldStorageKeys(field.apiName, field.type)) {
        const partValue = stringifyFieldValue(record.customData[key]);
        if (partValue !== "") {
          customData[key] = partValue;
        }
      }
      continue;
    }

    if (isAddressFieldType(field.type)) {
      for (const part of ADDRESS_PART_KEYS) {
        const subKey = addressSubfieldKey(field.apiName, part);
        const partValue = stringifyFieldValue(record.customData[subKey]);
        if (partValue) {
          customData[subKey] = partValue;
        }
      }
      continue;
    }

    const value =
      field.type === "lookup"
        ? stringifyFieldValue(record.customData[field.apiName])
        : stringifyFieldValue(record.customData[field.apiName]);
    if (value) {
      customData[field.apiName] = value;
    }
    if (field.type === "lookup") {
      const display = getLookupDisplayName(record.customData, field.apiName);
      if (display) {
        customData[lookupDisplayKey(field.apiName)] = display;
      }
      const targetSchemaId = getLookupTargetSchemaId(
        record.customData,
        field.apiName,
        field.lookup?.targetSchemaId,
      );
      if (targetSchemaId) {
        customData[lookupSchemaIdKey(field.apiName)] = targetSchemaId;
      }
    }
  }

  return {
    id: record.id,
    name: record.name,
    customData,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    createdByLabel: record.createdByLabel,
    updatedByLabel: record.updatedByLabel,
    systemFields: buildPilotRecordSystemFields(record),
    ...buildRecordCardDisplay(schema, record, workspaceDefaultCurrency),
  };
}

export function serializeSchemaFieldsForMeta(
  schema: CustomObjectSchemaListItem,
): PilotRecordListField[] {
  const fields = schema.fields.map((field) => ({
    apiName: field.apiName,
    name: field.name,
    type: field.type,
    required: field.required,
    selectOptions: field.selectOptions,
    currencyCode: field.currencyCode,
    currencyDecimals: field.currencyDecimals,
    lookup: field.lookup,
    createdBy: field.createdBy,
  }));

  return ensureQuoteComputedPilotFields(
    schema.name,
    filterFieldsForLayoutDisplay(
      filterFieldsForPilotDisplay(schema.name, fields, schema.apiName),
      schema.fields,
    ),
  );
}

export function buildRecordCreatedEditMeta(
  schema: CustomObjectSchemaListItem,
  record: PilotRecordListItem,
  workspaceDefaultCurrency?: string,
): PilotRecordCreatedMeta {
  const fields = serializeSchemaFieldsForMeta(schema);
  const card = serializeRecordForMeta(schema, record, workspaceDefaultCurrency);

  return {
    type: "record_created",
    schemaId: schema.id,
    schemaName: schema.name,
    recordId: record.id,
    recordName: record.name,
    fields,
    records: [card],
  };
}

export type PilotCrossSchemaHit = {
  schema: CustomObjectSchemaListItem;
  record: PilotRecordListItem;
};

export function buildRecordListMeta(
  schema: CustomObjectSchemaListItem,
  records: PilotRecordListItem[],
  options?: {
    limit?: number;
    workspaceDefaultCurrency?: string;
    hasMore?: boolean;
    truncated?: boolean;
    totalCount?: number;
  },
): PilotRecordListMeta {
  const limit = options?.limit ?? 25;
  const workspaceDefaultCurrency = options?.workspaceDefaultCurrency;
  const fields = serializeSchemaFieldsForMeta(schema);

  return {
    type: "record_list",
    schemaId: schema.id,
    schemaName: schema.name,
    multiSchema: false,
    totalCount: options?.totalCount ?? records.length,
    hasMore: options?.hasMore ?? records.length >= limit,
    ...(options?.truncated ? { truncated: true } : {}),
    fields,
    records: records.map((record) => ({
      ...serializeRecordForMeta(schema, record, workspaceDefaultCurrency),
      schemaId: schema.id,
      schemaName: schema.name,
    })),
  };
}

export function buildCombinedRecordListMeta(
  schemas: CustomObjectSchemaListItem[],
  hits: PilotCrossSchemaHit[],
  options?: { hasMore?: boolean; workspaceDefaultCurrency?: string },
): PilotRecordListMeta {
  const workspaceDefaultCurrency = options?.workspaceDefaultCurrency;
  const fieldsBySchemaId: Record<string, PilotRecordListField[]> = {};
  for (const schema of schemas) {
    fieldsBySchemaId[schema.id] = serializeSchemaFieldsForMeta(schema);
  }

  return {
    type: "record_list",
    schemaId: "",
    schemaName: "Search results",
    multiSchema: true,
    totalCount: hits.length,
    hasMore: options?.hasMore ?? false,
    fields: [],
    fieldsBySchemaId,
    records: hits.map(({ schema, record }) => ({
      ...serializeRecordForMeta(schema, record, workspaceDefaultCurrency),
      schemaId: schema.id,
      schemaName: schema.name,
    })),
  };
}
