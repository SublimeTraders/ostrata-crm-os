import { describe, expect, it } from "vitest";

import {
  isMcpConnectionNameTaken,
  normalizeMcpConnectionName,
  suggestMcpConnectionName,
} from "@/lib/mcp/connection-names";

describe("MCP connection names", () => {
  const rows = [
    { name: "OSTRATA", revokedAt: null },
    { name: "Work Laptop", revokedAt: null },
    { name: "Old", revokedAt: "2026-01-01T00:00:00.000Z" },
  ];

  it("normalizes whitespace and length", () => {
    expect(normalizeMcpConnectionName("  OSTRATA  ")).toBe("OSTRATA");
  });

  it("detects duplicate names case-insensitively among active connections", () => {
    expect(isMcpConnectionNameTaken("ostrata", rows)).toBe(true);
    expect(isMcpConnectionNameTaken("OSTRATA", rows)).toBe(true);
    expect(isMcpConnectionNameTaken("Old", rows)).toBe(false);
    expect(isMcpConnectionNameTaken("New connector", rows)).toBe(false);
  });

  it("suggests a unique default name", () => {
    expect(suggestMcpConnectionName([])).toBe("OSTRATA");
    expect(suggestMcpConnectionName(rows)).toBe("OSTRATA-2");
    expect(
      isMcpConnectionNameTaken(suggestMcpConnectionName(rows), [
        ...rows,
        { name: "OSTRATA-2", revokedAt: null },
      ]),
    ).toBe(true);
  });
});
