import type { SupabaseClient } from "@supabase/supabase-js";

import {
  applyPilotRecordFilters,
  type ListPilotRecordsQueryFilters,
} from "@/lib/operations/pilot-record-filters";
import { RECORD_LIST_LIMITS } from "@/lib/operations/pilot-search-config";
import {
  lookupDisplayKey,
  lookupSchemaIdKey,
} from "@/lib/operations/record-display";
import { deriveRecordName, getMissingRequiredFields, getPrimaryNameField, formatMissingRequiredFieldLabels } from "@/lib/operations/field-values";
import { normalizePilotRecordValuesForSave } from "@/lib/operations/normalize-pilot-record-values";
import { getResolvedMemberTimezone } from "@/lib/workspace/member-timezone";
import {
  CONTACT_EMAIL_FIELD_API,
  CONTACTS_OBJECT_NAME,
  COMPANIES_SIREN_FIELD_API,
} from "@/lib/workspace/contacts-schema";
import {
  normalizeAutoNumberFormat,
  normalizeAutoNumberStart,
  renderAutoNumberValue,
} from "@/lib/workspace/auto-number-field";
import {
  formatPilotRecordSaveError,
  PILOT_RECORD_SAVE_ERROR_CODES,
} from "@/lib/operations/pilot-record-save-errors";
import { reminderEnabledMissingAt } from "@/lib/operations/task-reminder-fields";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { WebhookEventSource } from "@/lib/workspace/webhook-types";
import { stripAiFieldValuesFromSave, isAiFieldType } from "@/lib/workspace/ai-field";
import {
  ASSIGNEE_FIELD_API_NAME,
  findUsersSchemaId,
  isMemberAssignmentFieldApiName,
  isUsersSchema,
  OWNER_FIELD_API_NAME,
  REMINDER_AT_FIELD_API_NAME,
  REMINDER_SENT_AT_FIELD_API_NAME,
  SET_REMINDER_FIELD_API_NAME,
} from "@/lib/workspace/users-schema";
import { resolveWorkspaceUserDisplayName } from "@/lib/workspace/user-lookup";
import { targetIsUsersLookup } from "@/lib/workspace/lookup-view-permission";

async function ensureDefaultUserLookupsOnCreate(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    userId: string;
    schema: CustomObjectSchemaListItem;
    values: Record<string, string>;
    allSchemas?: CustomObjectSchemaListItem[];
  },
): Promise<Record<string, string> | { error: string }> {
  if (isUsersSchema(input.schema)) {
    return { error: "Users records are managed from Members and cannot be created here." };
  }

  const values = { ...input.values };
  const usersSchemaId =
    findUsersSchemaId(input.allSchemas ?? [input.schema]) ??
    input.schema.fields.find((f) => f.apiName === OWNER_FIELD_API_NAME)?.lookup
      ?.targetSchemaId ??
    null;

  const hasOwnerField = input.schema.fields.some((f) => f.apiName === OWNER_FIELD_API_NAME);
  if (hasOwnerField && !values[OWNER_FIELD_API_NAME]?.trim()) {
    const display = await resolveWorkspaceUserDisplayName(
      supabase,
      input.organizationId,
      input.userId,
    );
    values[OWNER_FIELD_API_NAME] = input.userId;
    values[lookupDisplayKey(OWNER_FIELD_API_NAME)] = display;
    if (usersSchemaId) {
      values[`${OWNER_FIELD_API_NAME}__schema_id`] = usersSchemaId;
    }
  }

  if (hasOwnerField && !values[OWNER_FIELD_API_NAME]?.trim()) {
    return { error: "Owner is required." };
  }

  const hasAssignee = input.schema.fields.some((f) => f.apiName === ASSIGNEE_FIELD_API_NAME);
  if (hasAssignee && !values[ASSIGNEE_FIELD_API_NAME]?.trim()) {
    const display = await resolveWorkspaceUserDisplayName(
      supabase,
      input.organizationId,
      input.userId,
    );
    values[ASSIGNEE_FIELD_API_NAME] = input.userId;
    values[lookupDisplayKey(ASSIGNEE_FIELD_API_NAME)] = display;
    if (usersSchemaId) {
      values[`${ASSIGNEE_FIELD_API_NAME}__schema_id`] = usersSchemaId;
    }
  }

  if (hasAssignee && !values[ASSIGNEE_FIELD_API_NAME]?.trim()) {
    return { error: "Assignee is required." };
  }

  return values;
}

export type PilotRecordWebhookContext = {
  source: WebhookEventSource;
  actorUserId?: string | null;
  skipWebhook?: boolean;
  skipAiFields?: boolean;
};

async function maybeEmitRecordWebhook(input: {
  organizationId: string;
  schema: CustomObjectSchemaListItem;
  recordId: string;
  action: "created" | "updated" | "deleted";
  webhookContext?: PilotRecordWebhookContext;
  fallbackUserId?: string;
}): Promise<void> {
  if (input.webhookContext?.skipWebhook) {
    return;
  }

  const { emitRecordWebhook } = await import("@/lib/workspace/emit-record-webhook");
  void emitRecordWebhook({
    organizationId: input.organizationId,
    schema: input.schema,
    recordId: input.recordId,
    action: input.action,
    actorUserId: input.webhookContext?.actorUserId ?? input.fallbackUserId ?? null,
    source: input.webhookContext?.source ?? "operations",
  });
}

import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";
import { listCustomObjectSchemasEnsuringDefaults } from "@/lib/workspace/custom-object-schemas";
import {
  applyLookupValuesToCustomData,
  isLookupField,
  loadLookupValuesForRecords,
  mergeLookupValuesForLinkSync,
  syncLookupLinksForRecord,
  validateLookupLinkTargets,
} from "@/lib/workspace/object-links";
import {
  resolveQuoteAddressFromDeal,
  resolveQuoteFieldsFromCompany,
  resolveQuoteFieldsFromContact,
} from "@/lib/operations/quote-address-from-company";
import {
  isLineItemSchemaName,
} from "@/lib/operations/quote-item-from-product";
import { resolveLineItemUnitPriceFromProduct } from "@/lib/operations/resolve-line-item-unit-price-from-product";
import {
  applyComputedQuoteLineTotal,
  isQuoteItemsSchemaName,
  isQuotesSchemaName,
  lineTotalAmountFromCustomData,
  QUOTE_ITEM_LINE_TOTAL_FIELD,
  QUOTE_ITEM_QUOTE_FIELD,
  QUOTE_TOTAL_FIELD,
} from "@/lib/operations/quote-totals";
import { listRelatedRecords } from "@/lib/workspace/related-records";
import { DEFAULT_CURRENCY_DECIMALS } from "@/lib/workspace/currency-field";
import {
  ADDRESS_PART_KEYS,
  addressSubfieldKey,
  isAddressFieldType,
} from "@/lib/workspace/address-field";
import { resolveAuthorEmails } from "@/lib/workspace/resolve-author-emails";

