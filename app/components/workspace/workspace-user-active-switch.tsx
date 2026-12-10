"use client";

import * as React from "react";

import { setWorkspaceMemberStatusAction } from "@/app/[locale]/dashboard/(configure)/members/actions";
import { Switch } from "@/components/ui/switch";

type WorkspaceUserActiveSwitchProps = {
  userId: string;
  checked: boolean;
  disabled?: boolean;
  disabledReason?: string;
};

export function WorkspaceUserActiveSwitch({
  userId,
  checked,
  disabled = false,
  disabledReason,
}: WorkspaceUserActiveSwitchProps) {
  const [pending, startTransition] = React.useTransition();

  return (
    <Switch
      checked={checked}
      disabled={pending || disabled}
      title={disabled ? disabledReason : undefined}
      onCheckedChange={(next) => {
        startTransition(async () => {
          await setWorkspaceMemberStatusAction(userId, next ? "active" : "inactive");
        });
      }}
      className="focus-visible:shadow-[var(--shadow-focus)] data-[state=checked]:bg-[var(--accent)]"
    />
  );
}

export { WorkspaceUserActiveSwitch as WorkspaceMemberActiveSwitch };
