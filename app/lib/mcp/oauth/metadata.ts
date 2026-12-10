import {
  MCP_OAUTH_SCOPE,
  MCP_OAUTH_ISSUER_PATH,
} from "@/lib/mcp/oauth/constants";
import {
  buildMcpOAuthAuthorizationServerMetadataUrl,
  buildMcpOAuthAuthorizeUrl,
  buildMcpOAuthIssuerUrl,
  buildMcpOAuthTokenUrl,
  buildMcpResourceUrl,
} from "@/lib/mcp/oauth/urls";

export function buildProtectedResourceMetadata(origin: string) {
  const resource = buildMcpResourceUrl(origin);
  const issuer = buildMcpOAuthIssuerUrl(origin);
  return {
    resource,
    authorization_servers: [issuer],
    scopes_supported: [MCP_OAUTH_SCOPE],
    bearer_methods_supported: ["header"],
  };
}

export function buildAuthorizationServerMetadata(origin: string) {
  const issuer = buildMcpOAuthIssuerUrl(origin);
  return {
    issuer,
    authorization_endpoint: buildMcpOAuthAuthorizeUrl(origin),
    token_endpoint: buildMcpOAuthTokenUrl(origin),
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["client_secret_post", "client_secret_basic"],
    scopes_supported: [MCP_OAUTH_SCOPE],
  };
}

export function buildMcpUnauthorizedResponse(origin: string): Response {
  const metadataUrl = `${origin.replace(/\/$/, "")}/.well-known/oauth-protected-resource/api/mcp`;
  return new Response(JSON.stringify({ error: "Unauthorized" }), {
    status: 401,
    headers: {
      "Content-Type": "application/json",
      "WWW-Authenticate": `Bearer resource_metadata="${metadataUrl}"`,
    },
  });
}

/** Issuer path segment for route matching. */
export const MCP_OAUTH_ISSUER_SUFFIX = MCP_OAUTH_ISSUER_PATH;
