import { randomUUID } from "node:crypto";

import { executeCreateRecordTool } from "@/lib/ai/execute-pilot-tools";
import {
  formatCompanyCreateModeChoiceIntro,
  formatCompanyCreateRegistryFallbackNotice,
  formatCompanyCreateRegistrySearchErrorNotice,
  formatCompanyCreateRegistryPickIntro,
  formatCreateSuccessMessage,
} from "@/lib/ai/pilot-ui-messages";
import type { AppLocale } from "@/i18n/config";
import { searchCompanies, searchCompanyBySiren } from "@/lib/integrations/registry";
import { mapRechercheCompanyToPatch } from "@/lib/integrations/registry/field-mapper";
import { formatCompanySearchRows } from "@/lib/integrations/registry/registry-search-format";
import { setFieldsProvenance } from "@/lib/integrations/registry/provenance";
import { requireUserRegistryQuota } from "@/lib/integrations/registry/user-quota";
import { isRegistryError } from "@/lib/integrations/registry/errors";
import type { EnrichmentPatch, RechercheEntrepriseCompany } from "@/lib/integrations/registry/types";
import { getWorkspaceRegistrySettings } from "@/lib/integrations/registry/workspace-settings";
import {
  applyFreeTextAsName,
  parseFieldValuesFromText,
} from "@/lib/operations/field-values";
import type { PilotHandlerResult } from "@/lib/operations/pilot-message-handler";
import {
  mergeCreateValues,
  parseCreateCommandArgs,
} from "@/lib/operations/parse-create-command";
import { isSlashCommand, parseSlashInput } from "@/lib/operations/parse-slash";
import { resolveObjectSchema } from "@/lib/operations/resolve-object-schema";
import type {
  PilotChatThread,
  PilotCompanyCreateFlowMeta,
  PilotMessage,
  PilotRecordCreatedMeta,
  PilotToolCall,
} from "@/lib/operations/types";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

export const COMPANIES_OBJECT_NAME = "Companies";

export type ParsedCompaniesCreateIntent = {
  companyName: string;
  fields: Record<string, string>;
  userMessage: string;
};

export type CompanyCreateFlowContinueInput =
  | { action: "select_mode"; mode: "standard" | "enriched" }
  | { action: "select_registry"; siren: string };

function tool(name: string, status: PilotToolCall["status"] = "done"): PilotToolCall {
  return { name, status };
}

function patchToFieldStrings(patch: EnrichmentPatch): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(patch)) {
    if (value == null) continue;
    const trimmed = String(value).trim();
    if (trimmed) out[key] = trimmed;
  }
  return out;
}

export function mergeUserFieldsWithRegistryPatch(
  userFields: Record<string, string>,
  patch: EnrichmentPatch,
): Record<string, string> {
  const merged = patchToFieldStrings(patch);
  for (const [key, value] of Object.entries(userFields)) {
    if (value?.trim()) {
      merged[key] = value.trim();
    }
  }
  return merged;
}

function registryFieldKeysFromPatch(
  patch: EnrichmentPatch,
  userFields: Record<string, string>,
): string[] {
  const patchFields = patchToFieldStrings(patch);
  return Object.keys(patchFields).filter((key) => {
    const userValue = userFields[key]?.trim();
    return !userValue && Boolean(patchFields[key]?.trim());
  });
}

export function resolveCompaniesSchema(
  schemas: CustomObjectSchemaListItem[],
  locale: AppLocale,
): CustomObjectSchemaListItem | null {
  const resolved = resolveObjectSchema(schemas, COMPANIES_OBJECT_NAME, locale);
  if ("error" in resolved) {
    return null;
  }
  return resolved.schema;
}

export function isCompaniesObjectName(
  name: string,
  schemas?: CustomObjectSchemaListItem[],
  locale: AppLocale = "en",
): boolean {
  if (name.trim().toLowerCase() === COMPANIES_OBJECT_NAME.toLowerCase()) {
    return true;
  }
  if (!schemas?.length) {
    return false;
  }
  const resolved = resolveObjectSchema(schemas, name, locale);
  if ("error" in resolved) {
    return false;
  }
  return resolved.schema.apiName.toLowerCase() === "companies";
}

