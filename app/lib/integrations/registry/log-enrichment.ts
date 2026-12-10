import { createServiceRoleClient } from "@/lib/supabase/service-role";

export async function logRegistryEnrichment(input: {
  organizationId: string;
  recordId?: string | null;
  sourceApi: string;
  query?: string | null;
  siren?: string | null;
  fieldsChanged?: Record<string, unknown> | null;
  createdBy?: string | null;
}): Promise<void> {
  const supabase = createServiceRoleClient();
  const { error } = await supabase.from("registry_enrichment_logs").insert({
    organization_id: input.organizationId,
    record_id: input.recordId ?? null,
    source_api: input.sourceApi,
    query: input.query ?? null,
    siren: input.siren ?? null,
    fields_changed: input.fieldsChanged ?? null,
    created_by: input.createdBy ?? null,
  });

  if (error) {
    console.error("[registry-enrichment-log] insert", error);
  }
}
