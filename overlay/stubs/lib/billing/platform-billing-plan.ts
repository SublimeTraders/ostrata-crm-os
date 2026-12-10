/**
 * Ostrata CRM OS stub — platform Stripe plan sync is disabled.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import {
  BILLING_CURRENCY,
  DEFAULT_SEAT_MONTHLY_AMOUNT_CENTS,
  DEFAULT_YEARLY_DISCOUNT_PERCENT,
  yearlyUnitAmountCents,
  type BillingInterval,
} from "@/lib/billing/pricing";

export {
  clampFreeSeatPoolSize,
  DEFAULT_FREE_SEAT_POOL_SIZE,
  FREE_SEAT_POOL_SIZE_MAX,
  FREE_SEAT_POOL_SIZE_MIN,
} from "@/lib/billing/free-seat-constants";
import { DEFAULT_FREE_SEAT_POOL_SIZE } from "@/lib/billing/free-seat-constants";

export type PlatformBillingPlan = {
  monthlyAmountCents: number;
  currency: string;
  yearlyDiscountPercent: number;
  yearlyAmountCents: number;
  freeSeatPoolSize: number;
  stripeProductId: string | null;
  stripePriceMonthlyId: string | null;
  stripePriceYearlyId: string | null;
  stripePricesSyncedAt: string | null;
};

function defaultPlan(): PlatformBillingPlan {
  const monthlyAmountCents = DEFAULT_SEAT_MONTHLY_AMOUNT_CENTS;
  const yearlyDiscountPercent = DEFAULT_YEARLY_DISCOUNT_PERCENT;
  return {
    monthlyAmountCents,
    currency: BILLING_CURRENCY.toLowerCase(),
    yearlyDiscountPercent,
    yearlyAmountCents: yearlyUnitAmountCents(
      monthlyAmountCents,
      yearlyDiscountPercent,
    ),
    freeSeatPoolSize: DEFAULT_FREE_SEAT_POOL_SIZE,
    stripeProductId: null,
    stripePriceMonthlyId: null,
    stripePriceYearlyId: null,
    stripePricesSyncedAt: null,
  };
}

export async function getPlatformBillingPlan(
  _client?: SupabaseClient,
): Promise<PlatformBillingPlan> {
  return defaultPlan();
}

export function priceIdForInterval(
  plan: PlatformBillingPlan,
  interval: BillingInterval,
): string | null {
  return interval === "month" ? plan.stripePriceMonthlyId : plan.stripePriceYearlyId;
}

export async function syncPlatformBillingPlanToStripe(
  _service: SupabaseClient,
  _input: {
    monthlyAmountCents: number;
    yearlyDiscountPercent: number;
    updatedBy: string | null;
  },
): Promise<{ ok: true; plan: PlatformBillingPlan } | { ok: false; error: string }> {
  return { ok: false, error: "Not available in Ostrata CRM OS (self-hosted edition)" };
}

export async function ensurePlatformBillingPlanBootstrapped(): Promise<PlatformBillingPlan> {
  return defaultPlan();
}

export async function getFreeSeatPoolSize(
  _client?: SupabaseClient,
): Promise<number> {
  return DEFAULT_FREE_SEAT_POOL_SIZE;
}
