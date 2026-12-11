/**
 * Ostrata CRM OS stub — Stripe is not available in the self-hosted edition.
 */

export function getStripeSecretKey(): string | null {
  return null;
}

export function getStripePublishableKey(): string | null {
  return null;
}

export function getStripeWebhookSecret(): string | null {
  return null;
}

export function isStripeConfigured(): boolean {
  return false;
}
