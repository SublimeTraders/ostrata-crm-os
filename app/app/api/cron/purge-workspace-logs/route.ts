import { NextResponse } from "next/server";

import { verifyCronSecret } from "@/lib/cron/verify-cron-secret";
import { purgeExpiredExportFiles } from "@/lib/export/purge-expired-exports";
import { purgeWorkspaceLogs } from "@/lib/workspace/workspace-logs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!verifyCronSecret(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [logsResult, exportResult] = await Promise.all([
    purgeWorkspaceLogs(),
    purgeExpiredExportFiles(),
  ]);

  return NextResponse.json({
    ok: true,
    activityDeleted: logsResult.activityDeleted,
    mcpDeleted: logsResult.mcpDeleted,
    exportFilesPurged: exportResult.purged,
    exportPurgeErrors: exportResult.errors,
  });
}
