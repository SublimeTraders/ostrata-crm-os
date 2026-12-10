import { describe, expect, it } from "vitest";

import {
  generateOAuthClientId,
  generateOAuthClientSecret,
  hashOAuthClientSecret,
  isOAuthClientId,
  isOAuthClientSecret,
} from "@/lib/mcp/oauth/credentials";
import { createPkceChallenge, verifyPkceChallenge } from "@/lib/mcp/oauth/pkce";
import { buildAuthorizationServerMetadata, buildProtectedResourceMetadata } from "@/lib/mcp/oauth/metadata";
import {
  buildMcpOAuthAuthorizeUrl,
  buildMcpOAuthTokenUrl,
} from "@/lib/mcp/oauth/urls";

describe("MCP OAuth credentials", () => {
  it("generates omc_/ocs_ prefixed values", () => {
    const clientId = generateOAuthClientId();
    const clientSecret = generateOAuthClientSecret();
    expect(isOAuthClientId(clientId)).toBe(true);
    expect(isOAuthClientSecret(clientSecret)).toBe(true);
    expect(hashOAuthClientSecret(clientSecret)).toBe(hashOAuthClientSecret(clientSecret));
  });
});

describe("MCP OAuth PKCE", () => {
  it("verifies S256 code challenge", () => {
    const verifier = "test-verifier-value-with-enough-entropy";
    const challenge = createPkceChallenge(verifier);
    expect(verifyPkceChallenge(verifier, challenge, "S256")).toBe(true);
    expect(verifyPkceChallenge("wrong", challenge, "S256")).toBe(false);
  });
});

describe("MCP OAuth metadata", () => {
  it("includes authorization server on protected resource", () => {
    const metadata = buildProtectedResourceMetadata("https://app.example.com");
    expect(metadata.resource).toBe("https://app.example.com/api/mcp");
    expect(metadata.authorization_servers[0]).toBe("https://app.example.com/api/mcp/oauth");
  });

  it("uses root authorize and token URLs for Claude custom connectors", () => {
    const metadata = buildAuthorizationServerMetadata("https://app.example.com");
    expect(metadata.authorization_endpoint).toBe(
      buildMcpOAuthAuthorizeUrl("https://app.example.com"),
    );
    expect(metadata.token_endpoint).toBe(buildMcpOAuthTokenUrl("https://app.example.com"));
    expect(metadata.authorization_endpoint).toBe("https://app.example.com/authorize");
    expect(metadata.token_endpoint).toBe("https://app.example.com/token");
  });
});
