import { createHash, randomBytes } from "node:crypto";

import {
  MCP_OAUTH_CLIENT_ID_PREFIX,
  MCP_OAUTH_CLIENT_SECRET_PREFIX,
} from "@/lib/mcp/oauth/constants";

export function generateOAuthClientId(): string {
  return `${MCP_OAUTH_CLIENT_ID_PREFIX}${randomBytes(16).toString("base64url")}`;
}

export function generateOAuthClientSecret(): string {
  return `${MCP_OAUTH_CLIENT_SECRET_PREFIX}${randomBytes(24).toString("base64url")}`;
}

export function hashOAuthClientSecret(secret: string): string {
  return createHash("sha256").update(secret, "utf8").digest("hex");
}

export function isOAuthClientId(value: string): boolean {
  return value.startsWith(MCP_OAUTH_CLIENT_ID_PREFIX) && value.length >= 12;
}

export function isOAuthClientSecret(value: string): boolean {
  return value.startsWith(MCP_OAUTH_CLIENT_SECRET_PREFIX) && value.length >= 16;
}
