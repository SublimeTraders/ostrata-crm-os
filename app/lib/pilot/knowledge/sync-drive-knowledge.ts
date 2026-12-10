import { readWorkspaceGoogleDriveFileText } from "@/lib/integrations/google/drive-file-text";
import type { DriveFileListItem } from "@/lib/pilot/knowledge/drive-sync-list";
import { listDriveFilesPage } from "@/lib/pilot/knowledge/drive-sync-list";
import {
  DRIVE_INCREMENTAL_MIN_INTERVAL_MS,
  DRIVE_SYNC_FILES_PER_BATCH,
  DRIVE_SYNC_MAX_RUNTIME_MS,
  folderKnowledgeText,
  isActiveDriveSyncRunning,
  isDriveFileIndexable,
  isDriveListingFullyExhausted,
  isDriveSyncRunningStale,
  isNearlyCompleteDriveSyncCursor,
  resolveIncrementalModifiedAfter,
} from "@/lib/pilot/knowledge/drive-sync-config";
import {
  deleteKnowledgeDocumentsBySource,
  upsertKnowledgeDocument,
} from "@/lib/pilot/knowledge/store";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export type DriveKnowledgeSyncMode = "full" | "incremental";

export type DriveKnowledgeSyncResult = {
  ok: true;
  completed: boolean;
  mode: DriveKnowledgeSyncMode;
  filesIndexed: number;
  filesSkipped: number;
  filesFailed: number;
};

type SyncRow = {
  organization_id: string;
  status: string;
  mode: string | null;
  page_token: string | null;
  list_offset: number;
  incremental_watermark: string | null;
  last_full_sync_at: string | null;
  last_incremental_sync_at: string | null;
  files_indexed: number;
  files_skipped: number;
  files_failed: number;
  seen_file_ids: string[] | null;
  last_error: string | null;
  updated_at: string | null;
};

function parseSeenIds(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((id): id is string => typeof id === "string" && id.length > 0);
}

export async function loadSyncRow(organizationId: string): Promise<SyncRow | null> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("workspace_drive_knowledge_sync")
    .select(
      "organization_id, status, mode, page_token, list_offset, incremental_watermark, last_full_sync_at, last_incremental_sync_at, files_indexed, files_skipped, files_failed, seen_file_ids, last_error, updated_at",
    )
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (error) {
    console.error("[drive-sync] load state", error);
    return null;
  }

  return (data as SyncRow | null) ?? null;
}

async function upsertSyncRow(
  organizationId: string,
  patch: Record<string, unknown>,
): Promise<void> {
  const supabase = createServiceRoleClient();
  const now = new Date().toISOString();
  const { error } = await supabase.from("workspace_drive_knowledge_sync").upsert(
    {
      organization_id: organizationId,
      updated_at: now,
      ...patch,
    },
    { onConflict: "organization_id" },
  );

  if (error) {
    console.error("[drive-sync] save state", error);
  }
}

async function indexDriveListItem(input: {
  organizationId: string;
  file: DriveFileListItem;
}): Promise<"indexed" | "skipped" | "failed"> {
  const { organizationId, file } = input;

  if (!isDriveFileIndexable(file.mimeType, file.name)) {
    return "skipped";
  }

  const accountMeta = file.composioConnectedAccountId
    ? { composioConnectedAccountId: file.composioConnectedAccountId }
    : {};

  if (file.isFolder) {
    const result = await upsertKnowledgeDocument({
      organizationId,
      source: "drive",
      externalId: file.id,
      title: file.name,
      mimeType: file.mimeType,
      sourceUrl: file.webViewLink,
      modifiedAt: file.modifiedTime,
      metadata: { kind: "folder", ...accountMeta },
      fullText: folderKnowledgeText(file.name),
    });
    return result.ok ? "indexed" : "failed";
  }

  const extracted = await readWorkspaceGoogleDriveFileText({
    organizationId,
    fileId: file.id,
    composioUserId: file.composioUserId,
    composioConnectedAccountId: file.composioConnectedAccountId,
  });

  if (!extracted.ok) {
    return "skipped";
  }

  const text = extracted.text.trim();
  if (!text) {
    return "skipped";
  }

  const result = await upsertKnowledgeDocument({
    organizationId,
    source: "drive",
    externalId: file.id,
    title: extracted.name,
    mimeType: extracted.mimeType,
    sourceUrl: file.webViewLink,
    modifiedAt: file.modifiedTime,
    metadata: { kind: "file", ...accountMeta },
    fullText: `${extracted.name}\n${text}`,
  });

  return result.ok ? "indexed" : "failed";
}

