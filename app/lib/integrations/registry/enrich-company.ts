import { COMPANIES_SIREN_FIELD_API } from "@/lib/workspace/contacts-schema";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { updatePilotRecord } from "@/lib/workspace/pilot-records";

import {
  buildEnrichmentDiff,
  patchFromDiffFields,
  provenanceFieldKeysForPatch,
} from "./diff-builder";
import { registryEmptyMatchError } from "./errors";
import { mapRechercheCompanyToPatch } from "./field-mapper";
import { logRegistryEnrichment } from "./log-enrichment";
import { getRecordFieldProvenance, setFieldsProvenance } from "./provenance";
import {
  createRechercheEntreprisesClient,
  normalizeSirenOrSiret,
  searchCompaniesByName,
  searchCompanyBySiren,
  type RechercheEntreprisesClient,
} from "./recherche-entreprises-client";
import type {
  EnrichmentDiffResult,
  EnrichmentPatch,
  RechercheEntrepriseCompany,
  RegistryEnrichmentContext,
  RegistryEnrichmentMode,
} from "./types";
import { assertRegistryIntegrationEnabled } from "./workspace-settings";

const COMPANIES_OBJECT_NAME = "Companies";

export type ApplyEnrichmentPatchResult =
  | {
      ok: true;
      diff: EnrichmentDiffResult;
      recordId: string;
    }
  | { ok: false; error: string };

export type EnrichCompanyResult =
  | {
      ok: true;
      recordId: string;
      company: RechercheEntrepriseCompany;
      diff: EnrichmentDiffResult;
      disambiguation?: never;
    }
  | {
      ok: true;
      disambiguation: RechercheEntrepriseCompany[];
      recordId?: string;
      company?: never;
      diff?: never;
    }
  | { ok: false; error: string };

export type EnrichCompanyOptions = {
  recordId: string;
  companySchema: CustomObjectSchemaListItem;
  mode?: RegistryEnrichmentMode;
  rechercheClient?: RechercheEntreprisesClient;
  /** When true, include industry mapping from NAF. */
  includeIndustry?: boolean;
};

function assertCompaniesSchema(schema: CustomObjectSchemaListItem): void {
  const apiName = schema.apiName?.trim().toLowerCase();
  const isCompanies =
    apiName === "companies" ||
    schema.name.trim().toLowerCase() === COMPANIES_OBJECT_NAME.toLowerCase();
  if (!isCompanies) {
    throw new Error("Schema must be Companies.");
  }
}

function readCustomData(row: { custom_data?: unknown } | null): Record<string, unknown> {
  if (!row?.custom_data || typeof row.custom_data !== "object") {
    return {};
  }
  return row.custom_data as Record<string, unknown>;
}

