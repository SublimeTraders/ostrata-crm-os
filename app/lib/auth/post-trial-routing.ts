import { notFound } from "next/navigation";

import {
  getRequestReturnPath,
  requireWorkspaceMfaOrRedirect,
  resolveWorkspaceMfaGate,
} from "@/lib/auth/mfa";
import { POST_AUTH_APP_PATH } from "@/lib/auth/post-auth-routing";
import { createClient } from "@/lib/supabase/server";
import {
  isWorkspaceAdminRole,
  requireWorkspaceMembership,
  type WorkspaceMembership,
} from "@/lib/workspace/membership";

/**
 * Owner/admin membership without MFA (AAL2) gate.
 * Used for trial picker so card/trial choice happens before MFA enroll.
 */
export async function requireWorkspaceAdminSkipMfa(): Promise<WorkspaceMembership> {
  const membership = await requireWorkspaceMembership();

  if (!isWorkspaceAdminRole(membership.role)) {
    notFound();
  }

  return membership;
}

/**
 * After trial is active: enroll/verify MFA when the workspace requires it (or
 * the user already has a verified factor), then enter product.
 * Setup guide should only appear once the user reaches /dashboard.
 */
export async function redirectToProductAfterTrial(organizationId: string): Promise<void> {
  const supabase = await createClient();
  const returnTo = await getRequestReturnPath(POST_AUTH_APP_PATH);
  await requireWorkspaceMfaOrRedirect(supabase, { organizationId, returnTo });
  // requireWorkspaceMfaOrRedirect redirects when an MFA step is due; if we get here we may enter.
  const { redirect } = await import("next/navigation");
  redirect(POST_AUTH_APP_PATH);
}

/** True when session still needs MFA enroll or verify before product entry. */
export async function sessionNeedsMfaGate(organizationId: string): Promise<boolean> {
  const supabase = await createClient();
  const decision = await resolveWorkspaceMfaGate(supabase, organizationId);
  return decision !== "ok";
}
