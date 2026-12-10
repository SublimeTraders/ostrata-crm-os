import { redirect } from "@/i18n/navigation";
import { getLocale } from "next-intl/server";

import { getStandardViewsBootstrapAction } from "@/app/[locale]/dashboard/views/standard-actions";
import { dashboardsViewIds } from "@/components/dashboards/is-dashboards-schema";
import { StandardViewsApp } from "@/components/standard-views/standard-views-app";

type Props = {
  params: Promise<{ viewId: string }>;
};

export default async function StandardViewByIdPage({ params }: Props) {
  const { viewId } = await params;
  const bootstrap = await getStandardViewsBootstrapAction();
  if (bootstrap.ok && dashboardsViewIds(bootstrap.data).has(viewId)) {
    const locale = await getLocale();
    redirect({ href: "/dashboard/views/dashboards", locale });
  }
  return <StandardViewsApp initialViewId={viewId} />;
}
