import type { NextRequest } from "next/server";

import { handleDeleteNote } from "@/lib/api/v1/handlers/notes";
import { handleApiRoute } from "@/lib/api/with-api-auth";

type RouteContext = {
  params: Promise<{ objectApiName: string; recordId: string; noteId: string }>;
};

export async function DELETE(request: NextRequest, context: RouteContext) {
  const { objectApiName, recordId, noteId } = await context.params;
  return handleApiRoute(request, (ctx) =>
    handleDeleteNote(ctx, objectApiName, recordId, noteId),
  );
}

export async function OPTIONS(request: NextRequest) {
  return handleApiRoute(request, async () => new Response(null, { status: 204 }));
}
