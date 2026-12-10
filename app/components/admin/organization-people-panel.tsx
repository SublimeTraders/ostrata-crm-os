"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";

import {
  setOrganizationMemberProfileAction,
  setOrganizationMemberSeatAction,
} from "@/app/[locale]/admin/organization-actions";
import { ADMIN_TABLE_FRAME } from "@/components/admin/admin-table-styles";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type {
  AdminOrgPeopleMemberRow,
  AdminOrgPeopleRow,
} from "@/lib/admin/organization-admin-people";
import { SYSTEM_PERMISSION_PROFILE_IDS } from "@/lib/workspace/permission-profiles";
import { cn } from "@/lib/utils";

export type AdminAssignableProfile = {
  id: string;
  name: string;
  apiName: string;
};

function formatDateTime(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function seatLabel(row: AdminOrgPeopleRow): string {
  if (row.kind === "invite") {
    return row.assignSeat ? "Invite + seat" : "Invite (no seat)";
  }
  switch (row.seatStatus) {
    case "assigned":
      return "Assigned";
    case "expired":
      return "Expired";
    case "guest":
      return "Guest";
    case "none":
      return "No seat";
  }
}

function mutationErrorLabel(error: string): string {
  switch (error) {
    case "no_seats_available":
      return "No seats available";
    case "no_seat":
      return "Seat required";
    case "already_assigned":
      return "Already has a seat";
    case "admin_requires_seat":
      return "Admins need a seat";
    case "not_assigned":
      return "No seat to revoke";
    case "owner_locked":
      return "Owners keep admin access";
    case "invalid_profile":
      return "Invalid profile";
    case "member_not_found":
    case "not_found":
      return "Member not found";
    default:
      return "Something went wrong";
  }
}

const GUEST_PROFILE_ID: string = SYSTEM_PERMISSION_PROFILE_IDS.GUEST;

function MemberProfileSelect({
  row,
  orgId,
  profiles,
  availableSeats,
}: {
  row: AdminOrgPeopleMemberRow;
  orgId: string;
  profiles: AdminAssignableProfile[];
  availableSeats: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  const [error, setError] = React.useState<string | null>(null);

  const hasSeat = row.seatStatus === "assigned";
  const isOwner = row.role === "owner";
  const currentProfileId =
    row.permissionProfileId ?? (row.role === "guest" ? GUEST_PROFILE_ID : "");

  return (
    <div className="flex flex-col gap-1">
      <select
        value={currentProfileId}
        disabled={pending}
        aria-label={`Profile for ${row.displayName}`}
        className="h-8 w-full min-w-[9rem] rounded-[var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-2 text-[length:var(--text-xs)] text-[var(--fg-1)] disabled:opacity-60"
        onChange={(event) => {
          const nextProfileId = event.target.value;
          if (!nextProfileId || nextProfileId === currentProfileId) return;
          setError(null);
          startTransition(async () => {
            // Guest never needs a seat; otherwise a seatless member gets
            // a seat assigned together with the chosen profile.
            const result =
              hasSeat || nextProfileId === GUEST_PROFILE_ID
                ? await setOrganizationMemberProfileAction({
                    orgId,
                    userId: row.userId,
                    permissionProfileId: nextProfileId,
                  })
                : await setOrganizationMemberSeatAction({
                    orgId,
                    userId: row.userId,
                    assign: true,
                    permissionProfileId: nextProfileId,
                  });
            if (!result.ok) {
              setError(mutationErrorLabel(result.error));
              return;
            }
            router.refresh();
          });
        }}
      >
        {currentProfileId === "" ? <option value="">—</option> : null}
        {profiles.map((profile) => {
          const isGuest = profile.id === GUEST_PROFILE_ID;
          // Without a seat, non-Guest profiles need a free seat to assign.
          const needsUnavailableSeat =
            !hasSeat && !isGuest && availableSeats < 1;
          // Owners keep admin access — Guest is never assignable to them.
          const guestOnOwner = isOwner && isGuest;
          return (
            <option
              key={profile.id}
              value={profile.id}
              disabled={needsUnavailableSeat || guestOnOwner}
            >
              {profile.name}
            </option>
          );
        })}
      </select>
      {!hasSeat ? (
        <span className="text-[length:var(--text-2xs)] text-[var(--fg-4)]">
          Selecting a profile assigns a seat
        </span>
      ) : null}
      {error ? (
        <span className="text-[length:var(--text-2xs)] text-[var(--danger)]">
          {error}
        </span>
      ) : null}
    </div>
  );
}

function MemberSeatCell({
  row,
  orgId,
  availableSeats,
}: {
  row: AdminOrgPeopleMemberRow;
  orgId: string;
  availableSeats: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  const [error, setError] = React.useState<string | null>(null);

  const hasSeat = row.seatStatus === "assigned";
  const blocked = !hasSeat && availableSeats < 1;
  // Owners always keep their seat — revoking would demote them to Guest.
  const ownerLocked = row.role === "owner" && hasSeat;

  return (
    <div className="flex flex-col gap-1">
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          className="size-4 accent-[var(--accent)]"
          checked={hasSeat}
          disabled={pending || blocked || ownerLocked}
          aria-label={`Seat for ${row.displayName}`}
          title={
            ownerLocked
              ? "Owners keep their seat"
              : blocked
                ? "No seats available"
                : "Assign or revoke seat"
          }
          onChange={(event) => {
            const assign = event.target.checked;
            setError(null);
            startTransition(async () => {
              const result = await setOrganizationMemberSeatAction({
                orgId,
                userId: row.userId,
                assign,
                permissionProfileId:
                  assign &&
                  row.permissionProfileId &&
                  row.permissionProfileId !== GUEST_PROFILE_ID
                    ? row.permissionProfileId
                    : undefined,
              });
              if (!result.ok) {
                setError(mutationErrorLabel(result.error));
                return;
              }
              router.refresh();
            });
          }}
        />
        <span className="text-[length:var(--text-xs)] text-[var(--fg-2)]">
          {seatLabel(row)}
        </span>
      </label>
      {error ? (
        <span className="text-[length:var(--text-2xs)] text-[var(--danger)]">
          {error}
        </span>
      ) : null}
    </div>
  );
}

function matchesSearch(row: AdminOrgPeopleRow, query: string): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return true;
  const email = row.email ?? "";
  const username = row.kind === "member" ? (row.username ?? "") : "";
  const role = row.kind === "member" ? row.role : "invite";
  return (
    row.displayName.toLowerCase().includes(normalized) ||
    email.toLowerCase().includes(normalized) ||
    username.toLowerCase().includes(normalized) ||
    role.toLowerCase().includes(normalized) ||
    row.permissionProfileName.toLowerCase().includes(normalized)
  );
}

export function OrganizationPeoplePanel({
  rows,
  organizationId,
  availableSeats,
  profiles,
}: {
  rows: AdminOrgPeopleRow[];
  organizationId: string;
  availableSeats: number;
  profiles: AdminAssignableProfile[];
}) {
  const [search, setSearch] = React.useState("");

  const filtered = React.useMemo(
    () => rows.filter((row) => matchesSearch(row, search)),
    [rows, search],
  );

  const memberCount = rows.filter((r) => r.kind === "member").length;
  const inviteCount = rows.filter((r) => r.kind === "invite").length;

  return (
    <section className="platform-admin-section" aria-labelledby="org-people-heading">
      <div className="mb-[length:var(--space-3)] flex flex-wrap items-end justify-between gap-[length:var(--space-3)]">
        <div>
          <h2
            id="org-people-heading"
            className="text-[length:var(--text-lg)] font-semibold tracking-[var(--tracking-snug)] text-[var(--fg-1)]"
          >
            People
          </h2>
          <p className="mt-1 text-[length:var(--text-sm)] text-[var(--fg-3)]">
            {memberCount} member{memberCount === 1 ? "" : "s"}
            {inviteCount > 0
              ? ` · ${inviteCount} invite${inviteCount === 1 ? "" : "s"}`
              : ""}
            {search.trim() && filtered.length !== rows.length
              ? ` · showing ${filtered.length}`
              : ""}
          </p>
        </div>
        <div className="relative w-full min-w-[12rem] sm:w-[16rem]">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--fg-4)]"
            aria-hidden
          />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search people…"
            className="h-9 bg-[var(--surface-2)] pl-9"
            aria-label="Search people"
          />
        </div>
      </div>

      <Table className={cn(ADMIN_TABLE_FRAME)}>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Name</TableHead>
            <TableHead>Email</TableHead>
            <TableHead className="w-[100px]">Role</TableHead>
            <TableHead>Profile</TableHead>
            <TableHead className="w-[120px]">Seat</TableHead>
            <TableHead className="w-[100px]">Access</TableHead>
            <TableHead className="w-[160px]">Joined</TableHead>
            <TableHead className="w-[160px]">Last sign-in</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {filtered.length === 0 ? (
            <TableRow>
              <TableCell colSpan={8} className="text-[var(--fg-3)]">
                {rows.length === 0 ? "No members yet." : "No people match this search."}
              </TableCell>
            </TableRow>
          ) : (
            filtered.map((row) =>
              row.kind === "member" ? (
                <TableRow key={`member-${row.userId}`}>
                  <TableCell className="font-medium text-[var(--fg-1)]">
                    {row.displayName}
                    {row.username ? (
                      <span className="mt-0.5 block font-mono text-[length:var(--text-2xs)] text-[var(--fg-4)]">
                        @{row.username}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell className="max-w-[14rem] truncate text-[var(--fg-2)]">
                    {row.email ?? "—"}
                  </TableCell>
                  <TableCell className="font-mono text-[length:var(--text-xs)] uppercase text-[var(--fg-2)]">
                    {row.role}
                  </TableCell>
                  <TableCell>
                    <MemberProfileSelect
                      row={row}
                      orgId={organizationId}
                      profiles={profiles}
                      availableSeats={availableSeats}
                    />
                  </TableCell>
                  <TableCell>
                    <MemberSeatCell
                      row={row}
                      orgId={organizationId}
                      availableSeats={availableSeats}
                    />
                  </TableCell>
                  <TableCell className="text-[length:var(--text-xs)] capitalize text-[var(--fg-2)]">
                    {row.accessStatus}
                  </TableCell>
                  <TableCell className="font-mono text-[length:var(--text-xs)] tabular-nums text-[var(--fg-3)]">
                    {formatDateTime(row.createdAt)}
                  </TableCell>
                  <TableCell className="font-mono text-[length:var(--text-xs)] tabular-nums text-[var(--fg-3)]">
                    {formatDateTime(row.lastSignInAt)}
                  </TableCell>
                </TableRow>
              ) : (
                <TableRow key={`invite-${row.inviteId}`}>
                  <TableCell className="font-medium text-[var(--fg-1)]">
                    {row.displayName}
                    <span className="mt-0.5 block text-[length:var(--text-2xs)] uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-4)]">
                      Pending invite
                    </span>
                  </TableCell>
                  <TableCell className="max-w-[14rem] truncate text-[var(--fg-2)]">
                    {row.email}
                  </TableCell>
                  <TableCell className="font-mono text-[length:var(--text-xs)] text-[var(--fg-4)]">
                    —
                  </TableCell>
                  <TableCell className="text-[var(--fg-2)]">{row.permissionProfileName}</TableCell>
                  <TableCell className="text-[length:var(--text-xs)] text-[var(--fg-2)]">
                    {seatLabel(row)}
                  </TableCell>
                  <TableCell className="text-[length:var(--text-xs)] capitalize text-[var(--fg-2)]">
                    {row.inviteStatus}
                  </TableCell>
                  <TableCell className="font-mono text-[length:var(--text-xs)] tabular-nums text-[var(--fg-3)]">
                    {formatDateTime(row.createdAt)}
                  </TableCell>
                  <TableCell className="font-mono text-[length:var(--text-xs)] tabular-nums text-[var(--fg-4)]">
                    —
                  </TableCell>
                </TableRow>
              ),
            )
          )}
        </TableBody>
      </Table>
    </section>
  );
}
