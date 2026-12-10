/**
 * Lot2: Plugin schema lifecycle management.
 *
 * Handles applying, soft-deleting, and undeleting plugin schema packs.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { PluginManifest } from './workspace-plugin-entitlement';

export type SchemaObject = {
  name: string;
  apiName: string;
  description?: string;
  fields: SchemaField[];
};

export type SchemaField = {
  name: string;
  apiName: string;
  type: string;
  required?: boolean;
  options?: Array<{ name: string; apiName: string }>;
  lookup?: { targetObjectApiName: string };
};

export type SchemaPack = {
  id: string;
  name: string;
  description?: string;
  objects: SchemaObject[];
};

export type SchemaApplicationResult = {
  applied: number;
  skipped: number;
  skippedObjects: string[];
};

/**
 * Apply a plugin's schema pack to a workspace.
 *
 * Creates objects and fields defined in the schema pack. Tags all created
 * objects/records with plugin_id. Skips objects whose names conflict with
 * existing core or plugin objects (locked decision per requirements).
 *
 * @param supabase - Supabase client (service role)
 * @param workspaceId - Target workspace UUID
 * @param pluginId - Plugin slug
 * @param manifest - Plugin manifest containing schema packs
 * @returns Application result with counts and skipped object names
 */
export async function applyPluginSchema(
  supabase: SupabaseClient,
  workspaceId: string,
  pluginId: string,
  manifest: PluginManifest
): Promise<SchemaApplicationResult> {
  const result: SchemaApplicationResult = {
    applied: 0,
    skipped: 0,
    skippedObjects: [],
  };

  if (!manifest.schemaPacks || manifest.schemaPacks.length === 0) {
    console.log(`[plugin-schema] No schema packs in ${pluginId}, skipping`);
    return result;
  }

  for (const pack of manifest.schemaPacks) {
    for (const obj of pack.objects as SchemaObject[]) {
      try {
        // Check for existing object with same api_name
        const { data: existing } = await supabase
          .from('custom_object_schemas')
          .select('id, api_name, plugin_id, deleted_at')
          .eq('org_id', workspaceId)
          .ilike('api_name', obj.apiName)
          .maybeSingle();

        if (existing) {
          // If soft-deleted AND owned by same plugin → undelete it
          if (existing.deleted_at && existing.plugin_id === pluginId) {
            const { error: undeleteError } = await supabase
              .from('custom_object_schemas')
              .update({ deleted_at: null })
              .eq('id', existing.id);

            if (undeleteError) {
              console.error(
                `[plugin-schema] Failed to undelete object ${obj.apiName}:`,
                undeleteError
              );
              result.skipped++;
              result.skippedObjects.push(obj.apiName);
            } else {
              console.log(
                `[plugin-schema] Undeleted object "${obj.apiName}" from ${pluginId} (${existing.id})`
              );
              result.applied++;
            }
            continue;
          }

          // Otherwise: name conflict with core or other plugin
          console.log(
            `[plugin-schema] Skipping object "${obj.apiName}" from ${pluginId}: name conflict with existing object (owner: ${existing.plugin_id || 'core'})`
          );
          result.skipped++;
          result.skippedObjects.push(obj.apiName);
          continue;
        }

        // Create the object schema
        const schemaDefinition = {
          fields: (obj.fields || []).map((field: SchemaField) => ({
            name: field.name,
            apiName: field.apiName,
            type: field.type,
            required: field.required || false,
            maxLength: getFieldMaxLength(field.type),
            ...(field.options && { selectOptions: field.options }),
            ...(field.lookup && {
              lookup: {
                targetSchemaId: field.lookup.targetObjectApiName,
                cardinality: 'one',
              },
            }),
          })),
        };

        const { data: createdObject, error: createError } = await supabase
          .from('custom_object_schemas')
          .insert({
            org_id: workspaceId,
            name: obj.name,
            api_name: obj.apiName,
            schema_definition: schemaDefinition,
            plugin_id: pluginId,
            created_by: null,
            updated_by: null,
          })
          .select('id')
          .single();

        if (createError) {
          console.error(
            `[plugin-schema] Failed to create object ${obj.apiName} from ${pluginId}:`,
            createError
          );
          result.skipped++;
          result.skippedObjects.push(obj.apiName);
          continue;
        }

        console.log(
          `[plugin-schema] Created object "${obj.apiName}" from ${pluginId} (${createdObject.id})`
        );
        result.applied++;
      } catch (err) {
        console.error(
          `[plugin-schema] Error applying object ${obj.apiName} from ${pluginId}:`,
          err
        );
        result.skipped++;
        result.skippedObjects.push(obj.apiName);
      }
    }
  }

  console.log(
    `[plugin-schema] Applied schema for ${pluginId}: ${result.applied} objects created, ${result.skipped} skipped`
  );

  return result;
}

