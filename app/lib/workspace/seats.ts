import type { SupabaseClient } from "@supabase/supabase-js";

import {
  roleForPermissionProfile,
  SYSTEM_PERMISSION_PROFILE_IDS,
} from "@/lib/workspace/permission-profiles";
import type { WorkspaceRole } from "@/lib/workspace/membership";

function isPreservedAdminRole(role: string): boolean {
  return role === "owner" || role === "admin";
}

/** Max records a guest may list per object (standard views / reads). */
export const GUEST_RECORD_LIST_LIMIT = Number.MAX_SAFE_INTEGER;

export type SeatSource = "free" | "paid" | "platform";

export type OrganizationSeatRow = {
  id: string;
  organizationId: string;
  assignedUserId: string | null;
  expiresAt: string | null;
  createdBy: string | null;
  source: SeatSource;
  createdAt: string;
  updatedAt: string;
};

export type WorkspaceSeatSummary = {
  total: number;
  consumed: number;
  available: number;
  seats: OrganizationSeatRow[];
};

export type SeatMutationError =
  | "not_found"
  | "no_seats_available"
  | "already_assigned"
  | "not_assigned"
  | "cannot_reduce_below_consumed"
  | "member_not_found"
  | "admin_requires_seat"
  | "invalid_count"
  | "unknown";

function isSeatActive(expiresAt: string | null, now = new Date()): boolean {
  if (expiresAt == null) {
    return true;
  }
  return new Date(expiresAt).getTime() > now.getTime();
}

function parseSeatSource(value: unknown): SeatSource {
  if (value === "free" || value === "platform") return value;
  return "paid";
}

