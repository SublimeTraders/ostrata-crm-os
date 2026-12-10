"use client";

import { Download, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";

import {
  disableExportScheduleAction,
  getExportDownloadUrlAction,
  saveExportScheduleAction,
  startExportNowAction,
} from "@/app/[locale]/dashboard/(configure)/export/actions";
import { ADMIN_TABLE_FRAME } from "@/components/admin/admin-table-styles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  SearchableMultiSelect,
  type SearchableSelectOption,
} from "@/components/workspace/searchable-select";
import { Link, useRouter } from "@/i18n/navigation";
import {
  DEFAULT_EXPORT_ENCODING,
  EXPORT_ENCODING_OPTIONS,
} from "@/lib/export/export-encodings";
import { formatScheduleDateInput } from "@/lib/export/schedule-next-run";
import type { ExportJobConfig, ExportJobListItem, ExportSchedule } from "@/lib/export/types";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { formatSchemaDate } from "@/lib/workspace/format-schema-date";
import { cn } from "@/lib/utils";

const FORM_SELECT_CLASS =
  "flex h-9 w-full rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--fg-1)] outline-none focus-visible:border-[var(--border-2)] focus-visible:shadow-[var(--shadow-focus)]";

const CHECKBOX_CLASS =
  "size-4 rounded-[length:var(--radius-xs)] border border-[var(--border-1)] accent-[var(--accent)]";

type ExportTab = "exportNow" | "schedule";

type ExportHistoryPage = {
  jobs: ExportJobListItem[];
  total: number;
  page: number;
  pageSize: number;
};

type DataExportSectionProps = {
  schemas: CustomObjectSchemaListItem[];
  schedule: ExportSchedule | null;
  history: ExportHistoryPage;
  timezone: string;
  highlightJobId?: string | null;
};

function defaultEndDate(): string {
  const date = new Date();
  date.setUTCFullYear(date.getUTCFullYear() + 1);
  return formatScheduleDateInput(date);
}

function objectLabels(job: ExportJobListItem): string {
  if (job.objectSummaries.length === 0) {
    return "—";
  }
  return job.objectSummaries.map((item) => item.label).join(", ");
}

function configFromSchedule(schedule: ExportSchedule | null): ExportJobConfig {
  return {
    encoding: schedule?.encoding ?? DEFAULT_EXPORT_ENCODING,
    replaceCarriageReturns: schedule?.replaceCarriageReturns ?? true,
    includeAllObjects: schedule?.includeAllObjects ?? false,
    schemaIds: schedule?.schemaIds ?? [],
  };
}

