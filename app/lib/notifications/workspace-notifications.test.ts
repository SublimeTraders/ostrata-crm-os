import { describe, expect, it } from "vitest";

import {
  deleteAllNotificationsForUser,
  hasWorkspaceNotificationForJob,
  WORKSPACE_NOTIFICATION_TYPE,
} from "@/lib/notifications/workspace-notifications";

describe("workspace notification types", () => {
  it("includes task reminder and platform sources", () => {
    expect(WORKSPACE_NOTIFICATION_TYPE.taskReminder).toBe("task_reminder");
    expect(WORKSPACE_NOTIFICATION_TYPE.platform).toBe("platform");
    expect(WORKSPACE_NOTIFICATION_TYPE.aiFieldBatch).toBe("ai_field_batch");
  });

  it("exports delete helpers", () => {
    expect(typeof deleteAllNotificationsForUser).toBe("function");
    expect(typeof hasWorkspaceNotificationForJob).toBe("function");
  });
});
