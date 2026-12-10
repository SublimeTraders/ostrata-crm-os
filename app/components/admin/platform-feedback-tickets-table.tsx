"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, Search } from "lucide-react";

import {
  DeletePlatformFeedbackTicketDialog,
  type DeletePlatformFeedbackTicketDialogTarget,
} from "@/components/admin/delete-platform-feedback-ticket-dialog";
import { updatePlatformFeedbackTicketStatusAction } from "@/app/[locale]/admin/feedback/actions";
import { ADMIN_TABLE_FRAME } from "@/components/admin/admin-table-styles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatSchemaDate } from "@/lib/workspace/format-schema-date";
import { formatPlatformFeedbackIssueCode } from "@/lib/platform-feedback/issue-code";
import {
  PLATFORM_FEEDBACK_PRIORITIES,
  PLATFORM_FEEDBACK_PRIORITY_LABELS,
  PLATFORM_FEEDBACK_STATUSES,
  PLATFORM_FEEDBACK_STATUS_LABELS,
  PLATFORM_FEEDBACK_TYPE_LABELS,
  PLATFORM_FEEDBACK_TYPES,
  formatSubmitterName,
  isPlatformFeedbackStatus,
  isTerminalPlatformFeedbackStatus,
  type PlatformFeedbackStatus,
  type PlatformFeedbackTicketRow,
} from "@/lib/platform-feedback/types";
import {
  normalizePlatformFeedbackStatus,
  platformFeedbackStatusClassName,
  platformFeedbackStatusDataAttribute,
} from "@/lib/platform-feedback/status-styles";
import { cn } from "@/lib/utils";

const ALL_FILTER = "all";

type PlatformFeedbackTicketsTableProps = {
  tickets: PlatformFeedbackTicketRow[];
};

function ticketMatchesSearch(ticket: PlatformFeedbackTicketRow, query: string): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return true;
  }

  const haystack = [
    ticket.issueCode,
    formatPlatformFeedbackIssueCode(ticket.issueCode),
    ticket.subject,
    ticket.description,
    ticket.organizationName,
    ticket.workspaceSlug,
    formatSubmitterName(ticket),
    ticket.submittedByEmail,
    ticket.submittedByUserName,
    PLATFORM_FEEDBACK_TYPE_LABELS[ticket.type],
    ticket.priority ? PLATFORM_FEEDBACK_PRIORITY_LABELS[ticket.priority] : "",
    isPlatformFeedbackStatus(ticket.status)
      ? PLATFORM_FEEDBACK_STATUS_LABELS[ticket.status]
      : "",
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  return haystack.includes(normalized);
}

