import { randomBytes } from "node:crypto";

import { createServiceRoleClient } from "@/lib/supabase/service-role";

import { hashMcpKeySecret } from "@/lib/mcp/member-connections";
import {
  MCP_OAUTH_ACCESS_TOKEN_PREFIX,
  MCP_OAUTH_AUTH_CODE_PREFIX,
  MCP_OAUTH_AUTH_CODE_TTL_MS,
  MCP_OAUTH_ACCESS_TOKEN_TTL_MS,
  MCP_OAUTH_REFRESH_TOKEN_PREFIX,
  MCP_OAUTH_REFRESH_TOKEN_TTL_MS,
} from "@/lib/mcp/oauth/constants";
import { verifyPkceChallenge } from "@/lib/mcp/oauth/pkce";
import type { ValidatedMcpOAuthClient } from "@/lib/mcp/oauth/clients";

function generateAuthCodeValue(): string {
  return `${MCP_OAUTH_AUTH_CODE_PREFIX}${randomBytes(24).toString("base64url")}`;
}

function generateAccessTokenValue(): string {
  return `${MCP_OAUTH_ACCESS_TOKEN_PREFIX}${randomBytes(24).toString("base64url")}`;
}

function generateRefreshTokenValue(): string {
  return `${MCP_OAUTH_REFRESH_TOKEN_PREFIX}${randomBytes(24).toString("base64url")}`;
}

export async function createMcpOAuthAuthorizationCode(input: {
  connectionId: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  redirectUri: string;
}): Promise<string> {
  const code = generateAuthCodeValue();
  const codeHash = hashMcpKeySecret(code);
  const expiresAt = new Date(Date.now() + MCP_OAUTH_AUTH_CODE_TTL_MS).toISOString();

  const service = createServiceRoleClient();
  const { error } = await service.from("member_mcp_oauth_codes").insert({
    connection_id: input.connectionId,
    code_hash: codeHash,
    code_challenge: input.codeChallenge,
    code_challenge_method: input.codeChallengeMethod,
    redirect_uri: input.redirectUri,
    expires_at: expiresAt,
  });

  if (error) {
    console.error("[mcp-oauth] create auth code", error);
    throw new Error("Failed to create authorization code.");
  }

  return code;
}

export async function consumeMcpOAuthAuthorizationCode(input: {
  code: string;
  client: ValidatedMcpOAuthClient;
  redirectUri: string;
  codeVerifier: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const codeHash = hashMcpKeySecret(input.code);
  const service = createServiceRoleClient();

  const { data, error } = await service
    .from("member_mcp_oauth_codes")
    .select("id, connection_id, code_challenge, code_challenge_method, redirect_uri, expires_at, used_at")
    .eq("code_hash", codeHash)
    .maybeSingle();

  if (error || !data) {
    return { ok: false, error: "invalid_grant" };
  }

  if (data.connection_id !== input.client.connectionId) {
    return { ok: false, error: "invalid_grant" };
  }

  if (data.used_at) {
    return { ok: false, error: "invalid_grant" };
  }

  if (new Date(data.expires_at as string).getTime() < Date.now()) {
    return { ok: false, error: "invalid_grant" };
  }

  if (data.redirect_uri !== input.redirectUri) {
    return { ok: false, error: "invalid_grant" };
  }

  if (
    !verifyPkceChallenge(
      input.codeVerifier,
      data.code_challenge as string,
      data.code_challenge_method as string,
    )
  ) {
    return { ok: false, error: "invalid_grant" };
  }

  const { error: markUsedError } = await service
    .from("member_mcp_oauth_codes")
    .update({ used_at: new Date().toISOString() })
    .eq("id", data.id as string)
    .is("used_at", null);

  if (markUsedError) {
    return { ok: false, error: "invalid_grant" };
  }

  return { ok: true };
}

export type McpOAuthTokenBundle = {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  tokenType: "Bearer";
  scope: string;
};

export async function issueMcpOAuthTokens(
  connectionId: string,
): Promise<McpOAuthTokenBundle> {
  const accessToken = generateAccessTokenValue();
  const refreshToken = generateRefreshTokenValue();
  const now = new Date();
  const accessExpiresAt = new Date(now.getTime() + MCP_OAUTH_ACCESS_TOKEN_TTL_MS).toISOString();
  const refreshExpiresAt = new Date(now.getTime() + MCP_OAUTH_REFRESH_TOKEN_TTL_MS).toISOString();

  const service = createServiceRoleClient();
  const { error } = await service.from("member_mcp_oauth_tokens").insert({
    connection_id: connectionId,
    access_token_hash: hashMcpKeySecret(accessToken),
    refresh_token_hash: hashMcpKeySecret(refreshToken),
    access_expires_at: accessExpiresAt,
    refresh_expires_at: refreshExpiresAt,
    updated_at: now.toISOString(),
  });

  if (error) {
    console.error("[mcp-oauth] issue tokens", error);
    throw new Error("Failed to issue tokens.");
  }

  return {
    accessToken,
    refreshToken,
    expiresIn: Math.floor(MCP_OAUTH_ACCESS_TOKEN_TTL_MS / 1000),
    tokenType: "Bearer",
    scope: "mcp",
  };
}

export async function refreshMcpOAuthTokens(input: {
  refreshToken: string;
  client: ValidatedMcpOAuthClient;
}): Promise<McpOAuthTokenBundle | null> {
  const refreshHash = hashMcpKeySecret(input.refreshToken);
  const service = createServiceRoleClient();

  const { data, error } = await service
    .from("member_mcp_oauth_tokens")
    .select("id, connection_id, refresh_expires_at, revoked_at")
    .eq("refresh_token_hash", refreshHash)
    .maybeSingle();

  if (error || !data || data.connection_id !== input.client.connectionId) {
    return null;
  }

  if (data.revoked_at) {
    return null;
  }

  if (data.refresh_expires_at && new Date(data.refresh_expires_at as string).getTime() < Date.now()) {
    return null;
  }

  await service
    .from("member_mcp_oauth_tokens")
    .update({ revoked_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("id", data.id as string);

  return issueMcpOAuthTokens(input.client.connectionId);
}

export async function revokeMcpOAuthTokensForConnection(connectionId: string): Promise<void> {
  const service = createServiceRoleClient();
  const now = new Date().toISOString();
  await service
    .from("member_mcp_oauth_tokens")
    .update({ revoked_at: now, updated_at: now })
    .eq("connection_id", connectionId)
    .is("revoked_at", null);
}