export function parseCompaniesCreateFromSlash(
  args: string,
  schemas: CustomObjectSchemaListItem[],
): ParsedCompaniesCreateIntent | null {
  const schema = resolveCompaniesSchema(schemas, "en");
  if (!schema) return null;

  const parsed = parseCreateCommandArgs(args, schemas);
  // Keep raw key:value pairs (e.g. website: acme.fr) even when the field is
  // not declared on the schema; schema-mapped values win on conflict.
  let values: Record<string, string> = { ...parsed.fieldValues };
  values = mergeCreateValues(schema, values, parsed, args);
  values = {
    ...values,
    ...parseFieldValuesFromText(args, schema.fields),
  };
  values = applyFreeTextAsName(parsed.freeText, schema, values);

  const companyName =
    values.name?.trim() ||
    parsed.freeText?.trim() ||
    values.company_name?.trim() ||
    "";
  if (!companyName) return null;

  if (!values.name?.trim()) {
    values.name = companyName;
  }

  return { companyName, fields: values, userMessage: args };
}

export function findPendingCompanyCreateFlow(
  thread: Pick<PilotChatThread, "messages">,
): { messageId: string; meta: PilotCompanyCreateFlowMeta } | null {
  for (let i = thread.messages.length - 1; i >= 0; i -= 1) {
    const message = thread.messages[i];
    if (message?.role !== "assistant") continue;
    if (message.meta?.type === "company_create_flow") {
      return { messageId: message.id, meta: message.meta };
    }
    break;
  }
  return null;
}

export function buildCompanyCreateModeChoiceResult(input: {
  parsed: ParsedCompaniesCreateIntent;
  sourceUserMessageId: string;
  registryEnabled: boolean;
  locale: AppLocale;
}): PilotHandlerResult {
  const requestId = randomUUID();
  const meta: PilotCompanyCreateFlowMeta = {
    type: "company_create_flow",
    step: "mode_choice",
    requestId,
    sourceUserMessageId: input.sourceUserMessageId,
    parsed: {
      companyName: input.parsed.companyName,
      fields: input.parsed.fields,
    },
    registryEnabled: input.registryEnabled,
  };

  return {
    content: formatCompanyCreateModeChoiceIntro(input.locale, input.parsed.companyName),
    toolCalls: [tool("resolve_schema")],
    createDraft: null,
    meta,
  };
}

async function createCompanyWithFields(input: {
  fields: Record<string, string>;
  userMessage: string;
  locale: AppLocale;
  organizationId: string;
  userId: string;
  companySchema?: CustomObjectSchemaListItem | null;
  registryPatch?: EnrichmentPatch;
  userFields?: Record<string, string>;
}): Promise<PilotHandlerResult> {
  const result = await executeCreateRecordTool(
    {
      object_name: COMPANIES_OBJECT_NAME,
      fields: input.fields,
      user_message: input.userMessage,
    },
    input.locale,
  );

  if (!result.ok) {
    return {
      content: result.error ?? "Couldn't create the company.",
      toolCalls: [tool("resolve_schema"), tool("upsert_record", "pending")],
      createDraft: input.companySchema
        ? {
            schemaId: input.companySchema.id,
            schemaName: input.companySchema.name,
            values: input.fields,
          }
        : null,
    };
  }

  if (
    input.registryPatch &&
    result.record_id &&
    input.userFields
  ) {
    const registryKeys = registryFieldKeysFromPatch(input.registryPatch, input.userFields);
    if (registryKeys.length > 0) {
      try {
        await setFieldsProvenance({
          organizationId: input.organizationId,
          recordId: result.record_id,
          fieldApiNames: registryKeys,
          source: "registry",
        });
      } catch (err) {
        console.error("[company-create-flow] provenance", err);
      }
    }
  }

  return {
    content: formatCreateSuccessMessage(
      input.locale,
      COMPANIES_OBJECT_NAME,
      result.record_name ?? input.fields.name ?? "Company",
    ),
    toolCalls: [tool("resolve_schema"), tool("upsert_record"), tool("search_registry_companies")],
    createDraft: null,
    meta: result.meta?.type === "record_created" ? result.meta : undefined,
  };
}

