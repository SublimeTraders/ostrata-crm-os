import { createServiceRoleClient } from "@/lib/supabase/service-role";

import type { RegistryFieldSource } from "./types";

export type RecordFieldProvenance = Record<string, RegistryFieldSource>;

export async function getRecordFieldProvenance(input: {
  organizationId: string;
  recordId: string;
}): Promise<RecordFieldProvenance> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("registry_field_provenance")
    .select("field_api_name, source")
    .eq("organization_id", input.organizationId)
    .eq("record_id", input.recordId);

  if (error) {
    console.error("[registry-provenance] get", error);
    return {};
  }

  const provenance: RecordFieldProvenance = {};
  for (const row of data ?? []) {
    if (row.field_api_name && (row.source === "manual" || row.source === "registry")) {
      provenance[row.field_api_name] = row.source;
    }
  }
  return provenance;
}

export async function setFieldProvenance(input: {
  organizationId: string;
  recordId: string;
  fieldApiName: string;
  source: RegistryFieldSource;
}): Promise<void> {
  const supabase = createServiceRoleClient();
  const now = new Date().toISOString();
  const { error } = await supabase.from("registry_field_provenance").upsert(
    {
      organization_id: input.organizationId,
      record_id: input.recordId,
      field_api_name: input.fieldApiName,
      source: input.source,
      updated_at: now,
    },
    { onConflict: "organization_id,record_id,field_api_name" },
  );

  if (error) {
    throw new Error(error.message);
  }
}

export async function setFieldsProvenance(input: {
  organizationId: string;
  recordId: string;
  fieldApiNames: string[];
  source: RegistryFieldSource;
}): Promise<void> {
  if (input.fieldApiNames.length === 0) {
    return;
  }

  const supabase = createServiceRoleClient();
  const now = new Date().toISOString();
  const rows = input.fieldApiNames.map((fieldApiName) => ({
    organization_id: input.organizationId,
    record_id: input.recordId,
    field_api_name: fieldApiName,
    source: input.source,
    updated_at: now,
  }));

  const { error } = await supabase
    .from("registry_field_provenance")
    .upsert(rows, { onConflict: "organization_id,record_id,field_api_name" });

  if (error) {
    throw new Error(error.message);
  }
}

export async function markFieldsAsManual(input: {
  organizationId: string;
  recordId: string;
  fieldApiNames: string[];
}): Promise<void> {
  await setFieldsProvenance({
    organizationId: input.organizationId,
    recordId: input.recordId,
    fieldApiNames: input.fieldApiNames,
    source: "manual",
  });
}
