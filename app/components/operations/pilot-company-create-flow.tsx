"use client";

import { useTranslations } from "next-intl";
import * as React from "react";

import { Button } from "@/components/ui/button";
import type { PilotCompanyCreateFlowMeta } from "@/lib/operations/types";
import { cn } from "@/lib/utils";

type Mode = "standard" | "enriched";

type Props = {
  selected: Mode | null;
  onSelect: (mode: Mode) => void;
  registryEnabled: boolean;
};

export function PilotCompanyCreateModeChoice({
  selected,
  onSelect,
  registryEnabled,
}: Props) {
  const t = useTranslations("operations.companyCreateFlow");

  const options: Array<{ id: Mode; label: string; description: string; disabled?: boolean }> = [
    {
      id: "standard",
      label: t("standardLabel"),
      description: t("standardDescription"),
    },
    {
      id: "enriched",
      label: t("enrichedLabel"),
      description: t("enrichedDescription"),
      disabled: !registryEnabled,
    },
  ];

  return (
    <div className="pilot-company-create-mode" role="radiogroup" aria-label={t("modeTitle")}>
      <p className="pilot-company-create-flow-title">{t("modeTitle")}</p>
      <ul className="pilot-company-create-option-list">
        {options.map((option) => (
          <li key={option.id}>
            <button
              type="button"
              role="radio"
              aria-checked={selected === option.id}
              disabled={option.disabled}
              className={cn(
                "pilot-company-create-option",
                selected === option.id && "pilot-company-create-option--selected",
                option.disabled && "pilot-company-create-option--disabled",
              )}
              onClick={() => onSelect(option.id)}
            >
              <span className="pilot-company-create-option-label">{option.label}</span>
              <span className="pilot-company-create-option-description">{option.description}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

type RegistryPickProps = {
  meta: PilotCompanyCreateFlowMeta;
  selectedSiren: string | null;
  onSelect: (siren: string) => void;
};

export function PilotCompanyCreateRegistryPick({
  meta,
  selectedSiren,
  onSelect,
}: RegistryPickProps) {
  const t = useTranslations("operations.companyCreateFlow");
  const matches = meta.registryMatches ?? [];

  return (
    <div className="pilot-company-create-registry">
      <p className="pilot-company-create-flow-title">{t("registryPickTitle")}</p>
      <ul className="pilot-company-create-option-list">
        {matches.map((row) => (
          <li key={row.siren}>
            <button
              type="button"
              className={cn(
                "pilot-company-create-registry-row",
                selectedSiren === row.siren && "pilot-company-create-option--selected",
              )}
              onClick={() => onSelect(row.siren)}
            >
              <span className="pilot-company-create-registry-name">{row.name}</span>
              <span className="pilot-company-create-registry-meta">
                <span>
                  {t("siren")}: {row.siren}
                </span>
                {row.address ? (
                  <span>
                    {t("address")}: {row.address}
                  </span>
                ) : null}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

type FlowProps = {
  meta: PilotCompanyCreateFlowMeta;
  pending?: boolean;
  onContinue: (input: { mode?: Mode; siren?: string }) => void;
};

export function PilotCompanyCreateFlow({ meta, pending = false, onContinue }: FlowProps) {
  const t = useTranslations("operations.companyCreateFlow");
  const [selectedMode, setSelectedMode] = React.useState<Mode | null>(null);
  const [selectedSiren, setSelectedSiren] = React.useState<string | null>(null);

  if (meta.step === "mode_choice") {
    return (
      <div className="pilot-company-create-flow">
        <PilotCompanyCreateModeChoice
          selected={selectedMode}
          onSelect={setSelectedMode}
          registryEnabled={meta.registryEnabled}
        />
        <div className="pilot-company-create-flow-actions">
          <Button
            type="button"
            size="sm"
            disabled={!selectedMode || pending}
            onClick={() => selectedMode && onContinue({ mode: selectedMode })}
          >
            {pending ? t("creating") : t("continue")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="pilot-company-create-flow">
      <PilotCompanyCreateRegistryPick
        meta={meta}
        selectedSiren={selectedSiren}
        onSelect={setSelectedSiren}
      />
      <div className="pilot-company-create-flow-actions">
        <Button
          type="button"
          size="sm"
          disabled={!selectedSiren || pending}
          onClick={() => selectedSiren && onContinue({ siren: selectedSiren })}
        >
          {pending ? t("creating") : t("useThisCompany")}
        </Button>
      </div>
    </div>
  );
}
