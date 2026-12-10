import "server-only";

import type { PilotEmailComposeFromAccount } from "@/lib/operations/types";

import {
  getPrimaryUserComposioConnection,
  listUserComposioConnections,
} from "./user-connections";

export type EffectiveGmailStatus = {
  gmailConnected: boolean;
  gmailReadAvailable: boolean;
  gmailSendAvailable: boolean;
  googleAccountEmail: string | null;
  /** Active Gmail accounts available as From senders. */
  fromAccounts: PilotEmailComposeFromAccount[];
  /** Primary (or first) connection id for default From selection. */
  primaryConnectionId: string | null;
  provider: "composio" | "none";
};

function accountLabel(row: {
  id: string;
  accountEmail: string | null;
  accountLabel: string | null;
  composioConnectedAccountId: string;
  isPrimary: boolean;
}): PilotEmailComposeFromAccount {
  return {
    connectionId: row.id,
    email:
      row.accountEmail?.trim() ||
      row.accountLabel?.trim() ||
      row.composioConnectedAccountId,
    isPrimary: row.isPrimary,
  };
}

/** Gmail availability for compose / Pilot via Composio connections. */
export async function getEffectiveGmailStatus(input: {
  organizationId: string;
  userId: string;
}): Promise<EffectiveGmailStatus> {
  const composioAccounts = await listUserComposioConnections({
    organizationId: input.organizationId,
    userId: input.userId,
    toolkit: "gmail",
  });
  if (composioAccounts.length === 0) {
    return {
      gmailConnected: false,
      gmailReadAvailable: false,
      gmailSendAvailable: false,
      googleAccountEmail: null,
      fromAccounts: [],
      primaryConnectionId: null,
      provider: "none",
    };
  }
  const primary =
    (await getPrimaryUserComposioConnection({
      organizationId: input.organizationId,
      userId: input.userId,
      toolkit: "gmail",
    })) ?? composioAccounts[0];
  const fromAccounts = composioAccounts.map(accountLabel);
  return {
    gmailConnected: true,
    gmailReadAvailable: true,
    gmailSendAvailable: true,
    googleAccountEmail: primary?.accountEmail ?? fromAccounts[0]?.email ?? null,
    fromAccounts,
    primaryConnectionId: primary?.id ?? fromAccounts[0]?.connectionId ?? null,
    provider: "composio",
  };
}
