"use client";

import * as React from "react";
import Link from "next/link";
import { Search } from "lucide-react";

import {
  toggleOrgActive,
  updateOrgQualityPreset,
  updateOrgQualityPresetLock,
} from "@/app/[locale]/admin/organization-actions";
import {
  DeleteOrganizationDialog,
  type DeleteOrganizationDialogTarget,
} from "@/components/admin/delete-organization-dialog";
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
import { ADMIN_TABLE_FRAME } from "@/components/admin/admin-table-styles";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AI_QUALITY_PRESETS,
  getAiQualityPresetLabel,
  isAiQualityPreset,
  type AiQualityPreset,
} from "@/lib/ai/quality-presets";
import { formatUsdEstimate } from "@/lib/ai/pilot-model-pricing";
import {
  workspaceLifecycleLabel,
  type WorkspaceLifecycleStatus,
} from "@/lib/billing/organization-billing";
import type { AdminOrgListRow } from "@/lib/admin/organization-admin-list";
import { cn } from "@/lib/utils";

export type AdminOrgRow = AdminOrgListRow;

const ALL_FILTER = "all";

const LIFECYCLE_FILTER_OPTIONS: WorkspaceLifecycleStatus[] = [
  "never_subscribed",
  "platform_seats",
  "incomplete",
  "incomplete_expired",
  "trialing",
  "active",
  "past_due",
  "canceled",
  "unpaid",
  "paused",
];

function lifecycleBadgeClass(status: WorkspaceLifecycleStatus): string {
  switch (status) {
    case "active":
    case "trialing":
      return "bg-[color-mix(in_oklch,var(--success)_14%,transparent)] text-[var(--success)]";
    case "never_subscribed":
    case "incomplete":
    case "incomplete_expired":
      return "bg-[color-mix(in_oklch,var(--warning)_16%,transparent)] text-[var(--warning)]";
    case "past_due":
    case "unpaid":
    case "canceled":
      return "bg-[color-mix(in_oklch,var(--danger)_12%,transparent)] text-[var(--danger)]";
    case "platform_seats":
    case "paused":
    default:
      return "bg-[var(--surface-3)] text-[var(--fg-2)]";
  }
}

function orgMatchesSearch(org: AdminOrgRow, query: string): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return true;
  }
  const haystack = [
    org.name,
    org.owner?.displayName ?? "",
    org.owner?.email ?? "",
    org.id,
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(normalized);
}

