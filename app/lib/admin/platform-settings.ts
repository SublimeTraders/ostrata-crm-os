import type { SupabaseClient } from "@supabase/supabase-js";
import { unstable_noStore as noStore } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

const PLATFORM_SETTINGS_ROW_ID = 1;

/** Public self-service signup is on unless the singleton row says otherwise. */
export async function isPlatformSignupEnabled(
  client?: SupabaseClient,
): Promise<boolean> {
  noStore();

  try {
    const supabase = client ?? (await createClient());
    const { data, error } = await supabase
      .from("platform_settings")
      .select("signup_enabled")
      .eq("id", PLATFORM_SETTINGS_ROW_ID)
      .maybeSingle();

    if (error) {
      // Fail closed: the flag is an admin kill-switch, so a read failure must
      // not silently re-enable signups. (Missing row still defaults to on.)
      console.error("[platform-settings] read signup_enabled", error);
      return false;
    }

    return data?.signup_enabled ?? true;
  } catch (err) {
    console.error("[platform-settings] read signup_enabled", err);
    return false;
  }
}

/** Service-role read for auth guards (callback, server actions). */
export async function isPlatformSignupEnabledWithServiceRole(): Promise<boolean> {
  try {
    const service = createServiceRoleClient();
    return isPlatformSignupEnabled(service);
  } catch (err) {
    console.error("[platform-settings] service-role read", err);
    return false;
  }
}
