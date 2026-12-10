import type { SupabaseClient } from "@supabase/supabase-js";

import type { ExportRecordRow } from "@/lib/export/build-object-csv";
import { EXPORT_RECORD_PAGE_SIZE } from "@/lib/export/types";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

export async function fetchAllRecordsForExport(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    schema: CustomObjectSchemaListItem;
  },
): Promise<{ ok: true; records: ExportRecordRow[] } | { ok: false; error: string }> {
  const records: ExportRecordRow[] = [];
  let cursor: string | null = null;

  while (true) {
    let query = supabase
      .from("custom_records")
      .select("id, name, custom_data, created_at, updated_at, created_by, updated_by")
      .eq("org_id", input.organizationId)
      .eq("schema_id", input.schema.id)
      .order("id", { ascending: true })
      .limit(EXPORT_RECORD_PAGE_SIZE);

    if (cursor) {
      query = query.gt("id", cursor);
    }

    const { data, error } = await query;

    if (error) {
      console.error("[export] fetch records", error);
      return { ok: false, error: error.message };
    }

    const batch = data ?? [];
    if (batch.length === 0) {
      break;
    }

    for (const row of batch) {
      records.push({
        id: row.id as string,
        name: (row.name as string) ?? "",
        customData:
          row.custom_data && typeof row.custom_data === "object"
            ? (row.custom_data as Record<string, unknown>)
            : {},
        createdAt: (row.created_at as string | null) ?? null,
        updatedAt: (row.updated_at as string | null) ?? null,
        createdBy: (row.created_by as string | null) ?? null,
        updatedBy: (row.updated_by as string | null) ?? null,
      });
    }

    cursor = batch[batch.length - 1]!.id as string;
    if (batch.length < EXPORT_RECORD_PAGE_SIZE) {
      break;
    }
  }

  return { ok: true, records };
}
