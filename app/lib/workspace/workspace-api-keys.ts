import { createHash, randomBytes } from "node:crypto";

import type { SupabaseClient } from "@supabase/supabase-js";

import { createServiceRoleClient } from "@/lib/supabase/service-role";

const KEY_PREFIX = "osk_";
const KEY_RANDOM_BYTES = 24;
const DISPLAY_PREFIX_LENGTH = 12;

export type WorkspaceApiKeyListItem = {
  id: string;
  name: string;
  keyPrefix: string;
  permissionProfileId: string;
  permissionProfileName: string;
  createdBy: string | null;
  createdByLabel: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
};

export type CreateWorkspaceApiKeyResult =
  | { ok: true; id: string; secret: string; keyPrefix: string }
  | {
      ok: false;
      error: "invalid_name" | "invalid_profile" | "unknown";
      message?: string;
    };

export type RevokeWorkspaceApiKeyResult =
  | { ok: true }
  | { ok: false; error: "not_found" | "already_revoked" | "unknown" };

export function generateApiKeySecret(): string {
  return `${KEY_PREFIX}${randomBytes(KEY_RANDOM_BYTES).toString("base64url")}`;
}

export function hashApiKeySecret(secret: string): string {
  return createHash("sha256").update(secret, "utf8").digest("hex");
}

export function apiKeyDisplayPrefix(secret: string): string {
  return secret.slice(0, DISPLAY_PREFIX_LENGTH);
}

type ApiKeyRow = {
  id: string;
  organization_id: string;
  name: string;
  permission_profile_id: string;
  key_prefix: string;
  key_hash: string;
  created_by: string | null;
  last_used_at: string | null;
  revoked_at: string | null;
  created_at: string;
  permission_profiles?: { name: string } | { name: string }[] | null;
};

function profileNameFromJoin(
  join: ApiKeyRow["permission_profiles"],
): string {
  if (!join) return "—";
  if (Array.isArray(join)) {
    return join[0]?.name ?? "—";
  }
  return join.name;
}

export async function listWorkspaceApiKeysForOrg(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<{ ok: true; rows: WorkspaceApiKeyListItem[] } | { ok: false; error: string }> {
  const { data, error } = await supabase
    .from("workspace_api_keys")
    .select(
      "id, organization_id, name, permission_profile_id, key_prefix, created_by, last_used_at, revoked_at, created_at, permission_profiles ( name )",
    )
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("[workspace-api-keys] list", error);
    return { ok: false, error: error.message };
  }

  const rows = (data ?? []) as ApiKeyRow[];
  const creatorIds = [
    ...new Set(rows.map((row) => row.created_by).filter(Boolean)),
  ] as string[];

  const creatorLabels = new Map<string, string>();
  if (creatorIds.length > 0) {
    const { data: members } = await supabase
      .from("organization_members")
      .select("user_id, first_name, last_name, username")
      .eq("organization_id", organizationId)
      .in("user_id", creatorIds);

    for (const member of members ?? []) {
      const full = [member.first_name, member.last_name].filter(Boolean).join(" ").trim();
      creatorLabels.set(
        member.user_id as string,
        full || (member.username as string | null) || member.user_id as string,
      );
    }
  }

  return {
    ok: true,
    rows: rows.map((row) => ({
      id: row.id,
      name: row.name,
      keyPrefix: `${row.key_prefix}…`,
      permissionProfileId: row.permission_profile_id,
      permissionProfileName: profileNameFromJoin(row.permission_profiles),
      createdBy: row.created_by,
      createdByLabel: row.created_by
        ? creatorLabels.get(row.created_by) ?? row.created_by
        : null,
      lastUsedAt: row.last_used_at,
      revokedAt: row.revoked_at,
      createdAt: row.created_at,
    })),
  };
}

