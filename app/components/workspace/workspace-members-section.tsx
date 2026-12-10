"use client";

import { Link } from "@/i18n/navigation";
import { SearchIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import * as React from "react";

import {
  ADMIN_TABLE_FRAME,
  ADMIN_TOOLBAR_ACTION_BUTTON,
} from "@/components/admin/admin-table-styles";
import { WorkspaceMemberActiveSwitch } from "@/components/workspace/workspace-user-active-switch";
import { MemberSeatSwitch } from "@/components/workspace/member-seat-switch";
import { WorkspaceMemberRowActions } from "@/components/workspace/workspace-user-row-actions";
import { formatSchemaDate } from "@/lib/workspace/format-schema-date";
import type { WorkspaceMemberListRow } from "@/lib/workspace/workspace-users";
import { localizeKnownPermissionProfileName } from "@/lib/workspace/permission-profile-locale";
import type { AppLocale } from "@/i18n/config";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

type WorkspaceMembersSectionProps = {
  members: WorkspaceMemberListRow[];
  currentUserId: string;
  availableSeats: number;
  monthlyAmountCents?: number;
  yearlyDiscountPercent?: number;
  currency?: string;
};

function matchesMemberSearch(row: WorkspaceMemberListRow, query: string): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return true;
  }

  const email = row.kind === "member" ? (row.email ?? "") : row.email;
  const username = row.kind === "member" ? (row.username ?? "") : "";

  return (
    row.displayName.toLowerCase().includes(normalized) ||
    email.toLowerCase().includes(normalized) ||
    username.toLowerCase().includes(normalized) ||
    row.permissionProfileName.toLowerCase().includes(normalized)
  );
}

