import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { updatePilotRecord } from "@/lib/workspace/pilot-records";

import {
  bodaccPublishedAt,
  bodaccRecordSummary,
  createBodaccClient,
  getBodaccRecordId,
  type BodaccClient,
} from "./bodacc-client";
import { sirenFromCompanyCustomData } from "./enrich-company";
import { logRegistryEnrichment } from "./log-enrichment";
import type { BodaccRecord, RegistryEnrichmentContext } from "./types";
import { assertRegistryIntegrationEnabled } from "./workspace-settings";

const COMPANIES_OBJECT_NAME = "Companies";

export type BodaccCheckResult =
  | {
      ok: true;
      newEvents: number;
      pendingEventIds: string[];
      latestSummary: string | null;
    }
  | { ok: false; error: string };

function readCustomData(row: { custom_data?: unknown } | null): Record<string, unknown> {
  if (!row?.custom_data || typeof row.custom_data !== "object") {
    return {};
  }
  return row.custom_data as Record<string, unknown>;
}

async function findExistingBodaccRecordIds(
  ctx: RegistryEnrichmentContext,
  bodaccRecordIds: string[],
): Promise<Set<string>> {
  if (bodaccRecordIds.length === 0) {
    return new Set();
  }

  const { data, error } = await ctx.supabase
    .from("registry_bodacc_events")
    .select("bodacc_record_id")
    .eq("organization_id", ctx.organizationId)
    .in("bodacc_record_id", bodaccRecordIds);

  if (error) {
    console.error("[bodacc-service] find existing", error);
    return new Set();
  }

  return new Set((data ?? []).map((row) => row.bodacc_record_id));
}

export async function storePendingBodaccEvents(
  ctx: RegistryEnrichmentContext,
  input: {
    companyRecordId: string;
    records: BodaccRecord[];
  },
): Promise<{ insertedIds: string[]; skippedIds: string[] }> {
  const recordIds = input.records.map((record) => getBodaccRecordId(record));
  const existing = await findExistingBodaccRecordIds(ctx, recordIds);
  const insertedIds: string[] = [];
  const skippedIds: string[] = [];

  for (const record of input.records) {
    if (existing.has(getBodaccRecordId(record))) {
      skippedIds.push(getBodaccRecordId(record));
      continue;
    }

    const summary = bodaccRecordSummary(record);
    const publishedAt = bodaccPublishedAt(record);
    const recordId = getBodaccRecordId(record);
    const now = new Date().toISOString();
    const { data, error } = await ctx.supabase
      .from("registry_bodacc_events")
      .insert({
        organization_id: ctx.organizationId,
        company_record_id: input.companyRecordId,
        bodacc_record_id: recordId,
        event_type: record.fields?.typeavis_lib ?? record.typeavis_lib ?? record.fields?.typeavis ?? record.typeavis ?? null,
        published_at: publishedAt,
        summary,
        proposed_changes: [],
        status: "pending",
        created_at: now,
        updated_at: now,
      })
      .select("id")
      .maybeSingle();

    if (error) {
      if (error.code === "23505") {
        skippedIds.push(recordId);
        continue;
      }
      console.error("[bodacc-service] insert event", error);
      skippedIds.push(recordId);
      continue;
    }

    if (data?.id) {
      insertedIds.push(data.id);
    }
    existing.add(recordId);
  }

  return { insertedIds, skippedIds };
}

export async function setCompanyBodaccAlert(
  ctx: RegistryEnrichmentContext,
  input: {
    companyRecordId: string;
    companySchema: CustomObjectSchemaListItem;
    enabled: boolean;
    lastEventSummary?: string | null;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (input.companySchema.name !== COMPANIES_OBJECT_NAME) {
    return { ok: false, error: "Schema must be Companies." };
  }

  const values: Record<string, string> = {
    bodacc_alert: input.enabled ? "true" : "false",
  };
  if (input.lastEventSummary?.trim()) {
    values.bodacc_last_event = input.lastEventSummary.trim();
  }

  const update = await updatePilotRecord(ctx.supabase, {
    organizationId: ctx.organizationId,
    userId: ctx.userId,
    schema: input.companySchema,
    recordId: input.companyRecordId,
    values,
    webhookContext: { source: "operations" },
  });

  if (!update.ok) {
    return { ok: false, error: update.error };
  }

  return { ok: true };
}

export async function checkBodaccForCompany(
  ctx: RegistryEnrichmentContext,
  input: {
    companyRecordId: string;
    companySchema: CustomObjectSchemaListItem;
    bodaccClient?: BodaccClient;
  },
): Promise<BodaccCheckResult> {
  await assertRegistryIntegrationEnabled(ctx.organizationId);

  const { data: row, error } = await ctx.supabase
    .from("custom_records")
    .select("custom_data")
    .eq("id", input.companyRecordId)
    .eq("org_id", ctx.organizationId)
    .eq("schema_id", input.companySchema.id)
    .maybeSingle();

  if (error) {
    return { ok: false, error: error.message };
  }
  if (!row) {
    return { ok: false, error: "Company record not found." };
  }

  const customData = readCustomData(row);
  const siren = sirenFromCompanyCustomData(customData);
  if (!siren) {
    return { ok: false, error: "Company has no SIREN." };
  }

  const client = input.bodaccClient ?? createBodaccClient();
  const { records } = await client.searchBySiren(siren);
  const store = await storePendingBodaccEvents(ctx, {
    companyRecordId: input.companyRecordId,
    records,
  });

  let latestSummary: string | null = null;
  if (records.length > 0) {
    latestSummary = bodaccRecordSummary(records[0]!);
  }

  if (store.insertedIds.length > 0) {
    const alert = await setCompanyBodaccAlert(ctx, {
      companyRecordId: input.companyRecordId,
      companySchema: input.companySchema,
      enabled: true,
      lastEventSummary: latestSummary,
    });
    if (!alert.ok) {
      return { ok: false, error: alert.error };
    }
  }

  await logRegistryEnrichment({
    organizationId: ctx.organizationId,
    recordId: input.companyRecordId,
    sourceApi: "bodacc",
    query: siren,
    siren,
    fieldsChanged: {
      insertedEventIds: store.insertedIds,
      skippedBodaccRecordIds: store.skippedIds,
    },
    createdBy: ctx.userId,
  });

  return {
    ok: true,
    newEvents: store.insertedIds.length,
    pendingEventIds: store.insertedIds,
    latestSummary,
  };
}