function enrichmentDateToday(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function applyEnrichmentPatch(
  ctx: RegistryEnrichmentContext,
  input: {
    recordId: string;
    companySchema: CustomObjectSchemaListItem;
    patch: EnrichmentPatch;
    mode?: RegistryEnrichmentMode;
    provenance?: Record<string, import("./types").RegistryFieldSource>;
    diff?: EnrichmentDiffResult;
  },
): Promise<ApplyEnrichmentPatchResult> {
  assertCompaniesSchema(input.companySchema);
  const mode = input.mode ?? "auto";

  const { data: existingRow, error: fetchError } = await ctx.supabase
    .from("custom_records")
    .select("custom_data")
    .eq("id", input.recordId)
    .eq("org_id", ctx.organizationId)
    .eq("schema_id", input.companySchema.id)
    .maybeSingle();

  if (fetchError) {
    return { ok: false, error: fetchError.message };
  }
  if (!existingRow) {
    return { ok: false, error: "Company record not found." };
  }

  const current = readCustomData(existingRow);
  const provenance =
    input.provenance ?? (await getRecordFieldProvenance({
      organizationId: ctx.organizationId,
      recordId: input.recordId,
    }));

  const diff =
    input.diff ??
    buildEnrichmentDiff(current, input.patch, provenance);

  let fieldsToApply = diff.applied;
  if (mode === "manual") {
    fieldsToApply = Object.entries(input.patch)
      .filter(([, value]) => value.trim())
      .map(([fieldApiName, incoming]) => ({
        fieldApiName,
        current:
          typeof current[fieldApiName] === "string"
            ? String(current[fieldApiName]).trim() || null
            : current[fieldApiName] == null
              ? null
              : String(current[fieldApiName]),
        incoming: incoming.trim(),
      }));
  } else if (mode === "approved") {
    fieldsToApply = [...diff.applied, ...diff.pending];
  }

  const values = patchFromDiffFields(fieldsToApply);
  if (Object.keys(values).length === 0) {
    return { ok: true, diff, recordId: input.recordId };
  }

  const update = await updatePilotRecord(ctx.supabase, {
    organizationId: ctx.organizationId,
    userId: ctx.userId,
    schema: input.companySchema,
    recordId: input.recordId,
    values,
    webhookContext: { source: "operations" },
  });

  if (!update.ok) {
    return { ok: false, error: update.error };
  }

  const provenanceFields = provenanceFieldKeysForPatch(values);
  if (mode === "manual") {
    await setFieldsProvenance({
      organizationId: ctx.organizationId,
      recordId: input.recordId,
      fieldApiNames: provenanceFields,
      source: "registry",
    });
  } else {
    await setFieldsProvenance({
      organizationId: ctx.organizationId,
      recordId: input.recordId,
      fieldApiNames: provenanceFields,
      source: "registry",
    });
  }

  return { ok: true, diff, recordId: input.recordId };
}

async function enrichCompanyFromRegistryPayload(
  ctx: RegistryEnrichmentContext,
  input: EnrichCompanyOptions & { company: RechercheEntrepriseCompany; query: string },
): Promise<EnrichCompanyResult> {
  const patch = await mapRechercheCompanyToPatch(input.company, {
    includeIndustry: input.includeIndustry,
    enrichmentDate: enrichmentDateToday(),
  });

  const provenance = await getRecordFieldProvenance({
    organizationId: ctx.organizationId,
    recordId: input.recordId,
  });

  const { data: existingRow } = await ctx.supabase
    .from("custom_records")
    .select("custom_data")
    .eq("id", input.recordId)
    .eq("org_id", ctx.organizationId)
    .eq("schema_id", input.companySchema.id)
    .maybeSingle();

  const diff = buildEnrichmentDiff(readCustomData(existingRow ?? null), patch, provenance);
  const apply = await applyEnrichmentPatch(ctx, {
    recordId: input.recordId,
    companySchema: input.companySchema,
    patch,
    mode: input.mode ?? "auto",
    provenance,
    diff,
  });

  if (!apply.ok) {
    return { ok: false, error: apply.error };
  }

  await logRegistryEnrichment({
    organizationId: ctx.organizationId,
    recordId: input.recordId,
    sourceApi: "recherche-entreprises",
    query: input.query,
    siren: normalizeSirenOrSiret(input.company.siren),
    fieldsChanged: {
      applied: apply.diff.applied,
      skipped: apply.diff.skipped,
      pending: apply.diff.pending,
    },
    createdBy: ctx.userId,
  });

  return {
    ok: true,
    recordId: input.recordId,
    company: input.company,
    diff: apply.diff,
  };
}

export async function enrichCompanyBySiren(
  ctx: RegistryEnrichmentContext,
  input: EnrichCompanyOptions & { siren: string },
): Promise<EnrichCompanyResult> {
  await assertRegistryIntegrationEnabled(ctx.organizationId);
  assertCompaniesSchema(input.companySchema);

  const client = input.rechercheClient ?? createRechercheEntreprisesClient();
  const normalized = normalizeSirenOrSiret(input.siren);
  if (!normalized) {
    return { ok: false, error: registryEmptyMatchError(input.siren).message };
  }
  const company = await searchCompanyBySiren(client, normalized);
  if (!company) {
    return { ok: false, error: registryEmptyMatchError(normalized).message };
  }

  return enrichCompanyFromRegistryPayload(ctx, {
    ...input,
    company,
    query: normalized,
  });
}

export async function enrichCompanyByName(
  ctx: RegistryEnrichmentContext,
  input: EnrichCompanyOptions & { name: string; address?: string },
): Promise<EnrichCompanyResult> {
  await assertRegistryIntegrationEnabled(ctx.organizationId);
  assertCompaniesSchema(input.companySchema);

  const client = input.rechercheClient ?? createRechercheEntreprisesClient();
  const query = input.name.trim();
  const matches = await searchCompaniesByName(client, query);

  if (matches.length === 0) {
    return { ok: false, error: registryEmptyMatchError(query).message };
  }

  if (matches.length > 1) {
    const filtered = input.address?.trim()
      ? matches.filter((row) => {
          const siege = row.siege;
          const needle = input.address!.trim().toLowerCase();
          const haystacks = [
            siege?.adresse,
            siege?.libelle_commune,
            siege?.code_postal,
          ]
            .filter(Boolean)
            .map((value) => String(value).toLowerCase());
          return haystacks.some((value) => value.includes(needle));
        })
      : matches;

    if (filtered.length === 1) {
      return enrichCompanyFromRegistryPayload(ctx, {
        ...input,
        company: filtered[0]!,
        query,
      });
    }

    if (filtered.length > 1) {
      return { ok: true, disambiguation: filtered, recordId: input.recordId };
    }
  }

  return enrichCompanyFromRegistryPayload(ctx, {
    ...input,
    company: matches[0]!,
    query,
  });
}

export function sirenFromCompanyCustomData(customData: Record<string, unknown>): string | null {
  const raw = customData[COMPANIES_SIREN_FIELD_API];
  if (typeof raw !== "string" || !raw.trim()) {
    return null;
  }
  return normalizeSirenOrSiret(raw);
}
