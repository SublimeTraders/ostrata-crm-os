/**
 * Platform Admin API: Update plugin (Lot3).
 * Platform admin only.
 *
 * POST /api/admin/plugins/update
 * Body: { plugin_id, status?, monthly_amount_euros? }
 *
 * When monthly_amount_euros is set, syncs Stripe Product/Price (excl. VAT)
 * the same way platform seat pricing does.
 */

import { NextRequest } from "next/server";

import { isCurrentUserPlatformAdmin } from "@/lib/admin/require-platform-admin";
import { apiBadRequest, apiInternal, apiJson, apiUnauthorized } from "@/lib/api/responses";
import { syncPluginBillingToStripe } from "@/lib/plugins/plugin-billing";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export async function POST(request: NextRequest) {
  try {
    const isAdmin = await isCurrentUserPlatformAdmin();
    if (!isAdmin) {
      return apiUnauthorized("Platform admin access required");
    }

    const supabase = createServiceRoleClient();
    const body = await request.json();
    const { plugin_id, status, monthly_amount_euros } = body as {
      plugin_id?: string;
      status?: string;
      monthly_amount_euros?: number | string | null;
    };

    if (!plugin_id) {
      return apiBadRequest("Missing required field: plugin_id");
    }

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (status !== undefined) {
      if (!["draft", "published"].includes(status)) {
        return apiBadRequest("Invalid status. Must be: draft or published");
      }
      updates.status = status;
    }

    const hasPriceUpdate =
      monthly_amount_euros !== undefined &&
      monthly_amount_euros !== null &&
      String(monthly_amount_euros).trim() !== "";

    if (hasPriceUpdate) {
      const euros = Number(monthly_amount_euros);
      if (!Number.isFinite(euros) || euros < 1) {
        return apiBadRequest("Invalid monthly amount");
      }
      const monthlyAmountCents = Math.round(euros * 100);
      const sync = await syncPluginBillingToStripe(supabase, {
        pluginId: plugin_id,
        monthlyAmountCents,
      });
      if (!sync.ok) {
        return apiJson({ error: sync.error }, { status: 400 });
      }

      // Status can still be updated in the same request
      if (status !== undefined) {
        const { error: statusError } = await supabase
          .from("plugins")
          .update({ status, updated_at: new Date().toISOString() })
          .eq("id", plugin_id);
        if (statusError) {
          console.error("[admin-plugins-api] Status update error:", statusError);
          return apiInternal("Failed to update plugin status");
        }
      }

      return apiJson({
        success: true,
        monthly_amount_cents: sync.monthlyAmountCents,
        stripe_product_id: sync.stripeProductId,
        stripe_price_id: sync.stripePriceId,
        stripe_prices_synced_at: sync.stripePricesSyncedAt,
      });
    }

    if (status === undefined) {
      return apiBadRequest("Nothing to update");
    }

    const { error } = await supabase.from("plugins").update(updates).eq("id", plugin_id);

    if (error) {
      console.error("[admin-plugins-api] Update error:", error);
      return apiInternal("Failed to update plugin");
    }

    return apiJson({ success: true });
  } catch (err) {
    console.error("[admin-plugins-api] Unexpected error:", err);
    return apiInternal("Internal server error");
  }
}
