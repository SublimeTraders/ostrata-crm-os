import { mergeAddressSubfieldsForSchema } from "@/lib/workspace/address-field";
import {
  formatMissingRequiredFieldLabels,
  getMissingRequiredFields,
  mapValuesToSchemaFields,
} from "@/lib/operations/field-values";
import { applyEventScheduleFromUserMessage } from "@/lib/operations/resolve-relative-datetime";
import { applyDateFieldsFromUserMessage } from "@/lib/operations/resolve-relative-date";
import { syncEventSubjectWithContact } from "@/lib/operations/format-event-subject";
import { normalizePilotRecordValuesForSave } from "@/lib/operations/normalize-pilot-record-values";
import { resolveLookupFieldValuesForCreate } from "@/lib/operations/resolve-lookup-fields-for-create";
import {
  extractObjectHintFromCountQuestion,
  formatCountSearchMessage,
  isListAllOrCountIntent,
} from "@/lib/operations/pilot-count-intent";
import {
  parseMessageForObjectSearch,
  parseMultipleObjectsFromMessage,
  resolveSchemasFromObjectNames,
} from "@/lib/operations/pilot-query-intent";
import {
  answerRecordDetailQuestion,
  isRecordFieldQuestion,
  resolveThreadRecordContext,
} from "@/lib/operations/pilot-record-followup";
import { isRecordQuestionNotSearch } from "@/lib/operations/pilot-query-intent";
import {
  isFollowUpListIntent,
  resolveThreadSearchContext,
} from "@/lib/operations/pilot-thread-context";
import type { PilotChatThread } from "@/lib/operations/types";
import { searchRecordsAcrossSchemas } from "@/lib/operations/pilot-cross-schema-search";
import { PILOT_SEARCH_LIMITS } from "@/lib/operations/pilot-search-config";
import {
  describePilotFilters,
  applyPilotPostFetchFilters,
  pilotFiltersNeedPostFetch,
} from "@/lib/operations/pilot-record-filters";
import { parseHasRelatedSearchIntent } from "@/lib/operations/pilot-query-intent";
import {
  buildInitialRecordValues,
  buildRecordCreatedEditMeta,
  buildRecordListMeta,
  serializeSchemaFieldsForMeta,
} from "@/lib/operations/record-display";
import {
  formatCalendarConfirmNote,
  formatUpdateSuccessMessage,
  pilotMustSignInToCreateRecords,
  pilotMustSignInToDeleteRecords,
  pilotMustSignInToUpdateRecords,
  pilotNoteCreatedOnRecord,
  pilotMultipleRecordsMatch,
  pilotMultipleRecordsMatchByName,
  pilotObjectAccessDenied,
  pilotRecordDeleteTargetMissing,
  pilotRecordNotFound,
  pilotRecordNotFoundByName,
  pilotRecordUpdateTargetMissing,
  pilotSearchCombinedFound,
  pilotSearchFoundRecords,
  pilotSearchNoRecords,
  pilotUpdateFieldsRequired,
} from "@/lib/ai/pilot-ui-messages";
import { getAppLocale } from "@/lib/i18n/locale";
import type { AppLocale } from "@/i18n/config";
import { resolveObjectSchema } from "@/lib/operations/resolve-object-schema";
import type { PilotMessageMeta, PilotRecordListMeta } from "@/lib/operations/types";
import { createClient } from "@/lib/supabase/server";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { EVENT_END_DATETIME_FIELD, EVENT_START_DATETIME_FIELD, EVENTS_OBJECT_NAME } from "@/lib/workspace/events-schema";
import { getResolvedMemberTimezone } from "@/lib/workspace/member-timezone";
import {
  createPilotRecord,
  deletePilotRecord,
  getPilotRecord,
  listPilotRecords,
  loadPilotSchemas,
  type PilotRecordListItem,
} from "@/lib/workspace/pilot-records";
import {
  assertCanCreateRecord,
  assertCanDeleteRecord,
  assertCanUpdateRecord,
  buildPilotRecordPermissions,
  filterPilotRecordListFields,
} from "@/lib/operations/member-record-permissions";
import { getMemberPermissionCapabilities } from "@/lib/workspace/member-permissions";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";
import { sanitizeRecordValues } from "@/lib/workspace/permission-resolution";
import { getWorkspaceDefaultCurrency } from "@/lib/workspace/workspace-settings";
import {
  extractNoteBodyFromFields,
  isNoteFromEmailExchangesIntent,
  isRecordNoteWriteIntent,
} from "@/lib/ai/pilot-crud-intent";
import { savePilotRecordNote } from "@/lib/operations/record-notes";

