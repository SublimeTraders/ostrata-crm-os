import type { SupabaseClient } from "@supabase/supabase-js";

import {
  deriveWorkspaceLifecycle,
  type OrgBillingStatus,
  type WorkspaceLifecycleStatus,
} from "@/lib/billing/organization-billing";
import { resolveAuthUserEmails } from "@/lib/admin/auth-users";

function asBillingStatus(value: unknown): OrgBillingStatus {
  if (typeof value !== "string" || !value) {
    return null;
  }
  return value as OrgBillingStatus;
}

function asInterval(value: unknown): "month" | "year" | null {
  return value === "month" || value === "year" ? value : null;
}

function isSeatActive(expiresAt: string | null, now = new Date()): boolean {
  if (expiresAt == null) {
    return true;
  }
  return new Date(expiresAt).getTime() > now.getTime();
}

export type AdminOrgListOwner = {
  userId: string;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  displayName: string;
};

export type AdminOrgListRow = {
  id: string;
  name: string;
  /** LEGACY (frozen during Gateway soak) — replaced by ai_quality_preset. */
  ai_model: string;
  live_view_model: string | null;
  live_view_model_mode: string;
  router_model: string | null;
  router_model_mode: string;
  /** Quality preset override; null = inherit platform default. */
  ai_quality_preset: string | null;
  /** Platform lock — workspace Setup cannot change the preset while true. */
  ai_quality_preset_locked: boolean;
  spend_30d_usd: number;
  is_active: boolean;
  created_at: string | null;
  billingStatus: OrgBillingStatus;
  billingInterval: "month" | "year" | null;
  billingSeatQuantity: number | null;
  billingPeriodEnd: string | null;
  billingTrialEnd: string | null;
  stripeSubscriptionId: string | null;
  trialType: "basic" | "extended" | null;
  trialSuspendedAt: string | null;
  trialScheduledDeletionAt: string | null;
  seatTotal: number;
  seatConsumed: number;
  lifecycle: WorkspaceLifecycleStatus;
  owner: AdminOrgListOwner | null;
  /** Accepted platform owner invite linked to this org, if any. */
  fromOwnerInvite: boolean;
};

/**
 * Batch-load owner + active seat totals for all orgs (no N+1).
 * Does not call expireDueSeats — list view uses current seat rows only.
 */
