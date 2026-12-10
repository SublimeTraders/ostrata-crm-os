"use client";

import * as React from "react";

import { setPlatformSignupEnabled } from "@/app/[locale]/admin/account-actions";
import { Switch } from "@/components/ui/switch";

export function PlatformSignupSwitch({ checked }: { checked: boolean }) {
  const [pending, startTransition] = React.useTransition();

  return (
    <div className="flex items-center justify-between gap-[length:var(--space-6)] rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] px-[length:var(--space-6)] py-[length:var(--space-5)]">
      <div className="min-w-0">
        <p className="text-[length:var(--text-sm)] font-medium text-[var(--fg-1)]">
          New account creation
        </p>
        <p className="mt-[length:var(--space-1)] max-w-[52ch] text-[length:var(--text-xs)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
          Controls public signup on /register. Workspace invites and platform-provisioned
          workspaces are unaffected.
        </p>
      </div>
      <Switch
        checked={checked}
        disabled={pending}
        aria-label="Allow new account creation"
        onCheckedChange={(next) => {
          startTransition(async () => {
            await setPlatformSignupEnabled(next);
          });
        }}
        className="shrink-0 focus-visible:shadow-[var(--shadow-focus)] data-[state=checked]:bg-[var(--accent)]"
      />
    </div>
  );
}
