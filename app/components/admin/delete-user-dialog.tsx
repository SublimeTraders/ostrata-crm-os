"use client";

import * as React from "react";

import { deletePlatformUser } from "@/app/[locale]/admin/account-actions";
import { Button } from "@/components/ui/button";
import type { EmailConfirmationStatus } from "@/lib/admin/auth-user-status";
import type { WorkspaceAdminMembership } from "@/lib/admin/delete-user";
import { NATIVE_DIALOG_CLASS, useNativeDialog } from "@/components/ui/native-dialog";

export type DeleteUserDialogTarget = {
  id: string;
  email: string | null;
  emailConfirmation: EmailConfirmationStatus;
  workspaceAdminMemberships: WorkspaceAdminMembership[];
};

type DeleteUserDialogProps = {
  target: DeleteUserDialogTarget | null;
  currentUserId: string;
  onClose: () => void;
};

const ERROR_MESSAGES: Record<string, string> = {
  self: "You cannot delete your own account from here.",
  platform_admin: "Remove platform admin access before deleting this account.",
  not_found: "That account no longer exists.",
  unknown: "Could not delete the account. Try again.",
};

export function DeleteUserDialog({
  target,
  currentUserId,
  onClose,
}: DeleteUserDialogProps) {
  const dialogRef = useNativeDialog(Boolean(target));
  const [deleteOrganizations, setDeleteOrganizations] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  const adminOrgs = target?.workspaceAdminMemberships ?? [];
  const hasAdminOrgs = adminOrgs.length > 0;
  const isSelf = target?.id === currentUserId;

  // Reset stale state whenever the dialog opens (render-time derived state).
  // Tracking null on close means reopening the same target also resets.
  const targetId = target?.id ?? null;
  const [lastTargetId, setLastTargetId] = React.useState<string | null>(null);
  if (targetId !== lastTargetId) {
    setLastTargetId(targetId);
    if (targetId) {
      setDeleteOrganizations(false);
      setError(null);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className={NATIVE_DIALOG_CLASS}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) {
          onClose();
        }
      }}
    >
      {target ? (
        <form
          className="flex flex-col gap-[length:var(--space-6)] p-[length:var(--space-7)]"
          onSubmit={(event) => {
            event.preventDefault();
            if (isSelf || pending) {
              return;
            }
            setError(null);
            startTransition(async () => {
              const result = await deletePlatformUser(target.id, deleteOrganizations);
              if (result.ok) {
                onClose();
                return;
              }
              setError(ERROR_MESSAGES[result.error] ?? ERROR_MESSAGES.unknown);
            });
          }}
        >
          <header className="flex flex-col gap-[length:var(--space-2)]">
            <h2 className="text-[length:var(--text-lg)] font-semibold tracking-[var(--tracking-snug)] text-[var(--fg-1)]">
              Delete account?
            </h2>
            <p className="text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
              This permanently removes{" "}
              <span className="font-medium text-[var(--fg-2)]">
                {target.email ?? target.id}
              </span>
              {target.emailConfirmation === "pending"
                ? " (signed up but has not confirmed their email yet)"
                : null}
              . This cannot be undone.
            </p>
          </header>

          {isSelf ? (
            <p
              role="alert"
              className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--danger)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--danger)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--danger)]"
            >
              {ERROR_MESSAGES.self}
            </p>
          ) : null}

          {hasAdminOrgs && !isSelf ? (
            <div className="flex flex-col gap-[length:var(--space-4)] rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] p-[length:var(--space-4)]">
              <label className="flex cursor-pointer items-start gap-[length:var(--space-3)]">
                <input
                  type="checkbox"
                  className="mt-0.5 size-4 shrink-0 rounded-[length:var(--radius-xs)] border border-[var(--border-2)] accent-[var(--accent)]"
                  checked={deleteOrganizations}
                  onChange={(e) => setDeleteOrganizations(e.target.checked)}
                  disabled={pending}
                />
                <span className="text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-2)]">
                  Also delete{" "}
                  {adminOrgs.length === 1 ? "the workspace" : `${adminOrgs.length} workspaces`}{" "}
                  where this user is owner or admin
                </span>
              </label>
              <ul className="list-inside list-disc space-y-1 pl-[length:var(--space-1)] text-[length:var(--text-xs)] text-[var(--fg-3)]">
                {adminOrgs.map((org) => (
                  <li key={org.organizationId}>
                    <span className="text-[var(--fg-2)]">{org.organizationName}</span>
                    <span className="ml-1 uppercase tracking-[length:var(--tracking-caps)]">
                      ({org.role})
                    </span>
                  </li>
                ))}
              </ul>
              <p className="text-[length:var(--text-xs)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
                Deleting workspaces removes all members and tenant data for those workspaces.
              </p>
            </div>
          ) : null}

          {error ? (
            <p
              role="alert"
              className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--danger)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--danger)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--danger)]"
            >
              {error}
            </p>
          ) : null}

          <div className="flex flex-col-reverse gap-[length:var(--space-3)] sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={pending || isSelf}
            >
              {pending ? "Deleting…" : "Delete account"}
            </Button>
          </div>
        </form>
      ) : null}
    </dialog>
  );
}
