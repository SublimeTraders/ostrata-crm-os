"use client";

import { markImportNotificationReadAction } from "@/app/[locale]/dashboard/(configure)/import/notification-actions";
import { WorkspaceNotificationsBanner as SharedWorkspaceNotificationsBanner } from "@/components/workspace/workspace-notifications-banner";
import type { WorkspaceNotificationItem } from "@/lib/notifications/workspace-notifications";

type Props = {
  notifications: WorkspaceNotificationItem[];
};

export function WorkspaceNotificationsBanner({ notifications }: Props) {
  return (
    <SharedWorkspaceNotificationsBanner
      notifications={notifications}
      onDismiss={markImportNotificationReadAction}
    />
  );
}
