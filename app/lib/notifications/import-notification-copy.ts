import type { NotificationLocale } from "@/lib/notifications/email-helpers";

const COPY: Record<
  NotificationLocale,
  {
    failedTitle: string;
    completedTitle: string;
    completedBody: (summary: {
      primaryCreated: number;
      primaryUpdated: number;
      primarySkipped: number;
    }) => string;
  }
> = {
  en: {
    failedTitle: "Import failed",
    completedTitle: "Import completed",
    completedBody: (summary) =>
      `Created ${summary.primaryCreated}, updated ${summary.primaryUpdated}, skipped ${summary.primarySkipped} primary records.`,
  },
  fr: {
    failedTitle: "Échec de l'importation",
    completedTitle: "Importation terminée",
    completedBody: (summary) =>
      `${summary.primaryCreated} enregistrement(s) principal(aux) créé(s), ${summary.primaryUpdated} mis à jour, ${summary.primarySkipped} ignoré(s).`,
  },
};

export function getImportNotificationCopy(locale: NotificationLocale) {
  return COPY[locale];
}
