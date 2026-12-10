import type { McpAuthContext } from "@/lib/mcp/context";
import { authenticateMcpRequest } from "@/lib/mcp/authenticate-mcp-request";

export function parseBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization")?.trim();
  if (!header) {
    return null;
  }

  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match?.[1]?.trim() ?? null;
}

/** @deprecated Use authenticateMcpRequest — kept for tests importing omk_-only path name. */
export async function authenticateMcpKeyRequest(
  request: Request,
): Promise<McpAuthContext | null> {
  return authenticateMcpRequest(request);
}
