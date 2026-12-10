import {
  createPilotRecordAction,
  listPilotRecordsAction,
} from "@/app/[locale]/dashboard/operations/actions";
import {
  formatCalendarConfirmNote,
  formatCreateDraftIntro,
  formatMissingRequiredPrompt as formatMissingRequiredPromptLocalized,
  pilotCouldntCreateRecord,
  pilotDraftObjectGone,
  pilotDraftTypeUnavailable,
  pilotEmptyMessageHint,
  pilotFindNeedsFilters,
  pilotNoRecordsFiltered,
  pilotNoRecordsYet,
  pilotObjectAccessDenied,
  pilotPlainLanguageHint,
  pilotSlashNotWired,
  pilotUnknownSlashCommand,
} from "@/lib/ai/pilot-ui-messages";
import { formatObjectSingular } from "@/lib/operations/format-object-label";
import {
  applyContactNameSplit,
  applyFreeTextAsName,
  getMissingRequiredFields,
  parseFieldValuesFromText,
} from "@/lib/operations/field-values";
import {
  mergeCreateValues,
  parseCreateCommandArgs,
  type ParsedCreateCommand,
} from "@/lib/operations/parse-create-command";
import { parseListFindArgs } from "@/lib/operations/parse-list-find-args";
import { parseMultipleObjectsFromMessage } from "@/lib/operations/pilot-query-intent";
import { searchRecordsAcrossSchemas } from "@/lib/operations/pilot-cross-schema-search";
import {
  applyPilotPostFetchFilters,
  describePilotFilters,
  extractCompoundCriteriaFromFilterText,
  parsePilotRecordFilters,
  pilotFiltersNeedPostFetch,
  reconcileFiltersWithAttachmentCriteria,
} from "@/lib/operations/pilot-record-filters";
import { isSlashCommand, parseSlashInput } from "@/lib/operations/parse-slash";
import {
  buildRecordCreatedEditMeta,
  buildRecordListMeta,
} from "@/lib/operations/record-display";
import { EVENTS_OBJECT_NAME } from "@/lib/workspace/events-schema";
import { resolveObjectSchema } from "@/lib/operations/resolve-object-schema";
import {
  isCompaniesObjectName,
  tryCompanyCreateGateTurn,
} from "@/lib/integrations/registry/pilot/company-create-flow";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";
import type { AppLocale } from "@/i18n/config";
import { getAppLocale } from "@/lib/i18n/locale";
import { formatPilotRecordSaveError } from "@/lib/operations/pilot-record-save-errors";
import { findSlashCommand } from "@/lib/operations/slash-commands";
import type {
  PilotChatThread,
  PilotCreateDraft,
  PilotMessageMeta,
  PilotToolCall,
} from "@/lib/operations/types";
import { createClient } from "@/lib/supabase/server";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { getWorkspaceDefaultCurrency } from "@/lib/workspace/workspace-settings";
import { getMemberPermissionCapabilities } from "@/lib/workspace/member-permissions";
import {
  applyPermissionsToRecordCard,
  buildPilotRecordPermissions,
  filterPilotRecordListFields,
} from "@/lib/operations/member-record-permissions";

export type PilotHandlerResult = {
  content: string;
  toolCalls?: PilotToolCall[];
  createDraft?: PilotCreateDraft | null;
  meta?: PilotMessageMeta;
};

function tool(name: string, status: PilotToolCall["status"] = "done"): PilotToolCall {
  return { name, status };
}

