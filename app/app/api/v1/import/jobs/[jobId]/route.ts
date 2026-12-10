import type { NextRequest } from "next/server";

import {
  handleDeleteImportJob,
  handleGetImportJob,
  handleUpdateImportJob,
} from "@/lib/api/v1/handlers/import-jobs";
import { handleApiRoute } from "@/lib/api/with-api-auth";

type RouteContext = {
  params: Promise<{ jobId: string }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  const { jobId } = await context.params;
  return handleApiRoute(request, (ctx) => handleGetImportJob(ctx, jobId));
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { jobId } = await context.params;
  return handleApiRoute(request, (ctx) => handleUpdateImportJob(ctx, jobId));
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const { jobId } = await context.params;
  return handleApiRoute(request, (ctx) => handleDeleteImportJob(ctx, jobId));
}

export async function OPTIONS(request: NextRequest, context: RouteContext) {
  const { jobId } = await context.params;
  return handleApiRoute(request, (ctx) => handleGetImportJob(ctx, jobId));
}
