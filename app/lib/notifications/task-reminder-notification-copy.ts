import type { NotificationLocale } from "@/lib/notifications/email-helpers";

const COPY: Record<
  NotificationLocale,
  {
    title: string;
    body: (recordName: string) => string;
  }
> = {
  en: {
    title: "Task reminder",
    body: (recordName) => `“${recordName}” reminder is due.`,
  },
  fr: {
    title: "Rappel de tâche",
    body: (recordName) => `Le rappel pour « ${recordName} » est dû.`,
  },
};

export function getTaskReminderNotificationCopy(locale: NotificationLocale) {
  return COPY[locale];
}
