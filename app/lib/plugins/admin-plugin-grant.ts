/**
 * Platform-admin complimentary plugin grants and trials.
 * No Stripe; trials expire into the same 7-day grace window as cancel.
 */

import type { SupabaseClient } from "@supabase/supabase-js";

import {
  applyPluginSchema,
  undeletePluginSchema,
} from "@/lib/plugins/plugin-schema-lifecycle";
import { enterPluginGrace } from "@/lib/plugins/plugin-subscription";
import type { PluginManifest } from "@/lib/plugins/workspace-plugin-entitlement";

export type AdminPluginGrantMode = "permanent" | "trial";

export type AdminPluginGrantError =
  | "plugin_not_found"
  | "no_version"
  | "org_not_found"
  | "stripe_entitlement"
  | "trial_ends_required"
  | "trial_ends_past"
  | "not_complimentary"
  | "no_entitlement"
  | "unknown";

export type AdminGrantResult =
  | { ok: true; status: "active" | "trialing"; trialEndsAt: string | null }
  | { ok: false; error: AdminPluginGrantError };

export type AdminRevokeResult =
  | { ok: true; graceEndsAt: string }
  | { ok: false; error: AdminPluginGrantError };

function isStripeBacked(row: {
  stripe_subscription_id?: string | null;
  status?: string | null;
}): boolean {
  return Boolean(row.stripe_subscription_id?.trim());
}

/**
 * Grant a plugin permanently or start/extend an admin trial.
 */
export async function adminGrantPlugin(
  supabase: SupabaseClient,
  input: {
    workspaceId: string;
    pluginId: string;
    grantedBy: string;
    mode: AdminPluginGrantMode;
    /** Absolute trial end (required for mode=trial). */
    trialEndsAt?: Date | string | null;
  },
): Promise<AdminGrantResult> {
  try {
    const { data: plugin, error: pluginError } = await supabase
      .from("plugins")
      .select("id")
      .eq("id", input.pluginId)
      .maybeSingle();

    if (pluginError || !plugin) {
      return { ok: false, error: "plugin_not_found" };
    }

    const { data: latestVersion, error: versionError } = await supabase
      .from("plugin_versions")
      .select("version, manifest")
      .eq("plugin_id", input.pluginId)
      .eq("is_latest", true)
      .maybeSingle();

    if (versionError || !latestVersion) {
      return { ok: false, error: "no_version" };
    }

    const { data: org, error: orgError } = await supabase
      .from("organizations")
      .select("id")
      .eq("id", input.workspaceId)
      .maybeSingle();

    if (orgError || !org) {
      return { ok: false, error: "org_not_found" };
    }

    const { data: existing } = await supabase
      .from("workspace_plugins")
      .select("id, status, stripe_subscription_id")
      .eq("workspace_id", input.workspaceId)
      .eq("plugin_id", input.pluginId)
      .maybeSingle();

    if (existing && isStripeBacked(existing) && existing.status === "active") {
      return { ok: false, error: "stripe_entitlement" };
    }

    let trialEndsAtIso: string | null = null;
    let status: "active" | "trialing" = "active";

    if (input.mode === "trial") {
      if (!input.trialEndsAt) {
        return { ok: false, error: "trial_ends_required" };
      }
      const trialEndsAt =
        input.trialEndsAt instanceof Date
          ? input.trialEndsAt
          : new Date(input.trialEndsAt);
      if (Number.isNaN(trialEndsAt.getTime())) {
        return { ok: false, error: "trial_ends_required" };
      }
      if (trialEndsAt.getTime() <= Date.now()) {
        return { ok: false, error: "trial_ends_past" };
      }
      trialEndsAtIso = trialEndsAt.toISOString();
      status = "trialing";
    }

    const previousStatus = (existing?.status as string | null) || null;
    const now = new Date().toISOString();

    const { error: upsertError } = await supabase.from("workspace_plugins").upsert(
      {
        workspace_id: input.workspaceId,
        plugin_id: input.pluginId,
        version: latestVersion.version as string,
        status,
        trial_ends_at: trialEndsAtIso,
        stripe_subscription_id: null,
        stripe_subscription_item_id: null,
        stripe_price_id: null,
        subscribed_at: now,
        installed_by: input.grantedBy,
        updated_at: now,
        cancel_requested_at: null,
        grace_ends_at: null,
        purged_at: null,
      },
      { onConflict: "workspace_id,plugin_id" },
    );

    if (upsertError) {
      console.error("[admin-plugin-grant] upsert failed:", upsertError);
      return { ok: false, error: "unknown" };
    }

    try {
      if (previousStatus === "grace") {
        await undeletePluginSchema(supabase, input.workspaceId, input.pluginId);
      } else if (previousStatus !== "active" && previousStatus !== "trialing") {
        await applyPluginSchema(
          supabase,
          input.workspaceId,
          input.pluginId,
          latestVersion.manifest as PluginManifest,
        );
      }
    } catch (schemaErr) {
      console.error(
        `[admin-plugin-grant] schema apply failed for ${input.pluginId}:`,
        schemaErr,
      );
    }

    console.log(
      `[admin-plugin-grant] ${status} ${input.pluginId} for ${input.workspaceId}` +
        (trialEndsAtIso ? ` until ${trialEndsAtIso}` : ""),
    );

    return { ok: true, status, trialEndsAt: trialEndsAtIso };
  } catch (err) {
    console.error("[admin-plugin-grant] unexpected error:", err);
    return { ok: false, error: "unknown" };
  }
}

