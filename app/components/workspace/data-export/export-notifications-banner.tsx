"use client";

import { markExportNotificationReadAction } from "@/app/[locale]/dashboard/(configure)/export/notification-actions";
import { WorkspaceNotificationsBanner } from "@/components/workspace/workspace-notifications-banner";
import type { WorkspaceNotificationItem } from "@/lib/notifications/workspace-notifications";

type Props = {
  notifications: WorkspaceNotificationItem[];
};

export function ExportNotificationsBanner({ notifications }: Props) {
  return (
    <WorkspaceNotificationsBanner
      notifications={notifications}
      onDismiss={markExportNotificationReadAction}
    />
  );
}
