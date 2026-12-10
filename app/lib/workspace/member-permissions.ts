import type { SupabaseClient } from "@supabase/supabase-js";

import { isBillingAccessLocked, type OrgBillingStatus } from "@/lib/billing/organization-billing";
import {
  DEFAULT_MEMBER_CAPABILITIES,
  FULL_PERMISSION_CAPABILITIES,
  GUEST_PERMISSION_CAPABILITIES,
  NO_ACCESS_CAPABILITIES,
  parsePermissionCapabilities,
  SYSTEM_PERMISSION_PROFILE_IDS,
  type PermissionCapabilities,
} from "@/lib/workspace/permission-profiles";
import { memberHasActiveSeat } from "@/lib/workspace/seats";

export type { PermissionCapabilities };

/** Guest record/feature lock, but Setup remains so admins can update billing. */
const BILLING_LOCKED_ADMIN_CAPABILITIES: PermissionCapabilities = {
  ...GUEST_PERMISSION_CAPABILITIES,
  setup: { access: true },
};

async function organizationBillingLocksAccess(
  _supabase: SupabaseClient,
  _organizationId: string,
): Promise<boolean> {
  // Ostrata CRM OS: never lock product access for billing status.
  return false;
}

export async function getMemberPermissionCapabilities(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
): Promise<PermissionCapabilities> {
  const { data, error } = await supabase
    .from("organization_members")
    .select("role, permission_profile_id, permission_profiles ( permissions )")
    .eq("organization_id", organizationId)
    .eq("user_id", userId)
    .maybeSingle();

  // Fail closed: a failed or empty lookup must not grant record access.
  if (error) {
    console.error("[member-permissions] lookup", error);
    return { ...NO_ACCESS_CAPABILITIES };
  }

  if (!data) {
    return { ...NO_ACCESS_CAPABILITIES };
  }

  const role = data.role as string;
  const isWorkspaceAdminRole = role === "owner" || role === "admin";

  // past_due: lock product access; owners/admins keep Setup to update the card.
  if (await organizationBillingLocksAccess(supabase, organizationId)) {
    return isWorkspaceAdminRole
      ? { ...BILLING_LOCKED_ADMIN_CAPABILITIES }
      : { ...GUEST_PERMISSION_CAPABILITIES };
  }

  const hasSeat = await memberHasActiveSeat(supabase, organizationId, userId);

  // Owner/admin without a seat: keep role, lock records, allow Setup
  // (complete billing or wait for platform seat grant). Do not demote.
  if (!hasSeat && isWorkspaceAdminRole) {
    return { ...BILLING_LOCKED_ADMIN_CAPABILITIES };
  }

  if (!hasSeat || role === "guest") {
    // Invariant: no active seat ⇒ guest capabilities only (non-admin members).
    if (
      role !== "guest" ||
      data.permission_profile_id !== SYSTEM_PERMISSION_PROFILE_IDS.GUEST
    ) {
      await supabase
        .from("organization_members")
        .update({
          role: "guest",
          permission_profile_id: SYSTEM_PERMISSION_PROFILE_IDS.GUEST,
        })
        .eq("organization_id", organizationId)
        .eq("user_id", userId);
    }
    return { ...GUEST_PERMISSION_CAPABILITIES };
  }

  if (isWorkspaceAdminRole) {
    return { ...FULL_PERMISSION_CAPABILITIES };
  }

  const profileJoin = data.permission_profiles as
    | { permissions?: unknown }
    | { permissions?: unknown }[]
    | null;
  const profile =
    profileJoin && Array.isArray(profileJoin) ? profileJoin[0] : profileJoin;

  if (profile?.permissions) {
    return parsePermissionCapabilities(profile.permissions);
  }

  if (data.permission_profile_id === SYSTEM_PERMISSION_PROFILE_IDS.WORKSPACE_ADMIN) {
    return { ...FULL_PERMISSION_CAPABILITIES };
  }

  if (data.permission_profile_id === SYSTEM_PERMISSION_PROFILE_IDS.GUEST) {
    return { ...GUEST_PERMISSION_CAPABILITIES };
  }

  return { ...DEFAULT_MEMBER_CAPABILITIES };
}

export function isGuestCapabilities(capabilities: PermissionCapabilities): boolean {
  return (
    capabilities.record?.create === false &&
    capabilities.record?.update === false &&
    capabilities.record?.delete === false &&
    capabilities.record?.view === true &&
    capabilities.setup?.access === false
  );
}
