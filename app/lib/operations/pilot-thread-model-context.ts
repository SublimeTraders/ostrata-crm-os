import type { ModelMessage } from "ai";

import { formatCalendarListContextForModel } from "@/lib/operations/pilot-calendar-followup";
import {
  formatDriveListContextForModel,
  formatGmailListContextForModel,
} from "@/lib/integrations/google/pilot/client";
import { formatRecordListContextForModel } from "@/lib/operations/pilot-record-followup";
import { lookupDisplayKey } from "@/lib/operations/record-display";
import type {
  PilotMessage,
  PilotMessageMeta,
  PilotRecordCard,
  PilotRecordListField,
  PilotRecordListMeta,
} from "@/lib/operations/types";
import type { PilotChatThread } from "@/lib/operations/types";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { getSelectOptionsForField, isPicklistFieldType } from "@/lib/workspace/select-field";

/** How many prior messages the model sees (6 user + assistant exchanges). */
export const PILOT_THREAD_HISTORY_MESSAGE_CAP = 12;

function formatRecordCardFields(
  card: PilotRecordCard,
  fields: PilotRecordListField[],
  schema: CustomObjectSchemaListItem | null,
): string {
  const parts: string[] = [];
  for (const field of fields) {
    const def = schema?.fields.find((item) => item.apiName === field.apiName);
    let value = card.customData[field.apiName]?.trim() ?? "";
    if (def?.type === "lookup") {
      value = card.customData[lookupDisplayKey(field.apiName)]?.trim() || value;
    }
    if (!value && def && isPicklistFieldType(def.type)) {
      const options = getSelectOptionsForField(def);
      const byApi = options.find(
        (option) => option.apiName.toLowerCase() === value.toLowerCase(),
      );
      if (byApi) {
        value = byApi.label;
      }
    }
    if (value) {
      parts.push(`${field.name}=${value}`);
    }
  }
  return parts.join(", ");
}

function formatRecordCreatedContextForModel(
  meta: Extract<PilotMessageMeta, { type: "record_created" }>,
  schemas: CustomObjectSchemaListItem[],
): string {
  const schema = schemas.find((item) => item.id === meta.schemaId);
  const lines = meta.records.map((card, index) => {
    const fieldLine = formatRecordCardFields(card, meta.fields, schema ?? null);
    return `${index + 1}. **${card.name}** (id=${card.id}, ${meta.schemaName}): ${fieldLine}`;
  });
  const recordId = meta.recordId || meta.records[0]?.id || "";
  return [
    `[Record saved — id=${recordId}, review pending]`,
    ...lines,
  ].join("\n");
}

function formatReportContextForModel(
  meta: Extract<PilotMessageMeta, { type: "report" }>,
): string {
  const rowLines = meta.rows.slice(0, 8).map((row, index) => {
    const cells = meta.columns
      .map((col) => `${col.label}=${row.cells[col.apiName] ?? ""}`)
      .filter((part) => !part.endsWith("="))
      .join(", ");
    return `${index + 1}. ${cells}`;
  });
  const more = meta.rows.length > 8 ? `(+${meta.rows.length - 8} more rows)` : "";
  return [
    `[Report: ${meta.title}]`,
    meta.filterSummary ? `Filters: ${meta.filterSummary}` : "",
    ...rowLines,
    more,
  ]
    .filter(Boolean)
    .join("\n");
}

function formatDashboardContextForModel(
  meta: Extract<PilotMessageMeta, { type: "dashboard" }>,
): string {
  const objects = meta.query?.objects.map((object) => object.schemaName).join(", ");
  const widgets =
    meta.design?.sections.flatMap((section) =>
      section.widgets.map((widget) => widget.title),
    ) ?? [];
  return [
    `[Dashboard: ${meta.title}]`,
    objects ? `Objects: ${objects}` : "",
    widgets.length ? `Widgets: ${widgets.join(", ")}` : "",
    `Total records: ${meta.totalRecords}`,
  ]
    .filter(Boolean)
    .join("\n");
}

export function formatMetaSnapshotForModel(
  meta: PilotMessageMeta,
  schemas: CustomObjectSchemaListItem[],
): string {
  switch (meta.type) {
    case "record_list": {
      const snapshot = formatRecordListContextForModel(meta, schemas);
      return snapshot || formatRecordListFallback(meta);
    }
    case "calendar_list":
      return formatCalendarListContextForModel(meta);
    case "gmail_list":
      return formatGmailListContextForModel(meta);
    case "drive_list":
      return formatDriveListContextForModel(meta);
    case "record_created":
      return formatRecordCreatedContextForModel(meta, schemas);
    case "report":
      return formatReportContextForModel(meta);
    case "dashboard":
      return formatDashboardContextForModel(meta);
    case "live_view_link":
      return `[Live view: ${meta.title}](${meta.url}) id=${meta.viewId}`;
    case "company_create_flow": {
      const lines = [
        `[Company create flow — step=${meta.step}]`,
        `Company: ${meta.parsed.companyName}`,
      ];
      if (meta.registryMatches?.length) {
        for (const [index, row] of meta.registryMatches.entries()) {
          lines.push(`${index + 1}. ${row.name} SIREN=${row.siren} ${row.address ?? ""}`.trim());
        }
      }
      return lines.join("\n");
    }
    case "email_compose":
      return formatEmailComposeContextForModel(meta);
    case "followup_batch":
      return [
        `[Follow-up batch — status=${meta.status}]`,
        `batch_id=${meta.batchId}`,
        `drafts=${meta.count}`,
        "User must review/approve in the Follow-up review card before any email is sent.",
      ].join("\n");
    case "ask_questions":
      return formatAskQuestionsContextForModel(meta);
    case "error":
      return "";
    default:
      return "";
  }
}

