import "server-only";

import { extractGmailBodyText } from "@/lib/integrations/google/gmail-body";
import {
  decodeGmailHeaderText,
  decodeGmailText,
} from "@/lib/integrations/google/gmail-text";
import type {
  GmailMessageDetail,
  GmailMessageSummary,
} from "@/lib/integrations/google/google-gmail-client";

import { executeComposioTool } from "../execute";
import {
  getPrimaryUserComposioConnection,
  getUserComposioConnectionById,
  listUserComposioConnections,
} from "../user-connections";

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function pickString(...values: unknown[]): string {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

function mapMessage(raw: unknown): GmailMessageSummary | null {
  const row = asRecord(raw);
  if (!row) return null;
  const nested =
    asRecord(row.message) ??
    asRecord(row.data) ??
    asRecord(row.response_data) ??
    null;
  const source = nested ?? row;
  const id = pickString(source.id, source.messageId, source.message_id, row.id, row.messageId);
  if (!id) return null;

  const payload = asRecord(source.payload) ?? asRecord(row.payload);
  const headers = Array.isArray(payload?.headers)
    ? (payload!.headers as unknown[])
    : Array.isArray(source.headers)
      ? (source.headers as unknown[])
      : [];
  const headerMap = new Map<string, string>();
  for (const header of headers) {
    const h = asRecord(header);
    if (!h) continue;
    const name = pickString(h.name, h.key).toLowerCase();
    const value = pickString(h.value, h.val);
    if (name && value) headerMap.set(name, value);
  }

  return {
    id,
    threadId: pickString(source.threadId, source.thread_id, row.threadId, row.thread_id),
    subject:
      decodeGmailHeaderText(
        pickString(source.subject, row.subject, headerMap.get("subject")) || "(No subject)",
      ),
    from: decodeGmailHeaderText(
      pickString(source.from, source.sender, row.from, row.sender, headerMap.get("from")),
    ),
    to: decodeGmailHeaderText(pickString(source.to, row.to, headerMap.get("to"))),
    date: pickString(
      source.date,
      source.internalDate,
      source.internal_date,
      row.date,
      row.internalDate,
      headerMap.get("date"),
    ),
    snippet: decodeGmailText(
      pickString(source.snippet, source.preview, source.bodyPreview, row.snippet, row.preview),
    ),
  };
}

function extractList(data: unknown): unknown[] {
  const row = asRecord(data);
  if (!row) return Array.isArray(data) ? data : [];
  for (const key of ["messages", "data", "items", "response_data", "response"]) {
    const value = row[key];
    if (Array.isArray(value)) return value;
    const nested = asRecord(value);
    if (nested) {
      for (const inner of ["messages", "data", "items"]) {
        if (Array.isArray(nested[inner])) return nested[inner] as unknown[];
      }
    }
  }
  return [];
}

export async function composioListGmailMessages(input: {
  organizationId: string;
  userId: string;
  query?: string;
  maxResults?: number;
}): Promise<
  | { ok: true; messages: GmailMessageSummary[] }
  | { ok: false; error: string; needsConnect?: boolean; needsReconnect?: boolean }
> {
  const connections = await listUserComposioConnections({
    organizationId: input.organizationId,
    userId: input.userId,
    toolkit: "gmail",
  });
  if (connections.length === 0) {
    return {
      ok: false,
      needsConnect: true,
      error: "Gmail is not connected. Open Personal → Connect.",
    };
  }

  const maxResults = Math.min(Math.max(input.maxResults ?? 20, 1), 50);
  const messages: GmailMessageSummary[] = [];
  const seen = new Set<string>();
  let anyAttemptSucceeded = false;
  const errors: string[] = [];

  for (const connection of connections) {
    const accountTag = connection.accountEmail
      ? `[${connection.accountEmail}] `
      : "";
    const result = await executeComposioTool({
      toolSlug: "GMAIL_FETCH_EMAILS",
      userId: connection.composioUserId,
      connectedAccountId: connection.composioConnectedAccountId,
      arguments: {
        query: input.query ?? "",
        max_results: maxResults,
      },
    });

    if (!result.ok) {
      // Try alternate slug used by some toolkit versions
      const alt = await executeComposioTool({
        toolSlug: "GMAIL_LIST_MESSAGES",
        userId: connection.composioUserId,
        connectedAccountId: connection.composioConnectedAccountId,
        arguments: {
          q: input.query ?? "",
          maxResults,
        },
      });
      if (!alt.ok) {
        errors.push(
          alt.error ?? result.error ?? `Gmail list failed for ${connection.accountEmail ?? "account"}`,
        );
        continue;
      }
      anyAttemptSucceeded = true;
      for (const item of extractList(alt.data)) {
        const mapped = mapMessage(item);
        if (mapped && !seen.has(`${connection.composioConnectedAccountId}:${mapped.id}`)) {
          seen.add(`${connection.composioConnectedAccountId}:${mapped.id}`);
          messages.push({
            ...mapped,
            snippet: `${accountTag}${mapped.snippet}`.trim(),
            subject: `${accountTag}${mapped.subject}`.trim(),
          });
        }
      }
      continue;
    }

    anyAttemptSucceeded = true;
    for (const item of extractList(result.data)) {
      const mapped = mapMessage(item);
      if (mapped && !seen.has(`${connection.composioConnectedAccountId}:${mapped.id}`)) {
        seen.add(`${connection.composioConnectedAccountId}:${mapped.id}`);
        messages.push({
          ...mapped,
          snippet: `${accountTag}${mapped.snippet}`.trim(),
          subject: `${accountTag}${mapped.subject}`.trim(),
        });
      }
    }
  }

  if (!anyAttemptSucceeded) {
    return {
      ok: false,
      needsReconnect: true,
      error:
        errors.filter(Boolean).join("; ") ||
        "Gmail list failed on all connected accounts. Reconnect Gmail under Personal → Connect.",
    };
  }

  return { ok: true, messages: messages.slice(0, maxResults * Math.max(connections.length, 1)) };
}

export async function composioGetGmailMessage(input: {
  organizationId: string;
  userId: string;
  messageId: string;
}): Promise<
  | { ok: true; message: GmailMessageDetail }
  | { ok: false; error: string; needsConnect?: boolean; needsReconnect?: boolean }
> {
  const connections = await listUserComposioConnections({
    organizationId: input.organizationId,
    userId: input.userId,
    toolkit: "gmail",
  });
  if (connections.length === 0) {
    return {
      ok: false,
      needsConnect: true,
      error: "Gmail is not connected.",
    };
  }

  for (const connection of connections) {
    const result = await executeComposioTool({
      toolSlug: "GMAIL_FETCH_MESSAGE_BY_MESSAGE_ID",
      userId: connection.composioUserId,
      connectedAccountId: connection.composioConnectedAccountId,
      arguments: { message_id: input.messageId },
    });
    const alt =
      result.ok
        ? result
        : await executeComposioTool({
            toolSlug: "GMAIL_GET_MESSAGE",
            userId: connection.composioUserId,
            connectedAccountId: connection.composioConnectedAccountId,
            arguments: { id: input.messageId, format: "full" },
          });
    if (!alt.ok) continue;
    const rawPayload = alt.data;
    const mapped =
      mapMessage(rawPayload) ?? mapMessage(extractList(rawPayload)[0]);
    if (!mapped) continue;
    const { bodyText } = extractGmailBodyText(rawPayload);
    return {
      ok: true,
      message: {
        ...mapped,
        bodyText: bodyText || mapped.snippet,
      },
    };
  }

  return { ok: false, error: "Message not found in connected Gmail accounts." };
}

export async function composioSendGmailMessage(input: {
  organizationId: string;
  userId: string;
  to: string;
  cc?: string[];
  subject: string;
  bodyText: string;
  threadId?: string;
  inReplyToMessageId?: string;
  /** Prefer this Composio connection (From account). Falls back to primary. */
  connectionId?: string;
}): Promise<
  | { ok: true; messageId: string; threadId: string }
  | { ok: false; error: string; needsConnect?: boolean }
> {
  const selected = input.connectionId?.trim()
    ? await getUserComposioConnectionById({
        organizationId: input.organizationId,
        userId: input.userId,
        connectionId: input.connectionId.trim(),
        toolkit: "gmail",
      })
    : null;
  const primary =
    selected ??
    (await getPrimaryUserComposioConnection({
      organizationId: input.organizationId,
      userId: input.userId,
      toolkit: "gmail",
    }));
  if (!primary) {
    return {
      ok: false,
      needsConnect: true,
      error: "Gmail is not connected.",
    };
  }

  const cc = (input.cc ?? []).map((email) => email.trim()).filter(Boolean);
  const threadId = input.threadId?.trim() || undefined;
  const isReply = Boolean(threadId);

  const argumentsPayload: Record<string, unknown> = {
    recipient_email: input.to,
    body: input.bodyText,
    ...(cc.length > 0 ? { cc } : {}),
  };

  // In-thread replies use the reply tool (subject is taken from the thread).
  // New mail uses send with an explicit subject.
  let result;
  if (isReply) {
    result = await executeComposioTool({
      toolSlug: "GMAIL_REPLY_TO_THREAD",
      userId: primary.composioUserId,
      connectedAccountId: primary.composioConnectedAccountId,
      arguments: {
        ...argumentsPayload,
        thread_id: threadId,
        ...(input.inReplyToMessageId?.trim()
          ? { message_id: input.inReplyToMessageId.trim() }
          : {}),
      },
    });
    if (!result.ok) {
      // Fallback: some toolkit versions only expose send with thread_id.
      result = await executeComposioTool({
        toolSlug: "GMAIL_SEND_EMAIL",
        userId: primary.composioUserId,
        connectedAccountId: primary.composioConnectedAccountId,
        arguments: {
          ...argumentsPayload,
          subject: input.subject,
          thread_id: threadId,
        },
      });
    }
  } else {
    result = await executeComposioTool({
      toolSlug: "GMAIL_SEND_EMAIL",
      userId: primary.composioUserId,
      connectedAccountId: primary.composioConnectedAccountId,
      arguments: {
        ...argumentsPayload,
        subject: input.subject,
      },
    });
  }

  if (!result.ok) {
    return { ok: false, error: result.error ?? "Failed to send email." };
  }

  const row = asRecord(result.data) ?? {};
  const nested = asRecord(row.response_data) ?? asRecord(row.data) ?? {};
  return {
    ok: true,
    messageId:
      pickString(row.id, row.messageId, row.message_id, nested.id, nested.messageId) ||
      "composio",
    threadId:
      pickString(
        row.threadId,
        row.thread_id,
        nested.threadId,
        nested.thread_id,
        threadId,
      ) || "composio",
  };
}