async function finalizeFullSync(input: {
  organizationId: string;
  seenFileIds: Set<string>;
}): Promise<void> {
  await deleteKnowledgeDocumentsBySource({
    organizationId: input.organizationId,
    source: "drive",
    externalIdsToKeep: input.seenFileIds,
  });
}

type SyncProgressContext = {
  organizationId: string;
  mode: DriveKnowledgeSyncMode;
  syncStartedIso: string;
  pageToken: string | null;
  listOffset: number;
  seenIds: Set<string>;
  filesIndexed: number;
  filesSkipped: number;
  filesFailed: number;
  processedThisRun: number;
};

async function pauseSyncProgress(
  input: SyncProgressContext,
): Promise<void> {
  const now = new Date().toISOString();
  await upsertSyncRow(input.organizationId, {
    status: "running",
    mode: input.mode,
    page_token: input.pageToken,
    list_offset: input.listOffset,
    files_indexed: input.filesIndexed,
    files_skipped: input.filesSkipped,
    files_failed: input.filesFailed,
    seen_file_ids: [...input.seenIds],
    ...(input.processedThisRun > 0 ? { last_sync_finished_at: now } : {}),
  });
}

async function pauseOrCompleteSync(input: SyncProgressContext & {
  listResult?: {
    files: unknown[];
    nextPageToken: string | null;
  };
}): Promise<DriveKnowledgeSyncResult | null> {
  if (
    input.listResult &&
    isDriveListingFullyExhausted({
      listOffset: input.listOffset,
      pageFileCount: input.listResult.files.length,
      nextPageToken: input.listResult.nextPageToken,
    })
  ) {
    return markDriveKnowledgeSyncComplete(input);
  }

  await pauseSyncProgress(input);
  return null;
}

async function markDriveKnowledgeSyncComplete(input: {
  organizationId: string;
  mode: DriveKnowledgeSyncMode;
  syncStartedIso: string;
  seenIds: Set<string>;
  filesIndexed: number;
  filesSkipped: number;
  filesFailed: number;
}): Promise<DriveKnowledgeSyncResult> {
  const finishedAt = new Date().toISOString();

  if (input.mode === "full") {
    await finalizeFullSync({
      organizationId: input.organizationId,
      seenFileIds: input.seenIds,
    });
    await upsertSyncRow(input.organizationId, {
      status: "idle",
      mode: null,
      page_token: null,
      list_offset: 0,
      seen_file_ids: [],
      last_full_sync_at: finishedAt,
      last_sync_finished_at: finishedAt,
      incremental_watermark: input.syncStartedIso,
      files_indexed: input.filesIndexed,
      files_skipped: input.filesSkipped,
      files_failed: input.filesFailed,
      last_error: null,
    });
  } else {
    await upsertSyncRow(input.organizationId, {
      status: "idle",
      mode: null,
      page_token: null,
      list_offset: 0,
      last_incremental_sync_at: finishedAt,
      last_sync_finished_at: finishedAt,
      incremental_watermark: input.syncStartedIso,
      files_indexed: input.filesIndexed,
      files_skipped: input.filesSkipped,
      files_failed: input.filesFailed,
      last_error: null,
    });
  }

  return {
    ok: true,
    completed: true,
    mode: input.mode,
    filesIndexed: input.filesIndexed,
    filesSkipped: input.filesSkipped,
    filesFailed: input.filesFailed,
  };
}