export type PilotRecordListItem = {
  id: string;
  name: string;
  customData: Record<string, unknown>;
  createdAt: string | null;
  updatedAt: string | null;
  createdBy: string | null;
  updatedBy: string | null;
  createdByLabel?: string;
  updatedByLabel?: string;
};

type RecordAuthorRow = {
  user_id: string;
  first_name: string | null;
  last_name: string | null;
  username: string | null;
};

function memberDisplayName(
  row: RecordAuthorRow,
  emailByUserId: Map<string, string>,
): string {
  const full = [row.first_name, row.last_name].filter(Boolean).join(" ").trim();
  if (full) {
    return full;
  }
  if (row.username?.trim()) {
    return row.username.trim();
  }
  return emailByUserId.get(row.user_id) ?? "Unknown user";
}

async function enrichPilotRecordsWithAuthorLabels(
  supabase: SupabaseClient,
  organizationId: string,
  records: PilotRecordListItem[],
): Promise<PilotRecordListItem[]> {
  if (records.length === 0) {
    return records;
  }

  const userIds = new Set<string>();
  for (const record of records) {
    if (record.createdBy) {
      userIds.add(record.createdBy);
    }
    if (record.updatedBy) {
      userIds.add(record.updatedBy);
    }
  }

  if (userIds.size === 0) {
    return records;
  }

  const { data: members, error } = await supabase
    .from("organization_members")
    .select("user_id, first_name, last_name, username")
    .eq("organization_id", organizationId)
    .in("user_id", [...userIds]);

  if (error) {
    console.error("[pilot-records] enrich author labels", error);
  }

  const memberByUserId = new Map(
    ((members ?? []) as RecordAuthorRow[]).map((row) => [row.user_id, row]),
  );
  const emailByUserId = await resolveAuthorEmails([...userIds]);

  return records.map((record) => {
    const createdMember = record.createdBy
      ? memberByUserId.get(record.createdBy)
      : undefined;
    const updatedMember = record.updatedBy
      ? memberByUserId.get(record.updatedBy)
      : undefined;

    return {
      ...record,
      createdByLabel: record.createdBy
        ? createdMember
          ? memberDisplayName(createdMember, emailByUserId)
          : emailByUserId.get(record.createdBy) ?? "Unknown user"
        : undefined,
      updatedByLabel: record.updatedBy
        ? updatedMember
          ? memberDisplayName(updatedMember, emailByUserId)
          : emailByUserId.get(record.updatedBy) ?? "Unknown user"
        : undefined,
    };
  });
}

function mapPilotRecordRow(
  row: {
    id: string;
    name: string;
    custom_data: unknown;
    created_at: string | null;
    updated_at: string | null;
    created_by: string | null;
    updated_by: string | null;
  },
  customData: Record<string, unknown>,
): PilotRecordListItem {
  return {
    id: row.id,
    name: row.name,
    customData,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    createdBy: row.created_by,
    updatedBy: row.updated_by,
  };
}

export type EventCalendarSyncSummary = {
  meetingLink: string | null;
  calendarHtmlLink: string | null;
  attendeeEmail: string | null;
};

export type CreatePilotRecordResult =
  | {
      ok: true;
      recordId: string;
      recordName: string;
      record: PilotRecordListItem;
      eventCalendarSync?: EventCalendarSyncSummary;
      eventCalendarSyncWarning?: string;
    }
  | { ok: false; error: string };

export type ListPilotRecordsResult =
  | {
      ok: true;
      records: PilotRecordListItem[];
      hasMore?: boolean;
      /** True when in-memory filter scanned the fetch cap — more matching rows may exist. */
      truncated?: boolean;
    }
  | { ok: false; error: string };

/** Columns that map to real `custom_records` fields (safe for SQL ORDER BY). */
export type PilotRecordDbSortColumn = "name" | "created_at" | "updated_at";

export type ListPilotRecordsOrderBy = {
  column: PilotRecordDbSortColumn;
  ascending?: boolean;
};

export type UpdatePilotRecordResult =
  | {
      ok: true;
      record: PilotRecordListItem;
      eventCalendarSync?: EventCalendarSyncSummary;
      eventCalendarSyncWarning?: string;
    }
  | { ok: false; error: string; notFound?: boolean };

export type DeletePilotRecordResult = { ok: true } | { ok: false; error: string };

async function deleteObjectLinksForRecord(
  supabase: SupabaseClient,
  organizationId: string,
  recordId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error: fromError } = await supabase
    .from("object_links")
    .delete()
    .eq("org_id", organizationId)
    .eq("from_record_id", recordId);

  if (fromError) {
    console.error("[pilot-records] deleteObjectLinks from", fromError);
    return { ok: false, error: fromError.message };
  }

  const { error: toError } = await supabase
    .from("object_links")
    .delete()
    .eq("org_id", organizationId)
    .eq("to_record_id", recordId);

  if (toError) {
    console.error("[pilot-records] deleteObjectLinks to", toError);
    return { ok: false, error: toError.message };
  }

  return { ok: true };
}

export async function deletePilotRecord(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    schemaId: string;
    recordId: string;
    schema?: CustomObjectSchemaListItem;
    webhookContext?: PilotRecordWebhookContext;
    actorUserId?: string;
  },
): Promise<DeletePilotRecordResult> {
  const links = await deleteObjectLinksForRecord(
    supabase,
    input.organizationId,
    input.recordId,
  );
  if (!links.ok) {
    return links;
  }

  const { data, error } = await supabase
    .from("custom_records")
    .delete()
    .eq("id", input.recordId)
    .eq("org_id", input.organizationId)
    .eq("schema_id", input.schemaId)
    .select("id, name")
    .maybeSingle();

  if (error) {
    console.error("[pilot-records] delete", error);
    return { ok: false, error: error.message };
  }

  if (!data?.id) {
    return { ok: false, error: "Record not found or could not be deleted." };
  }

  if (input.schema) {
    void maybeEmitRecordWebhook({
      organizationId: input.organizationId,
      schema: input.schema,
      recordId: input.recordId,
      action: "deleted",
      webhookContext: input.webhookContext,
      fallbackUserId: input.actorUserId,
    });

    const { emitRecordCrudLog } = await import("@/lib/workspace/emit-workspace-activity");
    emitRecordCrudLog({
      organizationId: input.organizationId,
      userId: input.actorUserId,
      schema: input.schema,
      recordId: input.recordId,
      operation: "delete",
      recordName: data.name,
      webhookContext: input.webhookContext,
      actorUserId: input.actorUserId,
    });
  }

  return { ok: true };
}

