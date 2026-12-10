"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { ArrowLeft } from "lucide-react";

import { searchStandardViewRegistryCompaniesAction } from "@/app/[locale]/dashboard/views/standard-company-create-actions";
import { PilotCompanyCreateRegistryPick } from "@/components/operations/pilot-company-create-flow";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { PilotCompanyCreateFlowMatch } from "@/lib/operations/types";
import { cn } from "@/lib/utils";

type Mode = "standard" | "enriched";
type Step = "name" | "mode" | "registry_pick";

export function StandardViewCompanyCreateWizard({
  pending,
  embedded = false,
  onCancel,
  onCompleteStandard,
  onCompleteEnriched,
}: {
  pending?: boolean;
  /** When true, omit outer title (sidebar header already shows it). */
  embedded?: boolean;
  onCancel: () => void;
  onCompleteStandard: (companyName: string) => void;
  onCompleteEnriched: (companyName: string, siren: string) => void;
}) {
  const t = useTranslations("views.standard.companyCreate");
  const tOps = useTranslations("operations.companyCreateFlow");
  const [step, setStep] = useState<Step>("name");
  const [companyName, setCompanyName] = useState("");
  const [mode, setMode] = useState<Mode | null>(null);
  const [matches, setMatches] = useState<PilotCompanyCreateFlowMatch[]>([]);
  const [selectedSiren, setSelectedSiren] = useState<string | null>(null);
  const [emptyResults, setEmptyResults] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searching, startSearch] = useTransition();

  const busy = Boolean(pending) || searching;

  function goNameNext() {
    const name = companyName.trim();
    if (!name) {
      setError(t("nameRequired"));
      return;
    }
    setError(null);
    setMode(null);
    setMatches([]);
    setSelectedSiren(null);
    setEmptyResults(false);
    setStep("mode");
  }

  function goModeContinue() {
    if (!mode) return;
    const name = companyName.trim();
    if (!name) {
      setError(t("nameRequired"));
      setStep("name");
      return;
    }
    if (mode === "standard") {
      onCompleteStandard(name);
      return;
    }

    setError(null);
    setEmptyResults(false);
    startSearch(async () => {
      const result = await searchStandardViewRegistryCompaniesAction({ query: name });
      if (!result.ok) {
        if (result.empty) {
          setMatches([]);
          setEmptyResults(true);
          setStep("registry_pick");
          return;
        }
        setError(result.error);
        return;
      }
      setMatches(result.matches);
      setEmptyResults(false);
      setSelectedSiren(null);
      setStep("registry_pick");
    });
  }

  const modeOptions: Array<{ id: Mode; label: string; description: string }> = [
    {
      id: "standard",
      label: t("standardLabel"),
      description: t("standardDescription"),
    },
    {
      id: "enriched",
      label: t("enrichedLabel"),
      description: t("enrichedDescription"),
    },
  ];

  return (
    <div className="flex flex-col gap-[length:var(--space-4)]">
      {!embedded ? (
        <div>
          <h2 className="text-[length:var(--text-lg)] font-semibold text-[var(--fg-1)]">
            {t("title")}
          </h2>
          <p className="mt-1 text-[length:var(--text-sm)] text-[var(--fg-3)]">{t("subtitle")}</p>
        </div>
      ) : (
        <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">{t("subtitle")}</p>
      )}

      <div>
        <Label htmlFor="sv-company-create-name">{t("nameLabel")}</Label>
        <Input
          id="sv-company-create-name"
          className="mt-1.5"
          value={companyName}
          disabled={busy || step === "registry_pick"}
          onChange={(e) => setCompanyName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && step === "name") {
              e.preventDefault();
              goNameNext();
            }
          }}
          placeholder={t("namePlaceholder")}
          autoFocus
        />
      </div>

      {step === "mode" ? (
        <div
          className="pilot-company-create-mode"
          role="radiogroup"
          aria-label={t("modeTitle")}
        >
          <p className="pilot-company-create-flow-title">{t("modeTitle")}</p>
          <ul className="pilot-company-create-option-list">
            {modeOptions.map((option) => (
              <li key={option.id}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={mode === option.id}
                  className={cn(
                    "pilot-company-create-option",
                    mode === option.id && "pilot-company-create-option--selected",
                  )}
                  onClick={() => setMode(option.id)}
                >
                  <span className="pilot-company-create-option-label">{option.label}</span>
                  <span className="pilot-company-create-option-description">
                    {option.description}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {step === "registry_pick" ? (
        <div>
          {emptyResults ? (
            <div className="space-y-3">
              <p className="text-[length:var(--text-sm)] text-[var(--fg-2)]">
                {t("noMatches", { name: companyName.trim() })}
              </p>
              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={() => onCompleteStandard(companyName.trim())}
              >
                {t("createStandardInstead")}
              </Button>
            </div>
          ) : (
            <PilotCompanyCreateRegistryPick
              meta={{
                type: "company_create_flow",
                step: "registry_pick",
                requestId: "sv-wizard",
                sourceUserMessageId: "sv-wizard",
                parsed: {
                  companyName: companyName.trim(),
                  fields: { name: companyName.trim() },
                },
                registryEnabled: true,
                selectedMode: "enriched",
                registryMatches: matches,
              }}
              selectedSiren={selectedSiren}
              onSelect={setSelectedSiren}
            />
          )}
        </div>
      ) : null}

      {error ? (
        <p className="text-[length:var(--text-sm)] text-[var(--danger)]" role="alert">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex gap-2">
          {step !== "name" ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setError(null);
                if (step === "registry_pick") {
                  setStep("mode");
                  return;
                }
                setStep("name");
              }}
            >
              <ArrowLeft className="size-3.5" aria-hidden />
              {t("back")}
            </Button>
          ) : null}
        </div>
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onCancel}>
            {t("cancel")}
          </Button>
          {step === "name" ? (
            <Button type="button" size="sm" disabled={busy} onClick={goNameNext}>
              {t("next")}
            </Button>
          ) : null}
          {step === "mode" ? (
            <Button
              type="button"
              size="sm"
              disabled={busy || !mode}
              onClick={goModeContinue}
            >
              {searching ? t("searching") : t("continue")}
            </Button>
          ) : null}
          {step === "registry_pick" && !emptyResults ? (
            <Button
              type="button"
              size="sm"
              disabled={busy || !selectedSiren}
              onClick={() => {
                if (!selectedSiren) return;
                onCompleteEnriched(companyName.trim(), selectedSiren);
              }}
            >
              {busy ? tOps("creating") : t("useCompany")}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
