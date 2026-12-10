import type { NextRequest } from "next/server";

import { handleGetImportJob, handleRunImportJob } from "@/lib/api/v1/handlers/import-jobs";
import { handleApiRoute } from "@/lib/api/with-api-auth";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ jobId: string }>;
};

export async function POST(request: NextRequest, context: RouteContext) {
  const { jobId } = await context.params;
  return handleApiRoute(request, (ctx) => handleRunImportJob(ctx, jobId));
}

export async function OPTIONS(request: NextRequest, context: RouteContext) {
  const { jobId } = await context.params;
  return handleApiRoute(request, (ctx) => handleGetImportJob(ctx, jobId));
}
