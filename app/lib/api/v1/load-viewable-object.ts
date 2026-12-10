import { canViewSchema } from "@/lib/api/api-permissions";
import {
  createApiSupabaseClient,
  resolveObjectByApiName,
} from "@/lib/api/resolve-object-by-api-name";
import { apiForbidden, apiNotFound } from "@/lib/api/responses";
import type { ApiHandlerContext } from "@/lib/api/with-api-auth";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

export type LoadedViewableObject = {
  supabase: ReturnType<typeof createApiSupabaseClient>;
  schema: CustomObjectSchemaListItem;
};

/**
 * Shared v1 handler prelude: resolve the object by apiName (404 when missing)
 * and enforce schema visibility (403). Returns a ready Response on failure.
 */
export async function loadViewableObject(
  ctx: ApiHandlerContext,
  objectApiName: string,
): Promise<LoadedViewableObject | Response> {
  const supabase = createApiSupabaseClient();
  const resolved = await resolveObjectByApiName(supabase, ctx.auth.orgId, objectApiName);

  if ("error" in resolved) {
    return apiNotFound("Object not found.");
  }

  if (!canViewSchema(ctx.auth.capabilities, resolved.schema.id)) {
    return apiForbidden();
  }

  return { supabase, schema: resolved.schema };
}
