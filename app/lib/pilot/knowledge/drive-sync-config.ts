import { escapeDriveQueryValue } from "@/lib/integrations/google/drive-query";

/** Max Drive RAG chunks injected into Pilot context per turn. */
export const DRIVE_RAG_CHUNK_LIMIT = 10;

/** Files processed per sync invocation (cron / background). */
export const DRIVE_SYNC_FILES_PER_BATCH = 75;

/** Stop a sync batch after this wall time to fit serverless limits. */
export const DRIVE_SYNC_MAX_RUNTIME_MS = 240_000;

/** Treat running sync as stale after no heartbeat (updated_at) for this long. */
export const DRIVE_SYNC_STALE_RUNNING_MS = 10 * 60 * 1000;

/** Minimum gap between manual Drive index refreshes (workspace admins). */
export const DRIVE_MANUAL_REFRESH_COOLDOWN_MS = 60 * 60 * 1000;

export type DriveManualRefreshPhase = "never" | "running" | "idle" | "error";

/** Whether a workspace admin may click "Refresh index" (UI + server). */
export function isDriveIndexRefreshClickable(input: {
  phase: DriveManualRefreshPhase;
  lastSyncFinishedAt: string | null;
  now?: number;
}): boolean {
  if (input.phase === "running") {
    return false;
  }
  if (input.phase === "error") {
    return true;
  }
  return canManualRefreshDriveIndex({
    lastSyncFinishedAt: input.lastSyncFinishedAt,
    phase: input.phase,
    now: input.now,
  });
}

export function canManualRefreshDriveIndex(input: {
  /** Set when a sync batch finishes and status becomes idle (à jour). */
  lastSyncFinishedAt: string | null;
  phase?: DriveManualRefreshPhase;
  now?: number;
}): boolean {
  if (input.phase === "error" || input.phase === "never") {
    return true;
  }
  if (!input.lastSyncFinishedAt) {
    return true;
  }
  const lastMs = new Date(input.lastSyncFinishedAt).getTime();
  if (Number.isNaN(lastMs)) {
    return true;
  }
  const now = input.now ?? Date.now();
  return now - lastMs >= DRIVE_MANUAL_REFRESH_COOLDOWN_MS;
}

/** When the hourly manual-refresh window opens again (null if no prior idle finish). */
export function getDriveIndexRefreshCooldownExpiresAt(
  lastSyncFinishedAt: string | null,
): Date | null {
  if (!lastSyncFinishedAt) {
    return null;
  }
  const lastMs = new Date(lastSyncFinishedAt).getTime();
  if (Number.isNaN(lastMs)) {
    return null;
  }
  return new Date(lastMs + DRIVE_MANUAL_REFRESH_COOLDOWN_MS);
}

export function isDriveSyncRunningStale(
  updatedAt: string | null | undefined,
  now = Date.now(),
): boolean {
  if (!updatedAt) {
    return true;
  }
  const updatedMs = new Date(updatedAt).getTime();
  if (Number.isNaN(updatedMs)) {
    return true;
  }
  return now - updatedMs >= DRIVE_SYNC_STALE_RUNNING_MS;
}

export function isActiveDriveSyncRunning(input: {
  status: string | null | undefined;
  updatedAt: string | null | undefined;
  now?: number;
}): boolean {
  return (
    input.status === "running" &&
    !isDriveSyncRunningStale(input.updatedAt, input.now)
  );
}

export const DRIVE_SYNC_STALE_RUNNING_ERROR =
  "Drive indexing timed out. Use Refresh index to retry.";

/** True when the Drive list cursor is past the final file on the final page. */
export function isDriveListingPageExhausted(input: {
  listOffset: number;
  pageFileCount: number;
  nextPageToken: string | null | undefined;
}): boolean {
  // Offset past the page length also counts — Composio page sizes can shrink
  // between batches, leaving a saved cursor beyond the current page.
  return (
    input.listOffset >= Math.max(input.pageFileCount, 0) &&
    !input.nextPageToken?.trim()
  );
}

export function isDriveListingFullyExhausted(input: {
  listOffset: number;
  pageFileCount: number;
  nextPageToken: string | null | undefined;
}): boolean {
  if (input.pageFileCount === 0 && !input.nextPageToken?.trim()) {
    return true;
  }
  return isDriveListingPageExhausted(input);
}

/** Saved cursor on the final Drive page (no next page token). */
export function isNearlyCompleteDriveSyncCursor(input: {
  listOffset: number | null | undefined;
  pageToken: string | null | undefined;
}): boolean {
  return (input.listOffset ?? 0) > 0 && !input.pageToken?.trim();
}

