"use server";

import { revalidatePath } from "next/cache";

import { isComposioConfigured } from "@/lib/integrations/composio/env";
import { revokeComposioConnectedAccount } from "@/lib/integrations/composio/execute";
import {
  disconnectUserComposioConnection,
  listUserComposioConnections,
  setPrimaryUserComposioConnection,
  type UserComposioConnection,
} from "@/lib/integrations/composio/user-connections";
import {
  disconnectWorkspaceComposioDriveConnection,
  listWorkspaceComposioDriveConnections,
  type WorkspaceComposioDriveConnection,
} from "@/lib/integrations/composio/workspace-drive-connections";
import { createClient } from "@/lib/supabase/server";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";

export type ComposioActionResult = { ok: true } | { ok: false; error: string };

function revalidateComposioPaths(): void {
  revalidatePath("/dashboard/integrations");
  revalidatePath("/dashboard/integrations/google");
  revalidatePath("/dashboard/personal/connect");
  revalidatePath("/dashboard/operations");
}

export async function getComposioConfiguredAction(): Promise<boolean> {
  return isComposioConfigured();
}

export async function listUserComposioConnectionsAction(): Promise<
  UserComposioConnection[]
> {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  const rows = await listUserComposioConnections({
    organizationId: membership.organizationId,
    userId: user.id,
  });

  const { enrichUserComposioAccountEmail } = await import(
    "@/lib/integrations/composio/enrich-account-email"
  );
  await Promise.all(
    rows
      .filter((row) => !row.accountEmail)
      .map(async (row) => {
        const email = await enrichUserComposioAccountEmail({
          connectionId: row.id,
          organizationId: membership.organizationId,
          userId: user.id,
          toolkit: row.toolkit,
          currentEmail: row.accountEmail,
        });
        if (email) row.accountEmail = email;
      }),
  );

  return rows;
}

export async function disconnectUserComposioConnectionAction(
  connectionId: string,
): Promise<ComposioActionResult> {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not signed in." };

  try {
    const removed = await disconnectUserComposioConnection({
      organizationId: membership.organizationId,
      userId: user.id,
      connectionId,
    });
    if (removed) {
      await revokeComposioConnectedAccount(removed.composioConnectedAccountId);
    }
    revalidateComposioPaths();
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Could not disconnect.",
    };
  }
}

export async function setPrimaryUserComposioConnectionAction(
  connectionId: string,
): Promise<ComposioActionResult> {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not signed in." };

  try {
    await setPrimaryUserComposioConnection({
      organizationId: membership.organizationId,
      userId: user.id,
      connectionId,
    });
    revalidateComposioPaths();
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Could not set primary.",
    };
  }
}

export async function listWorkspaceComposioDriveConnectionsAction(): Promise<
  WorkspaceComposioDriveConnection[]
> {
  const membership = await requireWorkspaceAdmin();
  const rows = await listWorkspaceComposioDriveConnections(
    membership.organizationId,
  );

  const { enrichWorkspaceDriveAccountEmail } = await import(
    "@/lib/integrations/composio/enrich-account-email"
  );
  await Promise.all(
    rows
      .filter((row) => !row.accountEmail)
      .map(async (row) => {
        const email = await enrichWorkspaceDriveAccountEmail({
          connectionId: row.id,
          organizationId: membership.organizationId,
          currentEmail: row.accountEmail,
        });
        if (email) row.accountEmail = email;
      }),
  );

  return rows;
}

export async function disconnectWorkspaceComposioDriveAction(
  connectionId: string,
): Promise<ComposioActionResult> {
  const membership = await requireWorkspaceAdmin();
  try {
    const removed = await disconnectWorkspaceComposioDriveConnection({
      organizationId: membership.organizationId,
      connectionId,
    });
    if (removed) {
      await revokeComposioConnectedAccount(removed.composioConnectedAccountId);
    }

    const remaining = await listWorkspaceComposioDriveConnections(
      membership.organizationId,
    );
    if (remaining.length === 0) {
      const { purgeWorkspaceDriveKnowledge } = await import(
        "@/lib/pilot/knowledge/sync-drive-knowledge"
      );
      await purgeWorkspaceDriveKnowledge(membership.organizationId);
    } else {
      const { after } = await import("next/server");
      const { runWorkspaceDriveKnowledgeSync } = await import(
        "@/lib/pilot/knowledge/sync-drive-knowledge"
      );
      const organizationId = membership.organizationId;
      after(async () => {
        try {
          for (let i = 0; i < 20; i += 1) {
            const result = await runWorkspaceDriveKnowledgeSync({
              organizationId,
              mode: "full",
            });
            if (!result.ok || result.completed) break;
          }
        } catch (err) {
          console.error(
            "[drive-sync] reindex after Drive disconnect",
            organizationId,
            err,
          );
        }
      });
    }

    revalidateComposioPaths();
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Could not disconnect Drive.",
    };
  }
}