async function handleListOrFind(
  schemas: CustomObjectSchemaListItem[],
  allSchemas: CustomObjectSchemaListItem[],
  args: string,
  mode: "list" | "find",
  locale: AppLocale,
): Promise<PilotHandlerResult> {
  const multi = parseMultipleObjectsFromMessage(`${mode} ${args}`, schemas);
  if (multi && multi.schemas.length >= 2 && mode === "list") {
    const cross = await searchRecordsAcrossSchemas({
      schemas: multi.schemas,
      userMessage: multi.filterText || undefined,
    });
    if (!cross.ok) {
      return { content: cross.error, toolCalls: [tool("resolve_schema")] };
    }

    const filterPart = cross.filterDescription
      ? ` · ${cross.filterDescription}`
      : "";
    const countLabel = `${cross.count}${cross.meta.hasMore ? "+" : ""}`;

    return {
      content: `**${multi.label}** (${countLabel})${filterPart}`,
      toolCalls: [tool("resolve_schema"), tool("query_records")],
      createDraft: null,
      meta: cross.meta,
    };
  }

  const parsed = parseListFindArgs(args, schemas, { mode });

  if (mode === "find" && !parsed.objectHint?.trim() && parsed.filterText.trim()) {
    const cross = await searchRecordsAcrossSchemas({
      schemas,
      userMessage: parsed.filterText.trim(),
    });
    if (!cross.ok) {
      return { content: cross.error, toolCalls: [tool("resolve_schema")] };
    }

    const filterPart = cross.filterDescription ? ` · ${cross.filterDescription}` : "";
    const countLabel = `${cross.count}${cross.meta.hasMore ? "+" : ""}`;
    const label =
      locale === "fr"
        ? "Résultats dans l'espace"
        : "Matches across workspace";

    if (cross.count === 0) {
      return {
        content:
          locale === "fr"
            ? `Aucun enregistrement ne correspond à « ${parsed.filterText.trim()} ».`
            : `No records match "${parsed.filterText.trim()}".`,
        toolCalls: [tool("resolve_schema"), tool("query_records")],
        createDraft: null,
      };
    }

    return {
      content: `**${label}** (${countLabel})${filterPart}`,
      toolCalls: [tool("resolve_schema"), tool("query_records")],
      createDraft: null,
      meta: cross.meta,
    };
  }

  const resolved = resolveObjectSchema(schemas, parsed.objectHint?.trim() || null, locale);
  if ("error" in resolved) {
    if (parsed.objectHint?.trim()) {
      const inAll = resolveObjectSchema(allSchemas, parsed.objectHint.trim(), locale);
      if (!("error" in inAll)) {
        return {
          content: pilotObjectAccessDenied(locale),
          toolCalls: [tool("resolve_schema")],
        };
      }
    }
    return { content: resolved.error, toolCalls: [tool("resolve_schema")] };
  }

  let filters = parsePilotRecordFilters(
    resolved.schema,
    parsed.filterText,
    parsed.fieldFilters,
    mode === "find" ? { textSearchScope: "record_name" } : undefined,
  );
  const compound = extractCompoundCriteriaFromFilterText(
    parsed.filterText,
    resolved.schema,
    allSchemas,
  );
  if (compound.hasRelatedFilters.length > 0 || compound.hasAttachments != null) {
    filters = {
      ...filters,
      hasRelated: compound.hasRelatedFilters[0] ?? filters.hasRelated,
      hasRelatedFilters: compound.hasRelatedFilters,
      hasAttachments: compound.hasAttachments ?? filters.hasAttachments,
    };
  }
  filters = reconcileFiltersWithAttachmentCriteria(
    resolved.schema,
    filters,
    `${mode} ${args}`,
  );
  let filterDescription = describePilotFilters(filters);
  const hasFilters =
    Boolean(filters.dateRange) ||
    filters.fields.length > 0 ||
    Boolean(filters.textSearch?.phrases.length) ||
    pilotFiltersNeedPostFetch(filters);

  if (mode === "find" && !hasFilters) {
    return {
      content: pilotFindNeedsFilters(locale),
      toolCalls: [tool("resolve_schema")],
    };
  }

  const listResult = await listPilotRecordsAction({
    schemaId: resolved.schema.id,
    filters: hasFilters
      ? {
          dateRange: filters.dateRange,
          fieldFilters: filters.fields,
          textSearch: filters.textSearch,
        }
      : undefined,
  });
  if (!listResult.ok) {
    return {
      content: `${listResult.error}`,
      toolCalls: [tool("resolve_schema"), tool("query_records", "pending")],
    };
  }

  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();

  let records = listResult.records;
  if (pilotFiltersNeedPostFetch(filters)) {
    records = await applyPilotPostFetchFilters(supabase, {
      organizationId: membership.organizationId,
      parentSchema: resolved.schema,
      records,
      filters,
      schemas: allSchemas,
    });
  }

  if (
    mode === "find" &&
    records.length === 0 &&
    hasFilters &&
    filters.textSearch &&
    (filters.textSearch.matchScope ?? "record_name") === "record_name"
  ) {
    const broadFilters = {
      ...filters,
      textSearch: { ...filters.textSearch, matchScope: "all_fields" as const },
    };
    const retryResult = await listPilotRecordsAction({
      schemaId: resolved.schema.id,
      filters: {
        dateRange: broadFilters.dateRange,
        fieldFilters: broadFilters.fields,
        textSearch: broadFilters.textSearch,
      },
    });
    if (retryResult.ok) {
      let broadRecords = retryResult.records;
      if (pilotFiltersNeedPostFetch(broadFilters)) {
        broadRecords = await applyPilotPostFetchFilters(supabase, {
          organizationId: membership.organizationId,
          parentSchema: resolved.schema,
          records: broadRecords,
          filters: broadFilters,
          schemas: allSchemas,
        });
      }
      if (broadRecords.length > 0) {
        records = broadRecords;
        filters = broadFilters;
        filterDescription = describePilotFilters(filters);
      }
    }
  }

  if (records.length === 0) {
    return {
      content: hasFilters
        ? pilotNoRecordsFiltered(locale, resolved.schema.name, filterDescription ?? "")
        : pilotNoRecordsYet(locale, resolved.schema.name),
      toolCalls: [tool("resolve_schema"), tool("query_records")],
      createDraft: null,
    };
  }
  const workspaceDefaultCurrency = await getWorkspaceDefaultCurrency(
    supabase,
    membership.organizationId,
  );
  const recordListMeta = buildRecordListMeta(resolved.schema, records, {
    workspaceDefaultCurrency,
    limit: 25,
  });
  const countLabel = `${records.length}${recordListMeta.hasMore ? "+" : ""}`;
  const filterSuffix = filterDescription ? ` · ${filterDescription}` : "";

  return {
    content: `**${resolved.schema.name}** (${countLabel})${filterSuffix}`,
    toolCalls: [tool("resolve_schema"), tool("query_records")],
    createDraft: null,
    meta: recordListMeta,
  };
}

