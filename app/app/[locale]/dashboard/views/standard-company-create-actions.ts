"use server";

import { getAppLocale } from "@/lib/i18n/locale";
import {
  isCompaniesObjectName,
  mergeUserFieldsWithRegistryPatch,
} from "@/lib/integrations/registry/pilot/company-create-flow";
import { importDirigeantsAsContacts } from "@/lib/integrations/registry/import-dirigeants-as-contacts";
import { mapRechercheCompanyToPatch } from "@/lib/integrations/registry/field-mapper";
import { isRegistryError } from "@/lib/integrations/registry/errors";
import { setFieldsProvenance } from "@/lib/integrations/registry/provenance";
import { formatCompanySearchRows } from "@/lib/integrations/registry/registry-search-format";
import {
  searchCompanies,
  searchCompanyBySiren,
} from "@/lib/integrations/registry";
import { requireUserRegistryQuota } from "@/lib/integrations/registry/user-quota";
import {
  assertRegistryIntegrationEnabled,
  getWorkspaceRegistrySettings,
} from "@/lib/integrations/registry/workspace-settings";
import type { PilotCompanyCreateFlowMatch } from "@/lib/operations/types";
import {
  assertCanCreateRecord,
  assertCanUpdateRecord,
} from "@/lib/operations/member-record-permissions";
import { createClient } from "@/lib/supabase/server";
import { listCustomObjectSchemas } from "@/lib/workspace/custom-object-schemas";
import { getMemberPermissionCapabilities } from "@/lib/workspace/member-permissions";
import { sanitizeRecordValues } from "@/lib/workspace/permission-resolution";
import { createPilotRecord, getPilotRecord } from "@/lib/workspace/pilot-records";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";
import { CONTACTS_OBJECT_NAME } from "@/lib/workspace/contacts-schema";
import { enrichCompanyBySiren } from "@/lib/integrations/registry/enrich-company";

async function requireAuthContext() {
  // requireWorkspaceMembership already validated the session via auth.getUser()
  // (it redirects when signed out), so no second auth round-trip is needed.
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  return {
    membership,
    supabase,
    userId: membership.userId,
  };
}

export async function searchStandardViewRegistryCompaniesAction(input: {
  query: string;
}): Promise<
  | { ok: true; matches: PilotCompanyCreateFlowMatch[] }
  | { ok: false; error: string; empty?: boolean }
> {
  const auth = await requireAuthContext();

  const query = input.query.trim();
  if (!query) {
    return { ok: false, error: "Enter a company name to search." };
  }

  try {
    await assertRegistryIntegrationEnabled(auth.membership.organizationId);
    await requireUserRegistryQuota({
      organizationId: auth.membership.organizationId,
      userId: auth.userId,
    });
  } catch (err) {
    return {
      ok: false,
      error: isRegistryError(err) ? err.message : "Registry unavailable.",
    };
  }

  try {
    const result = await searchCompanies({ query, perPage: 10 });
    if (result.companies.length === 0) {
      return { ok: false, error: "No registry matches.", empty: true };
    }
    return {
      ok: true,
      matches: formatCompanySearchRows(result.companies.slice(0, 8)),
    };
  } catch (err) {
    return {
      ok: false,
      error: isRegistryError(err) ? err.message : "Registry search failed.",
    };
  }
}

export async function createStandardViewCompanyDraftAction(input: {
  schemaId: string;
  values: Record<string, string>;
  /** When set, fields are marked registry provenance (except user-typed name overrides). */
  registrySiren?: string | null;
}): Promise<
  | {
      ok: true;
      recordId: string;
      recordName: string;
      record: PilotRecordListItem;
      importDirigeantsSiren: string | null;
    }
  | { ok: false; error: string }
