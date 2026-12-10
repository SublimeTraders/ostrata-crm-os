/**
 * Platform Admin API: Revoke complimentary grant or trial → 7-day grace.
 *
 * POST /api/admin/plugins/revoke
 * Body: { workspace_id, plugin_id }
 */

import { NextRequest } from "next/server";

import { isCurrentUserPlatformAdmin } from "@/lib/admin/require-platform-admin";
import {
  apiBadRequest,
  apiForbidden,
  apiInternal,
  apiJson,
  apiUnauthorized,
} from "@/lib/api/responses";
import { adminRevokePlugin } from "@/lib/plugins/admin-plugin-grant";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

function mapRevokeError(error: string): string {
  switch (error) {
    case "no_entitlement":
      return "No plugin entitlement found";
    case "stripe_entitlement":
      return "Cannot revoke a Stripe-billed subscription from this path";
    case "not_complimentary":
      return "Only active platform grants or trials can be revoked";
    default:
      return "Failed to revoke plugin";
  }
}

export async function POST(request: NextRequest) {
  try {
    const isAdmin = await isCurrentUserPlatformAdmin();
    if (!isAdmin) {
      return apiUnauthorized("Platform admin access required");
    }

    const body = (await request.json()) as {
      workspace_id?: string;
      plugin_id?: string;
    };

    const workspaceId = body.workspace_id?.trim();
    const pluginId = body.plugin_id?.trim();

    if (!workspaceId || !pluginId) {
      return apiBadRequest("workspace_id and plugin_id are required");
    }

    const service = createServiceRoleClient();
    const result = await adminRevokePlugin(service, { workspaceId, pluginId });

    if (!result.ok) {
      if (result.error === "stripe_entitlement") {
        return apiForbidden(mapRevokeError(result.error));
      }
      return apiBadRequest(mapRevokeError(result.error));
    }

    return apiJson({
      success: true,
      grace_ends_at: result.graceEndsAt,
    });
  } catch (err) {
    console.error("[admin-plugins-revoke] Unexpected error:", err);
    return apiInternal("Internal server error");
  }
}
