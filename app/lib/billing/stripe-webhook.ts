/**
 * Ostrata CRM OS stub — Stripe webhooks are not processed.
 */
import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";

export async function applySubscriptionToOrganization(
  _supabase: SupabaseClient,
  _subscription: Stripe.Subscription,
): Promise<void> {
  return;
}

export async function handleStripeEvent(
  _supabase: SupabaseClient,
  _event: Stripe.Event,
): Promise<{ handled: boolean }> {
  return { handled: false };
}