> {
  const auth = await requireAuthContext();

  // Schema maintenance (ensuring defaults) already ran on page load — use the
  // plain list here and fetch independent data in parallel to keep the create
  // form snappy.
  const [locale, capabilities, schemasResult] = await Promise.all([
    getAppLocale(),
    getMemberPermissionCapabilities(
      auth.supabase,
      auth.membership.organizationId,
      auth.userId,
    ),
    listCustomObjectSchemas(auth.supabase, auth.membership.organizationId),
  ]);

  const createDenied = assertCanCreateRecord(capabilities, input.schemaId);
  if (createDenied) {
    return { ok: false, error: createDenied };
  }
  if (schemasResult.error || !schemasResult.data) {
    return { ok: false, error: schemasResult.error ?? "Schemas unavailable." };
  }

  const schema = schemasResult.data.find((s) => s.id === input.schemaId);
  if (!schema) {
    return { ok: false, error: "Object type not found." };
  }
  if (!isCompaniesObjectName(schema.name, schemasResult.data, locale)) {
    return { ok: false, error: "Company create wizard is only for Companies." };
  }

  let values = { ...input.values };
  let importDirigeantsSiren: string | null = null;

  if (input.registrySiren?.trim()) {
    try {
      await assertRegistryIntegrationEnabled(auth.membership.organizationId);
      await requireUserRegistryQuota({
        organizationId: auth.membership.organizationId,
        userId: auth.userId,
      });
    } catch (err) {
      return {
        ok: false,
        error: isRegistryError(err) ? err.message : "Registry unavailable.",
      };
    }

    const company = await searchCompanyBySiren(input.registrySiren.trim());
    if (!company) {
      return { ok: false, error: "Could not find this company in the registry." };
    }

    const patch = await mapRechercheCompanyToPatch(company, {
      includeIndustry: true,
      enrichmentDate: new Date().toISOString().slice(0, 10),
    });
    values = mergeUserFieldsWithRegistryPatch(
      { name: input.values.name?.trim() || "" },
      patch,
    );
    importDirigeantsSiren =
      values.siren?.trim() || input.registrySiren.trim() || null;
  }

  const sanitized = sanitizeRecordValues(
    schema.id,
    schema.fields,
    values,
    capabilities,
  );

  const result = await createPilotRecord(auth.supabase, {
    organizationId: auth.membership.organizationId,
    userId: auth.userId,
    schema,
    values: sanitized,
    locale,
    webhookContext: { source: "operations", actorUserId: auth.userId },
  });

  if (!result.ok) {
    return result;
  }

  if (input.registrySiren?.trim()) {
    const registryKeys = Object.keys(sanitized).filter((key) =>
      Boolean(sanitized[key]?.trim()),
    );
    if (registryKeys.length > 0) {
      try {
        await setFieldsProvenance({
          organizationId: auth.membership.organizationId,
          recordId: result.recordId,
          fieldApiNames: registryKeys,
          source: "registry",
        });
      } catch (err) {
        console.error("[standard-company-create] provenance", err);
      }
    }
  }

  return {
    ok: true,
    recordId: result.recordId,
    recordName: result.recordName,
    record: result.record,
    importDirigeantsSiren,
  };
}

export async function importStandardViewCompanyDirigeantsAction(input: {
  companySchemaId: string;
  companyRecordId: string;
  siren: string;
}): Promise<{ ok: true; created: number; skipped: number } | { ok: false; error: string }> {
  const auth = await requireAuthContext();
  const locale = await getAppLocale();

  try {
    await assertRegistryIntegrationEnabled(auth.membership.organizationId);
    await requireUserRegistryQuota({
      organizationId: auth.membership.organizationId,
      userId: auth.userId,
    });
  } catch (err) {
    return {
      ok: false,
      error: isRegistryError(err) ? err.message : "Registry unavailable.",
    };
  }

  const schemasResult = await listCustomObjectSchemas(
    auth.supabase,
    auth.membership.organizationId,
  );
  if (schemasResult.error || !schemasResult.data) {
    return { ok: false, error: schemasResult.error ?? "Schemas unavailable." };
  }

  const companySchema = schemasResult.data.find((s) => s.id === input.companySchemaId);
  const contactsSchema = schemasResult.data.find((s) => s.name === CONTACTS_OBJECT_NAME);
  if (!companySchema || !isCompaniesObjectName(companySchema.name, schemasResult.data, locale)) {
    return { ok: false, error: "Companies schema not found." };
  }
  if (!contactsSchema) {
    return { ok: false, error: "Contacts schema not found." };
  }

  const company = await searchCompanyBySiren(input.siren.trim());
  if (!company) {
    return { ok: false, error: "Could not find this company in the registry." };
  }

  const dirigeants = company.dirigeants ?? [];
  if (dirigeants.length === 0) {
    return { ok: true, created: 0, skipped: 0 };
  }

  const { data: row } = await auth.supabase
    .from("custom_records")
    .select("name, custom_data")
    .eq("id", input.companyRecordId)
    .eq("org_id", auth.membership.organizationId)
    .maybeSingle();

  const companyRecordName =
    (typeof row?.name === "string" && row.name.trim()) ||
    (row?.custom_data &&
    typeof row.custom_data === "object" &&
    typeof (row.custom_data as Record<string, unknown>).name === "string"
      ? String((row.custom_data as Record<string, unknown>).name)
      : "") ||
    "Company";

  const result = await importDirigeantsAsContacts(
    {
      organizationId: auth.membership.organizationId,
      userId: auth.userId,
      supabase: auth.supabase,
    },
    {
      companyRecordId: input.companyRecordId,
      companyRecordName,
      companySchema,
      contactsSchema,
      siren: input.siren.trim(),
      selections: dirigeants.map((dirigeant, index) => ({
        dirigeant,
        key: `d${index}`,
      })),
    },
  );

  if (!result.ok) {
    return { ok: false, error: result.error };
  }

  return {
    ok: true,
    created: result.created.length,
    skipped: result.skipped.length,
  };
}

