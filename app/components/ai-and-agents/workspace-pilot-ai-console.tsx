"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";

import { AiFieldBatchSection } from "@/components/ai-and-agents/ai-field-batch-section";
import {
  AiTierAndCreditsSection,
  type AiWalletSummaryProps,
} from "@/components/ai-and-agents/ai-tier-and-credits-section";
import { WorkspacePilotAiSettings } from "@/components/ai-and-agents/workspace-pilot-ai-settings";
import { useSetupGuide } from "@/components/setup-guide/setup-guide-provider";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ADMIN_TABLE_FRAME } from "@/components/admin/admin-table-styles";
import { Link } from "@/i18n/navigation";
import { useAppNavigationLocale } from "@/lib/i18n/use-app-navigation-locale";
import type { AiFieldBatchJobListItem } from "@/lib/ai/ai-field-batch-types";
import type { AiQualityPreset } from "@/lib/ai/quality-presets";
import type { WorkspaceAiUsageSummary } from "@/lib/ai/workspace-ai-usage";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { cn } from "@/lib/utils";

type ActionResult = { ok: true } | { ok: false; error: string };

export type AiTierAndCreditsProps = {
  initialPreset: AiQualityPreset | null;
  platformDefault: AiQualityPreset;
  locked: boolean;
  wallet: AiWalletSummaryProps;
  savePresetAction: (preset: string | null) => Promise<ActionResult>;
};

export type ToolCatalogEntry = {
  name: string;
  category: string;
  description: string;
  isWrite: boolean;
};

export type SkillCatalogEntry = {
  name: string;
  label: string;
  description: string;
};

type TabId = "overview" | "instructions" | "skills" | "tools" | "usage" | "batch";

const TAB_IDS: TabId[] = [
  "overview",
  "instructions",
  "skills",
  "tools",
  "usage",
  "batch",
];

function parseTabId(value: string | null): TabId | null {
  if (!value) return null;
  return (TAB_IDS as readonly string[]).includes(value) ? (value as TabId) : null;
}

type Props = {
  initialInstructions: string;
  skills: SkillCatalogEntry[];
  tools: ToolCatalogEntry[];
  /** Read-only Pilot chat model label (platform-managed, legacy path). */
  modelLabel: string;
  /** Read-only fast model summary (platform-managed, legacy path). */
  routerLabel: string;
  /** Gateway path: read-only AI quality preset label (replaces model rows when no selector). */
  presetLabel?: string | null;
  /**
   * Gateway path: tier selector + credit tracker. Null/undefined when Gateway
   * is off — the Overview then falls back to the legacy read-only labels.
   */
  tierAndCredits?: AiTierAndCreditsProps | null;
  /** False when workspace_ai_instructions column is unavailable (pending migration). */
  columnsAvailable: boolean;
  usage: WorkspaceAiUsageSummary;
  /** EUR consumption (micro-cents) per UTC date from the credit ledger. */
  usageEurByDate?: Record<string, number>;
  aiSchemas: CustomObjectSchemaListItem[];
  initialJobs: AiFieldBatchJobListItem[];
  saveInstructionsAction: (instructions: string) => Promise<ActionResult>;
  revertInstructionsAction: () => Promise<ActionResult>;
};

