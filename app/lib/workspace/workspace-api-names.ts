import type { SupabaseClient } from "@supabase/supabase-js";

import { RESERVED_FIELD_API_NAMES } from "@/lib/workspace/api-name";
import {
  listCustomObjectSchemas,
  type CustomObjectSchemaListItem,
} from "@/lib/workspace/custom-object-schemas";

export type WorkspaceApiNameIndex = {
  objectApiNames: Map<string, string>;
};

export async function loadWorkspaceApiNameIndex(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<{ index: WorkspaceApiNameIndex; error: string | null }> {
  const { data, error } = await listCustomObjectSchemas(supabase, organizationId);
  if (error) {
    return { index: { objectApiNames: new Map() }, error };
  }
  return { index: buildWorkspaceApiNameIndex(data), error: null };
}

export function buildWorkspaceApiNameIndex(
  schemas: CustomObjectSchemaListItem[],
): WorkspaceApiNameIndex {
  const objectApiNames = new Map<string, string>();

  for (const schema of schemas) {
    objectApiNames.set(schema.apiName.toLowerCase(), schema.id);
  }

  return { objectApiNames };
}

export type ObjectApiNameAvailabilityOptions = {
  /** Object schema being updated (exclude its current api name). */
  excludeObjectSchemaId?: string;
};

/** Whether an object API name collides with another object in the org. */
export function isObjectApiNameTaken(
  apiName: string,
  index: WorkspaceApiNameIndex,
  options?: ObjectApiNameAvailabilityOptions,
): boolean {
  const key = apiName.toLowerCase();

  if (RESERVED_FIELD_API_NAMES.has(key)) {
    return true;
  }

  const objectOwner = index.objectApiNames.get(key);
  return Boolean(objectOwner && objectOwner !== options?.excludeObjectSchemaId);
}

/** @deprecated Use {@link isObjectApiNameTaken}. */
export const isWorkspaceApiNameTaken = isObjectApiNameTaken;
