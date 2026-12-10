import { createHash, randomBytes } from "node:crypto";

export const MCP_KEY_PREFIX = "omk_";
const KEY_RANDOM_BYTES = 24;
const DISPLAY_PREFIX_LENGTH = 12;

export function generateMcpKeySecret(): string {
  return `${MCP_KEY_PREFIX}${randomBytes(KEY_RANDOM_BYTES).toString("base64url")}`;
}

export function hashMcpKeySecret(secret: string): string {
  return createHash("sha256").update(secret, "utf8").digest("hex");
}

export function mcpKeyDisplayPrefix(secret: string): string {
  return secret.slice(0, DISPLAY_PREFIX_LENGTH);
}

export function isMcpKeySecret(secret: string): boolean {
  return secret.startsWith(MCP_KEY_PREFIX) && secret.length >= 16;
}

export function isRestApiKeySecret(secret: string): boolean {
  return secret.startsWith("osk_");
}
