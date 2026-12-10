import { InlineKeyboard } from "grammy";

import type { PilotHandlerResult } from "@/lib/operations/pilot-message-handler";
import type {
  PilotCalendarListMeta,
  PilotCompanyCreateFlowMeta,
  PilotDriveListMeta,
  PilotGmailListMeta,
  PilotMessageMeta,
  PilotRecordCard,
  PilotRecordCreatedMeta,
  PilotRecordListMeta,
} from "@/lib/operations/types";

import { getTelegramAppBaseUrl } from "./env";
import { escapeTelegramHtml, markdownToTelegramHtml, splitTelegramMessage } from "./format-html";
import type { AppLocale } from "@/i18n/config";
import {
  formatCompanyCreateModeChoiceIntro,
  formatCompanyCreateRegistryPickIntro,
  telegramCompanyCreateModeEnrichedLabel,
  telegramCompanyCreateModeStandardLabel,
  telegramCompanyCreateRegistryButtonLabel,
} from "@/lib/ai/pilot-ui-messages";
import {
  buildTelegramCompanyCreateCallbackData,
} from "@/lib/integrations/registry/pilot/company-create-flow";

export type TelegramRenderedReply = {
  chunks: string[];
  replyMarkup?: InlineKeyboard;
};

function formatRecordLine(record: PilotRecordCard, schemaName?: string): string {
  const parts = [escapeTelegramHtml(record.name)];
  if (schemaName) {
    parts.push(`<i>${escapeTelegramHtml(schemaName)}</i>`);
  }
  if (record.metaLine) {
    parts.push(escapeTelegramHtml(record.metaLine));
  }
  if (record.badge) {
    parts.push(`<code>${escapeTelegramHtml(record.badge)}</code>`);
  }
  return parts.join(" · ");
}

function appendRecordListMeta(
  lines: string[],
  keyboard: InlineKeyboard,
  meta: PilotRecordListMeta,
): void {
  if (meta.records.length === 0) {
    lines.push("<i>No records found.</i>");
    return;
  }

  lines.push(`<b>${escapeTelegramHtml(meta.schemaName || "Records")}</b> (${meta.totalCount})`);

  const base = getTelegramAppBaseUrl();
  for (const record of meta.records.slice(0, 8)) {
    lines.push(`• ${formatRecordLine(record, meta.multiSchema ? record.schemaName : undefined)}`);
    keyboard.webApp(`Open ${record.name.slice(0, 24)}`, `${base}/telegram/record/${record.id}`).row();
  }

  if (meta.hasMore) {
    lines.push("<i>More results available in Operations.</i>");
  }
}

function appendRecordCreatedMeta(
  lines: string[],
  keyboard: InlineKeyboard,
  meta: PilotRecordCreatedMeta,
): void {
  lines.push(`<b>Created ${escapeTelegramHtml(meta.schemaName)}</b>`);
  const base = getTelegramAppBaseUrl();
  for (const record of meta.records) {
    lines.push(`• ${formatRecordLine(record)}`);
    keyboard.webApp(`Open ${record.name.slice(0, 24)}`, `${base}/telegram/record/${meta.recordId}`).row();
  }
}

function appendCalendarListMeta(lines: string[], meta: PilotCalendarListMeta): void {
  lines.push("<b>Calendar</b>");
  if (meta.events.length === 0) {
    lines.push("<i>No events in this range.</i>");
    return;
  }
  for (const event of meta.events.slice(0, 10)) {
    lines.push(
      `• ${escapeTelegramHtml(event.summary)} — ${escapeTelegramHtml(event.start)}`,
    );
  }
}

function appendGmailListMeta(lines: string[], meta: PilotGmailListMeta): void {
  lines.push("<b>Gmail</b>");
  if (meta.messages.length === 0) {
    lines.push("<i>No messages in this range.</i>");
    return;
  }
  for (const message of meta.messages.slice(0, 10)) {
    lines.push(
      `• ${escapeTelegramHtml(message.subject)} — ${escapeTelegramHtml(message.from)}`,
    );
  }
}

function appendDriveListMeta(lines: string[], meta: PilotDriveListMeta): void {
  lines.push("<b>Google Drive</b>");
  if (meta.files.length === 0) {
    lines.push("<i>No files found.</i>");
    return;
  }
  for (const file of meta.files.slice(0, 8)) {
    lines.push(`• ${escapeTelegramHtml(file.name)}`);
  }
}

function appendLiveViewMeta(lines: string[], keyboard: InlineKeyboard): void {
  const base = getTelegramAppBaseUrl();
  lines.push("<i>Open live views in the OSTRATA web app.</i>");
  keyboard.url("Open OSTRATA", `${base}/dashboard/operations`).row();
}

