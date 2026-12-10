"use client";

import { useTranslations } from "next-intl";
import * as React from "react";

import {
  cancelAiFieldBatchJobAction,
  createAiFieldBatchScopeAction,
  previewAiFieldBatchScopeAction,
} from "@/app/[locale]/dashboard/(configure)/ai-and-agents/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  aiFieldBatchProgressPercent,
  canCancelAiFieldBatchJob,
  isAiFieldBatchJobActive,
  type AiFieldBatchJobListItem,
  type AiFieldBatchMode,
} from "@/lib/ai/ai-field-batch-types";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { cn } from "@/lib/utils";
import { formatSchemaDate } from "@/lib/workspace/format-schema-date";

type Props = {
  schemas: CustomObjectSchemaListItem[];
  initialJobs: AiFieldBatchJobListItem[];
};

function defaultDateRange(): { from: string; to: string } {
  const to = new Date();
  const from = new Date();
  from.setUTCDate(from.getUTCDate() - 30);
  return {
    from: from.toISOString().slice(0, 10),
    to: to.toISOString().slice(0, 10),
  };
}

const kickedOffBatchJobIds = new Set<string>();

function kickOffAiFieldBatchRun(jobId: string): Promise<Response | null> {
  if (kickedOffBatchJobIds.has(jobId)) {
    return Promise.resolve(null);
  }
  kickedOffBatchJobIds.add(jobId);
  return fetch(`/api/ai-field-batch/jobs/${jobId}/run`, { method: "POST" }).then(
    (response) => {
      if (!response.ok) {
        kickedOffBatchJobIds.delete(jobId);
      }
      return response;
    },
    (error: unknown) => {
      kickedOffBatchJobIds.delete(jobId);
      throw error;
    },
  );
}

