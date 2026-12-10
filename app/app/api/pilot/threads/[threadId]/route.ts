import { NextResponse } from "next/server";

import { getAppLocale } from "@/lib/i18n/locale";
import { getDefaultPilotThreadTitle } from "@/lib/operations/pilot-thread-default-title";
import { requirePilotActor } from "@/lib/operations/pilot-thread-auth";
import {
  getPilotThreadForActor,
  savePilotThreadForActor,
} from "@/lib/operations/pilot-threads-service";
import type { PilotCreateDraft, PilotMessage } from "@/lib/operations/types";

function unauthorized() {
  return NextResponse.json({ ok: false, error: "not_authenticated" }, { status: 401 });
}

type RouteContext = {
  params: Promise<{ threadId: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const actor = await requirePilotActor();
  if (!actor) {
    return unauthorized();
  }

  const { threadId } = await context.params;
  const thread = await getPilotThreadForActor(actor, threadId);
  if (!thread) {
    return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, thread });
}

export async function PUT(request: Request, context: RouteContext) {
  const actor = await requirePilotActor();
  if (!actor) {
    return unauthorized();
  }

  const { threadId } = await context.params;
  let body: {
    title?: string;
    titleManuallySet?: boolean;
    messages?: PilotMessage[];
    createDraft?: PilotCreateDraft | null;
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_body" }, { status: 400 });
  }

  const locale = await getAppLocale();
  const thread = await savePilotThreadForActor(actor, {
    threadId,
    title: body.title ?? getDefaultPilotThreadTitle(locale),
    titleManuallySet: Boolean(body.titleManuallySet),
    messages: body.messages ?? [],
    createDraft: body.createDraft ?? null,
  });

  if (!thread) {
    return NextResponse.json({ ok: false, error: "save_failed" }, { status: 500 });
  }

  return NextResponse.json({ ok: true, thread });
}

export async function DELETE(_request: Request, context: RouteContext) {
  const actor = await requirePilotActor();
  if (!actor) {
    return unauthorized();
  }

  const { threadId } = await context.params;
  const { data: row } = await actor.service
    .from("pilot_threads")
    .select("owner_user_id")
    .eq("id", threadId)
    .eq("organization_id", actor.membership.organizationId)
    .maybeSingle();

  if (!row || row.owner_user_id !== actor.user.id) {
    return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });
  }

  const { error } = await actor.service
    .from("pilot_threads")
    .delete()
    .eq("id", threadId)
    .eq("organization_id", actor.membership.organizationId);

  if (error) {
    console.error("[pilot-threads] delete", error);
    return NextResponse.json({ ok: false, error: "delete_failed" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
