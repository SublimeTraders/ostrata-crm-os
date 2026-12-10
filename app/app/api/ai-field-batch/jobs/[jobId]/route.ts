import { NextResponse } from "next/server";

import { getAiFieldBatchJobStatusAction } from "@/app/[locale]/dashboard/(configure)/ai-and-agents/actions";
import { requireWorkspaceAdminApi } from "@/lib/workspace/require-workspace-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ jobId: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const auth = await requireWorkspaceAdminApi();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { jobId } = await context.params;
  const result = await getAiFieldBatchJobStatusAction(jobId);
  if (!result.ok) {
    return NextResponse.json(result, { status: 404 });
  }

  return NextResponse.json(result);
}
