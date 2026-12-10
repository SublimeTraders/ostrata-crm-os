"use client";

import * as React from "react";

import { updateOrganizationDailyTokenBudget } from "@/app/[locale]/admin/organization-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { OrganizationDetailMetrics } from "@/lib/admin/organization-metrics";

export function OrganizationAiLimitsForm({
  organizationId,
  metrics,
}: {
  organizationId: string;
  metrics: Pick<OrganizationDetailMetrics, "aiDailyTokenBudget">;
}) {
  const [pending, startTransition] = React.useTransition();
  const [budget, setBudget] = React.useState(
    metrics.aiDailyTokenBudget != null ? String(metrics.aiDailyTokenBudget) : "",
  );
  const [message, setMessage] = React.useState<string | null>(null);

  const save = () => {
    startTransition(async () => {
      const parsed = budget.trim() === "" ? null : Number(budget);
      if (parsed != null && (!Number.isFinite(parsed) || parsed <= 0)) {
        setMessage("Enter a positive number or leave empty for unlimited.");
        return;
      }
      const result = await updateOrganizationDailyTokenBudget(organizationId, parsed);
      setMessage(result.ok ? "Saved." : result.error ?? "Could not save.");
    });
  };

  return (
    <div className="h-full rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-6)]">
      <h2 className="text-[length:var(--text-md)] font-semibold text-[var(--fg-1)]">
        Daily AI token budget
      </h2>
      <p className="mt-[length:var(--space-2)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
        Cap input + output tokens per UTC day. Leave empty for unlimited.
      </p>
      <div className="mt-[length:var(--space-5)] flex max-w-sm flex-col gap-[length:var(--space-2)]">
        <Label htmlFor="ai-budget">Tokens per day (UTC)</Label>
        <Input
          id="ai-budget"
          type="number"
          min={0}
          placeholder="Unlimited"
          value={budget}
          onChange={(e) => setBudget(e.target.value)}
          className="font-mono tabular-nums"
        />
      </div>
      <div className="mt-[length:var(--space-5)] flex items-center gap-[length:var(--space-4)]">
        <Button type="button" disabled={pending} onClick={save}>
          Save budget
        </Button>
        {message ? (
          <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">{message}</p>
        ) : null}
      </div>
    </div>
  );
}