export function AiFieldBatchSection({ schemas, initialJobs }: Props) {
  const t = useTranslations("configure.pages.aiAndAgents.batch");
  const defaults = React.useMemo(() => defaultDateRange(), []);
  const [schemaId, setSchemaId] = React.useState(schemas[0]?.id ?? "");
  const [mode, setMode] = React.useState<AiFieldBatchMode>("missing");
  const [createdFrom, setCreatedFrom] = React.useState(defaults.from);
  const [createdTo, setCreatedTo] = React.useState(defaults.to);
  const [previewCount, setPreviewCount] = React.useState<number | null>(null);
  const [previewTruncated, setPreviewTruncated] = React.useState(false);
  const [previewLoading, setPreviewLoading] = React.useState(false);
  const [starting, setStarting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [jobs, setJobs] = React.useState(initialJobs);
  const [activeJobId, setActiveJobId] = React.useState<string | null>(() => {
    const active = initialJobs.find((job) => isAiFieldBatchJobActive(job.status));
    return active?.id ?? null;
  });
  const [cancellingId, setCancellingId] = React.useState<string | null>(null);

  const activeJob = activeJobId ? jobs.find((job) => job.id === activeJobId) ?? null : null;

  React.useEffect(() => {
    if (!schemaId || !createdFrom || !createdTo) {
      setPreviewCount(null);
      return;
    }

    let cancelled = false;
    setPreviewLoading(true);
    void previewAiFieldBatchScopeAction({
      schemaId,
      mode,
      createdFrom,
      createdTo,
    }).then((result) => {
      if (cancelled) {
        return;
      }
      setPreviewLoading(false);
      if (result.ok) {
        setPreviewCount(result.count);
        setPreviewTruncated(result.truncated);
        setError(null);
      } else {
        setPreviewCount(null);
        setPreviewTruncated(false);
        setError(result.error);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [schemaId, mode, createdFrom, createdTo]);

  React.useEffect(() => {
    const active = initialJobs.find((job) => isAiFieldBatchJobActive(job.status));
    if (active) {
      void kickOffAiFieldBatchRun(active.id);
    }
  }, [initialJobs]);

  React.useEffect(() => {
    if (!activeJobId) {
      return;
    }

    let cancelled = false;
    const poll = async () => {
      const response = await fetch(`/api/ai-field-batch/jobs/${activeJobId}`);
      if (!response.ok || cancelled) {
        return;
      }
      const payload = (await response.json()) as {
        ok: boolean;
        job?: AiFieldBatchJobListItem & { cursor: number };
      };
      if (!payload.ok || !payload.job || cancelled) {
        return;
      }

      setJobs((prev) => {
        const rest = prev.filter((job) => job.id !== payload.job!.id);
        return [payload.job!, ...rest];
      });

      if (!isAiFieldBatchJobActive(payload.job.status)) {
        setActiveJobId(null);
        return;
      }

      window.setTimeout(poll, 2000);
    };

    void poll();
    return () => {
      cancelled = true;
    };
  }, [activeJobId]);

  async function handleStart() {
    if (!schemaId) {
      setError(t("objectRequired"));
      return;
    }
    if (previewCount === 0) {
      setError(t("nothingToProcess"));
      return;
    }

    setStarting(true);
    setError(null);
    try {
      const created = await createAiFieldBatchScopeAction({
        schemaId,
        mode,
        createdFrom,
        createdTo,
      });
      if (!created.ok) {
        setError(created.error);
        return;
      }

      const selectedSchema = schemas.find((schema) => schema.id === schemaId);
      setJobs((prev) => [
        {
          id: created.jobId,
          status: "running",
          mode,
          importJobId: null,
          importFileName: null,
          schemaName: selectedSchema?.name ?? null,
          scopeLabel: selectedSchema?.name ?? null,
          totalCount: created.totalCount,
          processedCount: 0,
          succeededCount: 0,
          failedCount: 0,
          errorSummary: null,
          createdAt: new Date().toISOString(),
          startedAt: new Date().toISOString(),
          finishedAt: null,
        },
        ...prev,
      ]);
      setActiveJobId(created.jobId);

      void kickOffAiFieldBatchRun(created.jobId).then((response) => {
        if (response && !response.ok) {
          setError(t("startFailed"));
        }
      });
    } finally {
      setStarting(false);
    }
  }

  async function handleCancel(jobId: string) {
    setCancellingId(jobId);
    const result = await cancelAiFieldBatchJobAction(jobId);
    setCancellingId(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setJobs((prev) =>
      prev.map((job) =>
        job.id === jobId
          ? { ...job, status: "cancelled", finishedAt: new Date().toISOString() }
          : job,
      ),
    );
    if (activeJobId === jobId) {
      setActiveJobId(null);
    }
  }

  return (
    <div className="space-y-[length:var(--space-8)]">
      <section className="rounded-[var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-6)]">
        <h2 className="text-[length:var(--text-base)] font-semibold text-[var(--fg-1)]">
          {t("formTitle")}
        </h2>
        <p className="mt-[length:var(--space-2)] max-w-[60ch] text-[length:var(--text-sm)] text-[var(--fg-3)]">
          {t("formDescription")}
        </p>

        <div className="mt-[length:var(--space-6)] grid gap-[length:var(--space-5)] md:grid-cols-2">
          <div className="space-y-[length:var(--space-2)]">
            <Label htmlFor="ai-batch-object">{t("objectLabel")}</Label>
            <select
              id="ai-batch-object"
              className="h-10 w-full rounded-[var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-3 text-[length:var(--text-sm)] text-[var(--fg-1)]"
              value={schemaId}
              onChange={(event) => setSchemaId(event.target.value)}
            >
              {schemas.length === 0 ? (
                <option value="">{t("noAiObjects")}</option>
              ) : (
                schemas.map((schema) => (
                  <option key={schema.id} value={schema.id}>
                    {schema.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-[length:var(--space-3)]">
            <div className="space-y-[length:var(--space-2)]">
              <Label htmlFor="ai-batch-from">{t("createdFrom")}</Label>
              <Input
                id="ai-batch-from"
                type="date"
                value={createdFrom}
                onChange={(event) => setCreatedFrom(event.target.value)}
              />
            </div>
            <div className="space-y-[length:var(--space-2)]">
              <Label htmlFor="ai-batch-to">{t("createdTo")}</Label>
              <Input
                id="ai-batch-to"
                type="date"
                value={createdTo}
                onChange={(event) => setCreatedTo(event.target.value)}
              />
            </div>
          </div>
        </div>

        <fieldset className="mt-[length:var(--space-5)] space-y-[length:var(--space-3)]">
          <legend className="text-[length:var(--text-sm)] font-medium text-[var(--fg-2)]">
            {t("modeLegend")}
          </legend>
          <label className="flex items-start gap-2 text-[length:var(--text-sm)] text-[var(--fg-2)]">
            <input
              type="radio"
              name="ai-batch-mode"
              checked={mode === "missing"}
              onChange={() => setMode("missing")}
            />
            <span>
              <span className="font-medium">{t("modeMissingTitle")}</span>
              <span className="mt-0.5 block text-[length:var(--text-xs)] text-[var(--fg-3)]">
                {t("modeMissingDescription")}
              </span>
            </span>
          </label>
          <label className="flex items-start gap-2 text-[length:var(--text-sm)] text-[var(--fg-2)]">
            <input
              type="radio"
              name="ai-batch-mode"
              checked={mode === "all"}
              onChange={() => setMode("all")}
            />
            <span>
              <span className="font-medium">{t("modeAllTitle")}</span>
              <span className="mt-0.5 block text-[length:var(--text-xs)] text-[var(--fg-3)]">
                {t("modeAllDescription")}
              </span>
            </span>
          </label>
        </fieldset>

        <p className="mt-[length:var(--space-4)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
          {previewLoading
            ? t("previewLoading")
            : previewCount != null
              ? t("previewCount", { count: previewCount })
              : t("previewUnavailable")}
          {previewTruncated ? (
            <span className="mt-1 block text-[length:var(--text-xs)] text-[var(--accent)]">
              {t("previewTruncated")}
            </span>
          ) : null}
        </p>

        {error ? <p className="mt-[length:var(--space-3)] text-[length:var(--text-sm)] text-destructive">{error}</p> : null}

        <Button
          type="button"
          className="mt-[length:var(--space-5)]"
          disabled={starting || previewLoading || schemas.length === 0}
          onClick={() => void handleStart()}
        >
          {starting ? t("starting") : t("startBatch")}
        </Button>
      </section>

      {activeJob && isAiFieldBatchJobActive(activeJob.status) ? (
        <section className="rounded-[var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-5)]">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-[length:var(--text-sm)] font-medium text-[var(--fg-2)]">
              {t("activeJobTitle")}
            </p>
            <span className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
              {activeJob.processedCount}/{activeJob.totalCount}
            </span>
          </div>
          <div
            className="h-2 overflow-hidden rounded-full bg-[var(--surface-3)]"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={aiFieldBatchProgressPercent(activeJob)}
            aria-label={t("progressAria")}
          >
            <div
              className={cn(
                "h-full rounded-full bg-[var(--accent)] transition-[width] duration-300 ease-out",
                "animate-pulse",
              )}
              style={{ width: `${aiFieldBatchProgressPercent(activeJob)}%` }}
            />
          </div>
          <p className="mt-2 text-[length:var(--text-xs)] text-[var(--fg-3)]">
            {t("progressSummary", {
              succeeded: activeJob.succeededCount,
              failed: activeJob.failedCount,
            })}
          </p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="mt-3"
            disabled={cancellingId === activeJob.id}
            onClick={() => void handleCancel(activeJob.id)}
          >
            {cancellingId === activeJob.id ? t("cancelling") : t("cancel")}
          </Button>
        </section>
      ) : null}

      <section>
        <h2 className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
          {t("historyTitle")}
        </h2>
        {jobs.length === 0 ? (
          <p className="mt-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
            {t("historyEmpty")}
          </p>
        ) : (
          <ul className="mt-[length:var(--space-3)] space-y-[length:var(--space-3)]">
            {jobs.map((job) => (
              <li
                key={job.id}
                className="rounded-[var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-1)] px-4 py-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[length:var(--text-sm)] font-medium text-[var(--fg-1)]">
                    {job.scopeLabel ?? job.schemaName ?? t("unknownScope")}
                  </p>
                  <span className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
                    {t(`status.${job.status}`)}
                  </span>
                </div>
                <p className="mt-1 text-[length:var(--text-xs)] text-[var(--fg-3)]">
                  {t("historyLine", {
                    succeeded: job.succeededCount,
                    total: job.totalCount,
                    failed: job.failedCount,
                    when: formatSchemaDate(job.createdAt),
                  })}
                </p>
                {job.errorSummary ? (
                  <p className="mt-1 text-[length:var(--text-xs)] text-destructive">{job.errorSummary}</p>
                ) : null}
                {canCancelAiFieldBatchJob(job.status) ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="mt-2 h-7 px-2"
                    disabled={cancellingId === job.id}
                    onClick={() => void handleCancel(job.id)}
                  >
                    {cancellingId === job.id ? t("cancelling") : t("cancel")}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
