import type { NotificationLocale } from "@/lib/notifications/email-helpers";

export function getAiFieldBatchNotificationCopy(locale: NotificationLocale) {
  if (locale === "fr") {
    return {
      aiNotConfigured: "L'IA n'est pas configurée pour cet espace de travail.",
      failedTitle: "Génération IA par lot échouée",
      completedTitle: "Génération IA par lot terminée",
      emptyBody: "Aucun enregistrement importé ne nécessitait de champs IA.",
      completedBody: (input: { succeeded: number; failed: number; total: number }) =>
        `${input.succeeded} sur ${input.total} enregistrements mis à jour${
          input.failed > 0 ? ` · ${input.failed} échec(s)` : ""
        }.`,
    };
  }

  return {
    aiNotConfigured: "AI is not configured for this workspace.",
    failedTitle: "AI batch generation failed",
    completedTitle: "AI batch generation finished",
    emptyBody: "No imported records needed AI fields.",
    completedBody: (input: { succeeded: number; failed: number; total: number }) =>
      `${input.succeeded} of ${input.total} records updated${
        input.failed > 0 ? ` · ${input.failed} failed` : ""
      }.`,
  };
}
