import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { AdminServerError } from "@/components/admin/admin-server-error";
import { ConfigureBackLink } from "@/components/workspace/configure-back-link";
import { MemberInvitePanel } from "@/components/workspace/member-invite-panel";
import { WorkspaceSettingsPageHeader } from "@/components/workspace/workspace-settings-page-header";
import { WorkspaceSettingsPageShell } from "@/components/workspace/workspace-settings-page-shell";
import { getAuthRedirectOrigin } from "@/lib/auth/redirect-origin";
import { buildMemberInviteUrl } from "@/lib/workspace/build-invite-url";
import { getWorkspaceMemberInviteById } from "@/lib/workspace/member-invites";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { SchemaDetailGrid, SchemaDetailItem } from "@/components/workspace/schema-detail";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ inviteId: string }> };

export default async function WorkspaceMemberInvitePage({ params }: PageProps) {
  const { inviteId } = await params;
  const [t, tEyebrow, tMembers, tDetail] = await Promise.all([
    getTranslations("configure.pages.membersInvite"),
    getTranslations("configure.eyebrows"),
    getTranslations("configure.pages.members"),
    getTranslations("configure.schemaDetail"),
  ]);
  const membership = await requireWorkspaceAdmin();
  const service = createServiceRoleClient();
  const invite = await getWorkspaceMemberInviteById(
    service,
    membership.organizationId,
    inviteId,
  );

  if (!invite) {
    notFound();
  }

  const origin = await getAuthRedirectOrigin();
  const locale = await getLocale();
  const inviteUrl =
    invite.effectiveStatus === "pending" && origin
      ? buildMemberInviteUrl(origin, invite.token, locale)
      : "";

  return (
    <WorkspaceSettingsPageShell>
      <ConfigureBackLink href="/dashboard/members" label={tMembers("title")} />
      <WorkspaceSettingsPageHeader
        eyebrow={tEyebrow("access")}
        title={invite.email}
        description={t("description", { org: invite.organizationName })}
      />
      <section className="platform-admin-section">
        <SchemaDetailGrid>
          <SchemaDetailItem label={tDetail("profile")} value={invite.permissionProfileName} />
          <SchemaDetailItem label={tDetail("invitedBy")} value={invite.invitedByLabel} />
          <SchemaDetailItem label={tDetail("email")} value={invite.email} />
        </SchemaDetailGrid>
      </section>
      {invite.effectiveStatus === "accepted" ? (
        <AdminServerError title={t("inviteCompletedTitle")} message={t("inviteCompletedMessage")} />
      ) : (
        <MemberInvitePanel invite={invite} initialInviteUrl={inviteUrl} />
      )}
    </WorkspaceSettingsPageShell>
  );
}