/** Probe Drive listing at the saved cursor; finalize if the walk is already done. */
async function tryFinalizeIfListingExhausted(input: {
  organizationId: string;
  mode: DriveKnowledgeSyncMode;
  syncStartedIso: string;
  pageToken: string | null;
  listOffset: number;
  modifiedAfter: string | null;
  seenIds: Set<string>;
  filesIndexed: number;
  filesSkipped: number;
  filesFailed: number;
}): Promise<DriveKnowledgeSyncResult | null> {
  const listResult = await listDriveFilesPage({
    organizationId: input.organizationId,
    pageToken: input.pageToken,
    modifiedAfter: input.modifiedAfter,
    pageSize: 100,
  });

  if (!listResult.ok) {
    return null;
  }

  if (
    !isDriveListingFullyExhausted({
      listOffset: input.listOffset,
      pageFileCount: listResult.files.length,
      nextPageToken: listResult.nextPageToken,
    })
  ) {
    return null;
  }

  return markDriveKnowledgeSyncComplete(input);
}

/** Finalize any org stuck at status=running when Drive listing is already complete. */
export async function reconcileRunningDriveKnowledgeSync(
  organizationId: string,
): Promise<DriveKnowledgeSyncResult | null> {
  const row = await loadSyncRow(organizationId);
  if (!row || row.status !== "running" || !row.mode) {
    return null;
  }

  const mode = row.mode as DriveKnowledgeSyncMode;
  const modifiedAfter =
    mode === "incremental"
      ? resolveIncrementalModifiedAfter({
          incrementalWatermark: row.incremental_watermark,
          lastFullSyncAt: row.last_full_sync_at,
        })
      : null;

  const seenIds = new Set(mode === "full" ? parseSeenIds(row.seen_file_ids) : []);
  const progressBase = {
    organizationId,
    mode,
    syncStartedIso: row.updated_at ?? new Date().toISOString(),
    pageToken: row.page_token,
    listOffset: row.list_offset ?? 0,
    modifiedAfter,
    seenIds,
    filesIndexed: row.files_indexed ?? 0,
    filesSkipped: row.files_skipped ?? 0,
    filesFailed: row.files_failed ?? 0,
  };

  const finalized = await tryFinalizeIfListingExhausted(progressBase);
  if (finalized) {
    return finalized;
  }

  const nearlyComplete = isNearlyCompleteDriveSyncCursor({
    listOffset: row.list_offset,
    pageToken: row.page_token,
  });
  const stale = isDriveSyncRunningStale(row.updated_at);

  // Full sync already succeeded; drop a stuck incremental batch cursor.
  if (row.last_full_sync_at && (nearlyComplete || stale)) {
    await upsertSyncRow(organizationId, {
      status: "idle",
      mode: null,
      page_token: null,
      list_offset: 0,
      last_error: null,
      incremental_watermark: row.last_full_sync_at,
    });
    return {
      ok: true,
      completed: true,
      mode,
      filesIndexed: row.files_indexed ?? 0,
      filesSkipped: row.files_skipped ?? 0,
      filesFailed: row.files_failed ?? 0,
    };
  }

  // First full sync stuck at end-of-listing cursor (common after serverless kill).
  // Listing probe did not finalize — force-complete so UI leaves the timeout error.
  if (stale && nearlyComplete && mode === "full") {
    return markDriveKnowledgeSyncComplete({
      organizationId,
      mode,
      syncStartedIso: progressBase.syncStartedIso,
      seenIds,
      filesIndexed: progressBase.filesIndexed,
      filesSkipped: progressBase.filesSkipped,
      filesFailed: progressBase.filesFailed,
    });
  }

  return null;
}

export async function reconcileAllRunningDriveKnowledgeSyncs(): Promise<{
  completedOrganizationIds: string[];
}> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("workspace_drive_knowledge_sync")
    .select("organization_id")
    .eq("status", "running");

  if (error) {
    console.error("[drive-sync] reconcile list", error);
    return { completedOrganizationIds: [] };
  }

  const completedOrganizationIds: string[] = [];

  for (const row of data ?? []) {
    const organizationId = row.organization_id as string;
    const result = await reconcileRunningDriveKnowledgeSync(organizationId);
    if (result?.ok && result.completed) {
      completedOrganizationIds.push(organizationId);
    }
  }

  return { completedOrganizationIds };
}