export function PlatformFeedbackTicketsTable({ tickets }: PlatformFeedbackTicketsTableProps) {
  const router = useRouter();
  const [search, setSearch] = React.useState("");
  const [typeFilter, setTypeFilter] = React.useState<string>(ALL_FILTER);
  const [priorityFilter, setPriorityFilter] = React.useState<string>(ALL_FILTER);
  const [error, setError] = React.useState<string | null>(null);
  const [pendingId, setPendingId] = React.useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] =
    React.useState<DeletePlatformFeedbackTicketDialogTarget | null>(null);
  const [expandedId, setExpandedId] = React.useState<string | null>(null);

  const filtered = React.useMemo(() => {
    return tickets.filter((ticket) => {
      if (!ticketMatchesSearch(ticket, search)) {
        return false;
      }
      if (typeFilter !== ALL_FILTER && ticket.type !== typeFilter) {
        return false;
      }
      if (priorityFilter !== ALL_FILTER) {
        if (priorityFilter === "none") {
          return ticket.priority === null;
        }
        if (ticket.priority !== priorityFilter) {
          return false;
        }
      }
      return true;
    });
  }, [tickets, search, typeFilter, priorityFilter]);

  const runStatusUpdate = async (ticketId: string, nextStatus: PlatformFeedbackStatus) => {
    setError(null);
    setPendingId(ticketId);
    try {
      const result = await updatePlatformFeedbackTicketStatusAction(ticketId, nextStatus);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
    } finally {
      setPendingId(null);
    }
  };

  return (
    <>
      <DeletePlatformFeedbackTicketDialog
        target={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onDeleted={() => {
          if (deleteTarget && expandedId === deleteTarget.id) {
            setExpandedId(null);
          }
          router.refresh();
        }}
      />

      <div className="flex flex-col gap-[length:var(--space-4)]">
        <div className="relative w-full max-w-xl">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--fg-4)]"
            aria-hidden
          />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search issue #, subject, workspace, submitter…"
            className="h-9 bg-[var(--surface-2)] pl-9"
            aria-label="Search feedback tickets"
          />
        </div>

        <div className="flex flex-wrap items-end gap-[length:var(--space-4)]">
          <div className="flex min-w-[10rem] flex-col gap-[length:var(--space-2)]">
            <label
              htmlFor="feedback-filter-type"
              className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
            >
              Type
            </label>
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger id="feedback-filter-type" size="sm" className="w-[12rem]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectItem value={ALL_FILTER}>All types</SelectItem>
                {PLATFORM_FEEDBACK_TYPES.map((item) => (
                  <SelectItem key={item} value={item}>
                    {PLATFORM_FEEDBACK_TYPE_LABELS[item]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex min-w-[10rem] flex-col gap-[length:var(--space-2)]">
            <label
              htmlFor="feedback-filter-priority"
              className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
            >
              Priority
            </label>
            <Select value={priorityFilter} onValueChange={setPriorityFilter}>
              <SelectTrigger id="feedback-filter-priority" size="sm" className="w-[12rem]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectItem value={ALL_FILTER}>All priorities</SelectItem>
                <SelectItem value="none">No priority</SelectItem>
                {PLATFORM_FEEDBACK_PRIORITIES.map((item) => (
                  <SelectItem key={item} value={item}>
                    {PLATFORM_FEEDBACK_PRIORITY_LABELS[item]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <p className="ml-auto text-[length:var(--text-sm)] text-[var(--fg-3)]">
            {filtered.length} ticket{filtered.length === 1 ? "" : "s"}
          </p>
        </div>

      {error ? (
        <div
          role="alert"
          className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--danger)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--danger)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-2)] text-[length:var(--text-sm)] text-[var(--danger)]"
        >
          {error}
        </div>
      ) : null}

      <div className={cn(ADMIN_TABLE_FRAME)}>
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-[5.5rem]">Issue</TableHead>
              <TableHead>Subject</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Priority</TableHead>
              <TableHead>Workspace</TableHead>
              <TableHead>Submitted by</TableHead>
              <TableHead>Created</TableHead>
              <TableHead className="text-right">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-[var(--fg-3)]">
                  No feedback tickets match these filters.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((ticket) => {
                const isBusy = pendingId === ticket.id;
                const isDeletePending = deleteTarget?.id === ticket.id;
                const isExpanded = expandedId === ticket.id;
                const status = normalizePlatformFeedbackStatus(ticket.status);
                const isTerminal = isTerminalPlatformFeedbackStatus(status);
                const canDelete = isTerminal;
                return (
                  <React.Fragment key={ticket.id}>
                    <TableRow>
                      <TableCell className="font-mono text-[length:var(--text-xs)] tabular-nums text-[var(--fg-3)]">
                        {formatPlatformFeedbackIssueCode(ticket.issueCode)}
                      </TableCell>
                      <TableCell className="max-w-[min(18rem,30vw)]">
                        <button
                          type="button"
                          className="truncate text-left font-medium text-[var(--fg-1)] hover:text-[var(--accent)]"
                          onClick={() =>
                            setExpandedId((current) => (current === ticket.id ? null : ticket.id))
                          }
                        >
                          {ticket.subject}
                        </button>
                      </TableCell>
                      <TableCell>{PLATFORM_FEEDBACK_TYPE_LABELS[ticket.type]}</TableCell>
                      <TableCell>
                        {ticket.priority
                          ? PLATFORM_FEEDBACK_PRIORITY_LABELS[ticket.priority]
                          : "—"}
                      </TableCell>
                      <TableCell className="max-w-[min(12rem,24vw)]">
                        <Link
                          href={`/admin/organizations/${ticket.organizationId}`}
                          className="block truncate font-medium text-[var(--fg-1)] underline-offset-2 hover:text-[var(--accent)] hover:underline"
                          title={ticket.organizationName}
                        >
                          {ticket.organizationName}
                        </Link>
                      </TableCell>
                      <TableCell className="max-w-[min(12rem,24vw)] truncate">
                        {formatSubmitterName(ticket)}
                      </TableCell>
                      <TableCell className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
                        {formatSchemaDate(ticket.createdAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Select
                          value={status}
                          disabled={isBusy || isTerminal}
                          onValueChange={(value) =>
                            void runStatusUpdate(ticket.id, value as PlatformFeedbackStatus)
                          }
                        >
                          <SelectTrigger
                            size="sm"
                            data-feedback-status={platformFeedbackStatusDataAttribute(status)}
                            className={cn(
                              "platform-feedback-status ml-auto w-[11rem] justify-between",
                              platformFeedbackStatusClassName(status),
                            )}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent
                            position="popper"
                            className="platform-feedback-status-menu"
                          >
                            {PLATFORM_FEEDBACK_STATUSES.map((item) => (
                              <SelectItem
                                key={item}
                                value={item}
                                data-feedback-status={item}
                                className={cn(
                                  "platform-feedback-status",
                                  platformFeedbackStatusClassName(item),
                                )}
                              >
                                {PLATFORM_FEEDBACK_STATUS_LABELS[item]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                    </TableRow>
                    {isExpanded ? (
                      <TableRow className="bg-[var(--surface-1)] hover:bg-[var(--surface-1)]">
                        <TableCell colSpan={8} className="py-[length:var(--space-4)]">
                          <div className="flex flex-col gap-[length:var(--space-3)]">
                            <p className="text-[length:var(--text-xs)] font-medium text-[var(--fg-3)]">
                              {formatPlatformFeedbackIssueCode(ticket.issueCode)} ·{" "}
                              {PLATFORM_FEEDBACK_TYPE_LABELS[ticket.type]}
                              {ticket.priority
                                ? ` · ${PLATFORM_FEEDBACK_PRIORITY_LABELS[ticket.priority]}`
                                : ""}
                            </p>
                            <p className="whitespace-pre-wrap text-[length:var(--text-sm)] text-[var(--fg-2)]">
                              {ticket.description}
                            </p>
                            <div className="flex flex-wrap gap-[length:var(--space-4)] text-[length:var(--text-xs)] text-[var(--fg-3)]">
                              <span>Email: {ticket.submittedByEmail ?? "—"}</span>
                              <span>Username: {ticket.submittedByUserName ?? "—"}</span>
                              <span>Workspace slug: {ticket.workspaceSlug}</span>
                              {ticket.closedAt ? (
                                <span>Closed: {formatSchemaDate(ticket.closedAt)}</span>
                              ) : null}
                            </div>
                            {ticket.imageViewUrl ? (
                              <Button asChild variant="outline" size="sm" className="w-fit">
                                <a
                                  href={ticket.imageViewUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  View screenshot
                                  <ExternalLink className="size-3.5 opacity-60" aria-hidden />
                                </a>
                              </Button>
                            ) : null}
                            {canDelete ? (
                              <div className="flex flex-wrap items-center gap-[length:var(--space-3)] pt-[length:var(--space-1)]">
                                <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
                                  Closed and cancelled tickets can be permanently removed.
                                </p>
                                <Button
                                  type="button"
                                  variant="destructive"
                                  size="sm"
                                  disabled={isDeletePending}
                                  onClick={() =>
                                    setDeleteTarget({
                                      id: ticket.id,
                                      issueCode: ticket.issueCode,
                                      subject: ticket.subject,
                                    })
                                  }
                                >
                                  Delete ticket
                                </Button>
                              </div>
                            ) : null}
                          </div>
                        </TableCell>
                      </TableRow>
                    ) : null}
                  </React.Fragment>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
      </div>
    </>
  );
}
