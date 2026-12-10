import type { SupabaseClient } from "@supabase/supabase-js";

import { resolveAuthUserEmails } from "@/lib/admin/auth-users";
import {
  deriveWorkspaceLifecycle,
  type OrganizationBillingState,
  type WorkspaceLifecycleStatus,
} from "@/lib/billing/organization-billing";
import type { WorkspaceRole } from "@/lib/workspace/membership";
import { listPendingInvitesForOrg } from "@/lib/workspace/member-invites";
import { getWorkspaceSeatSummary } from "@/lib/workspace/seats";

export type AdminMemberSeatStatus = "assigned" | "expired" | "guest" | "none";

export type AdminOrgPeopleMemberRow = {
  kind: "member";
  userId: string;
  email: string | null;
  displayName: string;
  firstName: string | null;
  lastName: string | null;
  username: string | null;
  phone: string | null;
  role: WorkspaceRole;
  permissionProfileId: string | null;
  permissionProfileName: string;
  accessStatus: "active" | "inactive";
  seatStatus: AdminMemberSeatStatus;
  seatExpiresAt: string | null;
  createdAt: string | null;
  lastSignInAt: string | null;
};

export type AdminOrgPeopleInviteRow = {
  kind: "invite";
  inviteId: string;
  email: string;
  displayName: string;
  permissionProfileName: string;
  inviteStatus: "pending" | "expired";
  assignSeat: boolean;
  createdAt: string;
  expiresAt: string;
};

export type AdminOrgPeopleRow = AdminOrgPeopleMemberRow | AdminOrgPeopleInviteRow;

export type AdminOrgProvisioningSource = "owner_invite" | "self_serve" | "unknown";

export type AdminOrgOwnerInviteOrigin = {
  inviteId: string;
  email: string;
  recipientName: string;
  companyName: string;
  seatCount: number;
  acceptedAt: string | null;
  /** When the platform admin sent the invite. */
  sentAt: string | null;
  invitedByUserId: string;
  invitedByEmail: string | null;
  invitedByDisplayName: string;
};

export type AdminOrgSubscriptionView = {
  lifecycle: WorkspaceLifecycleStatus;
  billing: OrganizationBillingState;
  seatTotal: number;
  seatConsumed: number;
  billingLegalName: string | null;
  billingEmail: string | null;
  /** How the workspace was provisioned (invite vs self-serve checkout). */
  provisioningSource: AdminOrgProvisioningSource;
  ownerInvite: AdminOrgOwnerInviteOrigin | null;
};

function displayNameFromMember(
  firstName: string | null,
  lastName: string | null,
  username: string | null,
  email: string | null,
): string {
  const full = [firstName, lastName].filter(Boolean).join(" ").trim();
  if (full) return full;
  if (username) return username;
  return email ?? "User";
}

function asBillingStatus(
  value: unknown,
): OrganizationBillingState["billingStatus"] {
  if (typeof value !== "string" || !value) return null;
  return value as OrganizationBillingState["billingStatus"];
}

function asInterval(value: unknown): "month" | "year" | null {
  return value === "month" || value === "year" ? value : null;
}

/**
 * Admin-scoped people roster for one org.
 * Uses resolveAuthUserEmails + targeted auth lookups — does not list all auth users.
 */