export async function loadPilotSchemas(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<{ schemas: CustomObjectSchemaListItem[]; error: string | null }> {
  const { data, error } = await listCustomObjectSchemasEnsuringDefaults(
    supabase,
    organizationId,
  );
  return { schemas: data, error };
}

function primaryNameValueProvided(
  schema: CustomObjectSchemaListItem,
  values: Record<string, string>,
): boolean {
  const primary = getPrimaryNameField(schema);
  return Boolean(primary && values[primary.apiName]?.trim());
}

function fieldValueWasProvided(
  field: SchemaFieldDefinition,
  values: Record<string, string>,
): boolean {
  if (Object.prototype.hasOwnProperty.call(values, field.apiName)) {
    return true;
  }
  if (isAddressFieldType(field.type)) {
    return ADDRESS_PART_KEYS.some((part) =>
      Object.prototype.hasOwnProperty.call(values, addressSubfieldKey(field.apiName, part)),
    );
  }
  if (isLookupField(field)) {
    return (
      Object.prototype.hasOwnProperty.call(values, lookupDisplayKey(field.apiName)) ||
      Object.prototype.hasOwnProperty.call(values, lookupSchemaIdKey(field.apiName))
    );
  }
  return false;
}

function buildCustomDataFromValues(
  schema: CustomObjectSchemaListItem,
  values: Record<string, string>,
  existing?: Record<string, unknown>,
): Record<string, string> {
  const custom_data: Record<string, string> = {};
  const sparseUpdate = existing != null;

  if (existing) {
    for (const [key, value] of Object.entries(existing)) {
      if (typeof value === "string") {
        custom_data[key] = value;
      } else if (
        value != null &&
        (typeof value === "number" || typeof value === "boolean")
      ) {
        custom_data[key] = String(value);
      }
    }
  }

  for (const field of schema.fields) {
    if (sparseUpdate && !fieldValueWasProvided(field, values)) {
      continue;
    }
    if (field.type === "auto_number") {
      const current =
        existing && typeof existing[field.apiName] === "string"
          ? String(existing[field.apiName]).trim()
          : "";
      if (current) {
        custom_data[field.apiName] = current;
      }
      continue;
    }

    if (isAiFieldType(field.type)) {
      continue;
    }

    const trimmed = values[field.apiName]?.trim() ?? "";

    if (isAddressFieldType(field.type)) {
      for (const part of ADDRESS_PART_KEYS) {
        const subKey = addressSubfieldKey(field.apiName, part);
        const partValue = values[subKey]?.trim() ?? "";
        if (partValue) {
          custom_data[subKey] = partValue;
        } else {
          delete custom_data[subKey];
        }
      }
      delete custom_data[field.apiName];
      continue;
    }

    if (isLookupField(field)) {
      const display = values[lookupDisplayKey(field.apiName)]?.trim() ?? "";
      if (!trimmed) {
        if (display) {
          custom_data[lookupDisplayKey(field.apiName)] = display;
          const targetSchemaId =
            values[lookupSchemaIdKey(field.apiName)]?.trim() ||
            field.lookup?.targetSchemaId;
          if (targetSchemaId) {
            custom_data[lookupSchemaIdKey(field.apiName)] = targetSchemaId;
          }
        } else {
          delete custom_data[field.apiName];
          delete custom_data[lookupDisplayKey(field.apiName)];
          delete custom_data[lookupSchemaIdKey(field.apiName)];
        }
        continue;
      }

      custom_data[field.apiName] = trimmed;
      if (display) {
        custom_data[lookupDisplayKey(field.apiName)] = display;
      }
      const targetSchemaId =
        values[lookupSchemaIdKey(field.apiName)]?.trim() ||
        field.lookup?.targetSchemaId;
      if (targetSchemaId) {
        custom_data[lookupSchemaIdKey(field.apiName)] = targetSchemaId;
      }
      continue;
    }

    if (!trimmed) {
      delete custom_data[field.apiName];
      continue;
    }

    custom_data[field.apiName] = trimmed;
  }

  if (isQuoteItemsSchemaName(schema.name)) {
    const lineTotal = values[QUOTE_ITEM_LINE_TOTAL_FIELD]?.trim();
    if (lineTotal) {
      custom_data[QUOTE_ITEM_LINE_TOTAL_FIELD] = lineTotal;
    }
  }

  if (isQuotesSchemaName(schema.name)) {
    const quoteTotal = values[QUOTE_TOTAL_FIELD]?.trim();
    if (quoteTotal) {
      custom_data[QUOTE_TOTAL_FIELD] = quoteTotal;
    }
  }

  return custom_data;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function extractAutoNumberSequence(value: string, format: string): number | null {
  const token = format.match(/\{(0+)\}/);
  if (!token || token.index == null) {
    return null;
  }
  const before = format.slice(0, token.index);
  const after = format.slice(token.index + token[0].length);
  const re = new RegExp(`^${escapeRegex(before)}(\\d+)${escapeRegex(after)}$`);
  const match = value.match(re);
  if (!match?.[1]) {
    return null;
  }
  const n = Number.parseInt(match[1], 10);
  return Number.isFinite(n) ? n : null;
}

async function applyAutoNumberValues(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    schema: CustomObjectSchemaListItem;
    customData: Record<string, string>;
  },
): Promise<Record<string, string>> {
  const autoFields = input.schema.fields.filter((field) => field.type === "auto_number");
  if (autoFields.length === 0) {
    return input.customData;
  }

  const { data: rows, error } = await supabase
    .from("custom_records")
    .select("custom_data")
    .eq("org_id", input.organizationId)
    .eq("schema_id", input.schema.id);

  if (error) {
    console.error("[pilot-records] auto number lookup", error);
    return input.customData;
  }

  const next = { ...input.customData };
  for (const field of autoFields) {
    if (next[field.apiName]?.trim()) {
      continue;
    }
    const format = normalizeAutoNumberFormat(field.autoNumber?.format);
    const start = normalizeAutoNumberStart(field.autoNumber?.start);
    let maxSeen = start - 1;

    for (const row of rows ?? []) {
      if (!row.custom_data || typeof row.custom_data !== "object") {
        continue;
      }
      const raw = (row.custom_data as Record<string, unknown>)[field.apiName];
      if (typeof raw !== "string" || !raw.trim()) {
        continue;
      }
      const parsed = extractAutoNumberSequence(raw, format);
      if (parsed != null) {
        maxSeen = Math.max(maxSeen, parsed);
      }
    }

    next[field.apiName] = renderAutoNumberValue(format, maxSeen + 1);
  }

  return next;
}

function normalizeContactEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

function contactEmailFromValues(values: Record<string, string>): string | null {
  const raw = values[CONTACT_EMAIL_FIELD_API]?.trim();
  if (!raw) {
    return null;
  }
  return normalizeContactEmail(raw);
}

function emailFromContactCustomData(customData: unknown): string | null {
  if (!customData || typeof customData !== "object") {
    return null;
  }
  const raw = (customData as Record<string, unknown>)[CONTACT_EMAIL_FIELD_API];
  if (typeof raw !== "string" || !raw.trim()) {
    return null;
  }
  return normalizeContactEmail(raw);
}

function applyContactEmailToValues(
  values: Record<string, string>,
): Record<string, string> {
  const email = contactEmailFromValues(values);
  if (!email) {
    return values;
  }
  return { ...values, [CONTACT_EMAIL_FIELD_API]: email };
}

/** Escape `%` and `_` so ILIKE matches the email literally (case-insensitive). */
function escapeIlikeExact(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

async function assertUniqueContactEmail(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    contactsSchemaId: string;
    email: string;
    excludeRecordId?: string;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const normalized = normalizeContactEmail(input.email);
  if (!normalized) {
    return { ok: true };
  }

  let query = supabase
    .from("custom_records")
    .select("id, name, custom_data")
    .eq("org_id", input.organizationId)
    .eq("schema_id", input.contactsSchemaId)
    .filter("custom_data->>email", "ilike", escapeIlikeExact(normalized))
    .limit(5);

  if (input.excludeRecordId) {
    query = query.neq("id", input.excludeRecordId);
  }

  const { data, error } = await query;

  if (error) {
    console.error("[pilot-records] contact email uniqueness", error);
    return { ok: false, error: PILOT_RECORD_SAVE_ERROR_CODES.emailUniquenessCheckFailed };
  }

  const duplicate = (data ?? []).find((row) => {
    const stored = emailFromContactCustomData(row.custom_data);
    return stored === normalized;
  });

  if (!duplicate) {
    return { ok: true };
  }

  return {
    ok: false,
    error: PILOT_RECORD_SAVE_ERROR_CODES.duplicateContactEmail,
  };
}

async function validateContactEmailUniquenessForSave(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    schemaName: string;
    schemaId: string;
    values: Record<string, string>;
    excludeRecordId?: string;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (input.schemaName !== CONTACTS_OBJECT_NAME) {
    return { ok: true };
  }

  const email = contactEmailFromValues(input.values);
  if (!email) {
    return { ok: true };
  }

  return assertUniqueContactEmail(supabase, {
    organizationId: input.organizationId,
    contactsSchemaId: input.schemaId,
    email,
    excludeRecordId: input.excludeRecordId,
  });
}

const COMPANIES_OBJECT_NAME = "Companies";

function normalizeCompanySiren(raw: string): string {
  return raw.replace(/\s+/g, "").trim();
}

function companySirenFromValues(values: Record<string, string>): string | null {
  const raw = values[COMPANIES_SIREN_FIELD_API]?.trim();
  if (!raw) {
    return null;
  }
  return normalizeCompanySiren(raw);
}

function sirenFromCompanyCustomData(customData: unknown): string | null {
  if (!customData || typeof customData !== "object") {
    return null;
  }
  const raw = (customData as Record<string, unknown>)[COMPANIES_SIREN_FIELD_API];
  if (typeof raw !== "string" || !raw.trim()) {
    return null;
  }
  return normalizeCompanySiren(raw);
}

async function assertUniqueCompanySiren(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    companiesSchemaId: string;
    siren: string;
    excludeRecordId?: string;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const normalized = normalizeCompanySiren(input.siren);
  if (!normalized) {
    return { ok: true };
  }

  let query = supabase
    .from("custom_records")
    .select("id, name, custom_data")
    .eq("org_id", input.organizationId)
    .eq("schema_id", input.companiesSchemaId)
    .filter("custom_data->>siren", "eq", normalized)
    .limit(5);

  if (input.excludeRecordId) {
    query = query.neq("id", input.excludeRecordId);
  }

  const { data, error } = await query;

  if (error) {
    console.error("[pilot-records] company siren uniqueness", error);
    return { ok: false, error: PILOT_RECORD_SAVE_ERROR_CODES.sirenUniquenessCheckFailed };
  }

  const duplicate = (data ?? []).find((row) => {
    const stored = sirenFromCompanyCustomData(row.custom_data);
    return stored === normalized;
  });

  if (!duplicate) {
    return { ok: true };
  }

  return {
    ok: false,
    error: PILOT_RECORD_SAVE_ERROR_CODES.duplicateCompanySiren,
  };
}

export async function validateCompanySirenUniquenessForSave(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    schemaName: string;
    schemaId: string;
    values: Record<string, string>;
    excludeRecordId?: string;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (input.schemaName !== COMPANIES_OBJECT_NAME) {
    return { ok: true };
  }

  const siren = companySirenFromValues(input.values);
  if (!siren) {
    return { ok: true };
  }

  return assertUniqueCompanySiren(supabase, {
    organizationId: input.organizationId,
    companiesSchemaId: input.schemaId,
    siren,
    excludeRecordId: input.excludeRecordId,
  });
}

export async function createPilotRecord(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    userId: string;
    schema: CustomObjectSchemaListItem;
    values: Record<string, string>;
    locale?: import("@/i18n/config").AppLocale;
    webhookContext?: PilotRecordWebhookContext;
  },
): Promise<CreatePilotRecordResult> {
  if (isUsersSchema(input.schema)) {
    return {
      ok: false,
      error: "Users records are managed from Members and cannot be created here.",
    };
  }

  let values = stripAiFieldValuesFromSave(input.values, input.schema.fields);

  const defaulted = await ensureDefaultUserLookupsOnCreate(supabase, {
    organizationId: input.organizationId,
    userId: input.userId,
    schema: input.schema,
    values,
  });
  if ("error" in defaulted) {
    return { ok: false, error: defaulted.error };
  }
  values = defaulted;

  if (reminderEnabledMissingAt(values)) {
    return {
      ok: false,
      error: formatPilotRecordSaveError(
        PILOT_RECORD_SAVE_ERROR_CODES.reminderAtRequired,
        input.locale ?? "en",
      ),
    };
  }

  if (input.schema.name === "Quotes") {
    const { schemas } = await loadPilotSchemas(supabase, input.organizationId);
    if (values.deal?.trim()) {
      const dealDefaults = await resolveQuoteAddressFromDeal(supabase, {
        organizationId: input.organizationId,
        schemas,
        dealRecordId: values.deal,
        values,
        overwrite: false,
      });
      if (dealDefaults.ok) {
        values = dealDefaults.values;
      }
    } else if (values.company?.trim()) {
      const companyDefaults = await resolveQuoteFieldsFromCompany(supabase, {
        organizationId: input.organizationId,
        schemas,
        companyRecordId: values.company,
        values,
        overwrite: false,
      });
      if (companyDefaults.ok) {
        values = companyDefaults.values;
      }
    } else if (values.contact?.trim()) {
      const contactDefaults = await resolveQuoteFieldsFromContact(supabase, {
        organizationId: input.organizationId,
        schemas,
        contactRecordId: values.contact,
        values,
        overwrite: false,
      });
      if (contactDefaults.ok) {
        values = contactDefaults.values;
      }
    }
  }

  let schemasForSideEffects: CustomObjectSchemaListItem[] | undefined;

  if (isLineItemSchemaName(input.schema.name) && values.product?.trim()) {
    const loaded = await loadPilotSchemas(supabase, input.organizationId);
    schemasForSideEffects = loaded.schemas;
    const productDefaults = await resolveLineItemUnitPriceFromProduct(supabase, {
      organizationId: input.organizationId,
      schemas: loaded.schemas,
      lineItemSchema: input.schema,
      productRecordId: values.product,
      values,
      overwrite: false,
    });
    if (productDefaults.ok) {
      values = productDefaults.values;
    }
  }

  if (isQuoteItemsSchemaName(input.schema.name)) {
    values = applyComputedQuoteLineTotal(values);
  }

  const timeZone = await getResolvedMemberTimezone(
    supabase,
    input.organizationId,
    input.userId,
  );
  values = normalizePilotRecordValuesForSave(input.schema.fields, values, new Date(), timeZone);
  values = applyContactEmailToValues(values);

  // Do not gate create on required fields here: Standard Views / related panels
  // insert an empty draft then open the form. Required checks belong on update,
  // Pilot AI create (executeCreateRecordTool), and the record card Save path.

  const emailCheck = await validateContactEmailUniquenessForSave(supabase, {
    organizationId: input.organizationId,
    schemaName: input.schema.name,
    schemaId: input.schema.id,
    values,
  });
  if (!emailCheck.ok) {
    return {
      ok: false,
      error: formatPilotRecordSaveError(emailCheck.error, input.locale ?? "en"),
    };
  }

  const sirenCheck = await validateCompanySirenUniquenessForSave(supabase, {
    organizationId: input.organizationId,
    schemaName: input.schema.name,
    schemaId: input.schema.id,
    values,
  });
  if (!sirenCheck.ok) {
    return {
      ok: false,
      error: formatPilotRecordSaveError(sirenCheck.error, input.locale ?? "en"),
    };
  }

  const recordName = deriveRecordName(input.schema, values, input.locale ?? "en");

  const lookupValidation = await validateLookupLinkTargets(supabase, {
    organizationId: input.organizationId,
    schema: input.schema,
    values,
  });
  if (!lookupValidation.ok) {
    return { ok: false, error: lookupValidation.error };
  }

  const baseCustomData = buildCustomDataFromValues(input.schema, values);
  const custom_data = await applyAutoNumberValues(supabase, {
    organizationId: input.organizationId,
    schema: input.schema,
    customData: baseCustomData,
  });

  const now = new Date().toISOString();

  const { data, error } = await supabase
    .from("custom_records")
    .insert({
      org_id: input.organizationId,
      schema_id: input.schema.id,
      name: recordName,
      custom_data,
      created_by: input.userId,
      updated_by: input.userId,
      created_at: now,
      updated_at: now,
    })
    .select("id, name")
    .single();

  if (error) {
    console.error("[pilot-records] create", error);
    return { ok: false, error: error.message };
  }

  if (!data?.id) {
    return { ok: false, error: "Record was not created." };
  }

  const links = await syncLookupLinksForRecord(supabase, {
    organizationId: input.organizationId,
    fromRecordId: data.id,
    schema: input.schema,
    values,
  });

  if (!links.ok) {
    await supabase
      .from("custom_records")
      .delete()
      .eq("id", data.id)
      .eq("org_id", input.organizationId);
    return { ok: false, error: links.error };
  }

  const loaded = await getPilotRecord(supabase, {
    organizationId: input.organizationId,
    schema: input.schema,
    recordId: data.id,
  });

  if (!loaded.ok) {
    return { ok: false, error: loaded.error };
  }

  if (isQuoteItemsSchemaName(input.schema.name)) {
    const quoteId = values.quote?.trim();
    if (quoteId) {
      const sync = await syncQuoteTotalForQuoteItemValues(supabase, {
        organizationId: input.organizationId,
        userId: input.userId,
        quoteRecordId: quoteId,
        schemas: schemasForSideEffects,
      });
      if (!sync.ok) {
        console.error("[pilot-records] sync quote total after item create", sync.error);
      }
    }
  }

  void maybeEmitRecordWebhook({
    organizationId: input.organizationId,
    schema: input.schema,
    recordId: data.id,
    action: "created",
    webhookContext: input.webhookContext,
    fallbackUserId: input.userId,
  });

  const { emitRecordCrudLog } = await import("@/lib/workspace/emit-workspace-activity");
  emitRecordCrudLog({
    organizationId: input.organizationId,
    userId: input.userId,
    schema: input.schema,
    recordId: data.id,
    operation: "create",
    recordName: data.name,
    webhookContext: input.webhookContext,
  });

  const { maybeRefreshRecordAiFields } = await import("@/lib/ai/refresh-record-ai-fields");
  maybeRefreshRecordAiFields({
    supabase,
    organizationId: input.organizationId,
    schema: input.schema,
    recordId: data.id,
    actorUserId: input.userId,
    schemas: schemasForSideEffects ?? [],
    locale: input.locale,
    webhookContext: input.webhookContext,
  });

  return {
    ok: true,
    recordId: data.id,
    recordName: data.name,
    record: loaded.record,
  };
}

export async function countPilotRecords(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    schemaId: string;
  },
): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  const { count, error } = await supabase
    .from("custom_records")
    .select("id", { count: "exact", head: true })
    .eq("org_id", input.organizationId)
    .eq("schema_id", input.schemaId);

  if (error) {
    console.error("[pilot-records] count", error);
    return { ok: false, error: error.message };
  }

  return { ok: true, count: count ?? 0 };
}

