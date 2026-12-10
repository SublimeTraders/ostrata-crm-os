import "server-only";

import { createServiceRoleClient } from "@/lib/supabase/service-role";

/**
 * True once at least one platform admin exists (initial bootstrap finished).
 */
export async function isSetupComplete(): Promise<boolean> {
  try {
    const service = createServiceRoleClient();
    const { count, error } = await service
      .from("platform_admins")
      .select("user_id", { count: "exact", head: true });

    if (error) {
      console.error("[setup] isSetupComplete", error);
      return false;
    }

    return (count ?? 0) > 0;
  } catch (err) {
    console.error("[setup] isSetupComplete", err);
    return false;
  }
}