export function DataExportSection({
  schemas,
  schedule,
  history,
  timezone,
  highlightJobId,
}: DataExportSectionProps) {
  const t = useTranslations("configure.pages.dataExport");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const { jobs, total, page: currentPage, pageSize } = history;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const [activeTab, setActiveTab] = React.useState<ExportTab>("exportNow");

  const schemaOptions: SearchableSelectOption[] = React.useMemo(
    () =>
      schemas.map((schema) => ({
        value: schema.id,
        label: schema.name,
        description: schema.apiName,
      })),
    [schemas],
  );

  const [nowConfig, setNowConfig] = React.useState<ExportJobConfig>(() =>
    configFromSchedule(null),
  );
  const [scheduleConfig, setScheduleConfig] = React.useState<ExportJobConfig>(() =>
    configFromSchedule(schedule),
  );
  const [frequency, setFrequency] = React.useState<"weekly" | "monthly">(
    schedule?.frequency ?? "weekly",
  );
  const [dayOfWeek, setDayOfWeek] = React.useState(schedule?.dayOfWeek ?? 1);
  const [dayOfMonth, setDayOfMonth] = React.useState(schedule?.dayOfMonth ?? 1);
  const [preferredHour, setPreferredHour] = React.useState(schedule?.preferredHour ?? 2);
  const [startDate, setStartDate] = React.useState(
    schedule?.startDate ?? formatScheduleDateInput(new Date()),
  );
  const [endDate, setEndDate] = React.useState(schedule?.endDate ?? defaultEndDate());
  const [scheduleEnabled, setScheduleEnabled] = React.useState(schedule?.enabled ?? false);

  const [exportBusy, setExportBusy] = React.useState(false);
  const [scheduleBusy, setScheduleBusy] = React.useState(false);
  const [downloadBusyId, setDownloadBusyId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState<string | null>(null);

  async function triggerExportRun(jobId: string) {
    await fetch(`/api/export/jobs/${jobId}/run`, { method: "POST" });
  }

  async function handleExportNow() {
    setExportBusy(true);
    setError(null);
    setMessage(null);
    const result = await startExportNowAction(nowConfig);
    if (!result.ok) {
      setExportBusy(false);
      setError(result.error);
      return;
    }
    await triggerExportRun(result.jobId);
    setExportBusy(false);
    setMessage(t("exportStarted"));
    router.refresh();
  }

  async function handleSaveSchedule() {
    setScheduleBusy(true);
    setError(null);
    setMessage(null);
    const result = await saveExportScheduleAction({
      enabled: true,
      frequency,
      dayOfWeek: frequency === "weekly" ? dayOfWeek : null,
      dayOfMonth: frequency === "monthly" ? dayOfMonth : null,
      preferredHour,
      startDate,
      endDate,
      ...scheduleConfig,
    });
    setScheduleBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setScheduleEnabled(true);
    setMessage(t("scheduleSaved"));
    router.refresh();
  }

  async function handleDisableSchedule() {
    setScheduleBusy(true);
    setError(null);
    const result = await disableExportScheduleAction();
    setScheduleBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setScheduleEnabled(false);
    router.refresh();
  }

  async function handleDownload(jobId: string) {
    setDownloadBusyId(jobId);
    setError(null);
    const result = await getExportDownloadUrlAction(jobId);
    setDownloadBusyId(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    window.location.assign(result.url);
  }

  const nextScheduledLabel =
    schedule?.enabled && schedule.nextRunAt
      ? formatSchemaDate(schedule.nextRunAt)
      : t("nextScheduledNone");

  const tabClass = (tab: ExportTab) =>
    cn(
      "px-3 py-2 text-[length:var(--text-sm)] font-medium border-b-2 -mb-px transition-colors",
      activeTab === tab
        ? "border-[var(--accent)] text-[var(--fg-1)]"
        : "border-transparent text-[var(--fg-3)] hover:text-[var(--fg-2)]",
    );

  function historyPageHref(page: number) {
    return {
      pathname: "/dashboard/export" as const,
      query: {
        page: String(page),
        ...(highlightJobId ? { job: highlightJobId } : {}),
      },
    };
  }

  return (
    <div className="flex flex-col gap-[length:var(--space-8)]" data-testid="workspace-data-export">
      {error ? (
        <p className="text-[length:var(--text-sm)] text-[var(--danger)]" role="alert">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="text-[length:var(--text-sm)] text-[var(--fg-2)]" role="status">
          {message}
        </p>
      ) : null}

      <section className="platform-admin-section" aria-labelledby="export-status-heading">
        <h2
          id="export-status-heading"
          className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
        >
          {t("statusHeading")}
        </h2>
        <div className="platform-admin-card mt-[length:var(--space-3)] p-[length:var(--space-4)] text-[length:var(--text-sm)] text-[var(--fg-2)]">
          <p>{t("nextScheduled", { when: nextScheduledLabel })}</p>
          <p className="mt-2 text-[length:var(--text-xs)] text-[var(--fg-3)]">{t("retentionNote")}</p>
        </div>
      </section>

      <section className="platform-admin-section" aria-labelledby="export-tabs-heading">
        <h2
          id="export-tabs-heading"
          className="sr-only"
        >
          {t("exportNowHeading")}
        </h2>

        <div className="flex gap-2 border-b border-[var(--border-1)]" role="tablist" aria-label={t("exportNowHeading")}>
          <button
            type="button"
            role="tab"
            id="export-tab-export-now"
            aria-selected={activeTab === "exportNow"}
            aria-controls="export-panel-export-now"
            data-testid="workspace-export-tab-export-now"
            className={tabClass("exportNow")}
            onClick={() => setActiveTab("exportNow")}
          >
            {t("tabs.exportNow")}
          </button>
          <button
            type="button"
            role="tab"
            id="export-tab-schedule"
            aria-selected={activeTab === "schedule"}
            aria-controls="export-panel-schedule"
            data-testid="workspace-export-tab-schedule"
            className={tabClass("schedule")}
            onClick={() => setActiveTab("schedule")}
          >
            {t("tabs.schedule")}
          </button>
        </div>

        <div
          id="export-panel-export-now"
          role="tabpanel"
          aria-labelledby="export-tab-export-now"
          hidden={activeTab !== "exportNow"}
          className="mt-[length:var(--space-4)]"
        >
          <ExportOptionsFields
            t={t}
            idPrefix="export-now"
            config={nowConfig}
            onConfigChange={setNowConfig}
            schemaOptions={schemaOptions}
          />
          <div className="mt-[length:var(--space-4)]">
            <Button type="button" disabled={exportBusy} onClick={() => void handleExportNow()}>
              {exportBusy ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
                  {t("exportNowPending")}
                </>
              ) : (
                t("exportNow")
              )}
            </Button>
          </div>
        </div>

        <div
          id="export-panel-schedule"
          role="tabpanel"
          aria-labelledby="export-tab-schedule"
          hidden={activeTab !== "schedule"}
          className="mt-[length:var(--space-4)]"
        >
          <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">{t("scheduleHint")}</p>

          <div className="mt-[length:var(--space-4)] grid gap-[length:var(--space-4)] md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="export-frequency">{t("frequency")}</Label>
              <select
                id="export-frequency"
                className={FORM_SELECT_CLASS}
                value={frequency}
                onChange={(event) =>
                  setFrequency(event.target.value as "weekly" | "monthly")
                }
              >
                <option value="weekly">{t("frequencyWeekly")}</option>
                <option value="monthly">{t("frequencyMonthly")}</option>
              </select>
            </div>

            {frequency === "weekly" ? (
              <div className="space-y-2">
                <Label htmlFor="export-day-of-week">{t("dayOfWeek")}</Label>
                <select
                  id="export-day-of-week"
                  className={FORM_SELECT_CLASS}
                  value={dayOfWeek}
                  onChange={(event) => setDayOfWeek(Number(event.target.value))}
                >
                  {[0, 1, 2, 3, 4, 5, 6].map((day) => (
                    <option key={day} value={day}>
                      {t(`weekdays.${day}`)}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="space-y-2">
                <Label htmlFor="export-day-of-month">{t("dayOfMonth")}</Label>
                <select
                  id="export-day-of-month"
                  className={FORM_SELECT_CLASS}
                  value={dayOfMonth}
                  onChange={(event) => setDayOfMonth(Number(event.target.value))}
                >
                  {Array.from({ length: 28 }, (_, index) => index + 1).map((day) => (
                    <option key={day} value={day}>
                      {day}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="export-start-date">{t("startDate")}</Label>
              <Input
                id="export-start-date"
                type="date"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="export-end-date">{t("endDate")}</Label>
              <Input
                id="export-end-date"
                type="date"
                value={endDate}
                onChange={(event) => setEndDate(event.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="export-preferred-hour">{t("preferredHour")}</Label>
              <select
                id="export-preferred-hour"
                className={FORM_SELECT_CLASS}
                value={preferredHour}
                onChange={(event) => setPreferredHour(Number(event.target.value))}
              >
                {Array.from({ length: 24 }, (_, hour) => (
                  <option key={hour} value={hour}>
                    {String(hour).padStart(2, "0")}:00
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <Label>{t("timezone")}</Label>
              <p className="text-[length:var(--text-sm)] text-[var(--fg-2)]">{timezone}</p>
              <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
                {t("timezoneHint")}{" "}
                <Link href="/dashboard/personal/settings" className="text-[var(--accent)] hover:underline">
                  {t("personalSettings")}
                </Link>
              </p>
            </div>
          </div>

          <ExportOptionsFields
            t={t}
            idPrefix="export-schedule"
            className="mt-[length:var(--space-4)]"
            config={scheduleConfig}
            onConfigChange={setScheduleConfig}
            schemaOptions={schemaOptions}
          />

          <div className="mt-[length:var(--space-4)] flex flex-wrap gap-[length:var(--space-2)]">
            <Button type="button" disabled={scheduleBusy} onClick={() => void handleSaveSchedule()}>
              {scheduleBusy ? t("scheduleSaving") : t("scheduleSave")}
            </Button>
            {scheduleEnabled ? (
              <Button
                type="button"
                variant="outline"
                disabled={scheduleBusy}
                onClick={() => void handleDisableSchedule()}
              >
                {t("scheduleDisable")}
              </Button>
            ) : null}
          </div>
          <p className="mt-2 text-[length:var(--text-xs)] text-[var(--fg-3)]">{t("queueNote")}</p>
        </div>
      </section>

      <section className="platform-admin-section" aria-labelledby="export-history-heading">
        <h2
          id="export-history-heading"
          className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
        >
          {t("historyHeading")}
        </h2>
        <div className={cn(ADMIN_TABLE_FRAME, "mt-[length:var(--space-3)]")}>
          <table className="w-full text-left text-[length:var(--text-sm)]">
            <thead>
              <tr className="border-b border-[var(--border-1)] text-[var(--fg-3)]">
                <th className="px-3 py-2 font-medium">{t("historyWhen")}</th>
                <th className="px-3 py-2 font-medium">{t("historyExportedBy")}</th>
                <th className="px-3 py-2 font-medium">{t("historyTrigger")}</th>
                <th className="px-3 py-2 font-medium">{t("historyObjects")}</th>
                <th className="px-3 py-2 font-medium">{t("historyRecords")}</th>
                <th className="px-3 py-2 font-medium">{t("historyStatus")}</th>
                <th className="px-3 py-2 font-medium">{t("historyDownload")}</th>
              </tr>
            </thead>
            <tbody>
              {jobs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-[var(--fg-3)]">
                    {t("historyEmpty")}
                  </td>
                </tr>
              ) : (
                jobs.map((job) => {
                  const downloadable =
                    job.storagePath &&
                    job.expiresAt &&
                    new Date(job.expiresAt).getTime() > Date.now() &&
                    job.status === "succeeded";
                  const highlighted = highlightJobId === job.id;
                  return (
                    <tr
                      key={job.id}
                      className={cn(
                        "border-b border-[var(--border-1)] last:border-0",
                        highlighted && "bg-[var(--surface-3)]",
                      )}
                    >
                      <td className="px-3 py-2 whitespace-nowrap">
                        {formatSchemaDate(job.finishedAt ?? job.createdAt)}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">{job.createdByLabel}</td>
                      <td className="px-3 py-2">
                        {job.trigger === "scheduled" ? t("triggerScheduled") : t("triggerManual")}
                      </td>
                      <td className="px-3 py-2 max-w-[14rem] truncate" title={objectLabels(job)}>
                        {objectLabels(job)}
                      </td>
                      <td className="px-3 py-2">{job.totalRecordCount}</td>
                      <td className="px-3 py-2">{t(`status.${job.status}`)}</td>
                      <td className="px-3 py-2">
                        {downloadable ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8 gap-1.5"
                            disabled={downloadBusyId === job.id}
                            onClick={() => void handleDownload(job.id)}
                          >
                            {downloadBusyId === job.id ? (
                              <Loader2 className="size-3.5 animate-spin" aria-hidden />
                            ) : (
                              <Download className="size-3.5" aria-hidden />
                            )}
                            {t("download")}
                          </Button>
                        ) : job.status === "succeeded" ? (
                          <span className="text-[var(--fg-3)]">{t("downloadExpired")}</span>
                        ) : (
                          <span className="text-[var(--fg-3)]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {total > pageSize ? (
          <div
            className="mt-[length:var(--space-3)] flex flex-wrap items-center justify-between gap-3 text-[length:var(--text-sm)] text-[var(--fg-3)]"
            data-testid="workspace-export-history-pagination"
          >
            <span>{t("pagination", { current: currentPage, total: totalPages })}</span>
            <div className="flex items-center gap-2">
              {currentPage > 1 ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={historyPageHref(currentPage - 1)}>{t("previous")}</Link>
                </Button>
              ) : (
                <Button type="button" variant="outline" size="sm" disabled>
                  {t("previous")}
                </Button>
              )}
              {currentPage < totalPages ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={historyPageHref(currentPage + 1)}>{tCommon("next")}</Link>
                </Button>
              ) : (
                <Button type="button" variant="outline" size="sm" disabled>
                  {tCommon("next")}
                </Button>
              )}
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}

type ExportOptionsFieldsProps = {
  t: ReturnType<typeof useTranslations<"configure.pages.dataExport">>;
  idPrefix: string;
  className?: string;
  config: ExportJobConfig;
  onConfigChange: (config: ExportJobConfig) => void;
  schemaOptions: SearchableSelectOption[];
};

function ExportOptionsFields({
  t,
  idPrefix,
  className,
  config,
  onConfigChange,
  schemaOptions,
}: ExportOptionsFieldsProps) {
  return (
    <div className={cn("grid gap-[length:var(--space-4)] md:grid-cols-2", className)}>
      <div className="space-y-2 md:col-span-2">
        <Label htmlFor={`${idPrefix}-encoding`}>{t("encoding")}</Label>
        <select
          id={`${idPrefix}-encoding`}
          className={FORM_SELECT_CLASS}
          value={config.encoding}
          onChange={(event) =>
            onConfigChange({ ...config, encoding: event.target.value })
          }
        >
          {EXPORT_ENCODING_OPTIONS.map((option) => (
            <option key={option.id} value={option.id}>
              {t(`encodings.${option.labelKey}`)}
            </option>
          ))}
        </select>
      </div>

      <label className="flex items-start gap-2 text-[length:var(--text-sm)] text-[var(--fg-2)] md:col-span-2">
        <input
          type="checkbox"
          className={cn(CHECKBOX_CLASS, "mt-0.5")}
          checked={config.replaceCarriageReturns}
          onChange={(event) =>
            onConfigChange({ ...config, replaceCarriageReturns: event.target.checked })
          }
        />
        <span>{t("replaceCarriageReturns")}</span>
      </label>

      <label className="flex items-start gap-2 text-[length:var(--text-sm)] text-[var(--fg-2)] md:col-span-2">
        <input
          type="checkbox"
          className={cn(CHECKBOX_CLASS, "mt-0.5")}
          checked={config.includeAllObjects}
          onChange={(event) =>
            onConfigChange({ ...config, includeAllObjects: event.target.checked })
          }
        />
        <span>{t("includeAllObjects")}</span>
      </label>

      {!config.includeAllObjects ? (
        <div className="space-y-2 md:col-span-2">
          <Label htmlFor={`${idPrefix}-objects`}>{t("objects")}</Label>
          <SearchableMultiSelect
            id={`${idPrefix}-objects`}
            options={schemaOptions}
            values={config.schemaIds}
            onValuesChange={(schemaIds) => onConfigChange({ ...config, schemaIds })}
            placeholder={t("objectsPlaceholder")}
            searchPlaceholder={t("objectsSearch")}
            emptyLabel={t("objectsEmpty")}
            aria-label={t("objects")}
          />
        </div>
      ) : null}
    </div>
  );
}
