import { NextResponse } from "next/server";

import { getAppLocale } from "@/lib/i18n/locale";
import { requirePilotActor } from "@/lib/operations/pilot-thread-auth";
import {
  createPilotThreadForActor,
  listPilotThreadsForActor,
  prefetchPilotThreadListsForActor,
} from "@/lib/operations/pilot-threads-service";
import type { PilotThreadListMode } from "@/lib/operations/types";

function unauthorized() {
  return NextResponse.json({ ok: false, error: "not_authenticated" }, { status: 401 });
}

export async function GET(request: Request) {
  const actor = await requirePilotActor();
  if (!actor) {
    return unauthorized();
  }

  const url = new URL(request.url);
  if (url.searchParams.get("prefetch") === "1") {
    const lists = await prefetchPilotThreadListsForActor(actor);
    return NextResponse.json({ ok: true, ...lists });
  }

  const mode = (url.searchParams.get("mode") ?? "personal") as PilotThreadListMode;
  if (mode !== "personal" && mode !== "shared") {
    return NextResponse.json({ ok: false, error: "invalid_mode" }, { status: 400 });
  }

  const threads = await listPilotThreadsForActor(actor, mode);
  return NextResponse.json({ ok: true, threads });
}

export async function POST() {
  const actor = await requirePilotActor();
  if (!actor) {
    return unauthorized();
  }

  const locale = await getAppLocale();
  const thread = await createPilotThreadForActor(actor, locale);
  if (!thread) {
    return NextResponse.json({ ok: false, error: "create_failed" }, { status: 500 });
  }

  return NextResponse.json({ ok: true, thread });
}
