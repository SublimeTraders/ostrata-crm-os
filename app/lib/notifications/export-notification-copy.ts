import type { NotificationLocale } from "@/lib/notifications/email-helpers";
import type { ExportObjectSummary } from "@/lib/export/types";

const COPY: Record<
  NotificationLocale,
  {
    failedTitle: string;
    completedTitle: string;
    completedBody: (summaries: ExportObjectSummary[], totalRecordCount: number) => string;
  }
> = {
  en: {
    failedTitle: "Export failed",
    completedTitle: "Export ready",
    completedBody: (summaries, totalRecordCount) => {
      const objectLabels = summaries.map((item) => item.label).join(", ");
      return `Exported ${totalRecordCount} record(s) from ${objectLabels || "selected objects"}. Download is available for 48 hours.`;
    },
  },
  fr: {
    failedTitle: "Échec de l'export",
    completedTitle: "Export prêt",
    completedBody: (summaries, totalRecordCount) => {
      const objectLabels = summaries.map((item) => item.label).join(", ");
      return `${totalRecordCount} enregistrement(s) exporté(s) depuis ${objectLabels || "les objets sélectionnés"}. Le téléchargement est disponible pendant 48 heures.`;
    },
  },
};

export function getExportNotificationCopy(locale: NotificationLocale) {
  return COPY[locale];
}
