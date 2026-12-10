import { createServiceRoleClient } from "@/lib/supabase/service-role";
import type { SupabaseClient } from "@supabase/supabase-js";

import {
  requireWorkspaceMembership,
  type WorkspaceMembership,
} from "@/lib/workspace/membership";

export type LiveViewWriteAccess =
  | { ok: true; membership: WorkspaceMembership; client: SupabaseClient }
  | { ok: false; error: string };

/**
 * Server-side writes use service role after membership check — avoids RLS failures
 * when auth context is stale after long AI generation turns.
 */
export async function resolveLiveViewWriteAccess(input: {
  organizationId: string;
  userId: string;
}): Promise<LiveViewWriteAccess> {
  const membership = await requireWorkspaceMembership();

  if (membership.userId !== input.userId) {
    return { ok: false, error: "Unauthorized" };
  }

  if (membership.organizationId !== input.organizationId) {
    return { ok: false, error: "Unauthorized workspace" };
  }

  return {
    ok: true,
    membership,
    client: createServiceRoleClient(),
  };
}