export async function loadAdminOrganizationPeople(
  service: SupabaseClient,
  organizationId: string,
  seatSummary?: Awaited<ReturnType<typeof getWorkspaceSeatSummary>>,
): Promise<AdminOrgPeopleRow[]> {
  const seats = seatSummary ?? (await getWorkspaceSeatSummary(service, organizationId));

  const membersResult = await service
    .from("organization_members")
    .select(
      "user_id, role, first_name, last_name, phone, username, permission_profile_id, created_at, permission_profiles ( name )",
    )
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: true });

  if (membersResult.error) {
    console.error("[admin/org-people] members", membersResult.error);
    return [];
  }

  const memberIds = (membersResult.data ?? []).map((m) => m.user_id);

  const [profilesResult, invites, emailById] = await Promise.all([
    memberIds.length > 0
      ? service.from("profiles").select("user_id, status").in("user_id", memberIds)
      : Promise.resolve({ data: [] as { user_id: string; status: string }[], error: null }),
    listPendingInvitesForOrg(service, organizationId).catch((err) => {
      console.error("[admin/org-people] invites", err);
      return [] as Awaited<ReturnType<typeof listPendingInvitesForOrg>>;
    }),
    resolveAuthUserEmails(service, memberIds),
  ]);

  if (profilesResult.error) {
    console.error("[admin/org-people] profiles", profilesResult.error);
  }

  const lastSignInById = new Map<string, string | null>();
  await Promise.all(
    memberIds.map(async (userId) => {
      const { data, error } = await service.auth.admin.getUserById(userId);
      if (error || !data.user) {
        lastSignInById.set(userId, null);
        return;
      }
      lastSignInById.set(userId, data.user.last_sign_in_at ?? null);
    }),
  );

  const statusByUser = new Map(
    (profilesResult.data ?? []).map((p) => [p.user_id, p.status as "active" | "inactive"]),
  );

  const now = Date.now();
  const seatByUser = new Map<
    string,
    { expiresAt: string | null; active: boolean }
  >();
  for (const seat of seats.seats) {
    if (!seat.assignedUserId) continue;
    const active =
      seat.expiresAt == null || new Date(seat.expiresAt).getTime() > now;
    const existing = seatByUser.get(seat.assignedUserId);
    // Prefer an active assignment if multiple seat rows exist
    if (!existing || (active && !existing.active)) {
      seatByUser.set(seat.assignedUserId, {
        expiresAt: seat.expiresAt,
        active,
      });
    }
  }

  const memberRows: AdminOrgPeopleMemberRow[] = (membersResult.data ?? []).map((row) => {
    const email = emailById.get(row.user_id) ?? null;
    const profileJoin = row.permission_profiles as
      | { name: string }
      | { name: string }[]
      | null;
    const profileName = Array.isArray(profileJoin)
      ? (profileJoin[0]?.name ?? "—")
      : (profileJoin?.name ?? "—");

    const seat = seatByUser.get(row.user_id);
    let seatStatus: AdminMemberSeatStatus = "none";
    if (seat?.active) {
      seatStatus = "assigned";
    } else if (seat && !seat.active) {
      seatStatus = "expired";
    } else if (row.role === "guest") {
      seatStatus = "guest";
    }

    return {
      kind: "member",
      userId: row.user_id,
      email,
      displayName: displayNameFromMember(
        row.first_name,
        row.last_name,
        row.username,
        email,
      ),
      firstName: row.first_name,
      lastName: row.last_name,
      username: row.username,
      phone: row.phone,
      role: row.role as WorkspaceRole,
      permissionProfileId: (row.permission_profile_id as string | null) ?? null,
      permissionProfileName: profileName,
      accessStatus: statusByUser.get(row.user_id) ?? "active",
      seatStatus,
      seatExpiresAt: seat?.expiresAt ?? null,
      createdAt: row.created_at,
      lastSignInAt: lastSignInById.get(row.user_id) ?? null,
    };
  });

  const inviteRows: AdminOrgPeopleInviteRow[] = invites
    .filter((i) => i.effectiveStatus !== "accepted")
    .map((i) => ({
      kind: "invite" as const,
      inviteId: i.id,
      email: i.email,
      displayName: i.email,
      permissionProfileName: i.permissionProfileName,
      inviteStatus: i.effectiveStatus === "pending" ? "pending" : "expired",
      assignSeat: i.assignSeat,
      createdAt: i.createdAt,
      expiresAt: i.expiresAt,
    }));

  return [...memberRows, ...inviteRows].sort((a, b) => {
    const aTime = a.kind === "member" ? (a.createdAt ?? "") : a.createdAt;
    const bTime = b.kind === "member" ? (b.createdAt ?? "") : b.createdAt;
    return aTime.localeCompare(bTime);
  });
}

