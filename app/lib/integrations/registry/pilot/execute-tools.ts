import type { AppLocale } from "@/i18n/config";
import {
  formatRegistryDiffSummary,
  formatRegistryDisambiguationMessage,
  formatRegistryEnrichmentSuccessMessage,
  formatRegistryIntegrationDisabledMessage,
} from "@/lib/ai/pilot-ui-messages";
import { isRegistryError } from "@/lib/integrations/registry/errors";
import {
  applyEnrichmentPatch,
  enrichCompanyByName,
  enrichCompanyBySiren,
  sirenFromCompanyCustomData,
} from "@/lib/integrations/registry/enrich-company";
import { importDirigeantsAsContacts } from "@/lib/integrations/registry/import-dirigeants-as-contacts";
import { checkBodaccForCompany } from "@/lib/integrations/registry/bodacc-service";
import {
  searchCompanies,
  searchCompanyBySiren,
  normalizeSirenOrSiret,
} from "@/lib/integrations/registry";
import { formatCompanySearchRow } from "@/lib/integrations/registry/registry-search-format";
import { buildEnrichmentDiff, patchFromDiffFields } from "@/lib/integrations/registry/diff-builder";
import { mapRechercheCompanyToPatch } from "@/lib/integrations/registry/field-mapper";
import { getRecordFieldProvenance } from "@/lib/integrations/registry/provenance";
import { requireUserRegistryQuota } from "@/lib/integrations/registry/user-quota";
import type {
  Dirigeant,
  EnrichmentDiffResult,
  RechercheEntrepriseCompany,
  RegistryEnrichmentContext,
} from "@/lib/integrations/registry/types";
import { assertRegistryIntegrationEnabled } from "@/lib/integrations/registry/workspace-settings";
import { buildTextSearchFilter } from "@/lib/operations/pilot-text-search";
import { createClient } from "@/lib/supabase/server";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { getPilotRecord, listPilotRecords } from "@/lib/workspace/pilot-records";

const COMPANIES_OBJECT_NAME = "Companies";
const CONTACTS_OBJECT_NAME = "Contacts";

type RegistryToolError = { error: string; registry_disabled?: boolean };

async function createRegistryContext(input: {
  organizationId: string;
  userId: string;
}): Promise<RegistryEnrichmentContext> {
  const supabase = await createClient();
  return {
    organizationId: input.organizationId,
    userId: input.userId,
    supabase,
  };
}

async function consumeRegistryQuota(ctx: RegistryEnrichmentContext): Promise<RegistryToolError | null> {
  try {
    await requireUserRegistryQuota({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
    });
    return null;
  } catch (err) {
    if (isRegistryError(err)) {
      return { error: err.message };
    }
    throw err;
  }
}

async function assertRegistryEnabled(organizationId: string): Promise<RegistryToolError | null> {
  try {
    await assertRegistryIntegrationEnabled(organizationId);
    return null;
  } catch (err) {
    if (isRegistryError(err)) {
      return { error: err.message, registry_disabled: true };
    }
    throw err;
  }
}

function readCustomData(row: { custom_data?: unknown } | null): Record<string, unknown> {
  if (!row?.custom_data || typeof row.custom_data !== "object") {
    return {};
  }
  return row.custom_data as Record<string, unknown>;
}

function companyDisplayName(customData: Record<string, unknown>): string {
  const name =
    typeof customData.name === "string"
      ? customData.name.trim()
      : typeof customData.company_name === "string"
        ? customData.company_name.trim()
        : "";
  return name || "Company";
}

function dirigeantKey(index: number): string {
  return `d${index}`;
}

