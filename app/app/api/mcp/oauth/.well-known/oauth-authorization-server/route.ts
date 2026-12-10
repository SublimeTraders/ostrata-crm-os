import { handleMcpOAuthAuthorizationServerMetadata } from "@/lib/mcp/oauth/handle-authorization-server-metadata";

export const runtime = "nodejs";

export async function GET(request: Request) {
  return handleMcpOAuthAuthorizationServerMetadata(request);
}