export async function createWorkspaceApiKey(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    name: string;
    permissionProfileId: string;
    createdBy: string;
  },
): Promise<CreateWorkspaceApiKeyResult> {
  const trimmedName = input.name.trim();
  if (!trimmedName || trimmedName.length > 120) {
    return { ok: false, error: "invalid_name" };
  }

  const { data: profile, error: profileError } = await supabase
    .from("permission_profiles")
    .select("id, organization_id")
    .eq("id", input.permissionProfileId)
    .maybeSingle();

  if (profileError) {
    console.error("[workspace-api-keys] profile lookup", profileError);
    return { ok: false, error: "unknown", message: profileError.message };
  }

  if (!profile) {
    return { ok: false, error: "invalid_profile" };
  }

  const orgId = profile.organization_id as string | null;
  if (orgId !== null && orgId !== input.organizationId) {
    return { ok: false, error: "invalid_profile" };
  }

  const secret = generateApiKeySecret();
  const keyPrefix = apiKeyDisplayPrefix(secret);
  const keyHash = hashApiKeySecret(secret);
  const now = new Date().toISOString();

  const service = createServiceRoleClient();
  const { data, error } = await service
    .from("workspace_api_keys")
    .insert({
      organization_id: input.organizationId,
      name: trimmedName,
      permission_profile_id: input.permissionProfileId,
      key_prefix: keyPrefix,
      key_hash: keyHash,
      created_by: input.createdBy,
      created_at: now,
      updated_at: now,
    })
    .select("id")
    .single();

  if (error) {
    console.error("[workspace-api-keys] create", error);
    return { ok: false, error: "unknown", message: error.message };
  }

  if (!data?.id) {
    return { ok: false, error: "unknown" };
  }

  return {
    ok: true,
    id: data.id as string,
    secret,
    keyPrefix,
  };
}

export async function revokeWorkspaceApiKey(
  supabase: SupabaseClient,
  organizationId: string,
  keyId: string,
): Promise<RevokeWorkspaceApiKeyResult> {
  const { data: existing, error: fetchError } = await supabase
    .from("workspace_api_keys")
    .select("id, revoked_at")
    .eq("id", keyId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (fetchError) {
    console.error("[workspace-api-keys] revoke fetch", fetchError);
    return { ok: false, error: "unknown" };
  }

  if (!existing) {
    return { ok: false, error: "not_found" };
  }

  if (existing.revoked_at) {
    return { ok: false, error: "already_revoked" };
  }

  const now = new Date().toISOString();
  const { error } = await supabase
    .from("workspace_api_keys")
    .update({ revoked_at: now, updated_at: now })
    .eq("id", keyId)
    .eq("organization_id", organizationId);

  if (error) {
    console.error("[workspace-api-keys] revoke", error);
    return { ok: false, error: "unknown" };
  }

  return { ok: true };
}

export type ValidatedApiKey = {
  keyId: string;
  organizationId: string;
  permissionProfileId: string;
  keyName: string;
  createdBy: string | null;
};

export async function validateApiKeySecret(
  secret: string,
): Promise<ValidatedApiKey | null> {
  if (secret.startsWith("omk_")) {
    return null;
  }

  if (!secret.startsWith(KEY_PREFIX) || secret.length < 16) {
    return null;
  }

  const keyPrefix = apiKeyDisplayPrefix(secret);
  const keyHash = hashApiKeySecret(secret);
  const service = createServiceRoleClient();

  const { data, error } = await service
    .from("workspace_api_keys")
    .select("id, organization_id, name, permission_profile_id, key_hash, created_by, revoked_at")
    .eq("key_prefix", keyPrefix)
    .is("revoked_at", null)
    .limit(5);

  if (error) {
    console.error("[workspace-api-keys] validate lookup", error);
    return null;
  }

  const row = (data ?? []).find((item) => item.key_hash === keyHash);
  if (!row) {
    return null;
  }

  void service
    .from("workspace_api_keys")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", row.id);

  return {
    keyId: row.id as string,
    organizationId: row.organization_id as string,
    permissionProfileId: row.permission_profile_id as string,
    keyName: row.name as string,
    createdBy: row.created_by as string | null,
  };
}
