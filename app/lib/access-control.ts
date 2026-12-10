import type { SupabaseClient } from "@supabase/supabase-js";

export type AccessBlockReason = "inactive" | "org_inactive";

/**
 * Returns a block reason when the signed-in user must not use tenant surfaces.
 * `null` when access is allowed (including users with no org yet — onboarding).
 */
export async function getTenantAccessBlockReason(
  supabase: SupabaseClient,
  userId: string,
): Promise<AccessBlockReason | null> {
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("status")
    .eq("user_id", userId)
    .maybeSingle();

  if (profileError) {
    console.error("[access-control] profile status read", profileError);
  } else if (profile?.status === "inactive") {
    return "inactive";
  }

  const { data: members, error: membersError } = await supabase
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", userId);

  if (membersError) {
    console.error("[access-control] memberships read", membersError);
    return "inactive";
  }

  // No org yet (onboarding). Allow even if the profile row read failed — a
  // transient RLS miss must not bounce new signups to /login.
  if (!members?.length) {
    return null;
  }

  if (profileError) {
    return "inactive";
  }

  const ids = members.map((m) => m.organization_id);
  const { data: orgs, error: orgsError } = await supabase
    .from("organizations")
    .select("is_active")
    .in("id", ids);

  if (orgsError) {
    console.error("[access-control] organizations read", orgsError);
    return "org_inactive";
  }

  if (orgs?.length && orgs.every((o) => !o.is_active)) {
    return "org_inactive";
  }

  return null;
}