export function WorkspacePilotAiConsole({
  initialInstructions,
  skills,
  tools,
  modelLabel,
  routerLabel,
  presetLabel,
  tierAndCredits,
  columnsAvailable,
  usage,
  usageEurByDate,
  aiSchemas,
  initialJobs,
  saveInstructionsAction,
  revertInstructionsAction,
}: Props) {
  const t = useTranslations("configure.pages.aiAndAgents.console");
  const searchParams = useSearchParams();
  const { tourActive, activeStep } = useSetupGuide();
  const guideWorkspaceAi = tourActive && activeStep?.id === "workspace-ai";

  const [tab, setTab] = React.useState<TabId>(() => {
    return parseTabId(searchParams.get("tab")) ?? "overview";
  });

  // Setup guide: Instructions tab hosts the textarea coachmark targets.
  React.useEffect(() => {
    if (guideWorkspaceAi) {
      setTab("instructions");
      return;
    }
    const fromUrl = parseTabId(searchParams.get("tab"));
    if (fromUrl) setTab(fromUrl);
  }, [guideWorkspaceAi, searchParams]);

  return (
    <div className="space-y-[length:var(--space-5)]">
      <div className="flex flex-wrap gap-2 border-b border-[var(--border-1)]" role="tablist">
        {TAB_IDS.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-[length:var(--text-sm)] font-medium",
              tab === id
                ? "border-[var(--accent)] text-[var(--fg-1)]"
                : "border-transparent text-[var(--fg-3)] hover:text-[var(--fg-2)]",
            )}
            onClick={() => setTab(id)}
          >
            {t(`tabs.${id}`)}
          </button>
        ))}
      </div>

      {tab === "overview" ? (
        <div className="space-y-[length:var(--space-4)]">
          {tierAndCredits ? (
            <AiTierAndCreditsSection
              initialPreset={tierAndCredits.initialPreset}
              platformDefault={tierAndCredits.platformDefault}
              locked={tierAndCredits.locked}
              wallet={tierAndCredits.wallet}
              savePresetAction={tierAndCredits.savePresetAction}
            />
          ) : null}
          <OverviewTab
            skillCount={skills.length}
            toolCount={tools.length}
            modelLabel={modelLabel}
            routerLabel={routerLabel}
            // Tier selector above is the source of truth — skip the
            // redundant preset/model summary in the Pilot card.
            presetLabel={tierAndCredits ? null : (presetLabel ?? null)}
            hideModelSummary={Boolean(tierAndCredits)}
            columnsAvailable={columnsAvailable}
          />
        </div>
      ) : null}

      {tab === "instructions" ? (
        columnsAvailable ? (
          <WorkspacePilotAiSettings
            initialInstructions={initialInstructions}
            saveAction={saveInstructionsAction}
            revertAction={revertInstructionsAction}
          />
        ) : (
          <MigrationPendingNotice feature="Workspace instructions" />
        )
      ) : null}

      {tab === "skills" ? <SkillsTab skills={skills} /> : null}

      {tab === "tools" ? <ToolsTab tools={tools} /> : null}

      {tab === "usage" ? (
        <UsageTab usage={usage} eurByDate={usageEurByDate ?? {}} />
      ) : null}

      {tab === "batch" ? (
        <AiFieldBatchSection schemas={aiSchemas} initialJobs={initialJobs} />
      ) : null}
    </div>
  );
}

function SectionCard({ children }: { children: React.ReactNode }) {
  return (
    <section className="space-y-[length:var(--space-4)] rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-5)]">
      {children}
    </section>
  );
}

function MigrationPendingNotice({ feature }: { feature: string }) {
  const t = useTranslations("configure.pages.aiAndAgents.console");
  return (
    <SectionCard>
      <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">
        {t("migrationPending", { feature })}
      </p>
    </SectionCard>
  );
}

