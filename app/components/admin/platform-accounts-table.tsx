"use client";

import * as React from "react";
import Link from "next/link";
import { Search } from "lucide-react";

import { setUserAccountStatus } from "@/app/[locale]/admin/account-actions";
import { DeleteUserDialog, type DeleteUserDialogTarget } from "@/components/admin/delete-user-dialog";
import {
  ResetUserMfaDialog,
  type ResetUserMfaDialogTarget,
} from "@/components/admin/reset-user-mfa-dialog";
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
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { EmailConfirmationStatus } from "@/lib/admin/auth-user-status";
import {
  formatAuthProviderLabel,
  userHasGoogleSignIn,
} from "@/lib/admin/auth-user-providers";
import type { WorkspaceAdminMembership } from "@/lib/admin/delete-user";
import { cn } from "@/lib/utils";

const ALL_FILTER = "all";

export type PlatformPendingWorkspaceInvite = {
  inviteId: string;
  organizationName: string;
  inviteUrl: string;
  effectiveStatus: string;
};

export type PlatformWorkspaceMembership = {
  organizationId: string;
  organizationName: string;
  role: string;
};

export type PlatformAccountRow = {
  id: string;
  email: string | null;
  displayName: string;
  firstName: string;
  lastName: string;
  authProviders: string[];
  status: "active" | "inactive";
  emailConfirmation: EmailConfirmationStatus;
  isPlatformAdmin: boolean;
  createdAt: string | null;
  lastSignInAt: string | null;
  workspaceMemberships: PlatformWorkspaceMembership[];
  /** Owner/admin memberships — used by delete dialog. */
  workspaceAdminMemberships: WorkspaceAdminMembership[];
  pendingWorkspaceInvites: PlatformPendingWorkspaceInvite[];
  totpMfaEnrolled: boolean;
};

function accountMatchesSearch(account: PlatformAccountRow, query: string): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return true;
  }

  const haystack = [
    account.email ?? "",
    account.displayName,
    account.firstName,
    account.lastName,
    account.id,
    ...account.workspaceMemberships.map((m) => m.organizationName),
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(normalized);
}

