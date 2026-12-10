import { createServiceRoleClient } from "@/lib/supabase/service-role";

import { hashOAuthClientSecret, isOAuthClientId } from "@/lib/mcp/oauth/credentials";

export type ValidatedMcpOAuthClient = {
  connectionId: string;
  organizationId: string;
  userId: string;
  connectionName: string;
  oauthClientId: string;
};

type ConnectionOAuthRow = {
  id: string;
  organization_id: string;
  user_id: string;
  name: string;
  oauth_client_id: string | null;
  oauth_client_secret_hash: string | null;
  revoked_at: string | null;
};

export async function lookupMcpOAuthClientByClientId(
  clientId: string,
): Promise<ValidatedMcpOAuthClient | null> {
  if (!isOAuthClientId(clientId)) {
    return null;
  }

  const service = createServiceRoleClient();
  const { data, error } = await service
    .from("member_mcp_connections")
    .select(
      "id, organization_id, user_id, name, oauth_client_id, oauth_client_secret_hash, revoked_at",
    )
    .eq("oauth_client_id", clientId)
    .maybeSingle();

  if (error || !data) {
    if (error) {
      console.error("[mcp-oauth] client lookup", error);
    }
    return null;
  }

  const row = data as ConnectionOAuthRow;
  if (row.revoked_at || !row.oauth_client_id || !row.oauth_client_secret_hash) {
    return null;
  }

  return {
    connectionId: row.id,
    organizationId: row.organization_id,
    userId: row.user_id,
    connectionName: row.name,
    oauthClientId: row.oauth_client_id,
  };
}

export async function validateMcpOAuthClientSecret(
  clientId: string,
  clientSecret: string,
): Promise<ValidatedMcpOAuthClient | null> {
  const client = await lookupMcpOAuthClientByClientId(clientId);
  if (!client) {
    return null;
  }

  const service = createServiceRoleClient();
  const { data, error } = await service
    .from("member_mcp_connections")
    .select("oauth_client_secret_hash")
    .eq("oauth_client_id", clientId)
    .maybeSingle();

  if (error || !data?.oauth_client_secret_hash) {
    return null;
  }

  const secretHash = hashOAuthClientSecret(clientSecret);
  if (secretHash !== data.oauth_client_secret_hash) {
    return null;
  }

  return client;
}

export async function assertOAuthClientOwnedByUser(
  clientId: string,
  userId: string,
): Promise<ValidatedMcpOAuthClient | null> {
  const client = await lookupMcpOAuthClientByClientId(clientId);
  if (!client || client.userId !== userId) {
    return null;
  }
  return client;
}
