/**
 * Ostrata CRM OS stub — Stripe is not available in the self-hosted edition.
 */
import type Stripe from "stripe";

const UNAVAILABLE = "Not available in Ostrata CRM OS (self-hosted edition)";

export function getStripeSecretKey(): string | null {
  return null;
}

export function getStripePublishableKey(): string | null {
  return null;
}

export function getStripeWebhookSecret(): string | null {
  return null;
}

export function getStripe(): Stripe {
  throw new Error(UNAVAILABLE);
}

export function isStripeConfigured(): boolean {
  return false;
}
