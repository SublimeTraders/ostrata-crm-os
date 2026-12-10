import type { SupabaseClient } from "@supabase/supabase-js";

import {
  ensureFreeSeatPoolAfterCancel,
} from "@/lib/billing/plan-entitlements";
import { disconnectExcessIntegrationsOnCancel } from "@/lib/billing/disconnect-excess-integrations";
import {
  addSeats,
  getWorkspaceSeatSummary,
  removeUnassignedSeats,
  demoteMemberToGuest,
  memberHasActiveSeat,
  type OrganizationSeatRow,
} from "@/lib/workspace/seats";
import { SYSTEM_PERMISSION_PROFILE_IDS } from "@/lib/workspace/permission-profiles";

function paidSeatStats(seats: OrganizationSeatRow[], now = new Date()) {
  const paid = seats.filter(
    (s) =>
      s.source === "paid" &&
      (s.expiresAt == null || new Date(s.expiresAt).getTime() > now.getTime()),
  );
  const consumed = paid.filter((s) => s.assignedUserId != null).length;
  return { total: paid.length, consumed, available: paid.length - consumed, seats: paid };
}

/**
 * Resize **paid** seat pool to exactly `targetQuantity` (Stripe subscription qty).
 * Free and platform seats are never created or deleted here.
 */
export async function syncSeatPoolToQuantity(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    targetQuantity: number;
    createdBy: string | null;
    assignOwnerUserId?: string | null;
  },
): Promise<{ ok: true; total: number } | { ok: false; error: string }> {
  const target = Math.round(input.targetQuantity);
  if (!Number.isInteger(target) || target < 0) {
    return { ok: false, error: "invalid_count" };
  }

  const summary = await getWorkspaceSeatSummary(supabase, input.organizationId);
  const paid = paidSeatStats(summary.seats);

  if (target < paid.consumed) {
    return { ok: false, error: "cannot_reduce_below_consumed" };
  }

  if (target > paid.total) {
    const add = await addSeats(supabase, {
      organizationId: input.organizationId,
      count: target - paid.total,
      expiresAt: null,
      createdBy: input.createdBy,
      source: "paid",
    });
    if (!add.ok) {
      return { ok: false, error: add.error };
    }
  } else if (target < paid.total) {
    const remove = await removeUnassignedSeats(
      supabase,
      input.organizationId,
      paid.total - target,
      { source: "paid" },
    );
    if (!remove.ok) {
      return { ok: false, error: remove.error };
    }
  }

  if (input.assignOwnerUserId) {
    const hasSeat = await memberHasActiveSeat(
      supabase,
      input.organizationId,
      input.assignOwnerUserId,
    );
    if (!hasSeat) {
      const refreshed = await getWorkspaceSeatSummary(supabase, input.organizationId);
      const free = refreshed.seats.find(
        (s) =>
          s.assignedUserId == null &&
          (s.source === "paid" || s.source === "free" || s.source === "platform"),
      );
      if (free) {
        const nowIso = new Date().toISOString();
        await supabase
          .from("organization_seats")
          .update({ assigned_user_id: input.assignOwnerUserId, updated_at: nowIso })
          .eq("id", free.id)
          .is("assigned_user_id", null);

        await supabase
          .from("organization_members")
          .update({
            role: "owner",
            permission_profile_id: SYSTEM_PERMISSION_PROFILE_IDS.WORKSPACE_ADMIN,
          })
          .eq("organization_id", input.organizationId)
          .eq("user_id", input.assignOwnerUserId);
      }
    }
  }

  const final = await getWorkspaceSeatSummary(supabase, input.organizationId);
  const finalPaid = paidSeatStats(final.seats);
  return { ok: true, total: finalPaid.total };
}

/**
 * Clear **paid** seats only. Free and platform seats survive.
 * Demote members who lost their only seat (except owner/admin).
 * Disconnects excess integrations and restores free pool when applicable.
 */
export async function revokeAllPaidSeats(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<number> {
  const summary = await getWorkspaceSeatSummary(supabase, organizationId);
  const nowIso = new Date().toISOString();
  let demoted = 0;

  const { data: members } = await supabase
    .from("organization_members")
    .select("user_id, role")
    .eq("organization_id", organizationId);

  const roleByUser = new Map(
    (members ?? []).map((m) => [m.user_id as string, m.role as string]),
  );

  const paidSeats = summary.seats.filter((s) => s.source === "paid");
  const survivingByUser = new Set(
    summary.seats
      .filter((s) => s.source !== "paid" && s.assignedUserId)
      .map((s) => s.assignedUserId as string),
  );

  for (const seat of paidSeats) {
    if (seat.assignedUserId) {
      await supabase
        .from("organization_seats")
        .update({ assigned_user_id: null, updated_at: nowIso })
        .eq("id", seat.id);

      if (survivingByUser.has(seat.assignedUserId)) {
        continue;
      }

      const role = roleByUser.get(seat.assignedUserId);
      if (role === "owner" || role === "admin") {
        continue;
      }

      if (await demoteMemberToGuest(supabase, organizationId, seat.assignedUserId)) {
        demoted += 1;
      }
    }
  }

  const ids = paidSeats.map((s) => s.id);
  if (ids.length > 0) {
    await supabase.from("organization_seats").delete().in("id", ids);
  }

  await ensureFreeSeatPoolAfterCancel(supabase, organizationId);

  // Re-seat owners/admins who lost paid seats onto surviving free/platform seats.
  for (const m of members ?? []) {
    const userId = m.user_id as string;
    const role = m.role as string;
    if (role !== "owner" && role !== "admin") continue;
    if (await memberHasActiveSeat(supabase, organizationId, userId)) continue;
    const pool = await getWorkspaceSeatSummary(supabase, organizationId);
    const free = pool.seats.find(
      (s) =>
        s.assignedUserId == null &&
        (s.source === "free" || s.source === "platform"),
    );
    if (!free) continue;
    await supabase
      .from("organization_seats")
      .update({ assigned_user_id: userId, updated_at: nowIso })
      .eq("id", free.id)
      .is("assigned_user_id", null);
  }

  try {
    await disconnectExcessIntegrationsOnCancel(supabase, organizationId);
  } catch (err) {
    console.error("[seat-pool-sync] disconnect excess", err);
  }

  return demoted;
}

export { demoteMemberToGuest };
