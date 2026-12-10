import { notFound } from "next/navigation";

import { resolveAuthUserEmails } from "@/lib/admin/auth-users";
import { OrganizationAiCreditsPanel } from "@/components/admin/organization-ai-credits-panel";
import { OrganizationAiLimitsForm } from "@/components/admin/organization-ai-limits-form";
import { OrganizationDiscountCodesPanel } from "@/components/admin/organization-discount-codes-panel";
import { OrganizationPeoplePanel } from "@/components/admin/organization-people-panel";
import {
  OrganizationPluginsPanel,
  type AdminCatalogPluginOption,
  type AdminOrgPluginRow,
} from "@/components/admin/organization-plugins-panel";
import { OrganizationSeatsPanel } from "@/components/admin/organization-seats-panel";
import { OrganizationSubscriptionPanel } from "@/components/admin/organization-subscription-panel";
import {
  OrganizationWorkspaceDetailsPanel,
  OrganizationWorkspaceIdentityCard,
} from "@/components/admin/organization-metrics-panel";
import { AdminServerError } from "@/components/admin/admin-server-error";
import { PlatformAdminPageHeader } from "@/components/admin/platform-admin-page-header";
import { PlatformAdminPageShell } from "@/components/admin/platform-admin-page-shell";
import {
  loadAdminOrganizationOwner,
  loadAdminOrganizationPeople,
  loadAdminOrganizationSubscription,
} from "@/lib/admin/organization-admin-people";
import { loadOrganizationDetailMetrics } from "@/lib/admin/organization-metrics";
import { requirePlatformAdminPage } from "@/lib/admin/require-platform-admin";
import { getOrganizationAiWalletSummary } from "@/lib/ai/ai-credits";
import { tryCreateServiceRoleClient } from "@/lib/supabase/try-service-role-client";
import { getWorkspaceSeatSummary } from "@/lib/workspace/seats";
import { listAssignablePermissionProfiles } from "@/lib/workspace/workspace-users";

export const metadata = {
  title: "Workspace details — Platform",
};

export const dynamic = "force-dynamic";

