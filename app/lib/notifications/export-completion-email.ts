import {
  emailAbsoluteUrl,
  normalizeNotificationLocale,
  sendSafe,
  type NotificationLocale,
} from "@/lib/notifications/email-helpers";
import { emailShell, escapeEmailHtml } from "@/lib/notifications/signup-flow-email";
import type { ExportObjectSummary } from "@/lib/export/types";

const COPY: Record<
  NotificationLocale,
  {
    subjectReady: (workspaceName: string) => string;
    subjectFailed: (workspaceName: string) => string;
    titleReady: string;
    titleFailed: string;
    introReady: (workspaceName: string) => string;
    introFailed: (workspaceName: string) => string;
    summaryLine: (total: number, objects: string) => string;
    expiryNote: string;
    ctaLabel: string;
    textReady: (workspaceName: string, total: number, objects: string, link: string) => string;
    textFailed: (workspaceName: string, error: string, link: string) => string;
  }
> = {
  en: {
    subjectReady: (workspaceName) => `Your ${workspaceName} data export is ready`,
    subjectFailed: (workspaceName) => `Your ${workspaceName} data export failed`,
    titleReady: "Data export ready",
    titleFailed: "Data export failed",
    introReady: (workspaceName) =>
      `Your workspace export for <strong>${escapeEmailHtml(workspaceName)}</strong> has finished.`,
    introFailed: (workspaceName) =>
      `Your workspace export for <strong>${escapeEmailHtml(workspaceName)}</strong> could not be completed.`,
    summaryLine: (total, objects) =>
      `Exported <strong>${total}</strong> record(s) from: ${escapeEmailHtml(objects)}.`,
    expiryNote: "The ZIP file is available to download for 48 hours from the Data export page.",
    ctaLabel: "Open Data export",
    textReady: (workspaceName, total, objects, link) =>
      `Your data export for "${workspaceName}" is ready.\n\n${total} record(s) from: ${objects}.\n\nDownload from Setup → Data export (available for 48 hours):\n${link}`,
    textFailed: (workspaceName, error, link) =>
      `Your data export for "${workspaceName}" failed.\n\n${error}\n\nOpen Data export:\n${link}`,
  },
  fr: {
    subjectReady: (workspaceName) => `Votre export de données ${workspaceName} est prêt`,
    subjectFailed: (workspaceName) => `Échec de l'export de données ${workspaceName}`,
    titleReady: "Export de données prêt",
    titleFailed: "Échec de l'export de données",
    introReady: (workspaceName) =>
      `L'export de votre espace <strong>${escapeEmailHtml(workspaceName)}</strong> est terminé.`,
    introFailed: (workspaceName) =>
      `L'export de votre espace <strong>${escapeEmailHtml(workspaceName)}</strong> n'a pas pu être terminé.`,
    summaryLine: (total, objects) =>
      `<strong>${total}</strong> enregistrement(s) exporté(s) depuis : ${escapeEmailHtml(objects)}.`,
    expiryNote:
      "Le fichier ZIP peut être téléchargé pendant 48 heures depuis la page Export de données.",
    ctaLabel: "Ouvrir Export de données",
    textReady: (workspaceName, total, objects, link) =>
      `Votre export de données pour « ${workspaceName} » est prêt.\n\n${total} enregistrement(s) depuis : ${objects}.\n\nTéléchargement via Configuration → Export de données (disponible 48 h) :\n${link}`,
    textFailed: (workspaceName, error, link) =>
      `L'export de données pour « ${workspaceName} » a échoué.\n\n${error}\n\nOuvrir Export de données :\n${link}`,
  },
};

export async function sendExportCompletionEmail(input: {
  to: string;
  locale: NotificationLocale | string | null;
  workspaceName: string;
  jobId: string;
  objectSummaries: ExportObjectSummary[];
  totalRecordCount: number;
  succeeded: boolean;
  errorSummary?: string;
}): Promise<void> {
  const locale = normalizeNotificationLocale(input.locale);
  const copy = COPY[locale];
  const exportUrl = emailAbsoluteUrl(
    `/dashboard/export?job=${encodeURIComponent(input.jobId)}`,
    locale,
  );
  const objectLabels = input.objectSummaries.map((item) => item.label).join(", ") || "—";

  if (input.succeeded) {
    const html = emailShell({
      title: copy.titleReady,
      intro: copy.introReady(input.workspaceName),
      body: `${copy.summaryLine(input.totalRecordCount, objectLabels)} ${copy.expiryNote}`,
      ctaHref: exportUrl,
      ctaLabel: copy.ctaLabel,
    });

    await sendSafe("export-completion", {
      to: [{ email: input.to }],
      subject: copy.subjectReady(input.workspaceName),
      htmlContent: html,
      textContent: copy.textReady(
        input.workspaceName,
        input.totalRecordCount,
        objectLabels,
        exportUrl,
      ),
    });
    return;
  }

  const errorText = input.errorSummary?.trim() || "Unknown error";
  const html = emailShell({
    title: copy.titleFailed,
    intro: copy.introFailed(input.workspaceName),
    body: escapeEmailHtml(errorText),
    ctaHref: exportUrl,
    ctaLabel: copy.ctaLabel,
  });

  await sendSafe("export-completion-failed", {
    to: [{ email: input.to }],
    subject: copy.subjectFailed(input.workspaceName),
    htmlContent: html,
    textContent: copy.textFailed(input.workspaceName, errorText, exportUrl),
  });
}
