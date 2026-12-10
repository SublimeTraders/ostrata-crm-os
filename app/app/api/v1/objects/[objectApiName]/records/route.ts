import type { NextRequest } from "next/server";

import {
  handleCreateRecord,
  handleListRecords,
} from "@/lib/api/v1/handlers/records";
import { handleApiRoute } from "@/lib/api/with-api-auth";

type RouteContext = { params: Promise<{ objectApiName: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { objectApiName } = await context.params;
  return handleApiRoute(request, (ctx) => handleListRecords(ctx, objectApiName));
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { objectApiName } = await context.params;
  return handleApiRoute(request, (ctx) => handleCreateRecord(ctx, objectApiName));
}

export async function OPTIONS(request: NextRequest, context: RouteContext) {
  const { objectApiName } = await context.params;
  return handleApiRoute(request, (ctx) => handleListRecords(ctx, objectApiName));
}