function dirigeantDisplay(dirigeant: Dirigeant, index: number) {
  const isPm =
    dirigeant.type === "PM" ||
    dirigeant.type_dirigeant === "personne morale" ||
    Boolean(dirigeant.raison_sociale?.trim() || dirigeant.denomination?.trim());
  const name = isPm
    ? dirigeant.raison_sociale?.trim() || dirigeant.denomination?.trim() || "Legal entity"
    : [dirigeant.prenom, dirigeant.nom].filter(Boolean).join(" ").trim() || "Unknown";
  return {
    key: dirigeantKey(index),
    type: isPm ? "PM" : "PP",
    name,
    role: dirigeant.fonction?.trim() || dirigeant.qualite?.trim() || null,
    birthdate: dirigeant.date_naissance?.trim() || dirigeant.date_de_naissance?.trim() || null,
  };
}

async function resolveCompanyRecord(input: {
  ctx: RegistryEnrichmentContext;
  companySchema: CustomObjectSchemaListItem;
  recordId?: string;
  recordName?: string;
}): Promise<
  | { ok: true; recordId: string; recordName: string; customData: Record<string, unknown> }
  | { ok: false; error: string }
> {
  if (input.recordId?.trim()) {
    const row = await getPilotRecord(input.ctx.supabase, {
      organizationId: input.ctx.organizationId,
      schema: input.companySchema,
      recordId: input.recordId.trim(),
    });
    if (!row.ok) {
      return { ok: false, error: row.error };
    }
    return {
      ok: true,
      recordId: row.record.id,
      recordName: row.record.name || companyDisplayName(row.record.customData),
      customData: row.record.customData,
    };
  }

  const name = input.recordName?.trim();
  if (!name) {
    return { ok: false, error: "Provide record_id or record_name for the company." };
  }

  const listResult = await listPilotRecords(input.ctx.supabase, {
    organizationId: input.ctx.organizationId,
    schema: input.companySchema,
    limit: 5,
    filters: {
      textSearch: buildTextSearchFilter(name) ?? undefined,
    },
  });

  if (!listResult.ok) {
    return { ok: false, error: listResult.error };
  }

  if (listResult.records.length === 0) {
    return { ok: false, error: `No company record matches "${name}".` };
  }
  if (listResult.records.length > 1) {
    return {
      ok: false,
      error: `Multiple companies match "${name}". Use record_id from a prior search.`,
    };
  }

  const row = listResult.records[0]!;
  return {
    ok: true,
    recordId: row.id,
    recordName: row.name || companyDisplayName(row.customData),
    customData: row.customData,
  };
}

async function fetchRegistryCompanyForRecord(input: {
  ctx: RegistryEnrichmentContext;
  customData: Record<string, unknown>;
  nameFallback?: string;
}): Promise<RechercheEntrepriseCompany | null> {
  const siren = sirenFromCompanyCustomData(input.customData);
  if (siren) {
    return searchCompanyBySiren(siren);
  }
  const name = input.nameFallback?.trim();
  if (!name) {
    return null;
  }
  const result = await searchCompanies({ query: name, perPage: 1 });
  return result.companies[0] ?? null;
}

function diffToPayload(diff: EnrichmentDiffResult) {
  return {
    applied: diff.applied.map((field) => ({
      field: field.fieldApiName,
      current: field.current,
      incoming: field.incoming,
    })),
    pending: diff.pending.map((field) => ({
      field: field.fieldApiName,
      current: field.current,
      incoming: field.incoming,
    })),
    skipped: diff.skipped.length,
  };
}

export async function executeSearchRegistryCompaniesTool(input: {
  organizationId: string;
  userId: string;
  query: string;
  page?: number;
  perPage?: number;
}) {
  const disabled = await assertRegistryEnabled(input.organizationId);
  if (disabled) {
    return disabled;
  }

  const ctx = await createRegistryContext(input);
  const quota = await consumeRegistryQuota(ctx);
  if (quota) {
    return quota;
  }

  const query = input.query.trim();
  if (!query) {
    return { error: "Provide a company name, SIREN, or SIRET to search." };
  }

  const result = await searchCompanies({
    query,
    page: input.page,
    perPage: input.perPage ?? 10,
  });

  return {
    count: result.companies.length,
    total: result.total,
    companies: result.companies.map((company, index) => ({
      ...formatCompanySearchRow(company, index),
      etat_administratif: company.etat_administratif ?? null,
    })),
    message:
      result.companies.length === 0
        ? "No registry matches. Try a different spelling or SIREN."
        : `Found ${result.total} registry match(es). Ask the user which SIREN to enrich — do not create a Company until they confirm.`,
  };
}

