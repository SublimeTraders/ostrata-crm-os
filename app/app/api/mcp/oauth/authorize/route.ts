import { handleMcpOAuthAuthorize } from "@/lib/mcp/oauth/handle-authorize";

export const runtime = "nodejs";

export async function GET(request: Request) {
  return handleMcpOAuthAuthorize(request);
}
