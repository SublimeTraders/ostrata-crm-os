import { NextResponse } from "next/server";

import { processBlogCron } from "@/lib/blog/process-blog-cron";
import { verifyCronSecret } from "@/lib/cron/verify-cron-secret";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  console.log("[cron/blog-publish] started", new Date().toISOString());

  if (!process.env.CRON_SECRET?.trim()) {
    console.error("[cron/blog-publish] CRON_SECRET is not configured");
    return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 503 });
  }

  if (!verifyCronSecret(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createServiceRoleClient();
  const result = await processBlogCron(supabase);

  console.log("[cron/blog-publish] finished", result);

  return NextResponse.json({ ok: true, ...result });
}
