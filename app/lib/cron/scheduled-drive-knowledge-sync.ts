import {
  isDriveSyncRunningStale,
  orderDriveSyncCronOrganizations,
  planDriveSyncCronBatch,
} from "@/lib/pilot/knowledge/drive-sync-config";
import {
  listOrganizationsDueForDriveIncrementalSync,
  listOrganizationsNeedingInitialDriveFullSync,
  loadSyncRow,
  reconcileAllRunningDriveKnowledgeSyncs,
  runWorkspaceDriveKnowledgeSync,
} from "@/lib/pilot/knowledge/sync-drive-knowledge";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

const MAX_ORGS_PER_RUN = 5;

export async function runScheduledDriveKnowledgeSync(forcedOrgId?: string | null): Promise<{
  ok: true;
  processed: number;
  perOrgRuntimeMs?: number;
  perOrgMaxFiles?: number;
  results: Array<{
    organizationId: string;
    mode: string;
    completed: boolean;
    filesIndexed: number;
    filesSkipped: number;
    filesFailed: number;
    error?: string;
  }>;
}> {
  const reconciled = await reconcileAllRunningDriveKnowledgeSyncs();
  if (reconciled.completedOrganizationIds.length > 0) {
    console.info(
      "[drive-sync-cron] reconciled completed orgs",
      reconciled.completedOrganizationIds,
    );
  }

  if (forcedOrgId) {
    const existing = await loadSyncRow(forcedOrgId);
    const mode =
      existing?.status === "running" && existing.mode === "incremental"
        ? "incremental"
        : "full";
    const result = await runWorkspaceDriveKnowledgeSync({
      organizationId: forcedOrgId,
      mode,
    });
    if (!result.ok) {
      return {
        ok: true,
        processed: 1,
        results: [
          {
            organizationId: forcedOrgId,
            mode: "full",
            completed: false,
            filesIndexed: 0,
            filesSkipped: 0,
            filesFailed: 0,
            error: result.error,
          },
        ],
      };
    }

    return {
      ok: true,
      processed: 1,
      results: [
        {
          organizationId: forcedOrgId,
          mode: result.mode,
          completed: result.completed,
          filesIndexed: result.filesIndexed,
          filesSkipped: result.filesSkipped,
          filesFailed: result.filesFailed,
        },
      ],
    };
  }

  const supabase = createServiceRoleClient();

  const { data: runningSyncs } = await supabase
    .from("workspace_drive_knowledge_sync")
    .select("organization_id, mode, updated_at, list_offset, page_token")
    .eq("status", "running")
    .limit(MAX_ORGS_PER_RUN * 2);

  const nearlyCompleteOrgIds = (runningSyncs ?? [])
    .filter((row) => {
      const listOffset = row.list_offset as number | null;
      const pageToken = row.page_token as string | null;
      return row.mode === "full" && (listOffset ?? 0) > 0 && !pageToken?.trim();
    })
    .map((row) => row.organization_id as string);

  const activeResumeOrgIds = (runningSyncs ?? [])
    .filter(
      (row) =>
        !isDriveSyncRunningStale(row.updated_at as string | null | undefined),
    )
    .map((row) => row.organization_id as string);

  const staleResumeOrgIds = (runningSyncs ?? [])
    .filter((row) =>
      isDriveSyncRunningStale(row.updated_at as string | null | undefined),
    )
    .map((row) => row.organization_id as string);

  const initialFull = await listOrganizationsNeedingInitialDriveFullSync();
  const dueIncremental = await listOrganizationsDueForDriveIncrementalSync();
  const orgIds = orderDriveSyncCronOrganizations({
    nearlyCompleteOrgIds,
    activeResumeOrgIds,
    staleResumeOrgIds,
    initialFull,
    dueIncremental,
    maxOrgs: MAX_ORGS_PER_RUN,
  });

  const { perOrgRuntimeMs, perOrgMaxFiles } = planDriveSyncCronBatch(orgIds.length);

  const results: Array<{
    organizationId: string;
    mode: string;
    completed: boolean;
    filesIndexed: number;
    filesSkipped: number;
    filesFailed: number;
    error?: string;
  }> = [];

  for (const organizationId of orgIds) {
    const runningRow = runningSyncs?.find(
      (row) => (row.organization_id as string) === organizationId,
    );
    const shouldResumeRunning =
      activeResumeOrgIds.includes(organizationId) ||
      staleResumeOrgIds.includes(organizationId);
    const mode =
      shouldResumeRunning && runningRow?.mode
        ? (runningRow.mode as "full" | "incremental")
        : shouldResumeRunning || initialFull.includes(organizationId)
          ? "full"
          : "incremental";
    const result = await runWorkspaceDriveKnowledgeSync({
      organizationId,
      mode,
      maxFiles: perOrgMaxFiles,
      maxRuntimeMs: perOrgRuntimeMs,
    });

    if (!result.ok) {
      results.push({
        organizationId,
        mode,
        completed: false,
        filesIndexed: 0,
        filesSkipped: 0,
        filesFailed: 0,
        error: result.error,
      });
      continue;
    }

    results.push({
      organizationId,
      mode: result.mode,
      completed: result.completed,
      filesIndexed: result.filesIndexed,
      filesSkipped: result.filesSkipped,
      filesFailed: result.filesFailed,
    });
  }

  return {
    ok: true,
    processed: results.length,
    perOrgRuntimeMs,
    perOrgMaxFiles,
    results,
  };
}
