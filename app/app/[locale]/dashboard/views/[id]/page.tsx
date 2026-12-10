import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";

import { getLiveViewAction, getLiveViewSeedAction } from "@/app/[locale]/dashboard/views/actions";
import { LiveViewPageShell } from "@/components/live-views/live-view-page-shell";
import { redirect } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";
import { getWorkspaceBranding } from "@/lib/workspace/workspace-branding";

export const dynamic = "force-dynamic";

/** Static Views children that must not be treated as Live view ids. */
const RESERVED_VIEWS_SEGMENTS = {
  dashboards: "/dashboard/views/dashboards",
  /** Legacy FR slug before path was aligned to `dashboards`. */
  "tableaux-de-bord": "/dashboard/views/dashboards",
  standard: "/dashboard/views/standard",
} as const;

const LIVE_VIEW_ID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Props = {
  params: Promise<{ id: string }>;
};

export default async function LiveViewDetailPage({ params }: Props) {
  const { id } = await params;
  const reserved =
    RESERVED_VIEWS_SEGMENTS[id as keyof typeof RESERVED_VIEWS_SEGMENTS];
  if (reserved) {
    const locale = await getLocale();
    redirect({ href: reserved, locale });
  }
  if (!LIVE_VIEW_ID_RE.test(id)) {
    notFound();
  }

  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const branding = await getWorkspaceBranding(supabase, membership.organizationId);

  const viewResult = await getLiveViewAction(id);
  if (!viewResult.ok) {
    notFound();
  }

  const seedResult = await getLiveViewSeedAction(id);
  if (!seedResult.ok) {
    notFound();
  }

  const view = viewResult.view;

  return (
    <LiveViewPageShell
      viewId={view.id}
      title={view.title}
      storedHtml={view.html}
      htmlVersion={view.htmlVersion}
      canEdit={view.isOwner}
      initialSeed={seedResult.seed}
      pilotName={branding.pilotName}
      pilotAvatarUrl={branding.avatarUrl}
    />
  );
}