export async function listPilotRecords(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    schema: CustomObjectSchemaListItem;
    limit?: number;
    offset?: number;
    filters?: ListPilotRecordsQueryFilters;
    orderBy?: ListPilotRecordsOrderBy;
  },
): Promise<ListPilotRecordsResult> {
  const fieldFilters = input.filters?.fieldFilters ?? [];
  const textSearch = input.filters?.textSearch;
  const displayLimit = input.limit ?? 25;
  const offset = Math.min(
    Math.max(input.offset ?? 0, 0),
    RECORD_LIST_LIMITS.maxOffset,
  );

  let query = supabase
    .from("custom_records")
    .select("id, name, custom_data, created_at, updated_at, created_by, updated_by")
    .eq("org_id", input.organizationId)
    .eq("schema_id", input.schema.id);

  const dateRange = input.filters?.dateRange;
  if (dateRange) {
    query = query
      .gte(dateRange.kind, dateRange.from.toISOString())
      .lte(dateRange.kind, dateRange.to.toISOString());
  }

  // Date/datetime field filters stay in-memory. PostgREST filters on
  // `custom_data->>…` via the JS client have undercounted overdue tasks in
  // production (silent empty/partial matches). Scan up to maxScanRows instead.
  const memoryFieldFilters = fieldFilters;

  const hasPostFilters =
    memoryFieldFilters.length > 0 || Boolean(textSearch?.phrases.length);
  const fetchLimit = hasPostFilters
    ? Math.min(
        Math.max(offset + displayLimit, RECORD_LIST_LIMITS.maxScanRows),
        RECORD_LIST_LIMITS.maxScanRows,
      )
    : displayLimit;

  const orderColumn = input.orderBy?.column ?? "updated_at";
  const orderAscending = input.orderBy?.ascending ?? false;
  query = query.order(orderColumn, { ascending: orderAscending });
  if (hasPostFilters) {
    query = query.limit(fetchLimit);
  } else {
    query = query.range(offset, offset + displayLimit - 1);
  }

  const { data, error } = await query;

  if (error) {
    console.error("[pilot-records] list", error);
    return { ok: false, error: error.message };
  }

  const rows = data ?? [];
  const recordIds = rows.map((row) => row.id);
  const lookupFields = input.schema.fields.filter(isLookupField);

  const customDataByRecordId = new Map<string, Record<string, unknown>>();
  for (const row of rows) {
    if (row.custom_data && typeof row.custom_data === "object") {
      customDataByRecordId.set(row.id, row.custom_data as Record<string, unknown>);
    }
  }

  const lookupByRecord = await loadLookupValuesForRecords(supabase, {
    organizationId: input.organizationId,
    recordIds,
    lookupFields,
    customDataByRecordId,
  });

  let records: PilotRecordListItem[] = rows.map((row) => {
    const baseCustomData = customDataByRecordId.get(row.id) ?? {};

    const lookupValues = lookupByRecord.get(row.id);
    return mapPilotRecordRow(
      row,
      lookupValues
        ? applyLookupValuesToCustomData(baseCustomData, lookupValues)
        : baseCustomData,
    );
  });

  // Author labels before field filters so created_by / updated_by name matches work.
  records = await enrichPilotRecordsWithAuthorLabels(
    supabase,
    input.organizationId,
    records,
  );

  let hasMore = false;
  let truncated = false;
  if (hasPostFilters) {
    const filtered = applyPilotRecordFilters(input.schema, records, {
      fields: memoryFieldFilters,
      textSearch,
    });
    // hasMore is true only if we have more filtered results beyond the display window.
    // When filtered results are empty or fit within the window, hasMore must be false.
    hasMore = filtered.length > offset + displayLimit;
    truncated = rows.length >= fetchLimit;
    records = filtered.slice(offset, offset + displayLimit);
  } else {
    hasMore = rows.length === displayLimit;
  }

  return { ok: true, records, hasMore, truncated };
}

