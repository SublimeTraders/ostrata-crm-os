import { NextResponse } from "next/server";

import { resolveEmailProvider } from "@/lib/notifications/email";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type HealthChecks = {
  database?: boolean;
  env: {
    siteUrl: boolean;
    supabaseUrl: boolean;
    emailProvider: string;
  };
};

/**
 * Liveness / config probe for self-hosted operators.
 * Never returns secret values — only presence flags and provider name.
 */
export async function GET() {
  const checks: HealthChecks = {
    env: {
      siteUrl: Boolean(process.env.NEXT_PUBLIC_SITE_URL?.trim()),
      supabaseUrl: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()),
      emailProvider: resolveEmailProvider(),
    },
  };

  try {
    const service = createServiceRoleClient();
    const { error } = await service
      .from("platform_admins")
      .select("user_id")
      .limit(1);
    checks.database = !error;
    if (error) {
      console.error("[health] database check", error.message);
    }
  } catch (err) {
    checks.database = false;
    const message = err instanceof Error ? err.message : "unknown";
    console.error("[health] database check", message);
  }

  const ok =
    checks.database === true &&
    checks.env.siteUrl &&
    checks.env.supabaseUrl;

  return NextResponse.json(
    { ok, checks },
    { status: ok ? 200 : 503 },
  );
}