export async function loadAdminOrganizationSubscription(
  service: SupabaseClient,
  organizationId: string,
  seatSummary?: Awaited<ReturnType<typeof getWorkspaceSeatSummary>>,
): Promise<AdminOrgSubscriptionView | null> {
  const seats = seatSummary ?? (await getWorkspaceSeatSummary(service, organizationId));

  const [{ data: org, error }, { data: owner }, { data: ownerInvite, error: inviteError }] =
    await Promise.all([
      service
        .from("organizations")
        .select(
          "id, stripe_customer_id, stripe_subscription_id, billing_status, billing_interval, billing_seat_quantity, billing_period_end, billing_trial_end, billing_legal_name, billing_email, free_seat_pool",
        )
        .eq("id", organizationId)
        .maybeSingle(),
      service
        .from("organization_members")
        .select("user_id, first_name, last_name")
        .eq("organization_id", organizationId)
        .eq("role", "owner")
        .maybeSingle(),
      // Linked when a platform owner invite was accepted and provisioned this org.
      service
        .from("platform_owner_invites")
        .select(
          "id, email, recipient_name, company_name, seat_count, accepted_at, created_at, invited_by, status",
        )
        .eq("organization_id", organizationId)
        .eq("status", "accepted")
        .order("accepted_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

  if (inviteError) {
    console.error("[admin/org-subscription] owner invite", inviteError);
  }

  if (error || !org) {
    if (error) {
      console.error("[admin/org-subscription] get", error);
    }
    return null;
  }

  const billingStatus = asBillingStatus(org.billing_status);
  const billing: OrganizationBillingState = {
    organizationId: org.id as string,
    stripeCustomerId: (org.stripe_customer_id as string | null) ?? null,
    stripeSubscriptionId: (org.stripe_subscription_id as string | null) ?? null,
    billingStatus,
    billingInterval: asInterval(org.billing_interval),
    billingSeatQuantity:
      typeof org.billing_seat_quantity === "number" ? org.billing_seat_quantity : null,
    billingPeriodEnd: (org.billing_period_end as string | null) ?? null,
    billingTrialEnd: (org.billing_trial_end as string | null) ?? null,
    ownerUserId: (owner?.user_id as string | null) ?? null,
    freeSeatPool: Boolean(
      (org as { free_seat_pool?: boolean | null }).free_seat_pool,
    ),
  };

  let inviteOrigin: AdminOrgOwnerInviteOrigin | null = null;
  if (ownerInvite) {
    const invitedByUserId = ownerInvite.invited_by as string;
    const emailById = await resolveAuthUserEmails(service, [invitedByUserId]);
    const invitedByEmail = emailById.get(invitedByUserId) ?? null;
    let invitedByDisplayName = invitedByEmail ?? invitedByUserId.slice(0, 8);

    const { data: inviterAuth } = await service.auth.admin.getUserById(invitedByUserId);
    if (inviterAuth?.user) {
      const { readNamesFromUserMetadata } = await import(
        "@/lib/workspace/organization-member-profile"
      );
      const names = readNamesFromUserMetadata({
        user_metadata: inviterAuth.user.user_metadata,
        email: inviterAuth.user.email ?? invitedByEmail,
      });
      const full = [names.firstName, names.lastName].filter(Boolean).join(" ").trim();
      // Prefer real metadata names over email-derived "User Member" style fallbacks.
      if (
        full &&
        names.firstName !== "User" &&
        !(names.firstName === "User" && names.lastName === "Member")
      ) {
        invitedByDisplayName = full;
      } else if (invitedByEmail) {
        invitedByDisplayName = invitedByEmail;
      }
    }

    inviteOrigin = {
      inviteId: ownerInvite.id as string,
      email: ownerInvite.email as string,
      recipientName: (ownerInvite.recipient_name as string) ?? "",
      companyName: (ownerInvite.company_name as string) ?? "",
      seatCount:
        typeof ownerInvite.seat_count === "number" ? ownerInvite.seat_count : 0,
      acceptedAt: (ownerInvite.accepted_at as string | null) ?? null,
      sentAt: (ownerInvite.created_at as string | null) ?? null,
      invitedByUserId,
      invitedByEmail,
      invitedByDisplayName,
    };
  }

  const provisioningSource: AdminOrgProvisioningSource = inviteOrigin
    ? "owner_invite"
    : billing.billingStatus != null || billing.stripeCustomerId != null
      ? "self_serve"
      : seats.total === 0 && billing.billingStatus == null
        ? "self_serve"
        : "unknown";

  return {
    lifecycle: deriveWorkspaceLifecycle({
      billingStatus,
      stripeSubscriptionId: billing.stripeSubscriptionId,
      seatTotal: seats.total,
    }),
    billing,
    seatTotal: seats.total,
    seatConsumed: seats.consumed,
    billingLegalName: (org.billing_legal_name as string | null) ?? null,
    billingEmail: (org.billing_email as string | null) ?? null,
    provisioningSource,
    ownerInvite: inviteOrigin,
  };
}

export type AdminOrgOwnerIdentity = {
  userId: string;
  displayName: string;
  email: string | null;
};

export async function loadAdminOrganizationOwner(
  service: SupabaseClient,
  organizationId: string,
): Promise<AdminOrgOwnerIdentity | null> {
  const { data: owner } = await service
    .from("organization_members")
    .select("user_id, first_name, last_name")
    .eq("organization_id", organizationId)
    .eq("role", "owner")
    .maybeSingle();

  if (!owner) {
    return null;
  }

  const emailById = await resolveAuthUserEmails(service, [owner.user_id]);
  const email = emailById.get(owner.user_id) ?? null;
  const name = [owner.first_name, owner.last_name].filter(Boolean).join(" ").trim();

  return {
    userId: owner.user_id,
    displayName: name || email || owner.user_id.slice(0, 8),
    email,
  };
}
