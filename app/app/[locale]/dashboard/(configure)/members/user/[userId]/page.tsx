import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { AdminServerError } from "@/components/admin/admin-server-error";
import { ConfigureBackLink } from "@/components/workspace/configure-back-link";
import { EditWorkspaceUserForm } from "@/components/workspace/edit-workspace-user-form";
import { WorkspaceMemberActiveSwitch } from "@/components/workspace/workspace-user-active-switch";
import { SchemaDetailGrid, SchemaDetailItem } from "@/components/workspace/schema-detail";
import { WorkspaceSettingsPageHeader } from "@/components/workspace/workspace-settings-page-header";
import { WorkspaceSettingsPageShell } from "@/components/workspace/workspace-settings-page-shell";
import { formatSchemaDate } from "@/lib/workspace/format-schema-date";
import { getWorkspaceRoleLabelKey } from "@/lib/workspace/role-label";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";
import { getWorkspaceUserDetail } from "@/lib/workspace/workspace-users";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ userId: string }> };

export async function generateMetadata({ params }: PageProps) {
  const { userId } = await params;
  const [t, membership] = await Promise.all([
    getTranslations("configure.metadata"),
    requireWorkspaceAdmin(),
  ]);
  const result = await getWorkspaceUserDetail(membership.organizationId, userId);
  return {
    title: result.ok
      ? t("memberDetail", { name: result.user.displayName })
      : t("memberDetailFallback"),
  };
}

export default async function WorkspaceMemberDetailPage({ params }: PageProps) {
  const { userId } = await params;
  const [t, tEyebrow, tDetail, tMembers, tRoles, tStatus, tMembersSection, tServerError, membership] =
    await Promise.all([
      getTranslations("configure.pages.membersUser"),
      getTranslations("configure.eyebrows"),
      getTranslations("configure.schemaDetail"),
      getTranslations("configure.pages.members"),
      getTranslations("configure.roles"),
      getTranslations("configure.membersSection.status"),
      getTranslations("configure.membersSection"),
      getTranslations("configure.serverError.loadMember"),
      requireWorkspaceAdmin(),
    ]);
  const result = await getWorkspaceUserDetail(membership.organizationId, userId);

  if (result.ok === false && result.error === "not_found") {
    notFound();
  }

  if (!result.ok) {
    return (
      <WorkspaceSettingsPageShell>
        <AdminServerError
          title={tServerError("title")}
          message={result.message ?? tServerError("unknown")}
        />
      </WorkspaceSettingsPageShell>
    );
  }

  const user = result.user;
  const isOwner = user.role === "owner";

  return (
    <WorkspaceSettingsPageShell>
      <ConfigureBackLink href="/dashboard/members" label={tMembers("title")} />
      <WorkspaceSettingsPageHeader
        eyebrow={tEyebrow("access")}
        title={user.displayName}
        description={user.email ?? user.username ?? t("descriptionFallback")}
      />
      <section className="platform-admin-section" aria-labelledby="member-status-heading">
        <h2 id="member-status-heading" className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">{t("status")}</h2>
        <div className="flex items-center gap-[length:var(--space-4)]">
          <WorkspaceMemberActiveSwitch userId={user.userId} checked={user.status === "active"} disabled={user.userId === membership.userId} disabledReason={tMembersSection("selfDeactivateDisabled")} />
          <span className="text-[length:var(--text-sm)] text-[var(--fg-2)]">{user.status === "active" ? tStatus("active") : tStatus("inactive")}</span>
        </div>
      </section>
      <section className="platform-admin-section" aria-labelledby="member-details-heading">
        <h2 id="member-details-heading" className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">{t("details")}</h2>
        <SchemaDetailGrid>
          <SchemaDetailItem label={tDetail("profile")} value={user.permissionProfileName} />
          <SchemaDetailItem label={tDetail("role")} value={tRoles(getWorkspaceRoleLabelKey(user.role))} />
          <SchemaDetailItem label={tDetail("created")} value={formatSchemaDate(user.createdAt)} mono />
          <SchemaDetailItem label={tDetail("lastLogin")} value={formatSchemaDate(user.lastSignInAt)} mono />
        </SchemaDetailGrid>
      </section>
      <section className="platform-admin-section" aria-labelledby="member-edit-heading">
        <h2 id="member-edit-heading" className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">{t("edit")}</h2>
        <EditWorkspaceUserForm user={user} profiles={user.availableProfiles} isOwner={isOwner} />
      </section>
    </WorkspaceSettingsPageShell>
  );
}
