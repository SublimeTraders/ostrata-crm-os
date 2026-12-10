import type { SupabaseClient } from "@supabase/supabase-js";

import { createServiceRoleClient } from "@/lib/supabase/service-role";

import {
  isMcpConnectionNameTaken,
  normalizeMcpConnectionName,
} from "@/lib/mcp/connection-names";
import {
  generateMcpKeySecret,
  hashMcpKeySecret,
  isMcpKeySecret,
  isRestApiKeySecret,
  mcpKeyDisplayPrefix,
  MCP_KEY_PREFIX,
} from "@/lib/mcp/key-crypto";
import {
  generateOAuthClientId,
  generateOAuthClientSecret,
  hashOAuthClientSecret,
} from "@/lib/mcp/oauth/credentials";
import { revokeMcpOAuthTokensForConnection } from "@/lib/mcp/oauth/tokens";

export {
  generateMcpKeySecret,
  hashMcpKeySecret,
  isMcpKeySecret,
  isRestApiKeySecret,
  mcpKeyDisplayPrefix,
  MCP_KEY_PREFIX,
} from "@/lib/mcp/key-crypto";

export type MemberMcpConnectionListItem = {
  id: string;
  name: string;
  keyPrefix: string;
  oauthClientId: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
};

export type CreateMemberMcpConnectionResult =
  | {
      ok: true;
      id: string;
      secret: string;
      keyPrefix: string;
      name: string;
      oauthClientId: string;
      oauthClientSecret: string;
    }
  | { ok: false; error: "invalid_name" | "duplicate_name" | "not_member" | "unknown"; message?: string };

export type RevokeMemberMcpConnectionResult =
  | { ok: true }
  | { ok: false; error: "not_found" | "already_revoked" | "unknown" };

type ConnectionRow = {
  id: string;
  organization_id: string;
  user_id: string;
  name: string;
  key_prefix: string;
  key_hash: string;
  last_used_at: string | null;
  revoked_at: string | null;
  created_at: string;
};

export async function listMemberMcpConnectionsForUser(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
): Promise<{ ok: true; rows: MemberMcpConnectionListItem[] } | { ok: false; error: string }> {
  const { data, error } = await supabase
    .from("member_mcp_connections")
    .select("id, name, key_prefix, oauth_client_id, last_used_at, revoked_at, created_at")
    .eq("organization_id", organizationId)
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("[member-mcp] list", error);
    return { ok: false, error: error.message };
  }

  return {
    ok: true,
    rows: (data ?? []).map((row) => ({
      id: row.id as string,
      name: row.name as string,
      keyPrefix: `${row.key_prefix as string}…`,
      oauthClientId: (row.oauth_client_id as string | null) ?? null,
      lastUsedAt: row.last_used_at as string | null,
      revokedAt: row.revoked_at as string | null,
      createdAt: row.created_at as string,
    })),
  };
}

export async function createMemberMcpConnection(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    userId: string;
    name?: string;
  },
): Promise<CreateMemberMcpConnectionResult> {
  const { data: membership, error: membershipError } = await supabase
    .from("organization_members")
    .select("user_id")
    .eq("organization_id", input.organizationId)
    .eq("user_id", input.userId)
    .maybeSingle();

  if (membershipError) {
    console.error("[member-mcp] membership lookup", membershipError);
    return { ok: false, error: "unknown", message: membershipError.message };
  }

  if (!membership) {
    return { ok: false, error: "not_member" };
  }

  const trimmedName = normalizeMcpConnectionName(input.name ?? "");
  if (!trimmedName) {
    return { ok: false, error: "invalid_name" };
  }

  const service = createServiceRoleClient();

  const { data: existingRows, error: existingError } = await service
    .from("member_mcp_connections")
    .select("name, revoked_at")
    .eq("organization_id", input.organizationId)
    .eq("user_id", input.userId);

  if (existingError) {
    console.error("[member-mcp] duplicate name lookup", existingError);
    return { ok: false, error: "unknown", message: existingError.message };
  }

  if (
    isMcpConnectionNameTaken(
      trimmedName,
      (existingRows ?? []).map((row) => ({
        name: row.name as string,
        revokedAt: row.revoked_at as string | null,
      })),
    )
  ) {
    return { ok: false, error: "duplicate_name" };
  }

  const secret = generateMcpKeySecret();
  const keyPrefix = mcpKeyDisplayPrefix(secret);
  const keyHash = hashMcpKeySecret(secret);
  const oauthClientId = generateOAuthClientId();
  const oauthClientSecret = generateOAuthClientSecret();
  const oauthClientSecretHash = hashOAuthClientSecret(oauthClientSecret);
  const now = new Date().toISOString();

  const { data, error } = await service
    .from("member_mcp_connections")
    .insert({
      organization_id: input.organizationId,
      user_id: input.userId,
      name: trimmedName,
      key_prefix: keyPrefix,
      key_hash: keyHash,
      oauth_client_id: oauthClientId,
      oauth_client_secret_hash: oauthClientSecretHash,
      created_at: now,
      updated_at: now,
    })
    .select("id")
    .single();

  if (error) {
    console.error("[member-mcp] create", error);
    if (error.code === "23505") {
      return { ok: false, error: "duplicate_name" };
    }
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
    name: trimmedName,
    oauthClientId,
    oauthClientSecret,
  };
}

export async function revokeMemberMcpConnection(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  connectionId: string,
): Promise<RevokeMemberMcpConnectionResult> {
  const { data: existing, error: fetchError } = await supabase
    .from("member_mcp_connections")
    .select("id, revoked_at")
    .eq("id", connectionId)
    .eq("organization_id", organizationId)
    .eq("user_id", userId)
    .maybeSingle();

  if (fetchError) {
    console.error("[member-mcp] revoke fetch", fetchError);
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
    .from("member_mcp_connections")
    .update({ revoked_at: now, updated_at: now })
    .eq("id", connectionId)
    .eq("organization_id", organizationId)
    .eq("user_id", userId);

  if (error) {
    console.error("[member-mcp] revoke", error);
    return { ok: false, error: "unknown" };
  }

  await revokeMcpOAuthTokensForConnection(connectionId);

  return { ok: true };
}

export type ValidatedMcpConnection = {
  connectionId: string;
  organizationId: string;
  userId: string;
  connectionName: string;
};

export async function validateMcpKeySecret(
  secret: string,
): Promise<ValidatedMcpConnection | null> {
  if (!isMcpKeySecret(secret)) {
    return null;
  }

  const keyPrefix = mcpKeyDisplayPrefix(secret);
  const keyHash = hashMcpKeySecret(secret);
  const service = createServiceRoleClient();

  const { data, error } = await service
    .from("member_mcp_connections")
    .select("id, organization_id, user_id, name, key_hash, revoked_at")
    .eq("key_prefix", keyPrefix)
    .is("revoked_at", null)
    .limit(5);

  if (error) {
    console.error("[member-mcp] validate lookup", error);
    return null;
  }

  const row = (data ?? []).find((item) => item.key_hash === keyHash) as ConnectionRow | undefined;
  if (!row) {
    return null;
  }

  const { data: membership } = await service
    .from("organization_members")
    .select("user_id, permission_profile_id")
    .eq("organization_id", row.organization_id)
    .eq("user_id", row.user_id)
    .maybeSingle();

  if (!membership?.permission_profile_id) {
    return null;
  }

  void service
    .from("member_mcp_connections")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", row.id);

  return {
    connectionId: row.id,
    organizationId: row.organization_id,
    userId: row.user_id,
    connectionName: row.name,
  };
}