import { searchRelatedRecordsForNamedAnchor } from "@/lib/operations/pilot-anchor-related-search";
import {
  buildRelatedRecordsSummaryMarkdown,
  buildWorkspaceDossierSummaryMarkdown,
} from "@/lib/operations/pilot-related-records-summary";
import {
  isAccountDossierRequest,
  isGlobalExpandRelatedSearchIntent,
  isSummarizeRelatedRecordsIntent,
  parseAccountDossierAnchorName,
  parseGlobalNameSearchPhrase,
  parseRelatedRecordsForNameIntent,
} from "@/lib/operations/pilot-name-search-intent";
import { resolveSearchFilters } from "./augment-search-filters";
import type { StructuredSearchFilters } from "./structured-search-filters";

export type SearchRecordsToolInput = {
  /** Omit (or use "all") to search every object type in the workspace. */
  object_name?: string;
  /** Multiple types → one combined list (e.g. Deals + Companies). */
  object_names?: string[];
  filters?: StructuredSearchFilters;
  /** Max records to return when the user asks for top/first/limit N (capped at 50). */
  limit?: number;
  /** Skip matching records for pagination. */
  offset?: number;
  order_by?: "updated_at" | "created_at" | "name";
  order_ascending?: boolean;
};

function wantsCrossSchemaSearch(objectName?: string): boolean {
  const name = objectName?.trim();
  if (!name) return true;
  const lower = name.toLowerCase();
  return lower === "all" || lower === "*" || lower === "everything";
}

function formatCombinedSearchMessage(
  locale: AppLocale,
  count: number,
  label: string,
  meta: PilotRecordListMeta,
  filterPart: string,
): string {
  const byType = new Map<string, number>();
  for (const record of meta.records) {
    const name = record.schemaName || "Records";
    byType.set(name, (byType.get(name) ?? 0) + 1);
  }
  const breakdown = [...byType.entries()]
    .map(([name, n]) => `${n} ${name}`)
    .join(", ");

  return pilotSearchCombinedFound(locale, count, label, breakdown, filterPart);
}

async function executeCombinedSchemaSearch(
  targetSchemas: CustomObjectSchemaListItem[],
  input: SearchRecordsToolInput,
  options: {
    label: string;
    filterUserMessage?: string;
    locale: AppLocale;
  },
): Promise<SearchRecordsToolResult> {
  const cross = await searchRecordsAcrossSchemas({
    schemas: targetSchemas,
    structured: input.filters,
    userMessage: options.filterUserMessage,
  });

  if (!cross.ok) {
    return { ok: false, error: cross.error };
  }

  const filterPart = cross.filterDescription ? ` (${cross.filterDescription})` : "";
  return {
    ok: true,
    schema_name: cross.meta.schemaName,
    count: cross.count,
    filter_summary: cross.filterDescription,
    meta: cross.meta,
    message: formatCombinedSearchMessage(
      options.locale,
      cross.count,
      options.label,
      cross.meta,
      filterPart,
    ),
  };
}

export type CreateRecordToolInput = {
  object_name: string;
  fields: Record<string, string>;
  /** Latest user message — used to resolve relative Event datetimes on the server. */
  user_message?: string;
};

export type DeleteRecordToolInput = {
  object_name: string;
  record_name?: string;
  record_id?: string;
};

export type UpdateRecordToolInput = {
  object_name: string;
  record_name?: string;
  record_id?: string;
  fields: Record<string, string>;
  user_message?: string;
  thread?: Pick<import("@/lib/operations/types").PilotChatThread, "messages">;
};

export type UpdateRecordToolResult =
  | {
      ok: true;
      schema_name?: string;
      record_id?: string;
      record_name?: string;
      message: string;
      changed_fields?: string[];
      diverted_to_note?: boolean;
    }
  | { ok: false; error: string };

export type SearchRecordsToolResult = {
  ok: boolean;
  error?: string;
  schema_name?: string;
  count?: number;
  filter_summary?: string | null;
  message?: string;
  meta?: PilotRecordListMeta;
};


function objectAccessDenied(locale: AppLocale): string {
  return pilotObjectAccessDenied(locale);
}

export type CreateRecordToolResult = {
  ok: boolean;
  error?: string;
  schema_name?: string;
  record_id?: string;
  record_name?: string;
  meta?: PilotMessageMeta;
  calendar_note?: string;
  /** Raw field keys from the model that did not map onto the schema. */
  dropped_fields?: string[];
  /** Required schema api names still empty after mapping/normalization. */
  missing_required?: string[];
};