/** Lightweight gate for UI — whether Companies create should use the registry wizard. */
export async function getStandardViewCompanyCreateGateAction(input: {
  schemaId: string;
}): Promise<{ ok: true; useRegistryWizard: boolean } | { ok: false; error: string }> {
  const auth = await requireAuthContext();
  const locale = await getAppLocale();

  const schemasResult = await listCustomObjectSchemas(
    auth.supabase,
    auth.membership.organizationId,
  );
  if (schemasResult.error || !schemasResult.data) {
    return { ok: false, error: schemasResult.error ?? "Schemas unavailable." };
  }

  const schema = schemasResult.data.find((s) => s.id === input.schemaId);
  if (!schema) {
    return { ok: false, error: "Object type not found." };
  }

  if (!isCompaniesObjectName(schema.name, schemasResult.data, locale)) {
    return { ok: true, useRegistryWizard: false };
  }

  const settings = await getWorkspaceRegistrySettings(auth.membership.organizationId);
  return { ok: true, useRegistryWizard: settings.enabled };
}

/**
 * Enrich an existing Companies record from a registry SIREN (Standard views sidebar).
 * Force-overwrites mapped registry fields (`mode: "manual"`).
 */
export async function enrichStandardViewCompanyFromRegistryAction(input: {
  schemaId: string;
  recordId: string;
  siren: string;
}): Promise<{ ok: true; record: PilotRecordListItem } | { ok: false; error: string }> {
  const auth = await requireAuthContext();
  const locale = await getAppLocale();

  const siren = input.siren.trim();
  if (!siren) {
    return { ok: false, error: "Select a company from the registry." };
  }
  if (!input.recordId.trim()) {
    return { ok: false, error: "Record not found." };
  }

  const capabilities = await getMemberPermissionCapabilities(
    auth.supabase,
    auth.membership.organizationId,
    auth.userId,
  );
  const updateDenied = assertCanUpdateRecord(capabilities, input.schemaId, locale);
  if (updateDenied) {
    return { ok: false, error: updateDenied };
  }

  try {
    await assertRegistryIntegrationEnabled(auth.membership.organizationId);
    await requireUserRegistryQuota({
      organizationId: auth.membership.organizationId,
      userId: auth.userId,
    });
  } catch (err) {
    return {
      ok: false,
      error: isRegistryError(err) ? err.message : "Registry unavailable.",
    };
  }

  const schemasResult = await listCustomObjectSchemas(
    auth.supabase,
    auth.membership.organizationId,
  );
  if (schemasResult.error || !schemasResult.data) {
    return { ok: false, error: schemasResult.error ?? "Schemas unavailable." };
  }

  const schema = schemasResult.data.find((s) => s.id === input.schemaId);
  if (!schema) {
    return { ok: false, error: "Object type not found." };
  }
  if (!isCompaniesObjectName(schema.name, schemasResult.data, locale)) {
    return { ok: false, error: "Registry enrichment is only for Companies." };
  }

  let result;
  try {
    result = await enrichCompanyBySiren(
      {
        supabase: auth.supabase,
        organizationId: auth.membership.organizationId,
        userId: auth.userId,
      },
      {
        siren,
        recordId: input.recordId,
        companySchema: schema,
        mode: "manual",
        includeIndustry: true,
      },
    );
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Registry enrichment failed.",
    };
  }

  if (!result.ok) {
    return { ok: false, error: result.error };
  }
  if (result.disambiguation) {
    return { ok: false, error: "Multiple registry matches — pick a SIREN first." };
  }

  const loaded = await getPilotRecord(auth.supabase, {
    organizationId: auth.membership.organizationId,
    schema,
    recordId: input.recordId,
  });
  if (!loaded.ok) {
    return { ok: false, error: loaded.error };
  }

  return { ok: true, record: loaded.record };
}