export async function updatePilotRecord(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    userId: string;
    schema: CustomObjectSchemaListItem;
    recordId: string;
    values: Record<string, string>;
    webhookContext?: PilotRecordWebhookContext;
    locale?: import("@/i18n/config").AppLocale;
  },
): Promise<UpdatePilotRecordResult> {
  if (isUsersSchema(input.schema)) {
    return {
      ok: false,
      error: "Users records are managed from Members and cannot be updated here.",
    };
  }

  let values = stripAiFieldValuesFromSave(input.values, input.schema.fields);

  const hasOwnerField = input.schema.fields.some((f) => f.apiName === OWNER_FIELD_API_NAME);
  if (hasOwnerField && values[OWNER_FIELD_API_NAME] !== undefined && !values[OWNER_FIELD_API_NAME]?.trim()) {
    return { ok: false, error: "Owner is required." };
  }
  const hasAssignee = input.schema.fields.some((f) => f.apiName === ASSIGNEE_FIELD_API_NAME);
  if (
    hasAssignee &&
    values[ASSIGNEE_FIELD_API_NAME] !== undefined &&
    !values[ASSIGNEE_FIELD_API_NAME]?.trim()
  ) {
    return { ok: false, error: "Assignee is required." };
  }

  const { data: existingRow, error: fetchError } = await supabase
    .from("custom_records")
    .select("custom_data, name, updated_by, updated_at")
    .eq("id", input.recordId)
    .eq("org_id", input.organizationId)
    .eq("schema_id", input.schema.id)
    .maybeSingle();

  if (fetchError) {
    console.error("[pilot-records] update fetch", fetchError);
    return { ok: false, error: fetchError.message };
  }

  if (!existingRow) {
    return { ok: false, error: "Record not found.", notFound: true };
  }

  const existingCustomData =
    existingRow.custom_data && typeof existingRow.custom_data === "object"
      ? (existingRow.custom_data as Record<string, unknown>)
      : undefined;

  if (isQuoteItemsSchemaName(input.schema.name)) {
    for (const field of input.schema.fields) {
      if (field.type === "auto_number" && !values[field.apiName]?.trim()) {
        const existing = existingCustomData?.[field.apiName];
        if (typeof existing === "string" && existing.trim()) {
          values[field.apiName] = existing.trim();
        }
      }
    }
    values = applyComputedQuoteLineTotal(values);
  }

  const valuesForValidation = { ...values };
  if (existingRow.name && !valuesForValidation.name?.trim()) {
    valuesForValidation.name = existingRow.name;
  }
  if (existingCustomData) {
    for (const field of input.schema.fields) {
      if (valuesForValidation[field.apiName] !== undefined) continue;
      const existing = existingCustomData[field.apiName];
      if (existing == null || existing === "") continue;
      valuesForValidation[field.apiName] = String(existing);
    }
  }

  if (reminderEnabledMissingAt(valuesForValidation)) {
    return {
      ok: false,
      error: formatPilotRecordSaveError(
        PILOT_RECORD_SAVE_ERROR_CODES.reminderAtRequired,
        input.locale ?? "en",
      ),
    };
  }

  const timeZone = await getResolvedMemberTimezone(
    supabase,
    input.organizationId,
    input.userId,
  );
  values = normalizePilotRecordValuesForSave(input.schema.fields, values, new Date(), timeZone);
  values = applyContactEmailToValues(values);

  const missing = getMissingRequiredFields(
    input.schema,
    normalizePilotRecordValuesForSave(input.schema.fields, valuesForValidation, new Date(), timeZone),
  );
  if (missing.length > 0) {
    const locale = input.locale ?? "en";
    const labels = formatMissingRequiredFieldLabels(locale, input.schema.apiName, missing);
    return {
      ok: false,
      error:
        locale === "fr"
          ? `Champs obligatoires manquants : ${labels}.`
          : `Required fields missing: ${labels}.`,
    };
  }

  const emailCheck = await validateContactEmailUniquenessForSave(supabase, {
    organizationId: input.organizationId,
    schemaName: input.schema.name,
    schemaId: input.schema.id,
    values,
    excludeRecordId: input.recordId,
  });
  if (!emailCheck.ok) {
    return {
      ok: false,
      error: formatPilotRecordSaveError(emailCheck.error, input.locale ?? "en"),
    };
  }

  const sirenCheck = await validateCompanySirenUniquenessForSave(supabase, {
    organizationId: input.organizationId,
    schemaName: input.schema.name,
    schemaId: input.schema.id,
    values,
    excludeRecordId: input.recordId,
  });
  if (!sirenCheck.ok) {
    return {
      ok: false,
      error: formatPilotRecordSaveError(sirenCheck.error, input.locale ?? "en"),
    };
  }

  const recordName =
    values.name?.trim() || primaryNameValueProvided(input.schema, values)
      ? deriveRecordName(input.schema, values)
      : (existingRow.name?.trim() || deriveRecordName(input.schema, valuesForValidation));

  const lookupValidation = await validateLookupLinkTargets(supabase, {
    organizationId: input.organizationId,
    schema: input.schema,
    values,
  });
  if (!lookupValidation.ok) {
    return { ok: false, error: lookupValidation.error };
  }

  const custom_data = buildCustomDataFromValues(
    input.schema,
    values,
    existingCustomData,
  );

  // Rescheduling or re-enabling a reminder must allow a new notification.
  const previousReminderAt =
    typeof existingCustomData?.[REMINDER_AT_FIELD_API_NAME] === "string"
      ? existingCustomData[REMINDER_AT_FIELD_API_NAME].trim()
      : "";
  const nextReminderAt =
    typeof custom_data[REMINDER_AT_FIELD_API_NAME] === "string"
      ? custom_data[REMINDER_AT_FIELD_API_NAME].trim()
      : "";
  const previousSetReminder = existingCustomData?.[SET_REMINDER_FIELD_API_NAME];
  const nextSetReminder = custom_data[SET_REMINDER_FIELD_API_NAME];
  const reminderRescheduled =
    nextReminderAt !== previousReminderAt ||
    (previousSetReminder !== nextSetReminder &&
      (nextSetReminder === "true" || nextSetReminder === "1" || nextSetReminder === "yes"));
  if (reminderRescheduled) {
    delete custom_data[REMINDER_SENT_AT_FIELD_API_NAME];
  }

  const now = new Date().toISOString();

  const { data, error } = await supabase
    .from("custom_records")
    .update({
      name: recordName,
      custom_data,
      updated_by: input.userId,
      updated_at: now,
    })
    .eq("id", input.recordId)
    .eq("org_id", input.organizationId)
    .eq("schema_id", input.schema.id)
    .select("id, name, custom_data, created_at, updated_at, created_by, updated_by")
    .single();

  if (error) {
    console.error("[pilot-records] update", error);
    return { ok: false, error: error.message };
  }

  if (!data?.id) {
    return { ok: false, error: "Record was not updated." };
  }

  const links = await syncLookupLinksForRecord(supabase, {
    organizationId: input.organizationId,
    fromRecordId: data.id,
    schema: input.schema,
    // Sparse updates (MCP/REST PATCH) omit unchanged lookups — merge from the
    // pre-update custom_data so sync does not delete those object_links rows.
    values: mergeLookupValuesForLinkSync(input.schema, values, existingCustomData),
  });

  if (!links.ok) {
    // Mirror create: don't leave the row updated when link sync fails.
    // Restore the pre-update snapshot so the caller's error reflects reality.
    const { error: revertError } = await supabase
      .from("custom_records")
      .update({
        name: existingRow.name,
        custom_data: existingRow.custom_data ?? {},
        updated_by: existingRow.updated_by ?? null,
        updated_at: existingRow.updated_at ?? now,
      })
      .eq("id", input.recordId)
      .eq("org_id", input.organizationId)
      .eq("schema_id", input.schema.id);
    if (revertError) {
      console.error("[pilot-records] update revert after link sync failure", revertError);
    }

    // The failed sync may have already deleted/replaced some object_links
    // rows. Re-sync from the pre-update custom_data so links match the
    // reverted row (best effort; targets are revalidated inside).
    const previousLookupValues: Record<string, string> = {};
    for (const field of input.schema.fields.filter(isLookupField)) {
      const previous = existingCustomData?.[field.apiName];
      previousLookupValues[field.apiName] =
        typeof previous === "string" ? previous : "";
    }
    const restoreLinks = await syncLookupLinksForRecord(supabase, {
      organizationId: input.organizationId,
      fromRecordId: input.recordId,
      schema: input.schema,
      values: previousLookupValues,
    });
    if (!restoreLinks.ok) {
      console.error(
        "[pilot-records] link restore after failed sync",
        restoreLinks.error,
      );
    }

    return { ok: false, error: links.error };
  }

  const lookupFields = input.schema.fields.filter(isLookupField);
  const baseCustomData =
    data.custom_data && typeof data.custom_data === "object"
      ? (data.custom_data as Record<string, unknown>)
      : {};
  const customDataByRecordId = new Map([[data.id, baseCustomData]]);

  const lookupByRecord = await loadLookupValuesForRecords(supabase, {
    organizationId: input.organizationId,
    recordIds: [data.id],
    lookupFields,
    customDataByRecordId,
  });

  const lookupValues = lookupByRecord.get(data.id);

  const [record] = await enrichPilotRecordsWithAuthorLabels(
    supabase,
    input.organizationId,
    [
      mapPilotRecordRow(
        data,
        lookupValues
          ? applyLookupValuesToCustomData(baseCustomData, lookupValues)
          : baseCustomData,
      ),
    ],
  );

  if (isQuoteItemsSchemaName(input.schema.name)) {
    const quoteId = values.quote?.trim();
    if (quoteId) {
      const sync = await syncQuoteTotalForQuoteItemValues(supabase, {
        organizationId: input.organizationId,
        userId: input.userId,
        quoteRecordId: quoteId,
      });
      if (!sync.ok) {
        console.error("[pilot-records] sync quote total after item update", sync.error);
      }
    }
  }

  void maybeEmitRecordWebhook({
    organizationId: input.organizationId,
    schema: input.schema,
    recordId: input.recordId,
    action: "updated",
    webhookContext: input.webhookContext,
    fallbackUserId: input.userId,
  });

  const { emitRecordCrudLog } = await import("@/lib/workspace/emit-workspace-activity");
  emitRecordCrudLog({
    organizationId: input.organizationId,
    userId: input.userId,
    schema: input.schema,
    recordId: input.recordId,
    operation: "update",
    recordName: data.name,
    changedFields: Object.keys(input.values),
    webhookContext: input.webhookContext,
  });

  const { maybeRefreshRecordAiFields } = await import("@/lib/ai/refresh-record-ai-fields");
  maybeRefreshRecordAiFields({
    supabase,
    organizationId: input.organizationId,
    schema: input.schema,
    recordId: input.recordId,
    actorUserId: input.userId,
    schemas: [],
    locale: input.locale,
    webhookContext: input.webhookContext,
  });

  return { ok: true, record: record! };
}