function parseSeatRow(row: {
  id: string;
  organization_id: string;
  assigned_user_id: string | null;
  expires_at: string | null;
  created_by: string | null;
  source?: string | null;
  created_at: string;
  updated_at: string;
}): OrganizationSeatRow {
  return {
    id: row.id,
    organizationId: row.organization_id,
    assignedUserId: row.assigned_user_id,
    expiresAt: row.expires_at,
    createdBy: row.created_by,
    source: parseSeatSource(row.source),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function expireDueSeatsForOrganization(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<number> {
  const nowIso = new Date().toISOString();
  const { data: expired, error } = await supabase
    .from("organization_seats")
    .select("id, assigned_user_id")
    .eq("organization_id", organizationId)
    .not("expires_at", "is", null)
    .lte("expires_at", nowIso)
    .not("assigned_user_id", "is", null);

  if (error) {
    console.error("[seats] expireDueSeats lookup", error);
    return 0;
  }

  let demoted = 0;
  for (const seat of expired ?? []) {
    const userId = seat.assigned_user_id as string;
    const { error: clearError } = await supabase
      .from("organization_seats")
      .update({ assigned_user_id: null, updated_at: nowIso })
      .eq("id", seat.id);

    if (clearError) {
      console.error("[seats] expireDueSeats clear", clearError);
      continue;
    }

    if (await demoteMemberToGuest(supabase, organizationId, userId)) {
      demoted += 1;
    }
  }

  return demoted;
}

export async function expireDueSeats(supabase: SupabaseClient): Promise<number> {
  const nowIso = new Date().toISOString();
  const { data: expired, error } = await supabase
    .from("organization_seats")
    .select("id, organization_id, assigned_user_id")
    .not("expires_at", "is", null)
    .lte("expires_at", nowIso)
    .not("assigned_user_id", "is", null);

  if (error) {
    console.error("[seats] expireDueSeats global", error);
    return 0;
  }

  let demoted = 0;
  for (const seat of expired ?? []) {
    const { error: clearError } = await supabase
      .from("organization_seats")
      .update({ assigned_user_id: null, updated_at: nowIso })
      .eq("id", seat.id);

    if (clearError) {
      console.error("[seats] expireDueSeats clear", clearError);
      continue;
    }

    if (
      await demoteMemberToGuest(
        supabase,
        seat.organization_id as string,
        seat.assigned_user_id as string,
      )
    ) {
      demoted += 1;
    }
  }

  return demoted;
}

/**
 * Demote a member to guest after losing their seat.
 * Owners/admins keep their role so Setup → Billing / trial self-serve stays
 * reachable (same invariant as revokeAllPaidSeats).
 */
export async function demoteMemberToGuest(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
): Promise<boolean> {
  const { data: member, error: lookupError } = await supabase
    .from("organization_members")
    .select("role")
    .eq("organization_id", organizationId)
    .eq("user_id", userId)
    .maybeSingle();

  if (lookupError) {
    console.error("[seats] demoteMemberToGuest lookup", lookupError);
    return false;
  }

  if (!member) {
    return false;
  }

  if (isPreservedAdminRole(member.role as string)) {
    return false;
  }

  const { error } = await supabase
    .from("organization_members")
    .update({
      role: "guest",
      permission_profile_id: SYSTEM_PERMISSION_PROFILE_IDS.GUEST,
    })
    .eq("organization_id", organizationId)
    .eq("user_id", userId);

  if (error) {
    console.error("[seats] demoteMemberToGuest", error);
    return false;
  }
  return true;
}

/**
 * Heal workspaces where seat expiry demoted every admin to guest.
 * Restores the org creator (or sole remaining member) as owner so they can
 * claim a seat or buy more.
 */
export async function restoreOrphanedWorkspaceOwner(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
): Promise<WorkspaceRole | null> {
  const [
    { data: admins, error: adminsError },
    { data: org, error: orgError },
    { data: members, error: membersError },
  ] = await Promise.all([
    supabase
      .from("organization_members")
      .select("user_id")
      .eq("organization_id", organizationId)
      .in("role", ["owner", "admin"])
      .limit(1),
    supabase
      .from("organizations")
      .select("created_by")
      .eq("id", organizationId)
      .maybeSingle(),
    supabase
      .from("organization_members")
      .select("user_id")
      .eq("organization_id", organizationId),
  ]);

  if (adminsError) {
    console.error("[seats] restoreOrphanedWorkspaceOwner admins", adminsError);
    return null;
  }
  if (orgError) {
    console.error("[seats] restoreOrphanedWorkspaceOwner org", orgError);
    return null;
  }
  if (membersError) {
    console.error("[seats] restoreOrphanedWorkspaceOwner members", membersError);
    return null;
  }
  if ((admins ?? []).length > 0) {
    return null;
  }

  const memberIds = (members ?? []).map((m) => m.user_id as string);
  const isCreator = Boolean(org?.created_by) && (org!.created_by as string) === userId;
  const isSoleMember = memberIds.length === 1 && memberIds[0] === userId;
  if (!isCreator && !isSoleMember) {
    return null;
  }

  const { error } = await supabase
    .from("organization_members")
    .update({
      role: "owner",
      permission_profile_id: SYSTEM_PERMISSION_PROFILE_IDS.WORKSPACE_ADMIN,
    })
    .eq("organization_id", organizationId)
    .eq("user_id", userId);

  if (error) {
    console.error("[seats] restoreOrphanedWorkspaceOwner", error);
    return null;
  }

  return "owner";
}

export async function getWorkspaceSeatSummary(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<WorkspaceSeatSummary> {
  await expireDueSeatsForOrganization(supabase, organizationId);

  const { data, error } = await supabase
    .from("organization_seats")
    .select(
      "id, organization_id, assigned_user_id, expires_at, created_by, source, created_at, updated_at",
    )
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: true });

  if (error) {
    console.error("[seats] getWorkspaceSeatSummary", error);
    return { total: 0, consumed: 0, available: 0, seats: [] };
  }

  const now = new Date();
  const seats = (data ?? []).map(parseSeatRow);
  const active = seats.filter((s) => isSeatActive(s.expiresAt, now));
  const consumed = active.filter((s) => s.assignedUserId != null).length;
  const total = active.length;

  return {
    total,
    consumed,
    available: Math.max(0, total - consumed),
    seats,
  };
}

export async function memberHasActiveSeat(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
): Promise<boolean> {
  await expireDueSeatsForOrganization(supabase, organizationId);

  const { data, error } = await supabase
    .from("organization_seats")
    .select("id, expires_at")
    .eq("organization_id", organizationId)
    .eq("assigned_user_id", userId)
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("[seats] memberHasActiveSeat", error);
    return false;
  }

  if (!data) {
    return false;
  }

  return isSeatActive(data.expires_at);
}

export async function assertHasActiveSeat(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
): Promise<boolean> {
  return memberHasActiveSeat(supabase, organizationId, userId);
}

export function resolveSeatExpiry(
  mode: "never" | "30_days" | "date",
  dateValue?: string | null,
): Date | null {
  if (mode === "never") {
    return null;
  }
  if (mode === "30_days") {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + 30);
    return d;
  }
  if (!dateValue) {
    throw new Error("date_required");
  }
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error("invalid_date");
  }
  return parsed;
}

