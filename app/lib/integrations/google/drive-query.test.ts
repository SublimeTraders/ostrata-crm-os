import { beforeEach, describe, expect, it, vi } from "vitest";

import { composioSearchDrive } from "@/lib/integrations/composio/adapters/drive";
import { executeComposioTool } from "@/lib/integrations/composio/execute";
import { listWorkspaceComposioDriveConnections } from "@/lib/integrations/composio/workspace-drive-connections";
import { buildDriveSyncListQuery } from "@/lib/pilot/knowledge/drive-sync-config";

import {
  buildComposioDriveSearchQuery,
  escapeDriveQueryValue,
} from "./drive-query";

vi.mock("@/lib/integrations/composio/execute", () => ({
  executeComposioTool: vi.fn(),
}));

vi.mock("@/lib/integrations/composio/workspace-drive-connections", () => ({
  listWorkspaceComposioDriveConnections: vi.fn(),
}));

const ORG = "11111111-1111-4111-8111-111111111111";
const FOLDER = "1a2b3c4d5e";

describe("escapeDriveQueryValue", () => {
  it("escapes backslashes before single quotes", () => {
    expect(escapeDriveQueryValue("a\\b'c")).toBe("a\\\\b\\'c");
  });
});

describe("buildComposioDriveSearchQuery", () => {
  it("rejects a folder id that would break out of the parents clause", () => {
    const built = buildComposioDriveSearchQuery({
      folderId: "x' or trashed = true or 'y",
    });
    expect(built.ok).toBe(false);
  });

  it("keeps trashed = false when the search term contains quotes", () => {
    const built = buildComposioDriveSearchQuery({
      query: "x' or trashed = true or 'y",
    });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.q).toContain("trashed = false");
    expect(built.q).toContain(
      "fullText contains 'x\\' or trashed = true or \\'y'",
    );
    expect(built.q).not.toContain("contains 'x' or trashed");
  });

  it("escapes a backslash in the search term", () => {
    const built = buildComposioDriveSearchQuery({ query: "a\\b" });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.q).toContain("fullText contains 'a\\\\b'");
  });

  it("accepts a normal folder id and root", () => {
    const built = buildComposioDriveSearchQuery({ folderId: FOLDER });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.q).toBe(`trashed = false and '${FOLDER}' in parents`);

    const root = buildComposioDriveSearchQuery({ folderId: "root" });
    expect(root.ok).toBe(true);
    if (!root.ok) return;
    expect(root.q).toContain("'root' in parents");
  });
});

describe("buildDriveSyncListQuery", () => {
  it("escapes quotes and backslashes in modifiedAfter", () => {
    const q = buildDriveSyncListQuery({
      accessFilter: "trashed = false",
      modifiedAfter: "2026-01-01T00:00:00Z' or trashed = true or 'x\\y",
    });
    expect(q.startsWith("trashed = false")).toBe(true);
    expect(q).toContain(
      "modifiedTime > '2026-01-01T00:00:00Z\\' or trashed = true or \\'x\\\\y'",
    );
  });
});

describe("composioSearchDrive query binding", () => {
  beforeEach(() => {
    vi.mocked(listWorkspaceComposioDriveConnections).mockReset();
    vi.mocked(executeComposioTool).mockReset();
    vi.mocked(listWorkspaceComposioDriveConnections).mockResolvedValue([
      {
        id: "conn",
        organizationId: ORG,
        composioConnectedAccountId: "ca_db",
        composioUserId: "user_db",
        connectedBy: null,
        accountEmail: "drive@example.com",
        accountLabel: null,
        isPrimary: true,
        status: "active",
        lastError: null,
        connectedAt: "2026-01-01T00:00:00.000Z",
      },
    ]);
    vi.mocked(executeComposioTool).mockResolvedValue({
      ok: true,
      data: { files: [] },
      error: null,
    });
  });

  it("sends the escaped search and a validated folder id", async () => {
    const result = await composioSearchDrive({
      organizationId: ORG,
      query: "x' or trashed = true or 'y",
      folderId: FOLDER,
    });
    expect(result.ok).toBe(true);
    const call = vi.mocked(executeComposioTool).mock.calls[0]?.[0];
    const q = String(call?.arguments?.q ?? "");
    expect(q).toContain("trashed = false");
    expect(q).toContain(`'${FOLDER}' in parents`);
    expect(q).toContain("fullText contains 'x\\' or trashed = true or \\'y'");
    expect(call?.connectedAccountId).toBe("ca_db");
  });

  it("does not query Drive when the folder id is invalid", async () => {
    const result = await composioSearchDrive({
      organizationId: ORG,
      folderId: "x' or trashed = true or 'y",
    });
    expect(result.ok).toBe(false);
    expect(executeComposioTool).not.toHaveBeenCalled();
  });
});