export type LookupRecordOption = {
  id: string;
  name: string;
};

const RECORD_ID_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function getPilotRecord(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    schema: CustomObjectSchemaListItem;
    recordId: string;
  },
): Promise<
  | { ok: true; record: PilotRecordListItem }
  | { ok: false; error: string }
> {
  const recordId = input.recordId?.trim() ?? "";
  if (!recordId || !RECORD_ID_UUID_RE.test(recordId)) {
    return { ok: false, error: "Record not found." };
  }

  const { data, error } = await supabase
    .from("custom_records")
    .select("id, name, custom_data, created_at, updated_at, created_by, updated_by")
    .eq("org_id", input.organizationId)
    .eq("schema_id", input.schema.id)
    .eq("id", recordId)
    .maybeSingle();

  if (error) {
    console.error("[pilot-records] get", error);
    return { ok: false, error: error.message };
  }

  if (!data?.id) {
    return { ok: false, error: "Record not found." };
  }

  const lookupFields = input.schema.fields.filter(isLookupField);
  const baseCustomData =
    data.custom_data && typeof data.custom_data === "object"
      ? (data.custom_data as Record<string, unknown>)
      : {};
  const customDataByRecordId = new Map([[data.id, baseCustomData]]);

  const lookupByRecord = await loadLookupValuesForRecords(supabase, {
    organizationId: input.organizationId,
    recordIds: [data.id],
    lookupFields,
    customDataByRecordId,
  });

  const lookupValues = lookupByRecord.get(data.id);

  const [record] = await enrichPilotRecordsWithAuthorLabels(
    supabase,
    input.organizationId,
    [
      mapPilotRecordRow(
        data,
        lookupValues
          ? applyLookupValuesToCustomData(baseCustomData, lookupValues)
          : baseCustomData,
      ),
    ],
  );

  return { ok: true, record: record! };
}

