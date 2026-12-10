/**
 * Ostrata CRM OS stub — commercial Pro / free-pool gates are neutralized.
 */
import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { DEFAULT_FREE_SEAT_POOL_SIZE } from "@/lib/billing/free-seat-constants";
import {
  addSeats,
  assignSeat,
  memberHasActiveSeat,
  type SeatSource,
} from "@/lib/workspace/seats";
import {
  SYSTEM_PERMISSION_PROFILE_API_NAMES,
  SYSTEM_PERMISSION_PROFILE_IDS,
} from "@/lib/workspace/permission-profiles";

/** @deprecated Prefer getFreeSeatPoolSize() — kept for call-site defaults. */
export const FREE_SEAT_POOL_SIZE = DEFAULT_FREE_SEAT_POOL_SIZE;

/** Welcome AI credit (“to play with”): €3 → cents (RPC uses micro-cents). */
export const WELCOME_AI_CREDIT_CENTS = 300;

export type ProGateReason =
  | "second_email"
  | "second_calendar"
  | "second_drive"
  | "mcp"
  | "api_key"
  | "telegram"
  | "webhooks"
  | "fourth_member"
  | "drive_context";

/** Self-hosted: every member has Pro entitlements. */
export async function memberHasProSeat(
  _supabase: SupabaseClient,
  _organizationId: string,
  _userId: string,
): Promise<boolean> {
  return true;
}

/** Self-hosted: workspace always has Pro entitlements. */
export async function workspaceHasProSeat(
  _supabase: SupabaseClient,
  _organizationId: string,
): Promise<boolean> {
  return true;
}

/** Self-hosted: free seat pool caps are disabled. */
export async function orgUsesFreeSeatPool(
  _supabase: SupabaseClient,
  _organizationId: string,
): Promise<boolean> {
  return false;
}

/**
 * Bootstrap a new workspace without free-pool caps.
 * Grants a platform seat to the owner (no free_seat_pool flag).
 */
export async function provisionFreeWorkspace(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    ownerUserId: string;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const add = await addSeats(supabase, {
    organizationId: input.organizationId,
    count: Math.max(FREE_SEAT_POOL_SIZE, 1),
    expiresAt: null,
    createdBy: input.ownerUserId,
    source: "platform",
  });
  if (!add.ok) {
    return { ok: false, error: add.error };
  }

  const assigned = await assignSeat(supabase, {
    organizationId: input.organizationId,
    userId: input.ownerUserId,
    permissionProfileId: SYSTEM_PERMISSION_PROFILE_IDS.WORKSPACE_ADMIN,
    permissionProfileApiName: SYSTEM_PERMISSION_PROFILE_API_NAMES.WORKSPACE_ADMIN,
  });
  if (!assigned.ok && assigned.error !== "already_assigned") {
    console.error("[plan-entitlements] assign owner", assigned.error);
  }

  return { ok: true };
}

/** Free-pool restore after cancel — no-op in self-hosted (pool unused). */
export async function ensureFreeSeatPoolAfterCancel(
  _supabase: SupabaseClient,
  _organizationId: string,
): Promise<void> {
  return;
}

/** Self-hosted: workspace Pro features are always allowed. */
export async function requireWorkspacePro(
  _organizationId: string,
): Promise<boolean> {
  return true;
}

export async function grantWelcomeAiCreditsIfNeeded(
  _organizationId: string,
): Promise<boolean> {
  return true;
}

/** Re-export for callers that already checked active seat. */
export async function requireActiveSeatForCrm(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
): Promise<boolean> {
  return memberHasActiveSeat(supabase, organizationId, userId);
}

export type { SeatSource };