/**
 * Choice panels shown to the user. Included in model context so a tap reply
 * like "B" or "B. Jane Doe" is unambiguous on the next turn.
 */
function formatAskQuestionsContextForModel(
  meta: Extract<PilotMessageMeta, { type: "ask_questions" }>,
): string {
  const lines: string[] = ["[Choice panel shown to user]"];
  for (const question of meta.questions) {
    lines.push(`Q: ${question.question}`);
    question.options.forEach((option, index) => {
      const letter = String.fromCharCode(65 + index);
      const description = option.description ? ` — ${option.description}` : "";
      lines.push(`${letter}. ${option.label}${description}`);
    });
  }
  if (meta.answeredByQuestion && Object.keys(meta.answeredByQuestion).length > 0) {
    const answers = Object.values(meta.answeredByQuestion).join("; ");
    lines.push(`User selected: ${answers}`);
  }
  return lines.join("\n");
}

function formatEmailComposeContextForModel(
  meta: Extract<PilotMessageMeta, { type: "email_compose" }>,
): string {
  const cc = meta.cc.map((item) => item.email).filter(Boolean).join(", ");
  return [
    `[Email compose — status=${meta.status}]`,
    `To: ${meta.contactName} <${meta.toEmail}>`,
    cc ? `CC: ${cc}` : "",
    `Subject: ${meta.subject}`,
    `Body excerpt: ${meta.body.slice(0, 400)}${meta.body.length > 400 ? "…" : ""}`,
    meta.instructions ? `Instructions: ${meta.instructions}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function formatRecordListFallback(meta: PilotRecordListMeta): string {
  const lines = meta.records.slice(0, 10).map((record, index) => {
    const prefix = meta.multiSchema ? `[${record.schemaName}] ` : "";
    return `${index + 1}. ${prefix}**${record.name}** (id=${record.id})`;
  });
  return [`[Records shown — ${meta.schemaName}]`, ...lines].join("\n");
}

/**
 * Expand assistant messages with structured data the user saw (lists, drafts, calendar, etc.)
 * so follow-up turns have full context without re-querying.
 */
export function enrichAssistantContentForModel(
  message: PilotMessage,
  schemas: CustomObjectSchemaListItem[],
): string {
  if (message.role !== "assistant") {
    return message.content;
  }

  const blocks = [message.content.trim()];
  if (message.meta) {
    const snapshot = formatMetaSnapshotForModel(message.meta, schemas);
    if (snapshot) {
      blocks.push(snapshot);
    }
  }

  if (message.toolCalls?.length) {
    const tools = message.toolCalls.map((call) => call.name).join(", ");
    blocks.push(`(tools used: ${tools})`);
  }

  return blocks.filter((part) => part.length > 0).join("\n\n");
}

/** True when the thread already has a prior assistant reply (follow-up turn). */
export function threadHasPriorAssistantTurn(
  thread: Pick<PilotChatThread, "messages">,
): boolean {
  return thread.messages.some((message) => message.role === "assistant");
}

export function threadToModelMessages(
  thread: Pick<PilotChatThread, "messages">,
  userText: string,
  schemas: CustomObjectSchemaListItem[],
  options?: {
    /**
     * Short instruction appended (bracketed) to the current user message in the
     * model-facing copy only — e.g. a reply-language reminder. Never stored.
     */
    currentTurnNote?: string;
  },
): ModelMessage[] {
  const trimmedUserText = userText.trim();
  const note = options?.currentTurnNote?.trim();
  const decorate = (content: string) =>
    note ? `${content}\n\n[${note}]` : content;
  const conversational = thread.messages.filter(
    (message) => message.role === "user" || message.role === "assistant",
  );
  const last = conversational[conversational.length - 1];
  const historyAlreadyIncludesCurrentUser =
    last?.role === "user" && last.content.trim() === trimmedUserText;

  const history = conversational.slice(-PILOT_THREAD_HISTORY_MESSAGE_CAP).map(
    (message) =>
      ({
        role: message.role,
        content:
          message.role === "assistant"
            ? enrichAssistantContentForModel(message, schemas)
            : message.content,
      }) satisfies ModelMessage,
  );

  if (historyAlreadyIncludesCurrentUser) {
    const lastIndex = history.length - 1;
    return history.map((message, index) =>
      index === lastIndex && message.role === "user"
        ? { ...message, content: decorate(String(message.content)) }
        : message,
    );
  }

  return [...history, { role: "user", content: decorate(trimmedUserText) }];
}
