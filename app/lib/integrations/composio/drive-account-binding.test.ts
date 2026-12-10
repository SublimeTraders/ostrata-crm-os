import { beforeEach, describe, expect, it, vi } from "vitest";

import { composioReadDriveFileText } from "@/lib/integrations/composio/adapters/drive";
import { executeComposioTool } from "@/lib/integrations/composio/execute";
import { listWorkspaceComposioDriveConnections } from "@/lib/integrations/composio/workspace-drive-connections";

vi.mock("@/lib/integrations/composio/execute", () => ({
  executeComposioTool: vi.fn(),
}));

vi.mock("@/lib/integrations/composio/workspace-drive-connections", () => ({
  listWorkspaceComposioDriveConnections: vi.fn(),
}));

const ORG = "11111111-1111-4111-8111-111111111111";

describe("composioReadDriveFileText account binding", () => {
  beforeEach(() => {
    vi.mocked(executeComposioTool).mockReset();
    vi.mocked(listWorkspaceComposioDriveConnections).mockReset();
    vi.mocked(listWorkspaceComposioDriveConnections).mockResolvedValue([
      {
        id: "conn",
        organizationId: ORG,
        composioConnectedAccountId: "ca_db",
        composioUserId: "user_db",
        connectedBy: null,
        accountEmail: null,
        accountLabel: null,
        isPrimary: true,
        status: "active",
        lastError: null,
        connectedAt: "2026-01-01T00:00:00.000Z",
      },
    ]);
    vi.mocked(executeComposioTool).mockResolvedValue({
      ok: false,
      data: null,
      error: "stop",
    });
  });

  it("does not execute with a connected account id that is not stored for the organization", async () => {
    const result = await composioReadDriveFileText({
      organizationId: ORG,
      fileId: "file-1",
      composioConnectedAccountId: "ca_forged",
    });
    expect(result.ok).toBe(false);
    expect(executeComposioTool).not.toHaveBeenCalled();
  });

  it("uses the account id loaded for the organization", async () => {
    await composioReadDriveFileText({
      organizationId: ORG,
      fileId: "file-1",
      composioConnectedAccountId: "ca_db",
    });
    expect(executeComposioTool).toHaveBeenCalledWith(
      expect.objectContaining({
        connectedAccountId: "ca_db",
        userId: "user_db",
      }),
    );
  });
});
