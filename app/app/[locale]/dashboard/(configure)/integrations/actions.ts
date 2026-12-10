"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";

import {
  getTelegramBotDeepLink,
  isTelegramIntegrationConfigured,
} from "@/lib/integrations/telegram/env";
import { createTelegramLinkToken } from "@/lib/integrations/telegram/link-token";
import { setOrganizationTelegramEnabled } from "@/lib/integrations/telegram/organization-telegram-settings";
import {
  getUserTelegramLinkForUser,
  revokeUserTelegramLink,
} from "@/lib/integrations/telegram/user-telegram-link";
import { createClient } from "@/lib/supabase/server";
import {
  touchLastSeenAndLogActivity,
  USER_ACTIVITY_ACTION,
} from "@/lib/user-activity";
import {
  DRIVE_SYNC_FILES_PER_BATCH,
  isDriveIndexRefreshClickable,
  isActiveDriveSyncRunning,
} from "@/lib/pilot/knowledge/drive-sync-config";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";
import { REGISTRY_SCHEMA_NOT_READY } from "@/lib/integrations/registry/errors";

export type GoogleIntegrationActionResult =
  | { ok: true }
  | { ok: false; error: string };

export type TelegramConnectLinkResult =
  | { ok: true; url: string }
  | { ok: false; error: string };

function revalidateIntegrationPaths(): void {
  revalidatePath("/dashboard/integrations");
  revalidatePath("/dashboard/integrations/google");
  revalidatePath("/dashboard/integrations/telegram");
  revalidatePath("/dashboard/integrations/registry");
}

export async function refreshDriveKnowledgeIndexAction(): Promise<GoogleIntegrationActionResult> {
  const membership = await requireWorkspaceAdmin();
  const { isWorkspaceGoogleDriveConnected } = await import(
    "@/lib/integrations/google/workspace-google-connection"
  );
  if (!(await isWorkspaceGoogleDriveConnected(membership.organizationId))) {
    return { ok: false, error: "Drive is not connected." };
  }
  const { getWorkspaceDriveKnowledgeSyncStatus } = await import(
    "@/lib/pilot/knowledge/drive-sync-status"
  );
  const {
    loadSyncRow,
    reconcileRunningDriveKnowledgeSync,
    runWorkspaceDriveKnowledgeSync,
  } = await import("@/lib/pilot/knowledge/sync-drive-knowledge");

  await reconcileRunningDriveKnowledgeSync(membership.organizationId);

  const [indexStatus, syncRow] = await Promise.all([
    getWorkspaceDriveKnowledgeSyncStatus(membership.organizationId),
    loadSyncRow(membership.organizationId),
  ]);

  if (
    isActiveDriveSyncRunning({
      status: syncRow?.status,
      updatedAt: syncRow?.updated_at,
    })
  ) {
    return { ok: false, error: "index_already_running" };
  }

  if (
    !isDriveIndexRefreshClickable({
      phase: indexStatus.phase,
      lastSyncFinishedAt: indexStatus.lastSyncFinishedAt,
    })
  ) {
    return { ok: false, error: "index_refresh_cooldown" };
  }

  const mode = indexStatus.lastFullSyncAt ? "incremental" : "full";
  const organizationId = membership.organizationId;

  // Run one batch in-request so progress is durable, then continue via after()
  // (fire-and-forget alone is killed on Vercel when the server action returns).
  try {
    await runWorkspaceDriveKnowledgeSync({
      organizationId,
      mode,
      maxFiles: DRIVE_SYNC_FILES_PER_BATCH,
    });
  } catch (err) {
    console.error("[drive-sync] manual refresh batch", organizationId, err);
  }

  after(async () => {
    try {
      // Keep draining until idle or a hard error — each call respects runtime budget.
      for (let i = 0; i < 20; i += 1) {
        const row = await loadSyncRow(organizationId);
        if (!row || row.status !== "running") {
          break;
        }
        const result = await runWorkspaceDriveKnowledgeSync({
          organizationId,
          mode: (row.mode as "full" | "incremental") || mode,
          maxFiles: DRIVE_SYNC_FILES_PER_BATCH,
        });
        if (!result.ok || result.completed) {
          break;
        }
      }
    } catch (err) {
      console.error("[drive-sync] manual refresh continue", organizationId, err);
    }
  });

  revalidateIntegrationPaths();
  return { ok: true };
}

export async function getUserGoogleCalendarStatusAction(): Promise<{
  status: "connected" | "disconnected" | "error";
  googleAccountEmail: string | null;
  workspaceDriveConnected: boolean;
  hasWriteScope: boolean;
  hasGmailScope: boolean;
}> {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      status: "disconnected",
      googleAccountEmail: null,
      workspaceDriveConnected: false,
      hasWriteScope: false,
      hasGmailScope: false,
    };
  }

  const { getUserGoogleCalendarConnectionStatus } = await import(
    "@/lib/integrations/google/user-calendar-connection"
  );
  const { isWorkspaceGoogleDriveConnected } = await import(
    "@/lib/integrations/google/workspace-google-connection"
  );

  const [calendar, workspaceDriveConnected] = await Promise.all([
    getUserGoogleCalendarConnectionStatus(membership.organizationId, user.id),
    isWorkspaceGoogleDriveConnected(membership.organizationId),
  ]);

  return {
    status: calendar.status,
    googleAccountEmail: calendar.googleAccountEmail,
    workspaceDriveConnected,
    hasWriteScope: calendar.hasWriteScope,
    hasGmailScope: calendar.hasGmailScope,
  };
}

