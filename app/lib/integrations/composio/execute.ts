import "server-only";

import { getComposioClient } from "./client";

export type ComposioToolExecuteResult = {
  ok: boolean;
  data: unknown;
  error: string | null;
  logId?: string;
};

export async function executeComposioTool(input: {
  toolSlug: string;
  userId: string;
  connectedAccountId: string;
  arguments?: Record<string, unknown>;
  version?: string;
}): Promise<ComposioToolExecuteResult> {
  const composio = getComposioClient();
  try {
    const result = await composio.tools.execute(input.toolSlug, {
      userId: input.userId,
      connectedAccountId: input.connectedAccountId,
      arguments: input.arguments ?? {},
      ...(input.version
        ? { version: input.version }
        : { dangerouslySkipVersionCheck: true }),
    });

    const errorText =
      typeof result.error === "string" && result.error.trim()
        ? result.error
        : result.successful === false
          ? "Integration tool execution failed."
          : null;

    return {
      ok: !errorText,
      data: result.data ?? result,
      error: errorText,
      logId: typeof result.logId === "string" ? result.logId : undefined,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Integration tool execution failed.";
    return { ok: false, data: null, error: message };
  }
}

export async function revokeComposioConnectedAccount(
  connectedAccountId: string,
): Promise<void> {
  const composio = getComposioClient();
  try {
    await composio.connectedAccounts.delete(connectedAccountId);
  } catch (err) {
    console.warn("[composio] revoke/delete connected account", connectedAccountId, err);
  }
}
