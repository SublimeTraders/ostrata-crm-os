/**
 * Ostrata CRM OS stub — Stripe webhooks are not processed.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { StripeSubscription, StripeEvent } from "@/lib/billing/stripe-types-stub";

export async function applySubscriptionToOrganization(
  _supabase: SupabaseClient,
  _subscription: StripeSubscription,
): Promise<void> {
  return;
}

export async function handleStripeEvent(
  _supabase: SupabaseClient,
  _event: StripeEvent,
): Promise<{ handled: boolean }> {
  return { handled: false };
}
