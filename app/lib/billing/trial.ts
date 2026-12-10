/**
 * Ostrata CRM OS stub — hosted trial lifecycle is disabled.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export type TrialType = "basic" | "extended";

export type OrganizationTrialState = {
  trialType: TrialType | null;
  trialSuspendedAt: string | null;
  trialScheduledDeletionAt: string | null;
  trialExpiryReminderSentAt: string | null;
  trialDeletionReminderSentAt: string | null;
  billingTrialEnd: string | null;
  billingStatus: string | null;
};

const UNAVAILABLE = "Not available in Ostrata CRM OS (self-hosted edition)";

export function needsTrialSelection(_input: {
  trialType: TrialType | null | undefined;
  billingStatus: string | null | undefined;
  stripeSubscriptionId?: string | null;
  hasSeat: boolean;
}): boolean {
  return false;
}

export function isTrialSuspended(
  trialSuspendedAt: string | null | undefined,
): boolean {
  return Boolean(trialSuspendedAt);
}

export async function getOrganizationTrialState(
  _supabase: SupabaseClient,
  _organizationId: string,
): Promise<OrganizationTrialState | null> {
  return null;
}

export async function updateOrganizationTrialFields(
  _supabase: SupabaseClient,
  _organizationId: string,
  _fields: {
    trialType?: TrialType | null;
    trialSuspendedAt?: string | null;
    trialScheduledDeletionAt?: string | null;
    trialExpiryReminderSentAt?: string | null;
    trialDeletionReminderSentAt?: string | null;
  },
): Promise<boolean> {
  return false;
}

export async function startBasicTrial(
  _supabase: SupabaseClient,
  _input: { organizationId: string; ownerUserId: string },
): Promise<{ ok: true } | { ok: false; error: string }> {
  throw new Error(UNAVAILABLE);
}

export async function markExtendedTrialStarted(
  _supabase: SupabaseClient,
  _organizationId: string,
): Promise<void> {
  return;
}

export async function clearTrialSuspension(
  _supabase: SupabaseClient,
  _organizationId: string,
): Promise<void> {
  return;
}

export async function suspendExpiredTrial(
  _supabase: SupabaseClient,
  _organizationId: string,
  _now = new Date(),
): Promise<{ ok: true } | { ok: false; error: string }> {
  throw new Error(UNAVAILABLE);
}

export function addDaysIso(from: Date, days: number): string {
  const d = new Date(from);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString();
}
