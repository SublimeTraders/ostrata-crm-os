import { NextResponse } from "next/server";

import { buildAuthorizationServerMetadata } from "@/lib/mcp/oauth/metadata";
import { resolveRequestOrigin } from "@/lib/mcp/oauth/urls";

export async function handleMcpOAuthAuthorizationServerMetadata(
  request: Request,
): Promise<Response> {
  const origin = resolveRequestOrigin(request);
  return NextResponse.json(buildAuthorizationServerMetadata(origin), {
    headers: {
      "Cache-Control": "public, max-age=300",
    },
  });
}
