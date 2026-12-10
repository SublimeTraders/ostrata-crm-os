import { describe, expect, it } from "vitest";

import {
  generateMcpKeySecret,
  hashMcpKeySecret,
  isMcpKeySecret,
  isRestApiKeySecret,
  MCP_KEY_PREFIX,
  mcpKeyDisplayPrefix,
} from "@/lib/mcp/member-connections";
import { validateApiKeySecret } from "@/lib/workspace/workspace-api-keys";

describe("member MCP key helpers", () => {
  it("generates omk_ secrets with display prefix", () => {
    const secret = generateMcpKeySecret();
    expect(secret.startsWith(MCP_KEY_PREFIX)).toBe(true);
    expect(isMcpKeySecret(secret)).toBe(true);
    expect(mcpKeyDisplayPrefix(secret)).toBe(secret.slice(0, 12));
  });

  it("hashes secrets deterministically", () => {
    const secret = `${MCP_KEY_PREFIX}test-secret-value`;
    expect(hashMcpKeySecret(secret)).toBe(hashMcpKeySecret(secret));
    expect(hashMcpKeySecret(secret)).not.toBe(secret);
  });

  it("distinguishes omk_ and osk_ prefixes", () => {
    expect(isMcpKeySecret("omk_abc123456789")).toBe(true);
    expect(isMcpKeySecret("osk_abc123456789")).toBe(false);
    expect(isRestApiKeySecret("osk_abc123456789")).toBe(true);
    expect(isRestApiKeySecret("omk_abc123456789")).toBe(false);
  });

  it("rejects short or wrong-prefix secrets", () => {
    expect(isMcpKeySecret("omk_short")).toBe(false);
    expect(isMcpKeySecret("not_a_key")).toBe(false);
  });
});

describe("REST API key validation rejects omk_", () => {
  it("returns null before hitting the database", async () => {
    const result = await validateApiKeySecret(`${MCP_KEY_PREFIX}integration-should-not-work`);
    expect(result).toBeNull();
  });
});
