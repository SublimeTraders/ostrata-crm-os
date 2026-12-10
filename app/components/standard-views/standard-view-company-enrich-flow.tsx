"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { ArrowLeft } from "lucide-react";

import {
  enrichStandardViewCompanyFromRegistryAction,
  searchStandardViewRegistryCompaniesAction,
} from "@/app/[locale]/dashboard/views/standard-company-create-actions";
import { PilotCompanyCreateRegistryPick } from "@/components/operations/pilot-company-create-flow";
import { Button } from "@/components/ui/button";
import type { PilotCompanyCreateFlowMatch } from "@/lib/operations/types";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";

export type CompanyEnrichStep = "idle" | "registry_pick" | "confirm";

type Props = {
  schemaId: string;
  recordId: string;
  companyName: string;
  step: Exclude<CompanyEnrichStep, "idle">;
  matches: PilotCompanyCreateFlowMatch[];
  emptyResults: boolean;
  onMatchesChange: (matches: PilotCompanyCreateFlowMatch[]) => void;
  onStepChange: (step: CompanyEnrichStep) => void;
  onEnriched: (record: PilotRecordListItem) => void;
  onCancel: () => void;
};

export function StandardViewCompanyEnrichFlow({
  schemaId,
  recordId,
  companyName,
  step,
  matches,
  emptyResults,
  onMatchesChange,
  onStepChange,
  onEnriched,
  onCancel,
}: Props) {
  const t = useTranslations("views.standard.companyEnrich");
  const [selectedSiren, setSelectedSiren] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [applying, startApply] = useTransition();

  const name = companyName.trim();

  function goConfirm() {
    if (!selectedSiren) return;
    setError(null);
    onStepChange("confirm");
  }

  function confirmEnrich() {
    if (!selectedSiren) return;
    setError(null);
    startApply(async () => {
      const result = await enrichStandardViewCompanyFromRegistryAction({
        schemaId,
        recordId,
        siren: selectedSiren,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onEnriched(result.record);
      onStepChange("idle");
      setSelectedSiren(null);
      onMatchesChange([]);
    });
  }

  return (
    <div className="flex flex-col gap-[length:var(--space-4)]">
      {step === "registry_pick" ? (
        <div>
          {emptyResults ? (
            <p className="text-[length:var(--text-sm)] text-[var(--fg-2)]">
              {t("noMatches", { name })}
            </p>
          ) : (
            <PilotCompanyCreateRegistryPick
              meta={{
                type: "company_create_flow",
                step: "registry_pick",
                requestId: "sv-enrich",
                sourceUserMessageId: "sv-enrich",
                parsed: {
                  companyName: name,
                  fields: { name },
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

      {step === "confirm" ? (
        <div className="space-y-3">
          <p className="text-[length:var(--text-sm)] text-[var(--fg-2)]">{t("overwriteWarning")}</p>
          <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">
            {t("overwriteDetail")}
          </p>
        </div>
      ) : null}

      {error ? (
        <p className="text-[length:var(--text-sm)] text-[var(--danger)]" role="alert">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={applying}
          onClick={() => {
            setError(null);
            if (step === "confirm") {
              onStepChange("registry_pick");
              return;
            }
            setSelectedSiren(null);
            onMatchesChange([]);
            onCancel();
          }}
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          {step === "confirm" ? t("back") : t("cancel")}
        </Button>
        <div className="flex gap-2">
          {step === "registry_pick" && !emptyResults ? (
            <Button
              type="button"
              size="sm"
              disabled={applying || !selectedSiren}
              onClick={goConfirm}
            >
              {t("continue")}
            </Button>
          ) : null}
          {step === "confirm" ? (
            <Button type="button" size="sm" disabled={applying} onClick={confirmEnrich}>
              {applying ? t("applying") : t("confirmOverwrite")}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export async function searchCompaniesForEnrich(query: string): Promise<
  | { ok: true; matches: PilotCompanyCreateFlowMatch[]; empty: false }
  | { ok: true; matches: []; empty: true }
  | { ok: false; error: string }
> {
  const result = await searchStandardViewRegistryCompaniesAction({ query });
  if (!result.ok) {
    if (result.empty) {
      return { ok: true, matches: [], empty: true };
    }
    return { ok: false, error: result.error };
  }
  return { ok: true, matches: result.matches, empty: false };
}
