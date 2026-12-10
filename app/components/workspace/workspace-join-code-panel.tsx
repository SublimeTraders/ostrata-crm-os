"use client";

import { useTranslations } from "next-intl";

import { CopyableValue } from "@/components/ui/copyable-value";
import { cn } from "@/lib/utils";

type WorkspaceJoinCodePanelProps = {
  workspaceCode: string;
  className?: string;
};

export function WorkspaceJoinCodePanel({
  workspaceCode,
  className,
}: WorkspaceJoinCodePanelProps) {
  const t = useTranslations("configure.settingsForm.joinCode");

  return (
    <aside
      className={cn(
        "w-full rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-5)] lg:max-w-[min(100%,22rem)] lg:shrink-0",
        className,
      )}
      aria-labelledby="workspace-join-heading"
    >
      <p
        id="workspace-join-heading"
        className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
      >
        {t("heading")}
      </p>
      <p className="mt-[length:var(--space-2)] text-[length:var(--text-xs)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
        {t("description")}
      </p>
      <div className="mt-[length:var(--space-4)]">
        <CopyableValue label={t("workspaceCodeLabel")} value={workspaceCode} />
      </div>
    </aside>
  );
}
