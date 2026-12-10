import { createServiceRoleClient } from "@/lib/supabase/service-role";

import { hashMcpKeySecret } from "@/lib/mcp/member-connections";
import type { ValidatedMcpConnection } from "@/lib/mcp/member-connections";
import {
  MCP_OAUTH_ACCESS_TOKEN_PREFIX,
  MCP_OAUTH_REFRESH_TOKEN_PREFIX,
} from "@/lib/mcp/oauth/constants";

export function isMcpOAuthAccessToken(token: string): boolean {
  return token.startsWith(MCP_OAUTH_ACCESS_TOKEN_PREFIX) && token.length >= 16;
}

export function isMcpOAuthRefreshToken(token: string): boolean {
  return token.startsWith(MCP_OAUTH_REFRESH_TOKEN_PREFIX) && token.length >= 16;
}

export async function validateMcpOAuthAccessToken(
  token: string,
): Promise<ValidatedMcpConnection | null> {
  if (!isMcpOAuthAccessToken(token)) {
    return null;
  }

  const accessHash = hashMcpKeySecret(token);
  const service = createServiceRoleClient();

  const { data: tokenRow, error: tokenError } = await service
    .from("member_mcp_oauth_tokens")
    .select("connection_id, access_expires_at, revoked_at")
    .eq("access_token_hash", accessHash)
    .maybeSingle();

  if (tokenError || !tokenRow || tokenRow.revoked_at) {
    return null;
  }

  if (new Date(tokenRow.access_expires_at as string).getTime() < Date.now()) {
    return null;
  }

  const { data: connection, error: connectionError } = await service
    .from("member_mcp_connections")
    .select("id, organization_id, user_id, name, revoked_at")
    .eq("id", tokenRow.connection_id as string)
    .maybeSingle();

  if (connectionError || !connection || connection.revoked_at) {
    return null;
  }

  const { data: membership } = await service
    .from("organization_members")
    .select("user_id, permission_profile_id")
    .eq("organization_id", connection.organization_id as string)
    .eq("user_id", connection.user_id as string)
    .maybeSingle();

  if (!membership?.permission_profile_id) {
    return null;
  }

  void service
    .from("member_mcp_connections")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", connection.id as string);

  return {
    connectionId: connection.id as string,
    organizationId: connection.organization_id as string,
    userId: connection.user_id as string,
    connectionName: connection.name as string,
  };
}
