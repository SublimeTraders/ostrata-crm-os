"use client";

import { useTranslations } from "next-intl";

import type { StandardViewDetailPayload } from "@/app/[locale]/dashboard/views/standard-actions";
import { StandardViewWorkspace } from "@/components/standard-views/standard-view-workspace";
import { Link } from "@/i18n/navigation";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";

type Props = {
  detail: StandardViewDetailPayload;
  initialRecords: PilotRecordListItem[];
  initialTotalMatched: number;
  initialTruncated: boolean;
  viewIdBySchemaId: ReadonlyMap<string, string>;
};

export function DashboardsViewsApp({
  detail,
  initialRecords,
  initialTotalMatched,
  initialTruncated,
  viewIdBySchemaId,
}: Props) {
  const t = useTranslations("Dashboards");

  return (
    <main className="mx-auto w-full max-w-6xl px-[length:var(--space-4)] py-[length:var(--space-6)]">
      <header className="mb-[length:var(--space-4)]">
        <p className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
          <Link href="/dashboard/views" className="hover:text-[var(--fg-2)]">
            {t("viewsEyebrow")}
          </Link>
        </p>
        <h1 className="mt-[length:var(--space-2)] text-[length:var(--text-xl)] font-semibold tracking-[var(--tracking-snug)] text-[var(--fg-1)]">
          {t("dashboards")}
        </h1>
        <p className="mt-[length:var(--space-2)] max-w-prose text-[length:var(--text-sm)] text-[var(--fg-3)]">
          {t("dashboardsPageDescription")}
        </p>
      </header>

      <div className="min-w-0">
        <StandardViewWorkspace
          detail={detail}
          initialRecords={initialRecords}
          initialTotalMatched={initialTotalMatched}
          initialTruncated={initialTruncated}
          skipInitialRecordsFetch
          hideTitle
          viewIdBySchemaId={viewIdBySchemaId}
        />
      </div>
    </main>
  );
}
