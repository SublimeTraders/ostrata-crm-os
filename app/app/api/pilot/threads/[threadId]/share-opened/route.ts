import { NextResponse } from "next/server";

import { requirePilotActor } from "@/lib/operations/pilot-thread-auth";

function unauthorized() {
  return NextResponse.json({ ok: false, error: "not_authenticated" }, { status: 401 });
}

type RouteContext = {
  params: Promise<{ threadId: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  const actor = await requirePilotActor();
  if (!actor) {
    return unauthorized();
  }

  const { threadId } = await context.params;
  const { data: share, error: fetchError } = await actor.service
    .from("pilot_thread_shares")
    .select("opened_at")
    .eq("thread_id", threadId)
    .eq("user_id", actor.user.id)
    .maybeSingle();

  if (fetchError || !share) {
    return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
  }

  if (share.opened_at) {
    return NextResponse.json({ ok: true });
  }

  const now = new Date().toISOString();
  const { error } = await actor.service
    .from("pilot_thread_shares")
    .update({ opened_at: now })
    .eq("thread_id", threadId)
    .eq("user_id", actor.user.id)
    .is("opened_at", null);

  if (error) {
    console.error("[pilot-threads] mark share opened", error);
    return NextResponse.json({ ok: false, error: "update_failed" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
