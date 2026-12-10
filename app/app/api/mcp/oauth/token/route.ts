import { handleMcpOAuthToken } from "@/lib/mcp/oauth/handle-token";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return handleMcpOAuthToken(request);
}
