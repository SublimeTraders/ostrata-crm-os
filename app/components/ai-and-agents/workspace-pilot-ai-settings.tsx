"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useSetupGuide } from "@/components/setup-guide/setup-guide-provider";

type Props = {
  initialInstructions: string;
  saveAction: (instructions: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  revertAction: () => Promise<{ ok: true } | { ok: false; error: string }>;
};

/** Workspace instructions editor — one layer of the platform / workspace / personal prompt stack. */
export function WorkspacePilotAiSettings({
  initialInstructions,
  saveAction,
  revertAction,
}: Props) {
  const t = useTranslations("configure.pages.aiAndAgents.console.instructions");
  const router = useRouter();
  const {
    tourActive,
    activeStep,
    setTourPhase,
    completeStepAndContinueTour,
    refreshLiveFacts,
  } = useSetupGuide();
  const guideAi = tourActive && activeStep?.id === "workspace-ai";
  const [value, setValue] = useState(initialInstructions);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <section className="space-y-[length:var(--space-4)] rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-5)]">
      <div>
        <h2 className="text-[length:var(--text-lg)] font-semibold text-[var(--fg-1)]">
          {t("title")}
        </h2>
        <p className="mt-1 text-[length:var(--text-sm)] text-[var(--fg-3)]">
          {t("description")}
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="workspace-ai-instructions">{t("label")}</Label>
        <textarea
          id="workspace-ai-instructions"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            if (guideAi && e.target.value.trim()) {
              setTourPhase("save");
            }
          }}
          rows={8}
          placeholder={t("placeholder")}
          maxLength={8000}
          data-setup-guide={guideAi ? "workspace-ai--write" : undefined}
          className="w-full rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-2)] px-3 py-2 text-[length:var(--text-sm)] text-[var(--fg-1)]"
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          disabled={pending}
          data-setup-guide={guideAi ? "workspace-ai--save" : undefined}
          onClick={() => {
            startTransition(async () => {
              const result = await saveAction(value);
              setMessage(result.ok ? t("saved") : result.error);
              if (!result.ok) return;
              if (guideAi) {
                completeStepAndContinueTour("workspace-ai");
                return;
              }
              refreshLiveFacts();
              router.refresh();
            });
          }}
        >
          {t("save")}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => {
            startTransition(async () => {
              const result = await revertAction();
              if (result.ok) {
                setValue("");
                setMessage(t("reverted"));
                router.refresh();
              } else {
                setMessage(result.error);
              }
            });
          }}
        >
          {t("revert")}
        </Button>
      </div>
      {message ? (
        <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]" role="status">
          {message}
        </p>
      ) : null}
    </section>
  );
}
