/**
 * Ostrata CRM OS stub — plugin Stripe subscriptions are not available.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type Stripe from "stripe";

export const PLUGIN_GRACE_PERIOD_DAYS = 7;

export type PluginSubscriptionError =
  | "stripe_not_configured"
  | "plugin_not_found"
  | "no_stripe_price"
  | "already_subscribed"
  | "no_subscription"
  | "not_authorized"
  | "org_not_found"
  | "payment_failed"
  | "unknown";

export type SubscribeToPluginResult =
  | {
      ok: true;
      mode: "subscribed";
      subscriptionId: string;
      subscriptionItemId: string;
    }
  | {
      ok: true;
      mode: "checkout";
      clientSecret: string;
      sessionId: string;
      email: string | null;
    }
  | { ok: false; error: PluginSubscriptionError };

const UNAVAILABLE = "Not available in Ostrata CRM OS (self-hosted edition)";

export async function enterPluginGrace(
  _supabase: SupabaseClient,
  _input: {
    workspacePluginId: string;
    workspaceId: string;
    pluginId: string;
    now?: Date;
  },
): Promise<{ graceEndsAt: Date }> {
  throw new Error(UNAVAILABLE);
}

export async function subscribeToPlugin(
  _supabase: SupabaseClient,
  _input: {
    workspaceId: string;
    pluginId: string;
    subscribedBy: string;
    returnUrl: string;
    locale?: "en" | "fr";
    customerEmail?: string | null;
  },
): Promise<SubscribeToPluginResult> {
  return { ok: false, error: "stripe_not_configured" };
}

export async function finalizePluginCheckoutSession(
  _supabase: SupabaseClient,
  _input: {
    workspaceId: string;
    sessionId: string;
  },
): Promise<
  | { ok: true; pluginId: string }
  | {
      ok: false;
      error:
        | PluginSubscriptionError
        | "invalid_session"
        | "session_mismatch"
        | "subscription_pending";
    }
> {
  return { ok: false, error: "stripe_not_configured" };
}

export async function cancelPluginSubscription(
  _supabase: SupabaseClient,
  _input: {
    workspaceId: string;
    pluginId: string;
    canceledBy: string;
  },
): Promise<{ ok: true } | { ok: false; error: PluginSubscriptionError }> {
  return { ok: false, error: "stripe_not_configured" };
}

export async function applyPluginSubscription(
  _supabase: SupabaseClient,
  _subscription:
    | Stripe.Subscription
    | {
        id: string;
        status: string;
        items?: {
          data: Array<{
            id: string;
            price?: string | { id?: string } | null;
          }>;
        };
        metadata?: {
          organization_id?: string;
          plugin_id?: string;
          plugin_version?: string;
          subscribed_by?: string;
        };
      },
): Promise<void> {
  return;
}
