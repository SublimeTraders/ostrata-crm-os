import { describe, expect, it } from "vitest";

import { authenticateMcpKeyRequest, parseBearerToken } from "@/lib/mcp/authenticate-mcp-key";

describe("authenticateMcpKeyRequest", () => {
  it("parses Bearer tokens", () => {
    expect(parseBearerToken(new Request("https://example.com", {
      headers: { Authorization: "Bearer omk_test123456789" },
    }))).toBe("omk_test123456789");
    expect(parseBearerToken(new Request("https://example.com"))).toBeNull();
  });

  it("rejects admin osk_ keys without database lookup", async () => {
    const result = await authenticateMcpKeyRequest(
      new Request("https://example.com/api/mcp", {
        headers: { Authorization: "Bearer osk_admin-key-should-fail" },
      }),
    );
    expect(result).toBeNull();
  });

  it("rejects missing authorization", async () => {
    expect(await authenticateMcpKeyRequest(new Request("https://example.com/api/mcp"))).toBeNull();
  });
});