export function PlatformAccountsTable({
  rows,
  currentUserId,
}: {
  rows: PlatformAccountRow[];
  currentUserId: string;
}) {
  const [deleteTarget, setDeleteTarget] = React.useState<DeleteUserDialogTarget | null>(
    null,
  );
  const [resetMfaTarget, setResetMfaTarget] = React.useState<ResetUserMfaDialogTarget | null>(
    null,
  );
  const [search, setSearch] = React.useState("");
  const [signInFilter, setSignInFilter] = React.useState(ALL_FILTER);
  const [signUpFilter, setSignUpFilter] = React.useState(ALL_FILTER);
  const [accessFilter, setAccessFilter] = React.useState(ALL_FILTER);
  const [adminFilter, setAdminFilter] = React.useState(ALL_FILTER);
  const [workspaceFilter, setWorkspaceFilter] = React.useState(ALL_FILTER);

  const signInOptions = React.useMemo(() => {
    const providers = new Set<string>();
    for (const row of rows) {
      for (const provider of row.authProviders) {
        providers.add(provider);
      }
    }
    return [...providers].sort((a, b) =>
      formatAuthProviderLabel(a).localeCompare(formatAuthProviderLabel(b)),
    );
  }, [rows]);

  const filtered = React.useMemo(() => {
    return rows.filter((account) => {
      if (!accountMatchesSearch(account, search)) {
        return false;
      }
      if (signInFilter === "none") {
        if (account.authProviders.length > 0) {
          return false;
        }
      } else if (
        signInFilter !== ALL_FILTER &&
        !account.authProviders.includes(signInFilter)
      ) {
        return false;
      }
      if (signUpFilter !== ALL_FILTER && account.emailConfirmation !== signUpFilter) {
        return false;
      }
      if (accessFilter !== ALL_FILTER && account.status !== accessFilter) {
        return false;
      }
      if (adminFilter === "admin" && !account.isPlatformAdmin) {
        return false;
      }
      if (adminFilter === "user" && account.isPlatformAdmin) {
        return false;
      }
      if (workspaceFilter === "none" && account.workspaceMemberships.length > 0) {
        return false;
      }
      if (workspaceFilter === "member" && account.workspaceMemberships.length === 0) {
        return false;
      }
      return true;
    });
  }, [rows, search, signInFilter, signUpFilter, accessFilter, adminFilter, workspaceFilter]);

  const hasActiveFilters =
    search.trim().length > 0 ||
    signInFilter !== ALL_FILTER ||
    signUpFilter !== ALL_FILTER ||
    accessFilter !== ALL_FILTER ||
    adminFilter !== ALL_FILTER ||
    workspaceFilter !== ALL_FILTER;

  return (
    <>
      <div className="flex flex-col gap-[length:var(--space-4)]">
        <div className="relative w-full max-w-xl">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--fg-4)]"
            aria-hidden
          />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name, email, workspace, or user id…"
            className="h-9 bg-[var(--surface-2)] pl-9"
            aria-label="Search accounts"
          />
        </div>

        <div className="flex flex-wrap items-end gap-[length:var(--space-4)]">
          <div className="flex min-w-[10rem] flex-col gap-[length:var(--space-2)]">
            <label
              htmlFor="accounts-filter-sign-in"
              className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
            >
              Sign-in
            </label>
            <Select value={signInFilter} onValueChange={setSignInFilter}>
              <SelectTrigger id="accounts-filter-sign-in" size="sm" className="w-[12rem]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectItem value={ALL_FILTER}>All methods</SelectItem>
                <SelectItem value="none">No method</SelectItem>
                {signInOptions.map((provider) => (
                  <SelectItem key={provider} value={provider}>
                    {formatAuthProviderLabel(provider)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex min-w-[10rem] flex-col gap-[length:var(--space-2)]">
            <label
              htmlFor="accounts-filter-sign-up"
              className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
            >
              Sign-up
            </label>
            <Select value={signUpFilter} onValueChange={setSignUpFilter}>
              <SelectTrigger id="accounts-filter-sign-up" size="sm" className="w-[12rem]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectItem value={ALL_FILTER}>All statuses</SelectItem>
                <SelectItem value="confirmed">Confirmed</SelectItem>
                <SelectItem value="pending">Pending confirmation</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex min-w-[10rem] flex-col gap-[length:var(--space-2)]">
            <label
              htmlFor="accounts-filter-access"
              className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
            >
              Platform access
            </label>
            <Select value={accessFilter} onValueChange={setAccessFilter}>
              <SelectTrigger id="accounts-filter-access" size="sm" className="w-[12rem]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectItem value={ALL_FILTER}>All access</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex min-w-[10rem] flex-col gap-[length:var(--space-2)]">
            <label
              htmlFor="accounts-filter-admin"
              className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
            >
              Role
            </label>
            <Select value={adminFilter} onValueChange={setAdminFilter}>
              <SelectTrigger id="accounts-filter-admin" size="sm" className="w-[12rem]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectItem value={ALL_FILTER}>All roles</SelectItem>
                <SelectItem value="admin">Platform admin</SelectItem>
                <SelectItem value="user">Regular user</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex min-w-[10rem] flex-col gap-[length:var(--space-2)]">
            <label
              htmlFor="accounts-filter-workspace"
              className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
            >
              Workspace
            </label>
            <Select value={workspaceFilter} onValueChange={setWorkspaceFilter}>
              <SelectTrigger id="accounts-filter-workspace" size="sm" className="w-[12rem]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectItem value={ALL_FILTER}>All accounts</SelectItem>
                <SelectItem value="none">No workspace</SelectItem>
                <SelectItem value="member">In a workspace</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <p className="ml-auto text-[length:var(--text-sm)] text-[var(--fg-3)]">
            {filtered.length} account{filtered.length === 1 ? "" : "s"}
            {hasActiveFilters && filtered.length !== rows.length
              ? ` of ${rows.length}`
              : ""}
          </p>
        </div>

        <Table className={cn(ADMIN_TABLE_FRAME)}>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead className="min-w-[140px]">Sign-in</TableHead>
              <TableHead className="w-[160px]">Sign-up</TableHead>
              <TableHead className="min-w-[200px]">Workspaces</TableHead>
              <TableHead className="min-w-[160px]">Workspace invites</TableHead>
              <TableHead className="w-[120px]">MFA</TableHead>
              <TableHead className="w-[140px]">Created</TableHead>
              <TableHead className="w-[140px]">Last sign-in</TableHead>
              <TableHead className="w-[120px] text-center">Platform access</TableHead>
              <TableHead className="w-[100px] text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={11} className="text-[var(--fg-3)]">
                  No accounts match these filters.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((u) => (
                <TableRow key={u.id}>
                  <TableCell className="max-w-[12rem]">
                    <span className="font-medium text-[var(--fg-1)]">{u.displayName}</span>
                    {u.isPlatformAdmin ? (
                      <span className="mt-0.5 block text-[length:var(--text-2xs)] uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
                        Platform admin
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell className="max-w-[min(20rem,30vw)] truncate text-[var(--fg-1)]">
                    {u.email ?? "—"}
                  </TableCell>
                  <TableCell>
                    <AuthProvidersCell providers={u.authProviders} />
                  </TableCell>
                  <TableCell>
                    <EmailConfirmationBadge status={u.emailConfirmation} />
                  </TableCell>
                  <TableCell className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
                    {u.workspaceMemberships.length === 0 ? (
                      <span className="text-[var(--warning)]">No workspace</span>
                    ) : (
                      <ul className="flex flex-col gap-1">
                        {u.workspaceMemberships.map((m) => (
                          <li key={`${m.organizationId}-${m.role}`}>
                            <Link
                              href={`/admin/organizations/${m.organizationId}`}
                              className="text-[var(--fg-2)] underline-offset-2 hover:text-[var(--accent)] hover:underline"
                            >
                              {m.organizationName}
                            </Link>
                            <span className="capitalize text-[var(--fg-4)]"> · {m.role}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </TableCell>
                  <TableCell className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
                    {u.pendingWorkspaceInvites.length === 0 ? (
                      "—"
                    ) : (
                      <ul className="flex flex-col gap-1">
                        {u.pendingWorkspaceInvites.map((invite) => (
                          <li key={invite.inviteId}>
                            <span className="text-[var(--fg-2)]">{invite.organizationName}</span>
                            {invite.effectiveStatus === "pending" && invite.inviteUrl ? (
                              <>
                                {" · "}
                                <button
                                  type="button"
                                  className="text-[var(--fg-1)] underline underline-offset-2"
                                  onClick={() => {
                                    void navigator.clipboard.writeText(invite.inviteUrl);
                                  }}
                                >
                                  Copy join link
                                </button>
                              </>
                            ) : (
                              <span className="capitalize"> · {invite.effectiveStatus}</span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </TableCell>
                  <TableCell>
                    <MfaStatusBadge enrolled={u.totpMfaEnrolled} />
                  </TableCell>
                  <TableCell className="font-mono text-[length:var(--text-xs)] tabular-nums text-[var(--fg-3)]">
                    {u.createdAt
                      ? new Date(u.createdAt).toLocaleString("en-GB", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })
                      : "—"}
                  </TableCell>
                  <TableCell className="font-mono text-[length:var(--text-xs)] tabular-nums text-[var(--fg-3)]">
                    {u.lastSignInAt
                      ? new Date(u.lastSignInAt).toLocaleString("en-GB", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })
                      : "—"}
                  </TableCell>
                  <TableCell className="text-center">
                    <div className="flex justify-center">
                      <UserAccessSwitch
                        userId={u.id}
                        checked={u.status === "active"}
                        disabled={u.emailConfirmation === "pending"}
                        disabledReason="Pending email confirmation"
                      />
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex flex-col items-end gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={!u.totpMfaEnrolled}
                        title={
                          u.totpMfaEnrolled
                            ? "Remove TOTP factors; user re-enrolls on next admin access"
                            : "No authenticator enrolled"
                        }
                        onClick={() => {
                          setResetMfaTarget({
                            id: u.id,
                            email: u.email,
                            displayName: u.displayName,
                            isSelf: u.id === currentUserId,
                          });
                        }}
                      >
                        Reset MFA
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-[var(--danger)] hover:bg-[color-mix(in_oklch,var(--danger)_12%,transparent)] hover:text-[var(--danger)]"
                        disabled={u.isPlatformAdmin}
                        title={
                          u.isPlatformAdmin
                            ? "Platform admins cannot be deleted here"
                            : "Delete account"
                        }
                        onClick={() => {
                          setDeleteTarget({
                            id: u.id,
                            email: u.email,
                            emailConfirmation: u.emailConfirmation,
                            workspaceAdminMemberships: u.workspaceAdminMemberships,
                          });
                        }}
                      >
                        Delete
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <DeleteUserDialog
        target={deleteTarget}
        currentUserId={currentUserId}
        onClose={() => setDeleteTarget(null)}
      />

      <ResetUserMfaDialog target={resetMfaTarget} onClose={() => setResetMfaTarget(null)} />
    </>
  );
}

function MfaStatusBadge({ enrolled }: { enrolled: boolean }) {
  if (!enrolled) {
    return <span className="text-[length:var(--text-xs)] text-[var(--fg-4)]">None</span>;
  }

  return (
    <span className="inline-flex rounded-[length:var(--radius-xs)] border border-[color-mix(in_oklch,var(--accent)_35%,var(--border-1))] bg-[color-mix(in_oklch,var(--accent)_8%,var(--surface-2))] px-[length:var(--space-2)] py-0.5 text-[length:var(--text-xs)] font-medium text-[var(--fg-1)]">
      TOTP
    </span>
  );
}

function AuthProvidersCell({ providers }: { providers: string[] }) {
  if (providers.length === 0) {
    return <span className="text-[length:var(--text-xs)] text-[var(--fg-4)]">—</span>;
  }

  return (
    <ul className="flex flex-col gap-1 text-[length:var(--text-xs)] text-[var(--fg-2)]">
      {providers.map((provider) => (
        <li key={provider}>
          {userHasGoogleSignIn([provider]) ? (
            <span className="inline-flex rounded-[length:var(--radius-xs)] border border-[color-mix(in_oklch,var(--accent)_35%,var(--border-1))] bg-[color-mix(in_oklch,var(--accent)_8%,var(--surface-2))] px-[length:var(--space-2)] py-0.5 font-medium text-[var(--fg-1)]">
              {formatAuthProviderLabel(provider)}
            </span>
          ) : (
            formatAuthProviderLabel(provider)
          )}
        </li>
      ))}
    </ul>
  );
}

function EmailConfirmationBadge({ status }: { status: EmailConfirmationStatus }) {
  if (status === "confirmed") {
    return (
      <span className="text-[length:var(--text-xs)] text-[var(--fg-3)]">Confirmed</span>
    );
  }

  return (
    <span className="inline-flex rounded-[length:var(--radius-xs)] border border-[color-mix(in_oklch,var(--warning)_50%,var(--border-1))] bg-[color-mix(in_oklch,var(--warning)_12%,var(--surface-2))] px-[length:var(--space-2)] py-0.5 text-[length:var(--text-xs)] font-medium text-[var(--warning)]">
      Pending confirmation
    </span>
  );
}

function UserAccessSwitch({
  userId,
  checked,
  disabled = false,
  disabledReason,
}: {
  userId: string;
  checked: boolean;
  disabled?: boolean;
  disabledReason?: string;
}) {
  const [pending, startTransition] = React.useTransition();

  return (
    <Switch
      checked={checked}
      disabled={pending || disabled}
      title={disabled ? disabledReason : undefined}
      onCheckedChange={(next) => {
        startTransition(async () => {
          await setUserAccountStatus(userId, next ? "active" : "inactive");
        });
      }}
      className="focus-visible:shadow-[var(--shadow-focus)] data-[state=checked]:bg-[var(--accent)]"
    />
  );
}
