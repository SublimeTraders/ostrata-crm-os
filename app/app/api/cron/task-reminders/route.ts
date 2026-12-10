import { NextResponse } from "next/server";

import { verifyCronSecret } from "@/lib/cron/verify-cron-secret";
import { processTaskReminders } from "@/lib/notifications/task-reminders";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  console.log("[cron/task-reminders] started", new Date().toISOString());

  if (!process.env.CRON_SECRET?.trim()) {
    console.error("[cron/task-reminders] CRON_SECRET is not configured");
    return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 503 });
  }

  if (!verifyCronSecret(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createServiceRoleClient();
  const result = await processTaskReminders(supabase);

  console.log("[cron/task-reminders] finished", result);

  return NextResponse.json({ ok: true, ...result });
}