export async function setTelegramEnabledAction(
  enabled: boolean,
): Promise<GoogleIntegrationActionResult> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Not signed in." };
  }

  if (enabled) {
    const { requireWorkspacePro } = await import(
      "@/lib/billing/plan-entitlements"
    );
    if (!(await requireWorkspacePro(membership.organizationId))) {
      return { ok: false, error: "needs_pro" };
    }
  }

  if (enabled && !isTelegramIntegrationConfigured()) {
    return { ok: false, error: "Telegram is not configured on the server." };
  }

  try {
    await setOrganizationTelegramEnabled({
      organizationId: membership.organizationId,
      enabled,
      enabledBy: user.id,
    });
    await touchLastSeenAndLogActivity(supabase, user.id, {
      action: enabled
        ? USER_ACTIVITY_ACTION.INTEGRATION_TELEGRAM_ENABLE
        : USER_ACTIVITY_ACTION.INTEGRATION_TELEGRAM_DISABLE,
      organizationId: membership.organizationId,
    });
    revalidateIntegrationPaths();
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not update Telegram settings.";
    return { ok: false, error: message };
  }
}

export async function createTelegramConnectLinkAction(): Promise<TelegramConnectLinkResult> {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Not signed in." };
  }

  if (!isTelegramIntegrationConfigured()) {
    return { ok: false, error: "Telegram is not configured on the server." };
  }

  const token = await createTelegramLinkToken({
    userId: user.id,
    organizationId: membership.organizationId,
  });
  const url = getTelegramBotDeepLink(token);
  if (!url) {
    return { ok: false, error: "Telegram bot username is not configured." };
  }

  return { ok: true, url };
}

export async function disconnectUserTelegramAction(): Promise<GoogleIntegrationActionResult> {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Not signed in." };
  }

  try {
    await revokeUserTelegramLink({
      organizationId: membership.organizationId,
      userId: user.id,
    });
    await touchLastSeenAndLogActivity(supabase, user.id, {
      action: USER_ACTIVITY_ACTION.INTEGRATION_TELEGRAM_DISCONNECT,
      organizationId: membership.organizationId,
    });
    revalidateIntegrationPaths();
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not disconnect Telegram.";
    return { ok: false, error: message };
  }
}

export async function revokeTelegramMemberLinkAction(
  linkId: string,
): Promise<GoogleIntegrationActionResult> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Not signed in." };
  }

  try {
    await revokeUserTelegramLink({
      organizationId: membership.organizationId,
      linkId,
    });
    await touchLastSeenAndLogActivity(supabase, user.id, {
      action: USER_ACTIVITY_ACTION.INTEGRATION_TELEGRAM_REVOKE,
      organizationId: membership.organizationId,
      metadata: { linkId },
    });
    revalidateIntegrationPaths();
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not revoke Telegram link.";
    return { ok: false, error: message };
  }
}

export async function getUserTelegramStatusAction(): Promise<{
  linked: boolean;
  telegramUsername: string | null;
}> {
  const membership = await requireWorkspaceMembership();
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();

  if (!user) {
    return { linked: false, telegramUsername: null };
  }

  const link = await getUserTelegramLinkForUser(membership.organizationId, user.id);
  return {
    linked: Boolean(link),
    telegramUsername: link?.telegramUsername ?? null,
  };
}

export async function setRegistryIntegrationEnabledAction(
  enabled: boolean,
): Promise<GoogleIntegrationActionResult> {
  const membership = await requireWorkspaceAdmin();
  const { setWorkspaceRegistryEnabled } = await import(
    "@/lib/integrations/registry/workspace-settings"
  );

  try {
    await setWorkspaceRegistryEnabled({
      organizationId: membership.organizationId,
      enabled,
      updatedBy: membership.userId,
    });
    revalidateIntegrationPaths();
    return { ok: true };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Could not update registry settings.";
    if (message === REGISTRY_SCHEMA_NOT_READY || /schema cache/i.test(message)) {
      return { ok: false, error: REGISTRY_SCHEMA_NOT_READY };
    }
    return { ok: false, error: message };
  }
}