export function WorkspaceMembersSection({
  members,
  currentUserId,
  availableSeats,
  monthlyAmountCents = 0,
  yearlyDiscountPercent,
  currency = "eur",
}: WorkspaceMembersSectionProps) {
  const locale = useLocale() as AppLocale;
  const t = useTranslations("configure.membersSection");
  const tSeats = useTranslations("configure.seats");
  const [searchQuery, setSearchQuery] = React.useState("");
  const searchInputId = React.useId();

  const filteredMembers = React.useMemo(
    () => members.filter((row) => matchesMemberSearch(row, searchQuery)),
    [members, searchQuery],
  );

  const isSearching = searchQuery.trim().length > 0;

  function statusLabel(row: WorkspaceMemberListRow): string {
    if (row.kind === "invite") {
      if (row.inviteStatus === "pending") {
        return t("status.pending");
      }
      return t("status.expired");
    }
    return row.accessStatus === "active" ? t("status.active") : t("status.inactive");
  }

  const heading = (() => {
    if (members.length === 0) {
      return t("noMembersYet");
    }
    if (isSearching) {
      if (filteredMembers.length === 0) {
        return t("noMatchingMembers");
      }
      return t("filteredCount", { filtered: filteredMembers.length, total: members.length });
    }
    return t("memberCount", { count: members.length });
  })();

  return (
    <section className="platform-admin-section" aria-labelledby="members-list-heading">
      <div className="flex flex-wrap items-center justify-between gap-[length:var(--space-4)]">
        <h2
          id="members-list-heading"
          className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
        >
          {heading}
        </h2>
        <div className="flex flex-wrap items-center justify-end gap-[length:var(--space-3)]">
          {members.length > 0 ? (
            <div className="relative w-full min-w-[12rem] sm:w-[16rem]">
              <SearchIcon
                className="pointer-events-none absolute top-1/2 left-[length:var(--space-3)] size-4 -translate-y-1/2 text-[var(--fg-4)]"
                aria-hidden
              />
              <Input
                id={searchInputId}
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder={t("searchPlaceholder")}
                aria-label={t("searchAriaLabel")}
                className="h-9 w-full border-[var(--border-1)] bg-[var(--surface-2)] pr-[length:var(--space-3)] pl-9 text-[length:var(--text-sm)]"
              />
            </div>
          ) : null}
          <Button type="button" className={ADMIN_TOOLBAR_ACTION_BUTTON} asChild>
            <Link href="/dashboard/members/new">{t("addMember")}</Link>
          </Button>
        </div>
      </div>

      {members.length === 0 ? (
        <p className="max-w-[length:var(--measure)] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
          {t("emptyHint")}
        </p>
      ) : (
        <Table className={cn(ADMIN_TABLE_FRAME)}>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{t("columns.name")}</TableHead>
              <TableHead className="min-w-[12rem]">{t("columns.email")}</TableHead>
              <TableHead className="w-[120px]">{t("columns.profile")}</TableHead>
              <TableHead className="w-[100px]">{t("columns.status")}</TableHead>
              <TableHead className="w-[140px]">{t("columns.created")}</TableHead>
              <TableHead className="w-[140px]">{t("columns.lastLogin")}</TableHead>
              <TableHead className="w-[100px] text-center">{t("columns.access")}</TableHead>
              <TableHead className="w-[80px] text-center">{tSeats("seatToggle")}</TableHead>
              <TableHead className="w-[52px] text-right">
                <span className="sr-only">{t("columns.actions")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredMembers.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={9} className="py-[length:var(--space-6)] text-center text-[length:var(--text-sm)] text-[var(--fg-3)]">
                  {t("noSearchResults")}
                </TableCell>
              </TableRow>
            ) : (
              filteredMembers.map((row) => {
                const rowKey = row.kind === "member" ? row.userId : row.inviteId;
                const href =
                  row.kind === "member"
                    ? {
                        pathname: "/dashboard/members/user/[userId]" as const,
                        params: { userId: row.userId },
                      }
                    : {
                        pathname: "/dashboard/members/invite/[inviteId]" as const,
                        params: { inviteId: row.inviteId },
                      };

                return (
                  <TableRow key={rowKey} className="group">
                    <TableCell>
                      <Link
                        href={href}
                        className="font-medium text-[var(--fg-1)] underline-offset-2 hover:text-[var(--accent)] hover:underline"
                      >
                        {row.displayName}
                      </Link>
                      {row.kind === "member" && row.username ? (
                        <p className="mt-0.5 font-mono text-[length:var(--text-2xs)] text-[var(--fg-3)]">
                          {row.username}
                        </p>
                      ) : null}
                    </TableCell>
                    <TableCell className="max-w-[min(20rem,30vw)] truncate text-[length:var(--text-sm)] text-[var(--fg-2)]">
                      {row.kind === "member" ? (row.email ?? "—") : row.email}
                    </TableCell>
                    <TableCell className="text-[length:var(--text-sm)] text-[var(--fg-2)]">
                      {localizeKnownPermissionProfileName(row.permissionProfileName, locale)}
                    </TableCell>
                    <TableCell className="text-[length:var(--text-sm)] text-[var(--fg-2)]">
                      {statusLabel(row)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-mono text-[length:var(--text-xs)] tabular-nums text-[var(--fg-3)]">
                      {formatSchemaDate(row.kind === "member" ? row.createdAt : row.createdAt)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-mono text-[length:var(--text-xs)] tabular-nums text-[var(--fg-3)]">
                      {row.kind === "member" ? formatSchemaDate(row.lastSignInAt) : "—"}
                    </TableCell>
                    <TableCell className="text-center">
                      {row.kind === "member" ? (
                        <div className="flex justify-center">
                          <WorkspaceMemberActiveSwitch
                            userId={row.userId}
                            checked={row.accessStatus === "active"}
                            disabled={row.userId === currentUserId}
                            disabledReason={t("selfDeactivateDisabled")}
                          />
                        </div>
                      ) : (
                        <span className="text-[length:var(--text-xs)] text-[var(--fg-3)]">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-center">
                      {row.kind === "member" ? (
                        <MemberSeatSwitch
                          userId={row.userId}
                          hasSeat={row.hasSeat}
                          availableSeats={availableSeats}
                          disabled={row.userId === currentUserId}
                          isWorkspaceAdmin
                          monthlyAmountCents={monthlyAmountCents}
                          yearlyDiscountPercent={yearlyDiscountPercent}
                          currency={currency}
                        />
                      ) : (
                        <span className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
                          {row.assignSeat ? "✓" : "—"}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <WorkspaceMemberRowActions
                        href={href}
                        displayName={row.displayName}
                        inviteId={row.kind === "invite" ? row.inviteId : undefined}
                        inviteStatus={row.kind === "invite" ? row.inviteStatus : undefined}
                      />
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      )}
    </section>
  );
}
