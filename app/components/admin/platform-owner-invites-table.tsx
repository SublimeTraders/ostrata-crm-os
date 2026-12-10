"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

import {
  deletePlatformOwnerInviteAction,
  resendPlatformOwnerInviteAction,
  revokePlatformOwnerInviteAction,
} from "@/app/[locale]/admin/invite-actions";
import { ADMIN_TABLE_FRAME } from "@/components/admin/admin-table-styles";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { PlatformOwnerInviteRow } from "@/lib/admin/platform-owner-invite-row";
import { formatInviteSeatExpiryLabel } from "@/lib/admin/platform-owner-invite-seats";
import { cn } from "@/lib/utils";

export type PlatformOwnerInviteTableRow = PlatformOwnerInviteRow & {
  inviteUrl: string;
};

const STATUS_LABELS: Record<string, string> = {
  pending: "Pending",
  expired: "Expired",
  accepted: "Accepted",
  revoked: "Revoked",
};

const ACTION_ERROR_MESSAGES: Record<string, string> = {
  not_found: "Invite not found.",
  not_pending: "Only pending invites can be updated.",
  not_removable: "Only revoked or expired invites can be removed.",
  unknown: "Action failed. Try again.",
};

function formatTimestamp(value: string | null): string {
  if (!value) {
    return "—";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return date.toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function PlatformOwnerInvitesTable({ rows }: { rows: PlatformOwnerInviteTableRow[] }) {
  const router = useRouter();
  const [error, setError] = React.useState<string | null>(null);
  const [pendingId, setPendingId] = React.useState<string | null>(null);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  const runAction = async (
    inviteId: string,
    action: "resend" | "revoke" | "remove",
  ) => {
    setError(null);
    setPendingId(inviteId);
    try {
      const result =
        action === "resend"
          ? await resendPlatformOwnerInviteAction(inviteId)
          : action === "revoke"
            ? await revokePlatformOwnerInviteAction(inviteId)
            : await deletePlatformOwnerInviteAction(inviteId);
      if (!result.ok) {
        setError(ACTION_ERROR_MESSAGES[result.error] ?? ACTION_ERROR_MESSAGES.unknown);
        return;
      }
      router.refresh();
    } finally {
      setPendingId(null);
    }
  };

  const copyLink = async (row: PlatformOwnerInviteTableRow) => {
    if (!row.inviteUrl) {
      return;
    }
    try {
      await navigator.clipboard.writeText(row.inviteUrl);
      setCopiedId(row.id);
      window.setTimeout(() => setCopiedId((current) => (current === row.id ? null : current)), 2000);
    } catch {
      setError("Could not copy link.");
    }
  };

  if (!rows.length) {
    return (
      <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">
        No owner invites yet.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-[length:var(--space-3)]">
      {error ? (
        <div
          role="alert"
          className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--danger)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--danger)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-2)] text-[length:var(--text-sm)] text-[var(--danger)]"
        >
          {error}
        </div>
      ) : null}

      <Table className={cn(ADMIN_TABLE_FRAME)}>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Recipient</TableHead>
            <TableHead>Email</TableHead>
            <TableHead>Company</TableHead>
            <TableHead>Seats</TableHead>
            <TableHead>Seat expiry</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Sent</TableHead>
            <TableHead>Invite expires</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const isPending = row.effectiveStatus === "pending";
            const isRemovable =
              row.status === "revoked" ||
              row.status === "expired" ||
              row.effectiveStatus === "expired";
            const isBusy = pendingId === row.id;
            return (
              <TableRow key={row.id}>
                <TableCell className="text-[var(--fg-1)]">{row.recipientName}</TableCell>
                <TableCell className="max-w-[min(16rem,30vw)] truncate">{row.email}</TableCell>
                <TableCell className="max-w-[min(14rem,28vw)] truncate">{row.companyName}</TableCell>
                <TableCell className="font-mono text-[length:var(--text-sm)] text-[var(--fg-2)]">
                  {row.seatCount}
                </TableCell>
                <TableCell className="text-[length:var(--text-sm)] text-[var(--fg-3)]">
                  {formatInviteSeatExpiryLabel(row.seatExpiryMode, row.seatExpiresAt)}
                </TableCell>
                <TableCell>
                  <span
                    className={cn(
                      "text-[length:var(--text-xs)] font-medium uppercase tracking-[length:var(--tracking-caps)]",
                      row.effectiveStatus === "pending" && "text-[var(--fg-2)]",
                      row.effectiveStatus === "accepted" && "text-[var(--success)]",
                      (row.effectiveStatus === "expired" || row.effectiveStatus === "revoked") &&
                        "text-[var(--fg-3)]",
                    )}
                  >
                    {STATUS_LABELS[row.effectiveStatus] ?? row.effectiveStatus}
                  </span>
                </TableCell>
                <TableCell className="text-[length:var(--text-sm)] text-[var(--fg-3)]">
                  {formatTimestamp(row.createdAt)}
                </TableCell>
                <TableCell className="text-[length:var(--text-sm)] text-[var(--fg-3)]">
                  {formatTimestamp(row.expiresAt)}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex flex-wrap items-center justify-end gap-[length:var(--space-2)]">
                    {isPending && row.inviteUrl ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 px-2 text-[length:var(--text-xs)]"
                        disabled={isBusy}
                        onClick={() => copyLink(row)}
                      >
                        {copiedId === row.id ? "Copied" : "Copy link"}
                      </Button>
                    ) : null}
                    {isPending ? (
                      <>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-8 px-2 text-[length:var(--text-xs)]"
                          disabled={isBusy}
                          onClick={() => runAction(row.id, "resend")}
                        >
                          Resend
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-8 px-2 text-[length:var(--text-xs)] text-[var(--danger)] hover:text-[var(--danger)]"
                          disabled={isBusy}
                          onClick={() => runAction(row.id, "revoke")}
                        >
                          Revoke
                        </Button>
                      </>
                    ) : null}
                    {isRemovable ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 px-2 text-[length:var(--text-xs)] text-[var(--danger)] hover:text-[var(--danger)]"
                        disabled={isBusy}
                        onClick={() => runAction(row.id, "remove")}
                      >
                        Remove
                      </Button>
                    ) : null}
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