function escapeIlikePattern(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

function lookupRecordDisplayName(row: { name: string | null }): string {
  return row.name?.trim() || "Untitled";
}

export async function searchLookupRecords(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    targetSchemaId: string;
    query?: string;
    limit?: number;
    offset?: number;
    fieldApiName?: string;
    /** When true, target is the Users virtual object. */
    usersLookup?: boolean;
  },
): Promise<
  { ok: true; records: LookupRecordOption[]; hasMore: boolean } | { ok: false; error: string }
> {
  const limit = Math.min(Math.max(input.limit ?? 1000, 1), 5000);
  const offset = Math.max(0, input.offset ?? 0);

  const usersLookup =
    input.usersLookup === true ||
    isMemberAssignmentFieldApiName(input.fieldApiName)
      ? true
      : input.usersLookup === false
        ? false
        : await targetIsUsersLookup(supabase, input.organizationId, input.targetSchemaId);

  if (usersLookup) {
    const { searchWorkspaceUserLookupOptions } = await import("@/lib/workspace/user-lookup");
    const records = await searchWorkspaceUserLookupOptions(
      input.organizationId,
      input.query,
      limit + 1,
      offset,
    );
    const hasMore = records.length > limit;
    return { ok: true, records: records.slice(0, limit), hasMore };
  }

  let query = supabase
    .from("custom_records")
    .select("id, name")
    .eq("org_id", input.organizationId)
    .eq("schema_id", input.targetSchemaId)
    .is("deleted_at", null)
    .order("name", { ascending: true })
    .range(offset, offset + limit);

  const trimmed = input.query?.trim();
  if (trimmed) {
    query = query.ilike("name", `%${escapeIlikePattern(trimmed)}%`);
  }

  const { data, error } = await query;

  if (error) {
    console.error("[pilot-records] searchLookupRecords", error);
    return { ok: false, error: error.message };
  }

  const rows = data ?? [];
  const hasMore = rows.length > limit;
  return {
    ok: true,
    records: rows.slice(0, limit).map((row) => ({
      id: row.id,
      name: lookupRecordDisplayName(row),
    })),
    hasMore,
  };
}

