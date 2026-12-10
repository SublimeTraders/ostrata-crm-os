/**
 * Ostrata CRM OS stub — Stripe discount codes are not available.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import type { BillingInterval, DiscountYearlyMode } from "@/lib/billing/pricing";

export type DiscountDuration = "once" | "forever" | "repeating";
export type DiscountEligibility = "new" | "existing" | "both";
export type DiscountRedemptionSource = "checkout" | "dashboard_apply";
export type { DiscountYearlyMode };

export type DiscountCodeRow = {
  id: string;
  code: string;
  percentOff: number;
  duration: DiscountDuration;
  durationInMonths: number | null;
  eligibility: DiscountEligibility;
  yearlyMode: DiscountYearlyMode;
  yearlyDiscountPercent: number | null;
  active: boolean;
  startsAt: string | null;
  endsAt: string | null;
  maxRedemptions: number | null;
  internalNote: string | null;
  stripeCouponId: string;
  stripePromotionCodeId: string;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
};

export type DiscountCodeListItem = DiscountCodeRow & {
  redemptionCount: number;
  createdByLabel: string | null;
};

export type ValidateDiscountCodeError =
  | "not_found"
  | "inactive"
  | "not_started"
  | "expired"
  | "max_redemptions"
  | "eligibility_new_only"
  | "eligibility_existing_only"
  | "stripe_not_configured"
  | "unknown";

export {
  isValidDiscountCodeFormat,
  normalizeDiscountCode,
} from "@/lib/billing/discount-code-format";

export type CreateDiscountCodeInput = {
  code: string;
  percentOff: number;
  duration: DiscountDuration;
  durationInMonths: number | null;
  eligibility: DiscountEligibility;
  yearlyMode: DiscountYearlyMode;
  yearlyDiscountPercent: number | null;
  active?: boolean;
  startsAt: string | null;
  endsAt: string | null;
  maxRedemptions: number | null;
  internalNote: string | null;
  createdBy: string | null;
};

export type UpdateDiscountCodeInput = {
  id: string;
  code: string;
  percentOff: number;
  duration: DiscountDuration;
  durationInMonths: number | null;
  eligibility: DiscountEligibility;
  yearlyMode: DiscountYearlyMode;
  yearlyDiscountPercent: number | null;
  active: boolean;
  startsAt: string | null;
  endsAt: string | null;
  maxRedemptions: number | null;
  internalNote: string | null;
};

const UNAVAILABLE = "Not available in Ostrata CRM OS (self-hosted edition)";

export async function getDiscountCodeByCode(
  _supabase: SupabaseClient,
  _code: string,
): Promise<DiscountCodeRow | null> {
  return null;
}

export async function getDiscountCodeById(
  _supabase: SupabaseClient,
  _id: string,
): Promise<DiscountCodeRow | null> {
  return null;
}

export async function listDiscountCodes(
  _supabase: SupabaseClient,
): Promise<DiscountCodeListItem[]> {
  return [];
}

export async function createDiscountCode(
  _supabase: SupabaseClient,
  _input: CreateDiscountCodeInput,
): Promise<{ ok: true; code: DiscountCodeRow } | { ok: false; error: string }> {
  throw new Error(UNAVAILABLE);
}

export async function updateDiscountCode(
  _supabase: SupabaseClient,
  _input: UpdateDiscountCodeInput,
): Promise<{ ok: true; code: DiscountCodeRow } | { ok: false; error: string }> {
  throw new Error(UNAVAILABLE);
}

export async function deleteDiscountCode(
  _supabase: SupabaseClient,
  _id: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  throw new Error(UNAVAILABLE);
}

export async function validateDiscountCodeForPricingPreview(
  _supabase: SupabaseClient,
  _input: {
    code: string;
    organizationId?: string | null;
  },
): Promise<
  | { ok: true; code: DiscountCodeRow; percentOff: number }
  | { ok: false; error: ValidateDiscountCodeError }
> {
  return { ok: false, error: "stripe_not_configured" };
}

export async function validateDiscountCodeForApply(
  _supabase: SupabaseClient,
  _input: {
    code: string;
    interval: BillingInterval;
    organizationId: string | null;
    forExistingSubscription?: boolean;
  },
): Promise<
  | {
      ok: true;
      code: DiscountCodeRow;
      percentOff: number;
      stripePromotionCodeId: string;
    }
  | { ok: false; error: ValidateDiscountCodeError }
> {
  return { ok: false, error: "stripe_not_configured" };
}

export async function recordDiscountCodeRedemption(
  _supabase: SupabaseClient,
  _input: {
    discountCodeId: string;
    organizationId: string;
    redeemedBy: string | null;
    source: DiscountRedemptionSource;
    stripePromotionCodeId: string | null;
    stripeSubscriptionId: string | null;
  },
): Promise<void> {
  return;
}

export async function listOrganizationDiscountRedemptions(
  _supabase: SupabaseClient,
  _organizationId: string,
): Promise<
  Array<{
    id: string;
    code: string;
    percentOff: number;
    duration: DiscountDuration;
    redeemedAt: string;
    source: DiscountRedemptionSource;
  }>
> {
  return [];
}

export async function getCurrentSubscriptionDiscount(
  _organizationId: string,
  _stripeSubscriptionId: string | null,
): Promise<{
  code: string | null;
  percentOff: number | null;
  duration: string | null;
} | null> {
  return null;
}

export async function applyDiscountCodeToSubscription(
  _supabase: SupabaseClient,
  _input: {
    organizationId: string;
    code: string;
    redeemedBy: string | null;
  },
): Promise<
  | {
      ok: true;
      percentOff: number;
      yearlyMode: DiscountYearlyMode;
      yearlyDiscountPercent: number | null;
    }
  | { ok: false; error: ValidateDiscountCodeError | "no_subscription" }
> {
  return { ok: false, error: "stripe_not_configured" };
}
