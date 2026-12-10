import { cache } from "react";
import { notFound, redirect } from "next/navigation";

import {
  parsePlatformAdminPermissions,
  type PlatformAdminPermissionKey,
  type PlatformAdminPermissions,
} from "@/lib/admin/platform-admin-permissions";
import {
  getRequestReturnPath,
  MFA_REQUIRED_MESSAGE,
  MfaRequiredError,
  requireAal2OrRedirect,
  requireAal2OrThrow,
} from "@/lib/auth/mfa";
import { countNewPlatformFeedbackTickets } from "@/lib/platform-feedback/platform-feedback-service";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export type PlatformAdminSession = {
  userId: string;
  email: string | undefined;
  permissions: PlatformAdminPermissions;
  mfaRequired: boolean;
};

/**
 * Platform-admin access gate. MFA is enforced only when this admin's own
 * `platform_admins.mfa_required` flag is on (per-admin toggle on /admin/admins).
 */
const resolvePlatformAdminSession = cache(async (): Promise<PlatformAdminSession> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("status")
    .eq("user_id", user.id)
    .maybeSingle();

  if (profileError) {
    console.error("[platform-admin] profile status read", profileError);
    notFound();
  }

  if (profile?.status === "inactive") {
    notFound();
  }

  const { data: row, error } = await supabase
    .from("platform_admins")
    .select("user_id, permissions, mfa_required")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    console.error("[platform-admin] platform_admins lookup", error);
    throw new Error(`Platform admin check failed: ${error.message}`);
  }

  if (!row) {
    notFound();
  }

  const mfaRequired = row.mfa_required === true;
  if (mfaRequired) {
    const returnTo = await getRequestReturnPath("/admin");
    await requireAal2OrRedirect(supabase, { returnTo });
  }

  return {
    userId: user.id,
    email: user.email,
    permissions: parsePlatformAdminPermissions(row.permissions),
    mfaRequired,
  };
});

export const getPlatformAdminSession = resolvePlatformAdminSession;

/** Ensures the session user is in `platform_admins`. Use in `/admin` layout and server actions. */
export async function requirePlatformAdmin() {
  return resolvePlatformAdminSession();
}

export async function requirePlatformAdminPage(key: PlatformAdminPermissionKey) {
  const session = await resolvePlatformAdminSession();
  if (!session.permissions[key]) {
    notFound();
  }
  return session;
}

/** Non-throwing check for dashboard features (e.g. Drive index refresh bypass). */
export async function isCurrentUserPlatformAdmin(): Promise<boolean> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return false;
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("status")
    .eq("user_id", user.id)
    .maybeSingle();

  if (profile?.status === "inactive") {
    return false;
  }

  const { data: row } = await supabase
    .from("platform_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  return Boolean(row);
}

/** Auth gate plus layout data fetched in parallel after the session user is known. */
export async function loadPlatformAdminShell() {
  const service = createServiceRoleClient();
  const [session, newFeedbackCount] = await Promise.all([
    resolvePlatformAdminSession(),
    countNewPlatformFeedbackTickets(service),
  ]);

  return { ...session, newFeedbackCount };
}

/** Server actions: same gate as the layout, but throws instead of `notFound`. */
export async function assertPlatformAdminAction(key?: PlatformAdminPermissionKey) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    throw new Error("Unauthorized");
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("status")
    .eq("user_id", user.id)
    .maybeSingle();

  if (profileError || profile?.status === "inactive") {
    throw new Error("Forbidden");
  }

  const { data: row } = await supabase
    .from("platform_admins")
    .select("user_id, permissions, mfa_required")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!row) {
    throw new Error("Forbidden");
  }

  const permissions = parsePlatformAdminPermissions(row.permissions);
  if (key && !permissions[key]) {
    throw new Error("Forbidden");
  }

  if (row.mfa_required === true) {
    try {
      await requireAal2OrThrow(supabase);
    } catch (error) {
      if (error instanceof MfaRequiredError) {
        throw new Error(MFA_REQUIRED_MESSAGE);
      }
      throw error;
    }
  }
}
