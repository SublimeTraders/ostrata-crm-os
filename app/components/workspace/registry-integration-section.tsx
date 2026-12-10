"use client";

import { useTranslations } from "next-intl";
import * as React from "react";

import {
  checkBodaccForCompanyAction,
  enrichCompanyFromRegistryAction,
  setRegistryIntegrationEnabledAction,
} from "@/app/[locale]/dashboard/(configure)/integrations/actions";
import { useSetupGuide } from "@/components/setup-guide/setup-guide-provider";
import { IntegrationConnectionStatus } from "@/components/workspace/integration-connection-status";
import { Button } from "@/components/ui/button";
import { BODACC_ATTRIBUTION_LINE } from "@/lib/integrations/registry/attribution";
import { REGISTRY_SCHEMA_NOT_READY } from "@/lib/integrations/registry/errors";

type RegistryIntegrationSectionProps = {
  enabled: boolean;
};

export function RegistryIntegrationSection({ enabled: initialEnabled }: RegistryIntegrationSectionProps) {
  const t = useTranslations("configure.integrationsSection.registry");
  const { tourActive, activeStep, setTourPhase, refreshLiveFacts } =
    useSetupGuide();
  const guideRegistry = tourActive && activeStep?.id === "registry";
  const [enabled, setEnabled] = React.useState(initialEnabled);
  const [banner, setBanner] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  const [recordId, setRecordId] = React.useState("");
  const [siren, setSiren] = React.useState("");
  const [companyName, setCompanyName] = React.useState("");

  function formatActionError(codeOrMessage: string): string {
    if (codeOrMessage === REGISTRY_SCHEMA_NOT_READY) {
      return t("errors.schemaNotReady");
    }
    if (codeOrMessage === "Company has no SIREN.") {
      return t("errors.noSirenOnRecord");
    }
    return codeOrMessage;
  }

  async function handleToggleEnabled() {
    setPending(true);
    setError(null);
    const nextEnabled = !enabled;
    const result = await setRegistryIntegrationEnabledAction(nextEnabled);
    setPending(false);
    if (!result.ok) {
      setError(formatActionError(result.error));
      return;
    }
    setEnabled(nextEnabled);
    setBanner(nextEnabled ? t("enabledBanner") : t("disabledBanner"));
    if (guideRegistry) {
      setTourPhase(nextEnabled ? "disable" : "enable");
      refreshLiveFacts();
    }
  }

  async function handleEnrich() {
    if (!recordId.trim()) {
      setError(t("errors.recordRequired"));
      return;
    }
    if (!siren.trim() && !companyName.trim()) {
      setError(t("errors.queryRequired"));
      return;
    }
    setPending(true);
    setError(null);
    setBanner(null);
    const result = await enrichCompanyFromRegistryAction({
      recordId: recordId.trim() || undefined,
      siren: siren.trim() || undefined,
      name: companyName.trim() || undefined,
    });
    setPending(false);
    if (!result.ok) {
      setError(
        "error" in result && result.error
          ? formatActionError(String(result.error))
          : t("errors.generic"),
      );
      return;
    }
    if ("disambiguation" in result && result.disambiguation) {
      setBanner(t("enrichPanel.disambiguation"));
      return;
    }
    setBanner(t("enrichPanel.success"));
  }

  async function handleBodacc() {
    if (!recordId.trim()) {
      setError(t("errors.recordRequired"));
      return;
    }
    setPending(true);
    setError(null);
    setBanner(null);
    const result = await checkBodaccForCompanyAction(recordId.trim());
    setPending(false);
    if (!result.ok) {
      setError(formatActionError(result.error));
      return;
    }
    if (result.newEvents === 0) {
      setBanner(t("bodacc.noEvents"));
      return;
    }
    setBanner(t("bodacc.pending", { count: result.newEvents }));
  }

  return (
    <div className="space-y-6">
      <section
        className="rounded-[length:var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface)] p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">{t("title")}</h2>
            <p className="mt-1 text-sm text-[color:var(--muted-foreground)]">{t("description")}</p>
          </div>
          <IntegrationConnectionStatus status={enabled ? "connected" : "disconnected"} />
        </div>
        <div className="mt-4">
          <label
            className="flex items-center gap-2 text-sm"
            data-setup-guide={
              enabled ? "registry--disable" : "registry--enable"
            }
          >
            <input
              type="checkbox"
              checked={enabled}
              disabled={pending}
              onChange={() => void handleToggleEnabled()}
            />
            {t("enableLabel")}
          </label>
          <p className="mt-1 text-xs text-[color:var(--muted-foreground)]">{t("enableHint")}</p>
        </div>
        {banner ? (
          <p className="mt-4 rounded-md bg-[color:var(--muted)] px-3 py-2 text-sm">{banner}</p>
        ) : null}
        {error ? (
          <p className="mt-4 rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-700">{error}</p>
        ) : null}
      </section>

      {enabled ? (
        <section className="rounded-[length:var(--radius-lg)] border border-[color:var(--border)] bg-[color:var(--surface)] p-6 space-y-4">
          <div>
            <h3 className="font-medium">{t("enrichPanel.title")}</h3>
            <p className="text-sm text-[color:var(--muted-foreground)]">{t("enrichPanel.description")}</p>
          </div>
          <label className="block text-sm">
            <span className="mb-1 block">{t("enrichPanel.recordLabel")}</span>
            <input
              className="w-full rounded-md border border-[color:var(--border)] px-3 py-2 text-sm"
              value={recordId}
              onChange={(e) => setRecordId(e.target.value)}
              placeholder={t("enrichPanel.recordIdPlaceholder")}
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block">{t("enrichPanel.sirenLabel")}</span>
            <input
              className="w-full rounded-md border border-[color:var(--border)] px-3 py-2 text-sm"
              value={siren}
              onChange={(e) => setSiren(e.target.value)}
              placeholder="552100554"
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block">{t("enrichPanel.recordPlaceholder")}</span>
            <input
              className="w-full rounded-md border border-[color:var(--border)] px-3 py-2 text-sm"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button disabled={pending} onClick={() => void handleEnrich()}>
              {pending ? t("enrichPanel.submitting") : t("enrichPanel.submit")}
            </Button>
            <Button variant="outline" disabled={pending} onClick={() => void handleBodacc()}>
              {pending ? t("bodacc.submitting") : t("bodacc.submit")}
            </Button>
          </div>
        </section>
      ) : null}

      <p className="text-xs text-[color:var(--muted-foreground)]">
        {t("attribution.body")} {BODACC_ATTRIBUTION_LINE}
      </p>
    </div>
  );
}
