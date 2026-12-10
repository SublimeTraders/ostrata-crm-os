import {
  composioGetGmailMessage,
  composioListGmailMessages,
  composioSendGmailMessage,
} from "@/lib/integrations/composio/adapters/gmail";

export type GmailMessageSummary = {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  to: string;
  date: string;
  snippet: string;
};

export type GmailMessageDetail = GmailMessageSummary & {
  bodyText: string;
};

export async function listUserGmailMessages(input: {
  organizationId: string;
  userId: string;
  query?: string;
  maxResults?: number;
}): Promise<
  | { ok: true; messages: GmailMessageSummary[] }
  | {
      ok: false;
      error: string;
      needsConnect?: boolean;
      needsReconnect?: boolean;
      needsScopeUpgrade?: boolean;
    }
> {
  return composioListGmailMessages(input);
}

export async function getUserGmailMessage(input: {
  organizationId: string;
  userId: string;
  messageId: string;
}): Promise<
  | { ok: true; message: GmailMessageDetail }
  | {
      ok: false;
      error: string;
      needsConnect?: boolean;
      needsReconnect?: boolean;
      needsScopeUpgrade?: boolean;
    }
> {
  return composioGetGmailMessage(input);
}

export async function sendUserGmailMessage(input: {
  organizationId: string;
  userId: string;
  to: string;
  cc?: string[];
  subject: string;
  body: string;
  threadId?: string;
  inReplyToMessageId?: string;
  connectionId?: string;
}): Promise<
  | { ok: true; messageId: string; threadId: string }
  | { ok: false; error: string; needsConnect?: boolean; needsScopeUpgrade?: boolean }
> {
  const sent = await composioSendGmailMessage({
    organizationId: input.organizationId,
    userId: input.userId,
    to: input.to,
    cc: input.cc,
    subject: input.subject,
    bodyText: input.body,
    threadId: input.threadId,
    inReplyToMessageId: input.inReplyToMessageId,
    connectionId: input.connectionId,
  });
  if (!sent.ok) return sent;
  return {
    ok: true,
    messageId: sent.messageId,
    threadId: sent.threadId,
  };
}