export async function addSeats(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    count: number;
    expiresAt: Date | null;
    createdBy: string | null;
    /** Defaults to paid (Stripe / legacy). Use free for Free pool, platform for admin grants. */
    source?: SeatSource;
  },
): Promise<{ ok: true; created: number } | { ok: false; error: SeatMutationError }> {
  if (!Number.isInteger(input.count) || input.count < 1 || input.count > 500) {
    return { ok: false, error: "invalid_count" };
  }

  const source: SeatSource = input.source ?? "paid";
  const nowIso = new Date().toISOString();
  const rows = Array.from({ length: input.count }, () => ({
    organization_id: input.organizationId,
    assigned_user_id: null as string | null,
    expires_at: input.expiresAt ? input.expiresAt.toISOString() : null,
    created_by: input.createdBy,
    source,
    created_at: nowIso,
    updated_at: nowIso,
  }));

  const { error } = await supabase.from("organization_seats").insert(rows);
  if (error) {
    console.error("[seats] addSeats", error);
    return { ok: false, error: "unknown" };
  }

  return { ok: true, created: input.count };
}

export async function updateSeatExpiry(
  supabase: SupabaseClient,
  seatId: string,
  expiresAt: Date | null,
): Promise<{ ok: true } | { ok: false; error: SeatMutationError }> {
  const { data: seat, error: lookupError } = await supabase
    .from("organization_seats")
    .select(
      "id, organization_id, assigned_user_id, expires_at, created_by, created_at, updated_at",
    )
    .eq("id", seatId)
    .maybeSingle();

  if (lookupError || !seat) {
    return { ok: false, error: "not_found" };
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const nextExpires = expiresAt ? expiresAt.toISOString() : null;
  const willBeActive = isSeatActive(nextExpires, now);
  const wasActive = isSeatActive(seat.expires_at, now);

  // Shortening so an active assigned seat becomes inactive → demote like expiry.
  if (wasActive && !willBeActive && seat.assigned_user_id) {
    const { error: updateError } = await supabase
      .from("organization_seats")
      .update({
        expires_at: nextExpires,
        assigned_user_id: null,
        updated_at: nowIso,
      })
      .eq("id", seatId);

    if (updateError) {
      console.error("[seats] updateSeatExpiry expire", updateError);
      return { ok: false, error: "unknown" };
    }

    await demoteMemberToGuest(
      supabase,
      seat.organization_id as string,
      seat.assigned_user_id as string,
    );
    return { ok: true };
  }

  // Extending or changing free seats: ensure we don't drop total below consumed.
  if (wasActive && !willBeActive && !seat.assigned_user_id) {
    const summary = await getWorkspaceSeatSummary(
      supabase,
      seat.organization_id as string,
    );
    // After this change, total active decreases by 1; consumed stays same.
    if (summary.total - 1 < summary.consumed) {
      return { ok: false, error: "cannot_reduce_below_consumed" };
    }
  }

  const { error: updateError } = await supabase
    .from("organization_seats")
    .update({ expires_at: nextExpires, updated_at: nowIso })
    .eq("id", seatId);

  if (updateError) {
    console.error("[seats] updateSeatExpiry", updateError);
    return { ok: false, error: "unknown" };
  }

  return { ok: true };
}

/**
 * Remove unassigned active seats (hard-block if not enough free seats).
 * Used when platform admin reduces the pool or Stripe sync shrinks paid seats.
 * When `source` is set, only seats of that source are removed.
 */
export async function removeUnassignedSeats(
  supabase: SupabaseClient,
  organizationId: string,
  count: number,
  options?: { source?: SeatSource },
): Promise<{ ok: true; removed: number } | { ok: false; error: SeatMutationError }> {
  if (!Number.isInteger(count) || count < 1) {
    return { ok: false, error: "invalid_count" };
  }

  const summary = await getWorkspaceSeatSummary(supabase, organizationId);
  const now = new Date();
  const candidates = summary.seats.filter(
    (s) =>
      isSeatActive(s.expiresAt, now) &&
      s.assignedUserId == null &&
      (options?.source == null || s.source === options.source),
  );

  if (count > candidates.length) {
    return { ok: false, error: "cannot_reduce_below_consumed" };
  }

  const freeIds = candidates.slice(0, count).map((s) => s.id);

  const { error } = await supabase.from("organization_seats").delete().in("id", freeIds);
  if (error) {
    console.error("[seats] removeUnassignedSeats", error);
    return { ok: false, error: "unknown" };
  }

  return { ok: true, removed: freeIds.length };
}

/**
 * Remove a single seat by id.
 * Allowed when unused (unassigned) or expired. Blocked when actively assigned.
 */
export async function removeSeatById(
  supabase: SupabaseClient,
  organizationId: string,
  seatId: string,
): Promise<{ ok: true } | { ok: false; error: SeatMutationError }> {
  const { data: seat, error: lookupError } = await supabase
    .from("organization_seats")
    .select("id, organization_id, assigned_user_id, expires_at")
    .eq("id", seatId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (lookupError || !seat) {
    return { ok: false, error: "not_found" };
  }

  const active = isSeatActive(seat.expires_at);
  if (active && seat.assigned_user_id) {
    return { ok: false, error: "cannot_reduce_below_consumed" };
  }

  const { error } = await supabase.from("organization_seats").delete().eq("id", seatId);
  if (error) {
    console.error("[seats] removeSeatById", error);
    return { ok: false, error: "unknown" };
  }

  return { ok: true };
}

export async function assignSeat(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    userId: string;
    permissionProfileId: string;
    permissionProfileApiName: string;
  },
): Promise<{ ok: true } | { ok: false; error: SeatMutationError }> {
  const summary = await getWorkspaceSeatSummary(supabase, input.organizationId);

  const already = summary.seats.find(
    (s) =>
      s.assignedUserId === input.userId && isSeatActive(s.expiresAt),
  );
  if (already) {
    return { ok: false, error: "already_assigned" };
  }

  if (summary.available < 1) {
    return { ok: false, error: "no_seats_available" };
  }

  const { data: member, error: memberError } = await supabase
    .from("organization_members")
    .select("role")
    .eq("organization_id", input.organizationId)
    .eq("user_id", input.userId)
    .maybeSingle();

  if (memberError || !member) {
    return { ok: false, error: "member_not_found" };
  }

  const freeSeat = summary.seats.find(
    (s) => s.assignedUserId == null && isSeatActive(s.expiresAt),
  );
  if (!freeSeat) {
    return { ok: false, error: "no_seats_available" };
  }

  const currentRole = member.role as WorkspaceRole;
  const nextRole =
    currentRole === "owner"
      ? ("owner" as WorkspaceRole)
      : roleForPermissionProfile(input.permissionProfileApiName, currentRole);

  if (
    (nextRole === "admin" || nextRole === "owner") &&
    input.permissionProfileId === SYSTEM_PERMISSION_PROFILE_IDS.GUEST
  ) {
    return { ok: false, error: "admin_requires_seat" };
  }

  const nowIso = new Date().toISOString();
  const { data: claimed, error: seatError } = await supabase
    .from("organization_seats")
    .update({ assigned_user_id: input.userId, updated_at: nowIso })
    .eq("id", freeSeat.id)
    .is("assigned_user_id", null)
    .select("id")
    .maybeSingle();

  if (seatError) {
    console.error("[seats] assignSeat", seatError);
    return { ok: false, error: "unknown" };
  }
  if (!claimed) {
    return { ok: false, error: "no_seats_available" };
  }

  const { error: roleError } = await supabase
    .from("organization_members")
    .update({
      role: nextRole,
      permission_profile_id: input.permissionProfileId,
    })
    .eq("organization_id", input.organizationId)
    .eq("user_id", input.userId);

  if (roleError) {
    console.error("[seats] assignSeat member update", roleError);
    // Best-effort rollback
    await supabase
      .from("organization_seats")
      .update({ assigned_user_id: null, updated_at: nowIso })
      .eq("id", freeSeat.id);
    return { ok: false, error: "unknown" };
  }

  return { ok: true };
}

export async function revokeSeat(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
): Promise<{ ok: true } | { ok: false; error: SeatMutationError }> {
  const summary = await getWorkspaceSeatSummary(supabase, organizationId);
  const seat = summary.seats.find(
    (s) => s.assignedUserId === userId && isSeatActive(s.expiresAt),
  );

  if (!seat) {
    return { ok: false, error: "not_assigned" };
  }

  const cleared = await clearSeatAssignmentForUser(supabase, organizationId, userId);
  if (!cleared) {
    return { ok: false, error: "unknown" };
  }

  await demoteMemberToGuest(supabase, organizationId, userId);
  return { ok: true };
}

/**
 * Clears any seat assignment for a user without demoting.
 * Used when join/invite forces guest so consumed counts stay accurate.
 */
export async function clearSeatAssignmentForUser(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
): Promise<boolean> {
  const nowIso = new Date().toISOString();
  const { error } = await supabase
    .from("organization_seats")
    .update({ assigned_user_id: null, updated_at: nowIso })
    .eq("organization_id", organizationId)
    .eq("assigned_user_id", userId);

  if (error) {
    console.error("[seats] clearSeatAssignmentForUser", error);
    return false;
  }
  return true;
}

/** Create one never-expiring seat and assign it (new org bootstrap). */
export async function ensureBootstrapOwnerSeat(
  supabase: SupabaseClient,
  organizationId: string,
  ownerUserId: string,
): Promise<void> {
  const hasSeat = await memberHasActiveSeat(supabase, organizationId, ownerUserId);
  if (hasSeat) {
    return;
  }

  const summary = await getWorkspaceSeatSummary(supabase, organizationId);
  const free = summary.seats.find(
    (s) => s.assignedUserId == null && isSeatActive(s.expiresAt),
  );

  if (free) {
    await supabase
      .from("organization_seats")
      .update({
        assigned_user_id: ownerUserId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", free.id);
    return;
  }

  const nowIso = new Date().toISOString();
  const { error } = await supabase.from("organization_seats").insert({
    organization_id: organizationId,
    assigned_user_id: ownerUserId,
    expires_at: null,
    created_by: ownerUserId,
    created_at: nowIso,
    updated_at: nowIso,
  });

  if (error) {
    console.error("[seats] ensureBootstrapOwnerSeat", error);
  }
}

/** Join path: try assign seat; otherwise create as guest. Returns final role + profile id. */
export async function resolveMembershipSeatOnJoin(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    userId: string;
    assignSeat: boolean;
    permissionProfileId: string;
    permissionProfileApiName: string;
  },
): Promise<{
  role: WorkspaceRole;
  permissionProfileId: string;
  seatAssigned: boolean;
}> {
  const guestResult = {
    role: "guest" as const,
    permissionProfileId: SYSTEM_PERMISSION_PROFILE_IDS.GUEST,
    seatAssigned: false,
  };

  if (!input.assignSeat) {
    // Force guest: free any existing assignment so consumed counts stay correct.
    await clearSeatAssignmentForUser(supabase, input.organizationId, input.userId);
    return guestResult;
  }

  // Already seated (e.g. join re-approve): keep seat + requested profile/role.
  if (await memberHasActiveSeat(supabase, input.organizationId, input.userId)) {
    const role = roleForPermissionProfile(input.permissionProfileApiName, "member");
    return {
      role,
      permissionProfileId:
        role === "guest"
          ? SYSTEM_PERMISSION_PROFILE_IDS.GUEST
          : input.permissionProfileId,
      seatAssigned: true,
    };
  }

  const summary = await getWorkspaceSeatSummary(supabase, input.organizationId);
  const free = summary.seats.find(
    (s) => s.assignedUserId == null && isSeatActive(s.expiresAt),
  );

  if (!free) {
    return guestResult;
  }

  const role = roleForPermissionProfile(input.permissionProfileApiName, "member");
  const nowIso = new Date().toISOString();
  const { data: claimed, error } = await supabase
    .from("organization_seats")
    .update({ assigned_user_id: input.userId, updated_at: nowIso })
    .eq("id", free.id)
    .is("assigned_user_id", null)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("[seats] resolveMembershipSeatOnJoin", error);
    return guestResult;
  }
  if (!claimed) {
    return guestResult;
  }

  return {
    role,
    permissionProfileId:
      role === "guest" ? SYSTEM_PERMISSION_PROFILE_IDS.GUEST : input.permissionProfileId,
    seatAssigned: true,
  };
}
