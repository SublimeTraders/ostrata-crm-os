import { NextResponse } from "next/server";

import { buildProtectedResourceMetadata } from "@/lib/mcp/oauth/metadata";
import { resolveRequestOrigin } from "@/lib/mcp/oauth/urls";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const origin = resolveRequestOrigin(request);
  return NextResponse.json(buildProtectedResourceMetadata(origin), {
    headers: {
      "Cache-Control": "public, max-age=300",
    },
  });
}
