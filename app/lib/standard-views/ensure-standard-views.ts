import type { SupabaseClient } from "@supabase/supabase-js";

import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { seedStandardViewsForOrg } from "@/lib/standard-views/standard-views-db";

/**
 * Provisions Standard Views after default object schemas exist.
 * Prefers service role; falls back to the provided client.
 */
export async function ensureStandardViewsForOrg(
  organizationId: string,
  fallbackClient?: SupabaseClient,
  createdBy?: string | null,
): Promise<void> {
  let client: SupabaseClient;

  try {
    client = createServiceRoleClient();
  } catch {
    if (!fallbackClient) {
      console.error(
        "[standard-views] ensureStandardViewsForOrg: service role missing and no fallback client",
      );
      return;
    }
    client = fallbackClient;
  }

  const result = await seedStandardViewsForOrg(client, organizationId, createdBy);
  if (!result.ok) {
    console.error("[standard-views] seed failed:", result.error);
  }
}
