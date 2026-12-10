"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSetupGuide } from "@/components/setup-guide/setup-guide-provider";
import type { MemberAiPreferences } from "@/lib/ai/user-context/build-user-context";

type Props = {
  initial: MemberAiPreferences;
  saveAction: (
    preferences: MemberAiPreferences,
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  resetAction: () => Promise<{ ok: true } | { ok: false; error: string }>;
};

export function PersonalAiPreferencesForm({
  initial,
  saveAction,
  resetAction,
}: Props) {
  const t = useTranslations("personalSettings.aiPreferences");
  const router = useRouter();
  const {
    tourActive,
    activeStep,
    setTourPhase,
    completeStepAndContinueTour,
    refreshLiveFacts,
  } = useSetupGuide();
  const guidePersonalAi = tourActive && activeStep?.id === "personal-ai";
  const [prefs, setPrefs] = useState<MemberAiPreferences>(initial);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="space-y-[length:var(--space-4)]"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const result = await saveAction({
            ...prefs,
            // Proactive nudges UI not shipped yet — keep preference off.
            proactiveEnabled: false,
          });
          setMessage(result.ok ? t("saved") : result.error);
          if (!result.ok) return;
          if (guidePersonalAi) {
            completeStepAndContinueTour("personal-ai");
            return;
          }
          refreshLiveFacts();
          router.refresh();
        });
      }}
    >
      <div
        className="space-y-2"
        data-setup-guide={guidePersonalAi ? "personal-ai--role" : undefined}
      >
        <Label htmlFor="job-role">{t("jobRole")}</Label>
        <Input
          id="job-role"
          value={prefs.jobRole ?? ""}
          onChange={(e) => {
            setPrefs((p) => ({ ...p, jobRole: e.target.value || null }));
            if (guidePersonalAi && e.target.value.trim()) {
              setTourPhase("address");
            }
          }}
          placeholder={t("jobRolePlaceholder")}
        />
      </div>
      <div
        className="space-y-2"
        data-setup-guide={guidePersonalAi ? "personal-ai--address" : undefined}
      >
        <Label htmlFor="address-as">{t("addressAs")}</Label>
        <Input
          id="address-as"
          value={prefs.addressAs ?? ""}
          onChange={(e) => {
            setPrefs((p) => ({ ...p, addressAs: e.target.value || null }));
            if (guidePersonalAi && e.target.value.trim()) {
              setTourPhase("tone");
            }
          }}
          placeholder={t("addressAsPlaceholder")}
        />
      </div>
      <div
        className="space-y-2"
        data-setup-guide={guidePersonalAi ? "personal-ai--tone" : undefined}
      >
        <Label htmlFor="tone">{t("tone")}</Label>
        <select
          id="tone"
          className="w-full rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-2)] px-3 py-2 text-[length:var(--text-sm)]"
          value={prefs.tone ?? ""}
          onChange={(e) => {
            setPrefs((p) => ({ ...p, tone: e.target.value || null }));
            if (guidePersonalAi) {
              setTourPhase("save");
            }
          }}
        >
          <option value="">{t("toneDefault")}</option>
          <option value="professional">{t("toneProfessional")}</option>
          <option value="concise">{t("toneConcise")}</option>
          <option value="friendly">{t("toneFriendly")}</option>
          <option value="formal">{t("toneFormal")}</option>
        </select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="reply-lang">{t("replyLanguage")}</Label>
        <select
          id="reply-lang"
          className="w-full rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-2)] px-3 py-2 text-[length:var(--text-sm)]"
          value={prefs.preferredReplyLanguage ?? "auto"}
          onChange={(e) =>
            setPrefs((p) => ({
              ...p,
              preferredReplyLanguage: e.target.value || "auto",
            }))
          }
        >
          <option value="auto">{t("replyAuto")}</option>
          <option value="en">{t("replyEn")}</option>
          <option value="fr">{t("replyFr")}</option>
        </select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="extra">{t("extraContext")}</Label>
        <textarea
          id="extra"
          rows={4}
          maxLength={1000}
          className="w-full rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-2)] px-3 py-2 text-[length:var(--text-sm)]"
          value={prefs.extraContext ?? ""}
          onChange={(e) =>
            setPrefs((p) => ({ ...p, extraContext: e.target.value || null }))
          }
          placeholder={t("extraPlaceholder")}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          disabled={pending}
          data-setup-guide={guidePersonalAi ? "personal-ai--save" : undefined}
        >
          {t("save")}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => {
            startTransition(async () => {
              const result = await resetAction();
              if (result.ok) {
                setPrefs({
                  jobRole: null,
                  addressAs: null,
                  tone: null,
                  preferredReplyLanguage: "auto",
                  extraContext: null,
                  proactiveEnabled: false,
                });
                setMessage(t("resetDone"));
                router.refresh();
              } else {
                setMessage(result.error);
              }
            });
          }}
        >
          {t("reset")}
        </Button>
      </div>
      {message ? (
        <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]" role="status">
          {message}
        </p>
      ) : null}
    </form>
  );
}