/** Keys the model sent that mapValuesToSchemaFields could not place on the schema. */
function listDroppedFieldKeys(
  raw: Record<string, string>,
  fields: CustomObjectSchemaListItem["fields"],
): string[] {
  const dropped: string[] = [];
  for (const [key, value] of Object.entries(raw)) {
    if (!value.trim()) continue;
    const single = mapValuesToSchemaFields({ [key]: value }, fields);
    if (Object.keys(single).length === 0) {
      dropped.push(key);
    }
  }
  return dropped;
}

export type DeleteRecordToolResult = {
  ok: boolean;
  error?: string;
  schema_name?: string;
  record_id?: string;
  record_name?: string;
  /** Set when the CRM record was deleted but a linked external resource was not. */
  warning?: string;
};

export async function executeSearchRecordsTool(
  schemas: CustomObjectSchemaListItem[],
  input: SearchRecordsToolInput,
  options?: {
    userMessage?: string;
    thread?: Pick<PilotChatThread, "messages">;
    allSchemas?: CustomObjectSchemaListItem[];
  },
): Promise<SearchRecordsToolResult> {
  const locale = await getAppLocale();
  const userMessage = options?.userMessage?.trim();

  if (userMessage && isRecordFieldQuestion(userMessage) && options?.thread) {
    const recordCtx = resolveThreadRecordContext(options.thread, schemas);
    if (recordCtx) {
      const answer = answerRecordDetailQuestion(userMessage, recordCtx);
      if (answer) {
        return {
          ok: true,
          schema_name: recordCtx.objectName,
          count: recordCtx.records.length,
          filter_summary: null,
          message: answer,
        };
      }
    }
  }

  const multiFromMessage = userMessage
    ? parseMultipleObjectsFromMessage(userMessage, schemas)
    : null;

  const multiFromInput = resolveSchemasFromObjectNames(schemas, [
    ...(input.object_names ?? []),
    ...(input.object_name?.trim() ? [input.object_name.trim()] : []),
  ]);

  const multiSchemas =
    multiFromMessage?.schemas ??
    (multiFromInput.length >= 2 ? multiFromInput : null);

  if (multiSchemas && multiSchemas.length >= 2) {
    const label =
      multiFromMessage?.label ??
      multiSchemas.map((s) => s.name).join(" and ");
    const filterMsg = multiFromMessage?.filterText?.trim() || undefined;
    return executeCombinedSchemaSearch(multiSchemas, input, {
      label,
      filterUserMessage: filterMsg,
      locale,
    });
  }

  const relatedForNameIntent = userMessage
    ? parseRelatedRecordsForNameIntent(userMessage, schemas)
    : null;

  if (relatedForNameIntent) {
    const anchorResult = await searchRelatedRecordsForNamedAnchor(
      schemas,
      relatedForNameIntent,
    );
    if (!anchorResult.ok) {
      return { ok: false, error: anchorResult.error };
    }

    const anchorName =
      anchorResult.filterDescription.match(/for "(.+)"$/)?.[1] ??
      relatedForNameIntent.anchorName;

    if (userMessage && isSummarizeRelatedRecordsIntent(userMessage)) {
      const summary = buildRelatedRecordsSummaryMarkdown({
        childSchema: relatedForNameIntent.childSchema,
        records: anchorResult.meta.records,
        anchorName,
        locale,
      });
      return {
        ok: true,
        schema_name: anchorResult.meta.schemaName,
        count: anchorResult.count,
        filter_summary: anchorResult.filterDescription,
        meta: anchorResult.meta,
        message: summary,
      };
    }

    const filterPart = ` (${anchorResult.filterDescription})`;
    return {
      ok: true,
      schema_name: anchorResult.meta.schemaName,
      count: anchorResult.count,
      filter_summary: anchorResult.filterDescription,
      meta: anchorResult.meta,
      message: formatCombinedSearchMessage(
        locale,
        anchorResult.count,
        relatedForNameIntent.childSchema.name,
        anchorResult.meta,
        filterPart,
      ),
    };
  }

  if (userMessage && isGlobalExpandRelatedSearchIntent(userMessage, schemas)) {
    const combined = await executeCombinedSchemaSearch(schemas, input, {
      label: locale === "fr" ? "votre espace" : "your workspace",
      filterUserMessage: userMessage,
      locale,
    });
    if (!combined.ok || !isAccountDossierRequest(userMessage)) {
      return combined;
    }

    const anchorName =
      parseAccountDossierAnchorName(userMessage, schemas) ??
      parseGlobalNameSearchPhrase(userMessage, schemas) ??
      "this account";

    const fallback =
      combined.meta &&
      buildWorkspaceDossierSummaryMarkdown({
        anchorName,
        meta: combined.meta,
        schemas,
        locale,
      });

    return {
      ...combined,
      message: fallback || combined.message,
    };
  }

  const hasRelatedParse =
    userMessage && !isRecordQuestionNotSearch(userMessage)
      ? parseHasRelatedSearchIntent(userMessage, schemas)
      : null;

  const msgParse =
    userMessage && !isRecordQuestionNotSearch(userMessage)
      ? parseMessageForObjectSearch(userMessage, schemas)
      : null;
  const followUpIntent = Boolean(
    userMessage && isFollowUpListIntent(userMessage),
  );
  const countIntent = Boolean(
    userMessage && isListAllOrCountIntent(userMessage),
  );

  let objectName = input.object_name?.trim();

  if ((!objectName || wantsCrossSchemaSearch(objectName)) && options?.thread) {
    const fromThread = resolveThreadSearchContext(options.thread, schemas);
    if (fromThread) {
      objectName = fromThread.objectName;
    }
  }

  if ((!objectName || wantsCrossSchemaSearch(objectName)) && hasRelatedParse) {
    objectName = hasRelatedParse.parentObjectName;
  }

  if ((!objectName || wantsCrossSchemaSearch(objectName)) && msgParse) {
    objectName = msgParse.objectName;
  }

  if (!objectName || wantsCrossSchemaSearch(objectName)) {
    const fromQuestion = userMessage
      ? extractObjectHintFromCountQuestion(userMessage, schemas)
      : null;
    if (fromQuestion) {
      objectName = fromQuestion;
    }
  }

  const listAllIntent = countIntent || followUpIntent;

  if (wantsCrossSchemaSearch(objectName) && !msgParse) {
    return executeCombinedSchemaSearch(schemas, input, {
      label: locale === "fr" ? "les objets de l'espace" : "workspace objects",
      filterUserMessage: userMessage,
      locale,
    });
  }

  const resolved = resolveObjectSchema(schemas, objectName!, locale);
  if ("error" in resolved) {
    const allSchemas = options?.allSchemas;
    if (allSchemas && objectName?.trim()) {
      const inAll = resolveObjectSchema(allSchemas, objectName.trim(), locale);
      if (!("error" in inAll)) {
        return { ok: false, error: objectAccessDenied(locale) };
      }
    }
    return { ok: false, error: resolved.error };
  }

  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();

  const filters = resolveSearchFilters(
    resolved.schema,
    input.filters,
    userMessage,
    { trustStructuredFilters: true, schemas },
  );
  const filterDescription = describePilotFilters(filters);
  const hasFilters =
    Boolean(filters.dateRange) ||
    filters.fields.length > 0 ||
    Boolean(filters.textSearch?.phrases.length) ||
    pilotFiltersNeedPostFetch(filters);

  const requestedLimit =
    typeof input.limit === "number" && Number.isFinite(input.limit)
      ? Math.floor(input.limit)
      : undefined;
  const displayLimit = Math.min(
    requestedLimit && requestedLimit > 0
      ? requestedLimit
      : PILOT_SEARCH_LIMITS.globalDisplayLimit,
    PILOT_SEARCH_LIMITS.globalDisplayLimit,
  );
  const fetchLimit = pilotFiltersNeedPostFetch(filters)
    ? PILOT_SEARCH_LIMITS.perSchemaFilteredFetch
    : displayLimit;
  const offset =
    typeof input.offset === "number" && Number.isFinite(input.offset)
      ? Math.max(0, Math.floor(input.offset))
      : 0;
  const orderColumn =
    input.order_by === "created_at" ||
    input.order_by === "name" ||
    input.order_by === "updated_at"
      ? input.order_by
      : undefined;
  const listResult = await listPilotRecords(supabase, {
    organizationId: membership.organizationId,
    schema: resolved.schema,
    limit: fetchLimit,
    offset,
    orderBy: orderColumn
      ? { column: orderColumn, ascending: input.order_ascending === true }
      : undefined,
    filters: hasFilters
      ? {
          dateRange: filters.dateRange,
          fieldFilters: filters.fields,
          textSearch: filters.textSearch,
        }
      : undefined,
  });

  if (!listResult.ok) {
    return { ok: false, error: listResult.error };
  }

  let filteredRecords = listResult.records;
  if (pilotFiltersNeedPostFetch(filters)) {
    filteredRecords = await applyPilotPostFetchFilters(supabase, {
      organizationId: membership.organizationId,
      parentSchema: resolved.schema,
      records: filteredRecords,
      filters,
      schemas,
    });
  }
  filteredRecords = filteredRecords.slice(0, displayLimit);

  const workspaceDefaultCurrency = await getWorkspaceDefaultCurrency(
    supabase,
    membership.organizationId,
  );

  const meta = buildRecordListMeta(resolved.schema, filteredRecords, {
    limit: displayLimit,
    workspaceDefaultCurrency,
    hasMore: Boolean(listResult.hasMore) || filteredRecords.length >= displayLimit,
    truncated: Boolean(listResult.truncated),
  });
  const count = filteredRecords.length;
  const filterPart = filterDescription ? ` (${filterDescription})` : "";
  const countMessage =
    listAllIntent && !hasFilters && !followUpIntent
      ? formatCountSearchMessage(
          resolved.schema.name,
          count,
          meta.hasMore,
          locale,
        )
      : count === 0
        ? pilotSearchNoRecords(locale, resolved.schema.name, filterPart)
        : pilotSearchFoundRecords(locale, count, resolved.schema.name, filterPart);

  return {
    ok: true,
    schema_name: resolved.schema.name,
    count,
    filter_summary: filterDescription,
    meta,
    message: countMessage,
  };
}

