/**
 * Ostrata CRM OS stub — AI credit Stripe top-ups are not available.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { StripeCheckoutSession, StripeCharge } from "@/lib/billing/stripe-types-stub";

export {
  AI_TOPUP_MAX_CENTS,
  AI_TOPUP_METADATA_KIND,
  AI_TOPUP_MIN_CENTS,
  AI_TOPUP_PACK_CENTS,
  isValidAiTopupAmountCents,
} from "@/lib/billing/ai-topup-constants";

export type AiCreditTopupError =
  | "invalid_amount"
  | "org_not_found"
  | "unknown";

const UNAVAILABLE = "Not available in Ostrata CRM OS (self-hosted edition)";

export async function createAiCreditTopupSession(
  _supabase: SupabaseClient,
  _input: {
    organizationId: string;
    amountCents: number;
    returnUrl: string;
    locale?: string;
    customerEmail?: string | null;
  },
): Promise<
  | { ok: true; clientSecret: string; sessionId: string }
  | { ok: false; error: AiCreditTopupError }
> {
  throw new Error(UNAVAILABLE);
}

export async function applyAiCreditTopupFromSession(
  _supabase: SupabaseClient,
  _session: StripeCheckoutSession,
): Promise<{ applied: boolean }> {
  return { applied: false };
}

export async function confirmAiCreditTopupSession(
  _supabase: SupabaseClient,
  _input: { sessionId: string; organizationId: string },
): Promise<
  | { ok: true; credited: boolean }
  | { ok: false; error: "invalid_session" | "session_mismatch" | "not_paid" | "unknown" }
> {
  return { ok: false, error: "unknown" };
}

export async function applyAiCreditRefundForCharge(
  _supabase: SupabaseClient,
  _charge: StripeCharge,
): Promise<{ applied: boolean }> {
  return { applied: false };
}
