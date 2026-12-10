/**
 * Platform Admin API: Grant plugin (permanent or trial) to a workspace.
 *
 * POST /api/admin/plugins/grant
 * Body: { workspace_id, plugin_id, mode: 'permanent' | 'trial', trial_days?: number, trial_ends_at?: string }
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
import { adminGrantPlugin } from "@/lib/plugins/admin-plugin-grant";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

function mapGrantError(error: string): string {
  switch (error) {
    case "plugin_not_found":
      return "Plugin not found";
    case "no_version":
      return "Plugin has no published version";
    case "org_not_found":
      return "Workspace not found";
    case "stripe_entitlement":
      return "Workspace already has a Stripe subscription for this plugin";
    case "trial_ends_required":
      return "Trial end date is required";
    case "trial_ends_past":
      return "Trial end must be in the future";
    default:
      return "Failed to grant plugin";
  }
}

export async function POST(request: NextRequest) {
  try {
    const isAdmin = await isCurrentUserPlatformAdmin();
    if (!isAdmin) {
      return apiUnauthorized("Platform admin access required");
    }

    const supabaseUser = await createClient();
    const {
      data: { user },
    } = await supabaseUser.auth.getUser();
    if (!user) {
      return apiUnauthorized("Platform admin access required");
    }

    const body = (await request.json()) as {
      workspace_id?: string;
      plugin_id?: string;
      mode?: string;
      trial_days?: number | string;
      trial_ends_at?: string;
    };

    const workspaceId = body.workspace_id?.trim();
    const pluginId = body.plugin_id?.trim();
    const mode = body.mode === "trial" ? "trial" : body.mode === "permanent" ? "permanent" : null;

    if (!workspaceId || !pluginId || !mode) {
      return apiBadRequest("workspace_id, plugin_id, and mode (permanent|trial) are required");
    }

    let trialEndsAt: Date | undefined;
    if (mode === "trial") {
      if (body.trial_ends_at?.trim()) {
        trialEndsAt = new Date(body.trial_ends_at);
      } else if (body.trial_days != null && String(body.trial_days).trim() !== "") {
        const days = Number(body.trial_days);
        if (!Number.isFinite(days) || days < 1) {
          return apiBadRequest("trial_days must be a positive number");
        }
        trialEndsAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
      } else {
        return apiBadRequest("trial mode requires trial_ends_at or trial_days");
      }
    }

    const service = createServiceRoleClient();
    const result = await adminGrantPlugin(service, {
      workspaceId,
      pluginId,
      grantedBy: user.id,
      mode,
      trialEndsAt,
    });

    if (!result.ok) {
      if (result.error === "stripe_entitlement") {
        return apiForbidden(mapGrantError(result.error));
      }
      return apiBadRequest(mapGrantError(result.error));
    }

    return apiJson({
      success: true,
      status: result.status,
      trial_ends_at: result.trialEndsAt,
    });
  } catch (err) {
    console.error("[admin-plugins-grant] Unexpected error:", err);
    return apiInternal("Internal server error");
  }
}
