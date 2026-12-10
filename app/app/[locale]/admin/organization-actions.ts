"use server";

import { revalidatePath } from "next/cache";

import { findAuthUserByEmail } from "@/lib/admin/auth-users";
import {
  deleteOrganizationCascade,
} from "@/lib/admin/delete-user";
import { organizationNameFromOwnerEmail } from "@/lib/admin/organization-name-from-email";
import { assertPlatformAdminAction } from "@/lib/admin/require-platform-admin";
import { isAiQualityPreset } from "@/lib/ai/quality-presets";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { ensureDefaultObjectSchemasForOrg } from "@/lib/workspace/ensure-default-object-schemas";
import { prepareOrganizationMemberFields } from "@/lib/workspace/organization-member-profile";
import { SYSTEM_PERMISSION_PROFILE_IDS } from "@/lib/workspace/permission-profiles";
import {
  addSeats,
  resolveSeatExpiry,
  updateSeatExpiry,
  type SeatMutationError,
} from "@/lib/workspace/seats";
import {
  touchLastSeenAndLogActivity,
  USER_ACTIVITY_ACTION,
} from "@/lib/user-activity";

/**
 * Per-org AI quality preset override. `null` = inherit the platform default.
 * Replaces the legacy pinned-model + Auto-route pickers (columns frozen).
 */
export async function updateOrgQualityPreset(orgId: string, preset: string | null) {
  await assertPlatformAdminAction("organizations");
  const value = preset === null || preset === "" ? null : preset;
  if (value !== null && !isAiQualityPreset(value)) {
    throw new Error("Invalid quality preset");
  }
  const service = createServiceRoleClient();
  const { error } = await service
    .from("organizations")
    .update({ ai_quality_preset: value })
    .eq("id", orgId);
  if (error) {
    throw error;
  }
  revalidatePath("/admin", "layout");
}

/**
 * Platform lock on a workspace's AI quality preset.
 *
 * Semantics (fixed): locking always stores a CONCRETE preset + locked=true
 * (never null+locked); unlocking sets the preset back to null (inherit).
 * The flag lives on the service-role-only wallet table so workspace admins
 * cannot unset it via PostgREST, and a DB trigger blocks direct preset
 * writes on `organizations` while locked.
 */
export async function updateOrgQualityPresetLock(
  orgId: string,
  preset: string,
  locked: boolean,
): Promise<{ ok: true } | { ok: false; error: string }> {
  await assertPlatformAdminAction("organizations");

  if (locked && !isAiQualityPreset(preset)) {
    return { ok: false, error: "Locking requires a concrete preset." };
  }

  const service = createServiceRoleClient();

  // Wallet row may not exist yet (lazy creation) — ensure it first.
  const { error: ensureError } = await service.rpc("ensure_ai_credit_period", {
    p_org_id: orgId,
  });
  if (ensureError) {
    console.error("[admin] ensure wallet for lock", ensureError);
    return { ok: false, error: ensureError.message };
  }

  const { error: lockError } = await service
    .from("organization_ai_wallets")
    .update({ ai_quality_preset_locked: locked, updated_at: new Date().toISOString() })
    .eq("organization_id", orgId);
  if (lockError) {
    return { ok: false, error: lockError.message };
  }

  const { error: presetError } = await service
    .from("organizations")
    .update({ ai_quality_preset: locked ? preset : null })
    .eq("id", orgId);
  if (presetError) {
    return { ok: false, error: presetError.message };
  }

  revalidatePath("/admin", "layout");
  return { ok: true };
}