async function tryCompleteCreate(
  schema: CustomObjectSchemaListItem,
  values: Record<string, string>,
  locale: AppLocale,
): Promise<PilotHandlerResult> {
  const result = await createPilotRecordAction({
    schemaId: schema.id,
    values,
  });

  if (!result.ok) {
    return {
      content: pilotCouldntCreateRecord(
        locale,
        formatPilotRecordSaveError(result.error, locale),
      ),
      toolCalls: [tool("resolve_schema"), tool("upsert_record", "pending")],
      createDraft: {
        schemaId: schema.id,
        schemaName: schema.name,
        values,
      },
    };
  }

  const missing = getMissingRequiredFields(schema, values);
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const workspaceDefaultCurrency = await getWorkspaceDefaultCurrency(
    supabase,
    membership.organizationId,
  );
  const meta = buildRecordCreatedEditMeta(schema, result.record, workspaceDefaultCurrency);
  meta.reviewFinalized = false;

  // Enforce field-level readability on the create payload too (record_created meta),
  // so users never see fields they don't have read access to.
  const capabilities = await getMemberPermissionCapabilities(
    supabase,
    membership.organizationId,
    membership.userId,
  );
  const permissions = buildPilotRecordPermissions(capabilities, [schema]);
  meta.fields = filterPilotRecordListFields(
    schema.id,
    schema.name,
    meta.fields,
    permissions,
  );
  meta.records = meta.records.map((card) =>
    applyPermissionsToRecordCard(card, schema, capabilities),
  );

  const singular = formatObjectSingular(schema.name, locale);
  const missingHint =
    missing.length > 0
      ? formatMissingRequiredPromptLocalized(locale, schema, values, missing)
      : null;

  const intro = formatCreateDraftIntro(locale, singular, missing.length > 0);

  const calendarNote =
    schema.name === EVENTS_OBJECT_NAME ? formatCalendarConfirmNote(locale) : null;

  return {
    content: [intro, missingHint, calendarNote].filter(Boolean).join("\n\n"),
    toolCalls: [tool("resolve_schema"), tool("upsert_record")],
    createDraft: null,
    meta,
  };
}

function collectCreateValues(
  schema: CustomObjectSchemaListItem,
  sourceText: string,
  existing: Record<string, string>,
  parsed: ParsedCreateCommand,
): Record<string, string> {
  let values = { ...existing };
  values = mergeCreateValues(schema, values, parsed, sourceText);
  values = {
    ...values,
    ...parseFieldValuesFromText(sourceText, schema.fields),
  };
  values = applyFreeTextAsName(parsed.freeText, schema, values);
  return applyContactNameSplit(values, schema);
}

/** Shared create path for `/create` and natural-language create intents. */
export async function runPilotCreateFromArgs(
  schemas: CustomObjectSchemaListItem[],
  allSchemas: CustomObjectSchemaListItem[],
  args: string,
  existingDraft: PilotCreateDraft | null | undefined,
  thread: Pick<PilotChatThread, "messages" | "createDraft"> = { messages: [], createDraft: null },
): Promise<PilotHandlerResult> {
  const locale = await getAppLocale();
  return handleCreate(schemas, allSchemas, args, existingDraft, locale, thread);
}