function OverviewTab({
  skillCount,
  toolCount,
  modelLabel,
  routerLabel,
  presetLabel,
  hideModelSummary = false,
  columnsAvailable,
}: {
  skillCount: number;
  toolCount: number;
  modelLabel: string;
  routerLabel: string;
  presetLabel: string | null;
  /** True when the tier selector is shown above — omit preset/model rows. */
  hideModelSummary?: boolean;
  columnsAvailable: boolean;
}) {
  const t = useTranslations("configure.pages.aiAndAgents.console.overview");
  const appNavLocale = useAppNavigationLocale();

  return (
    <div className="space-y-[length:var(--space-4)]">
      <SectionCard>
        <div>
          <h2 className="text-[length:var(--text-lg)] font-semibold text-[var(--fg-1)]">
            {t("title")}
          </h2>
          <p className="mt-1 max-w-[68ch] text-[length:var(--text-sm)] text-[var(--fg-3)]">
            {t("body")}
          </p>
        </div>

        <dl className="grid gap-4 text-[length:var(--text-sm)] text-[var(--fg-2)] sm:grid-cols-3">
          {!hideModelSummary ? (
            presetLabel ? (
              <div>
                <dt className="text-[var(--fg-3)]">{t("qualityPreset")}</dt>
                <dd className="font-medium">{presetLabel}</dd>
              </div>
            ) : (
              <>
                <div>
                  <dt className="text-[var(--fg-3)]">{t("defaultModel")}</dt>
                  <dd className="font-medium">{modelLabel}</dd>
                </div>
                <div>
                  <dt className="text-[var(--fg-3)]">{t("routerModel")}</dt>
                  <dd className="font-medium">{routerLabel}</dd>
                </div>
              </>
            )
          ) : null}
          <div>
            <dt className="text-[var(--fg-3)]">{t("skills")}</dt>
            <dd className="font-medium">{skillCount}</dd>
          </div>
          <div>
            <dt className="text-[var(--fg-3)]">{t("tools")}</dt>
            <dd className="font-medium">{toolCount}+</dd>
          </div>
        </dl>

        {!columnsAvailable ? (
          <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
            {t("migrationPendingHint")}
          </p>
        ) : null}

        <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">
          {t("personalAiBefore")}{" "}
          <Link
            href="/dashboard/personal/ai"
            locale={appNavLocale}
            className="font-medium text-[var(--accent)] underline-offset-2 hover:underline"
          >
            {t("personalAiLink")}
          </Link>
          {t("personalMcpBefore")}{" "}
          <Link
            href="/dashboard/personal/mcp"
            locale={appNavLocale}
            className="font-medium text-[var(--accent)] underline-offset-2 hover:underline"
          >
            {t("personalMcpLink")}
          </Link>
          {t("personalAfter")}
        </p>
      </SectionCard>
    </div>
  );
}

