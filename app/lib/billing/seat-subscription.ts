/**
 * Ostrata CRM OS stub — seat Stripe subscriptions are not available.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { StripeSubscription, StripeSubscriptionStatus } from "@/lib/billing/stripe-types-stub";

import type { OrgBillingStatus } from "@/lib/billing/organization-billing";
import type { BillingInterval } from "@/lib/billing/pricing";

export type SeatSubscriptionError =
  | "stripe_not_configured"
  | "org_not_found"
  | "no_price"
  | "already_subscribed"
  | "invalid_quantity"
  | "cannot_reduce_below_consumed"
  | "no_subscription"
  | "payment_failed"
  | "invalid_promo"
  | "unknown";

const UNAVAILABLE = "Not available in Ostrata CRM OS (self-hosted edition)";

export async function ensureStripeCustomer(
  _supabase: SupabaseClient,
  _organizationId: string,
  _email: string | null,
): Promise<string> {
  throw new Error(UNAVAILABLE);
}

export async function createSeatCheckoutSession(
  _supabase: SupabaseClient,
  _input: {
    organizationId: string;
    quantity: number;
    interval: BillingInterval;
    customerEmail: string | null;
    returnUrl: string;
    withTrial: boolean;
    promotionCode?: string | null;
    checkoutVariant?: "full" | "slim_trial";
    locale?: "en" | "fr";
  },
): Promise<
  | { ok: true; clientSecret: string; sessionId: string }
  | { ok: false; error: SeatSubscriptionError }
> {
  return { ok: false, error: "stripe_not_configured" };
}

export async function createPaymentMethodUpdateSession(
  _supabase: SupabaseClient,
  _input: { organizationId: string; returnUrl: string },
): Promise<
  | { ok: true; clientSecret: string; sessionId: string }
  | { ok: false; error: SeatSubscriptionError }
> {
  return { ok: false, error: "stripe_not_configured" };
}

export async function updateSeatQuantity(
  _supabase: SupabaseClient,
  _input: { organizationId: string; quantity: number },
): Promise<{ ok: true } | { ok: false; error: SeatSubscriptionError }> {
  return { ok: false, error: "stripe_not_configured" };
}

export async function cancelSeatSubscription(
  _supabase: SupabaseClient,
  _organizationId: string,
  _atPeriodEnd = true,
): Promise<{ ok: true } | { ok: false; error: SeatSubscriptionError }> {
  return { ok: false, error: "stripe_not_configured" };
}

export async function resumeSeatSubscription(
  _supabase: SupabaseClient,
  _organizationId: string,
): Promise<{ ok: true } | { ok: false; error: SeatSubscriptionError }> {
  return { ok: false, error: "stripe_not_configured" };
}

export function mapStripeSubscriptionStatus(
  status: StripeSubscriptionStatus | string,
): OrgBillingStatus {
  switch (status) {
    case "trialing":
      return "trialing";
    case "active":
      return "active";
    case "past_due":
      return "past_due";
    case "unpaid":
      return "unpaid";
    case "canceled":
      return "canceled";
    case "incomplete":
      return "incomplete";
    case "incomplete_expired":
      return "incomplete_expired";
    case "paused":
      return "paused";
    default:
      return null;
  }
}

export function subscriptionInterval(
  subscription: StripeSubscription,
): BillingInterval | null {
  const price = subscription.items.data[0]?.price;
  if (!price || typeof price === "string") {
    return null;
  }
  const interval = price.recurring?.interval;
  if (interval === "month" || interval === "year") {
    return interval;
  }
  return null;
}

export function subscriptionQuantity(subscription: StripeSubscription): number {
  return subscription.items.data[0]?.quantity ?? 1;
}

export async function organizationHasPaymentMethod(
  _organizationId: string,
  _state: {
    stripeCustomerId: string | null;
    stripeSubscriptionId: string | null;
  } | null,
): Promise<boolean> {
  return false;
}
