import type { SupabaseClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";

import { POST_AUTH_ONBOARDING_PATH } from "@/lib/auth/post-auth-routing";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { backfillOrganizationMemberNamesIfMissing } from "@/lib/workspace/organization-member-profile";
import { restoreOrphanedWorkspaceOwner } from "@/lib/workspace/seats";

export const WORKSPACE_ADMIN_ROLES = ["owner", "admin"] as const;

export type WorkspaceRole = "owner" | "admin" | "member" | "guest";

export type WorkspaceMembership = {
  userId: string;
  email: string | undefined;
  organizationId: string;
  organizationName: string;
  role: WorkspaceRole;
};

export function isWorkspaceAdminRole(role: string): role is (typeof WORKSPACE_ADMIN_ROLES)[number] {
  return WORKSPACE_ADMIN_ROLES.includes(role as (typeof WORKSPACE_ADMIN_ROLES)[number]);
}

/** Service-role check that userId is owner/admin of organizationId. */
export async function isWorkspaceAdminForOrganization(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("organization_members")
    .select("role")
    .eq("organization_id", organizationId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    console.error("[workspace] organization_members admin lookup", error);
    return false;
  }

  return data?.role ? isWorkspaceAdminRole(data.role) : false;
}

/** Resolves the signed-in user's single workspace membership, or redirects. */
export async function requireWorkspaceMembership(): Promise<WorkspaceMembership> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // limit(1): users normally have a single membership, but a second row must
  // not turn into a PostgREST "multiple rows" error that breaks every page.
  const { data: membership, error } = await supabase
    .from("organization_members")
    .select("organization_id, role, organizations ( name )")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("[workspace] organization_members lookup", error);
    throw new Error(`Workspace membership check failed: ${error.message}`);
  }

  if (!membership) {
    redirect(POST_AUTH_ONBOARDING_PATH);
  }

  const org = membership.organizations;
  const organizationName =
    org && typeof org === "object" && "name" in org && typeof org.name === "string"
      ? org.name
      : "Workspace";

  const service = createServiceRoleClient();
  await backfillOrganizationMemberNamesIfMissing(service, {
    user,
    organizationId: membership.organization_id,
    organizationName,
  });

  let role = membership.role as WorkspaceRole;
  // Seat expiry used to demote owners to guest with no resubscribe path.
  const restored = await restoreOrphanedWorkspaceOwner(
    service,
    membership.organization_id,
    user.id,
  );
  if (restored) {
    role = restored;
  }

  return {
    userId: user.id,
    email: user.email,
    organizationId: membership.organization_id,
    organizationName,
    role,
  };
}
