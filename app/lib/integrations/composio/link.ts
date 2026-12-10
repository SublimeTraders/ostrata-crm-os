import "server-only";

import { getComposioClient } from "./client";
import {
  composioUserIdForDrive,
  composioUserIdForPersonal,
  getComposioAuthConfigId,
  type ComposioToolkit,
} from "./env";
import { countActiveUserComposioConnections } from "./user-connections";
import { listWorkspaceComposioDriveConnections } from "./workspace-drive-connections";

export async function createComposioConnectLink(input: {
  toolkit: ComposioToolkit;
  organizationId: string;
  userId: string;
  callbackUrl: string;
}): Promise<{ redirectUrl: string; connectionRequestId: string }> {
  const composio = getComposioClient();
  const authConfigId = getComposioAuthConfigId(input.toolkit);

  let composioUserId: string;
  let allowMultiple = false;

  if (input.toolkit === "googledrive") {
    composioUserId = composioUserIdForDrive(input.organizationId);
    const existing = await listWorkspaceComposioDriveConnections(input.organizationId);
    allowMultiple = existing.length > 0;
  } else {
    composioUserId = composioUserIdForPersonal(input.userId);
    const count = await countActiveUserComposioConnections({
      organizationId: input.organizationId,
      userId: input.userId,
      toolkit: input.toolkit,
    });
    allowMultiple = count > 0;
  }

  const connectionRequest = await composio.connectedAccounts.link(
    composioUserId,
    authConfigId,
    {
      callbackUrl: input.callbackUrl,
      allowMultiple,
    },
  );

  const redirectUrl = connectionRequest.redirectUrl;
  if (!redirectUrl) {
    throw new Error("Connect did not return a redirect URL.");
  }

  return {
    redirectUrl,
    connectionRequestId: connectionRequest.id,
  };
}

export async function waitForComposioConnection(
  connectionRequestId: string,
  timeoutMs = 90_000,
): Promise<{
  id: string;
  status: string;
  accountEmail: string | null;
}> {
  const composio = getComposioClient();
  const account = await composio.connectedAccounts.waitForConnection(
    connectionRequestId,
    timeoutMs,
  );

  const state = account.state as
    | { val?: Record<string, unknown> }
    | Record<string, unknown>
    | undefined;
  const val =
    state && typeof state === "object" && "val" in state
      ? (state.val as Record<string, unknown> | undefined)
      : undefined;

  const emailCandidates = [
    val?.email,
    val?.user_email,
    val?.account_email,
    (account as { email?: string }).email,
  ];
  const accountEmail =
    emailCandidates.find((v): v is string => typeof v === "string" && v.includes("@")) ??
    null;

  return {
    id: account.id,
    status: String(account.status ?? "ACTIVE"),
    accountEmail,
  };
}
