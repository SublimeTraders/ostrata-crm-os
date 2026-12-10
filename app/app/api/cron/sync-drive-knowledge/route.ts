import { NextResponse } from "next/server";

import { verifyCronSecret } from "@/lib/cron/verify-cron-secret";
import { runScheduledDriveKnowledgeSync } from "@/lib/cron/scheduled-drive-knowledge-sync";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

/** Scheduled by vercel.json every 6h. Also callable manually (Run / curl). */
export async function GET(request: Request) {
  console.log("[cron/sync-drive-knowledge] started", new Date().toISOString());

  if (!process.env.CRON_SECRET?.trim()) {
    console.error("[cron/sync-drive-knowledge] CRON_SECRET is not configured");
    return NextResponse.json(
      { error: "CRON_SECRET not configured" },
      { status: 503 },
    );
  }

  if (!verifyCronSecret(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const forcedOrgId = request.headers.get("x-drive-sync-org")?.trim();
  const result = await runScheduledDriveKnowledgeSync(forcedOrgId);
  return NextResponse.json(result);
}
