"use client";

import { CheckCircle2, Loader2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";

import {
  listFollowUpDraftsAction,
  retryFailedFollowUpDraftAction,
  sendApprovedFollowUpsAction,
  setFollowUpDraftStatusAction,
  updateFollowUpDraftAction,
  type FollowupDraftDto,
} from "@/app/[locale]/dashboard/operations/followup-batch-actions";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import type { PilotFollowupBatchMeta } from "@/lib/operations/types";
import { cn } from "@/lib/utils";

type Props = {
  meta: PilotFollowupBatchMeta;
  readOnly?: boolean;
  onMetaChange: (meta: PilotFollowupBatchMeta) => void;
  className?: string;
};

function statusLabel(status: FollowupDraftDto["status"]): string {
  switch (status) {
    case "approved":
      return "Approved";
    case "skipped":
      return "Skipped";
    case "sending":
      return "Sending…";
    case "sent":
      return "Sent";
    case "failed":
      return "Failed";
    default:
      return "Draft";
  }
}

export function PilotFollowupBatchCard({
  meta,
  readOnly = false,
  onMetaChange,
  className,
}: Props) {
  const [drafts, setDrafts] = useState<FollowupDraftDto[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [sendPending, setSendPending] = useState(false);

  const refresh = useCallback(async () => {
    const result = await listFollowUpDraftsAction({ batchId: meta.batchId });
    if (!result.ok) {
      setLoadError(result.error);
      return;
    }
    setLoadError(null);
    setDrafts(result.drafts);
  }, [meta.batchId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const approvedCount = useMemo(
    () => drafts.filter((d) => d.status === "approved").length,
    [drafts],
  );
  const actionableCount = drafts.filter(
    (d) => d.status !== "skipped" && d.status !== "sent",
  ).length;
  const allDone =
    drafts.length > 0 &&
    drafts.every((d) => d.status === "sent" || d.status === "skipped");

  function patchDraftLocal(draft: FollowupDraftDto) {
    setDrafts((prev) => prev.map((row) => (row.id === draft.id ? draft : row)));
  }

  function setStatus(draftId: string, status: "approved" | "skipped" | "draft") {
    startTransition(async () => {
      const result = await setFollowUpDraftStatusAction({ draftId, status });
      if (result.ok) {
        patchDraftLocal(result.draft);
        setEditingId(null);
      }
    });
  }

  function saveEdit(draft: FollowupDraftDto) {
    startTransition(async () => {
      const result = await updateFollowUpDraftAction({
        draftId: draft.id,
        subject: draft.subject,
        body: draft.body,
        toEmail: draft.toEmail,
      });
      if (result.ok) {
        patchDraftLocal(result.draft);
        setEditingId(null);
      }
    });
  }

  async function sendApproved() {
    setSendPending(true);
    onMetaChange({ ...meta, status: "sending" });
    try {
      const result = await sendApprovedFollowUpsAction({
        batchId: meta.batchId,
        taskUpdate: "mark_done",
      });
      if (!result.ok) {
        onMetaChange({ ...meta, status: "review" });
        setLoadError(result.error);
        return;
      }
      setDrafts(result.drafts);
      onMetaChange({
        ...meta,
        status: result.batchStatus,
        count: result.drafts.length || meta.count,
      });
    } finally {
      setSendPending(false);
      setConfirmOpen(false);
    }
  }

  function retryFailed(draftId: string) {
    startTransition(async () => {
      const result = await retryFailedFollowUpDraftAction({ draftId });
      if (result.ok) {
        patchDraftLocal(result.draft);
      }
    });
  }

  return (
    <div
      className={cn(
        "pilot-followup-batch-card",
        allDone && "pilot-followup-batch-card--done",
        className,
      )}
      data-testid="pilot-followup-batch-card"
    >
      <header className="pilot-followup-batch-header">
        <div>
          <p className="pilot-email-compose-title">Follow-up review</p>
          <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
            {approvedCount} of {actionableCount || drafts.length || meta.count} approved
            {meta.status === "done" || allDone ? " · Done" : null}
          </p>
        </div>
        {!readOnly && !allDone ? (
          <Button
            type="button"
            size="sm"
            disabled={approvedCount === 0 || sendPending || pending}
            onClick={() => setConfirmOpen(true)}
          >
            {sendPending ? (
              <>
                <Loader2 className="mr-1 size-3.5 animate-spin" />
                Sending…
              </>
            ) : (
              `Send approved (${approvedCount})`
            )}
          </Button>
        ) : allDone ? (
          <span className="pilot-success-badge inline-flex items-center gap-1">
            <CheckCircle2 className="size-3.5" strokeWidth={1.75} />
            Complete
          </span>
        ) : null}
      </header>

      {loadError ? (
        <p className="text-[length:var(--text-sm)] text-[var(--danger)]">{loadError}</p>
      ) : null}

      <ul className="pilot-followup-batch-list">
        {drafts.map((draft) => {
          const editing = editingId === draft.id;
          const locked =
            readOnly ||
            draft.status === "sending" ||
            draft.status === "sent" ||
            sendPending;

          return (
            <li
              key={draft.id}
              className={cn(
                "pilot-followup-batch-row",
                draft.status === "sent" && "pilot-followup-batch-row--sent",
                draft.status === "failed" && "pilot-followup-batch-row--failed",
                draft.status === "skipped" && "pilot-followup-batch-row--skipped",
              )}
            >
              <div className="pilot-followup-batch-row-meta">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[length:var(--text-sm)] font-medium text-[var(--fg-1)]">
                    {draft.contactName || draft.toEmail}
                  </p>
                  <p className="truncate text-[length:var(--text-xs)] text-[var(--fg-3)]">
                    {[
                      draft.taskTitle,
                      draft.daysOverdue != null ? `${draft.daysOverdue}d overdue` : null,
                      statusLabel(draft.status),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
              </div>

              {draft.lastExchangeExcerpt ? (
                <p className="pilot-followup-batch-excerpt">{draft.lastExchangeExcerpt}</p>
              ) : null}

              {editing && !locked ? (
                <div className="pilot-followup-batch-edit">
                  <Input
                    value={draft.toEmail}
                    onChange={(event) =>
                      patchDraftLocal({ ...draft, toEmail: event.target.value })
                    }
                    placeholder="To"
                    className="h-8"
                  />
                  <Input
                    value={draft.subject}
                    onChange={(event) =>
                      patchDraftLocal({ ...draft, subject: event.target.value })
                    }
                    placeholder="Subject"
                    className="h-8"
                  />
                  <textarea
                    value={draft.body}
                    onChange={(event) =>
                      patchDraftLocal({ ...draft, body: event.target.value })
                    }
                    rows={6}
                    className="pilot-email-compose-textarea"
                  />
                  <div className="flex flex-wrap gap-[length:var(--space-2)]">
                    <Button
                      type="button"
                      size="sm"
                      disabled={pending}
                      onClick={() => saveEdit(draft)}
                    >
                      Save
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={pending}
                      onClick={() => {
                        void refresh();
                        setEditingId(null);
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="pilot-followup-batch-preview">
                  <p className="text-[length:var(--text-sm)] font-medium text-[var(--fg-1)]">
                    {draft.subject || "(no subject)"}
                  </p>
                  <p className="whitespace-pre-wrap text-[length:var(--text-sm)] text-[var(--fg-2)]">
                    {draft.body.slice(0, 400)}
                    {draft.body.length > 400 ? "…" : ""}
                  </p>
                </div>
              )}

              {draft.status === "failed" && draft.error ? (
                <p className="text-[length:var(--text-xs)] text-[var(--danger)]">{draft.error}</p>
              ) : null}

              {!locked && !editing ? (
                <div className="flex flex-wrap gap-[length:var(--space-2)]">
                  {draft.status !== "approved" && draft.status !== "sent" ? (
                    <Button
                      type="button"
                      size="sm"
                      disabled={pending}
                      onClick={() => setStatus(draft.id, "approved")}
                    >
                      Approve
                    </Button>
                  ) : null}
                  {draft.status === "approved" ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={pending}
                      onClick={() => setStatus(draft.id, "draft")}
                    >
                      Unapprove
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={pending}
                    onClick={() => setEditingId(draft.id)}
                  >
                    Edit
                  </Button>
                  {draft.status !== "skipped" ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={pending}
                      onClick={() => setStatus(draft.id, "skipped")}
                    >
                      Skip
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={pending}
                      onClick={() => setStatus(draft.id, "draft")}
                    >
                      Restore
                    </Button>
                  )}
                  {draft.status === "failed" ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={pending}
                      onClick={() => retryFailed(draft.id)}
                    >
                      Retry
                    </Button>
                  ) : null}
                </div>
              ) : null}

              {draft.status === "sent" ? (
                <p className="text-[length:var(--text-xs)] text-[var(--success)]">Sent</p>
              ) : null}
            </li>
          );
        })}
      </ul>

      <ConfirmDialog
        open={confirmOpen}
        title="Send approved follow-ups?"
        description={`This will send ${approvedCount} email${approvedCount === 1 ? "" : "s"} via Gmail and update linked tasks.`}
        confirmLabel={`Send ${approvedCount}`}
        destructive={false}
        pending={sendPending}
        onClose={() => {
          if (!sendPending) setConfirmOpen(false);
        }}
        onConfirm={() => {
          void sendApproved();
        }}
      />
    </div>
  );
}