export async function executeEnrichCompanyTool(input: {
  organizationId: string;
  userId: string;
  companySchema: CustomObjectSchemaListItem;
  locale?: AppLocale;
  recordId?: string;
  recordName?: string;
  siren?: string;
  name?: string;
  address?: string;
  disambiguationIndex?: number;
}) {
  const locale = input.locale ?? "en";
  const disabled = await assertRegistryEnabled(input.organizationId);
  if (disabled) {
    return {
      ...disabled,
      message: formatRegistryIntegrationDisabledMessage(locale),
    };
  }

  if (input.companySchema.name !== COMPANIES_OBJECT_NAME) {
    return { error: "Company schema must be Companies." };
  }

  const ctx = await createRegistryContext(input);
  const quota = await consumeRegistryQuota(ctx);
  if (quota) {
    return quota;
  }

  let recordId = input.recordId?.trim();
  let recordName = input.recordName?.trim();

  if (!recordId && !recordName && !input.siren?.trim() && !input.name?.trim()) {
    return { error: "Provide record_id, record_name, siren, or name to enrich." };
  }

  if (recordId || recordName) {
    const resolved = await resolveCompanyRecord({
      ctx,
      companySchema: input.companySchema,
      recordId,
      recordName,
    });
    if (!resolved.ok) {
      return { error: resolved.error };
    }
    recordId = resolved.recordId;
    recordName = resolved.recordName;
  } else {
    return {
      error: "Enrichment requires an existing Companies record (record_id or record_name).",
    };
  }

  let result;
  if (input.siren?.trim()) {
    result = await enrichCompanyBySiren(ctx, {
      recordId: recordId!,
      companySchema: input.companySchema,
      siren: input.siren.trim(),
    });
  } else if (input.name?.trim()) {
    result = await enrichCompanyByName(ctx, {
      recordId: recordId!,
      companySchema: input.companySchema,
      name: input.name.trim(),
      address: input.address,
    });
  } else {
    const resolved = await resolveCompanyRecord({
      ctx,
      companySchema: input.companySchema,
      recordId,
      recordName,
    });
    if (!resolved.ok) {
      return { error: resolved.error };
    }
    const siren = sirenFromCompanyCustomData(resolved.customData);
    if (siren) {
      result = await enrichCompanyBySiren(ctx, {
        recordId: resolved.recordId,
        companySchema: input.companySchema,
        siren,
      });
    } else {
      result = await enrichCompanyByName(ctx, {
        recordId: resolved.recordId,
        companySchema: input.companySchema,
        name: resolved.recordName,
      });
    }
  }

  if (!result.ok) {
    return { error: result.error };
  }

  if ("disambiguation" in result && result.disambiguation) {
    const companies = result.disambiguation.map((company, index) =>
      formatCompanySearchRow(company, index),
    );
    return {
      disambiguation: companies,
      record_id: recordId,
      record_name: recordName,
      message: formatRegistryDisambiguationMessage(locale, companies.length),
    };
  }

  const diff = result.diff!;
  return {
    record_id: result.recordId,
    record_name: recordName,
    siren: normalizeSirenOrSiret(result.company!.siren),
    diff: diffToPayload(diff),
    message: formatRegistryEnrichmentSuccessMessage(locale, {
      recordName: recordName!,
      appliedCount: diff.applied.length,
      pendingCount: diff.pending.length,
      diffSummary: formatRegistryDiffSummary(locale, diff, input.companySchema.fields),
    }),
  };
}

