"use client";

import * as React from "react";

import {
  addOrganizationSeatsAction,
  removeOrganizationSeatAction,
  updateOrganizationSeatExpiryAction,
  type SeatExpiryMode,
} from "@/app/[locale]/admin/organization-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { OrganizationSeatRow } from "@/lib/workspace/seats";
import { SeatsProgressTrack } from "@/components/workspace/seats-usage-bar";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 7;

type SeatStatus = "assigned" | "unused" | "expired";

function isActive(expiresAt: string | null): boolean {
  if (expiresAt == null) return true;
  return new Date(expiresAt).getTime() > Date.now();
}

function seatStatus(seat: OrganizationSeatRow): SeatStatus {
  if (!isActive(seat.expiresAt)) return "expired";
  if (seat.assignedUserId) return "assigned";
  return "unused";
}

function formatExpiry(expiresAt: string | null): string {
  if (expiresAt == null) return "Never";
  return new Date(expiresAt).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function statusLabel(status: SeatStatus): string {
  switch (status) {
    case "assigned":
      return "Assigned";
    case "unused":
      return "Unused";
    case "expired":
      return "Expired";
  }
}

const selectClass =
  "h-8 w-full min-w-0 rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-2 text-[length:var(--text-xs)] text-[var(--fg-2)]";

export function OrganizationSeatsPanel({
  organizationId,
  total,
  consumed,
  available,
  seats,
  userLabels,
}: {
  organizationId: string;
  total: number;
  consumed: number;
  available: number;
  seats: OrganizationSeatRow[];
  userLabels: Record<string, string>;
}) {
  const unused = available;
  const consumedPct = total > 0 ? Math.min(100, (consumed / total) * 100) : 0;
  const unusedPct = total > 0 ? Math.min(100 - consumedPct, (unused / total) * 100) : 0;

  const [pending, startTransition] = React.useTransition();
  const [count, setCount] = React.useState("1");
  const [expiryMode, setExpiryMode] = React.useState<SeatExpiryMode>("never");
  const [dateValue, setDateValue] = React.useState("");
  const [message, setMessage] = React.useState<string | null>(null);
  const [editSeatId, setEditSeatId] = React.useState<string | null>(null);
  const [editMode, setEditMode] = React.useState<SeatExpiryMode>("never");
  const [editDate, setEditDate] = React.useState("");

  const [statusFilter, setStatusFilter] = React.useState<"all" | SeatStatus>("all");
  const [assignedFilter, setAssignedFilter] = React.useState("");
  const [expiresFilter, setExpiresFilter] = React.useState<"all" | "never" | "dated">("all");
  const [addedFilter, setAddedFilter] = React.useState("");
  const [byFilter, setByFilter] = React.useState("");
  const [page, setPage] = React.useState(1);

  const filteredSeats = React.useMemo(() => {
    const assignedQ = assignedFilter.trim().toLowerCase();
    const byQ = byFilter.trim().toLowerCase();
    const addedQ = addedFilter.trim().toLowerCase();

    return seats.filter((seat) => {
      const status = seatStatus(seat);
      if (statusFilter !== "all" && status !== statusFilter) return false;

      if (expiresFilter === "never" && seat.expiresAt != null) return false;
      if (expiresFilter === "dated" && seat.expiresAt == null) return false;

      if (assignedQ) {
        const label = seat.assignedUserId
          ? (userLabels[seat.assignedUserId] ?? seat.assignedUserId)
          : "";
        if (!label.toLowerCase().includes(assignedQ)) return false;
      }

      if (byQ) {
        const label = seat.createdBy
          ? (userLabels[seat.createdBy] ?? seat.createdBy)
          : "";
        if (!label.toLowerCase().includes(byQ)) return false;
      }

      if (addedQ) {
        const added = new Date(seat.createdAt)
          .toLocaleString("en-GB", {
            dateStyle: "medium",
            timeStyle: "short",
          })
          .toLowerCase();
        if (!added.includes(addedQ)) return false;
      }

      return true;
    });
  }, [
    seats,
    statusFilter,
    assignedFilter,
    expiresFilter,
    addedFilter,
    byFilter,
    userLabels,
  ]);

  const pageCount = Math.max(1, Math.ceil(filteredSeats.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageStart = (safePage - 1) * PAGE_SIZE;
  const pageSeats = filteredSeats.slice(pageStart, pageStart + PAGE_SIZE);

  React.useEffect(() => {
    setPage(1);
  }, [statusFilter, assignedFilter, expiresFilter, addedFilter, byFilter]);

  const addSeats = () => {
    startTransition(async () => {
      const n = Number(count);
      if (!Number.isInteger(n) || n < 1) {
        setMessage("Enter a positive seat count.");
        return;
      }
      const result = await addOrganizationSeatsAction(
        organizationId,
        n,
        expiryMode,
        expiryMode === "date" ? dateValue : undefined,
      );
      setMessage(
        result.ok
          ? `Added ${result.created} seat(s).`
          : result.error === "cannot_reduce_below_consumed"
            ? "Cannot reduce seats below consumed."
            : `Could not add seats (${result.error}).`,
      );
    });
  };

  const saveExpiry = (seatId: string) => {
    startTransition(async () => {
      const result = await updateOrganizationSeatExpiryAction(
        organizationId,
        seatId,
        editMode,
        editMode === "date" ? editDate : undefined,
      );
      setMessage(
        result.ok
          ? "Expiry updated."
          : result.error === "cannot_reduce_below_consumed"
            ? "Cannot set expiry: would drop total below consumed."
            : `Could not update expiry (${result.error}).`,
      );
      if (result.ok) setEditSeatId(null);
    });
  };

  const removeSeat = (seatId: string) => {
    startTransition(async () => {
      const result = await removeOrganizationSeatAction(organizationId, seatId);
      setMessage(
        result.ok
          ? "Seat removed."
          : result.error === "cannot_reduce_below_consumed"
            ? "Cannot remove an assigned seat. Revoke the assignment first."
            : `Could not remove seat (${result.error}).`,
      );
    });
  };

  return (
    <div className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-6)]">
      <h2 className="text-[length:var(--text-md)] font-semibold text-[var(--fg-1)]">
        Seats
      </h2>
      <p className="mt-[length:var(--space-2)] max-w-[56ch] text-[length:var(--text-sm)] text-[var(--fg-3)]">
        One user = one seat. Add seats with an optional expiry. When a seat expires, the
        assigned user becomes a guest. Unused seats can be removed.
      </p>

      <div className="mt-[length:var(--space-6)] grid gap-[length:var(--space-4)] sm:grid-cols-3">
        <div className="rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-[length:var(--space-4)] py-[length:var(--space-3)]">
          <p className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
            Total
          </p>
          <p className="mt-1 font-mono text-[length:var(--text-xl)] tabular-nums text-[var(--fg-1)]">
            {total}
          </p>
          <p className="mt-1 text-[length:var(--text-xs)] text-[var(--fg-4)]">
            Active seats in this workspace
          </p>
        </div>
        <div className="rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-[length:var(--space-4)] py-[length:var(--space-3)]">
          <p className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
            Consumed
          </p>
          <p className="mt-1 font-mono text-[length:var(--text-xl)] tabular-nums text-[var(--fg-1)]">
            {consumed}
            <span className="ml-2 text-[length:var(--text-sm)] text-[var(--fg-3)]">
              {total > 0 ? `${Math.round(consumedPct)}%` : "0%"}
            </span>
          </p>
          <p className="mt-1 text-[length:var(--text-xs)] text-[var(--fg-4)]">
            Assigned to members
          </p>
        </div>
        <div className="rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-[length:var(--space-4)] py-[length:var(--space-3)]">
          <p className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
            Unused
          </p>
          <p className="mt-1 font-mono text-[length:var(--text-xl)] tabular-nums text-[var(--fg-1)]">
            {unused}
            <span className="ml-2 text-[length:var(--text-sm)] text-[var(--fg-3)]">
              {total > 0 ? `${Math.round(unusedPct)}%` : "0%"}
            </span>
          </p>
          <p className="mt-1 text-[length:var(--text-xs)] text-[var(--fg-4)]">
            Ready to assign
          </p>
        </div>
      </div>

      <SeatsProgressTrack
        className="mt-[length:var(--space-4)]"
        consumed={consumed}
        total={total}
        label={`${consumed} consumed, ${unused} unused of ${total} seats`}
      />
      <div className="mt-[length:var(--space-2)] flex flex-wrap gap-[length:var(--space-4)] text-[length:var(--text-xs)] text-[var(--fg-3)]">
        <span className="inline-flex items-center gap-2">
          <span className="inline-block size-2 rounded-full bg-[var(--accent)]" aria-hidden />
          Consumed {consumed}
        </span>
        <span className="inline-flex items-center gap-2">
          <span
            className="inline-block size-2 rounded-full bg-[var(--surface-3)]"
            aria-hidden
          />
          Unused {unused}
        </span>
      </div>

      <div className="mt-[length:var(--space-8)] flex flex-wrap items-end gap-[length:var(--space-4)]">
        <div className="flex flex-col gap-[length:var(--space-2)]">
          <Label htmlFor="seat-count">Add seats</Label>
          <Input
            id="seat-count"
            type="number"
            min={1}
            max={500}
            value={count}
            onChange={(e) => setCount(e.target.value)}
            className="w-24 font-mono"
          />
        </div>
        <div className="flex flex-col gap-[length:var(--space-2)]">
          <Label htmlFor="seat-expiry">Expires</Label>
          <select
            id="seat-expiry"
            className="h-10 rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-3 text-[length:var(--text-sm)]"
            value={expiryMode}
            onChange={(e) => setExpiryMode(e.target.value as SeatExpiryMode)}
          >
            <option value="never">Never</option>
            <option value="30_days">30 days</option>
            <option value="date">Date</option>
          </select>
        </div>
        {expiryMode === "date" ? (
          <div className="flex flex-col gap-[length:var(--space-2)]">
            <Label htmlFor="seat-date">Expiry date</Label>
            <Input
              id="seat-date"
              type="datetime-local"
              value={dateValue}
              onChange={(e) => setDateValue(e.target.value)}
            />
          </div>
        ) : null}
        <Button type="button" disabled={pending} onClick={addSeats}>
          Add seats
        </Button>
      </div>

      {message ? (
        <p className="mt-[length:var(--space-4)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
          {message}
        </p>
      ) : null}

      <div className="mt-[length:var(--space-8)] overflow-x-auto">
        <table className="w-full min-w-[48rem] text-left text-[length:var(--text-sm)]">
          <thead>
            <tr className="border-b border-[var(--border-1)] text-[var(--fg-3)]">
              <th className="py-2 pr-4 font-medium">Status</th>
              <th className="py-2 pr-4 font-medium">Assigned</th>
              <th className="py-2 pr-4 font-medium">Expires</th>
              <th className="py-2 pr-4 font-medium">Added</th>
              <th className="py-2 pr-4 font-medium">By</th>
              <th className="py-2 font-medium">Actions</th>
            </tr>
            <tr className="border-b border-[var(--border-1)]">
              <th className="py-2 pr-4 font-normal">
                <select
                  className={selectClass}
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as "all" | SeatStatus)
                  }
                  aria-label="Filter by status"
                >
                  <option value="all">All</option>
                  <option value="assigned">Assigned</option>
                  <option value="unused">Unused</option>
                  <option value="expired">Expired</option>
                </select>
              </th>
              <th className="py-2 pr-4 font-normal">
                <Input
                  value={assignedFilter}
                  onChange={(e) => setAssignedFilter(e.target.value)}
                  placeholder="Filter…"
                  className="h-8 text-[length:var(--text-xs)]"
                  aria-label="Filter by assigned user"
                />
              </th>
              <th className="py-2 pr-4 font-normal">
                <select
                  className={selectClass}
                  value={expiresFilter}
                  onChange={(e) =>
                    setExpiresFilter(e.target.value as "all" | "never" | "dated")
                  }
                  aria-label="Filter by expiry"
                >
                  <option value="all">All</option>
                  <option value="never">Never</option>
                  <option value="dated">Has date</option>
                </select>
              </th>
              <th className="py-2 pr-4 font-normal">
                <Input
                  value={addedFilter}
                  onChange={(e) => setAddedFilter(e.target.value)}
                  placeholder="Filter…"
                  className="h-8 text-[length:var(--text-xs)]"
                  aria-label="Filter by added date"
                />
              </th>
              <th className="py-2 pr-4 font-normal">
                <Input
                  value={byFilter}
                  onChange={(e) => setByFilter(e.target.value)}
                  placeholder="Filter…"
                  className="h-8 text-[length:var(--text-xs)]"
                  aria-label="Filter by creator"
                />
              </th>
              <th className="py-2" />
            </tr>
          </thead>
          <tbody>
            {pageSeats.map((seat) => {
              const status = seatStatus(seat);
              const canRemove = status === "unused" || status === "expired";
              return (
                <tr key={seat.id} className="border-b border-[var(--border-1)]">
                  <td className="py-3 pr-4 text-[var(--fg-1)]">
                    <span
                      className={cn(
                        "inline-flex rounded-full px-2 py-0.5 text-[length:var(--text-2xs)] font-medium",
                        status === "assigned" &&
                          "bg-[color-mix(in_oklch,var(--fg-1)_12%,var(--surface-2))] text-[var(--fg-1)]",
                        status === "unused" &&
                          "bg-[var(--surface-3)] text-[var(--fg-2)]",
                        status === "expired" &&
                          "bg-[color-mix(in_oklch,var(--danger)_12%,var(--surface-2))] text-[var(--danger)]",
                      )}
                    >
                      {statusLabel(status)}
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-[var(--fg-2)]">
                    {seat.assignedUserId
                      ? (userLabels[seat.assignedUserId] ??
                        seat.assignedUserId.slice(0, 8))
                      : "—"}
                  </td>
                  <td className="py-3 pr-4 text-[var(--fg-2)]">
                    {editSeatId === seat.id ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          className="h-8 rounded border border-[var(--border-1)] bg-[var(--surface-2)] px-2 text-xs"
                          value={editMode}
                          onChange={(e) =>
                            setEditMode(e.target.value as SeatExpiryMode)
                          }
                        >
                          <option value="never">Never</option>
                          <option value="30_days">30 days</option>
                          <option value="date">Date</option>
                        </select>
                        {editMode === "date" ? (
                          <Input
                            type="datetime-local"
                            value={editDate}
                            onChange={(e) => setEditDate(e.target.value)}
                            className="h-8 w-auto"
                          />
                        ) : null}
                        <Button
                          type="button"
                          size="sm"
                          disabled={pending}
                          onClick={() => saveExpiry(seat.id)}
                        >
                          Save
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setEditSeatId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      formatExpiry(seat.expiresAt)
                    )}
                  </td>
                  <td className="py-3 pr-4 text-[var(--fg-3)]">
                    {new Date(seat.createdAt).toLocaleString("en-GB", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </td>
                  <td className="py-3 pr-4 text-[var(--fg-3)]">
                    {seat.createdBy
                      ? (userLabels[seat.createdBy] ?? seat.createdBy.slice(0, 8))
                      : "—"}
                  </td>
                  <td className="py-3">
                    {editSeatId === seat.id ? null : (
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditSeatId(seat.id);
                            setEditMode(seat.expiresAt ? "date" : "never");
                            setEditDate(
                              seat.expiresAt
                                ? new Date(seat.expiresAt).toISOString().slice(0, 16)
                                : "",
                            );
                          }}
                        >
                          Edit expiry
                        </Button>
                        {canRemove ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
                            disabled={pending}
                            onClick={() => removeSeat(seat.id)}
                          >
                            Remove
                          </Button>
                        ) : null}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {seats.length === 0 ? (
          <p className="mt-4 text-[length:var(--text-sm)] text-[var(--fg-3)]">
            No seats yet.
          </p>
        ) : filteredSeats.length === 0 ? (
          <p className="mt-4 text-[length:var(--text-sm)] text-[var(--fg-3)]">
            No seats match these filters.
          </p>
        ) : (
          <div className="mt-[length:var(--space-4)] flex flex-wrap items-center justify-between gap-[length:var(--space-3)]">
            <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
              Showing {pageStart + 1}–
              {Math.min(pageStart + PAGE_SIZE, filteredSeats.length)} of{" "}
              {filteredSeats.length}
              {filteredSeats.length !== seats.length
                ? ` (filtered from ${seats.length})`
                : ""}
            </p>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <span className="font-mono text-[length:var(--text-xs)] tabular-nums text-[var(--fg-2)]">
                {safePage} / {pageCount}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={safePage >= pageCount}
                onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
