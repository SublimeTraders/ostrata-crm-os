/**
 * Lot4: Purge expired plugin subscriptions.
 *
 * Runs periodically to hard-delete plugin-owned data when grace period ends.
 */

import { createServiceRoleClient } from '@/lib/supabase/service-role';

export type PurgeResult = {
  processed: number;
  purged: number;
  errors: number;
};

/**
 * Find and purge plugin subscriptions where grace period has ended.
 *
 * For each expired grace subscription:
 * 1. Hard-delete all plugin-owned records (plugin_id matches) - CHILDREN FIRST
 * 2. Hard-delete all plugin-owned objects (plugin_id matches) - PARENTS SECOND
 * 3. Set workspace_plugins.status = 'purged' (keep the row)
 *
 * Deletion order is critical: custom_records.schema_id FK → custom_object_schemas (NO CASCADE).
 * Core CRM objects and other plugins' data are NOT touched.
 */
export async function purgeExpiredPluginSubscriptions(): Promise<PurgeResult> {
  const supabase = createServiceRoleClient();
  const now = new Date();

  const result: PurgeResult = {
    processed: 0,
    purged: 0,
    errors: 0,
  };

  // Find subscriptions where grace period has ended
  const { data: expiredSubs, error: fetchError } = await supabase
    .from('workspace_plugins')
    .select('id, workspace_id, plugin_id, grace_ends_at')
    .eq('status', 'grace')
    .not('grace_ends_at', 'is', null)
    .lt('grace_ends_at', now.toISOString());

  if (fetchError) {
    console.error('[purge-plugins] Failed to fetch expired subscriptions:', fetchError);
    result.errors++;
    return result;
  }

  if (!expiredSubs || expiredSubs.length === 0) {
    console.log('[purge-plugins] No expired plugin subscriptions to purge');
    return result;
  }

  console.log(`[purge-plugins] Found ${expiredSubs.length} expired plugin subscription(s)`);

  for (const sub of expiredSubs) {
    result.processed++;

    try {
      // CRITICAL: Delete children before parents to avoid FK constraint violations
      // custom_records.schema_id → custom_object_schemas (NO CASCADE)
      
      // 1. Hard-delete all plugin-owned custom_records FIRST
      const { data: deletedRecords, error: recordsError } = await supabase
        .from('custom_records')
        .delete()
        .eq('org_id', sub.workspace_id)
        .eq('plugin_id', sub.plugin_id)
        .select('id');

      if (recordsError) {
        console.error(
          `[purge-plugins] Failed to delete records for ${sub.plugin_id} in ${sub.workspace_id}:`,
          recordsError
        );
        result.errors++;
        continue;
      }

      const recordCount = deletedRecords?.length || 0;

      // 2. Hard-delete all plugin-owned custom_object_schemas SECOND
      const { data: deletedObjects, error: objectsError } = await supabase
        .from('custom_object_schemas')
        .delete()
        .eq('org_id', sub.workspace_id)
        .eq('plugin_id', sub.plugin_id)
        .select('id');

      if (objectsError) {
        console.error(
          `[purge-plugins] Failed to delete objects for ${sub.plugin_id} in ${sub.workspace_id}:`,
          objectsError
        );
        result.errors++;
        continue;
      }

      const objectCount = deletedObjects?.length || 0;

      // Set status to purged (keep the row for subscription history)
      const { error: updateError } = await supabase
        .from('workspace_plugins')
        .update({
          status: 'purged',
          purged_at: now.toISOString(),
          updated_at: now.toISOString(),
        })
        .eq('id', sub.id);

      if (updateError) {
        console.error(
          `[purge-plugins] Failed to update status to purged for ${sub.plugin_id}:`,
          updateError
        );
        result.errors++;
        continue;
      }

      console.log(
        `[purge-plugins] Purged ${sub.plugin_id} from ${sub.workspace_id}: ${recordCount} records, ${objectCount} objects`
      );

      result.purged++;
    } catch (err) {
      console.error(
        `[purge-plugins] Error purging ${sub.plugin_id} from ${sub.workspace_id}:`,
        err
      );
      result.errors++;
    }
  }

  console.log(
    `[purge-plugins] Completed: ${result.purged}/${result.processed} purged, ${result.errors} errors`
  );

  return result;
}
