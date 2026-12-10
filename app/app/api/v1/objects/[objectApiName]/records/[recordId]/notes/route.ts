import type { NextRequest } from "next/server";

import { handleCreateNote, handleListNotes } from "@/lib/api/v1/handlers/notes";
import { handleApiRoute } from "@/lib/api/with-api-auth";

type RouteContext = {
  params: Promise<{ objectApiName: string; recordId: string }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  const { objectApiName, recordId } = await context.params;
  return handleApiRoute(request, (ctx) => handleListNotes(ctx, objectApiName, recordId));
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { objectApiName, recordId } = await context.params;
  return handleApiRoute(request, (ctx) => handleCreateNote(ctx, objectApiName, recordId));
}

export async function OPTIONS(request: NextRequest) {
  return handleApiRoute(request, async () => new Response(null, { status: 204 }));
}
