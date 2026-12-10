import { getTranslations } from "next-intl/server";

import { WorkspaceSettingsPageHeader } from "@/components/workspace/workspace-settings-page-header";
import { WorkspaceSettingsPageShell } from "@/components/workspace/workspace-settings-page-shell";
import { JoinRequestApprovalsSection } from "@/components/workspace/join-request-approvals-section";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { listPendingJoinRequestsForOrg } from "@/lib/workspace/join-requests";
import { listAssignablePermissionProfiles } from "@/lib/workspace/workspace-users";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";

export const metadata = {
  title: "Approvals — Setup",
};

export const dynamic = "force-dynamic";

const ERROR_MESSAGES: Record<string, string> = {
  profile_required: "Select a permission profile before approving.",
  not_found: "That request is no longer available.",
  not_pending: "That request was already reviewed.",
  invalid_profile: "Choose a valid permission profile.",
  already_member: "This user already belongs to a workspace.",
  username_taken: "Could not assign a username. Try again or contact support.",
  unknown: "Something went wrong. Try again.",
};

const NOTICE_MESSAGES: Record<string, string> = {
  approved: "Join request approved. The member has been notified by email.",
  rejected: "Join request rejected. The requester has been notified by email.",
};

export default async function WorkspaceApprovalsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const membership = await requireWorkspaceAdmin();
  const [t, tEyebrow] = await Promise.all([
    getTranslations("configure.pages.approvals"),
    getTranslations("configure.eyebrows"),
  ]);
  const service = createServiceRoleClient();
  const [requests, profiles] = await Promise.all([
    listPendingJoinRequestsForOrg(service, membership.organizationId),
    listAssignablePermissionProfiles(service, membership.organizationId),
  ]);

  const params = await searchParams;
  const errorMessage = params.error
    ? (ERROR_MESSAGES[params.error] ?? ERROR_MESSAGES.unknown)
    : null;
  const noticeMessage = params.notice
    ? (NOTICE_MESSAGES[params.notice] ?? null)
    : null;

  return (
    <WorkspaceSettingsPageShell>
      <WorkspaceSettingsPageHeader
        eyebrow={tEyebrow("setup")}
        title={t("title")}
        description={t("description")}
      />

      {noticeMessage ? (
        <div
          role="status"
          className="mb-[length:var(--space-6)] rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--accent)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--accent)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-3)] text-[length:var(--text-sm)] text-foreground"
        >
          {noticeMessage}
        </div>
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          className="mb-[length:var(--space-6)] rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--danger)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--danger)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--danger)]"
        >
          {errorMessage}
        </div>
      ) : null}

      <JoinRequestApprovalsSection requests={requests} profiles={profiles} />
    </WorkspaceSettingsPageShell>
  );
}
