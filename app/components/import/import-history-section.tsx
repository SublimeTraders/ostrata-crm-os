"use client";

import { Link } from "@/i18n/navigation";
import { useRouter } from "next/navigation";
import * as React from "react";

import {
  clearDraftImportsAction,
  deleteImportJobAction,
} from "@/app/[locale]/dashboard/(configure)/import/actions";
import {
  ADMIN_TABLE_FRAME,
  ADMIN_TOOLBAR_ACTION_BUTTON,
} from "@/components/admin/admin-table-styles";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { ImportJobListItem } from "@/lib/import/import-jobs";
import { canDeleteImportJob } from "@/lib/import/types";
import { formatSchemaDate } from "@/lib/workspace/format-schema-date";

type Props = {
  jobs: ImportJobListItem[];
  highlightJobId?: string | null;
  draftCount: number;
};

type DeleteConfirmState = {
  jobId: string;
  fileName: string;
};

function statusLabel(status: ImportJobListItem["status"]): string {
  switch (status) {
    case "draft":
      return "Draft";
    case "validated":
      return "Ready";
    case "pending":
      return "Queued";
    case "running":
      return "Running";
    case "succeeded":
      return "Completed";
    case "failed":
      return "Failed";
    case "cancelled":
      return "Cancelled";
    default:
      return status;
  }
}

export function ImportHistorySection({ jobs, highlightJobId, draftCount }: Props) {
  const router = useRouter();
  const [deleteConfirm, setDeleteConfirm] = React.useState<DeleteConfirmState | null>(null);
  const [clearDraftsConfirmOpen, setClearDraftsConfirmOpen] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [clearingDrafts, setClearingDrafts] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleDeleteConfirmed() {
    if (!deleteConfirm) {
      return;
    }

    setBusyId(deleteConfirm.jobId);
    setError(null);
    const result = await deleteImportJobAction(deleteConfirm.jobId);
    setBusyId(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setDeleteConfirm(null);
    router.refresh();
  }

  async function handleClearDraftsConfirmed() {
    setClearingDrafts(true);
    setError(null);
    const result = await clearDraftImportsAction();
    setClearingDrafts(false);
    if (!result.ok) {
      setError("Could not clear drafts.");
      return;
    }
    setClearDraftsConfirmOpen(false);
    router.refresh();
  }

  return (
    <section className="platform-admin-section" aria-labelledby="import-history-heading">
      <div className="flex flex-wrap items-center justify-between gap-[length:var(--space-4)]">
        <h2
          id="import-history-heading"
          className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
        >
          Import history
        </h2>
        <div className="flex flex-wrap items-center gap-[length:var(--space-2)]">
          {draftCount > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={clearingDrafts}
              onClick={() => setClearDraftsConfirmOpen(true)}
            >
              {clearingDrafts ? "Clearing…" : `Clear drafts (${draftCount})`}
            </Button>
          ) : null}
          <Button asChild className={ADMIN_TOOLBAR_ACTION_BUTTON}>
            <Link href="/dashboard/import">New import</Link>
          </Button>
        </div>
      </div>

      {error ? (
        <p className="text-[length:var(--text-sm)] text-destructive">{error}</p>
      ) : null}

      {draftCount > 0 ? (
        <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">
          Drafts are incomplete imports — no records were written. Starting a new import
          discards your other draft sessions. Drafts older than 7 days are removed
          automatically.
        </p>
      ) : null}

      <div className={ADMIN_TABLE_FRAME}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>File</TableHead>
              <TableHead>Object</TableHead>
              <TableHead>Rows</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Finished</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {jobs.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-[var(--fg-3)]">
                  No imports yet.
                </TableCell>
              </TableRow>
            ) : (
              jobs.map((job) => (
                <TableRow
                  key={job.id}
                  className={job.id === highlightJobId ? "bg-[var(--surface-2)]" : undefined}
                >
                  <TableCell className="font-medium text-[var(--fg-1)]">{job.fileName}</TableCell>
                  <TableCell>{job.primarySchemaName ?? "—"}</TableCell>
                  <TableCell>{job.rowCount}</TableCell>
                  <TableCell>{statusLabel(job.status)}</TableCell>
                  <TableCell>
                    {job.finishedAt ? formatSchemaDate(job.finishedAt) : "—"}
                    {job.errorSummary ? (
                      <p className="mt-1 text-[length:var(--text-xs)] text-destructive">
                        {job.errorSummary}
                      </p>
                    ) : null}
                    {job.resultSummary ? (
                      <p className="mt-1 text-[length:var(--text-xs)] text-[var(--fg-3)]">
                        +{job.resultSummary.primaryCreated} / ~{job.resultSummary.primaryUpdated} /
                        skip {job.resultSummary.primarySkipped}
                      </p>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right">
                    {canDeleteImportJob(job.status) ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={busyId === job.id}
                        onClick={() =>
                          setDeleteConfirm({ jobId: job.id, fileName: job.fileName })
                        }
                      >
                        {busyId === job.id ? "Removing…" : "Remove"}
                      </Button>
                    ) : (
                      <span className="text-[length:var(--text-xs)] text-[var(--fg-3)]">—</span>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <ConfirmDialog
        open={deleteConfirm !== null}
        title="Remove import?"
        description={
          deleteConfirm ? (
            <>
              Remove{" "}
              <span className="font-medium text-[var(--fg-2)]">{deleteConfirm.fileName}</span> from
              import history? This cannot be undone.
            </>
          ) : null
        }
        confirmLabel="Remove"
        pending={busyId !== null}
        onClose={() => {
          if (!busyId) {
            setDeleteConfirm(null);
          }
        }}
        onConfirm={() => void handleDeleteConfirmed()}
      />

      <ConfirmDialog
        open={clearDraftsConfirmOpen}
        title="Clear all drafts?"
        description={
          <>
            Remove {draftCount} draft import{draftCount === 1 ? "" : "s"}? Incomplete sessions will
            be discarded and no CRM records will be affected.
          </>
        }
        confirmLabel="Clear drafts"
        pending={clearingDrafts}
        onClose={() => {
          if (!clearingDrafts) {
            setClearDraftsConfirmOpen(false);
          }
        }}
        onConfirm={() => void handleClearDraftsConfirmed()}
      />
    </section>
  );
}
