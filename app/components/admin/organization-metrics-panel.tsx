import Link from "next/link";
import type { ReactNode } from "react";

import {
  formatBytes,
  formatTokenCount,
  type OrganizationDetailMetrics,
} from "@/lib/admin/organization-metrics";
import { formatUsdEstimate } from "@/lib/ai/pilot-model-pricing";
import { cn } from "@/lib/utils";

function MetricCard({
  label,
  value,
  hint,
  className,
}: {
  label: string;
  value: string;
  hint?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-4)]",
        className,
      )}
    >
      <p className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
        {label}
      </p>
      <p className="mt-[length:var(--space-2)] font-mono text-[length:var(--text-lg)] font-semibold tabular-nums text-[var(--fg-1)]">
        {value}
      </p>
      {hint ? (
        <p className="mt-[length:var(--space-2)] line-clamp-3 text-[length:var(--text-2xs)] leading-snug text-[var(--fg-3)]">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="platform-admin-section">
      <div className="mb-[length:var(--space-5)]">
        <h2 className="text-[length:var(--text-lg)] font-semibold tracking-[var(--tracking-snug)] text-[var(--fg-1)]">
          {title}
        </h2>
        {description ? (
          <p className="mt-[length:var(--space-2)] max-w-[60ch] text-[length:var(--text-sm)] text-[var(--fg-3)]">
            {description}
          </p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function IdentityRow({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex justify-between gap-[length:var(--space-4)] border-b border-[var(--border-1)] py-[length:var(--space-2)] last:border-b-0">
      <dt className="shrink-0 text-[length:var(--text-xs)] text-[var(--fg-3)]">{label}</dt>
      <dd className="max-w-[70%] break-all text-right text-[length:var(--text-xs)] text-[var(--fg-1)]">
        {children}
      </dd>
    </div>
  );
}

export function OrganizationWorkspaceIdentityCard({
  metrics,
  owner,
  billingLegalName,
  billingEmail,
  className,
}: {
  metrics: Pick<
    OrganizationDetailMetrics,
    "id" | "workspaceSlug" | "createdAt" | "isActive" | "name"
  >;
  owner?: { displayName: string; email: string | null } | null;
  billingLegalName?: string | null;
  billingEmail?: string | null;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-6)]",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-[length:var(--space-2)]">
        <h2 className="text-[length:var(--text-md)] font-semibold text-[var(--fg-1)]">
          Workspace identity
        </h2>
        <span
          className={cn(
            "rounded-[length:var(--radius-xs)] px-[length:var(--space-2)] py-px font-mono text-[length:var(--text-2xs)] uppercase",
            metrics.isActive
              ? "bg-[color-mix(in_oklch,var(--success)_14%,transparent)] text-[var(--success)]"
              : "bg-[color-mix(in_oklch,var(--danger)_12%,transparent)] text-[var(--danger)]",
          )}
        >
          {metrics.isActive ? "Active" : "Frozen"}
        </span>
      </div>
      <dl className="mt-[length:var(--space-4)]">
        <IdentityRow label="Join code">
          <span className="font-mono">{metrics.workspaceSlug}</span>
        </IdentityRow>
        <IdentityRow label="Created">
          <span className="font-mono tabular-nums">
            {metrics.createdAt
              ? new Date(metrics.createdAt).toLocaleString("en-GB", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })
              : "—"}
          </span>
        </IdentityRow>
        <IdentityRow label="Owner">
          {owner ? (
            <>
              <span className="block">{owner.displayName}</span>
              {owner.email ? (
                <span className="mt-0.5 block font-mono text-[length:var(--text-2xs)] text-[var(--fg-3)]">
                  {owner.email}
                </span>
              ) : null}
            </>
          ) : (
            "—"
          )}
        </IdentityRow>
        {(billingLegalName || billingEmail) && (
          <>
            <IdentityRow label="Billing legal name">{billingLegalName ?? "—"}</IdentityRow>
            <IdentityRow label="Billing email">
              <span className="font-mono">{billingEmail ?? "—"}</span>
            </IdentityRow>
          </>
        )}
        <IdentityRow label="Organization ID">
          <span className="font-mono text-[length:var(--text-2xs)] text-[var(--fg-2)]">
            {metrics.id}
          </span>
        </IdentityRow>
      </dl>
    </div>
  );
}

export function OrganizationWorkspaceDetailsPanel({
  metrics,
}: {
  metrics: OrganizationDetailMetrics;
}) {
  const todayTotal =
    metrics.usage.today.inputTokens + metrics.usage.today.outputTokens;
  const last7Total =
    metrics.usage.last7Days.inputTokens + metrics.usage.last7Days.outputTokens;
  const budget = metrics.aiDailyTokenBudget;
  const budgetPct =
    budget != null && budget > 0 ? Math.min(100, Math.round((todayTotal / budget) * 100)) : null;

  const callSiteEntries = Object.entries(metrics.usage.callSitesToday).sort(
    (a, b) => b[1] - a[1],
  );
  const presetTierEntries = Object.entries(metrics.usage.presetTierLast30Days).sort(
    (a, b) => b[1] - a[1],
  );

  const presetLabel = metrics.aiQualityPreset
    ? `${metrics.aiQualityPreset.charAt(0).toUpperCase()}${metrics.aiQualityPreset.slice(1)}${
        metrics.aiQualityPresetSource === "platform" ? " (platform default)" : " (override)"
      }`
    : null;

  return (
    <div className="flex flex-col gap-[length:var(--space-10)]">
      <div className="flex flex-wrap items-center gap-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
        <Link
          href="/admin/organizations"
          className="text-[var(--fg-2)] underline underline-offset-2 hover:text-[var(--fg-1)]"
        >
          All workspaces
        </Link>
        <span aria-hidden>/</span>
        <span className="font-medium text-[var(--fg-1)]">{metrics.name}</span>
        <span
          className={cn(
            "rounded-[length:var(--radius-xs)] px-[length:var(--space-2)] py-px font-mono text-[length:var(--text-2xs)] uppercase",
            metrics.isActive
              ? "bg-[color-mix(in_oklch,var(--success)_14%,transparent)] text-[var(--success)]"
              : "bg-[color-mix(in_oklch,var(--danger)_12%,transparent)] text-[var(--danger)]",
          )}
        >
          {metrics.isActive ? "Active" : "Frozen"}
        </span>
      </div>

      <Section
        title="People"
        description="Membership and access signals for capacity planning."
      >
        <div className="grid gap-[length:var(--space-4)] sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard label="Members" value={String(metrics.scale.memberCount)} />
          <MetricCard
            label="Pending invites"
            value={String(metrics.scale.pendingInvites)}
          />
          <MetricCard
            label="Join requests"
            value={String(metrics.scale.pendingJoinRequests)}
          />
          <MetricCard
            label="API keys (active)"
            value={`${metrics.scale.activeApiKeyCount} / ${metrics.scale.apiKeyCount}`}
          />
        </div>
      </Section>

      <Section
        title="AI usage"
        description="Token totals from Pilot turns (UTC day buckets). Estimated cost uses the workspace Pilot model and published list prices — not your actual invoice."
      >
        <div className="grid min-w-0 grid-cols-5 gap-[length:var(--space-3)]">
          <MetricCard
            className="min-w-0"
            label="Today (tokens)"
            value={formatTokenCount(todayTotal)}
            hint={`In ${formatTokenCount(metrics.usage.today.inputTokens)} · out ${formatTokenCount(metrics.usage.today.outputTokens)} · ${metrics.usage.today.modelCalls} calls`}
          />
          <MetricCard
            className="min-w-0"
            label="Est. cost today"
            value={formatUsdEstimate(metrics.usage.costEstimateToday.usd)}
            hint={
              metrics.gatewayEnabled && presetLabel
                ? `Preset ${presetLabel} · each model at its own list price`
                : metrics.usage.pricingRatesLabel
                  ? `${metrics.aiModel} · ${metrics.usage.pricingRatesLabel}`
                  : `No list price for ${metrics.aiModel}`
            }
          />
          <MetricCard
            className="min-w-0"
            label="Last 7 days"
            value={formatTokenCount(last7Total)}
            hint={`${metrics.usage.last7Days.modelCalls} calls · est. ${formatUsdEstimate(metrics.usage.costEstimateLast7Days.usd)}`}
          />
          <MetricCard
            className="min-w-0"
            label="Last 30 days"
            value={formatTokenCount(
              metrics.usage.last30Days.inputTokens + metrics.usage.last30Days.outputTokens,
            )}
            hint={`${metrics.usage.last30Days.modelCalls} calls · est. ${formatUsdEstimate(metrics.usage.costEstimateLast30Days.usd)}`}
          />
          <MetricCard
            className="min-w-0"
            label="Daily budget"
            value={budget != null ? formatTokenCount(budget) : "Unlimited"}
            hint={
              budgetPct != null ? `${budgetPct}% used today` : "No daily cap configured"
            }
          />
        </div>
        <div className="mt-[length:var(--space-5)] rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-5)]">
          <p className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
            Spend by model
          </p>
          {metrics.usage.modelBreakdown.length === 0 ? (
            <p className="mt-[length:var(--space-4)] text-[length:var(--text-sm)] text-[var(--fg-4)]">
              No AI usage recorded in the last 30 days.
            </p>
          ) : (
            <table className="mt-[length:var(--space-4)] w-full text-[length:var(--text-sm)]">
              <thead>
                <tr className="text-left text-[length:var(--text-2xs)] uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
                  <th className="pb-[length:var(--space-2)] font-semibold">Model</th>
                  <th className="pb-[length:var(--space-2)] text-right font-semibold">Calls (30d)</th>
                  <th className="pb-[length:var(--space-2)] text-right font-semibold">Tokens (30d)</th>
                  <th className="pb-[length:var(--space-2)] text-right font-semibold">Est. today</th>
                  <th className="pb-[length:var(--space-2)] text-right font-semibold">Est. 7d</th>
                  <th className="pb-[length:var(--space-2)] text-right font-semibold">Est. 30d</th>
                </tr>
              </thead>
              <tbody>
                {metrics.usage.modelBreakdown.map((row) => (
                  <tr key={row.modelId} className="border-t border-[var(--border-1)]">
                    <td className="py-[length:var(--space-2)]">
                      <span className="font-mono text-[length:var(--text-xs)] text-[var(--fg-1)]">
                        {row.modelId === "unknown" ? row.modelLabel : row.modelId}
                      </span>
                    </td>
                    <td className="py-[length:var(--space-2)] text-right font-mono tabular-nums text-[var(--fg-2)]">
                      {row.last30Days.modelCalls}
                    </td>
                    <td className="py-[length:var(--space-2)] text-right font-mono tabular-nums text-[var(--fg-2)]">
                      {formatTokenCount(row.last30Days.inputTokens + row.last30Days.outputTokens)}
                    </td>
                    <td className="py-[length:var(--space-2)] text-right font-mono tabular-nums text-[var(--fg-1)]">
                      {row.unpriced ? "—" : formatUsdEstimate(row.today.usd)}
                    </td>
                    <td className="py-[length:var(--space-2)] text-right font-mono tabular-nums text-[var(--fg-1)]">
                      {row.unpriced ? "—" : formatUsdEstimate(row.last7Days.usd)}
                    </td>
                    <td className="py-[length:var(--space-2)] text-right font-mono tabular-nums text-[var(--fg-1)]">
                      {row.unpriced ? "—" : formatUsdEstimate(row.last30Days.usd)}
                    </td>
                  </tr>
                ))}
                <tr className="border-t border-[var(--border-1)] font-semibold">
                  <td className="py-[length:var(--space-2)] text-[var(--fg-1)]">Total</td>
                  <td className="py-[length:var(--space-2)] text-right font-mono tabular-nums text-[var(--fg-1)]">
                    {metrics.usage.last30Days.modelCalls}
                  </td>
                  <td className="py-[length:var(--space-2)] text-right font-mono tabular-nums text-[var(--fg-1)]">
                    {formatTokenCount(
                      metrics.usage.last30Days.inputTokens + metrics.usage.last30Days.outputTokens,
                    )}
                  </td>
                  <td className="py-[length:var(--space-2)] text-right font-mono tabular-nums text-[var(--fg-1)]">
                    {formatUsdEstimate(metrics.usage.costEstimateToday.usd)}
                  </td>
                  <td className="py-[length:var(--space-2)] text-right font-mono tabular-nums text-[var(--fg-1)]">
                    {formatUsdEstimate(metrics.usage.costEstimateLast7Days.usd)}
                  </td>
                  <td className="py-[length:var(--space-2)] text-right font-mono tabular-nums text-[var(--fg-1)]">
                    {formatUsdEstimate(metrics.usage.costEstimateLast30Days.usd)}
                  </td>
                </tr>
              </tbody>
            </table>
          )}
        </div>
        <div className="mt-[length:var(--space-5)] grid gap-[length:var(--space-4)] lg:grid-cols-2">
          <div className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-5)]">
            <p className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
              Model routing
            </p>
            <dl className="mt-[length:var(--space-4)] grid gap-[length:var(--space-3)] text-[length:var(--text-sm)]">
              {metrics.gatewayEnabled && presetLabel ? (
                <div className="flex justify-between gap-[length:var(--space-4)]">
                  <dt className="text-[var(--fg-3)]">Quality preset</dt>
                  <dd className="font-mono text-[var(--fg-1)]">{presetLabel}</dd>
                </div>
              ) : (
                <>
                  <div className="flex justify-between gap-[length:var(--space-4)]">
                    <dt className="text-[var(--fg-3)]">Pilot model</dt>
                    <dd className="font-mono text-[var(--fg-1)]">{metrics.aiModel}</dd>
                  </div>
                  <div className="flex justify-between gap-[length:var(--space-4)]">
                    <dt className="text-[var(--fg-3)]">Provider</dt>
                    <dd className="font-mono text-[var(--fg-1)]">{metrics.aiProvider}</dd>
                  </div>
                  <div className="flex justify-between gap-[length:var(--space-4)]">
                    <dt className="text-[var(--fg-3)]">List price ({metrics.usage.pricingAsOf})</dt>
                    <dd className="text-right font-mono text-[length:var(--text-xs)] leading-snug text-[var(--fg-1)]">
                      {metrics.usage.pricingRatesLabel ?? "—"}
                    </dd>
                  </div>
                </>
              )}
              <div className="flex justify-between gap-[length:var(--space-4)]">
                <dt className="text-[var(--fg-3)]">Schema cache version</dt>
                <dd className="font-mono tabular-nums text-[var(--fg-1)]">
                  {metrics.schemaVersion}
                </dd>
              </div>
            </dl>
            <p className="mt-[length:var(--space-4)] text-[length:var(--text-xs)] leading-snug text-[var(--fg-4)]">
              {metrics.usage.costEstimateToday.disclaimer}
            </p>
          </div>
          <div className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-5)]">
            <p className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
              Routing by preset · tier (30d)
            </p>
            {presetTierEntries.length === 0 ? (
              <p className="mt-[length:var(--space-4)] text-[length:var(--text-sm)] text-[var(--fg-4)]">
                No preset-routed calls recorded yet.
              </p>
            ) : (
              <ul className="mt-[length:var(--space-4)] flex flex-col gap-[length:var(--space-2)]">
                {presetTierEntries.map(([key, count]) => (
                  <li
                    key={key}
                    className="flex justify-between gap-[length:var(--space-4)] font-mono text-[length:var(--text-sm)]"
                  >
                    <span className="text-[var(--fg-2)]">{key}</span>
                    <span className="tabular-nums text-[var(--fg-1)]">{count}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-[length:var(--space-5)] text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
              Calls today by site
            </p>
            {callSiteEntries.length === 0 ? (
              <p className="mt-[length:var(--space-4)] text-[length:var(--text-sm)] text-[var(--fg-4)]">
                No AI calls recorded yet today.
              </p>
            ) : (
              <ul className="mt-[length:var(--space-4)] flex flex-col gap-[length:var(--space-2)]">
                {callSiteEntries.map(([site, count]) => (
                  <li
                    key={site}
                    className="flex justify-between gap-[length:var(--space-4)] font-mono text-[length:var(--text-sm)]"
                  >
                    <span className="text-[var(--fg-2)]">{site}</span>
                    <span className="tabular-nums text-[var(--fg-1)]">{count}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Section>

      <Section
        title="Storage"
        description="Record attachments and branding assets in Supabase storage."
      >
        <div className="grid gap-[length:var(--space-4)] sm:grid-cols-2 lg:grid-cols-3">
          <MetricCard
            label="Attachments"
            value={String(metrics.storage.attachmentCount)}
            hint={formatBytes(metrics.storage.attachmentBytes)}
          />
          <MetricCard
            label="Attachment bytes"
            value={formatBytes(metrics.storage.attachmentBytes)}
          />
          <MetricCard
            label="Workspace avatar"
            value={metrics.storage.avatarConfigured ? "Yes" : "No"}
          />
        </div>
      </Section>

      <Section
        title="Workspace data"
        description="Schema complexity and Pilot activity — useful for estimating token load and DB growth."
      >
        <div className="grid gap-[length:var(--space-4)] sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard label="Object types" value={String(metrics.scale.objectSchemaCount)} />
          <MetricCard label="Fields (total)" value={String(metrics.scale.fieldCount)} />
          <MetricCard label="Records" value={String(metrics.scale.recordCount)} />
          <MetricCard
            label="Pilot threads"
            value={String(metrics.scale.pilotThreadCount)}
            hint={`${metrics.scale.pilotMessageCount} messages`}
          />
        </div>
      </Section>

      <Section title="Integrations" description="Connected services per workspace.">
        <div className="grid gap-[length:var(--space-4)] sm:grid-cols-2">
          <MetricCard
            label="Google Drive"
            value={metrics.scale.googleDriveConnected ? "Connected" : "Off"}
          />
          <MetricCard
            label="User calendars"
            value={String(metrics.scale.calendarConnections)}
            hint="Connected Google Calendar accounts"
          />
        </div>
      </Section>
    </div>
  );
}