export async function executeCreateRecordTool(
  input: CreateRecordToolInput,
  localeOverride?: AppLocale,
): Promise<CreateRecordToolResult> {
  const locale = localeOverride ?? (await getAppLocale());
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: pilotMustSignInToCreateRecords(locale) };
  }

  const { schemas, error: schemaError } = await loadPilotSchemas(
    supabase,
    membership.organizationId,
  );

  if (schemaError) {
    return { ok: false, error: schemaError };
  }

  const resolved = resolveObjectSchema(schemas, input.object_name, locale);
  if ("error" in resolved) {
    return { ok: false, error: resolved.error };
  }

  const capabilities = await getMemberPermissionCapabilities(
    supabase,
    membership.organizationId,
    user.id,
  );

  const createDenied = assertCanCreateRecord(capabilities, resolved.schema.id, locale);
  if (createDenied) {
    return { ok: false, error: createDenied };
  }

  const dropped_fields = listDroppedFieldKeys(input.fields, resolved.schema.fields);

  let mapped = mapValuesToSchemaFields(input.fields, resolved.schema.fields);
  mapped = mergeAddressSubfieldsForSchema(
    input.fields,
    resolved.schema.fields,
    mapped,
  );
  const timeZone = await getResolvedMemberTimezone(
    supabase,
    membership.organizationId,
    user.id,
  );
  if (resolved.schema.name === EVENTS_OBJECT_NAME) {
    mapped = applyEventScheduleFromUserMessage(mapped, input.user_message, new Date(), timeZone);
  }
  mapped = applyDateFieldsFromUserMessage(
    resolved.schema.fields,
    mapped,
    input.user_message,
    new Date(),
    timeZone,
    "create",
  );
  const normalized = normalizePilotRecordValuesForSave(
    resolved.schema.fields,
    mapped,
    new Date(),
    timeZone,
  );

  const lookupResolved = await resolveLookupFieldValuesForCreate(
    supabase,
    membership.organizationId,
    resolved.schema,
    normalized,
    { allSchemas: schemas },
  );

  if (!lookupResolved.ok) {
    return { ok: false, error: lookupResolved.error, dropped_fields };
  }

  let resolvedValues = lookupResolved.values;
  if (resolved.schema.name === EVENTS_OBJECT_NAME) {
    resolvedValues = syncEventSubjectWithContact(resolvedValues, locale);
  }

  const values = sanitizeRecordValues(
    resolved.schema.id,
    resolved.schema.fields,
    resolvedValues,
    capabilities,
  );

  const missingRequired = getMissingRequiredFields(resolved.schema, values);
  if (missingRequired.length > 0) {
    const labels = formatMissingRequiredFieldLabels(
      locale,
      resolved.schema.apiName,
      missingRequired,
    );
    const missing_required = missingRequired.map((field) => field.apiName);
    return {
      ok: false,
      error:
        locale === "fr"
          ? `Champs obligatoires manquants : ${labels}.`
          : `Required fields missing: ${labels}.`,
      dropped_fields: dropped_fields.length > 0 ? dropped_fields : undefined,
      missing_required,
    };
  }

  const created = await createPilotRecord(supabase, {
    organizationId: membership.organizationId,
    userId: user.id,
    schema: resolved.schema,
    values,
    locale,
    webhookContext: { source: "pilot", actorUserId: user.id },
  });

  if (!created.ok) {
    return {
      ok: false,
      error: created.error,
      dropped_fields: dropped_fields.length > 0 ? dropped_fields : undefined,
    };
  }

  // Post-create verify — confirm the row is readable before reporting success.
  const verified = await getPilotRecord(supabase, {
    organizationId: membership.organizationId,
    schema: resolved.schema,
    recordId: created.recordId,
  });
  if (!verified.ok) {
    return {
      ok: false,
      error: verified.error || "Record was created but could not be re-read.",
      dropped_fields: dropped_fields.length > 0 ? dropped_fields : undefined,
    };
  }

  const result = created;

  const workspaceDefaultCurrency = await getWorkspaceDefaultCurrency(
    supabase,
    membership.organizationId,
  );

  let meta = buildRecordCreatedEditMeta(
    resolved.schema,
    verified.record,
    workspaceDefaultCurrency,
  );
  meta = { ...meta, reviewFinalized: false };

  const recordPermissions = buildPilotRecordPermissions(capabilities, [resolved.schema]);
  meta = {
    ...meta,
    fields: filterPilotRecordListFields(
      resolved.schema.id,
      resolved.schema.name,
      meta.fields,
      recordPermissions,
    ),
  };

  const calendar_note =
    resolved.schema.name === EVENTS_OBJECT_NAME
      ? formatCalendarConfirmNote(locale)
      : undefined;

  return {
    ok: true,
    schema_name: resolved.schema.name,
    record_id: result.recordId,
    record_name: verified.record.name || result.recordName,
    meta,
    calendar_note,
    dropped_fields: dropped_fields.length > 0 ? dropped_fields : undefined,
  };
}

