import { getTranslations } from "next-intl/server";

import { listLiveViewsAction } from "@/app/[locale]/dashboard/views/actions";
import { LiveViewsList } from "@/components/live-views/live-views-list";
import { formatEditedAtLabel } from "@/lib/format/relative-time";
import { Link } from "@/i18n/navigation";

import "@/components/live-views/live-views-list.css";

export const dynamic = "force-dynamic";

export default async function LiveViewsPage() {
  const t = await getTranslations("views");
  const result = await listLiveViewsAction();
  const items = (result.ok ? result.items : []).map((item) => ({
    ...item,
    editedAtLabel: formatEditedAtLabel(item.updatedAt),
  }));

  return (
    <main className="mx-auto max-w-6xl px-[length:var(--space-4)] py-[length:var(--space-8)]">
      <header className="mb-[length:var(--space-6)]">
        <p className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
          {t("eyebrow")}
        </p>
        <h1 className="mt-[length:var(--space-2)] text-[length:var(--text-xl)] font-semibold tracking-[var(--tracking-snug)] text-[var(--fg-1)]">
          {t("title")}
        </h1>
        <p className="mt-[length:var(--space-2)] max-w-prose text-[length:var(--text-sm)] text-[var(--fg-3)]">
          {t.rich("description", {
            operationsLink: (chunks) => (
              <Link href="/dashboard/operations" className="text-[var(--accent)] hover:underline">
                {chunks}
              </Link>
            ),
          })}
        </p>
      </header>

      <LiveViewsList items={items} />
    </main>
  );
}