export async function executeListRegistryDirigeantsTool(input: {
  organizationId: string;
  userId: string;
  companySchema: CustomObjectSchemaListItem;
  recordId?: string;
  recordName?: string;
  siren?: string;
}) {
  const disabled = await assertRegistryEnabled(input.organizationId);
  if (disabled) {
    return disabled;
  }

  const ctx = await createRegistryContext(input);
  const quota = await consumeRegistryQuota(ctx);
  if (quota) {
    return quota;
  }

  const resolved = await resolveCompanyRecord({
    ctx,
    companySchema: input.companySchema,
    recordId: input.recordId,
    recordName: input.recordName,
  });
  if (!resolved.ok) {
    return { error: resolved.error };
  }

  let company: RechercheEntrepriseCompany | null = null;
  if (input.siren?.trim()) {
    company = await searchCompanyBySiren(input.siren.trim());
  } else {
    company = await fetchRegistryCompanyForRecord({
      ctx,
      customData: resolved.customData,
      nameFallback: resolved.recordName,
    });
  }

  if (!company) {
    return { error: "Could not find this company in the registry. Enrich SIREN first." };
  }

  const dirigeants = company.dirigeants ?? [];
  const rows = dirigeants.map((dirigeant, index) => dirigeantDisplay(dirigeant, index));

  return {
    record_id: resolved.recordId,
    record_name: resolved.recordName,
    siren: normalizeSirenOrSiret(company.siren),
    count: rows.length,
    dirigeants: rows,
    message:
      rows.length === 0
        ? "No dirigeants listed in the registry for this company."
        : `Found ${rows.length} dirigeant(s). Ask which keys to import with import_registry_contacts.`,
  };
}

export async function executeImportRegistryContactsTool(input: {
  organizationId: string;
  userId: string;
  companySchema: CustomObjectSchemaListItem;
  contactsSchema: CustomObjectSchemaListItem;
  recordId?: string;
  recordName?: string;
  dirigeantKeys: string[];
}) {
  const disabled = await assertRegistryEnabled(input.organizationId);
  if (disabled) {
    return disabled;
  }

  if (input.dirigeantKeys.length === 0) {
    return { error: "Provide at least one dirigeant key from list_registry_dirigeants." };
  }

  const ctx = await createRegistryContext(input);
  const quota = await consumeRegistryQuota(ctx);
  if (quota) {
    return quota;
  }

  const resolved = await resolveCompanyRecord({
    ctx,
    companySchema: input.companySchema,
    recordId: input.recordId,
    recordName: input.recordName,
  });
  if (!resolved.ok) {
    return { error: resolved.error };
  }

  const company = await fetchRegistryCompanyForRecord({
    ctx,
    customData: resolved.customData,
    nameFallback: resolved.recordName,
  });
  if (!company) {
    return { error: "Could not resolve registry company for dirigeant import." };
  }

  const dirigeants = company.dirigeants ?? [];
  const keySet = new Set(input.dirigeantKeys.map((key) => key.trim()));
  const selections = dirigeants
    .map((dirigeant, index) => ({
      dirigeant,
      key: dirigeantKey(index),
    }))
    .filter((row) => keySet.has(row.key));

  if (selections.length === 0) {
    return { error: "No dirigeant keys matched. Call list_registry_dirigeants first." };
  }

  const result = await importDirigeantsAsContacts(ctx, {
    companyRecordId: resolved.recordId,
    companyRecordName: resolved.recordName,
    companySchema: input.companySchema,
    contactsSchema: input.contactsSchema,
    selections,
    siren: normalizeSirenOrSiret(company.siren),
  });

  if (!result.ok) {
    return { error: result.error };
  }

  return {
    created: result.created,
    skipped: result.skipped,
    message: `Created ${result.created.length} contact(s); skipped ${result.skipped.length}.`,
  };
}

