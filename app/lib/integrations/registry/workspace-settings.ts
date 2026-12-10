import { createServiceRoleClient } from "@/lib/supabase/service-role";

import { REGISTRY_SCHEMA_NOT_READY } from "./errors";

export type WorkspaceRegistrySettings = {
  enabled: boolean;
  updatedBy: string | null;
  updatedAt: string | null;
};

const DEFAULT_SETTINGS: WorkspaceRegistrySettings = {
  enabled: false,
  updatedBy: null,
  updatedAt: null,
};

function formatSupabaseError(error: { code?: string; message?: string; details?: string }): string {
  return [error.code, error.message, error.details].filter(Boolean).join(" — ");
}

/** Missing migration / table not in schema cache — treat as disabled, no noisy log. */
function isRegistrySchemaUnavailable(error: { code?: string; message?: string }): boolean {
  const message = error.message ?? "";
  return (
    error.code === "PGRST205" ||
    error.code === "42P01" ||
    /workspace_registry_settings/i.test(message) ||
    /schema cache/i.test(message)
  );
}

export async function getWorkspaceRegistrySettings(
  organizationId: string,
): Promise<WorkspaceRegistrySettings> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("workspace_registry_settings")
    .select("enabled, updated_by, updated_at")
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (error) {
    if (!isRegistrySchemaUnavailable(error)) {
      console.error("[registry-settings] get", formatSupabaseError(error));
    }
    return DEFAULT_SETTINGS;
  }

  if (!data) {
    return DEFAULT_SETTINGS;
  }

  return {
    enabled: Boolean(data.enabled),
    updatedBy: data.updated_by,
    updatedAt: data.updated_at,
  };
}

export async function setWorkspaceRegistryEnabled(input: {
  organizationId: string;
  enabled: boolean;
  updatedBy: string;
}): Promise<void> {
  const supabase = createServiceRoleClient();
  const now = new Date().toISOString();
  const payload = {
    organization_id: input.organizationId,
    enabled: input.enabled,
    updated_by: input.updatedBy,
    updated_at: now,
  };

  async function upsertSettings() {
    return supabase
      .from("workspace_registry_settings")
      .upsert(payload, { onConflict: "organization_id" });
  }

  let { error } = await upsertSettings();
  if (error && isRegistrySchemaUnavailable(error)) {
    await new Promise((resolve) => setTimeout(resolve, 2_000));
    ({ error } = await upsertSettings());
  }

  if (error) {
    if (isRegistrySchemaUnavailable(error)) {
      throw new Error(REGISTRY_SCHEMA_NOT_READY);
    }
    throw new Error(formatSupabaseError(error));
  }
}

export async function assertRegistryIntegrationEnabled(organizationId: string): Promise<void> {
  const settings = await getWorkspaceRegistrySettings(organizationId);
  if (!settings.enabled) {
    const { registryIntegrationDisabledError } = await import("./errors");
    throw registryIntegrationDisabledError();
  }
}