async function resolveRecordForUpdate(
  supabase: Awaited<ReturnType<typeof createClient>>,
  organizationId: string,
  schema: CustomObjectSchemaListItem,
  schemas: CustomObjectSchemaListItem[],
  input: {
    record_id?: string;
    record_name?: string;
    user_message?: string;
    thread?: Pick<import("@/lib/operations/types").PilotChatThread, "messages">;
  },
  locale: AppLocale,
): Promise<{ ok: true; record: PilotRecordListItem } | { ok: false; error: string }> {
  if (input.user_message?.trim() && input.thread) {
    const { resolveRecordReferenceFromThread } = await import(
      "@/lib/operations/pilot-record-reference"
    );
    const ref = resolveRecordReferenceFromThread(
      input.user_message,
      input.thread,
      schemas,
    );
    if (ref && ref.objectName === schema.name) {
      return getPilotRecord(supabase, {
        organizationId,
        schema,
        recordId: ref.recordId,
      });
    }

    const { isThreadMeetingReferenceIntent, resolveThreadEventTarget } = await import(
      "@/lib/operations/resolve-thread-event-context"
    );
    if (schema.name === EVENTS_OBJECT_NAME && isThreadMeetingReferenceIntent(input.user_message)) {
      const eventTarget = resolveThreadEventTarget(
        input.thread,
        schemas,
        input.user_message,
        Intl.DateTimeFormat().resolvedOptions().timeZone,
      );
      if (eventTarget?.record.id?.trim()) {
        return getPilotRecord(supabase, {
          organizationId,
          schema,
          recordId: eventTarget.record.id,
        });
      }
    }
  }

  if (input.record_id?.trim()) {
    return getPilotRecord(supabase, {
      organizationId,
      schema,
      recordId: input.record_id.trim(),
    });
  }

  const recordName = input.record_name?.trim();
  if (!recordName) {
    return {
      ok: false,
      error: pilotRecordUpdateTargetMissing(locale),
    };
  }

  const listResult = await listPilotRecords(supabase, {
    organizationId,
    schema,
    limit: 500,
    filters: {
      textSearch: {
        label: `named "${recordName}"`,
        phrases: [recordName],
        matchScope: "record_name",
      },
    },
  });

  if (!listResult.ok) {
    return { ok: false, error: listResult.error };
  }

  const needle = recordName.toLowerCase();
  const exact = listResult.records.filter((row) => row.name.toLowerCase() === needle);
  const partial = listResult.records.filter((row) =>
    row.name.toLowerCase().includes(needle),
  );
  const matches = exact.length > 0 ? exact : partial;

  if (matches.length === 0) {
    return {
      ok: false,
      error: pilotRecordNotFound(locale, schema.name, recordName),
    };
  }

  if (matches.length > 1) {
    const messageNeedle = input.user_message?.trim().toLowerCase();
    if (messageNeedle) {
      const fromMessage = matches.filter((row) =>
        messageNeedle.includes(row.name.toLowerCase()),
      );
      if (fromMessage.length === 1) {
        return { ok: true, record: fromMessage[0]! };
      }
    }

    const names = matches
      .slice(0, 5)
      .map((row) => row.name)
      .join(", ");
    const suffix = matches.length > 5 ? ", …" : "";
    return {
      ok: false,
      error: pilotMultipleRecordsMatch(locale, schema.name, recordName, names, suffix),
    };
  }

  return { ok: true, record: matches[0]! };
}

