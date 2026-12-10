import { NextResponse } from "next/server";

import { runImportJobNow } from "@/app/[locale]/dashboard/(configure)/import/actions";
import { requireWorkspaceAdminApi } from "@/lib/workspace/require-workspace-admin";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ jobId: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const auth = await requireWorkspaceAdminApi();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { jobId } = await context.params;
  const waitUntil = (request as Request & { waitUntil?: (promise: Promise<unknown>) => void })
    .waitUntil;

  const work = runImportJobNow(jobId).catch((error) => {
    console.error("[import/run]", error);
  });

  if (typeof waitUntil === "function") {
    waitUntil(work);
    return NextResponse.json({ accepted: true, jobId }, { status: 202 });
  }

  await work;
  return NextResponse.json({ accepted: true, jobId });
}
