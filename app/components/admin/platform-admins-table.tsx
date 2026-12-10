"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

import { setUserAccountStatus } from "@/app/[locale]/admin/account-actions";
import {
  updatePlatformAdminMfaRequiredAction,
  updatePlatformAdminPermissionsAction,
} from "@/app/[locale]/admin/platform-admin-actions";
import { ADMIN_TABLE_FRAME } from "@/components/admin/admin-table-styles";
import { PlatformAdminPermissionsPicker } from "@/components/admin/platform-admin-permissions-picker";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useRouter as useIntlRouter } from "@/i18n/navigation";
import type { PlatformAdminDirectoryRow } from "@/lib/admin/platform-admin-directory";
import type { PlatformAdminPermissions } from "@/lib/admin/platform-admin-permissions";
import { cn } from "@/lib/utils";

const ACTION_ERROR_MESSAGES: Record<string, string> = {
  not_found: "Admin not found.",
  invalid_permissions: "Select at least one page permission.",
  last_full_admin: "At least one active platform admin must keep full permissions.",
  unknown: "Action failed. Try again.",
};

export function PlatformAdminsTable({
  rows,
  currentUserId,
  grantorPermissions,
}: {
  rows: PlatformAdminDirectoryRow[];
  currentUserId: string;
  grantorPermissions: PlatformAdminPermissions;
}) {
  const router = useRouter();
  const intlRouter = useIntlRouter();
  const [error, setError] = React.useState<string | null>(null);
  const [editingUserId, setEditingUserId] = React.useState<string | null>(null);
  const [draftPermissions, setDraftPermissions] = React.useState<PlatformAdminPermissions | null>(
    null,
  );
  const [pendingUserId, setPendingUserId] = React.useState<string | null>(null);
  const [mfaByUserId, setMfaByUserId] = React.useState<Record<string, boolean>>(() =>
    Object.fromEntries(rows.map((row) => [row.userId, row.mfaRequired])),
  );

  React.useEffect(() => {
    setMfaByUserId(Object.fromEntries(rows.map((row) => [row.userId, row.mfaRequired])));
  }, [rows]);

  const startEdit = (row: PlatformAdminDirectoryRow) => {
    setEditingUserId(row.userId);
    setDraftPermissions({ ...row.permissions });
    setError(null);
  };

  const savePermissions = async (userId: string) => {
    if (!draftPermissions) {
      return;
    }
    setPendingUserId(userId);
    setError(null);
    try {
      const result = await updatePlatformAdminPermissionsAction({
        userId,
        permissions: draftPermissions,
      });
      if (!result.ok) {
        setError(ACTION_ERROR_MESSAGES[result.error] ?? ACTION_ERROR_MESSAGES.unknown);
        return;
      }
      setEditingUserId(null);
      setDraftPermissions(null);
      router.refresh();
    } finally {
      setPendingUserId(null);
    }
  };

  const toggleStatus = async (userId: string, nextStatus: "active" | "inactive") => {
    setPendingUserId(userId);
    setError(null);
    try {
      await setUserAccountStatus(userId, nextStatus);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : ACTION_ERROR_MESSAGES.unknown,
      );
    } finally {
      setPendingUserId(null);
    }
  };

  const toggleMfa = async (userId: string, next: boolean) => {
    const previous = mfaByUserId[userId] === true;
    setMfaByUserId((current) => ({ ...current, [userId]: next }));
    setPendingUserId(userId);
    setError(null);
    try {
      const result = await updatePlatformAdminMfaRequiredAction({
        userId,
        mfaRequired: next,
      });
      if (!result.ok) {
        setMfaByUserId((current) => ({ ...current, [userId]: previous }));
        setError(ACTION_ERROR_MESSAGES[result.error] ?? ACTION_ERROR_MESSAGES.unknown);
        return;
      }
      if (result.requiresMfaStep) {
        intlRouter.push({
          pathname: "/account/mfa",
          query: { mode: "enroll", next: "/admin/admins" },
        });
        return;
      }
      router.refresh();
    } catch (err) {
      setMfaByUserId((current) => ({ ...current, [userId]: previous }));
      setError(
        err instanceof Error ? err.message : ACTION_ERROR_MESSAGES.unknown,
      );
    } finally {
      setPendingUserId(null);
    }
  };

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
            <TableHead>MFA</TableHead>
            <TableHead>Invited by</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const isEditing = editingUserId === row.userId;
            const mfaOn = mfaByUserId[row.userId] === true;
            return (
              <TableRow key={row.userId}>
                <TableCell className="text-[var(--fg-1)]">
                  {row.email ?? "—"}
                  {row.userId === currentUserId ? (
                    <span className="ml-2 text-[length:var(--text-xs)] uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
                      You
                    </span>
                  ) : null}
                </TableCell>
                <TableCell className="min-w-[220px] text-[length:var(--text-sm)] text-[var(--fg-3)]">
                  {isEditing && draftPermissions ? (
                    <PlatformAdminPermissionsPicker
                      value={draftPermissions}
                      grantorPermissions={grantorPermissions}
                      onChange={setDraftPermissions}
                      disabled={pendingUserId === row.userId}
                    />
                  ) : (
                    row.permissionsSummary
                  )}
                </TableCell>
                <TableCell>
                  <span
                    className={cn(
                      "inline-flex rounded-[length:var(--radius-xs)] px-[length:var(--space-2)] py-[length:var(--space-1)] text-[length:var(--text-xs)] font-medium",
                      row.status === "active"
                        ? "bg-[color-mix(in_oklch,var(--accent)_12%,transparent)] text-[var(--accent)]"
                        : "bg-[color-mix(in_oklch,var(--danger)_10%,transparent)] text-[var(--danger)]",
                    )}
                  >
                    {row.status === "active" ? "Active" : "Inactive"}
                  </span>
                </TableCell>
                <TableCell>
                  <div className="flex flex-col gap-[length:var(--space-1)]">
                    <Switch
                      checked={mfaOn}
                      disabled={pendingUserId === row.userId}
                      aria-label={
                        row.userId === currentUserId
                          ? "Require MFA for your platform admin access"
                          : `Require MFA for ${row.email ?? "this platform admin"}`
                      }
                      onCheckedChange={(next) => {
                        void toggleMfa(row.userId, next);
                      }}
                      className="data-[state=checked]:bg-[var(--accent)]"
                    />
                    <span className="text-[length:var(--text-2xs)] text-[var(--fg-4)]">
                      {mfaOn ? "Required" : "Off"}
                    </span>
                  </div>
                </TableCell>
                <TableCell className="text-[length:var(--text-sm)] text-[var(--fg-3)]">
                  {row.invitedByEmail ?? "—"}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex flex-wrap justify-end gap-[length:var(--space-2)]">
                    {isEditing ? (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          disabled={pendingUserId === row.userId}
                          onClick={() => void savePermissions(row.userId)}
                        >
                          Save
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={pendingUserId === row.userId}
                          onClick={() => {
                            setEditingUserId(null);
                            setDraftPermissions(null);
                          }}
                        >
                          Cancel
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={pendingUserId === row.userId}
                          onClick={() => startEdit(row)}
                        >
                          Edit access
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={pendingUserId === row.userId}
                          onClick={() =>
                            void toggleStatus(
                              row.userId,
                              row.status === "active" ? "inactive" : "active",
                            )
                          }
                        >
                          {row.status === "active" ? "Deactivate" : "Activate"}
                        </Button>
                      </>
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
