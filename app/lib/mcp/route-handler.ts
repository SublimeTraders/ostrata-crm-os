import { createMcpHandler } from "mcp-handler";

import { authenticateMcpRequest } from "@/lib/mcp/authenticate-mcp-request";
import { mcpAuthStorage } from "@/lib/mcp/context";
import { buildMcpUnauthorizedResponse } from "@/lib/mcp/oauth/unauthorized-response";
import { registerOstrataMcpTools } from "@/lib/mcp/register-tools";

const mcpHandler = createMcpHandler(
  (server) => {
    registerOstrataMcpTools(server);
  },
  {
    serverInfo: {
      name: "ostrata",
      version: "1.0.0",
    },
  },
  {
    basePath: "/api",
    maxDuration: 120,
    verboseLogs: process.env.NODE_ENV === "development",
  },
);

async function withMcpAuth(request: Request): Promise<Response> {
  const auth = await authenticateMcpRequest(request);
  if (!auth) {
    return buildMcpUnauthorizedResponse(request);
  }

  return mcpAuthStorage.run(auth, () => mcpHandler(request));
}

export const GET = withMcpAuth;
export const POST = withMcpAuth;
export const DELETE = withMcpAuth;
