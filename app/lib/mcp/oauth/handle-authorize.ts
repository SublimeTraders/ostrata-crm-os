import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
import {
  assertOAuthClientOwnedByUser,
  lookupMcpOAuthClientByClientId,
} from "@/lib/mcp/oauth/clients";
import { MCP_OAUTH_ALLOWED_REDIRECT_URIS } from "@/lib/mcp/oauth/constants";
import { createMcpOAuthAuthorizationCode } from "@/lib/mcp/oauth/tokens";
import { resolveRequestOrigin } from "@/lib/mcp/oauth/urls";

function oauthError(description: string, status = 400): Response {
  return new Response(description, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

function isAllowedRedirectUri(redirectUri: string): boolean {
  return (MCP_OAUTH_ALLOWED_REDIRECT_URIS as readonly string[]).includes(redirectUri);
}

export async function handleMcpOAuthAuthorize(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const origin = resolveRequestOrigin(request);

  const responseType = url.searchParams.get("response_type");
  const clientId = url.searchParams.get("client_id");
  const redirectUri = url.searchParams.get("redirect_uri");
  const state = url.searchParams.get("state");
  const codeChallenge = url.searchParams.get("code_challenge");
  const codeChallengeMethod = url.searchParams.get("code_challenge_method") ?? "S256";

  if (
    responseType !== "code" ||
    !clientId ||
    !redirectUri ||
    !state ||
    !codeChallenge
  ) {
    return oauthError("invalid_request");
  }

  if (codeChallengeMethod !== "S256") {
    return oauthError("invalid_request");
  }

  if (!isAllowedRedirectUri(redirectUri)) {
    return oauthError("invalid_redirect_uri");
  }

  const client = await lookupMcpOAuthClientByClientId(clientId);
  if (!client) {
    return oauthError("invalid_client");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const resumePath = `${url.pathname}${url.search}`;
    const loginUrl = new URL("/login", origin);
    loginUrl.searchParams.set("next", resumePath);
    return NextResponse.redirect(loginUrl.toString());
  }

  const ownedClient = await assertOAuthClientOwnedByUser(clientId, user.id);
  if (!ownedClient) {
    return oauthError(
      "This connector belongs to another OSTRATA account. Sign in as the member who created the MCP connection.",
      403,
    );
  }

  let code: string;
  try {
    code = await createMcpOAuthAuthorizationCode({
      connectionId: ownedClient.connectionId,
      codeChallenge,
      codeChallengeMethod,
      redirectUri,
    });
  } catch {
    return oauthError("server_error", 500);
  }

  const callback = new URL(redirectUri);
  callback.searchParams.set("code", code);
  callback.searchParams.set("state", state);
  return NextResponse.redirect(callback.toString());
}
