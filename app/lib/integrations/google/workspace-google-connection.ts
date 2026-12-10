import { composioHasDriveConnection } from "@/lib/integrations/composio/adapters/drive";

export type WorkspaceGoogleConnectionStatus = {
  status: "connected" | "disconnected" | "error";
  googleAccountEmail: string | null;
  connectedAt: string | null;
  connectedBy: string | null;
  lastApiAt: string | null;
  lastError: string | null;
  scopes: string[];
};

/** True when at least one Composio Drive account is connected for the workspace. */
export async function isWorkspaceGoogleDriveConnected(
  organizationId: string,
): Promise<boolean> {
  return composioHasDriveConnection(organizationId);
}

/**
 * Legacy OAuth status shape (kept for callers during migration).
 * Prefer Composio Drive connection lists for UI.
 */
export async function getWorkspaceGoogleConnectionStatus(
  organizationId: string,
): Promise<WorkspaceGoogleConnectionStatus> {
  const connected = await composioHasDriveConnection(organizationId);
  return {
    status: connected ? "connected" : "disconnected",
    googleAccountEmail: null,
    connectedAt: null,
    connectedBy: null,
    lastApiAt: null,
    lastError: null,
    scopes: [],
  };
}
