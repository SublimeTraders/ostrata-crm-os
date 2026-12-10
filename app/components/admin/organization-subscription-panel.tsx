import type { ReactNode } from "react";

import {
  workspaceLifecycleLabel,
  type WorkspaceLifecycleStatus,
} from "@/lib/billing/organization-billing";
import type {
  AdminOrgOwnerIdentity,
  AdminOrgSubscriptionView,
} from "@/lib/admin/organization-admin-people";
import { cn } from "@/lib/utils";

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

function formatDateTime(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function provisioningLabel(view: AdminOrgSubscriptionView): string {
  if (view.provisioningSource === "owner_invite") {
    return "Platform owner invite";
  }
  if (view.provisioningSource === "self_serve") {
    return "Self-serve signup";
  }
  return "Unknown source";
}

function lifecycleHint(view: AdminOrgSubscriptionView): string {
  const fromInvite = view.provisioningSource === "owner_invite";

  switch (view.lifecycle) {
    case "never_subscribed":
      if (fromInvite) {
        return "Invite-provisioned workspace with no Stripe plan. Seat pool empty (expired or removed).";
      }
      return "Self-serve signup — Stripe checkout never completed.";
    case "platform_seats":
      if (fromInvite) {
        return "Invite-provisioned. Platform seats active; no Stripe subscription.";
      }
      return "Platform/legacy seats; no Stripe subscription.";
    case "incomplete":
      return "Stripe checkout started; subscription not complete.";
    case "incomplete_expired":
      return "Checkout expired before payment completed.";
    case "trialing":
      return "Trial subscription active.";
    case "active":
      return "Paid subscription active.";
    case "past_due":
      return "Payment failed — product access locked.";
    case "canceled":
      return "Subscription canceled; paid seats revoked.";
    case "unpaid":
      return "Subscription unpaid; paid seats revoked.";
    case "paused":
      return "Subscription paused in Stripe.";
  }
}

function GlanceCard({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "min-w-0 rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] px-[length:var(--space-4)] py-[length:var(--space-3)]",
        className,
      )}
    >
      <p className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
        {label}
      </p>
      <div className="mt-[length:var(--space-2)] text-[length:var(--text-sm)] text-[var(--fg-1)]">
        {children}
      </div>
    </div>
  );
}

function MetaLine({ label, value }: { label: string; value: string }) {
  return (
    <p className="text-[length:var(--text-xs)] leading-snug text-[var(--fg-2)]">
      <span className="text-[var(--fg-4)]">{label} </span>
      <span className="font-mono tabular-nums text-[var(--fg-1)]">{value}</span>
    </p>
  );
}

