export const MCP_OAUTH_CLIENT_ID_PREFIX = "omc_";
export const MCP_OAUTH_CLIENT_SECRET_PREFIX = "ocs_";
export const MCP_OAUTH_ACCESS_TOKEN_PREFIX = "oma_";
export const MCP_OAUTH_REFRESH_TOKEN_PREFIX = "omr_";
export const MCP_OAUTH_AUTH_CODE_PREFIX = "oac_";

export const MCP_OAUTH_SCOPE = "mcp";
export const MCP_OAUTH_ISSUER_PATH = "/api/mcp/oauth";
export const MCP_OAUTH_RESOURCE_PATH = "/api/mcp";
export const MCP_OAUTH_PROTECTED_RESOURCE_WELL_KNOWN_PATH =
  "/.well-known/oauth-protected-resource/api/mcp";

/** Claude hosted surfaces (Desktop, web, mobile). */
export const MCP_OAUTH_CLAUDE_REDIRECT_URI = "https://claude.ai/api/mcp/auth_callback";

export const MCP_OAUTH_AUTH_CODE_TTL_MS = 10 * 60 * 1000;
export const MCP_OAUTH_ACCESS_TOKEN_TTL_MS = 60 * 60 * 1000;
export const MCP_OAUTH_REFRESH_TOKEN_TTL_MS = 90 * 24 * 60 * 60 * 1000;

export const MCP_OAUTH_ALLOWED_REDIRECT_URIS = [MCP_OAUTH_CLAUDE_REDIRECT_URI] as const;
