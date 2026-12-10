/**
 * Ostrata CRM OS stub — plugin entitlement always allows; catalog helpers stay real.
 */

import { createClient } from "@/lib/supabase/server";

export interface WorkspacePlugin {
  id: string;
  workspace_id: string;
  plugin_id: string;
  version: string;
  status: "active" | "trialing" | "canceling" | "grace" | "purged";
  config: Record<string, unknown>;
  subscribed_at: string;
  cancel_requested_at: string | null;
  grace_ends_at: string | null;
  purged_at: string | null;
  trial_ends_at?: string | null;
  stripe_subscription_id?: string | null;
  stripe_subscription_item_id?: string | null;
  stripe_price_id?: string | null;
  installed_by: string | null;
  updated_at: string;
}

export interface PluginManifest {
  id: string;
  name: string;
  version: string;
  description: string;
  icon?: string;
  author?: string;
  compatCore?: string | null;
  schemaPacks?: Array<{
    id: string;
    name: string;
    description?: string;
    objects: unknown[];
  }>;
  flags?: string[];
  permissions?: string[];
  migrations?: string[];
}

export interface PluginVersion {
  id: string;
  plugin_id: string;
  version: string;
  manifest: PluginManifest;
  compat_core: string | null;
  is_latest: boolean;
  published_at: string;
}

export interface Plugin {
  id: string;
  name: string;
  description: string;
  icon: string | null;
  status: "draft" | "published";
  stripe_product_id: string | null;
  stripe_price_id?: string | null;
  monthly_amount_cents?: number | null;
  stripe_prices_synced_at?: string | null;
  created_at: string;
  updated_at: string;
}

/** Self-hosted: every plugin is entitled. */
export async function hasPluginEntitlement(
  _workspaceId: string,
  _pluginId: string,
): Promise<boolean> {
  return true;
}

export async function getWorkspacePlugins(
  workspaceId: string,
): Promise<WorkspacePlugin[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("workspace_plugins")
    .select("*")
    .eq("workspace_id", workspaceId)
    .in("status", ["active", "trialing", "grace", "canceling"])
    .order("subscribed_at", { ascending: false });

  if (error) {
    console.error(
      `[plugins] Failed to fetch workspace plugins for ${workspaceId}:`,
      error,
    );
    return [];
  }

  const now = Date.now();
  return ((data || []) as WorkspacePlugin[]).filter((row) => {
    if (row.status !== "trialing") return true;
    if (!row.trial_ends_at) return false;
    return new Date(row.trial_ends_at).getTime() > now;
  });
}

export async function getPlugin(pluginId: string): Promise<Plugin | null> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("plugins")
    .select("*")
    .eq("id", pluginId)
    .maybeSingle();

  if (error) {
    console.error(`[plugins] Failed to fetch plugin ${pluginId}:`, error);
    return null;
  }

  return data as Plugin | null;
}

export async function getPublishedPlugins(): Promise<Plugin[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("plugins")
    .select("*")
    .eq("status", "published")
    .order("name", { ascending: true });

  if (error) {
    console.error("[plugins] Failed to fetch published plugins:", error);
    return [];
  }

  return (data || []) as Plugin[];
}

export async function getLatestPluginVersion(
  pluginId: string,
): Promise<PluginVersion | null> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("plugin_versions")
    .select("*")
    .eq("plugin_id", pluginId)
    .eq("is_latest", true)
    .maybeSingle();

  if (error) {
    console.error(
      `[plugins] Failed to fetch latest version for ${pluginId}:`,
      error,
    );
    return null;
  }

  return data as PluginVersion | null;
}

/**
 * @deprecated Use adminGrantPlugin from admin-plugin-grant.ts
 */
export async function forceEnablePlugin(
  workspaceId: string,
  pluginId: string,
  installedBy: string,
): Promise<boolean> {
  const { adminGrantPlugin } = await import("./admin-plugin-grant");
  const supabase = await createClient();
  const result = await adminGrantPlugin(supabase, {
    workspaceId,
    pluginId,
    grantedBy: installedBy,
    mode: "permanent",
  });
  return result.ok;
}

/** Self-hosted: entitlement always passes. */
export async function requirePluginEntitlement(
  _workspaceId: string,
  _pluginId: string,
): Promise<void> {
  return;
}