export function OrganizationSubscriptionPanel({
  view,
  owner,
  memberCount,
}: {
  view: AdminOrgSubscriptionView;
  owner: AdminOrgOwnerIdentity | null;
  memberCount: number;
}) {
  const { billing, lifecycle, ownerInvite } = view;
  const showStripeDetails =
    Boolean(billing.billingStatus) ||
    Boolean(billing.stripeCustomerId) ||
    Boolean(billing.stripeSubscriptionId) ||
    Boolean(billing.billingTrialEnd) ||
    Boolean(billing.billingPeriodEnd) ||
    billing.billingSeatQuantity != null;

  return (
    <section className="platform-admin-section" aria-labelledby="org-subscription-heading">
      <div className="flex flex-wrap items-center justify-between gap-[length:var(--space-3)]">
        <div className="flex min-w-0 flex-wrap items-center gap-x-[length:var(--space-3)] gap-y-1">
          <h2
            id="org-subscription-heading"
            className="text-[length:var(--text-lg)] font-semibold tracking-[var(--tracking-snug)] text-[var(--fg-1)]"
          >
            Overview
          </h2>
          <span
            className={cn(
              "inline-block rounded-[length:var(--radius-xs)] px-[length:var(--space-2)] py-px font-mono text-[length:var(--text-2xs)] uppercase",
              lifecycleBadgeClass(lifecycle),
            )}
          >
            {workspaceLifecycleLabel(lifecycle)}
          </span>
          <span className="font-mono text-[length:var(--text-2xs)] uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-4)]">
            {provisioningLabel(view)}
          </span>
        </div>
        <p className="max-w-[42ch] text-[length:var(--text-xs)] leading-snug text-[var(--fg-3)]">
          {lifecycleHint(view)}
        </p>
      </div>

      <div className="grid gap-[length:var(--space-3)] sm:grid-cols-2 xl:grid-cols-4">
        <GlanceCard label="Seats">
          <p className="font-mono text-[length:var(--text-lg)] font-semibold tabular-nums">
            {view.seatConsumed}
            <span className="text-[var(--fg-3)]"> / {view.seatTotal}</span>
          </p>
          <p className="mt-1 text-[length:var(--text-xs)] text-[var(--fg-3)]">
            {memberCount} member{memberCount === 1 ? "" : "s"}
            {billing.billingSeatQuantity != null
              ? ` · billed ${billing.billingSeatQuantity}`
              : ""}
            {billing.billingInterval ? ` · ${billing.billingInterval}` : ""}
          </p>
        </GlanceCard>

        <GlanceCard label="Owner">
          {owner ? (
            <>
              <p className="truncate font-medium">{owner.displayName}</p>
              {owner.email ? (
                <p className="mt-1 truncate font-mono text-[length:var(--text-xs)] text-[var(--fg-3)]">
                  {owner.email}
                </p>
              ) : null}
            </>
          ) : (
            <p className="text-[var(--fg-4)]">No owner member</p>
          )}
        </GlanceCard>

        <GlanceCard
          label={ownerInvite ? "Invite sent by" : "Provisioning"}
          className="sm:col-span-2 xl:col-span-2"
        >
          {ownerInvite ? (
            <div className="grid gap-[length:var(--space-3)] sm:grid-cols-2">
              <div className="min-w-0">
                <p className="truncate font-medium">{ownerInvite.invitedByDisplayName}</p>
                {ownerInvite.invitedByEmail ? (
                  <p className="mt-0.5 truncate font-mono text-[length:var(--text-xs)] text-[var(--fg-3)]">
                    {ownerInvite.invitedByEmail}
                  </p>
                ) : null}
                <div className="mt-[length:var(--space-2)] space-y-1">
                  <MetaLine label="Sent" value={formatDateTime(ownerInvite.sentAt)} />
                  <MetaLine
                    label="Seats granted"
                    value={String(ownerInvite.seatCount)}
                  />
                </div>
              </div>
              <div className="min-w-0 border-t border-[var(--border-1)] pt-[length:var(--space-3)] sm:border-t-0 sm:border-l sm:pt-0 sm:pl-[length:var(--space-3)]">
                <p className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-4)]">
                  Accepted by
                </p>
                <p className="mt-1 truncate font-medium">
                  {ownerInvite.recipientName || ownerInvite.email}
                </p>
                <p className="mt-0.5 truncate font-mono text-[length:var(--text-xs)] text-[var(--fg-3)]">
                  {ownerInvite.email}
                </p>
                <div className="mt-[length:var(--space-2)]">
                  <MetaLine
                    label="Accepted"
                    value={formatDateTime(ownerInvite.acceptedAt)}
                  />
                </div>
              </div>
            </div>
          ) : (
            <p className="text-[length:var(--text-sm)] text-[var(--fg-2)]">
              {provisioningLabel(view)}
              {billing.billingStatus
                ? ` · Stripe ${billing.billingStatus}`
                : " · no Stripe subscription"}
            </p>
          )}
        </GlanceCard>
      </div>

      {showStripeDetails ? (
        <div className="grid gap-[length:var(--space-3)] sm:grid-cols-2 lg:grid-cols-4">
          <GlanceCard label="Stripe status">
            <p className="font-mono text-[length:var(--text-xs)]">
              {billing.billingStatus ?? "null"}
            </p>
          </GlanceCard>
          <GlanceCard label="Trial / period end">
            <MetaLine label="Trial" value={formatDateTime(billing.billingTrialEnd)} />
            <MetaLine label="Period" value={formatDateTime(billing.billingPeriodEnd)} />
          </GlanceCard>
          <GlanceCard label="Stripe customer">
            <p className="break-all font-mono text-[length:var(--text-2xs)] text-[var(--fg-2)]">
              {billing.stripeCustomerId ?? "—"}
            </p>
          </GlanceCard>
          <GlanceCard label="Stripe subscription">
            <p className="break-all font-mono text-[length:var(--text-2xs)] text-[var(--fg-2)]">
              {billing.stripeSubscriptionId ?? "—"}
            </p>
          </GlanceCard>
        </div>
      ) : null}
    </section>
  );
}