/**
 * Revoke a complimentary grant or active trial → 7-day grace (same as cancel).
 */
export async function adminRevokePlugin(
  supabase: SupabaseClient,
  input: {
    workspaceId: string;
    pluginId: string;
  },
): Promise<AdminRevokeResult> {
  try {
    const { data: row, error: fetchError } = await supabase
      .from("workspace_plugins")
      .select("id, status, stripe_subscription_id")
      .eq("workspace_id", input.workspaceId)
      .eq("plugin_id", input.pluginId)
      .maybeSingle();

    if (fetchError || !row) {
      return { ok: false, error: "no_entitlement" };
    }

    if (isStripeBacked(row)) {
      return { ok: false, error: "stripe_entitlement" };
    }

    if (row.status !== "active" && row.status !== "trialing") {
      return { ok: false, error: "not_complimentary" };
    }

    const { graceEndsAt } = await enterPluginGrace(supabase, {
      workspacePluginId: row.id as string,
      workspaceId: input.workspaceId,
      pluginId: input.pluginId,
    });

    return { ok: true, graceEndsAt: graceEndsAt.toISOString() };
  } catch (err) {
    console.error("[admin-plugin-grant] revoke error:", err);
    return { ok: false, error: "unknown" };
  }
}

/**
 * Move expired admin trials into grace (same path as cancel).
 * Optionally scope to one workspace (e.g. on workspace page load).
 */
export async function expirePluginTrials(
  supabase: SupabaseClient,
  now: Date = new Date(),
  workspaceId?: string,
): Promise<{ processed: number; expired: number; errors: number }> {
  const result = { processed: 0, expired: 0, errors: 0 };

  let query = supabase
    .from("workspace_plugins")
    .select("id, workspace_id, plugin_id, trial_ends_at")
    .eq("status", "trialing")
    .not("trial_ends_at", "is", null);

  if (workspaceId) {
    query = query.eq("workspace_id", workspaceId);
  }

  const { data: rows, error } = await query.lte(
    "trial_ends_at",
    now.toISOString(),
  );

  if (error) {
    console.error("[admin-plugin-grant] expirePluginTrials fetch failed:", error);
    return { ...result, errors: 1 };
  }

  for (const row of rows ?? []) {
    result.processed++;
    try {
      await enterPluginGrace(supabase, {
        workspacePluginId: row.id as string,
        workspaceId: row.workspace_id as string,
        pluginId: row.plugin_id as string,
        now,
      });
      result.expired++;
      console.log(
        `[admin-plugin-grant] Expired trial ${row.plugin_id} for ${row.workspace_id} → grace`,
      );
    } catch (err) {
      console.error(
        `[admin-plugin-grant] Failed to expire trial ${row.plugin_id}:`,
        err,
      );
      result.errors++;
    }
  }

  return result;
}
