import { NextResponse } from "next/server";

import { requirePilotActor } from "@/lib/operations/pilot-thread-auth";
import { userCanAccessPilotThread } from "@/lib/operations/pilot-thread-access";
import {
  pinPilotThreadForUser,
  unpinPilotThreadForUser,
} from "@/lib/operations/pilot-thread-pins-db";

function unauthorized() {
  return NextResponse.json({ ok: false, error: "not_authenticated" }, { status: 401 });
}

type RouteContext = {
  params: Promise<{ threadId: string }>;
};

export async function PUT(request: Request, context: RouteContext) {
  const actor = await requirePilotActor();
  if (!actor) {
    return unauthorized();
  }

  const { threadId } = await context.params;
  let body: { pinned?: boolean };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_body" }, { status: 400 });
  }

  if (typeof body.pinned !== "boolean") {
    return NextResponse.json({ ok: false, error: "invalid_body" }, { status: 400 });
  }

  const allowed = await userCanAccessPilotThread(
    actor.service,
    actor.membership.organizationId,
    threadId,
    actor.user.id,
  );

  if (!allowed) {
    return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
  }

  const result = body.pinned
    ? await pinPilotThreadForUser(actor.service, threadId, actor.user.id)
    : await unpinPilotThreadForUser(actor.service, threadId, actor.user.id);

  if (!result.ok) {
    return NextResponse.json({ ok: false, error: "pin_failed" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