async function executeStandardCompanyCreate(input: {
  parsed: ParsedCompaniesCreateIntent;
  locale: AppLocale;
  organizationId: string;
  userId: string;
  companySchema?: CustomObjectSchemaListItem | null;
  fallbackNotice?: string;
}): Promise<PilotHandlerResult> {
  const created = await createCompanyWithFields({
    fields: input.parsed.fields,
    userMessage: input.parsed.userMessage,
    locale: input.locale,
    organizationId: input.organizationId,
    userId: input.userId,
    companySchema: input.companySchema,
  });

  if (input.fallbackNotice?.trim() && created.content) {
    return {
      ...created,
      content: `${input.fallbackNotice}\n\n${created.content}`,
    };
  }

  return created;
}

async function searchRegistryForCompanyCreate(
  query: string,
): Promise<
  | { status: "ok"; companies: RechercheEntrepriseCompany[] }
  | { status: "empty" }
  | { status: "failed"; err: unknown }
> {
  try {
    const result = await searchCompanies({ query, perPage: 10 });
    if (result.companies.length === 0) {
      return { status: "empty" };
    }
    return { status: "ok", companies: result.companies };
  } catch (err) {
    return { status: "failed", err };
  }
}

async function resolveRegistryCompanyForCreate(input: {
  companyName: string;
  siren?: string;
}): Promise<
  | { status: "ok"; company: RechercheEntrepriseCompany }
  | { status: "not_found" }
  | { status: "failed"; err: unknown }
> {
  try {
    if (input.siren?.trim()) {
      const company = await searchCompanyBySiren(input.siren.trim());
      if (!company) {
        return { status: "not_found" };
      }
      return { status: "ok", company };
    }
    const result = await searchCompanies({ query: input.companyName, perPage: 10 });
    if (result.companies.length !== 1) {
      return { status: "not_found" };
    }
    const company = result.companies[0];
    if (!company) {
      return { status: "not_found" };
    }
    return { status: "ok", company };
  } catch (err) {
    return { status: "failed", err };
  }
}

async function createFromRegistryCompany(input: {
  company: RechercheEntrepriseCompany;
  parsed: ParsedCompaniesCreateIntent;
  locale: AppLocale;
  organizationId: string;
  userId: string;
  companySchema?: CustomObjectSchemaListItem | null;
}): Promise<PilotHandlerResult> {
  const patch = await mapRechercheCompanyToPatch(input.company, { includeIndustry: true });
  const fields = mergeUserFieldsWithRegistryPatch(input.parsed.fields, patch);
  return createCompanyWithFields({
    fields,
    userMessage: input.parsed.userMessage,
    locale: input.locale,
    organizationId: input.organizationId,
    userId: input.userId,
    companySchema: input.companySchema,
    registryPatch: patch,
    userFields: input.parsed.fields,
  });
}

