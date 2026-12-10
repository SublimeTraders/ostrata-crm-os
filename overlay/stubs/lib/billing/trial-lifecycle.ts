/**
 * Ostrata CRM OS stub — hosted trial cron lifecycle is a no-op.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export type TrialLifecycleRunResult = {
  expiryReminders: number;
  suspensions: number;
  deletionReminders: number;
  deletions: number;
  convertedToFree: number;
  errors: number;
};

export async function runTrialLifecycle(
  _supabase: SupabaseClient,
  _now = new Date(),
): Promise<TrialLifecycleRunResult> {
  return {
    expiryReminders: 0,
    suspensions: 0,
    deletionReminders: 0,
    deletions: 0,
    convertedToFree: 0,
    errors: 0,
  };
}