export async function enrichCompanyFromRegistryAction(input: {
  recordId?: string;
  siren?: string;
  name?: string;
}) {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  const { listCustomObjectSchemasEnsuringDefaults } = await import(
    "@/lib/workspace/custom-object-schemas"
  );
  const { enrichCompanyByName, enrichCompanyBySiren } = await import(
    "@/lib/integrations/registry/enrich-company"
  );

  const ctx = {
    supabase,
    organizationId: membership.organizationId,
    userId: membership.userId,
  };
  const schemasResult = await listCustomObjectSchemasEnsuringDefaults(
    supabase,
    membership.organizationId,
  );
  if (schemasResult.error) {
    return { ok: false as const, error: schemasResult.error };
  }
  const companiesSchema = schemasResult.data.find((s) => s.name === "Companies");
  if (!companiesSchema) {
    return { ok: false as const, error: "Companies object not found." };
  }

  if (input.siren?.trim()) {
    const result = await enrichCompanyBySiren(ctx, {
      siren: input.siren.trim(),
      recordId: input.recordId ?? "",
      companySchema: companiesSchema,
    });
    revalidateIntegrationPaths();
    revalidatePath("/dashboard/operations");
    return result;
  }

  if (input.name?.trim()) {
    const result = await enrichCompanyByName(ctx, {
      name: input.name.trim(),
      recordId: input.recordId ?? "",
      companySchema: companiesSchema,
    });
    revalidateIntegrationPaths();
    revalidatePath("/dashboard/operations");
    return result;
  }

  return { ok: false as const, error: "Provide a SIREN or company name." };
}

export async function checkBodaccForCompanyAction(recordId: string) {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  const { listCustomObjectSchemasEnsuringDefaults } = await import(
    "@/lib/workspace/custom-object-schemas"
  );
  const { checkBodaccForCompany } = await import(
    "@/lib/integrations/registry/bodacc-service"
  );

  const ctx = {
    supabase,
    organizationId: membership.organizationId,
    userId: membership.userId,
  };
  const schemasResult = await listCustomObjectSchemasEnsuringDefaults(
    supabase,
    membership.organizationId,
  );
  if (schemasResult.error) {
    return { ok: false as const, error: schemasResult.error };
  }
  const companiesSchema = schemasResult.data.find((s) => s.name === "Companies");
  if (!companiesSchema) {
    return { ok: false as const, error: "Companies object not found." };
  }

  const result = await checkBodaccForCompany(ctx, {
    companyRecordId: recordId,
    companySchema: companiesSchema,
  });
  revalidateIntegrationPaths();
  revalidatePath("/dashboard/operations");
  return result;
}

export async function approveRegistryChangesAction(input: {
  recordId: string;
  eventIds?: string[];
}) {
  const membership = await requireWorkspaceMembership();
  const { executeApproveRegistryChangesTool } = await import(
    "@/lib/integrations/registry/pilot/execute-tools"
  );
  const { listCustomObjectSchemasEnsuringDefaults } = await import(
    "@/lib/workspace/custom-object-schemas"
  );
  const supabase = await createClient();
  const schemasResult = await listCustomObjectSchemasEnsuringDefaults(
    supabase,
    membership.organizationId,
  );
  if (schemasResult.error) {
    return { ok: false as const, error: schemasResult.error };
  }
  const companiesSchema = schemasResult.data.find((s) => s.name === "Companies");
  if (!companiesSchema) {
    return { error: "Companies object not found." };
  }

  const result = await executeApproveRegistryChangesTool({
    organizationId: membership.organizationId,
    userId: membership.userId,
    companySchema: companiesSchema,
    recordId: input.recordId,
    eventIds: input.eventIds,
    locale: "en",
  });
  revalidatePath("/dashboard/operations");
  return result;
}

export async function dismissRegistryChangesAction(input: {
  recordId: string;
  eventIds?: string[];
}) {
  const membership = await requireWorkspaceMembership();
  const { executeDismissRegistryChangesTool } = await import(
    "@/lib/integrations/registry/pilot/execute-tools"
  );
  const { listCustomObjectSchemasEnsuringDefaults } = await import(
    "@/lib/workspace/custom-object-schemas"
  );
  const supabase = await createClient();
  const schemasResult = await listCustomObjectSchemasEnsuringDefaults(
    supabase,
    membership.organizationId,
  );
  if (schemasResult.error) {
    return { ok: false as const, error: schemasResult.error };
  }
  const companiesSchema = schemasResult.data.find((s) => s.name === "Companies");
  if (!companiesSchema) {
    return { error: "Companies object not found." };
  }

  const result = await executeDismissRegistryChangesTool({
    organizationId: membership.organizationId,
    userId: membership.userId,
    companySchema: companiesSchema,
    recordId: input.recordId,
    eventIds: input.eventIds,
    locale: "en",
  });
  revalidatePath("/dashboard/operations");
  return result;
}

export async function getRegistryPendingEventsAction(recordId: string) {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("registry_bodacc_events")
    .select("id, summary, published_at, status, proposed_changes")
    .eq("organization_id", membership.organizationId)
    .eq("company_record_id", recordId)
    .eq("status", "pending")
    .order("published_at", { ascending: false });

  if (error) {
    return { ok: false as const, error: error.message, events: [] };
  }

  return { ok: true as const, events: data ?? [] };
}
