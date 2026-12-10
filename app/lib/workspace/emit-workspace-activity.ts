import type { PilotHandlerResult } from "@/lib/operations/pilot-message-handler";
import type { PilotMessageMeta, PilotToolCall } from "@/lib/operations/types";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { PilotRecordWebhookContext } from "@/lib/workspace/pilot-records";
import {
  buildPilotTurnQueryMetadata,
  logWorkspaceActivity,
  trimWorkspaceLogMetadata,
  WORKSPACE_ACTIVITY_ACTION,
  WORKSPACE_ACTIVITY_CATEGORY,
} from "@/lib/workspace/workspace-logs";
import type { WebhookEventSource } from "@/lib/workspace/webhook-types";

export type PilotChatChannel = "operations" | "telegram" | "live_view";

function logActivitySafe(
  entry: Parameters<typeof logWorkspaceActivity>[1],
): void {
  const service = createServiceRoleClient();
  void logWorkspaceActivity(service, entry).catch((err) => {
    console.error("[workspace-logs] activity", err);
  });
}

export function emitRecordCrudLog(input: {
  organizationId: string;
  userId?: string | null;
  schema: CustomObjectSchemaListItem;
  recordId: string;
  operation: "create" | "update" | "delete";
  recordName?: string | null;
  changedFields?: string[];
  webhookContext?: PilotRecordWebhookContext;
  actorUserId?: string | null;
}): void {
  const source: WebhookEventSource = input.webhookContext?.source ?? "operations";
  const actorId =
    input.webhookContext?.actorUserId ?? input.actorUserId ?? input.userId ?? null;

  logActivitySafe({
    organizationId: input.organizationId,
    userId: actorId,
    category: WORKSPACE_ACTIVITY_CATEGORY.CRUD,
    action:
      input.operation === "create"
        ? WORKSPACE_ACTIVITY_ACTION.RECORD_CREATE
        : input.operation === "update"
          ? WORKSPACE_ACTIVITY_ACTION.RECORD_UPDATE
          : WORKSPACE_ACTIVITY_ACTION.RECORD_DELETE,
    source,
    metadata: trimWorkspaceLogMetadata({
      objectApiName: input.schema.apiName,
      recordId: input.recordId,
      operation: input.operation,
      recordName: input.recordName?.trim() || undefined,
      changedFields: input.changedFields?.length ? input.changedFields.slice(0, 10) : undefined,
    }),
  });
}

function extractRecordOpsFromMeta(meta: PilotMessageMeta | undefined): Array<{
  op: string;
  objectApiName?: string;
  recordId?: string;
}> {
  if (!meta) {
    return [];
  }

  if (meta.type === "record_created") {
    return [
      {
        op: "create",
        objectApiName: meta.schemaName,
        recordId: meta.recordId,
      },
    ];
  }

  return [];
}

function inferTurnKind(input: {
  userText: string;
  result: PilotHandlerResult;
  usedGuide?: boolean;
  usedSlash?: boolean;
}): string {
  if (input.usedGuide) {
    return "guide";
  }
  if (input.usedSlash || input.result.createDraft) {
    return "slash";
  }
  if (input.result.toolCalls?.some((t) => /record|upsert|delete/i.test(t.name))) {
    return "crud";
  }
  if (input.result.meta?.type === "record_created") {
    return "crud";
  }
  return "ai";
}

export function emitPilotChatTurnLog(input: {
  organizationId: string;
  userId: string;
  channel: PilotChatChannel;
  threadId?: string | null;
  viewId?: string | null;
  userText: string;
  result: PilotHandlerResult;
  usedGuide?: boolean;
  usedSlash?: boolean;
}): void {
  const source: WebhookEventSource =
    input.channel === "live_view" ? "live_view" : input.channel === "telegram" ? "pilot" : "operations";

  const tools = (input.result.toolCalls ?? [])
    .map((t: PilotToolCall) => t.name)
    .filter(Boolean)
    .slice(0, 10);

  const recordOps = extractRecordOpsFromMeta(input.result.meta);
  const turnKind = inferTurnKind(input);
  const queryMeta = buildPilotTurnQueryMetadata(input.userText);

  logActivitySafe({
    organizationId: input.organizationId,
    userId: input.userId,
    category: WORKSPACE_ACTIVITY_CATEGORY.CHAT,
    action: WORKSPACE_ACTIVITY_ACTION.PILOT_TURN,
    source,
    metadata: trimWorkspaceLogMetadata({
      channel: input.channel,
      threadId: input.threadId ?? undefined,
      viewId: input.viewId ?? undefined,
      turnKind,
      slashCommand: queryMeta.slashCommand,
      slashArgs: queryMeta.slashArgs,
      userQuery: queryMeta.userQuery,
      tools: tools.length ? tools : undefined,
      recordOps: recordOps.length ? recordOps : undefined,
      metaType: input.result.meta?.type,
    }),
  });
}

export function emitLiveViewChatTurnLog(input: {
  organizationId: string;
  userId: string;
  viewId: string;
  toolName: string;
}): void {
  logActivitySafe({
    organizationId: input.organizationId,
    userId: input.userId,
    category: WORKSPACE_ACTIVITY_CATEGORY.CHAT,
    action: WORKSPACE_ACTIVITY_ACTION.PILOT_TURN,
    source: "live_view",
    metadata: trimWorkspaceLogMetadata({
      channel: "live_view",
      viewId: input.viewId,
      turnKind: "live_view",
      tools: [input.toolName],
    }),
  });
}
