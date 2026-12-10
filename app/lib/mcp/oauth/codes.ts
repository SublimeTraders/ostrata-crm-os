import { randomBytes } from "node:crypto";

import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { hashMcpKeySecret } from "@/lib/mcp/member-connections";
import {
  MCP_OAUTH_AUTH_CODE_PREFIX,
  MCP_OAUTH_AUTH_CODE_TTL_MS,
} from "@/lib/mcp/oauth/constants";

export function generateOAuthAuthorizationCode(): string {
  return `${MCP_OAUTH_AUTH_CODE_PREFIX}${randomBytes(24).toString("base64url")}`;
}

function hashAuthorizationCode(code: string): string {
  return hashMcpKeySecret(code);
}

export async function createOAuthAuthorizationCode(input: {
  connectionId: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  redirectUri: string;
}): Promise<string> {
  const code = generateOAuthAuthorizationCode();
  const codeHash = hashAuthorizationCode(code);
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
    console.error("[mcp-oauth] create code", error);
    throw new Error("Failed to create authorization code.");
  }

  return code;
}

export type ConsumedOAuthCode = {
  connectionId: string;
  redirectUri: string;
  codeChallenge: string;
  codeChallengeMethod: string;
};

export async function consumeOAuthAuthorizationCode(
  code: string,
): Promise<ConsumedOAuthCode | null> {
  if (!code.startsWith(MCP_OAUTH_AUTH_CODE_PREFIX)) {
    return null;
  }

  const codeHash = hashAuthorizationCode(code);
  const service = createServiceRoleClient();
  const now = new Date().toISOString();

  const { data, error } = await service
    .from("member_mcp_oauth_codes")
    .select("id, connection_id, redirect_uri, code_challenge, code_challenge_method, expires_at, used_at")
    .eq("code_hash", codeHash)
    .maybeSingle();

  if (error || !data) {
    if (error) {
      console.error("[mcp-oauth] consume code lookup", error);
    }
    return null;
  }

  if (data.used_at || data.expires_at < now) {
    return null;
  }

  const { error: updateError } = await service
    .from("member_mcp_oauth_codes")
    .update({ used_at: now })
    .eq("id", data.id)
    .is("used_at", null);

  if (updateError) {
    console.error("[mcp-oauth] consume code mark used", updateError);
    return null;
  }

  return {
    connectionId: data.connection_id as string,
    redirectUri: data.redirect_uri as string,
    codeChallenge: data.code_challenge as string,
    codeChallengeMethod: data.code_challenge_method as string,
  };
}
