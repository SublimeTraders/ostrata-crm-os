/**
 * AI credit top-up amount constants — client-safe (no Stripe / next/headers
 * imports) so the in-chat modal can bundle them. The server session builder
 * in `ai-credit-topup.ts` re-exports these for its validation.
 */

export const AI_TOPUP_MIN_CENTS = 1_000; // €10
export const AI_TOPUP_MAX_CENTS = 100_000; // €1000
/** Fixed pack presets shown as chips: €10 / €25 / €50 / €100 / €500. */
export const AI_TOPUP_PACK_CENTS = [1_000, 2_500, 5_000, 10_000, 50_000] as const;
export const AI_TOPUP_METADATA_KIND = "ai_credit_topup";

export function isValidAiTopupAmountCents(amountCents: number): boolean {
  return (
    Number.isInteger(amountCents) &&
    amountCents >= AI_TOPUP_MIN_CENTS &&
    amountCents <= AI_TOPUP_MAX_CENTS
  );
}
