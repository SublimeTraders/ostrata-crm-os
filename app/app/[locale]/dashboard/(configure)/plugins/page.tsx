/**
 * Workspace Plugins Page (Lot3)
 *
 * Browse published plugins, view status, subscribe/cancel/resubscribe.
 * Owner/admin can mutate; members read-only.
 */

import { getTranslations } from "next-intl/server";

import { WorkspacePluginsPanel } from "@/components/plugins/workspace-plugins-panel";
import { WorkspaceSettingsPageHeader } from "@/components/workspace/workspace-settings-page-header";
import { WorkspaceSettingsPageShell } from "@/components/workspace/workspace-settings-page-shell";
import { expirePluginTrials } from "@/lib/plugins/admin-plugin-grant";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";

export const metadata = {
  title: "Plugins — Setup",
};

export const dynamic = "force-dynamic";

type PageProps = {
  searchParams: Promise<{ checkout?: string; session_id?: string; plugin_id?: string }>;
};

export default async function WorkspacePluginsPage({ searchParams }: PageProps) {
  const [t, tEyebrow, params] = await Promise.all([
    getTranslations("plugins"),
    getTranslations("configure.eyebrows"),
    searchParams,
  ]);

  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  const service = createServiceRoleClient();

  const canMutate = true;
  const checkoutSessionId =
    params.checkout === "complete" ? params.session_id?.trim() || null : null;

  // Promote overdue admin trials into grace so UI matches cancel behavior immediately.
  await expirePluginTrials(service, new Date(), membership.organizationId);

  const [{ data: publishedPlugins }, { data: workspacePlugins }] = await Promise.all([
    service
      .from("plugins")
      .select(
        `
      id,
      name,
      description,
      icon,
      status,
      stripe_product_id,
      stripe_price_id,
      monthly_amount_cents,
      plugin_versions!inner(version, is_latest)
    `,
      )
      .eq("status", "published")
      .eq("plugin_versions.is_latest", true)
      .order("name", { ascending: true }),
    supabase
      .from("workspace_plugins")
      .select("*")
      .eq("workspace_id", membership.organizationId),
  ]);

  // Keep entitled / grace plugins visible even if the catalog entry was unpublished.
  const subscribedIds = [
    ...new Set(
      (workspacePlugins || [])
        .filter(
          (row) =>
            row.status === "active" ||
            row.status === "trialing" ||
            row.status === "grace",
        )
        .map((row) => row.plugin_id),
    ),
  ];
  const missingIds = subscribedIds.filter(
    (id) => !(publishedPlugins || []).some((plugin) => plugin.id === id),
  );

  let catalogPlugins = publishedPlugins || [];
  if (missingIds.length > 0) {
    const { data: retained } = await service
      .from("plugins")
      .select(
        `
      id,
      name,
      description,
      icon,
      status,
      stripe_product_id,
      stripe_price_id,
      monthly_amount_cents,
      plugin_versions!inner(version, is_latest)
    `,
      )
      .in("id", missingIds)
      .eq("plugin_versions.is_latest", true);
    catalogPlugins = [...catalogPlugins, ...(retained || [])];
  }

  return (
    <WorkspaceSettingsPageShell>
      <WorkspaceSettingsPageHeader
        eyebrow={tEyebrow("workspace")}
        title={t("title")}
        description={t("description")}
      />

      <WorkspacePluginsPanel
        catalogPlugins={catalogPlugins || []}
        workspacePlugins={workspacePlugins || []}
        workspaceId={membership.organizationId}
        canMutate={canMutate}
        checkoutSessionId={checkoutSessionId}
      />
    </WorkspaceSettingsPageShell>
  );
}
