import { runExportJobNow } from "@/app/[locale]/dashboard/(configure)/export/actions";
import { requireWorkspaceAdminApi } from "@/lib/workspace/require-workspace-admin";

export const runtime = "nodejs";
export const maxDuration = 300;

type RouteContext = {
  params: Promise<{ jobId: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const auth = await requireWorkspaceAdminApi();
  if (!auth.ok) {
    return Response.json({ error: auth.error }, { status: auth.status });
  }

  const { jobId } = await context.params;
  const waitUntil = (request as Request & { waitUntil?: (promise: Promise<unknown>) => void })
    .waitUntil;

  const work = runExportJobNow(jobId).catch((error) => {
    console.error("[export/run]", error);
  });

  if (typeof waitUntil === "function") {
    waitUntil(work);
    return Response.json({ accepted: true, jobId }, { status: 202 });
  }

  await work;
  return Response.json({ accepted: true, jobId });
}