export async function continueCompanyCreateFlow(input: {
  meta: PilotCompanyCreateFlowMeta;
  continue: CompanyCreateFlowContinueInput;
  parsed: ParsedCompaniesCreateIntent;
  locale: AppLocale;
  organizationId: string;
  userId: string;
  companySchema?: CustomObjectSchemaListItem | null;
}): Promise<PilotHandlerResult> {
  const { meta, parsed, locale, organizationId, userId, companySchema } = input;

  if (input.continue.action === "select_mode") {
    if (input.continue.mode === "standard") {
      return executeStandardCompanyCreate({
        parsed,
        locale,
        organizationId,
        userId,
        companySchema,
      });
    }

    try {
      await requireUserRegistryQuota({ organizationId, userId });
    } catch (err) {
      const message = isRegistryError(err)
        ? err.message
        : locale === "fr"
          ? "Quota registre dépassé."
          : "Registry quota exceeded.";
      return { content: message, createDraft: null };
    }

    const search = await searchRegistryForCompanyCreate(parsed.companyName);
    if (search.status === "failed") {
      const notice = formatCompanyCreateRegistrySearchErrorNotice(
        locale,
        parsed.companyName,
        search.err,
      );
      return executeStandardCompanyCreate({
        parsed,
        locale,
        organizationId,
        userId,
        companySchema,
        fallbackNotice: notice,
      });
    }
    if (search.status === "empty") {
      const notice = formatCompanyCreateRegistryFallbackNotice(locale, parsed.companyName);
      return executeStandardCompanyCreate({
        parsed,
        locale,
        organizationId,
        userId,
        companySchema,
        fallbackNotice: notice,
      });
    }

    if (search.companies.length === 1) {
      return createFromRegistryCompany({
        company: search.companies[0]!,
        parsed,
        locale,
        organizationId,
        userId,
        companySchema,
      });
    }

    const registryMatches = formatCompanySearchRows(search.companies.slice(0, 8));
    const flowMeta: PilotCompanyCreateFlowMeta = {
      ...meta,
      step: "registry_pick",
      selectedMode: "enriched",
      registryMatches,
    };

    return {
      content: formatCompanyCreateRegistryPickIntro(locale, registryMatches.length),
      toolCalls: [tool("resolve_schema"), tool("search_registry_companies")],
      createDraft: null,
      meta: flowMeta,
    };
  }

  const resolved = await resolveRegistryCompanyForCreate({
    companyName: parsed.companyName,
    siren: input.continue.siren,
  });
  if (resolved.status === "failed") {
    const notice = formatCompanyCreateRegistrySearchErrorNotice(
      locale,
      parsed.companyName,
      resolved.err,
    );
    return executeStandardCompanyCreate({
      parsed,
      locale,
      organizationId,
      userId,
      companySchema,
      fallbackNotice: notice,
    });
  }
  if (resolved.status === "not_found") {
    const notice = formatCompanyCreateRegistryFallbackNotice(locale, parsed.companyName);
    return executeStandardCompanyCreate({
      parsed,
      locale,
      organizationId,
      userId,
      companySchema,
      fallbackNotice: notice,
    });
  }

  return createFromRegistryCompany({
    company: resolved.company,
    parsed,
    locale,
    organizationId,
    userId,
    companySchema,
  });
}

export function flowMetaToParsedIntent(meta: PilotCompanyCreateFlowMeta): ParsedCompaniesCreateIntent {
  return {
    companyName: meta.parsed.companyName,
    fields: meta.parsed.fields,
    userMessage: meta.parsed.companyName,
  };
}

/**
 * Deterministic company-create entry — used only by the `/create` slash
 * command (slashArgs) and by callers that already extracted the company
 * fields (preParsed, e.g. the start_company_create agent tool). Natural
 * language goes through the agent loop.
 */