export async function executeQueryBodaccEventsTool(input: {
  organizationId: string;
  userId: string;
  companySchema: CustomObjectSchemaListItem;
  recordId?: string;
  recordName?: string;
}) {
  const disabled = await assertRegistryEnabled(input.organizationId);
  if (disabled) {
    return disabled;
  }

  const ctx = await createRegistryContext(input);
  const quota = await consumeRegistryQuota(ctx);
  if (quota) {
    return quota;
  }

  const resolved = await resolveCompanyRecord({
    ctx,
    companySchema: input.companySchema,
    recordId: input.recordId,
    recordName: input.recordName,
  });
  if (!resolved.ok) {
    return { error: resolved.error };
  }

  const result = await checkBodaccForCompany(ctx, {
    companyRecordId: resolved.recordId,
    companySchema: input.companySchema,
  });

  if (!result.ok) {
    return { error: result.error };
  }

  return {
    record_id: resolved.recordId,
    record_name: resolved.recordName,
    new_events: result.newEvents,
    pending_event_ids: result.pendingEventIds,
    latest_summary: result.latestSummary,
    message:
      result.newEvents === 0
        ? "No new BODACC events for this company."
        : `${result.newEvents} new BODACC event(s) pending approval. Open the company record or use approve_registry_changes.`,
  };
}

export async function executeApproveRegistryChangesTool(input: {
  organizationId: string;
  userId: string;
  companySchema: CustomObjectSchemaListItem;
  locale?: AppLocale;
  recordId?: string;
  recordName?: string;
  eventIds?: string[];
  fieldApiNames?: string[];
}) {
  const locale = input.locale ?? "en";
  const disabled = await assertRegistryEnabled(input.organizationId);
  if (disabled) {
    return disabled;
  }

  const ctx = await createRegistryContext(input);
  const resolved = await resolveCompanyRecord({
    ctx,
    companySchema: input.companySchema,
    recordId: input.recordId,
    recordName: input.recordName,
  });
  if (!resolved.ok) {
    return { error: resolved.error };
  }

  const eventIds = input.eventIds?.filter(Boolean) ?? [];
  if (eventIds.length > 0) {
    const now = new Date().toISOString();
    const { error } = await ctx.supabase
      .from("registry_bodacc_events")
      .update({ status: "applied", updated_at: now })
      .eq("organization_id", input.organizationId)
      .eq("company_record_id", resolved.recordId)
      .in("id", eventIds)
      .eq("status", "pending");

    if (error) {
      return { error: error.message };
    }

    const { count: pendingCount } = await ctx.supabase
      .from("registry_bodacc_events")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", input.organizationId)
      .eq("company_record_id", resolved.recordId)
      .eq("status", "pending");

    if ((pendingCount ?? 0) === 0) {
      const { updatePilotRecord } = await import("@/lib/workspace/pilot-records");
      await updatePilotRecord(ctx.supabase, {
        organizationId: input.organizationId,
        userId: input.userId,
        schema: input.companySchema,
        recordId: resolved.recordId,
        values: { bodacc_alert: "false" },
        webhookContext: { source: "operations" },
      });
    }

    return {
      approved_event_ids: eventIds,
      message:
        locale === "fr"
          ? `${eventIds.length} événement(s) BODACC marqué(s) comme appliqué(s).`
          : `Marked ${eventIds.length} BODACC event(s) as applied.`,
    };
  }

  const company = await fetchRegistryCompanyForRecord({
    ctx,
    customData: resolved.customData,
    nameFallback: resolved.recordName,
  });
  if (!company) {
    return { error: "Could not resolve registry data to approve pending field changes." };
  }

  const patch = await mapRechercheCompanyToPatch(company, {
    enrichmentDate: new Date().toISOString().slice(0, 10),
  });
  const provenance = await getRecordFieldProvenance({
    organizationId: input.organizationId,
    recordId: resolved.recordId,
  });
  const diff = buildEnrichmentDiff(resolved.customData, patch, provenance);

  let fieldsToApply = [...diff.applied, ...diff.pending];
  if (input.fieldApiNames?.length) {
    const allowed = new Set(input.fieldApiNames.map((name) => name.trim()));
    fieldsToApply = fieldsToApply.filter((field) => allowed.has(field.fieldApiName));
  }

  if (fieldsToApply.length === 0) {
    return {
      message:
        locale === "fr"
          ? "Aucun changement registre en attente à appliquer."
          : "No pending registry field changes to apply.",
    };
  }

  const narrowedPatch = patchFromDiffFields(fieldsToApply);
  const apply = await applyEnrichmentPatch(ctx, {
    recordId: resolved.recordId,
    companySchema: input.companySchema,
    patch: narrowedPatch,
    mode: "approved",
    provenance,
    diff: {
      applied: fieldsToApply,
      skipped: diff.skipped,
      pending: [],
    },
  });

  if (!apply.ok) {
    return { error: apply.error };
  }

  return {
    record_id: resolved.recordId,
    applied_fields: fieldsToApply.map((field) => field.fieldApiName),
    message:
      locale === "fr"
        ? `Appliqué ${fieldsToApply.length} champ(s) registre sur **${resolved.recordName}**.`
        : `Applied ${fieldsToApply.length} registry field(s) on **${resolved.recordName}**.`,
  };
}

