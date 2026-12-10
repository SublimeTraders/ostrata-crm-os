import {
  extractObjectHintFromCountQuestion,
  isListAllOrCountIntent,
} from "@/lib/operations/pilot-count-intent";
import { isEventScheduleIntent } from "@/lib/ai/pilot-event-schedule-intent";
import {
  formatRecordListContextForModel,
  isRecordFieldQuestion,
  resolveThreadContactNameForPronoun,
  resolveThreadRecordContext,
} from "@/lib/operations/pilot-record-followup";
import { threadHasPriorAssistantTurn } from "@/lib/operations/pilot-thread-model-context";
import {
  isFollowUpListIntent,
  resolveListBrowseObjectName,
} from "@/lib/operations/pilot-list-browse-intent";
import { resolveObjectSchema } from "@/lib/operations/resolve-object-schema";
import type {
  PilotChatThread,
  PilotDashboardMeta,
  PilotMessage,
} from "@/lib/operations/types";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

export type ThreadSearchContext = {
  objectName: string;
  schemaId?: string;
};

export { isFollowUpListIntent } from "@/lib/operations/pilot-list-browse-intent";

export function textSearchIsFollowUpPronoun(raw: string): boolean {
  const t = raw.trim().toLowerCase();
  return /^(?:them|those|these|it|they)\s*[?.!]*$/i.test(t);
}

function objectNameFromAssistantContent(content: string): string | null {
  const bold = content.match(/\*\*([^*]+)\*\*/);
  if (bold?.[1]?.trim()) {
    return bold[1].trim();
  }

  const countPhrase = content.match(
    /\b(?:you have|found)\s+(?:\d+\+?\s+)?([A-Za-z][\w\s]*?)\s+records?\b/i,
  );
  if (countPhrase?.[1]?.trim()) {
    return countPhrase[1].trim();
  }

  const inTotal = content.match(
    /\b(\d+\+?)\s+([A-Za-z][\w\s]*?)\s+records?\s+in\s+total\b/i,
  );
  if (inTotal?.[2]?.trim()) {
    return inTotal[2].trim();
  }

  return null;
}

function contextFromMessage(
  message: PilotMessage,
  schemas: CustomObjectSchemaListItem[],
): ThreadSearchContext | null {
  if (message.meta?.type === "record_list" && message.meta.schemaName) {
    if (!message.meta.multiSchema) {
      return {
        objectName: message.meta.schemaName,
        schemaId: message.meta.schemaId || undefined,
      };
    }
  }

  const fromContent = objectNameFromAssistantContent(message.content);
  if (fromContent) {
    const resolved = resolveObjectSchema(schemas, fromContent);
    if (!("error" in resolved)) {
      return {
        objectName: resolved.schema.name,
        schemaId: resolved.schema.id,
      };
    }
  }

  return null;
}

/** Last object type discussed in the thread (for pronoun follow-ups). */
export function resolveThreadSearchContext(
  thread: Pick<PilotChatThread, "messages">,
  schemas: CustomObjectSchemaListItem[],
): ThreadSearchContext | null {
  const messages = thread.messages;

  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i];
    if (message?.role !== "assistant") continue;
    const ctx = contextFromMessage(message, schemas);
    if (ctx) return ctx;
  }

  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i];
    if (message?.role !== "user") continue;

    const fromCount = extractObjectHintFromCountQuestion(
      message.content,
      schemas,
    );
    if (fromCount) {
      const resolved = resolveObjectSchema(schemas, fromCount);
      if (!("error" in resolved)) {
        return {
          objectName: resolved.schema.name,
          schemaId: resolved.schema.id,
        };
      }
    }

    if (isListAllOrCountIntent(message.content)) continue;

    for (const schema of schemas) {
      const lower = message.content.toLowerCase();
      const labels = [schema.name, schema.apiName].filter(Boolean);
      for (const label of labels) {
        if (label.length >= 3 && lower.includes(label.toLowerCase())) {
          return { objectName: schema.name, schemaId: schema.id };
        }
      }
    }
  }

  return null;
}

