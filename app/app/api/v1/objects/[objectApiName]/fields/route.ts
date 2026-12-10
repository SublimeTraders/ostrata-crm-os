import type { NextRequest } from "next/server";

import {
  handleCreateField,
  handleListFields,
} from "@/lib/api/v1/handlers/fields";
import { handleApiRoute } from "@/lib/api/with-api-auth";

type RouteContext = { params: Promise<{ objectApiName: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { objectApiName } = await context.params;
  return handleApiRoute(request, (ctx) => handleListFields(ctx, objectApiName));
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { objectApiName } = await context.params;
  return handleApiRoute(request, (ctx) => handleCreateField(ctx, objectApiName));
}

export async function OPTIONS(request: NextRequest, context: RouteContext) {
  const { objectApiName } = await context.params;
  return handleApiRoute(request, (ctx) => handleListFields(ctx, objectApiName));
}