function appendCompanyCreateFlowMeta(
  lines: string[],
  keyboard: InlineKeyboard,
  meta: PilotCompanyCreateFlowMeta,
  locale: AppLocale,
): void {
  if (meta.step === "mode_choice") {
    lines.push(
      markdownToTelegramHtml(
        formatCompanyCreateModeChoiceIntro(locale, meta.parsed.companyName),
      ),
    );
    keyboard
      .text(
        telegramCompanyCreateModeStandardLabel(locale),
        buildTelegramCompanyCreateCallbackData({
          requestId: meta.requestId,
          action: { action: "select_mode", mode: "standard" },
        }),
      )
      .text(
        telegramCompanyCreateModeEnrichedLabel(locale),
        buildTelegramCompanyCreateCallbackData({
          requestId: meta.requestId,
          action: { action: "select_mode", mode: "enriched" },
        }),
      )
      .row();
    return;
  }

  lines.push(
    markdownToTelegramHtml(
      formatCompanyCreateRegistryPickIntro(locale, meta.registryMatches?.length ?? 0),
    ),
  );
  for (const [index, row] of (meta.registryMatches ?? []).slice(0, 8).entries()) {
    const address = row.address ? ` — ${row.address}` : "";
    lines.push(
      `${index + 1}. ${escapeTelegramHtml(row.name)} · ${escapeTelegramHtml(row.siren)}${escapeTelegramHtml(address)}`,
    );
    keyboard
      .text(
        telegramCompanyCreateRegistryButtonLabel(locale, index, row.siren),
        buildTelegramCompanyCreateCallbackData({
          requestId: meta.requestId,
          action: { action: "select_registry", siren: row.siren },
        }),
      )
      .row();
  }
}

function appendMetaBlocks(
  lines: string[],
  keyboard: InlineKeyboard,
  meta?: PilotMessageMeta,
  locale: AppLocale = "en",
): void {
  if (!meta) return;

  if (meta.type === "record_list") {
    appendRecordListMeta(lines, keyboard, meta);
    return;
  }
  if (meta.type === "record_created") {
    appendRecordCreatedMeta(lines, keyboard, meta);
    return;
  }
  if (meta.type === "company_create_flow") {
    appendCompanyCreateFlowMeta(lines, keyboard, meta, locale);
    return;
  }
  if (meta.type === "calendar_list") {
    appendCalendarListMeta(lines, meta);
    return;
  }
  if (meta.type === "gmail_list") {
    appendGmailListMeta(lines, meta);
    return;
  }
  if (meta.type === "drive_list") {
    appendDriveListMeta(lines, meta);
    return;
  }
  if (meta.type === "live_view_link") {
    appendLiveViewMeta(lines, keyboard);
    return;
  }
  if (meta.type === "email_compose") {
    lines.push(
      meta.status === "sent"
        ? `Email sent to ${meta.contactName} (${meta.toEmail}).`
        : `Email draft for ${meta.contactName} — open Operations to review and send.`,
    );
    appendLiveViewMeta(lines, keyboard);
    return;
  }
  if (meta.type === "followup_batch") {
    lines.push(
      meta.status === "done"
        ? `Follow-up batch complete (${meta.count} draft${meta.count === 1 ? "" : "s"}).`
        : `${meta.count} follow-up draft${meta.count === 1 ? "" : "s"} ready — open Operations to review, approve, and send.`,
    );
    appendLiveViewMeta(lines, keyboard);
    return;
  }
  if (meta.type === "report" || meta.type === "dashboard") {
    appendLiveViewMeta(lines, keyboard);
  }
}

/** Adds an inline button that opens the OSTRATA Mini App. */
export function withOpenAppButton(
  rendered: TelegramRenderedReply,
  label = "Open OSTRATA app",
): TelegramRenderedReply {
  const keyboard = rendered.replyMarkup ?? new InlineKeyboard();
  keyboard.webApp(label, `${getTelegramAppBaseUrl()}/telegram`).row();
  return { ...rendered, replyMarkup: keyboard };
}

export function renderPilotResultForTelegram(
  result: PilotHandlerResult,
  locale: AppLocale = "en",
): TelegramRenderedReply {
  const keyboard = new InlineKeyboard();
  const lines: string[] = [];

  if (result.content.trim()) {
    lines.push(markdownToTelegramHtml(result.content.trim()));
  }

  appendMetaBlocks(lines, keyboard, result.meta, locale);

  if (result.createDraft) {
    lines.push(
      `<i>Confirm creating ${escapeTelegramHtml(result.createDraft.schemaName)}?</i>`,
    );
    keyboard.text("Confirm", "pilot:confirm").text("Cancel", "pilot:cancel").row();
  }

  const combined = lines.join("\n\n") || "<i>No response.</i>";
  const chunks = splitTelegramMessage(combined).map((chunk) => chunk);
  const replyMarkup = keyboard.inline_keyboard.length > 0 ? keyboard : undefined;

  return { chunks, replyMarkup };
}
