import { NextResponse } from "next/server";

import { requirePilotActor } from "@/lib/operations/pilot-thread-auth";
import { runPilotTurnForActor } from "@/lib/operations/pilot-turn-service";
import type { PilotChatThread } from "@/lib/operations/types";

function unauthorized() {
  return NextResponse.json({ ok: false, error: "not_authenticated" }, { status: 401 });
}

export async function POST(request: Request) {
  const actor = await requirePilotActor();
  if (!actor) {
    return unauthorized();
  }

  let body: {
    userText?: string;
    thread?: Pick<PilotChatThread, "messages" | "createDraft">;
    threadId?: string;
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_body" }, { status: 400 });
  }

  if (!body.userText?.trim() || !body.thread) {
    return NextResponse.json({ ok: false, error: "invalid_body" }, { status: 400 });
  }

  const result = await runPilotTurnForActor(actor, {
    userText: body.userText,
    thread: body.thread,
    threadId: body.threadId,
  });

  return NextResponse.json(result);
}