export async function enrichAdminOrgListRows(
  service: SupabaseClient,
  orgs: Array<{
    id: string;
    name: string;
    ai_model: string;
    live_view_model: string | null;
    live_view_model_mode: string | null;
    router_model: string | null;
    router_model_mode: string | null;
    ai_quality_preset?: string | null;
    is_active: boolean;
    created_at: string | null;
    billing_status: string | null;
    billing_interval: string | null;
    billing_seat_quantity: number | null;
    billing_period_end: string | null;
    billing_trial_end: string | null;
    stripe_subscription_id: string | null;
    trial_type?: string | null;
    trial_suspended_at?: string | null;
    trial_scheduled_deletion_at?: string | null;
  }>,
  spendByOrg: Map<string, number>,
): Promise<AdminOrgListRow[]> {
  if (orgs.length === 0) {
    return [];
  }

  const orgIds = orgs.map((o) => o.id);

  const [ownersResult, seatsResult, invitesResult, walletsResult] = await Promise.all([
    service
      .from("organization_members")
      .select("user_id, organization_id, first_name, last_name")
      .in("organization_id", orgIds)
      .eq("role", "owner"),
    service
      .from("organization_seats")
      .select("organization_id, assigned_user_id, expires_at")
      .in("organization_id", orgIds),
    service
      .from("platform_owner_invites")
      .select("organization_id")
      .in("organization_id", orgIds)
      .eq("status", "accepted"),
    service
      .from("organization_ai_wallets")
      .select("organization_id, ai_quality_preset_locked")
      .in("organization_id", orgIds),
  ]);

  if (ownersResult.error) {
    console.error("[admin/org-list] owners", ownersResult.error);
  }
  if (seatsResult.error) {
    console.error("[admin/org-list] seats", seatsResult.error);
  }
  if (invitesResult.error) {
    console.error("[admin/org-list] owner invites", invitesResult.error);
  }
  if (walletsResult.error) {
    console.error("[admin/org-list] ai wallets", walletsResult.error);
  }

  const lockedByOrg = new Set(
    (walletsResult.data ?? [])
      .filter((row) => row.ai_quality_preset_locked === true)
      .map((row) => row.organization_id as string),
  );

  const inviteOrgIds = new Set(
    (invitesResult.data ?? [])
      .map((row) => row.organization_id as string | null)
      .filter((id): id is string => Boolean(id)),
  );

  const ownerByOrg = new Map<
    string,
    { userId: string; firstName: string | null; lastName: string | null }
  >();
  for (const row of ownersResult.data ?? []) {
    if (!ownerByOrg.has(row.organization_id)) {
      ownerByOrg.set(row.organization_id, {
        userId: row.user_id,
        firstName: row.first_name,
        lastName: row.last_name,
      });
    }
  }

  const ownerIds = [...new Set([...ownerByOrg.values()].map((o) => o.userId))];
  const emailById = await resolveAuthUserEmails(service, ownerIds);

  const now = new Date();
  const seatTotals = new Map<string, { total: number; consumed: number }>();
  for (const seat of seatsResult.data ?? []) {
    if (!isSeatActive(seat.expires_at, now)) {
      continue;
    }
    const current = seatTotals.get(seat.organization_id) ?? { total: 0, consumed: 0 };
    current.total += 1;
    if (seat.assigned_user_id) {
      current.consumed += 1;
    }
    seatTotals.set(seat.organization_id, current);
  }

  return orgs.map((o) => {
    const billingStatus = asBillingStatus(o.billing_status);
    const seats = seatTotals.get(o.id) ?? { total: 0, consumed: 0 };
    const lifecycle = deriveWorkspaceLifecycle({
      billingStatus,
      stripeSubscriptionId: o.stripe_subscription_id,
      seatTotal: seats.total,
    });

    const ownerRaw = ownerByOrg.get(o.id);
    let owner: AdminOrgListOwner | null = null;
    if (ownerRaw) {
      const email = emailById.get(ownerRaw.userId) ?? null;
      const name = [ownerRaw.firstName, ownerRaw.lastName].filter(Boolean).join(" ").trim();
      owner = {
        userId: ownerRaw.userId,
        firstName: ownerRaw.firstName,
        lastName: ownerRaw.lastName,
        email,
        displayName: name || email || ownerRaw.userId.slice(0, 8),
      };
    }

    return {
      id: o.id,
      name: o.name,
      ai_model: o.ai_model,
      live_view_model: o.live_view_model,
      live_view_model_mode: o.live_view_model_mode ?? "auto",
      router_model: o.router_model,
      router_model_mode: o.router_model_mode ?? "auto",
      ai_quality_preset: o.ai_quality_preset ?? null,
      ai_quality_preset_locked: lockedByOrg.has(o.id),
      spend_30d_usd: spendByOrg.get(o.id) ?? 0,
      is_active: o.is_active,
      created_at: o.created_at,
      billingStatus,
      billingInterval: asInterval(o.billing_interval),
      billingSeatQuantity:
        typeof o.billing_seat_quantity === "number" ? o.billing_seat_quantity : null,
      billingPeriodEnd: o.billing_period_end,
      billingTrialEnd: o.billing_trial_end,
      stripeSubscriptionId: o.stripe_subscription_id,
      trialType:
        o.trial_type === "basic" || o.trial_type === "extended"
          ? o.trial_type
          : null,
      trialSuspendedAt: o.trial_suspended_at ?? null,
      trialScheduledDeletionAt: o.trial_scheduled_deletion_at ?? null,
      seatTotal: seats.total,
      seatConsumed: seats.consumed,
      lifecycle,
      owner,
      fromOwnerInvite: inviteOrgIds.has(o.id),
    };
  });
}
