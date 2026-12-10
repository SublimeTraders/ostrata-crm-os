import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Resolves a user id to act on behalf of a workspace: the owner if present,
 * otherwise the first admin.
 */
export async function resolveWorkspaceActorUserId(
  service: SupabaseClient,
  organizationId: string,
): Promise<string | null> {
  const { data: owner } = await service
    .from("organization_members")
    .select("user_id")
    .eq("organization_id", organizationId)
    .eq("role", "owner")
    .maybeSingle();

  if (owner?.user_id) {
    return owner.user_id as string;
  }

  const { data: admin } = await service
    .from("organization_members")
    .select("user_id")
    .eq("organization_id", organizationId)
    .eq("role", "admin")
    .limit(1)
    .maybeSingle();

  return (admin?.user_id as string | undefined) ?? null;
}
