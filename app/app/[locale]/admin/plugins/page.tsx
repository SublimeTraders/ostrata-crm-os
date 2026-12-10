/**
 * Platform Admin: Plugin Catalog (Lot3)
 *
 * Edit plugin prices, listing status, view catalog.
 * Per-workspace grants/trials are managed on the organization detail page.
 */

import { Puzzle } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";

import { AdminPluginEditor } from "@/components/admin/admin-plugin-editor";
import { PlatformAdminPageHeader } from "@/components/admin/platform-admin-page-header";
import { PlatformAdminPageShell } from "@/components/admin/platform-admin-page-shell";
import { requirePlatformAdminPage } from "@/lib/admin/require-platform-admin";
import { formatMoneyCents } from "@/lib/billing/pricing";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { cn } from "@/lib/utils";

export const metadata = {
  title: "Plugins — Platform",
};

export const dynamic = "force-dynamic";

interface Plugin {
  id: string;
  name: string;
  description: string;
  icon: string | null;
  status: "draft" | "published";
  stripe_product_id: string | null;
  stripe_price_id?: string | null;
  monthly_amount_cents?: number | null;
  stripe_prices_synced_at?: string | null;
  created_at: string;
  updated_at: string;
}

interface PluginVersion {
  id: string;
  version: string;
  is_latest: boolean;
  published_at: string;
}

async function getPluginCatalog(): Promise<Plugin[]> {
  const supabase = createServiceRoleClient();

  const { data: plugins, error } = await supabase
    .from("plugins")
    .select(
      `
      *,
      plugin_versions(
        id,
        version,
        is_latest,
        published_at
      )
    `,
    )
    .order("name", { ascending: true });

  if (error) {
    console.error("[admin-plugins] Failed to fetch catalog:", error);
    throw new Error(`Failed to load plugin catalog: ${error.message}`);
  }

  return plugins as Plugin[];
}

function statusClass(status: Plugin["status"]): string {
  if (status === "published") return "text-[var(--success)]";
  return "text-[var(--warning)]";
}

function statusDotClass(status: Plugin["status"]): string {
  if (status === "published") return "bg-[var(--success)]";
  return "bg-[var(--warning)]";
}

export default async function AdminPluginsPage() {
  await requirePlatformAdminPage("organizations");
  const [t, locale] = await Promise.all([
    getTranslations("admin"),
    getLocale(),
  ]);
  const plugins = await getPluginCatalog();

  return (
    <PlatformAdminPageShell>
      <PlatformAdminPageHeader
        eyebrow={t("platformControl")}
        title={t("plugins")}
        description={t("pluginsDesc")}
      />

      <section aria-labelledby="plugins-heading" className="platform-admin-section">
        <div>
          <h2
            id="plugins-heading"
            className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
          >
            {t("pluginCatalog")}
          </h2>
          <p className="mt-[length:var(--space-2)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
            {t("pluginCount", { count: plugins.length })}
          </p>
        </div>

        {plugins.length === 0 ? (
          <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">{t("noPluginsYet")}</p>
        ) : (
          <ul className="flex flex-col gap-[length:var(--space-4)]">
            {plugins.map((plugin) => {
              const versions = (
                plugin as Plugin & { plugin_versions: PluginVersion[] }
              ).plugin_versions;
              const latest = versions.find((v) => v.is_latest);

              return (
                <li key={plugin.id} className="platform-admin-card">
                  <div className="flex flex-col gap-[length:var(--space-5)] lg:flex-row lg:items-start lg:justify-between">
                    <div className="flex min-w-0 flex-1 items-start gap-[length:var(--space-3)]">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] text-[var(--fg-2)]">
                        <Puzzle className="size-5" strokeWidth={1.5} aria-hidden />
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-[length:var(--text-base)] font-semibold text-[var(--fg-1)]">
                          {plugin.name}
                        </h3>
                        <p className="mt-[length:var(--space-1)] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
                          {plugin.description}
                        </p>
                        <div className="mt-[length:var(--space-3)] flex flex-wrap items-center gap-x-[length:var(--space-3)] gap-y-1 text-[length:var(--text-xs)] text-[var(--fg-3)]">
                          <span className="font-mono">
                            {t("pluginId")}: {plugin.id}
                          </span>
                          <span className="text-[var(--fg-4)]" aria-hidden>
                            ·
                          </span>
                          <span
                            className={cn(
                              "inline-flex items-center gap-[length:var(--space-2)] font-medium",
                              statusClass(plugin.status),
                            )}
                          >
                            <span
                              className={cn(
                                "size-1.5 shrink-0 rounded-full",
                                statusDotClass(plugin.status),
                              )}
                              aria-hidden
                            />
                            {t("pluginStatus")}: {t(`pluginStatusValue.${plugin.status}`)}
                          </span>
                          {latest ? (
                            <>
                              <span className="text-[var(--fg-4)]" aria-hidden>
                                ·
                              </span>
                              <span>
                                {t("pluginVersion")}: {latest.version}
                              </span>
                            </>
                          ) : null}
                          {plugin.monthly_amount_cents != null ? (
                            <>
                              <span className="text-[var(--fg-4)]" aria-hidden>
                                ·
                              </span>
                              <span>
                                {formatMoneyCents(plugin.monthly_amount_cents, "eur", locale)}{" "}
                                {t("pluginPricePerMonthHt")}
                              </span>
                            </>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <AdminPluginEditor plugin={plugin} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </PlatformAdminPageShell>
  );
}