export async function executeUpdateRecordTool(
  input: UpdateRecordToolInput,
  localeOverride?: AppLocale,
): Promise<UpdateRecordToolResult> {
  const locale = localeOverride ?? (await getAppLocale());
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: pilotMustSignInToUpdateRecords(locale) };
  }

  const { schemas, error: schemaError } = await loadPilotSchemas(
    supabase,
    membership.organizationId,
  );

  if (schemaError) {
    return { ok: false, error: schemaError };
  }

  const resolved = resolveObjectSchema(schemas, input.object_name, locale);
  if ("error" in resolved) {
    return { ok: false, error: resolved.error };
  }

  const capabilities = await getMemberPermissionCapabilities(
    supabase,
    membership.organizationId,
    user.id,
  );

  const updateDenied = assertCanUpdateRecord(capabilities, resolved.schema.id, locale);
  if (updateDenied) {
    return { ok: false, error: updateDenied };
  }

  const target = await resolveRecordForUpdate(
    supabase,
    membership.organizationId,
    resolved.schema,
    schemas,
    {
      record_id: input.record_id,
      record_name: input.record_name,
      user_message: input.user_message,
      thread: input.thread,
    },
    locale,
  );

  if (!target.ok) {
    return { ok: false, error: target.error };
  }

  if (input.user_message && isNoteFromEmailExchangesIntent(input.user_message)) {
    return {
      ok: false,
      error:
        locale === "fr"
          ? "Les notes d'échanges e-mail utilisent **create_note** après **list_gmail_messages** (from: OU to:). N'écrivez pas dans Description."
          : "Email-exchange notes use **create_note** after **list_gmail_messages** (from: OR to:). Do not write Description.",
    };
  }

  if (input.user_message && isRecordNoteWriteIntent(input.user_message)) {
    const noteBody = extractNoteBodyFromFields(input.fields);
    if (noteBody) {
      const saved = await savePilotRecordNote({
        organizationId: membership.organizationId,
        userId: user.id,
        schemaId: resolved.schema.id,
        recordId: target.record.id,
        body: noteBody,
      });
      if (!saved.ok) {
        return { ok: false, error: saved.error };
      }
      return {
        ok: true,
        schema_name: resolved.schema.name,
        record_id: target.record.id,
        record_name: target.record.name,
        changed_fields: [],
        diverted_to_note: true,
        message: pilotNoteCreatedOnRecord(locale, target.record.name),
      };
    }
  }

  const metaFields = serializeSchemaFieldsForMeta(resolved.schema);
  const existingValues = buildInitialRecordValues(
    {
      name: target.record.name,
      customData: target.record.customData as Record<string, string>,
    },
    metaFields,
    resolved.schema.name,
  );

  const timeZone = await getResolvedMemberTimezone(
    supabase,
    membership.organizationId,
    user.id,
  );

  const mappedUpdates = mergeAddressSubfieldsForSchema(
    input.fields ?? {},
    resolved.schema.fields,
    mapValuesToSchemaFields(input.fields ?? {}, resolved.schema.fields),
  );

  if (resolved.schema.name === EVENTS_OBJECT_NAME && input.user_message?.trim()) {
    const mergedForSchedule = applyEventScheduleFromUserMessage(
      { ...existingValues, ...mappedUpdates },
      input.user_message,
      new Date(),
      timeZone,
    );
    for (const key of [EVENT_START_DATETIME_FIELD, EVENT_END_DATETIME_FIELD] as const) {
      const value = mergedForSchedule[key]?.trim();
      if (value) {
        mappedUpdates[key] = value;
      }
    }
  }

  const dateUpdates = applyDateFieldsFromUserMessage(
    resolved.schema.fields,
    mappedUpdates,
    input.user_message,
    new Date(),
    timeZone,
    "update",
  );
  for (const [key, value] of Object.entries(dateUpdates)) {
    if (value?.trim() && dateUpdates[key] !== mappedUpdates[key]) {
      mappedUpdates[key] = value;
    }
  }

  const fieldKeys = Object.keys(mappedUpdates).filter((key) => mappedUpdates[key]?.trim());
  if (fieldKeys.length === 0) {
    return {
      ok: false,
      error: pilotUpdateFieldsRequired(locale),
    };
  }

  const mergedValues = { ...existingValues, ...mappedUpdates };

  const lookupResolved = await resolveLookupFieldValuesForCreate(
    supabase,
    membership.organizationId,
    resolved.schema,
    mergedValues,
    { allSchemas: schemas },
  );

  if (!lookupResolved.ok) {
    return { ok: false, error: lookupResolved.error };
  }

  const values = sanitizeRecordValues(
    resolved.schema.id,
    resolved.schema.fields,
    lookupResolved.values,
    capabilities,
  );

  const { updatePilotRecordWithEventCalendarSync } = await import(
    "@/lib/integrations/google/event-calendar-sync"
  );

  const updated = await updatePilotRecordWithEventCalendarSync(supabase, {
    organizationId: membership.organizationId,
    userId: user.id,
    schema: resolved.schema,
    recordId: target.record.id,
    values,
    webhookContext: { source: "pilot", actorUserId: user.id },
  });

  if (!updated.ok) {
    return { ok: false, error: updated.error };
  }

  const changedFields = resolved.schema.fields
    .filter((field) => field.apiName in mappedUpdates)
    .map((field) => field.name);

  let message = formatUpdateSuccessMessage(
    locale,
    resolved.schema.name,
    updated.record.name,
    changedFields,
    mappedUpdates,
    resolved.schema.fields,
    { schemaId: resolved.schema.id, recordId: target.record.id },
  );

  if (resolved.schema.name === EVENTS_OBJECT_NAME) {
    if (updated.eventCalendarSyncWarning) {
      message = `${message} Google Calendar was not updated: ${updated.eventCalendarSyncWarning}`;
    } else if (updated.eventCalendarSync) {
      message = `${message} Google Calendar updated.`;
    }
  }

  return {
    ok: true,
    schema_name: resolved.schema.name,
    record_id: target.record.id,
    record_name: updated.record.name,
    changed_fields: changedFields,
    message,
  };
}

