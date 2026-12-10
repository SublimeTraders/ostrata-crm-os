import { getLocale, getTranslations } from "next-intl/server";

import {
  getStandardViewsBootstrapAction,
  loadStandardViewWorkspaceAction,
} from "@/app/[locale]/dashboard/views/standard-actions";
import {
  dashboardsViewIds,
  isDashboardsSchema,
} from "@/components/dashboards/is-dashboards-schema";
import { DashboardsViewsApp } from "@/components/dashboards/dashboards-views-app";
import { Link, redirect } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { buildViewIdBySchemaId } from "@/lib/standard-views/record-deep-link";
import { getMemberPermissionCapabilities } from "@/lib/workspace/member-permissions";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";
import { canAccessDashboardFeature } from "@/lib/workspace/permission-profiles";

import "@/app/admin-platform.css";
import "@/app/operations.css";

export const dynamic = "force-dynamic";

export default async function DashboardsViewsPage() {
  const t = await getTranslations("Dashboards");
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const capabilities = await getMemberPermissionCapabilities(
    supabase,
    membership.organizationId,
    membership.userId,
  );

  if (!canAccessDashboardFeature(capabilities, "read")) {
    const locale = await getLocale();
    redirect({ href: "/dashboard/views/standard", locale });
  }

  const bootstrap = await getStandardViewsBootstrapAction();
  if (!bootstrap.ok) {
    return (
      <main className="p-[length:var(--space-6)]">
        <p className="text-[var(--danger)]" role="alert">
          {bootstrap.error}
        </p>
      </main>
    );
  }

  const dashViewIds = dashboardsViewIds(bootstrap.data);
  const dashboardsView =
    bootstrap.data.views.find((view) => dashViewIds.has(view.id)) ?? null;

  if (!dashboardsView) {
    return (
      <main className="mx-auto max-w-3xl px-[length:var(--space-4)] py-[length:var(--space-8)]">
        <h1 className="text-[length:var(--text-xl)] font-semibold text-[var(--fg-1)]">
          {t("dashboards")}
        </h1>
        <p className="mt-[length:var(--space-2)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
          {t("dashboardsUnavailable")}
        </p>
        <p className="mt-[length:var(--space-4)]">
          <Link
            href="/dashboard/views"
            className="text-[length:var(--text-sm)] text-[var(--accent)] hover:underline"
          >
            {t("backToViews")}
          </Link>
        </p>
      </main>
    );
  }

  const loaded = await loadStandardViewWorkspaceAction({
    viewId: dashboardsView.id,
  });
  if (!loaded.ok) {
    return (
      <main className="p-[length:var(--space-6)]">
        <p className="text-[var(--danger)]" role="alert">
          {loaded.error}
        </p>
      </main>
    );
  }

  if (!isDashboardsSchema(loaded.detail.schema)) {
    return (
      <main className="p-[length:var(--space-6)]">
        <p className="text-[var(--danger)]" role="alert">
          {t("dashboardsUnavailable")}
        </p>
      </main>
    );
  }

  const viewIdBySchemaId = buildViewIdBySchemaId(bootstrap.data.views);

  return (
    <DashboardsViewsApp
      detail={loaded.detail}
      initialRecords={loaded.records}
      initialTotalMatched={loaded.totalMatched}
      initialTruncated={loaded.truncated}
      viewIdBySchemaId={viewIdBySchemaId}
    />
  );
}
