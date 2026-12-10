import { getMcpAuth } from "@/lib/mcp/context";
import type { McpToolResult } from "@/lib/mcp/helpers";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { logMcpInteraction, summarizeMcpToolInput } from "@/lib/workspace/workspace-logs";

export async function runMcpToolWithAudit<TInput, TResult extends McpToolResult>(
  toolName: string,
  input: TInput,
  handler: (input: TInput) => Promise<TResult>,
): Promise<TResult> {
  const auth = getMcpAuth();
  const started = Date.now();
  const inputSummary = summarizeMcpToolInput(
    toolName,
    (input ?? {}) as Record<string, unknown>,
  );

  try {
    const result = await handler(input);
    void logMcpInteraction(createServiceRoleClient(), {
      organizationId: auth.orgId,
      userId: auth.userId,
      connectionId: auth.connectionId,
      connectionName: auth.connectionName,
      toolName,
      status: "success",
      durationMs: Date.now() - started,
      inputSummary,
    }).catch((err) => {
      console.error("[workspace-logs] mcp", err);
    });
    return result;
  } catch (err) {
    const message = err instanceof Error ? err.message : "MCP tool failed.";
    void logMcpInteraction(createServiceRoleClient(), {
      organizationId: auth.orgId,
      userId: auth.userId,
      connectionId: auth.connectionId,
      connectionName: auth.connectionName,
      toolName,
      status: "error",
      durationMs: Date.now() - started,
      error: message,
      inputSummary,
    }).catch((logErr) => {
      console.error("[workspace-logs] mcp", logErr);
    });
    throw err;
  }
}
