import { after } from "next/server";

import { getAiFieldBatchPageLocaleAction } from "@/app/[locale]/dashboard/(configure)/ai-and-agents/actions";
import { runAiFieldBatchJobCore } from "@/lib/ai/run-ai-field-batch-core";
import { requireWorkspaceAdminApi } from "@/lib/workspace/require-workspace-admin";

export const runtime = "nodejs";
export const maxDuration = 300;

type RouteContext = {
  params: Promise<{ jobId: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  const auth = await requireWorkspaceAdminApi();
  if (!auth.ok) {
    return Response.json({ error: auth.error }, { status: auth.status });
  }

  const { jobId } = await context.params;
  const locale = await getAiFieldBatchPageLocaleAction();

  after(() =>
    runAiFieldBatchJobCore({
      organizationId: auth.membership.organizationId,
      userId: auth.membership.userId,
      jobId,
      locale,
    }).catch((error) => {
      console.error("[ai-field-batch/run]", error);
    }),
  );

  return Response.json({ accepted: true, jobId }, { status: 202 });
}
