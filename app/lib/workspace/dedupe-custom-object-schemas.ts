import type { SupabaseClient } from "@supabase/supabase-js";

export type DedupeCustomObjectSchemasResult =
  | { ok: true; removed: number; recordsReassigned: number }
  | { ok: false; error: string };

/**
 * Keeps one schema per object name per workspace (lowest id wins).
 * Reassigns records off duplicate schemas before delete.
 */
export async function dedupeCustomObjectSchemasForOrg(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<DedupeCustomObjectSchemasResult> {
  const { data: schemas, error: listError } = await supabase
    .from("custom_object_schemas")
    .select("id, name")
    .eq("org_id", organizationId)
    .order("id", { ascending: true });

  if (listError) {
    return { ok: false, error: listError.message };
  }

  const keeperByName = new Map<string, string>();
  const duplicateIds: { id: string; keeperId: string }[] = [];

  for (const row of schemas ?? []) {
    const existingKeeper = keeperByName.get(row.name);
    if (!existingKeeper) {
      keeperByName.set(row.name, row.id);
      continue;
    }
    duplicateIds.push({ id: row.id, keeperId: existingKeeper });
  }

  if (duplicateIds.length === 0) {
    return { ok: true, removed: 0, recordsReassigned: 0 };
  }

  let recordsReassigned = 0;

  for (const { id: duplicateId, keeperId } of duplicateIds) {
    const { data: records, error: recordsError } = await supabase
      .from("custom_records")
      .select("id")
      .eq("schema_id", duplicateId);

    if (recordsError) {
      return { ok: false, error: recordsError.message };
    }

    if (records?.length) {
      const { error: updateError } = await supabase
        .from("custom_records")
        .update({ schema_id: keeperId })
        .eq("schema_id", duplicateId);

      if (updateError) {
        return { ok: false, error: updateError.message };
      }
      recordsReassigned += records.length;
    }

    const { error: deleteError } = await supabase
      .from("custom_object_schemas")
      .delete()
      .eq("id", duplicateId);

    if (deleteError) {
      return { ok: false, error: deleteError.message };
    }
  }

  return { ok: true, removed: duplicateIds.length, recordsReassigned };
}
