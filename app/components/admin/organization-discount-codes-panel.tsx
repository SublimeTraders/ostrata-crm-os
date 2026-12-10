import {
  getCurrentSubscriptionDiscount,
  listOrganizationDiscountRedemptions,
} from "@/lib/billing/discount-codes";

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export async function OrganizationDiscountCodesPanel({
  organizationId,
  stripeSubscriptionId,
}: {
  organizationId: string;
  stripeSubscriptionId: string | null;
}) {
  const { createServiceRoleClient } = await import("@/lib/supabase/service-role");
  const service = createServiceRoleClient();
  const [history, current] = await Promise.all([
    listOrganizationDiscountRedemptions(service, organizationId),
    getCurrentSubscriptionDiscount(organizationId, stripeSubscriptionId),
  ]);

  const hasAnything = history.length > 0 || (current && (current.code || current.percentOff));

  return (
    <section
      className="platform-admin-section"
      aria-labelledby="org-discount-codes-heading"
    >
      <h2
        id="org-discount-codes-heading"
        className="text-[length:var(--text-lg)] font-semibold tracking-[var(--tracking-snug)] text-[var(--fg-1)]"
      >
        Discount codes
      </h2>

      {!hasAnything ? (
        <p className="mt-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
          No discount codes used on this workspace.
        </p>
      ) : (
        <div className="mt-[length:var(--space-4)] grid gap-[length:var(--space-4)] lg:grid-cols-2">
          <div className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] px-[length:var(--space-4)] py-[length:var(--space-3)]">
            <p className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
              Current discount
            </p>
            {current?.percentOff != null ? (
              <div className="mt-[length:var(--space-2)] space-y-1 text-[length:var(--text-sm)] text-[var(--fg-1)]">
                <p className="font-mono font-medium">
                  {current.code ?? "—"} · {current.percentOff}% off
                </p>
                {current.duration ? (
                  <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
                    Duration: {current.duration}
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="mt-[length:var(--space-2)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
                None active on the subscription.
              </p>
            )}
          </div>

          <div className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] px-[length:var(--space-4)] py-[length:var(--space-3)]">
            <p className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
              History
            </p>
            {history.length === 0 ? (
              <p className="mt-[length:var(--space-2)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
                No redemptions recorded yet.
              </p>
            ) : (
              <ul className="mt-[length:var(--space-2)] flex flex-col gap-[length:var(--space-2)]">
                {history.map((row) => (
                  <li
                    key={row.id}
                    className="flex flex-wrap items-baseline justify-between gap-2 text-[length:var(--text-sm)]"
                  >
                    <span className="font-mono font-medium text-[var(--fg-1)]">
                      {row.code} · {row.percentOff}%
                    </span>
                    <span className="font-mono text-[length:var(--text-xs)] text-[var(--fg-3)]">
                      {formatWhen(row.redeemedAt)} · {row.source}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
