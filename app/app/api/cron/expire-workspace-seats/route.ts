import { NextResponse } from "next/server";

import { verifyCronSecret } from "@/lib/cron/verify-cron-secret";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { expireDueSeats } from "@/lib/workspace/seats";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Clears expired seat assignments and demotes members to guest. */
export async function GET(request: Request) {
  if (!verifyCronSecret(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const service = createServiceRoleClient();
  const demoted = await expireDueSeats(service);

  return NextResponse.json({ ok: true, demoted });
}
