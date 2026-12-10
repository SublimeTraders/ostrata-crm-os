import type { SupabaseClient } from "@supabase/supabase-js";

import { createServiceRoleClient } from "@/lib/supabase/service-role";
import {
  getCustomObjectSchema,
  listCustomObjectSchemasEnsuringDefaults,
  type CustomObjectSchemaListItem,
} from "@/lib/workspace/custom-object-schemas";

export function createApiSupabaseClient(): SupabaseClient {
  return createServiceRoleClient();
}

export async function resolveObjectByApiName(
  supabase: SupabaseClient,
  organizationId: string,
  objectApiName: string,
): Promise<{ schema: CustomObjectSchemaListItem } | { error: "not_found" }> {
  const { data: schemas, error } = await listCustomObjectSchemasEnsuringDefaults(
    supabase,
    organizationId,
  );

  if (error) {
    console.error("[api] resolve object list", error);
    return { error: "not_found" };
  }

  const normalized = objectApiName.trim().toLowerCase();
  const schema = schemas.find((item) => item.apiName.toLowerCase() === normalized);

  if (!schema) {
    return { error: "not_found" };
  }

  return { schema };
}

export async function resolveObjectById(
  supabase: SupabaseClient,
  organizationId: string,
  schemaId: string,
): Promise<{ schema: CustomObjectSchemaListItem } | { error: "not_found" }> {
  const { data, error } = await getCustomObjectSchema(supabase, organizationId, schemaId);

  if (error || !data) {
    return { error: "not_found" };
  }

  return { schema: data };
}

export function apiActorUserId(auth: { actorUserId: string | null }): string {
  if (!auth.actorUserId) {
    throw new Error("API key has no valid actor user for record attribution.");
  }
  return auth.actorUserId;
}
