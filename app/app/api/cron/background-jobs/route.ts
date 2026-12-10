import { NextResponse } from "next/server";

import { verifyCronSecret } from "@/lib/cron/verify-cron-secret";
import { runScheduledDriveKnowledgeSync } from "@/lib/cron/scheduled-drive-knowledge-sync";
import { dispatchDueWorkspaceExports } from "@/lib/export/dispatch-due-exports";
import { purgeExpiredExportFiles } from "@/lib/export/purge-expired-exports";
import { purgeWorkspaceLogs } from "@/lib/workspace/workspace-logs";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

/**
 * Optional manual trigger (not scheduled). Pro crons use the dedicated routes in
 * vercel.json. Useful for debugging: GET with Authorization: Bearer CRON_SECRET
 */
export async function GET(request: Request) {
  console.log("[cron/background-jobs] started", new Date().toISOString());

  if (!process.env.CRON_SECRET?.trim()) {
    console.error("[cron/background-jobs] CRON_SECRET is not configured");
    return NextResponse.json(
      { error: "CRON_SECRET not configured" },
      { status: 503 },
    );
  }

  if (!verifyCronSecret(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [drive, exports, logsResult, exportPurge] = await Promise.all([
    runScheduledDriveKnowledgeSync(),
    dispatchDueWorkspaceExports(),
    purgeWorkspaceLogs(),
    purgeExpiredExportFiles(),
  ]);

  const payload = {
    ok: true,
    drive,
    exports,
    logs: {
      activityDeleted: logsResult.activityDeleted,
      mcpDeleted: logsResult.mcpDeleted,
    },
    exportPurge: {
      purged: exportPurge.purged,
      errors: exportPurge.errors,
    },
  };

  console.log("[cron/background-jobs] finished", {
    driveProcessed: drive.processed,
    exportsDispatched: exports.dispatched,
  });

  return NextResponse.json(payload);
}
