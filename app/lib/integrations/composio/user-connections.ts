import "server-only";

import { createServiceRoleClient } from "@/lib/supabase/service-role";

import { assertComposioAccountAvailable } from "./account-binding";
import type { ComposioPersonalToolkit } from "./env";

export type UserComposioConnection = {
  id: string;
  organizationId: string;
  userId: string;
  toolkit: ComposioPersonalToolkit;
  composioConnectedAccountId: string;
  composioUserId: string;
  accountEmail: string | null;
  accountLabel: string | null;
  isPrimary: boolean;
  status: "active" | "error" | "revoked";
  lastError: string | null;
  connectedAt: string;
};

type UserComposioRow = {
  id: string;
  organization_id: string;
  user_id: string;
  toolkit: string;
  composio_connected_account_id: string;
  composio_user_id: string;
  account_email: string | null;
  account_label: string | null;
  is_primary: boolean;
  status: string;
  last_error: string | null;
  connected_at: string;
};

function mapRow(row: UserComposioRow): UserComposioConnection {
  return {
    id: row.id,
    organizationId: row.organization_id,
    userId: row.user_id,
    toolkit: row.toolkit as ComposioPersonalToolkit,
    composioConnectedAccountId: row.composio_connected_account_id,
    composioUserId: row.composio_user_id,
    accountEmail: row.account_email,
    accountLabel: row.account_label,
    isPrimary: row.is_primary,
    status:
      row.status === "error" || row.status === "revoked" ? row.status : "active",
    lastError: row.last_error,
    connectedAt: row.connected_at,
  };
}

export async function listUserComposioConnections(input: {
  organizationId: string;
  userId: string;
  toolkit?: ComposioPersonalToolkit;
}): Promise<UserComposioConnection[]> {
  const supabase = createServiceRoleClient();
  let query = supabase
    .from("user_composio_connections")
    .select(
      "id, organization_id, user_id, toolkit, composio_connected_account_id, composio_user_id, account_email, account_label, is_primary, status, last_error, connected_at",
    )
    .eq("organization_id", input.organizationId)
    .eq("user_id", input.userId)
    .eq("status", "active")
    .order("connected_at", { ascending: true });

  if (input.toolkit) {
    query = query.eq("toolkit", input.toolkit);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(`Failed to list connections: ${error.message}`);
  }
  return (data as UserComposioRow[] | null)?.map(mapRow) ?? [];
}

export async function countActiveUserComposioConnections(input: {
  organizationId: string;
  userId: string;
  toolkit: ComposioPersonalToolkit;
}): Promise<number> {
  const rows = await listUserComposioConnections(input);
  return rows.length;
}

export async function saveUserComposioConnection(input: {
  organizationId: string;
  userId: string;
  toolkit: ComposioPersonalToolkit;
  composioConnectedAccountId: string;
  composioUserId: string;
  accountEmail?: string | null;
  accountLabel?: string | null;
}): Promise<UserComposioConnection> {
  await assertComposioAccountAvailable({
    table: "user_composio_connections",
    composioConnectedAccountId: input.composioConnectedAccountId,
    organizationId: input.organizationId,
    userId: input.userId,
  });

  const supabase = createServiceRoleClient();
  const existing = await listUserComposioConnections({
    organizationId: input.organizationId,
    userId: input.userId,
    toolkit: input.toolkit,
  });
  const makePrimary = existing.length === 0;
  const now = new Date().toISOString();

  const { data, error } = await supabase
    .from("user_composio_connections")
    .upsert(
      {
        organization_id: input.organizationId,
        user_id: input.userId,
        toolkit: input.toolkit,
        composio_connected_account_id: input.composioConnectedAccountId,
        composio_user_id: input.composioUserId,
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
      "id, organization_id, user_id, toolkit, composio_connected_account_id, composio_user_id, account_email, account_label, is_primary, status, last_error, connected_at",
    )
    .single();

  if (error || !data) {
    throw new Error(
      `Failed to save connection: ${error?.message ?? "unknown"}`,
    );
  }
  return mapRow(data as UserComposioRow);
}

export async function setPrimaryUserComposioConnection(input: {
  organizationId: string;
  userId: string;
  connectionId: string;
}): Promise<void> {
  const supabase = createServiceRoleClient();
  const { data: row, error: fetchError } = await supabase
    .from("user_composio_connections")
    .select("id, toolkit")
    .eq("id", input.connectionId)
    .eq("organization_id", input.organizationId)
    .eq("user_id", input.userId)
    .eq("status", "active")
    .maybeSingle();

  if (fetchError || !row) {
    throw new Error("Connection not found.");
  }

  const now = new Date().toISOString();
  const { error: clearError } = await supabase
    .from("user_composio_connections")
    .update({ is_primary: false, updated_at: now })
    .eq("organization_id", input.organizationId)
    .eq("user_id", input.userId)
    .eq("toolkit", row.toolkit)
    .eq("status", "active");

  if (clearError) {
    throw new Error(`Failed to clear primary: ${clearError.message}`);
  }

  const { error: setError } = await supabase
    .from("user_composio_connections")
    .update({ is_primary: true, updated_at: now })
    .eq("id", input.connectionId);

  if (setError) {
    throw new Error(`Failed to set primary: ${setError.message}`);
  }
}

export async function disconnectUserComposioConnection(input: {
  organizationId: string;
  userId: string;
  connectionId: string;
}): Promise<{ toolkit: ComposioPersonalToolkit; composioConnectedAccountId: string } | null> {
  const supabase = createServiceRoleClient();
  const { data: row, error: fetchError } = await supabase
    .from("user_composio_connections")
    .select("id, toolkit, composio_connected_account_id, is_primary")
    .eq("id", input.connectionId)
    .eq("organization_id", input.organizationId)
    .eq("user_id", input.userId)
    .eq("status", "active")
    .maybeSingle();

  if (fetchError || !row) {
    return null;
  }

  const now = new Date().toISOString();
  const { error } = await supabase
    .from("user_composio_connections")
    .update({
      status: "revoked",
      is_primary: false,
      updated_at: now,
    })
    .eq("id", row.id);

  if (error) {
    throw new Error(`Failed to disconnect account: ${error.message}`);
  }

  if (row.is_primary) {
    const remaining = await listUserComposioConnections({
      organizationId: input.organizationId,
      userId: input.userId,
      toolkit: row.toolkit as ComposioPersonalToolkit,
    });
    if (remaining[0]) {
      await setPrimaryUserComposioConnection({
        organizationId: input.organizationId,
        userId: input.userId,
        connectionId: remaining[0].id,
      });
    }
  }

  return {
    toolkit: row.toolkit as ComposioPersonalToolkit,
    composioConnectedAccountId: row.composio_connected_account_id,
  };
}

export async function getPrimaryUserComposioConnection(input: {
  organizationId: string;
  userId: string;
  toolkit: ComposioPersonalToolkit;
}): Promise<UserComposioConnection | null> {
  const rows = await listUserComposioConnections(input);
  return rows.find((r) => r.isPrimary) ?? rows[0] ?? null;
}

export async function getUserComposioConnectionById(input: {
  organizationId: string;
  userId: string;
  connectionId: string;
  toolkit?: ComposioPersonalToolkit;
}): Promise<UserComposioConnection | null> {
  const rows = await listUserComposioConnections({
    organizationId: input.organizationId,
    userId: input.userId,
    toolkit: input.toolkit,
  });
  return rows.find((r) => r.id === input.connectionId) ?? null;
}
