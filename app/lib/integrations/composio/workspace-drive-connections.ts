import "server-only";

import { createServiceRoleClient } from "@/lib/supabase/service-role";

import { assertComposioAccountAvailable } from "./account-binding";
import { MAX_WORKSPACE_DRIVE_CONNECTIONS } from "./workspace-drive-limits";

export { MAX_WORKSPACE_DRIVE_CONNECTIONS } from "./workspace-drive-limits";

export type WorkspaceComposioDriveConnection = {
  id: string;
  organizationId: string;
  composioConnectedAccountId: string;
  composioUserId: string;
  connectedBy: string | null;
  accountEmail: string | null;
  accountLabel: string | null;
  isPrimary: boolean;
  status: "active" | "error" | "revoked";
  lastError: string | null;
  connectedAt: string;
};

type DriveRow = {
  id: string;
  organization_id: string;
  composio_connected_account_id: string;
  composio_user_id: string;
  connected_by: string | null;
  account_email: string | null;
  account_label: string | null;
  is_primary: boolean;
  status: string;
  last_error: string | null;
  connected_at: string;
};

function mapRow(row: DriveRow): WorkspaceComposioDriveConnection {
  return {
    id: row.id,
    organizationId: row.organization_id,
    composioConnectedAccountId: row.composio_connected_account_id,
    composioUserId: row.composio_user_id,
    connectedBy: row.connected_by,
    accountEmail: row.account_email,
    accountLabel: row.account_label,
    isPrimary: row.is_primary,
    status:
      row.status === "error" || row.status === "revoked" ? row.status : "active",
    lastError: row.last_error,
    connectedAt: row.connected_at,
  };
}

export async function listWorkspaceComposioDriveConnections(
  organizationId: string,
): Promise<WorkspaceComposioDriveConnection[]> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("workspace_composio_drive_connections")
    .select(
      "id, organization_id, composio_connected_account_id, composio_user_id, connected_by, account_email, account_label, is_primary, status, last_error, connected_at",
    )
    .eq("organization_id", organizationId)
    .eq("status", "active")
    .order("connected_at", { ascending: true });

  if (error) {
    throw new Error(`Failed to list Drive connections: ${error.message}`);
  }
  return (data as DriveRow[] | null)?.map(mapRow) ?? [];
}

export async function saveWorkspaceComposioDriveConnection(input: {
  organizationId: string;
  connectedBy: string;
  composioConnectedAccountId: string;
  composioUserId: string;
  accountEmail?: string | null;
  accountLabel?: string | null;
}): Promise<WorkspaceComposioDriveConnection> {
  await assertComposioAccountAvailable({
    table: "workspace_composio_drive_connections",
    composioConnectedAccountId: input.composioConnectedAccountId,
    organizationId: input.organizationId,
  });

  const existing = await listWorkspaceComposioDriveConnections(input.organizationId);
  const reconnecting = existing.some(
    (row) => row.composioConnectedAccountId === input.composioConnectedAccountId,
  );
  if (!reconnecting && existing.length >= MAX_WORKSPACE_DRIVE_CONNECTIONS) {
    throw new Error("DRIVE_LIMIT_REACHED");
  }
  // Primary is unused for Drive product behavior; keep at most one flag true.
  const otherConnections = existing.filter(
    (row) => row.composioConnectedAccountId !== input.composioConnectedAccountId,
  );
  const makePrimary = otherConnections.length === 0;
  const now = new Date().toISOString();
  const supabase = createServiceRoleClient();

  const { data, error } = await supabase
    .from("workspace_composio_drive_connections")
    .upsert(
      {
        organization_id: input.organizationId,
        composio_connected_account_id: input.composioConnectedAccountId,
        composio_user_id: input.composioUserId,
        connected_by: input.connectedBy,
        account_email: input.accountEmail ?? null,
        account_label: input.accountLabel ?? null,
        is_primary: makePrimary,
        status: "active",
        last_error: null,
        connected_at: now,
        updated_at: now,
      },
      { onConflict: "organization_id,composio_connected_account_id" },
    )
    .select(
      "id, organization_id, composio_connected_account_id, composio_user_id, connected_by, account_email, account_label, is_primary, status, last_error, connected_at",
    )
    .single();

  if (error || !data) {
    throw new Error(
      `Failed to save Drive connection: ${error?.message ?? "unknown"}`,
    );
  }
  return mapRow(data as DriveRow);
}

export async function disconnectWorkspaceComposioDriveConnection(input: {
  organizationId: string;
  connectionId: string;
}): Promise<{ composioConnectedAccountId: string } | null> {
  const supabase = createServiceRoleClient();
  const { data: row, error: fetchError } = await supabase
    .from("workspace_composio_drive_connections")
    .select("id, composio_connected_account_id")
    .eq("id", input.connectionId)
    .eq("organization_id", input.organizationId)
    .eq("status", "active")
    .maybeSingle();

  if (fetchError || !row) {
    return null;
  }

  const now = new Date().toISOString();
  const { error } = await supabase
    .from("workspace_composio_drive_connections")
    .update({
      status: "revoked",
      is_primary: false,
      updated_at: now,
    })
    .eq("id", row.id);

  if (error) {
    throw new Error(`Failed to disconnect Drive: ${error.message}`);
  }

  return { composioConnectedAccountId: row.composio_connected_account_id };
}

/** First active Drive connection (no primary preference — all drives are indexed). */
export async function getPrimaryWorkspaceComposioDriveConnection(
  organizationId: string,
): Promise<WorkspaceComposioDriveConnection | null> {
  const rows = await listWorkspaceComposioDriveConnections(organizationId);
  return rows[0] ?? null;
}