async function syncQuoteTotalFromItems(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    quoteRecordId: string;
    userId: string;
    schemas?: CustomObjectSchemaListItem[];
  },
): Promise<{ ok: true; total: string } | { ok: false; error: string }> {
  const quoteId = input.quoteRecordId.trim();
  if (!quoteId) {
    return { ok: true, total: "0.00" };
  }

  const schemas =
    input.schemas ??
    (await loadPilotSchemas(supabase, input.organizationId)).schemas;
  const quotesSchema = schemas.find((schema) => schema.name === "Quotes");
  const quoteItemsSchema = schemas.find((schema) => schema.name === "Quote Items");

  if (!quotesSchema || !quoteItemsSchema) {
    return { ok: true, total: "0.00" };
  }

  const related = await listRelatedRecords(supabase, {
    organizationId: input.organizationId,
    parentRecordId: quoteId,
    childSchema: quoteItemsSchema,
    fieldApiName: QUOTE_ITEM_QUOTE_FIELD,
    limit: 500,
  });

  if (!related.ok) {
    return { ok: false, error: related.error };
  }

  let sum = 0;
  for (const item of related.records) {
    sum += lineTotalAmountFromCustomData(item.customData);
  }

  const total = sum.toFixed(DEFAULT_CURRENCY_DECIMALS);

  const patched = await patchQuoteRecordTotal(supabase, {
    organizationId: input.organizationId,
    quoteRecordId: quoteId,
    total,
    userId: input.userId,
  });

  if (!patched.ok) {
    return { ok: false, error: patched.error };
  }

  return { ok: true, total };
}

async function patchQuoteRecordTotal(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    quoteRecordId: string;
    total: string;
    userId: string;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data, error } = await supabase
    .from("custom_records")
    .select("custom_data")
    .eq("id", input.quoteRecordId)
    .eq("org_id", input.organizationId)
    .maybeSingle();

  if (error) {
    console.error("[pilot-records] patchQuoteTotal fetch", error);
    return { ok: false, error: error.message };
  }

  if (!data) {
    return { ok: false, error: "Quote not found." };
  }

  const existing =
    data.custom_data && typeof data.custom_data === "object"
      ? (data.custom_data as Record<string, unknown>)
      : {};

  const custom_data = {
    ...existing,
    [QUOTE_TOTAL_FIELD]: input.total,
  };

  const now = new Date().toISOString();
  const { error: updateError } = await supabase
    .from("custom_records")
    .update({
      custom_data,
      updated_by: input.userId,
      updated_at: now,
    })
    .eq("id", input.quoteRecordId)
    .eq("org_id", input.organizationId);

  if (updateError) {
    console.error("[pilot-records] patchQuoteTotal update", updateError);
    return { ok: false, error: updateError.message };
  }

  return { ok: true };
}

export async function syncQuoteTotalForQuoteItemValues(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    userId: string;
    quoteRecordId: string | undefined;
    schemas?: CustomObjectSchemaListItem[];
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const quoteId = input.quoteRecordId?.trim();
  if (!quoteId) {
    return { ok: true };
  }

  const result = await syncQuoteTotalFromItems(supabase, {
    organizationId: input.organizationId,
    quoteRecordId: quoteId,
    userId: input.userId,
    schemas: input.schemas,
  });

  if (!result.ok) {
    return result;
  }

  return { ok: true };
}
