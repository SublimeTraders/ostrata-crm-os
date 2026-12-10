/** Snapshot extras for named-record briefings (notes, attachments, Drive, Gmail). */

import type { AppLocale } from "@/i18n/config";

export type RecordBriefingSource = {
  schemaName: string;
  recordName: string;
  crmPrompt: string;
  notesPrompt: string;
  noteCount: number;
  attachmentsPrompt: string;
  attachmentCount: number;
  drivePrompt: string;
  gmailSharedPrompt: string;
  gmailActorPrompt: string;
};

export function pickBriefingAnchorRecords<T extends { id: string; name: string }>(
  records: T[],
  anchorName: string,
  max = 2,
): T[] {
  const needle = anchorName.trim().toLowerCase();
  const named = needle
    ? records.filter((record) => record.name.toLowerCase().includes(needle))
    : records;
  const pool = named.length > 0 ? named : records;
  const seen = new Set<string>();
  const out: T[] = [];
  for (const record of pool) {
    if (seen.has(record.id)) continue;
    seen.add(record.id);
    out.push(record);
    if (out.length >= max) break;
  }
  return out;
}

function sectionOrNone(body: string, noneLabel: string): string {
  const trimmed = body.trim();
  return trimmed ? trimmed : noneLabel;
}

function briefingCopy(locale: AppLocale) {
  if (locale === "fr") {
    return {
      record: (schemaName: string, recordName: string) =>
        `**Enregistrement (${schemaName} : ${recordName}) :**`,
      emptyFields: "(aucun champ renseigné)",
      notes: (count: number) => `**Notes (${count}) :**`,
      emptyNotes: "(aucune note sur cet enregistrement)",
      attachments: (count: number) => `**Pièces jointes (${count}) :**`,
      emptyAttachments: "(aucune pièce jointe sur cet enregistrement)",
      drive: "**Google Drive :**",
      emptyDrive: "(aucun fichier Drive trouvé, ou Drive non connecté)",
      gmail: "**Gmail :**",
      emptyGmail: "(aucun message Gmail trouvé, ou Gmail non connecté)",
    };
  }
  return {
    record: (schemaName: string, recordName: string) =>
      `**Record (${schemaName}: ${recordName}):**`,
    emptyFields: "(no filled fields)",
    notes: (count: number) => `**Notes (${count}):**`,
    emptyNotes: "(no notes on this record)",
    attachments: (count: number) => `**Attachments (${count}):**`,
    emptyAttachments: "(no attachments on this record)",
    drive: "**Google Drive:**",
    emptyDrive: "(no Drive files matched, or Drive is not connected)",
    gmail: "**Gmail:**",
    emptyGmail: "(no Gmail messages matched, or Gmail is not connected)",
  };
}

/**
 * Chat-safe briefing text for the model (and fallback UI).
 * Use **Label:** lines — never ## headings or markdown tables (Pilot chat cannot render them).
 */
export function formatRecordAiContextForBriefing(
  context: RecordBriefingSource,
  locale: AppLocale = "en",
): string {
  const copy = briefingCopy(locale);
  const gmail = [context.gmailActorPrompt, context.gmailSharedPrompt]
    .map((part) => part.trim())
    .filter(Boolean)
    .join("\n");

  return [
    copy.record(context.schemaName, context.recordName),
    context.crmPrompt.trim() || copy.emptyFields,
    "",
    copy.notes(context.noteCount),
    sectionOrNone(context.notesPrompt, copy.emptyNotes),
    "",
    copy.attachments(context.attachmentCount),
    sectionOrNone(context.attachmentsPrompt, copy.emptyAttachments),
    "",
    copy.drive,
    sectionOrNone(context.drivePrompt, copy.emptyDrive),
    "",
    copy.gmail,
    sectionOrNone(gmail, copy.emptyGmail),
  ].join("\n");
}
