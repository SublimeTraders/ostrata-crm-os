import type { NextRequest } from "next/server";

import {
  handleDeleteField,
  handleGetField,
  handleUpdateField,
} from "@/lib/api/v1/handlers/fields";
import { handleApiRoute } from "@/lib/api/with-api-auth";

type RouteContext = {
  params: Promise<{ objectApiName: string; fieldApiName: string }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  const { objectApiName, fieldApiName } = await context.params;
  return handleApiRoute(request, (ctx) =>
    handleGetField(ctx, objectApiName, fieldApiName),
  );
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { objectApiName, fieldApiName } = await context.params;
  return handleApiRoute(request, (ctx) =>
    handleUpdateField(ctx, objectApiName, fieldApiName),
  );
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const { objectApiName, fieldApiName } = await context.params;
  return handleApiRoute(request, (ctx) =>
    handleDeleteField(ctx, objectApiName, fieldApiName),
  );
}

export async function OPTIONS(request: NextRequest, context: RouteContext) {
  const { objectApiName, fieldApiName } = await context.params;
  return handleApiRoute(request, (ctx) =>
    handleGetField(ctx, objectApiName, fieldApiName),
  );
}