async function handleCreate(
  schemas: CustomObjectSchemaListItem[],
  allSchemas: CustomObjectSchemaListItem[],
  args: string,
  existingDraft: PilotCreateDraft | null | undefined,
  locale: AppLocale,
  thread: Pick<PilotChatThread, "messages" | "createDraft">,
): Promise<PilotHandlerResult> {
  const parsed = parseCreateCommandArgs(args, schemas);

  let schema: CustomObjectSchemaListItem;
  if (parsed.objectHint) {
    const resolved = resolveObjectSchema(schemas, parsed.objectHint, locale);
    if ("error" in resolved) {
      const inAll = resolveObjectSchema(allSchemas, parsed.objectHint.trim(), locale);
      if (!("error" in inAll)) {
        return {
          content: pilotObjectAccessDenied(locale),
          toolCalls: [tool("resolve_schema")],
        };
      }
      return { content: resolved.error, toolCalls: [tool("resolve_schema")] };
    }
    schema = resolved.schema;
  } else if (existingDraft) {
    const fromDraft = schemas.find((s) => s.id === existingDraft.schemaId);
    if (!fromDraft) {
      return {
        content: pilotDraftObjectGone(locale),
        createDraft: null,
      };
    }
    schema = fromDraft;
  } else {
    const resolved = resolveObjectSchema(schemas, null, locale);
    if ("error" in resolved) {
      return { content: resolved.error, toolCalls: [tool("resolve_schema")] };
    }
    schema = resolved.schema;
  }

  const existing =
    existingDraft && existingDraft.schemaId === schema.id ? { ...existingDraft.values } : {};

  const values = collectCreateValues(schema, args, existing, parsed);

  if (isCompaniesObjectName(schema.name, schemas, locale) && !existingDraft) {
    const membership = await requireWorkspaceMembership();
    const gate = await tryCompanyCreateGateTurn({
      userText: `/create ${args}`.trim(),
      thread,
      schemas,
      allSchemas,
      organizationId: membership.organizationId,
      userId: membership.userId,
      pilotModel: null,
      locale,
      slashArgs: args,
    });
    if (gate) {
      return gate;
    }
  }

  return tryCompleteCreate(schema, values, locale);
}

async function handleDraftContinuation(
  schemas: CustomObjectSchemaListItem[],
  draft: PilotCreateDraft,
  text: string,
  locale: AppLocale,
): Promise<PilotHandlerResult> {
  const schema = schemas.find((s) => s.id === draft.schemaId);
  if (!schema) {
    return {
      content: pilotDraftTypeUnavailable(locale),
      createDraft: null,
    };
  }

  const parsed = parseCreateCommandArgs(text, schemas);
  const values = collectCreateValues(schema, text, draft.values, parsed);

  return tryCompleteCreate(schema, values, locale);
}

export async function handlePilotMessage(
  userText: string,
  thread: PilotChatThread,
  schemas: CustomObjectSchemaListItem[],
  allSchemas: CustomObjectSchemaListItem[] | undefined,
  locale: AppLocale,
): Promise<PilotHandlerResult> {
  const trimmed = userText.trim();
  if (!trimmed) {
    return { content: pilotEmptyMessageHint(locale) };
  }

  const schemaUniverse = allSchemas ?? schemas;

  const slash = parseSlashInput(trimmed);

  if (slash) {
    const cmd = findSlashCommand(slash.command, locale);
    if (!cmd) {
      return {
        content: pilotUnknownSlashCommand(locale, slash.command),
      };
    }

    if (cmd.id === "guide" || cmd.id === "help") {
      // /guide is handled earlier in runPilotTurn; if we land here, show short tip.
      return {
        content:
          locale === "fr"
            ? "Utilisez `/guide <votre question>` pour l'aide plateforme, ou posez la question en langage naturel."
            : "Use `/guide <your question>` for platform help, or ask in plain language.",
        createDraft: thread.createDraft ?? null,
      };
    }

    if (cmd.id === "list") {
      return handleListOrFind(schemas, schemaUniverse, slash.args, "list", locale);
    }

    if (cmd.id === "create") {
      return handleCreate(schemas, schemaUniverse, slash.args, thread.createDraft, locale, thread);
    }

    if (cmd.id === "find") {
      return handleListOrFind(schemas, schemaUniverse, slash.args, "find", locale);
    }

    return {
      content: pilotUnknownSlashCommand(locale, cmd.name),
    };
  }

  if (thread.createDraft && !isSlashCommand(trimmed)) {
    return handleDraftContinuation(schemas, thread.createDraft, trimmed, locale);
  }

  return {
    content: pilotPlainLanguageHint(locale),
    createDraft: thread.createDraft ?? null,
  };
}
