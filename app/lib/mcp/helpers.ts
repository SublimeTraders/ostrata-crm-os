import type { NextRequest } from "next/server";

import type { ApiHandlerContext } from "@/lib/api/with-api-auth";
import type { McpAuthContext } from "@/lib/mcp/context";

export type McpToolResult = {
  content: { type: "text"; text: string }[];
  isError?: true;
};

export function mcpTextResult(data: unknown): McpToolResult {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
  };
}

export function mcpErrorResult(message: string): McpToolResult {
  return {
    isError: true as const,
    content: [{ type: "text" as const, text: message }],
  };
}

export async function parseHandlerJson<T>(response: Response): Promise<
  | { ok: true; data: T; status: number }
  | { ok: false; message: string; status: number }
> {
  const status = response.status;
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    return { ok: false, message: "Invalid response from server.", status };
  }

  if (!response.ok) {
    const err =
      body &&
      typeof body === "object" &&
      "error" in body &&
      body.error &&
      typeof body.error === "object" &&
      "message" in body.error
        ? String((body.error as { message?: string }).message)
        : `Request failed (${status}).`;
    return { ok: false, message: err, status };
  }

  return { ok: true, data: body as T, status };
}

export function toApiHandlerContext(
  auth: McpAuthContext,
  options?: { method?: string; body?: unknown },
): ApiHandlerContext {
  const method = options?.method ?? "GET";
  const init: RequestInit = { method };
  if (options?.body !== undefined) {
    init.body = JSON.stringify(options.body);
    init.headers = { "Content-Type": "application/json" };
  }

  return {
    auth: {
      orgId: auth.orgId,
      keyId: auth.connectionId,
      profileId: auth.profileId,
      keyName: auth.connectionName,
      actorUserId: auth.userId,
      capabilities: auth.capabilities,
    },
    request: new Request("https://ostrata.internal/api/mcp", init) as NextRequest,
  };
}
