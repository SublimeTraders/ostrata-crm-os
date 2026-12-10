import type { WorkspaceRole } from "@/lib/workspace/membership";

export type WorkspaceRoleLabelKey = "owner" | "admin" | "member" | "guest";

export function getWorkspaceRoleLabelKey(role: WorkspaceRole): WorkspaceRoleLabelKey {
  switch (role) {
    case "owner":
      return "owner";
    case "admin":
      return "admin";
    case "guest":
      return "guest";
    default:
      return "member";
  }
}

/** English fallback for non-i18n contexts (logs, emails, etc.). */
export function workspaceRoleLabel(role: WorkspaceRole): string {
  switch (role) {
    case "owner":
      return "Owner";
    case "admin":
      return "Admin";
    case "guest":
      return "Guest";
    default:
      return "Member";
  }
}
