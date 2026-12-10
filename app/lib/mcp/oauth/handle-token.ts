import { validateMcpOAuthClientSecret } from "@/lib/mcp/oauth/clients";
import {
  consumeMcpOAuthAuthorizationCode,
  issueMcpOAuthTokens,
  refreshMcpOAuthTokens,
  type McpOAuthTokenBundle,
} from "@/lib/mcp/oauth/tokens";

function oauthJsonError(error: string, status = 400): Response {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

function oauthTokenResponse(tokens: McpOAuthTokenBundle): Response {
  return Response.json(
    {
      access_token: tokens.accessToken,
      refresh_token: tokens.refreshToken,
      token_type: tokens.tokenType,
      expires_in: tokens.expiresIn,
      scope: tokens.scope,
    },
    {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    },
  );
}

function parseClientCredentials(
  request: Request,
  form: URLSearchParams,
): { clientId: string | null; clientSecret: string | null } {
  let clientId = form.get("client_id");
  let clientSecret = form.get("client_secret");

  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Basic ")) {
    try {
      const decoded = Buffer.from(authHeader.slice(6), "base64").toString("utf8");
      const separator = decoded.indexOf(":");
      if (separator >= 0) {
        clientId = decoded.slice(0, separator);
        clientSecret = decoded.slice(separator + 1);
      }
    } catch {
      // fall through to form fields
    }
  }

  return { clientId, clientSecret };
}

export async function handleMcpOAuthToken(request: Request): Promise<Response> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.includes("application/x-www-form-urlencoded")) {
    return oauthJsonError("invalid_request", 415);
  }

  const body = await request.text();
  const form = new URLSearchParams(body);
  const grantType = form.get("grant_type");
  const { clientId, clientSecret } = parseClientCredentials(request, form);

  if (!clientId || !clientSecret) {
    return oauthJsonError("invalid_client", 401);
  }

  const client = await validateMcpOAuthClientSecret(clientId, clientSecret);
  if (!client) {
    return oauthJsonError("invalid_client", 401);
  }

  if (grantType === "authorization_code") {
    const code = form.get("code");
    const redirectUri = form.get("redirect_uri");
    const codeVerifier = form.get("code_verifier");

    if (!code || !redirectUri || !codeVerifier) {
      return oauthJsonError("invalid_request");
    }

    const consumed = await consumeMcpOAuthAuthorizationCode({
      code,
      client,
      redirectUri,
      codeVerifier,
    });

    if (!consumed.ok) {
      return oauthJsonError(consumed.error);
    }

    try {
      const tokens = await issueMcpOAuthTokens(client.connectionId);
      return oauthTokenResponse(tokens);
    } catch {
      return oauthJsonError("server_error", 500);
    }
  }

  if (grantType === "refresh_token") {
    const refreshToken = form.get("refresh_token");
    if (!refreshToken) {
      return oauthJsonError("invalid_request");
    }

    const tokens = await refreshMcpOAuthTokens({ refreshToken, client });
    if (!tokens) {
      return oauthJsonError("invalid_grant");
    }

    return oauthTokenResponse(tokens);
  }

  return oauthJsonError("unsupported_grant_type");
}
