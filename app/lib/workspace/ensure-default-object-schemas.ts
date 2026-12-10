import type { SupabaseClient } from "@supabase/supabase-js";

import { ensureStandardViewsForOrg } from "@/lib/standard-views/ensure-standard-views";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { seedDefaultObjectSchemas } from "@/lib/workspace/seed-default-object-schemas";

/**
 * Provisions default object schemas after org creation. Prefers service role (server-only);
 * falls back to the provided client when service role is unavailable.
 */
export async function ensureDefaultObjectSchemasForOrg(
  organizationId: string,
  fallbackClient?: SupabaseClient,
): Promise<void> {
  let client: SupabaseClient;

  try {
    client = createServiceRoleClient();
  } catch {
    if (!fallbackClient) {
      console.error(
        "[workspace] ensureDefaultObjectSchemasForOrg: service role missing and no fallback client",
      );
      return;
    }
    client = fallbackClient;
  }

  const result = await seedDefaultObjectSchemas(client, organizationId);

  if (!result.ok) {
    console.error("[workspace] seed default object schemas failed:", result.error);
  }

  await ensureStandardViewsForOrg(organizationId, client);
}
