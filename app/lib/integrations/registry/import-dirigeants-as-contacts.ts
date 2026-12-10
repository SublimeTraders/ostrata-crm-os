import {
  lookupDisplayKey,
  lookupSchemaIdKey,
} from "@/lib/operations/record-display";
import { COMPANIES_SIREN_FIELD_API, CONTACT_SOURCE_FIELD_API } from "@/lib/workspace/contacts-schema";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { createPilotRecord } from "@/lib/workspace/pilot-records";

import { logRegistryEnrichment } from "./log-enrichment";
import type { RechercheDirigeant, RegistryEnrichmentContext } from "./types";

const COMPANIES_OBJECT_NAME = "Companies";
const CONTACTS_OBJECT_NAME = "Contacts";

export type ImportDirigeantSelection = {
  dirigeant: RechercheDirigeant;
  /** Stable key for UI selection (index-based fallback). */
  key: string;
};

export type ImportDirigeantsResult =
  | {
      ok: true;
      created: Array<{ key: string; recordId: string; recordName: string }>;
      skipped: Array<{ key: string; reason: string }>;
    }
  | { ok: false; error: string };

function normalizePersonToken(value: string | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

function dirigeantIdentity(dirigeant: RechercheDirigeant): {
  firstName: string;
  lastName: string;
  registryRole: string | null;
} {
  if (dirigeant.type === "PP") {
    return {
      firstName: dirigeant.prenom?.trim() ?? "",
      lastName: dirigeant.nom?.trim() ?? "",
      registryRole: dirigeant.fonction?.trim() ?? null,
    };
  }

  return {
    firstName: "(Legal entity)",
    lastName: dirigeant.raison_sociale?.trim() ?? "Unknown entity",
    registryRole: dirigeant.fonction?.trim() ?? null,
  };
}

function dirigeantBirthdate(dirigeant: RechercheDirigeant): string | null {
  if (dirigeant.type !== "PP") {
    return null;
  }
  const raw = dirigeant.date_naissance?.trim();
  if (!raw) {
    return null;
  }
  const parsed = Date.parse(raw);
  if (!Number.isFinite(parsed)) {
    return raw;
  }
  return new Date(parsed).toISOString().slice(0, 10);
}

function contactMatchesDirigeant(
  customData: Record<string, unknown>,
  identity: { firstName: string; lastName: string; registryRole: string | null },
  companyRecordId: string,
): boolean {
  const companyId = typeof customData.company === "string" ? customData.company.trim() : "";
  if (companyId !== companyRecordId) {
    return false;
  }

  const first = normalizePersonToken(
    typeof customData.first_name === "string" ? customData.first_name : undefined,
  );
  const last = normalizePersonToken(
    typeof customData.last_name === "string" ? customData.last_name : undefined,
  );
  if (first !== normalizePersonToken(identity.firstName)) {
    return false;
  }
  if (last !== normalizePersonToken(identity.lastName)) {
    return false;
  }

  if (identity.registryRole) {
    const role =
      typeof customData.registry_role === "string" ? customData.registry_role.trim() : "";
    if (role && normalizePersonToken(role) !== normalizePersonToken(identity.registryRole)) {
      return false;
    }
  }

  return true;
}

async function listExistingContactsForCompany(
  ctx: RegistryEnrichmentContext,
  contactsSchemaId: string,
  companyRecordId: string,
): Promise<Array<{ id: string; custom_data: unknown }>> {
  const { data, error } = await ctx.supabase
    .from("custom_records")
    .select("id, custom_data")
    .eq("org_id", ctx.organizationId)
    .eq("schema_id", contactsSchemaId)
    .eq("custom_data->>company", companyRecordId)
    .limit(200);

  if (error) {
    console.error("[import-dirigeants] list existing contacts", error);
    return [];
  }

  return data ?? [];
}

function buildContactValuesFromDirigeant(input: {
  dirigeant: RechercheDirigeant;
  companyRecordId: string;
  companyRecordName: string;
  companySchemaId: string;
  importDate: string;
}): Record<string, string> {
  const identity = dirigeantIdentity(input.dirigeant);
  const values: Record<string, string> = {
    first_name: identity.firstName,
    last_name: identity.lastName,
    company: input.companyRecordId,
    [lookupDisplayKey("company")]: input.companyRecordName,
    [lookupSchemaIdKey("company")]: input.companySchemaId,
    [CONTACT_SOURCE_FIELD_API]: "registry",
    is_registry_contact: "true",
    registry_import_date: input.importDate,
  };

  if (identity.registryRole) {
    values.title = identity.registryRole;
    values.registry_role = identity.registryRole;
  }

  const birthdate = dirigeantBirthdate(input.dirigeant);
  if (birthdate) {
    values.birthdate = birthdate;
  }

  return values;
}

export async function importDirigeantsAsContacts(
  ctx: RegistryEnrichmentContext,
  input: {
    companyRecordId: string;
    companyRecordName: string;
    companySchema: CustomObjectSchemaListItem;
    contactsSchema: CustomObjectSchemaListItem;
    selections: ImportDirigeantSelection[];
    siren?: string | null;
  },
): Promise<ImportDirigeantsResult> {
  if (input.companySchema.name !== COMPANIES_OBJECT_NAME) {
    return { ok: false, error: "Company schema must be Companies." };
  }
  if (input.contactsSchema.name !== CONTACTS_OBJECT_NAME) {
    return { ok: false, error: "Contacts schema must be Contacts." };
  }
  if (input.selections.length === 0) {
    return { ok: true, created: [], skipped: [] };
  }

  const existing = await listExistingContactsForCompany(
    ctx,
    input.contactsSchema.id,
    input.companyRecordId,
  );
  const importDate = new Date().toISOString().slice(0, 10);
  const created: Array<{ key: string; recordId: string; recordName: string }> = [];
  const skipped: Array<{ key: string; reason: string }> = [];

  for (const selection of input.selections) {
    const identity = dirigeantIdentity(selection.dirigeant);
    if (!identity.lastName) {
      skipped.push({ key: selection.key, reason: "missing_name" });
      continue;
    }

    const duplicate = existing.find((row) => {
      const customData =
        row.custom_data && typeof row.custom_data === "object"
          ? (row.custom_data as Record<string, unknown>)
          : {};
      return contactMatchesDirigeant(customData, identity, input.companyRecordId);
    });

    if (duplicate) {
      skipped.push({ key: selection.key, reason: "duplicate_contact" });
      continue;
    }

    const values = buildContactValuesFromDirigeant({
      dirigeant: selection.dirigeant,
      companyRecordId: input.companyRecordId,
      companyRecordName: input.companyRecordName,
      companySchemaId: input.companySchema.id,
      importDate,
    });

    const result = await createPilotRecord(ctx.supabase, {
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      schema: input.contactsSchema,
      values,
      webhookContext: { source: "operations" },
    });

    if (!result.ok) {
      skipped.push({ key: selection.key, reason: result.error });
      continue;
    }

    created.push({
      key: selection.key,
      recordId: result.recordId,
      recordName: result.recordName,
    });
    existing.push({ id: result.recordId, custom_data: result.record.customData });
  }

  await logRegistryEnrichment({
    organizationId: ctx.organizationId,
    recordId: input.companyRecordId,
    sourceApi: "recherche-entreprises",
    query: "import_dirigeants",
    siren: input.siren ?? null,
    fieldsChanged: {
      createdContactIds: created.map((row) => row.recordId),
      skipped,
    },
    createdBy: ctx.userId,
  });

  return { ok: true, created, skipped };
}
