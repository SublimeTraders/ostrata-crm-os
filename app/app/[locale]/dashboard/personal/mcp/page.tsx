import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";

import { PersonalMcpConnectSection } from "@/components/workspace/personal-mcp-connect-section";
import { PersonalSettingsPageShell } from "@/components/workspace/personal-settings-page-shell";
import { WorkspaceSettingsPageHeader } from "@/components/workspace/workspace-settings-page-header";
import { listMemberMcpConnectionsForUser } from "@/lib/mcp/member-connections";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  const t = await getTranslations("configure.pages.personalMcp");
  return {
    title: t("title"),
  };
}

export const dynamic = "force-dynamic";

export default async function PersonalMcpPage() {
  const [t, tEyebrow] = await Promise.all([
    getTranslations("configure.pages.personalMcp"),
    getTranslations("configure.eyebrows"),
  ]);
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const headerStore = await headers();
  const host = headerStore.get("x-forwarded-host") ?? headerStore.get("host");
  const protocol = headerStore.get("x-forwarded-proto") ?? "https";
  const baseUrl = host ? `${protocol}://${host}` : "";

  const [mcpConnections, memberRow] = await Promise.all([
    listMemberMcpConnectionsForUser(supabase, membership.organizationId, membership.userId),
    supabase
      .from("organization_members")
      .select("permission_profile_id, permission_profiles ( name )")
      .eq("organization_id", membership.organizationId)
      .eq("user_id", membership.userId)
      .maybeSingle(),
  ]);

  const profileJoin = memberRow.data?.permission_profiles as
    | { name: string }
    | { name: string }[]
    | null
    | undefined;
  const permissionProfileName = Array.isArray(profileJoin)
    ? profileJoin[0]?.name ?? "—"
    : profileJoin?.name ?? "—";

  const { getPlatformBillingPlan } = await import("@/lib/billing/platform-billing-plan");
  const { isWorkspaceAdminRole } = await import("@/lib/workspace/membership");
  const plan = await getPlatformBillingPlan();

  return (
    <PersonalSettingsPageShell>
      <WorkspaceSettingsPageHeader
        eyebrow={tEyebrow("personalSpace")}
        title={t("title")}
        description={t("description", { profile: permissionProfileName })}
      />
      <PersonalMcpConnectSection
        baseUrl={baseUrl}
        connections={mcpConnections.ok ? mcpConnections.rows : []}
        isWorkspaceAdmin={isWorkspaceAdminRole(membership.role)}
        monthlyAmountCents={plan.monthlyAmountCents}
        yearlyDiscountPercent={plan.yearlyDiscountPercent}
        currency={plan.currency}
      />
    </PersonalSettingsPageShell>
  );
}