export async function executeDismissRegistryChangesTool(input: {
  organizationId: string;
  userId: string;
  companySchema: CustomObjectSchemaListItem;
  locale?: AppLocale;
  recordId?: string;
  recordName?: string;
  eventIds?: string[];
}) {
  const locale = input.locale ?? "en";
  const disabled = await assertRegistryEnabled(input.organizationId);
  if (disabled) {
    return disabled;
  }

  const ctx = await createRegistryContext(input);
  const resolved = await resolveCompanyRecord({
    ctx,
    companySchema: input.companySchema,
    recordId: input.recordId,
    recordName: input.recordName,
  });
  if (!resolved.ok) {
    return { error: resolved.error };
  }

  const eventIds = input.eventIds?.filter(Boolean) ?? [];
  if (eventIds.length === 0) {
    const { data: pending } = await ctx.supabase
      .from("registry_bodacc_events")
      .select("id")
      .eq("organization_id", input.organizationId)
      .eq("company_record_id", resolved.recordId)
      .eq("status", "pending");

    for (const row of pending ?? []) {
      eventIds.push(row.id);
    }
  }

  if (eventIds.length === 0) {
    return {
      message:
        locale === "fr"
          ? "Aucun changement registre en attente à ignorer."
          : "No pending registry changes to dismiss.",
    };
  }

  const now = new Date().toISOString();
  const { error } = await ctx.supabase
    .from("registry_bodacc_events")
    .update({ status: "dismissed", updated_at: now })
    .eq("organization_id", input.organizationId)
    .eq("company_record_id", resolved.recordId)
    .in("id", eventIds)
    .eq("status", "pending");

  if (error) {
    return { error: error.message };
  }

  const { count: pendingCount } = await ctx.supabase
    .from("registry_bodacc_events")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", input.organizationId)
    .eq("company_record_id", resolved.recordId)
    .eq("status", "pending");

  if ((pendingCount ?? 0) === 0) {
    const { updatePilotRecord } = await import("@/lib/workspace/pilot-records");
    await updatePilotRecord(ctx.supabase, {
      organizationId: input.organizationId,
      userId: input.userId,
      schema: input.companySchema,
      recordId: resolved.recordId,
      values: { bodacc_alert: "false" },
      webhookContext: { source: "operations" },
    });
  }

  return {
    dismissed_event_ids: eventIds,
    message:
      locale === "fr"
        ? `${eventIds.length} changement(s) registre ignoré(s).`
        : `Dismissed ${eventIds.length} pending registry change(s).`,
  };
}
