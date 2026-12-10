"use client";

import { useTranslations } from "next-intl";

import { submitJoinWorkspaceRequest } from "@/app/[locale]/onboarding/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type JoinWorkspacePanelProps = {
  errorCode?: string;
  disabled?: boolean;
};

export function JoinWorkspacePanel({ errorCode, disabled }: JoinWorkspacePanelProps) {
  const t = useTranslations("onboarding");
  const errorMessage = errorCode
    ? t.has(`joinErrors.${errorCode}` as "joinErrors.invalid_slug")
      ? t(`joinErrors.${errorCode}` as "joinErrors.invalid_slug")
      : t("joinErrors.unknown")
    : null;

  return (
    <>
      <form action={submitJoinWorkspaceRequest} className="flex flex-col gap-[length:var(--space-5)]">
        {errorMessage ? (
          <div
            role="alert"
            className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--danger)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--danger)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-3)] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--danger)]"
          >
            {errorMessage}
          </div>
        ) : null}

        <div className="flex flex-col gap-[length:var(--space-2)]">
          <Label htmlFor="workspace-slug">{t("joinCodeLabel")}</Label>
          <Input
            id="workspace-slug"
            name="workspaceSlug"
            type="text"
            autoComplete="off"
            required
            disabled={disabled}
            placeholder={t("joinCodePlaceholder")}
            maxLength={18}
            className="h-10 font-mono text-[length:var(--text-md)]"
          />
        </div>

        <div className="flex flex-col gap-[length:var(--space-2)]">
          <Label htmlFor="join-message">
            {t("joinMessageLabel")}{" "}
            <span className="font-normal text-[var(--fg-4)]">({t("joinMessageOptional")})</span>
          </Label>
          <textarea
            id="join-message"
            name="message"
            disabled={disabled}
            maxLength={500}
            rows={3}
            placeholder={t("joinMessagePlaceholder")}
            className="min-h-[5rem] w-full resize-y rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-[length:var(--space-3)] py-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--fg-1)] placeholder:text-[var(--fg-4)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          />
        </div>

        <Button type="submit" variant="secondary" size="lg" className="h-10 w-full" disabled={disabled}>
          {t("joinSubmit")}
        </Button>
      </form>
    </>
  );
}