/**
 * Soft-delete all objects and records owned by a plugin.
 *
 * Sets deleted_at timestamp on all custom_object_schemas and custom_records
 * where plugin_id matches. Does NOT hard-delete; items can be undeleted on
 * resubscribe while still in grace period.
 *
 * @param supabase - Supabase client (service role)
 * @param workspaceId - Target workspace UUID
 * @param pluginId - Plugin slug
 * @returns Number of objects and records soft-deleted
 */
export async function softDeletePluginSchema(
  supabase: SupabaseClient,
  workspaceId: string,
  pluginId: string
): Promise<{ objectsDeleted: number; recordsDeleted: number }> {
  const now = new Date().toISOString();

  // Soft-delete objects
  const { data: deletedObjects, error: objectError } = await supabase
    .from('custom_object_schemas')
    .update({ deleted_at: now })
    .eq('org_id', workspaceId)
    .eq('plugin_id', pluginId)
    .is('deleted_at', null)
    .select('id');

  if (objectError) {
    console.error(
      `[plugin-schema] Failed to soft-delete objects for ${pluginId}:`,
      objectError
    );
  }

  const objectsDeleted = deletedObjects?.length || 0;

  // Soft-delete records owned by this plugin
  const { data: deletedRecords, error: recordError } = await supabase
    .from('custom_records')
    .update({ deleted_at: now })
    .eq('org_id', workspaceId)
    .eq('plugin_id', pluginId)
    .is('deleted_at', null)
    .select('id');

  if (recordError) {
    console.error(
      `[plugin-schema] Failed to soft-delete records for ${pluginId}:`,
      recordError
    );
  }

  const recordsDeleted = deletedRecords?.length || 0;

  console.log(
    `[plugin-schema] Soft-deleted ${objectsDeleted} objects and ${recordsDeleted} records for ${pluginId} in workspace ${workspaceId}`
  );

  return { objectsDeleted, recordsDeleted };
}

/**
 * Undelete (restore) all objects and records owned by a plugin.
 *
 * Clears deleted_at timestamp on all soft-deleted items. Used when user
 * resubscribes while still in grace period.
 *
 * @param supabase - Supabase client (service role)
 * @param workspaceId - Target workspace UUID
 * @param pluginId - Plugin slug
 * @returns Number of objects and records undeleted
 */
export async function undeletePluginSchema(
  supabase: SupabaseClient,
  workspaceId: string,
  pluginId: string
): Promise<{ objectsRestored: number; recordsRestored: number }> {
  // Undelete objects
  const { data: restoredObjects, error: objectError } = await supabase
    .from('custom_object_schemas')
    .update({ deleted_at: null })
    .eq('org_id', workspaceId)
    .eq('plugin_id', pluginId)
    .not('deleted_at', 'is', null)
    .select('id');

  if (objectError) {
    console.error(
      `[plugin-schema] Failed to undelete objects for ${pluginId}:`,
      objectError
    );
  }

  const objectsRestored = restoredObjects?.length || 0;

  // Undelete records
  const { data: restoredRecords, error: recordError } = await supabase
    .from('custom_records')
    .update({ deleted_at: null })
    .eq('org_id', workspaceId)
    .eq('plugin_id', pluginId)
    .not('deleted_at', 'is', null)
    .select('id');

  if (recordError) {
    console.error(
      `[plugin-schema] Failed to undelete records for ${pluginId}:`,
      recordError
    );
  }

  const recordsRestored = restoredRecords?.length || 0;

  console.log(
    `[plugin-schema] Undeleted ${objectsRestored} objects and ${recordsRestored} records for ${pluginId} in workspace ${workspaceId}`
  );

  return { objectsRestored, recordsRestored };
}

/**
 * Get max length for a field type (helper for schema application).
 */
function getFieldMaxLength(fieldType: string): number | null {
  switch (fieldType) {
    case 'text_short':
      return 255;
    case 'text_long':
      return 10000;
    case 'url':
      return 2048;
    case 'email':
      return 320;
    case 'phone':
      return 50;
    default:
      return null;
  }
}