/** Platform-wide default AI quality preset (singleton platform_settings row). */
export async function updatePlatformAiQualityPreset(preset: string) {
  await assertPlatformAdminAction("organizations");
  if (!isAiQualityPreset(preset)) {
    throw new Error("Invalid quality preset");
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const service = createServiceRoleClient();
  const { error } = await service
    .from("platform_settings")
    .upsert(
      {
        id: 1,
        ai_quality_preset: preset,
        updated_at: new Date().toISOString(),
        updated_by: user?.id ?? null,
      },
      { onConflict: "id" },
    );
  if (error) {
    throw error;
  }
  revalidatePath("/admin", "layout");
}

/**
 * Platform admin: manually add AI credits to a workspace's PURCHASED bucket
 * (never the monthly allowance — grants must not expire at month end). Goes
 * through the row-locked `grant_ai_credits` RPC, which writes an
 * `admin_grant` ledger entry with the note + acting admin.
 */
export async function grantOrganizationAiCreditsAction(
  orgId: string,
  amountCents: number,
  note: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  await assertPlatformAdminAction("organizations");

  const cents = Math.round(amountCents);
  if (!Number.isFinite(cents) || cents <= 0 || cents > 1_000_000) {
    return { ok: false, error: "Amount must be between €0.01 and €10,000." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const service = createServiceRoleClient();
  const { error } = await service.rpc("grant_ai_credits", {
    p_org_id: orgId,
    p_amount_microcents: cents * 10_000,
    p_note: note.trim().slice(0, 500) || null,
    p_actor: user?.id ?? null,
  });

  if (error) {
    console.error("[admin] grant AI credits", error);
    return { ok: false, error: error.message };
  }

  revalidatePath(`/admin/organizations/${orgId}`);
  return { ok: true };
}

/**
 * Set allowance and purchased balances to exact amounts. Gated by the
 * `aiCredits` permission (not Organizations) so a normal platform admin
 * cannot zero a wallet. Writes an `admin_grant` ledger row with the deltas.
 */
export async function setOrganizationAiCreditBalancesAction(
  orgId: string,
  allowanceEuros: number,
  purchasedEuros: number,
  note: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  await assertPlatformAdminAction("aiCredits");

  if (!Number.isFinite(allowanceEuros) || allowanceEuros < 0 || allowanceEuros > 100_000) {
    return { ok: false, error: "Allowance must be between €0 and €100,000." };
  }
  if (!Number.isFinite(purchasedEuros) || purchasedEuros < -100_000 || purchasedEuros > 100_000) {
    return { ok: false, error: "Purchased balance must be between −€100,000 and €100,000." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const service = createServiceRoleClient();
  const { error } = await service.rpc("set_ai_credit_balances", {
    p_org_id: orgId,
    p_allowance_microcents: Math.round(allowanceEuros * 1_000_000),
    p_purchased_microcents: Math.round(purchasedEuros * 1_000_000),
    p_note: note.trim().slice(0, 500) || "Balance set by platform admin",
    p_actor: user?.id ?? null,
  });

  if (error) {
    console.error("[admin] set AI credit balances", error);
    return { ok: false, error: error.message };
  }

  revalidatePath(`/admin/organizations/${orgId}`);
  return { ok: true };
}

export async function updateOrganizationDailyTokenBudget(
  orgId: string,
  aiDailyTokenBudget: number | null,
): Promise<{ ok: true } | { ok: false; error: string }> {
  await assertPlatformAdminAction("organizations");

  const budget =
    aiDailyTokenBudget != null && aiDailyTokenBudget > 0
      ? Math.round(aiDailyTokenBudget)
      : null;

  const service = createServiceRoleClient();
  const { error } = await service
    .from("organizations")
    .update({ ai_daily_token_budget: budget })
    .eq("id", orgId);

  if (error) {
    console.error("[admin] updateOrganizationDailyTokenBudget", error);
    return { ok: false, error: error.message };
  }

  revalidatePath("/admin", "layout");
  revalidatePath(`/admin/organizations/${orgId}`);

  return { ok: true };
}

export async function toggleOrgActive(orgId: string, isActive: boolean) {
  await assertPlatformAdminAction("organizations");
  const service = createServiceRoleClient();
  const { error } = await service
    .from("organizations")
    .update({ is_active: isActive })
    .eq("id", orgId);
  if (error) {
    throw error;
  }
  revalidatePath("/admin", "layout");
}

export type DeleteOrganizationResult =
  | { ok: true }
  | { ok: false; error: "not_found" | "unknown" };

/** Permanently deletes a workspace and all tenant data. */
export async function deleteOrganization(
  organizationId: string,
): Promise<DeleteOrganizationResult> {
  await assertPlatformAdminAction("organizations");

  const service = createServiceRoleClient();

  const { data: org, error: lookupError } = await service
    .from("organizations")
    .select("id")
    .eq("id", organizationId)
    .maybeSingle();

  if (lookupError) {
    console.error("[admin] lookup organization", lookupError);
    return { ok: false, error: "unknown" };
  }

  if (!org) {
    return { ok: false, error: "not_found" };
  }

  try {
    await deleteOrganizationCascade(service, organizationId);
  } catch (err) {
    console.error("[admin] delete organization", err);
    return { ok: false, error: "unknown" };
  }

  revalidatePath("/admin", "layout");

  return { ok: true };
}

export type CreateOrganizationWithOwnerResult =
  | { ok: true; organizationId: string; name: string; ownerEmail: string }
  | {
      ok: false;
      error:
        | "invalid_email"
        | "invalid_name"
        | "owner_not_found"
        | "owner_has_org"
        | "unknown";
    };

/** Platform admin: provision a workspace for an owner email; name is derived from that email. */
export async function createOrganizationWithOwner(
  ownerEmailRaw: string,
): Promise<CreateOrganizationWithOwnerResult> {
  await assertPlatformAdminAction("organizations");

  const ownerEmail = ownerEmailRaw.trim().toLowerCase();
  const name = organizationNameFromOwnerEmail(ownerEmail);
  if (!name) {
    return { ok: false, error: "invalid_email" };
  }

  const service = createServiceRoleClient();

  const owner = await findAuthUserByEmail(service, ownerEmail);

  if (!owner) {
    return { ok: false, error: "owner_not_found" };
  }

  const { data: existingMembership } = await service
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", owner.id)
    .maybeSingle();

  if (existingMembership) {
    return { ok: false, error: "owner_has_org" };
  }

  const { allocateUniqueWorkspaceSlug, isWorkspaceSlugUniqueViolation } = await import(
    "@/lib/workspace/workspace-slug"
  );

  let orgRow: { id: string } | null = null;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const workspaceSlug = await allocateUniqueWorkspaceSlug(service, name);
    const { data, error: orgError } = await service
      .from("organizations")
      .insert({
        name,
        workspace_slug: workspaceSlug,
        // Preset-only world: no pinned ai_model (DB default is now '').
        // New orgs inherit the platform AI quality preset.
        is_active: true,
        created_by: owner.id,
      })
      .select("id")
      .single();

    if (!orgError && data) {
      orgRow = data;
      break;
    }

    if (orgError && isWorkspaceSlugUniqueViolation(orgError)) {
      continue;
    }

    console.error("[admin] create organization", orgError);
    return { ok: false, error: "unknown" };
  }

  if (!orgRow) {
    return { ok: false, error: "unknown" };
  }

  const memberFields = await prepareOrganizationMemberFields(service, {
    user: owner,
    organizationName: name,
  });
  if (!memberFields) {
    await service.from("organizations").delete().eq("id", orgRow.id);
    return { ok: false, error: "unknown" };
  }

  const { error: memberError } = await service.from("organization_members").insert({
    user_id: owner.id,
    organization_id: orgRow.id,
    role: "owner",
    permission_profile_id: SYSTEM_PERMISSION_PROFILE_IDS.WORKSPACE_ADMIN,
    first_name: memberFields.first_name,
    last_name: memberFields.last_name,
    username: memberFields.username,
  });

  if (memberError) {
    console.error("[admin] assign owner", memberError);
    await service.from("organizations").delete().eq("id", orgRow.id);
    return { ok: false, error: "unknown" };
  }

  await ensureDefaultObjectSchemasForOrg(orgRow.id, service);

  const { ensureBootstrapOwnerSeat } = await import("@/lib/workspace/seats");
  await ensureBootstrapOwnerSeat(service, orgRow.id, owner.id);

  await touchLastSeenAndLogActivity(service, owner.id, {
    action: USER_ACTIVITY_ACTION.ORG_CREATE,
    organizationId: orgRow.id,
    metadata: { organization_name: name, provisioned_by: "platform_admin" },
  });

  revalidatePath("/admin", "layout");

  return {
    ok: true,
    organizationId: orgRow.id,
    name,
    ownerEmail,
  };
}

export type SeatExpiryMode = "never" | "30_days" | "date";

export type AddOrganizationSeatsResult =
  | { ok: true; created: number }
  | { ok: false; error: SeatMutationError | "invalid_date" };

/** Platform admin: add seats to a workspace's seat pool. */
export async function addOrganizationSeatsAction(
  orgId: string,
  count: number,
  expiryMode: SeatExpiryMode,
  date?: string,
): Promise<AddOrganizationSeatsResult> {
  await assertPlatformAdminAction("organizations");

  let expiresAt: Date | null;
  try {
    expiresAt = resolveSeatExpiry(expiryMode, date);
  } catch {
    return { ok: false, error: "invalid_date" };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const service = createServiceRoleClient();

  const { data: orgBilling } = await service
    .from("organizations")
    .select("stripe_subscription_id, billing_status")
    .eq("id", orgId)
    .maybeSingle();

  if (
    orgBilling?.stripe_subscription_id &&
    (orgBilling.billing_status === "trialing" ||
      orgBilling.billing_status === "active" ||
      orgBilling.billing_status === "past_due")
  ) {
    return { ok: false, error: "unknown" };
  }

  const result = await addSeats(service, {
    organizationId: orgId,
    count,
    expiresAt,
    createdBy: user?.id ?? null,
    source: "platform",
  });

  if (!result.ok) {
    return result;
  }

  revalidatePath(`/admin/organizations/${orgId}`);
  return { ok: true, created: result.created };
}

export type UpdateOrganizationSeatExpiryResult =
  | { ok: true }
  | { ok: false; error: SeatMutationError | "invalid_date" };

/** Platform admin: change a single seat's expiry (never / 30 days / a date). */
export async function updateOrganizationSeatExpiryAction(
  orgId: string,
  seatId: string,
  expiryMode: SeatExpiryMode,
  date?: string,
): Promise<UpdateOrganizationSeatExpiryResult> {
  await assertPlatformAdminAction("organizations");

  let expiresAt: Date | null;
  try {
    expiresAt = resolveSeatExpiry(expiryMode, date);
  } catch {
    return { ok: false, error: "invalid_date" };
  }

  const service = createServiceRoleClient();
  const result = await updateSeatExpiry(service, seatId, expiresAt);

  if (!result.ok) {
    return result;
  }

  revalidatePath(`/admin/organizations/${orgId}`);
  return { ok: true };
}

export type RemoveOrganizationSeatResult =
  | { ok: true }
  | { ok: false; error: SeatMutationError };

/** Platform admin: remove one unused or expired seat. */
export async function removeOrganizationSeatAction(
  orgId: string,
  seatId: string,
): Promise<RemoveOrganizationSeatResult> {
  await assertPlatformAdminAction("organizations");
  const service = createServiceRoleClient();
  const { removeSeatById } = await import("@/lib/workspace/seats");
  const result = await removeSeatById(service, orgId, seatId);
  if (!result.ok) {
    return result;
  }
  revalidatePath(`/admin/organizations/${orgId}`);
  return { ok: true };
}

export type SetOrganizationMemberSeatResult =
  | { ok: true }
  | { ok: false; error: SeatMutationError | "invalid_profile" | "owner_locked" };

/**
 * Platform admin: assign or revoke a member's seat.
 * Assigning consumes a free active seat (fails with `no_seats_available`
 * when none are left) and applies the chosen permission profile.
 * Revoking frees the seat and demotes the member to Guest.
 */
export async function setOrganizationMemberSeatAction(input: {
  orgId: string;
  userId: string;
  assign: boolean;
  permissionProfileId?: string;
}): Promise<SetOrganizationMemberSeatResult> {
  await assertPlatformAdminAction("organizations");
  const service = createServiceRoleClient();

  const { assignSeat, revokeSeat } = await import("@/lib/workspace/seats");

  if (!input.assign) {
    // Owners always keep their seat — revoking would demote them to Guest.
    const { data: member } = await service
      .from("organization_members")
      .select("role")
      .eq("organization_id", input.orgId)
      .eq("user_id", input.userId)
      .maybeSingle();
    if (member?.role === "owner") {
      return { ok: false, error: "owner_locked" };
    }

    const result = await revokeSeat(service, input.orgId, input.userId);
    if (!result.ok) {
      return result;
    }
    revalidatePath(`/admin/organizations/${input.orgId}`);
    return { ok: true };
  }

  const { listAssignablePermissionProfiles } = await import(
    "@/lib/workspace/workspace-users"
  );
  const profiles = await listAssignablePermissionProfiles(service, input.orgId);
  const profileId =
    input.permissionProfileId ?? SYSTEM_PERMISSION_PROFILE_IDS.STANDARD_USER;
  const profile = profiles.find((p) => p.id === profileId);
  if (!profile) {
    return { ok: false, error: "invalid_profile" };
  }

  const result = await assignSeat(service, {
    organizationId: input.orgId,
    userId: input.userId,
    permissionProfileId: profile.id,
    permissionProfileApiName: profile.apiName,
  });
  if (!result.ok) {
    return result;
  }

  revalidatePath(`/admin/organizations/${input.orgId}`);
  return { ok: true };
}

export type SetOrganizationMemberProfileResult =
  | { ok: true }
  | {
      ok: false;
      error:
        | "invalid_profile"
        | "member_not_found"
        | "no_seat"
        | "owner_locked"
        | "unknown";
    };

/**
 * Platform admin: change the permission profile of a member who already
 * holds an active seat. Non-Guest profiles require a seat (`no_seat`).
 */
export async function setOrganizationMemberProfileAction(input: {
  orgId: string;
  userId: string;
  permissionProfileId: string;
}): Promise<SetOrganizationMemberProfileResult> {
  await assertPlatformAdminAction("organizations");
  const service = createServiceRoleClient();

  const { data: member, error: memberLookupError } = await service
    .from("organization_members")
    .select("user_id, role")
    .eq("organization_id", input.orgId)
    .eq("user_id", input.userId)
    .maybeSingle();

  if (memberLookupError || !member) {
    return { ok: false, error: "member_not_found" };
  }

  const { listAssignablePermissionProfiles } = await import(
    "@/lib/workspace/workspace-users"
  );
  const profiles = await listAssignablePermissionProfiles(service, input.orgId);
  const profile = profiles.find((p) => p.id === input.permissionProfileId);
  if (!profile) {
    return { ok: false, error: "invalid_profile" };
  }

  const { memberHasActiveSeat } = await import("@/lib/workspace/seats");
  const {
    SYSTEM_PERMISSION_PROFILE_API_NAMES,
    roleForPermissionProfile,
  } = await import("@/lib/workspace/permission-profiles");

  // Owners keep admin access — never put them on the Guest profile.
  if (
    member.role === "owner" &&
    (profile.apiName === SYSTEM_PERMISSION_PROFILE_API_NAMES.GUEST ||
      profile.id === SYSTEM_PERMISSION_PROFILE_IDS.GUEST)
  ) {
    return { ok: false, error: "owner_locked" };
  }

  const hasSeat = await memberHasActiveSeat(service, input.orgId, input.userId);

  // Non-guest profiles require an active seat.
  if (
    !hasSeat &&
    profile.apiName !== SYSTEM_PERMISSION_PROFILE_API_NAMES.GUEST &&
    profile.id !== SYSTEM_PERMISSION_PROFILE_IDS.GUEST
  ) {
    return { ok: false, error: "no_seat" };
  }

  const currentRole = member.role as "owner" | "admin" | "member" | "guest";
  const role = hasSeat
    ? roleForPermissionProfile(profile.apiName, currentRole)
    : ("guest" as const);
  const permissionProfileId = hasSeat
    ? profile.id
    : SYSTEM_PERMISSION_PROFILE_IDS.GUEST;

  const { error: updateError } = await service
    .from("organization_members")
    .update({ permission_profile_id: permissionProfileId, role })
    .eq("organization_id", input.orgId)
    .eq("user_id", input.userId);

  if (updateError) {
    console.error("[admin] set member profile", updateError);
    return { ok: false, error: "unknown" };
  }

  revalidatePath(`/admin/organizations/${input.orgId}`);
  return { ok: true };
}