export async function executeDeleteRecordTool(
  input: DeleteRecordToolInput,
  localeOverride?: AppLocale,
): Promise<DeleteRecordToolResult> {
  const locale = localeOverride ?? (await getAppLocale());
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: pilotMustSignInToDeleteRecords(locale) };
  }

  const { schemas, error: schemaError } = await loadPilotSchemas(
    supabase,
    membership.organizationId,
  );

  if (schemaError) {
    return { ok: false, error: schemaError };
  }

  const resolved = resolveObjectSchema(schemas, input.object_name, locale);
  if ("error" in resolved) {
    return { ok: false, error: resolved.error };
  }

  const capabilities = await getMemberPermissionCapabilities(
    supabase,
    membership.organizationId,
    user.id,
  );

  const deleteDenied = assertCanDeleteRecord(capabilities, resolved.schema.id, locale);
  if (deleteDenied) {
    return { ok: false, error: deleteDenied };
  }

  let recordId = input.record_id?.trim() || null;
  let recordName = input.record_name?.trim() || null;

  if (!recordId) {
    if (!recordName) {
      return {
        ok: false,
        error: pilotRecordDeleteTargetMissing(locale),
      };
    }
    const listResult = await listPilotRecords(supabase, {
      organizationId: membership.organizationId,
      schema: resolved.schema,
      limit: 500,
      filters: {
        textSearch: {
          label: `named "${recordName}"`,
          phrases: [recordName],
          matchScope: "record_name",
        },
      },
    });
    if (!listResult.ok) {
      return { ok: false, error: listResult.error };
    }
    const needle = recordName.toLowerCase();
    const matches = listResult.records.filter((r) => r.name.toLowerCase() === needle);
    if (matches.length === 0) {
      return {
        ok: false,
        error: pilotRecordNotFoundByName(locale, resolved.schema.name, recordName),
      };
    }
    if (matches.length > 1) {
      return {
        ok: false,
        error: pilotMultipleRecordsMatchByName(locale, resolved.schema.name, recordName),
      };
    }
    recordId = matches[0]!.id;
    recordName = matches[0]!.name;
  }

  let calendarWarning: string | undefined;
  if (resolved.schema.name === EVENTS_OBJECT_NAME && recordId) {
    const { deleteGoogleCalendarEventForPilotRecord } = await import(
      "@/lib/integrations/google/event-calendar-sync"
    );
    const calendarDelete = await deleteGoogleCalendarEventForPilotRecord(supabase, {
      organizationId: membership.organizationId,
      schema: resolved.schema,
      recordId,
      actingUserId: user.id,
    });
    if (!calendarDelete.ok) {
      console.error("[executeDeleteRecordTool] Google Calendar delete", calendarDelete.error);
      calendarWarning =
        "The linked Google Calendar event could not be removed — please delete it from your calendar manually.";
    }
  }

  const deleted = await deletePilotRecord(supabase, {
    organizationId: membership.organizationId,
    schemaId: resolved.schema.id,
    recordId,
    schema: resolved.schema,
    webhookContext: { source: "pilot", actorUserId: user.id },
    actorUserId: user.id,
  });

  if (!deleted.ok) {
    return { ok: false, error: deleted.error };
  }

  return {
    ok: true,
    schema_name: resolved.schema.name,
    record_id: recordId ?? undefined,
    record_name: recordName ?? undefined,
    warning: calendarWarning,
  };
}
