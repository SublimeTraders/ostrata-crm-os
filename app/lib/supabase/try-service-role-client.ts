import type { SupabaseClient } from "@supabase/supabase-js";

import { createServiceRoleClient } from "@/lib/supabase/service-role";

export type ServiceRoleClientResult =
  | { ok: true; client: SupabaseClient }
  | { ok: false; message: string };

/** Returns a service-role client or a safe error message (never throws). */
export function tryCreateServiceRoleClient(): ServiceRoleClientResult {
  try {
    return { ok: true, client: createServiceRoleClient() };
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Supabase service role is not configured.";
    return { ok: false, message };
  }
}
