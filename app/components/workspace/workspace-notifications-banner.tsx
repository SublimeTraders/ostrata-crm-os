"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import type { WorkspaceNotificationItem } from "@/lib/notifications/workspace-notifications";

type Props = {
  notifications: WorkspaceNotificationItem[];
  onDismiss: (notificationId: string) => Promise<void>;
};

export function WorkspaceNotificationsBanner({ notifications, onDismiss }: Props) {
  const router = useRouter();
  const t = useTranslations("common");

  if (notifications.length === 0) {
    return null;
  }

  return (
    <div className="space-y-[length:var(--space-3)]">
      {notifications.map((notification) => (
        <div
          key={notification.id}
          className="flex flex-wrap items-start justify-between gap-[length:var(--space-3)] rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-2)] p-[length:var(--space-4)]"
        >
          <div>
            <p className="text-[length:var(--text-sm)] font-semibold text-[var(--fg-1)]">
              {notification.title}
            </p>
            <p className="mt-[length:var(--space-1)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
              {notification.body}
            </p>
          </div>
          <button
            type="button"
            className="text-[length:var(--text-xs)] font-medium text-[var(--accent)] hover:underline"
            onClick={() => {
              void onDismiss(notification.id).then(() => router.refresh());
            }}
          >
            {t("close")}
          </button>
        </div>
      ))}
    </div>
  );
}
