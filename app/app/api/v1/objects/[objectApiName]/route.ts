import type { NextRequest } from "next/server";

import {
  handleDeleteObject,
  handleGetObject,
  handleUpdateObject,
} from "@/lib/api/v1/handlers/objects";
import { handleApiRoute } from "@/lib/api/with-api-auth";

type RouteContext = { params: Promise<{ objectApiName: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { objectApiName } = await context.params;
  return handleApiRoute(request, (ctx) => handleGetObject(ctx, objectApiName));
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { objectApiName } = await context.params;
  return handleApiRoute(request, (ctx) => handleUpdateObject(ctx, objectApiName));
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const { objectApiName } = await context.params;
  return handleApiRoute(request, (ctx) => handleDeleteObject(ctx, objectApiName));
}

export async function OPTIONS(request: NextRequest, context: RouteContext) {
  const { objectApiName } = await context.params;
  return handleApiRoute(request, (ctx) => handleGetObject(ctx, objectApiName));
}