function summarizeDashboardForThread(meta: PilotDashboardMeta): string {
  const objects =
    meta.query?.objects.map((o) => o.schemaName).join(", ") ?? "unknown";
  const widgets =
    meta.design?.sections.flatMap((s) =>
      s.widgets.map(
        (w) =>
          `${w.title} (kind=${w.kind}, dataKey=${w.dataKey}, span=${w.span ?? 1})`,
      ),
    ) ?? [];
  const dataKeys = meta.datasets ? Object.keys(meta.datasets).join(", ") : "";
  return [
    `Objects: ${objects}`,
    `Data keys available: ${dataKeys}`,
    widgets.length ? `Current widgets: ${widgets.join("; ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function resolveThreadDashboardContext(
  thread: Pick<PilotChatThread, "messages">,
): PilotDashboardMeta | null {
  for (let i = thread.messages.length - 1; i >= 0; i--) {
    const message = thread.messages[i];
    if (message?.role === "assistant" && message.meta?.type === "dashboard") {
      return message.meta;
    }
  }
  return null;
}

/** User is adjusting chart layout on a dashboard from a prior turn. */
export function isDashboardLayoutFollowUp(message: string): boolean {
  const t = message.trim().toLowerCase();
  return (
    /\b(full[- ]?width|wide|span|bar chart|line chart|pie chart|horizontal|x[- ]?axis|chart type|dashboard)\b/.test(
      t,
    ) ||
    /\b(by type|by stage|created date|created_at)\b/.test(t) ||
    /\b(side[- ]?by[- ]?side|sidebyside|next to each other|beside each other)\b/.test(t) ||
    /\b(redo|regenerate|rebuild|remake|refresh)\b/.test(t)
  );
}

/** Prior dashboard exists and the user wants a layout change or rebuild. */
export function isDashboardRefinementIntent(
  message: string,
  hasPriorDashboard: boolean,
): boolean {
  if (!hasPriorDashboard) return false;
  return isDashboardLayoutFollowUp(message);
}

/** User wants object sections in a horizontal row (Contacts | Companies). */
export function wantsDashboardSectionsSideBySide(message: string): boolean {
  const t = message.trim().toLowerCase();
  return /\b(side[- ]?by[- ]?side|sidebyside|next to each other|beside each other)\b/.test(
    t,
  );
}

function isPermissionDenialContent(content: string): boolean {
  return /do not have permission|don't have permission|lack permission|no permission/i.test(
    content,
  );
}

function buildPermissionRetryHint(
  thread: Pick<PilotChatThread, "messages">,
  schemas: CustomObjectSchemaListItem[],
  userText: string,
): string | null {
  const recentDenial = thread.messages
    .slice(-10)
    .some(
      (message) =>
        message.role === "assistant" && isPermissionDenialContent(message.content),
    );

  if (!recentDenial) {
    return null;
  }

  const objectName = resolveListBrowseObjectName({
    message: userText,
    thread,
    schemas,
  });
  if (!objectName) {
    return null;
  }

  return [
    "",
    "## Thread context (permission retry)",
    `The user previously hit an access denial, but **${objectName}** is in their current workspace schema.`,
    "Their permissions may have been updated — call **search_records** now with the current object_name and do not repeat the old denial.",
  ].join("\n");
}

export function buildThreadContextPrompt(
  thread: Pick<PilotChatThread, "messages">,
  schemas: CustomObjectSchemaListItem[],
  userText: string,
): string {
  const blocks: string[] = [];
  const permissionRetry = buildPermissionRetryHint(thread, schemas, userText);
  if (permissionRetry) {
    blocks.push(permissionRetry);
  }

  const recordCtx = resolveThreadRecordContext(thread, schemas);

  if (recordCtx && isRecordFieldQuestion(userText)) {
    const snapshot = formatRecordListContextForModel(
      {
        type: "record_list",
        schemaId: recordCtx.schema.id,
        schemaName: recordCtx.objectName,
        multiSchema: false,
        totalCount: recordCtx.records.length,
        hasMore: false,
        fields: recordCtx.fields,
        records: recordCtx.records,
      },
      schemas,
    );

    blocks.push(
      "",
      "## Thread context (record follow-up)",
      `The user is asking about the **${recordCtx.objectName}** record(s) you just showed — not running a new search.`,
      snapshot,
      "**Do not call search_records.** Answer using the field values above (e.g. start date, assignee).",
    );
  }

  const dashboardMeta = resolveThreadDashboardContext(thread);
  if (dashboardMeta && isDashboardRefinementIntent(userText, true)) {
    const objectNames =
      dashboardMeta.query?.objects.map((o) => o.schemaName) ?? [];
    blocks.push(
      "",
      "## Thread context (dashboard layout follow-up)",
      "The user wants to change the **existing dashboard** layout — not a limitation of the tool.",
      summarizeDashboardForThread(dashboardMeta),
      objectNames.length
        ? `Call **create_live_view** with object_names ${JSON.stringify(objectNames)} and prompt describing the layout change: ${userText}`
        : `Call **create_live_view** with prompt describing: ${userText}`,
      "Creates a new linked live view. If the user meant to tweak an existing saved view, tell them to open it under Views and use Modify chat.",
    );
  }

  if (isFollowUpListIntent(userText)) {
    const ctx = resolveThreadSearchContext(thread, schemas);
    if (ctx) {
      blocks.push(
        "",
        "## Thread context (list follow-up)",
        `The user means records on **${ctx.objectName}** from the previous turn.`,
        `Call search_records with object_name "${ctx.objectName}" and **no filters** (no text_search "them"/"those").`,
      );
    }
  } else if (isEventScheduleIntent(userText) && recordCtx) {
    const pronounContact = resolveThreadContactNameForPronoun(userText, thread, schemas);
    blocks.push(
      "",
      "## Thread context (schedule follow-up)",
      pronounContact
        ? `The user means **${pronounContact}** from the prior **${recordCtx.objectName}** record (pronoun reference).`
        : `Use the **${recordCtx.objectName}** record(s) from the prior turn when they name who the meeting is with.`,
      "Create an **Events** record with **create_record**: set **subject**, **contact** (lookup display name), and **start_datetime** from the user's time. Omit end_datetime. Do not use Gmail tools.",
    );
  } else if (threadHasPriorAssistantTurn(thread) && recordCtx && !isRecordFieldQuestion(userText)) {
    blocks.push(
      "",
      "## Thread context",
      "Use prior turns in the message history (lists, ids, field values, record drafts) to resolve pronouns and ordinals. Do not invent record names from the user's search phrasing.",
    );
  }

  return blocks.join("\n");
}