export async function tryCompanyCreateGateTurn(input: {
  userText: string;
  thread: Pick<PilotChatThread, "messages" | "createDraft">;
  schemas: CustomObjectSchemaListItem[];
  allSchemas: CustomObjectSchemaListItem[];
  organizationId: string;
  userId: string;
  pilotModel: string | null;
  locale: AppLocale;
  sourceUserMessageId?: string;
  slashArgs?: string;
  /** Already-extracted company fields (agent tool or slash pre-parse). */
  preParsed?: ParsedCompaniesCreateIntent | null;
}): Promise<PilotHandlerResult | null> {
  if (input.thread.createDraft) {
    const draftSchema = input.schemas.find((s) => s.id === input.thread.createDraft?.schemaId);
    if (draftSchema && !isCompaniesObjectName(draftSchema.name, input.schemas, input.locale)) {
      return null;
    }
  }

  const registrySettings = await getWorkspaceRegistrySettings(input.organizationId);
  const schema = resolveCompaniesSchema(input.schemas, input.locale);
  if (!schema) return null;

  let parsed: ParsedCompaniesCreateIntent | null = input.preParsed ?? null;
  if (input.slashArgs != null) {
    parsed = parseCompaniesCreateFromSlash(input.slashArgs, input.schemas);
  } else if (!parsed && isSlashCommand(input.userText)) {
    const slash = parseSlashInput(input.userText);
    if (slash?.command === "create") {
      parsed = parseCompaniesCreateFromSlash(slash.args, input.schemas);
    }
  }

  if (!parsed) return null;

  if (!registrySettings.enabled) {
    return executeStandardCompanyCreate({
      parsed,
      locale: input.locale,
      organizationId: input.organizationId,
      userId: input.userId,
      companySchema: schema,
    });
  }

  const lastUser = [...input.thread.messages].reverse().find((m) => m.role === "user");
  return buildCompanyCreateModeChoiceResult({
    parsed,
    sourceUserMessageId: input.sourceUserMessageId ?? lastUser?.id ?? randomUUID(),
    registryEnabled: true,
    locale: input.locale,
  });
}

export function patchMessageWithCompanyCreateFlowResult(
  messages: PilotMessage[],
  messageId: string,
  result: PilotHandlerResult,
): PilotMessage[] {
  return messages.map((message) => {
    if (message.id !== messageId) return message;
    return {
      ...message,
      content: result.content,
      toolCalls: result.toolCalls,
      meta: result.meta,
    };
  });
}

export function patchMessageWithRecordCreated(
  messages: PilotMessage[],
  messageId: string,
  result: PilotHandlerResult,
): PilotMessage[] {
  return messages.map((message) => {
    if (message.id !== messageId) return message;
    return {
      ...message,
      content: result.content,
      toolCalls: result.toolCalls,
      meta: result.meta as PilotRecordCreatedMeta | undefined,
    };
  });
}

export function requestIdShort(requestId: string): string {
  return requestId.replace(/-/g, "").slice(0, 8);
}

export function parseTelegramCompanyCreateCallback(
  data: string,
): { requestIdShort: string; action: CompanyCreateFlowContinueInput } | null {
  const parts = data.split(":");
  if (parts[0] !== "cc" || parts.length < 3) return null;
  if (parts[1] === "m" && parts.length >= 4) {
    const mode = parts[2] === "reg" ? "enriched" : "standard";
    return {
      requestIdShort: parts[3]!,
      action: { action: "select_mode", mode },
    };
  }
  if (parts[1] === "r" && parts.length >= 4) {
    return {
      requestIdShort: parts[3]!,
      action: { action: "select_registry", siren: parts[2]! },
    };
  }
  return null;
}

export function buildTelegramCompanyCreateCallbackData(input: {
  action: CompanyCreateFlowContinueInput;
  requestId: string;
}): string {
  const shortId = requestIdShort(input.requestId);
  if (input.action.action === "select_mode") {
    const code = input.action.mode === "enriched" ? "reg" : "std";
    return `cc:m:${code}:${shortId}`;
  }
  return `cc:r:${input.action.siren}:${shortId}`;
}

export function findFlowMessageByRequestIdShort(
  thread: Pick<PilotChatThread, "messages">,
  shortId: string,
): { messageId: string; meta: PilotCompanyCreateFlowMeta } | null {
  for (let i = thread.messages.length - 1; i >= 0; i -= 1) {
    const message = thread.messages[i];
    if (
      message?.role === "assistant" &&
      message.meta?.type === "company_create_flow" &&
      requestIdShort(message.meta.requestId) === shortId
    ) {
      return { messageId: message.id, meta: message.meta };
    }
  }
  return null;
}