export default async function PlatformOrganizationDetailPage({
  params,
}: {
  params: Promise<{ orgId: string }>;
}) {
  const { orgId } = await params;
  const admin = await requirePlatformAdminPage("organizations");
  const serviceResult = tryCreateServiceRoleClient();

  if (!serviceResult.ok) {
    return (
      <PlatformAdminPageShell>
        <AdminServerError
          title="Configuration required"
          message={serviceResult.message}
        />
      </PlatformAdminPageShell>
    );
  }

  const service = serviceResult.client;

  const [seatSummary, aiWallet] = await Promise.all([
    getWorkspaceSeatSummary(service, orgId),
    getOrganizationAiWalletSummary(orgId),
  ]);

  const [
    metrics,
    subscription,
    people,
    owner,
    assignableProfiles,
    entitlementsResult,
    catalogResult,
  ] =
    await Promise.all([
      loadOrganizationDetailMetrics(service, orgId),
      loadAdminOrganizationSubscription(service, orgId, seatSummary),
      loadAdminOrganizationPeople(service, orgId, seatSummary),
      loadAdminOrganizationOwner(service, orgId),
      listAssignablePermissionProfiles(service, orgId).catch((err) => {
        console.error("[admin/org-detail] profiles", err);
        return [];
      }),
      service
        .from("workspace_plugins")
        .select(
          `
          id,
          plugin_id,
          version,
          status,
          stripe_subscription_id,
          trial_ends_at,
          grace_ends_at,
          subscribed_at,
          plugins ( name )
        `,
        )
        .eq("workspace_id", orgId)
        .neq("status", "purged")
        .order("subscribed_at", { ascending: false }),
      service.from("plugins").select("id, name, status").order("name", { ascending: true }),
    ]);

  if (!metrics) {
    notFound();
  }

  const entitlements: AdminOrgPluginRow[] = (entitlementsResult.data ?? []).map(
    (row) => {
      const pluginJoin = row.plugins as { name?: string } | { name?: string }[] | null;
      const pluginName = Array.isArray(pluginJoin)
        ? pluginJoin[0]?.name
        : pluginJoin?.name;
      return {
        id: row.id as string,
        plugin_id: row.plugin_id as string,
        plugin_name: pluginName || (row.plugin_id as string),
        version: row.version as string,
        status: row.status as string,
        stripe_subscription_id: (row.stripe_subscription_id as string | null) ?? null,
        trial_ends_at: (row.trial_ends_at as string | null) ?? null,
        grace_ends_at: (row.grace_ends_at as string | null) ?? null,
        subscribed_at: row.subscribed_at as string,
      };
    },
  );

  const catalog: AdminCatalogPluginOption[] = (catalogResult.data ?? []).map((p) => ({
    id: p.id as string,
    name: p.name as string,
    status: p.status as string,
  }));

  const labelIds = [
    ...new Set(
      seatSummary.seats
        .flatMap((s) => [s.createdBy, s.assignedUserId])
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const userLabels: Record<string, string> = {};
  if (labelIds.length > 0) {
    const { data: members } = await service
      .from("organization_members")
      .select("user_id, first_name, last_name")
      .eq("organization_id", orgId)
      .in("user_id", labelIds);
    for (const m of members ?? []) {
      const name = [m.first_name, m.last_name].filter(Boolean).join(" ").trim();
      if (name) {
        userLabels[m.user_id] = name;
      }
    }

    // Seat `created_by` is usually a platform admin, not an org member — fall
    // back to their auth email for any id still unlabeled.
    const unlabeledIds = labelIds.filter((id) => !userLabels[id]);
    if (unlabeledIds.length > 0) {
      const emailById = await resolveAuthUserEmails(service, unlabeledIds);
      for (const id of unlabeledIds) {
        userLabels[id] = emailById.get(id) ?? id.slice(0, 8);
      }
    }
  }

  return (
    <PlatformAdminPageShell dense>
      <PlatformAdminPageHeader
        eyebrow="Workspace details"
        title={metrics.name}
        description="At-a-glance status, people, seats, AI usage, and scale for this tenant."
      />

      {subscription ? (
        <OrganizationSubscriptionPanel
          view={subscription}
          owner={owner}
          memberCount={people.filter((row) => row.kind === "member").length}
        />
      ) : null}

      <OrganizationDiscountCodesPanel
        organizationId={orgId}
        stripeSubscriptionId={subscription?.billing.stripeSubscriptionId ?? null}
      />

      <OrganizationPeoplePanel
        rows={people}
        organizationId={orgId}
        availableSeats={seatSummary.available}
        profiles={assignableProfiles.map((p) => ({
          id: p.id,
          name: p.name,
          apiName: p.apiName,
        }))}
      />

      <OrganizationPluginsPanel
        organizationId={orgId}
        entitlements={entitlements}
        catalog={catalog}
      />

      <OrganizationAiCreditsPanel
        organizationId={orgId}
        wallet={{
          available: aiWallet.available,
          allowanceMicrocents: aiWallet.allowanceMicrocents,
          purchasedMicrocents: aiWallet.purchasedMicrocents,
          monthlyAllowanceCents: aiWallet.monthlyAllowanceCents,
          creditPeriod: aiWallet.creditPeriod,
        }}
        canAdjustBalances={admin.permissions.aiCredits}
      />

      <div className="grid items-stretch gap-[length:var(--space-4)] lg:grid-cols-2">
        <OrganizationAiLimitsForm organizationId={orgId} metrics={metrics} />
        <OrganizationWorkspaceIdentityCard
          metrics={metrics}
          owner={owner}
          billingLegalName={subscription?.billingLegalName ?? null}
          billingEmail={subscription?.billingEmail ?? null}
          className="h-full"
        />
      </div>

      <OrganizationSeatsPanel
        organizationId={orgId}
        total={seatSummary.total}
        consumed={seatSummary.consumed}
        available={seatSummary.available}
        seats={seatSummary.seats}
        userLabels={userLabels}
      />

      <OrganizationWorkspaceDetailsPanel metrics={metrics} />
    </PlatformAdminPageShell>
  );
}
