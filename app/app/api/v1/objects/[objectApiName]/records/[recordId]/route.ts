import type { NextRequest } from "next/server";

import {
  handleDeleteRecord,
  handleGetRecord,
  handleUpdateRecord,
} from "@/lib/api/v1/handlers/records";
import { handleApiRoute } from "@/lib/api/with-api-auth";

type RouteContext = {
  params: Promise<{ objectApiName: string; recordId: string }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  const { objectApiName, recordId } = await context.params;
  return handleApiRoute(request, (ctx) =>
    handleGetRecord(ctx, objectApiName, recordId),
  );
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { objectApiName, recordId } = await context.params;
  return handleApiRoute(request, (ctx) =>
    handleUpdateRecord(ctx, objectApiName, recordId),
  );
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const { objectApiName, recordId } = await context.params;
  return handleApiRoute(request, (ctx) =>
    handleDeleteRecord(ctx, objectApiName, recordId),
  );
}

export async function OPTIONS(request: NextRequest, context: RouteContext) {
  const { objectApiName, recordId } = await context.params;
  return handleApiRoute(request, (ctx) =>
    handleGetRecord(ctx, objectApiName, recordId),
  );
}
