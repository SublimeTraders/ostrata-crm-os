"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

import {
  deletePlatformAdminInviteAction,
  resendPlatformAdminInviteAction,
  revokePlatformAdminInviteAction,
} from "@/app/[locale]/admin/platform-admin-actions";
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
import type { PlatformAdminInviteRow } from "@/lib/admin/platform-admin-invite-row";
import { summarizePlatformAdminPermissions } from "@/lib/admin/platform-admin-permissions";
import { cn } from "@/lib/utils";

export type PlatformAdminInviteTableRow = PlatformAdminInviteRow & {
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

export function PlatformAdminInvitesTable({ rows }: { rows: PlatformAdminInviteTableRow[] }) {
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
          ? await resendPlatformAdminInviteAction(inviteId)
          : action === "revoke"
            ? await revokePlatformAdminInviteAction(inviteId)
            : await deletePlatformAdminInviteAction(inviteId);
      if (!result.ok) {
        setError(ACTION_ERROR_MESSAGES[result.error] ?? ACTION_ERROR_MESSAGES.unknown);
        return;
      }
      router.refresh();
    } finally {
      setPendingId(null);
    }
  };

  const copyLink = async (inviteId: string, inviteUrl: string) => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedId(inviteId);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setError("Could not copy link.");
    }
  };

  if (rows.length === 0) {
    return (
      <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">No pending platform admin invites.</p>
    );
  }

  return (
    <>
      {error ? (
        <p role="alert" className="mb-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--danger)]">
          {error}
        </p>
      ) : null}
      <Table className={cn(ADMIN_TABLE_FRAME)}>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Email</TableHead>
            <TableHead>Access</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Expires</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const isPending = row.effectiveStatus === "pending";
            const removable =
              row.status === "revoked" ||
              row.status === "expired" ||
              row.effectiveStatus === "expired";
            return (
              <TableRow key={row.id}>
                <TableCell className="text-[var(--fg-1)]">{row.email}</TableCell>
                <TableCell className="text-[length:var(--text-sm)] text-[var(--fg-3)]">
                  {summarizePlatformAdminPermissions(row.permissions)}
                </TableCell>
                <TableCell>{STATUS_LABELS[row.effectiveStatus] ?? row.effectiveStatus}</TableCell>
                <TableCell>{formatTimestamp(row.expiresAt)}</TableCell>
                <TableCell className="text-right">
                  <div className="flex flex-wrap justify-end gap-[length:var(--space-2)]">
                    {isPending ? (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={pendingId === row.id}
                          onClick={() => void copyLink(row.id, row.inviteUrl)}
                        >
                          {copiedId === row.id ? "Copied" : "Copy link"}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={pendingId === row.id}
                          onClick={() => void runAction(row.id, "resend")}
                        >
                          Resend
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={pendingId === row.id}
                          onClick={() => void runAction(row.id, "revoke")}
                        >
                          Revoke
                        </Button>
                      </>
                    ) : removable ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={pendingId === row.id}
                        onClick={() => void runAction(row.id, "remove")}
                      >
                        Remove
                      </Button>
                    ) : (
                      <span className="text-[length:var(--text-xs)] text-[var(--fg-4)]">—</span>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </>
  );
}
