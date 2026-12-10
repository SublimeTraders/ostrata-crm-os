import { createServiceRoleClient } from "@/lib/supabase/service-role";
import {
  DRIVE_SYNC_STALE_RUNNING_ERROR,
  isActiveDriveSyncRunning,
  isDriveSyncRunningStale,
  isNearlyCompleteDriveSyncCursor,
} from "@/lib/pilot/knowledge/drive-sync-config";
import { reconcileRunningDriveKnowledgeSync } from "@/lib/pilot/knowledge/sync-drive-knowledge";

export type WorkspaceDriveKnowledgeSyncPhase =
  | "never"
  | "running"
  | "idle"
  | "error";

export type WorkspaceDriveKnowledgeSyncStatus = {
  phase: WorkspaceDriveKnowledgeSyncPhase;
  lastIndexedAt: string | null;
  /** Last time a sync batch finished while status was idle (cooldown anchor). */
  lastSyncFinishedAt: string | null;
  lastFullSyncAt: string | null;
  indexedDocumentCount: number;
  lastError: string | null;
};

const EMPTY_STATUS: WorkspaceDriveKnowledgeSyncStatus = {
  phase: "never",
  lastIndexedAt: null,
  lastSyncFinishedAt: null,
  lastFullSyncAt: null,
  indexedDocumentCount: 0,
  lastError: null,
};

function formatSupabaseError(error: {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
}): string {
  return [error.message, error.details, error.hint, error.code]
    .filter(Boolean)
    .join(" — ");
}

function isMissingSyncTableError(error: {
  code?: string;
  message?: string;
} | null): boolean {
  if (!error) {
    return false;
  }
  if (error.code === "PGRST205" || error.code === "42P01") {
    return true;
  }
  const message = error.message?.toLowerCase() ?? "";
  return (
    message.includes("workspace_drive_knowledge_sync") &&
    (message.includes("does not exist") || message.includes("could not find"))
  );
}

function pickLatestIso(a: string | null, b: string | null): string | null {
  if (!a) {
    return b;
  }
  if (!b) {
    return a;
  }
  return new Date(a).getTime() >= new Date(b).getTime() ? a : b;
}

async function latestDriveDocumentUpdatedAt(
  organizationId: string,
): Promise<string | null> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("workspace_knowledge_documents")
    .select("updated_at")
    .eq("organization_id", organizationId)
    .eq("source", "drive")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("[drive-sync-status] latest document", formatSupabaseError(error));
    return null;
  }

  const updatedAt = data?.updated_at;
  return typeof updatedAt === "string" ? updatedAt : null;
}

export async function getWorkspaceDriveKnowledgeSyncStatus(
  organizationId: string,
): Promise<WorkspaceDriveKnowledgeSyncStatus> {
  const supabase = createServiceRoleClient();

  const [syncResult, countResult, latestDocumentAt] = await Promise.all([
    supabase
      .from("workspace_drive_knowledge_sync")
      .select(
        "status, last_sync_finished_at, last_full_sync_at, last_error, updated_at, list_offset, page_token",
      )
      .eq("organization_id", organizationId)
      .maybeSingle(),
    supabase
      .from("workspace_knowledge_documents")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .eq("source", "drive"),
    latestDriveDocumentUpdatedAt(organizationId),
  ]);

  const indexedDocumentCount = countResult.count ?? 0;

  const resolveLastIndexedAt = (syncFinishedAt: string | null) =>
    pickLatestIso(syncFinishedAt, latestDocumentAt);

  if (syncResult.error) {
    if (isMissingSyncTableError(syncResult.error)) {
      return {
        ...EMPTY_STATUS,
        indexedDocumentCount,
        lastIndexedAt: resolveLastIndexedAt(null),
        lastSyncFinishedAt: null,
        phase: indexedDocumentCount > 0 ? "idle" : "never",
      };
    }
    console.error(
      "[drive-sync-status] read",
      formatSupabaseError(syncResult.error),
    );
    return {
      ...EMPTY_STATUS,
      indexedDocumentCount,
      lastIndexedAt: resolveLastIndexedAt(null),
      lastSyncFinishedAt: null,
      lastError: formatSupabaseError(syncResult.error),
      phase: "error",
    };
  }

  const row = syncResult.data;
  if (!row) {
    const lastIndexedAt = resolveLastIndexedAt(null);
    return {
      phase: indexedDocumentCount > 0 ? "idle" : "never",
      lastIndexedAt,
      lastSyncFinishedAt: null,
      lastFullSyncAt: null,
      indexedDocumentCount,
      lastError: null,
    };
  }

  let status = row.status as string;
  let lastFullSyncAt = row.last_full_sync_at as string | null;
  let lastSyncFinishedAt = row.last_sync_finished_at as string | null;
  let updatedAt = row.updated_at as string | null;
  let lastError = (row.last_error as string | null) ?? null;
  let listOffset = row.list_offset as number | null;
  let pageToken = row.page_token as string | null;

  if (status === "running") {
    const reconciled = await reconcileRunningDriveKnowledgeSync(organizationId);
    if (reconciled?.ok && reconciled.completed) {
      const refreshed = await supabase
        .from("workspace_drive_knowledge_sync")
        .select(
          "status, last_sync_finished_at, last_full_sync_at, last_error, updated_at, list_offset, page_token",
        )
        .eq("organization_id", organizationId)
        .maybeSingle();
      if (!refreshed.error && refreshed.data) {
        status = refreshed.data.status as string;
        lastFullSyncAt = refreshed.data.last_full_sync_at as string | null;
        lastSyncFinishedAt = refreshed.data.last_sync_finished_at as string | null;
        updatedAt = refreshed.data.updated_at as string | null;
        lastError = (refreshed.data.last_error as string | null) ?? null;
        listOffset = refreshed.data.list_offset as number | null;
        pageToken = refreshed.data.page_token as string | null;
      }
    }
  }

  const lastIndexedAt = resolveLastIndexedAt(lastSyncFinishedAt);

  let phase: WorkspaceDriveKnowledgeSyncPhase = "never";
  if (status === "running") {
    if (
      lastFullSyncAt &&
      (isNearlyCompleteDriveSyncCursor({ listOffset, pageToken }) ||
        !isActiveDriveSyncRunning({ status, updatedAt }))
    ) {
      phase = "idle";
      lastError = null;
    } else if (isDriveSyncRunningStale(updatedAt)) {
      if (lastFullSyncAt) {
        phase = "idle";
        lastError = null;
      } else {
        phase = "error";
        lastError = lastError ?? DRIVE_SYNC_STALE_RUNNING_ERROR;
      }
    } else {
      phase = "running";
    }
  } else if (status === "error") {
    phase = "error";
  } else if (lastIndexedAt || indexedDocumentCount > 0) {
    phase = "idle";
  }

  return {
    phase,
    lastIndexedAt,
    lastSyncFinishedAt: lastSyncFinishedAt,
    lastFullSyncAt,
    indexedDocumentCount,
    lastError,
  };
}

