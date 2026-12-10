import { notFound } from "next/navigation";

import {
  getRequestReturnPath,
  MFA_REQUIRED_MESSAGE,
  MfaRequiredError,
  requireWorkspaceMfaOrRedirect,
  requireWorkspaceMfaOrThrow,
} from "@/lib/auth/mfa";
import { createClient } from "@/lib/supabase/server";
import {
  isWorkspaceAdminRole,
  requireWorkspaceMembership,
  type WorkspaceMembership,
  type WorkspaceRole,
} from "@/lib/workspace/membership";

export type WorkspaceAdminApiAuthResult =
  | { ok: true; membership: WorkspaceMembership }
  | { ok: false; status: 401 | 403; error: string };

/** Owner or admin session for API routes. Returns 401/403 instead of redirect/notFound. */
export async function requireWorkspaceAdminApi(): Promise<WorkspaceAdminApiAuthResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }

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
    return { ok: false, status: 403, error: "Forbidden" };
  }

  if (!isWorkspaceAdminRole(membership.role)) {
    return { ok: false, status: 403, error: "Forbidden" };
  }

  try {
    await requireWorkspaceMfaOrThrow(supabase, membership.organization_id);
  } catch (error) {
    if (error instanceof MfaRequiredError) {
      return { ok: false, status: 403, error: MFA_REQUIRED_MESSAGE };
    }
    throw error;
  }

  const org = membership.organizations;
  const organizationName =
    org && typeof org === "object" && "name" in org && typeof org.name === "string"
      ? org.name
      : "Workspace";

  return {
    ok: true,
    membership: {
      userId: user.id,
      email: user.email,
      organizationId: membership.organization_id,
      organizationName,
      role: membership.role as WorkspaceRole,
    },
  };
}

/** Owner or admin in the current workspace. Use in Setup layout and server actions. */
export async function requireWorkspaceAdmin(): Promise<WorkspaceMembership> {
  const membership = await requireWorkspaceMembership();

  if (!isWorkspaceAdminRole(membership.role)) {
    notFound();
  }

  const supabase = await createClient();
  const returnTo = await getRequestReturnPath("/dashboard/settings");
  await requireWorkspaceMfaOrRedirect(supabase, {
    organizationId: membership.organizationId,
    returnTo,
  });

  return membership;
}
