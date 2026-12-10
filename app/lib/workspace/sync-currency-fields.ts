import type { SupabaseClient } from "@supabase/supabase-js";

import { normalizeCurrencyCode } from "@/lib/workspace/currency-field";
import {
  SCHEMA_BASE_SELECT,
  updateCustomObjectSchemaRow,
} from "@/lib/workspace/custom-object-schema-columns";
import {
  mergeSchemaDefinitionMeta,
  parseSchemaDefinitionDocument,
  serializeSchemaDefinitionDocument,
} from "@/lib/workspace/schema-definition-document";

/**
 * When workspace default currency changes, align system currency fields that still
 * use the previous default (or have no code) so Deal amount and similar fields match setup.
 */
export async function syncSystemCurrencyFieldsToWorkspaceDefault(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  previousDefault: string,
  newDefault: string,
): Promise<void> {
  const previous = normalizeCurrencyCode(previousDefault, newDefault);
  const next = normalizeCurrencyCode(newDefault, previous);

  if (previous === next) {
    return;
  }

  const { data: rows, error: fetchError } = await supabase
    .from("custom_object_schemas")
    .select(SCHEMA_BASE_SELECT)
    .eq("org_id", organizationId);

  if (fetchError) {
    console.error("[workspace] syncSystemCurrencyFields fetch", fetchError);
    return;
  }

  const now = new Date().toISOString();

  for (const row of rows ?? []) {
    const { fields: existing, meta } = parseSchemaDefinitionDocument(row.schema_definition, {
      objectName: row.name,
    });

    let changed = false;
    const nextFields = existing.map((field) => {
      if (field.type !== "currency" || field.createdBy !== "system") {
        return field;
      }

      const code = field.currencyCode;
      if (code && code !== previous) {
        return field;
      }

      changed = true;
      return {
        ...field,
        currencyCode: next,
        updatedAt: now,
        updatedBy: userId,
      };
    });

    if (!changed) {
      continue;
    }

    const { error: updateError } = await updateCustomObjectSchemaRow(
      supabase,
      row.id,
      organizationId,
      {
        schema_definition: serializeSchemaDefinitionDocument(
          nextFields,
          mergeSchemaDefinitionMeta(meta, { updatedBy: userId, updatedAt: now }),
        ),
        updated_at: now,
        updated_by: userId,
      },
    );

    if (updateError) {
      console.error("[workspace] syncSystemCurrencyFields update", updateError);
    }
  }
}
