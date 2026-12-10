import "server-only";

import { createServiceRoleClient } from "@/lib/supabase/service-role";

export const ACCOUNT_BOUND_ELSEWHERE = "ACCOUNT_BOUND_ELSEWHERE";

async function rowsForAccount(
  table: "user_composio_connections" | "workspace_composio_drive_connections",
  composioConnectedAccountId: string,
): Promise<{ organization_id: string; user_id: string | null }[]> {
  const supabase = createServiceRoleClient();
  if (table === "user_composio_connections") {
    const { data, error } = await supabase
      .from("user_composio_connections")
      .select("organization_id, user_id")
      .eq("composio_connected_account_id", composioConnectedAccountId);
    if (error) {
      throw new Error(`Failed to check connected account: ${error.message}`);
    }
    return data ?? [];
  }

  const { data, error } = await supabase
    .from("workspace_composio_drive_connections")
    .select("organization_id")
    .eq("composio_connected_account_id", composioConnectedAccountId);
  if (error) {
    throw new Error(`Failed to check connected account: ${error.message}`);
  }
  return (data ?? []).map((row) => ({
    organization_id: row.organization_id,
    user_id: null,
  }));
}

export async function assertComposioAccountAvailable(input: {
  table: "user_composio_connections" | "workspace_composio_drive_connections";
  composioConnectedAccountId: string;
  organizationId: string;
  userId?: string;
}): Promise<void> {
  const rows = await rowsForAccount(
    input.table,
    input.composioConnectedAccountId,
  );
  for (const row of rows) {
    if (row.organization_id !== input.organizationId) {
      throw new Error(ACCOUNT_BOUND_ELSEWHERE);
    }
    if (input.userId && row.user_id && row.user_id !== input.userId) {
      throw new Error(ACCOUNT_BOUND_ELSEWHERE);
    }
  }
}