function SkillsTab({ skills }: { skills: SkillCatalogEntry[] }) {
  const t = useTranslations("configure.pages.aiAndAgents.console.skills");
  return (
    <SectionCard>
      <div>
        <h2 className="text-[length:var(--text-base)] font-semibold text-[var(--fg-1)]">
          {t("title")}
        </h2>
        <p className="mt-1 text-[length:var(--text-sm)] text-[var(--fg-3)]">
          {t("description")}
        </p>
      </div>
      <div className={ADMIN_TABLE_FRAME}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("name")}</TableHead>
              <TableHead>{t("label")}</TableHead>
              <TableHead>{t("descriptionCol")}</TableHead>
              <TableHead className="w-[90px] text-center">{t("activeCol")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {skills.map((skill) => (
              <TableRow key={skill.name}>
                <TableCell className="font-mono text-[length:var(--text-xs)] text-[var(--fg-2)]">
                  {skill.name}
                </TableCell>
                <TableCell className="font-medium text-[var(--fg-1)]">{skill.label}</TableCell>
                <TableCell className="max-w-[46ch] text-[var(--fg-3)]">
                  {skill.description}
                </TableCell>
                <TableCell className="text-center">
                  <span className="inline-flex items-center rounded-full bg-[color-mix(in_oklch,var(--accent)_14%,transparent)] px-2 py-0.5 text-[length:var(--text-2xs)] font-medium text-[var(--accent)]">
                    {t("active")}
                  </span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </SectionCard>
  );
}

function ToolsTab({ tools }: { tools: ToolCatalogEntry[] }) {
  const t = useTranslations("configure.pages.aiAndAgents.console.tools");
  const [query, setQuery] = React.useState("");

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tools;
    return tools.filter(
      (tool) =>
        tool.name.toLowerCase().includes(q) ||
        tool.category.toLowerCase().includes(q) ||
        tool.description.toLowerCase().includes(q),
    );
  }, [tools, query]);

  return (
    <SectionCard>
      <div>
        <h2 className="text-[length:var(--text-base)] font-semibold text-[var(--fg-1)]">
          {t("title")}
        </h2>
        <p className="mt-1 text-[length:var(--text-sm)] text-[var(--fg-3)]">
          {t("description")}
        </p>
      </div>
      <Input
        placeholder={t("searchPlaceholder")}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="max-w-sm"
      />
      <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
        {t("count", { filtered: filtered.length, total: tools.length })}
      </p>
      <div className={cn(ADMIN_TABLE_FRAME, "max-h-[520px] overflow-y-auto")}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("name")}</TableHead>
              <TableHead className="w-[110px]">{t("category")}</TableHead>
              <TableHead>{t("descriptionCol")}</TableHead>
              <TableHead className="w-[80px] text-center">{t("writeCol")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="text-[var(--fg-3)]">
                  {t("noMatch", { query })}
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((tool) => (
                <TableRow key={tool.name}>
                  <TableCell className="font-mono text-[length:var(--text-xs)] text-[var(--fg-2)]">
                    {tool.name}
                  </TableCell>
                  <TableCell className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
                    {tool.category}
                  </TableCell>
                  <TableCell className="max-w-[52ch] text-[var(--fg-3)]">
                    {tool.description}
                  </TableCell>
                  <TableCell className="text-center text-[length:var(--text-xs)]">
                    {tool.isWrite ? t("write") : "—"}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </SectionCard>
  );
}

function formatTokenCount(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return value.toLocaleString();
}

function formatEurMicrocents(microcents: number): string {
  return new Intl.NumberFormat("en-IE", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(microcents / 1_000_000);
}

function UsageTab({
  usage,
  eurByDate,
}: {
  usage: WorkspaceAiUsageSummary;
  eurByDate: Record<string, number>;
}) {
  const t = useTranslations("configure.pages.aiAndAgents.console.usage");
  const hasEur = Object.keys(eurByDate).length > 0;
  return (
    <SectionCard>
      <div>
        <h2 className="text-[length:var(--text-base)] font-semibold text-[var(--fg-1)]">
          {t("title")}
        </h2>
        <p className="mt-1 text-[length:var(--text-sm)] text-[var(--fg-3)]">
          {t("description", { days: usage.windowDays })}
        </p>
      </div>

      {!usage.available ? (
        <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">
          {t("unavailable")}
        </p>
      ) : (
        <>
          <dl className="grid gap-4 text-[length:var(--text-sm)] text-[var(--fg-2)] sm:grid-cols-2">
            <div>
              <dt className="text-[var(--fg-3)]">
                {t("totalTokens", { days: usage.windowDays })}
              </dt>
              <dd className="font-medium">{formatTokenCount(usage.totalTokens)}</dd>
            </div>
            <div>
              <dt className="text-[var(--fg-3)]">
                {t("modelCalls", { days: usage.windowDays })}
              </dt>
              <dd className="font-medium">{usage.totalCalls.toLocaleString()}</dd>
            </div>
          </dl>

          <div className={ADMIN_TABLE_FRAME}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("dateUtc")}</TableHead>
                  <TableHead className="text-right">{t("inputTokens")}</TableHead>
                  <TableHead className="text-right">{t("outputTokens")}</TableHead>
                  <TableHead className="text-right">{t("total")}</TableHead>
                  {hasEur ? (
                    <TableHead className="text-right">{t("eur")}</TableHead>
                  ) : null}
                  <TableHead className="text-right">{t("calls")}</TableHead>
                  <TableHead>{t("topCallSite")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {usage.days.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={hasEur ? 7 : 6} className="text-[var(--fg-3)]">
                      {t("empty")}
                    </TableCell>
                  </TableRow>
                ) : (
                  usage.days.map((day) => (
                    <TableRow key={day.date}>
                      <TableCell className="font-mono text-[length:var(--text-xs)]">
                        {day.date}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatTokenCount(day.inputTokens)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatTokenCount(day.outputTokens)}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatTokenCount(day.totalTokens)}
                      </TableCell>
                      {hasEur ? (
                        <TableCell className="text-right tabular-nums">
                          {eurByDate[day.date] != null
                            ? formatEurMicrocents(eurByDate[day.date])
                            : "—"}
                        </TableCell>
                      ) : null}
                      <TableCell className="text-right tabular-nums">{day.modelCalls}</TableCell>
                      <TableCell className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
                        {day.topCallSite ?? "—"}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </SectionCard>
  );
}