export function OrganizationsTable({
  rows,
  platformPreset,
  gatewayEnabled,
}: {
  rows: AdminOrgRow[];
  /** Platform-wide default quality preset (inherited unless overridden). */
  platformPreset: AiQualityPreset;
  /** AI_GATEWAY_ENABLED — presets only take effect when the Gateway is on. */
  gatewayEnabled: boolean;
}) {
  const [deleteTarget, setDeleteTarget] =
    React.useState<DeleteOrganizationDialogTarget | null>(null);
  const [search, setSearch] = React.useState("");
  const [lifecycleFilter, setLifecycleFilter] = React.useState(ALL_FILTER);

  const filtered = React.useMemo(() => {
    return rows.filter((org) => {
      if (!orgMatchesSearch(org, search)) {
        return false;
      }
      if (lifecycleFilter !== ALL_FILTER && org.lifecycle !== lifecycleFilter) {
        return false;
      }
      return true;
    });
  }, [rows, search, lifecycleFilter]);

  const hasActiveFilters =
    search.trim().length > 0 || lifecycleFilter !== ALL_FILTER;

  return (
    <>
      <div className="mb-[length:var(--space-4)] flex flex-col gap-[length:var(--space-4)]">
        <div className="relative w-full max-w-xl">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--fg-4)]"
            aria-hidden
          />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search workspace, owner name, or email…"
            className="h-9 bg-[var(--surface-2)] pl-9"
            aria-label="Search workspaces"
          />
        </div>

        <div className="flex flex-wrap items-end gap-[length:var(--space-4)]">
          <div className="flex min-w-[12rem] flex-col gap-[length:var(--space-2)]">
            <label
              htmlFor="orgs-filter-lifecycle"
              className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
            >
              Subscription
            </label>
            <Select value={lifecycleFilter} onValueChange={setLifecycleFilter}>
              <SelectTrigger id="orgs-filter-lifecycle" size="sm" className="w-[14rem]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectItem value={ALL_FILTER}>All statuses</SelectItem>
                {LIFECYCLE_FILTER_OPTIONS.map((status) => (
                  <SelectItem key={status} value={status}>
                    {workspaceLifecycleLabel(status)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <p className="ml-auto text-[length:var(--text-sm)] text-[var(--fg-3)]">
            {filtered.length} workspace{filtered.length === 1 ? "" : "s"}
            {hasActiveFilters && filtered.length !== rows.length
              ? ` of ${rows.length}`
              : ""}
          </p>
        </div>
      </div>

      <Table className={cn(ADMIN_TABLE_FRAME)}>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Workspace</TableHead>
            <TableHead className="w-[140px]">Status</TableHead>
            <TableHead className="w-[100px] text-right">Seats</TableHead>
            <TableHead className="min-w-[260px]">
              <span className="block">AI quality preset</span>
              <span className="mt-0.5 block text-[length:var(--text-2xs)] font-normal normal-case tracking-normal text-[var(--fg-3)]">
                Auto-routes every AI task by difficulty — Cheapest, Balanced, or Best
                result. No pinned models.
              </span>
            </TableHead>
            <TableHead className="w-[110px] text-right">Spend (30d)</TableHead>
            <TableHead className="w-[100px] text-center">Active</TableHead>
            <TableHead className="w-[180px] font-mono text-[length:var(--text-xs)] tabular-nums">
              Created
            </TableHead>
            <TableHead className="w-[100px] text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {filtered.length === 0 ? (
            <TableRow>
              <TableCell colSpan={8} className="text-[var(--fg-3)]">
                No workspaces match these filters.
              </TableCell>
            </TableRow>
          ) : (
            filtered.map((org) => (
              <TableRow key={org.id}>
                <TableCell className="max-w-[min(28rem,40vw)]">
                  <Link
                    href={`/admin/organizations/${org.id}`}
                    className="block truncate font-medium text-[var(--fg-1)] underline-offset-2 hover:text-[var(--accent)] hover:underline"
                  >
                    {org.name}
                  </Link>
                  {org.owner ? (
                    <p className="mt-0.5 truncate text-[length:var(--text-xs)] text-[var(--fg-3)]">
                      {org.owner.displayName}
                      {org.owner.email ? (
                        <span className="text-[var(--fg-4)]"> · {org.owner.email}</span>
                      ) : null}
                    </p>
                  ) : (
                    <p className="mt-0.5 text-[length:var(--text-xs)] text-[var(--fg-4)]">
                      No owner
                    </p>
                  )}
                </TableCell>
                <TableCell>
                  <span
                    className={cn(
                      "inline-block rounded-[length:var(--radius-xs)] px-[length:var(--space-2)] py-px font-mono text-[length:var(--text-2xs)] uppercase",
                      lifecycleBadgeClass(org.lifecycle),
                    )}
                  >
                    {workspaceLifecycleLabel(org.lifecycle)}
                  </span>
                  {org.fromOwnerInvite ? (
                    <p className="mt-0.5 text-[length:var(--text-2xs)] text-[var(--fg-4)]">
                      Owner invite
                    </p>
                  ) : null}
                  {org.lifecycle === "trialing" && org.billingTrialEnd ? (
                    <p className="mt-0.5 font-mono text-[length:var(--text-2xs)] text-[var(--fg-4)] tabular-nums">
                      {org.trialType === "basic"
                        ? "Basic 7d"
                        : org.trialType === "extended"
                          ? "Extended 30d"
                          : "Trial"}{" "}
                      · ends{" "}
                      {new Date(org.billingTrialEnd).toLocaleDateString("en-GB", {
                        dateStyle: "medium",
                      })}
                    </p>
                  ) : null}
                  {org.trialSuspendedAt ? (
                    <p className="mt-0.5 font-mono text-[length:var(--text-2xs)] text-[var(--danger)] tabular-nums">
                      Suspended
                      {org.trialScheduledDeletionAt
                        ? ` · delete ${new Date(org.trialScheduledDeletionAt).toLocaleDateString("en-GB", { dateStyle: "medium" })}`
                        : ""}
                    </p>
                  ) : null}
                </TableCell>
                <TableCell className="text-right font-mono text-[length:var(--text-xs)] tabular-nums text-[var(--fg-1)]">
                  {org.seatConsumed}/{org.seatTotal}
                </TableCell>
                <TableCell>
                  <OrgQualityPresetSelect
                    orgId={org.id}
                    value={org.ai_quality_preset}
                    locked={org.ai_quality_preset_locked}
                    platformPreset={platformPreset}
                    gatewayEnabled={gatewayEnabled}
                  />
                </TableCell>
                <TableCell className="text-right font-mono text-[length:var(--text-xs)] tabular-nums text-[var(--fg-1)]">
                  {formatUsdEstimate(org.spend_30d_usd)}
                </TableCell>
                <TableCell className="text-center">
                  <div className="flex justify-center">
                    <OrgActiveSwitch orgId={org.id} checked={org.is_active} />
                  </div>
                </TableCell>
                <TableCell className="font-mono text-[length:var(--text-xs)] text-[var(--fg-3)] tabular-nums">
                  {org.created_at
                    ? new Date(org.created_at).toLocaleString("en-GB", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })
                    : "—"}
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-[var(--danger)] hover:bg-[color-mix(in_oklch,var(--danger)_12%,transparent)] hover:text-[var(--danger)]"
                    onClick={() => setDeleteTarget({ id: org.id, name: org.name })}
                  >
                    Delete
                  </Button>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      <DeleteOrganizationDialog
        target={deleteTarget}
        onClose={() => setDeleteTarget(null)}
      />
    </>
  );
}

const INHERIT_VALUE = "inherit";

function OrgQualityPresetSelect({
  orgId,
  value,
  locked,
  platformPreset,
  gatewayEnabled,
}: {
  orgId: string;
  value: string | null;
  /** Platform lock: workspace Setup cannot change the preset while true. */
  locked: boolean;
  platformPreset: AiQualityPreset;
  gatewayEnabled: boolean;
}) {
  const [pending, startTransition] = React.useTransition();
  const current = isAiQualityPreset(value ?? "") ? (value as AiQualityPreset) : null;

  const save = (next: string) => {
    const nextValue = next === INHERIT_VALUE ? null : next;
    if (nextValue === current) return;
    startTransition(async () => {
      if (locked && nextValue) {
        // While locked, the platform select still works — re-lock with the
        // new concrete value.
        await updateOrgQualityPresetLock(orgId, nextValue, true);
        return;
      }
      await updateOrgQualityPreset(orgId, nextValue);
    });
  };

  const toggleLock = (nextLocked: boolean) => {
    startTransition(async () => {
      // Locking always stores a concrete preset (never null + locked);
      // unlocking resets to inherit.
      await updateOrgQualityPresetLock(orgId, current ?? platformPreset, nextLocked);
    });
  };

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <Select value={current ?? INHERIT_VALUE} disabled={pending} onValueChange={save}>
          <SelectTrigger
            size="sm"
            className="w-[220px] border-[var(--border-1)] focus-visible:border-[var(--accent)]"
            aria-label="AI quality preset"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper">
            <SelectItem value={INHERIT_VALUE} disabled={locked}>
              Use platform default ({getAiQualityPresetLabel(platformPreset)})
            </SelectItem>
            {AI_QUALITY_PRESETS.map((preset) => (
              <SelectItem key={preset} value={preset}>
                {getAiQualityPresetLabel(preset)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <label className="flex items-center gap-1.5 text-[length:var(--text-2xs)] text-[var(--fg-3)]">
          <Switch
            checked={locked}
            disabled={pending}
            onCheckedChange={toggleLock}
            aria-label="Lock preset (workspace cannot change it)"
            className="scale-90 focus-visible:shadow-[var(--shadow-focus)] data-[state=checked]:bg-[var(--accent)]"
          />
          Lock
        </label>
      </div>
      {locked ? (
        <p className="text-[length:var(--text-2xs)] text-[var(--fg-3)]">
          Locked — workspace Setup shows this tier read-only.
        </p>
      ) : null}
      {!gatewayEnabled ? (
        <p className="text-[length:var(--text-2xs)] text-[var(--fg-3)]">
          AI Gateway is off — legacy pinned models are still in effect.
        </p>
      ) : null}
    </div>
  );
}

function OrgActiveSwitch({ orgId, checked }: { orgId: string; checked: boolean }) {
  const [pending, startTransition] = React.useTransition();

  return (
    <Switch
      checked={checked}
      disabled={pending}
      onCheckedChange={(next) => {
        startTransition(async () => {
          await toggleOrgActive(orgId, next);
        });
      }}
      className="focus-visible:shadow-[var(--shadow-focus)] data-[state=checked]:bg-[var(--accent)]"
    />
  );
}
