import {
  MCP_OAUTH_ISSUER_PATH,
  MCP_OAUTH_PROTECTED_RESOURCE_WELL_KNOWN_PATH,
  MCP_OAUTH_RESOURCE_PATH,
} from "@/lib/mcp/oauth/constants";

export function resolveRequestOrigin(request: Request): string {
  const forwardedHost = request.headers.get("x-forwarded-host");
  const host = forwardedHost ?? request.headers.get("host");
  if (!host) {
    return new URL(request.url).origin;
  }
  const protocol = request.headers.get("x-forwarded-proto") ?? "https";
  return `${protocol}://${host}`;
}

export function buildMcpResourceUrl(origin: string): string {
  return `${origin.replace(/\/$/, "")}${MCP_OAUTH_RESOURCE_PATH}`;
}

export function buildMcpOAuthIssuerUrl(origin: string): string {
  return `${origin.replace(/\/$/, "")}${MCP_OAUTH_ISSUER_PATH}`;
}

export function buildMcpProtectedResourceMetadataUrl(origin: string): string {
  return `${origin.replace(/\/$/, "")}${MCP_OAUTH_PROTECTED_RESOURCE_WELL_KNOWN_PATH}`;
}

export function buildMcpOAuthAuthorizationServerMetadataUrl(origin: string): string {
  return `${buildMcpOAuthIssuerUrl(origin)}/.well-known/oauth-authorization-server`;
}

export function buildMcpOAuthAuthorizeUrl(origin: string): string {
  return `${origin.replace(/\/$/, "")}/authorize`;
}

export function buildMcpOAuthTokenUrl(origin: string): string {
  return `${origin.replace(/\/$/, "")}/token`;
}
