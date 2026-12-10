/**
 * Ostrata CRM OS stub — plugin Stripe price sync is not available.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export type PluginBillingRow = {
  id: string;
  name: string;
  description: string;
  monthly_amount_cents: number | null;
  stripe_product_id: string | null;
  stripe_price_id: string | null;
  stripe_prices_synced_at: string | null;
};

export type PluginBillingSyncResult =
  | {
      ok: true;
      monthlyAmountCents: number;
      stripeProductId: string;
      stripePriceId: string;
      stripePricesSyncedAt: string;
    }
  | { ok: false; error: string };

export async function syncPluginBillingToStripe(
  _service: SupabaseClient,
  _input: {
    pluginId: string;
    monthlyAmountCents: number;
  },
): Promise<PluginBillingSyncResult> {
  return {
    ok: false,
    error: "Not available in Ostrata CRM OS (self-hosted edition)",
  };
}