export function resolveIncrementalModifiedAfter(input: {
  incrementalWatermark: string | null | undefined;
  lastFullSyncAt: string | null | undefined;
}): string | null {
  const watermark = input.incrementalWatermark?.trim();
  if (watermark) {
    return watermark;
  }
  const lastFullSyncAt = input.lastFullSyncAt?.trim();
  return lastFullSyncAt || null;
}

/** Wall-clock budget for one multi-org cron invocation (under route maxDuration). */
export const DRIVE_SYNC_CRON_WALL_BUDGET_MS = 280_000;

export function orderDriveSyncCronOrganizations(input: {
  nearlyCompleteOrgIds: string[];
  activeResumeOrgIds: string[];
  staleResumeOrgIds: string[];
  initialFull: string[];
  dueIncremental: string[];
  maxOrgs: number;
}): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];
  const add = (ids: string[]) => {
    for (const id of ids) {
      if (!seen.has(id)) {
        seen.add(id);
        ordered.push(id);
      }
    }
  };

  // Nearly-done full syncs first (e.g. list cursor at end of Drive) — cheap to finalize.
  add(input.nearlyCompleteOrgIds);
  add(input.staleResumeOrgIds);
  add(input.initialFull.filter((id) => !input.activeResumeOrgIds.includes(id)));
  add(
    input.dueIncremental.filter(
      (id) =>
        !input.activeResumeOrgIds.includes(id) &&
        !input.staleResumeOrgIds.includes(id) &&
        !input.nearlyCompleteOrgIds.includes(id),
    ),
  );
  add(
    input.activeResumeOrgIds.filter((id) => !input.nearlyCompleteOrgIds.includes(id)),
  );
  add(input.initialFull);
  add(input.dueIncremental);

  return ordered.slice(0, input.maxOrgs);
}

export function planDriveSyncCronBatch(orgCount: number): {
  perOrgRuntimeMs: number;
  perOrgMaxFiles: number;
} {
  const slots = Math.max(orgCount, 1);
  const perOrgRuntimeMs = Math.min(
    DRIVE_SYNC_MAX_RUNTIME_MS,
    Math.floor(DRIVE_SYNC_CRON_WALL_BUDGET_MS / slots),
  );
  const perOrgMaxFiles = Math.max(
    10,
    Math.min(
      DRIVE_SYNC_FILES_PER_BATCH,
      Math.ceil(
        (perOrgRuntimeMs / DRIVE_SYNC_MAX_RUNTIME_MS) * DRIVE_SYNC_FILES_PER_BATCH,
      ),
    ),
  );

  return { perOrgRuntimeMs, perOrgMaxFiles };
}

/** Minimum gap between incremental sync runs for the same org (cron). */
export const DRIVE_INCREMENTAL_MIN_INTERVAL_MS = 6 * 60 * 60 * 1000;

export const DRIVE_FOLDER_MIME = "application/vnd.google-apps.folder";

const INDEXABLE_EXPORT_MIMES = new Set([
  "application/vnd.google-apps.document",
  "application/vnd.google-apps.spreadsheet",
  "application/vnd.google-apps.presentation",
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

const SKIPPED_MIME_PREFIXES = ["image/", "video/", "audio/"];

export function isDriveFileIndexable(mimeType: string, name: string): boolean {
  if (mimeType === DRIVE_FOLDER_MIME) {
    return true;
  }
  if (INDEXABLE_EXPORT_MIMES.has(mimeType)) {
    return true;
  }
  if (mimeType.startsWith("text/")) {
    return true;
  }
  if (name.toLowerCase().endsWith(".pdf")) {
    return true;
  }
  for (const prefix of SKIPPED_MIME_PREFIXES) {
    if (mimeType.startsWith(prefix)) {
      return false;
    }
  }
  return false;
}

export function buildDriveSyncListQuery(input: {
  accessFilter: string;
  modifiedAfter?: string | null;
}): string {
  const parts = [input.accessFilter];
  const modifiedAfter = input.modifiedAfter?.trim();
  if (modifiedAfter) {
    parts.push(`modifiedTime > '${escapeDriveQueryValue(modifiedAfter)}'`);
  }
  return parts.join(" and ");
}

export function folderKnowledgeText(name: string): string {
  return `Google Drive folder: ${name}\nUse search_google_drive with folder_id to list contents.`;
}
