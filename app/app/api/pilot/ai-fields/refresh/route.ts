import { NextResponse } from "next/server";

import { executeAiFieldRefreshRequest } from "@/lib/ai/run-ai-field-refresh-request";
import { getAppLocale } from "@/lib/i18n/locale";
import { assertCanUpdateRecord } from "@/lib/operations/member-record-permissions";
import { requirePilotActor } from "@/lib/operations/pilot-thread-auth";
import { loadPilotSchemas } from "@/lib/workspace/pilot-records";
import { getMemberPermissionCapabilities } from "@/lib/workspace/member-permissions";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

function unauthorized() {
  return NextResponse.json({ ok: false, error: "not_authenticated" }, { status: 401 });
}

export async function POST(request: Request) {
  const actor = await requirePilotActor();
  if (!actor) {
    return unauthorized();
  }

  let body: {
    schemaId?: string;
    recordId?: string;
    threadId?: string;
    fieldApiNames?: string[];
    includeActorGmail?: boolean;
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_body" }, { status: 400 });
  }

  const schemaId = body.schemaId?.trim();
  const recordId = body.recordId?.trim();
  if (!schemaId || !recordId) {
    return NextResponse.json({ ok: false, error: "invalid_body" }, { status: 400 });
  }

  const locale = await getAppLocale();
  const organizationId = actor.membership.organizationId;

  const capabilities = await getMemberPermissionCapabilities(
    actor.service,
    organizationId,
    actor.user.id,
  );
  const updateDenied = assertCanUpdateRecord(capabilities, schemaId);
  if (updateDenied) {
    return NextResponse.json({ ok: false, error: updateDenied }, { status: 403 });
  }

  const { schemas, error: schemaError } = await loadPilotSchemas(
    actor.service,
    organizationId,
  );
  if (schemaError) {
    return NextResponse.json({ ok: false, error: schemaError }, { status: 500 });
  }

  const schema = schemas.find((item) => item.id === schemaId);
  if (!schema) {
    return NextResponse.json({ ok: false, error: "Object type not found." }, { status: 404 });
  }

  const result = await executeAiFieldRefreshRequest({
    supabase: actor.service,
    organizationId,
    userId: actor.user.id,
    schema,
    schemas,
    recordId,
    locale,
    fieldApiNames: body.fieldApiNames,
    includeActorGmail: body.includeActorGmail === true,
    threadId: body.threadId,
  }).catch((error: unknown) => {
    console.error("[ai-fields] refresh route error", error);
    return {
      ok: false as const,
      error: error instanceof Error ? error.message : "AI field refresh failed.",
    };
  });

  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: 500 });
  }

  if (!result.refreshOk) {
    return NextResponse.json(
      { ok: false, error: result.error, record: result.record },
      { status: 500 },
    );
  }

  return NextResponse.json({
    ok: true,
    record: result.record,
    threadId: body.threadId?.trim() ?? null,
  });
}