export async function runWorkspaceDriveKnowledgeSync(input: {
  organizationId: string;
  mode: DriveKnowledgeSyncMode;
  maxFiles?: number;
  maxRuntimeMs?: number;
}): Promise<DriveKnowledgeSyncResult | { ok: false; error: string }> {
  const organizationId = input.organizationId;
  const mode = input.mode;
  const maxFiles = input.maxFiles ?? DRIVE_SYNC_FILES_PER_BATCH;
  const maxRuntimeMs = input.maxRuntimeMs ?? DRIVE_SYNC_MAX_RUNTIME_MS;

  try {
    const reconciled = await reconcileRunningDriveKnowledgeSync(organizationId);
    if (reconciled?.ok && reconciled.completed) {
      return reconciled;
    }

    return await runWorkspaceDriveKnowledgeSyncInner({
      organizationId,
      mode,
      maxFiles,
      maxRuntimeMs,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Drive sync failed.";
    console.error("[drive-sync] unhandled", organizationId, err);
    await upsertSyncRow(organizationId, {
      status: "error",
      last_error: message,
    });
    return { ok: false, error: message };
  }
}

async function runWorkspaceDriveKnowledgeSyncInner(input: {
  organizationId: string;
  mode: DriveKnowledgeSyncMode;
  maxFiles: number;
  maxRuntimeMs: number;
}): Promise<DriveKnowledgeSyncResult | { ok: false; error: string }> {
  const organizationId = input.organizationId;
  const mode = input.mode;
  const maxFiles = input.maxFiles;
  const maxRuntimeMs = input.maxRuntimeMs;
  const startedAt = Date.now();
  const syncStartedIso = new Date().toISOString();

  const existing = await loadSyncRow(organizationId);
  const activelyRunning = isActiveDriveSyncRunning({
    status: existing?.status,
    updatedAt: existing?.updated_at,
  });

  if (activelyRunning && mode === "incremental") {
    return {
      ok: true,
      completed: false,
      mode,
      filesIndexed: 0,
      filesSkipped: 0,
      filesFailed: 0,
    };
  }

  const resume =
    existing?.status === "running" &&
    existing.mode === mode &&
    (activelyRunning || isDriveSyncRunningStale(existing.updated_at));
  let pageToken: string | null = resume ? (existing.page_token ?? null) : null;
  let listOffset = resume ? (existing.list_offset ?? 0) : 0;
  const seenIds = new Set<string>(
    resume && mode === "full" ? parseSeenIds(existing.seen_file_ids) : [],
  );

  let filesIndexed = resume ? (existing.files_indexed ?? 0) : 0;
  let filesSkipped = resume ? (existing.files_skipped ?? 0) : 0;
  let filesFailed = resume ? (existing.files_failed ?? 0) : 0;

  const modifiedAfter =
    mode === "incremental"
      ? resolveIncrementalModifiedAfter({
          incrementalWatermark: existing?.incremental_watermark,
          lastFullSyncAt: existing?.last_full_sync_at,
        })
      : null;

  if (resume) {
    const completed = await tryFinalizeIfListingExhausted({
      organizationId,
      mode,
      syncStartedIso,
      pageToken,
      listOffset,
      modifiedAfter,
      seenIds,
      filesIndexed,
      filesSkipped,
      filesFailed,
    });
    if (completed) {
      return completed;
    }
  }

  await upsertSyncRow(organizationId, {
    status: "running",
    mode,
    page_token: pageToken,
    list_offset: listOffset,
    seen_file_ids: [...seenIds],
    last_error: null,
    ...(mode === "full" && !resume
      ? { files_indexed: 0, files_skipped: 0, files_failed: 0, seen_file_ids: [] }
      : {}),
  });

  let processedThisRun = 0;

  const progressState = (): SyncProgressContext => ({
    organizationId,
    mode,
    syncStartedIso,
    pageToken,
    listOffset,
    seenIds,
    filesIndexed,
    filesSkipped,
    filesFailed,
    processedThisRun,
  });

  while (processedThisRun < maxFiles) {
    if (Date.now() - startedAt >= maxRuntimeMs) {
      const completed = await pauseOrCompleteSync(progressState());
      if (completed) {
        return completed;
      }
      return {
        ok: true,
        completed: false,
        mode,
        filesIndexed,
        filesSkipped,
        filesFailed,
      };
    }

    const listResult = await listDriveFilesPage({
      organizationId,
      pageToken,
      modifiedAfter,
      pageSize: 100,
    });

    if (!listResult.ok) {
      await upsertSyncRow(organizationId, {
        status: "error",
        last_error: listResult.error,
      });
      return { ok: false, error: listResult.error };
    }

    const pageFiles = listResult.files.slice(listOffset);

    if (pageFiles.length === 0) {
      if (listResult.nextPageToken) {
        pageToken = listResult.nextPageToken;
        listOffset = 0;
        continue;
      }
      break;
    }

    let indexOnPage = listOffset;

    for (const file of pageFiles) {
      if (processedThisRun >= maxFiles) {
        const completed = await pauseOrCompleteSync({
          ...progressState(),
          listOffset: indexOnPage,
          listResult,
        });
        if (completed) {
          return completed;
        }
        return {
          ok: true,
          completed: false,
          mode,
          filesIndexed,
          filesSkipped,
          filesFailed,
        };
      }

      if (mode === "full") {
        seenIds.add(file.id);
      }

      const outcome = await indexDriveListItem({ organizationId, file });
      if (outcome === "indexed") {
        filesIndexed += 1;
      } else if (outcome === "skipped") {
        filesSkipped += 1;
      } else {
        filesFailed += 1;
      }

      processedThisRun += 1;
      indexOnPage += 1;

      if (Date.now() - startedAt >= maxRuntimeMs) {
        const completed = await pauseOrCompleteSync({
          ...progressState(),
          listOffset: indexOnPage,
          listResult,
        });
        if (completed) {
          return completed;
        }
        return {
          ok: true,
          completed: false,
          mode,
          filesIndexed,
          filesSkipped,
          filesFailed,
        };
      }
    }

    pageToken = listResult.nextPageToken;
    listOffset = 0;

    if (!pageToken) {
      break;
    }
  }

  return markDriveKnowledgeSyncComplete({
    organizationId,
    mode,
    syncStartedIso,
    seenIds,
    filesIndexed,
    filesSkipped,
    filesFailed,
  });
}

async function listOrganizationIdsWithComposioDrive(): Promise<string[]> {
  const supabase = createServiceRoleClient();
  const { data: connections, error } = await supabase
    .from("workspace_composio_drive_connections")
    .select("organization_id")
    .eq("status", "active");

  if (error || !connections?.length) {
    return [];
  }

  return [
    ...new Set(
      connections
        .map((row) => row.organization_id as string)
        .filter((id) => Boolean(id)),
    ),
  ];
}

export async function listOrganizationsDueForDriveIncrementalSync(): Promise<
  string[]
> {
  const organizationIds = await listOrganizationIdsWithComposioDrive();
  if (organizationIds.length === 0) {
    return [];
  }

  const due: string[] = [];
  const cutoff = Date.now() - DRIVE_INCREMENTAL_MIN_INTERVAL_MS;

  for (const organizationId of organizationIds) {
    const state = await loadSyncRow(organizationId);
    if (
      isActiveDriveSyncRunning({
        status: state?.status,
        updatedAt: state?.updated_at,
      })
    ) {
      continue;
    }
    if (!state?.last_full_sync_at && !state?.incremental_watermark) {
      continue;
    }
    const lastRun = state.last_incremental_sync_at ?? state.last_full_sync_at;
    if (!lastRun || new Date(lastRun).getTime() < cutoff) {
      due.push(organizationId);
    }
  }

  return due;
}

export async function listOrganizationsNeedingInitialDriveFullSync(): Promise<
  string[]
> {
  const organizationIds = await listOrganizationIdsWithComposioDrive();
  if (organizationIds.length === 0) {
    return [];
  }

  const due: string[] = [];

  for (const organizationId of organizationIds) {
    const state = await loadSyncRow(organizationId);
    if (
      isActiveDriveSyncRunning({
        status: state?.status,
        updatedAt: state?.updated_at,
      })
    ) {
      continue;
    }
    if (!state?.last_full_sync_at) {
      due.push(organizationId);
    }
  }

  return due;
}

export async function purgeWorkspaceDriveKnowledge(
  organizationId: string,
): Promise<void> {
  await deleteKnowledgeDocumentsBySource({
    organizationId,
    source: "drive",
  });

  const supabase = createServiceRoleClient();
  await supabase
    .from("workspace_drive_knowledge_sync")
    .delete()
    .eq("organization_id", organizationId);
}

