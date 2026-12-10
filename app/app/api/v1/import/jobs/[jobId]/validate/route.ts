import type { NextRequest } from "next/server";

import { handleGetImportJob, handleValidateImportJob } from "@/lib/api/v1/handlers/import-jobs";
import { handleApiRoute } from "@/lib/api/with-api-auth";

type RouteContext = {
  params: Promise<{ jobId: string }>;
};

export async function POST(request: NextRequest, context: RouteContext) {
  const { jobId } = await context.params;
  return handleApiRoute(request, (ctx) => handleValidateImportJob(ctx, jobId));
}

export async function OPTIONS(request: NextRequest, context: RouteContext) {
  const { jobId } = await context.params;
  return handleApiRoute(request, (ctx) => handleGetImportJob(ctx, jobId));
}
