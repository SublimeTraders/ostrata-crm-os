"use client";

import { Link } from "@/i18n/navigation";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";

import {
  parseImportFileAction,
  suggestImportMappingsAction,
  updateImportJobSettingsAction,
  validateImportJobAction,
} from "@/app/[locale]/dashboard/(configure)/import/actions";
import { ImportWizardPath } from "@/components/import/import-wizard-path";
import { SetupHelpPanel } from "@/components/help/setup-help-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { listImportMappableFields } from "@/lib/import/import-field-rules";
import {
  IMPORT_WIZARD_STEPS,
  type ImportDuplicateMode,
  type ImportEmbeddedObjectConfig,
  type ImportSourceType,
  type ImportValidationResult,
  type ImportWizardStepId,
} from "@/lib/import/types";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { isLookupField } from "@/lib/workspace/object-links";
import { cn } from "@/lib/utils";

type Props = {
  schemas: CustomObjectSchemaListItem[];
};

const GUIDE_LIST_ITEM_COUNTS: Partial<Record<ImportWizardStepId, number>> = {
  upload: 3,
  source: 3,
  mapping: 3,
  embedded: 2,
  duplicates: 4,
  review: 3,
};

const GUIDE_STEPS_WITH_TIPS = new Set<ImportWizardStepId>(["upload", "object", "running"]);

function ImportGuidePanel({ step }: { step: ImportWizardStepId }) {
  const t = useTranslations("configure.importWizard");
  const tGuide = useTranslations(`configure.importWizard.guides.${step}`);
  const helpSectionId = IMPORT_WIZARD_STEPS.find((item) => item.id === step)?.helpSectionId;
  const listItemCount = GUIDE_LIST_ITEM_COUNTS[step] ?? 0;
  const listItems = Array.from({ length: listItemCount }, (_, index) =>
    tGuide(`listItems.${index}`),
  );

  return (
    <aside className="space-y-[length:var(--space-5)]">
      <div className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-2)] p-[length:var(--space-5)]">
        <p className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
          {t("stepGuide")}
        </p>
        <h2 className="mt-[length:var(--space-2)] text-[length:var(--text-sm)] font-semibold text-[var(--fg-1)]">
          {tGuide("title")}
        </h2>
        <p className="mt-[length:var(--space-3)] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
          {tGuide("paragraph")}
        </p>
        {listItems.length > 0 ? (
          <ul className="mt-[length:var(--space-3)] list-disc space-y-[length:var(--space-2)] pl-5 text-[length:var(--text-sm)] text-[var(--fg-3)]">
            {listItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        ) : null}
        {GUIDE_STEPS_WITH_TIPS.has(step) ? (
          <p className="mt-[length:var(--space-4)] rounded-[length:var(--radius-sm)] bg-[var(--surface-3)] px-[length:var(--space-3)] py-[length:var(--space-2)] text-[length:var(--text-xs)] text-[var(--fg-2)]">
            {t("tipPrefix", { tip: tGuide("tip") })}
          </p>
        ) : null}
      </div>
      {helpSectionId ? <SetupHelpPanel sectionId={helpSectionId} /> : null}
    </aside>
  );
}

export function ImportWizard({ schemas }: Props) {
  const t = useTranslations("configure.importWizard");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const [step, setStep] = React.useState<ImportWizardStepId>("upload");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [jobId, setJobId] = React.useState<string | null>(null);
  const [fileName, setFileName] = React.useState("");
  const [headers, setHeaders] = React.useState<string[]>([]);
  const [previewRows, setPreviewRows] = React.useState<Record<string, string>[]>([]);
  const [rowCount, setRowCount] = React.useState(0);

  const [sourceType, setSourceType] = React.useState<ImportSourceType>("spreadsheet");
  const [primarySchemaId, setPrimarySchemaId] = React.useState(schemas[0]?.id ?? "");
  const [duplicateMode, setDuplicateMode] = React.useState<ImportDuplicateMode>("update");
  const [primaryMappings, setPrimaryMappings] = React.useState<
    Array<{ fileColumn: string; fieldApiName: string }>
  >([]);
  const [embeddedEnabled, setEmbeddedEnabled] = React.useState(false);
  const [embeddedSchemaId, setEmbeddedSchemaId] = React.useState("");
  const [embeddedLinkFieldApiName, setEmbeddedLinkFieldApiName] = React.useState("");
  const [embeddedMatchKeyColumn, setEmbeddedMatchKeyColumn] = React.useState("");
  const [embeddedMappings, setEmbeddedMappings] = React.useState<
    Array<{ fileColumn: string; fieldApiName: string }>
  >([]);
  const [validation, setValidation] = React.useState<ImportValidationResult | null>(null);

  const primarySchema = schemas.find((schema) => schema.id === primarySchemaId) ?? null;
  const embeddedSchema = schemas.find((schema) => schema.id === embeddedSchemaId) ?? null;

  const lookupFieldsForEmbedded = React.useMemo(() => {
    if (!primarySchema || !embeddedSchema) {
      return [];
    }
    return primarySchema.fields.filter(
      (field) =>
        isLookupField(field) && field.lookup?.targetSchemaId === embeddedSchema.id,
    );
  }, [primarySchema, embeddedSchema]);

  async function persistSettings(
    next: Partial<{
      sourceType: ImportSourceType;
      primarySchemaId: string;
      duplicateMode: ImportDuplicateMode;
      primaryMappings: Array<{ fileColumn: string; fieldApiName: string }>;
      embedded: ImportEmbeddedObjectConfig | null;
    }> = {},
  ) {
    if (!jobId) {
      return;
    }

    const embedded: ImportEmbeddedObjectConfig | null =
      next.embedded !== undefined
        ? next.embedded
        : embeddedEnabled && embeddedSchema
          ? {
              enabled: true,
              schemaId: embeddedSchema.id,
              schemaName: embeddedSchema.name,
              linkFieldApiName: embeddedLinkFieldApiName,
              matchKeyColumn: embeddedMatchKeyColumn,
              mappings: embeddedMappings,
            }
          : null;

    await updateImportJobSettingsAction({
      jobId,
      sourceType: next.sourceType ?? sourceType,
      primarySchemaId: next.primarySchemaId ?? primarySchemaId,
      duplicateMode: next.duplicateMode ?? duplicateMode,
      primaryMappings: next.primaryMappings ?? primaryMappings,
      embedded,
    });
  }

  async function handleUpload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    const formData = new FormData(event.currentTarget);
    const result = await parseImportFileAction(formData);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setJobId(result.jobId);
    setFileName(result.fileName);
    setHeaders(result.headers);
    setPreviewRows(result.previewRows);
    setRowCount(result.rowCount);
    setStep("source");
  }

  async function goToObjectStep() {
    setStep("object");
  }

  async function goToMappingStep() {
    if (!jobId || !primarySchemaId) {
      return;
    }
    setBusy(true);
    setError(null);
    const suggested = await suggestImportMappingsAction({
      jobId,
      sourceType,
      primarySchemaId,
    });
    setBusy(false);
    if (!suggested.ok) {
      setError(suggested.error);
      return;
    }
    setPrimaryMappings(suggested.primaryMappings);
    if (suggested.embeddedMatchColumn) {
      setEmbeddedMatchKeyColumn(suggested.embeddedMatchColumn);
    }
    await persistSettings({
      sourceType,
      primarySchemaId,
      primaryMappings: suggested.primaryMappings,
    });
    setStep("mapping");
  }

  async function goToEmbeddedStep() {
    await persistSettings({ primaryMappings });
    setStep("embedded");
  }

  async function goToDuplicatesStep() {
    await persistSettings({ primaryMappings });
    setStep("duplicates");
  }

  async function runValidation() {
    if (!jobId) {
      return;
    }
    setBusy(true);
    setError(null);
    await persistSettings();
    const result = await validateImportJobAction(jobId);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setValidation(result.validation);
    setStep("review");
  }

  async function startImport() {
    if (!jobId || !validation?.ok) {
      return;
    }
    setBusy(true);
    setError(null);
    setStep("running");
    try {
      const response = await fetch(`/api/import/jobs/${jobId}/run`, { method: "POST" });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? t("errors.startFailed"));
      }
      router.push(`/dashboard/import/history?job=${jobId}`);
      router.refresh();
    } catch (startError) {
      setError(startError instanceof Error ? startError.message : t("errors.startFailed"));
      setStep("review");
    } finally {
      setBusy(false);
    }
  }

  function updatePrimaryMapping(fileColumn: string, fieldApiName: string) {
    setPrimaryMappings((current) => {
      const withoutColumn = current.filter((item) => item.fileColumn !== fileColumn);
      const withoutField = withoutColumn.filter((item) => item.fieldApiName !== fieldApiName);
      if (!fieldApiName) {
        return withoutColumn;
      }
      return [...withoutField, { fileColumn, fieldApiName }];
    });
  }

  function updateEmbeddedMapping(fileColumn: string, fieldApiName: string) {
    setEmbeddedMappings((current) => {
      const withoutColumn = current.filter((item) => item.fileColumn !== fileColumn);
      const withoutField = withoutColumn.filter((item) => item.fieldApiName !== fieldApiName);
      if (!fieldApiName) {
        return withoutColumn;
      }
      return [...withoutField, { fileColumn, fieldApiName }];
    });
  }

  const currentStepIndex = IMPORT_WIZARD_STEPS.findIndex((item) => item.id === step);

  function navigateToStep(target: ImportWizardStepId) {
    if (step === "running" || busy) {
      return;
    }
    const targetIndex = IMPORT_WIZARD_STEPS.findIndex((item) => item.id === target);
    if (targetIndex < 0 || targetIndex >= currentStepIndex) {
      return;
    }
    if (step === "review") {
      setValidation(null);
    }
    setError(null);
    setStep(target);
  }

  function goBack() {
    const previous = IMPORT_WIZARD_STEPS[currentStepIndex - 1];
    if (previous) {
      navigateToStep(previous.id);
    }
  }

  async function handleContinue() {
    switch (step) {
      case "source":
        goToObjectStep();
        break;
      case "object":
        await goToMappingStep();
        break;
      case "mapping":
        await goToEmbeddedStep();
        break;
      case "embedded":
        await goToDuplicatesStep();
        break;
      case "duplicates":
        await runValidation();
        break;
      case "review":
        await startImport();
        break;
      default:
        break;
    }
  }

  const showNav = step !== "running";
  const showBack = showNav && step !== "upload";
  const continueLabel =
    step === "duplicates"
      ? busy
        ? t("buttons.validating")
        : t("buttons.validateImport")
      : step === "review"
        ? busy
          ? t("buttons.starting")
          : t("buttons.startImport")
        : step === "object" && busy
          ? t("buttons.preparingMappings")
          : t("buttons.continue");
  const continueDisabled =
    busy ||
    (step === "object" && !primarySchemaId) ||
    (step === "review" && !validation?.ok);

  const sourceTypeOptions = [
    ["spreadsheet", "sourceTypes.spreadsheet.label", "sourceTypes.spreadsheet.description"],
    ["external_crm", "sourceTypes.externalCrm.label", "sourceTypes.externalCrm.description"],
    ["custom", "sourceTypes.custom.label", "sourceTypes.custom.description"],
  ] as const;

  const duplicateModeOptions = [
    ["create", "duplicateModes.create.label", "duplicateModes.create.description"],
    ["skip", "duplicateModes.skip.label", "duplicateModes.skip.description"],
    ["update", "duplicateModes.update.label", "duplicateModes.update.description"],
  ] as const;

  return (
    <div className="grid gap-[length:var(--space-6)] lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-[length:var(--space-6)]">
        <div className="space-y-[length:var(--space-4)]">
          <ImportWizardPath
            step={step}
            labels={{
              primaryObjectName: primarySchema?.name,
              relatedObjectName: embeddedSchema?.name,
              relatedEnabled: embeddedEnabled,
            }}
            onStepClick={navigateToStep}
            navigationDisabled={busy}
          />

          {showNav ? (
            <div className="import-wizard-nav">
              {showBack ? (
                <Button type="button" variant="outline" onClick={goBack} disabled={busy}>
                  {tCommon("back")}
                </Button>
              ) : null}
              {step === "upload" ? (
                <Button type="submit" form="import-upload-form" disabled={busy}>
                  {busy ? t("buttons.readingFile") : t("buttons.continue")}
                </Button>
              ) : (
                <Button type="button" onClick={handleContinue} disabled={continueDisabled}>
                  {continueLabel}
                </Button>
              )}
            </div>
          ) : null}
        </div>

        {error ? (
          <p className="rounded-[length:var(--radius-sm)] border border-destructive/30 bg-destructive/10 px-[length:var(--space-4)] py-[length:var(--space-3)] text-[length:var(--text-sm)] text-destructive">
            {error}
          </p>
        ) : null}

        {step === "upload" ? (
          <form
            id="import-upload-form"
            onSubmit={handleUpload}
            className="platform-admin-section space-y-[length:var(--space-4)]"
          >
            <div>
              <h2 className="text-[length:var(--text-lg)] font-semibold text-[var(--fg-1)]">
                {t("upload.heading")}
              </h2>
              <p className="mt-[length:var(--space-2)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
                {t("upload.description")}
              </p>
            </div>
            <div>
              <Label htmlFor="import-file">{t("upload.fileLabel")}</Label>
              <Input id="import-file" name="file" type="file" accept=".csv,.xlsx,.xls" required />
            </div>
          </form>
        ) : null}

        {step === "source" ? (
          <section className="platform-admin-section space-y-[length:var(--space-4)]">
            <h2 className="text-[length:var(--text-lg)] font-semibold text-[var(--fg-1)]">
              {t("source.heading")}
            </h2>
            <div className="grid gap-[length:var(--space-3)]">
              {sourceTypeOptions.map(([value, labelKey, descriptionKey]) => (
                <label
                  key={value}
                  className={cn(
                    "flex cursor-pointer gap-[length:var(--space-3)] rounded-[length:var(--radius-md)] border p-[length:var(--space-4)]",
                    sourceType === value
                      ? "border-[var(--accent)] bg-[var(--surface-2)]"
                      : "border-[var(--border-1)]",
                  )}
                >
                  <input
                    type="radio"
                    name="sourceType"
                    value={value}
                    checked={sourceType === value}
                    onChange={() => setSourceType(value)}
                  />
                  <span>
                    <span className="block font-medium text-[var(--fg-1)]">{t(labelKey)}</span>
                    <span className="block text-[length:var(--text-sm)] text-[var(--fg-3)]">
                      {t(descriptionKey)}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </section>
        ) : null}

        {step === "object" ? (
          <section className="platform-admin-section space-y-[length:var(--space-4)]">
            <h2 className="text-[length:var(--text-lg)] font-semibold text-[var(--fg-1)]">
              {t("object.heading")}
            </h2>
            <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">
              {t("object.fileSummary", {
                fileName,
                rowCount: rowCount.toLocaleString(),
              })}
            </p>
            <div>
              <Label htmlFor="primary-object">{t("object.objectLabel")}</Label>
              <select
                id="primary-object"
                className="mt-[length:var(--space-2)] w-full rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-1)] px-[length:var(--space-3)] py-2 text-[length:var(--text-sm)]"
                value={primarySchemaId}
                onChange={(event) => setPrimarySchemaId(event.target.value)}
              >
                {schemas.map((schema) => (
                  <option key={schema.id} value={schema.id}>
                    {schema.name}
                  </option>
                ))}
              </select>
            </div>
          </section>
        ) : null}

        {step === "mapping" && primarySchema ? (
          <section className="platform-admin-section space-y-[length:var(--space-4)]">
            <h2 className="text-[length:var(--text-lg)] font-semibold text-[var(--fg-1)]">
              {t("mapping.heading", { objectName: primarySchema.name })}
            </h2>
            <div className="space-y-[length:var(--space-3)]">
              {headers.map((header) => (
                <div key={header} className="grid gap-[length:var(--space-2)] sm:grid-cols-2">
                  <div className="text-[length:var(--text-sm)] text-[var(--fg-2)]">{header}</div>
                  <select
                    className="rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-1)] px-[length:var(--space-3)] py-2 text-[length:var(--text-sm)]"
                    value={
                      primaryMappings.find((item) => item.fileColumn === header)?.fieldApiName ?? ""
                    }
                    onChange={(event) => updatePrimaryMapping(header, event.target.value)}
                  >
                    <option value="">{t("mapping.ignore")}</option>
                    {listImportMappableFields(primarySchema).map((field) => (
                      <option key={field.apiName} value={field.apiName}>
                        {field.name}
                        {field.required ? " *" : ""}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {step === "embedded" ? (
          <section className="platform-admin-section space-y-[length:var(--space-4)]">
            <h2 className="text-[length:var(--text-lg)] font-semibold text-[var(--fg-1)]">
              {t("embedded.heading")}
            </h2>
            <label className="flex items-center gap-[length:var(--space-2)] text-[length:var(--text-sm)]">
              <input
                type="checkbox"
                checked={embeddedEnabled}
                onChange={(event) => setEmbeddedEnabled(event.target.checked)}
              />
              {t("embedded.enableCheckbox")}
            </label>
            {embeddedEnabled ? (
              <div className="space-y-[length:var(--space-4)]">
                <div>
                  <Label htmlFor="embedded-object">{t("embedded.relatedObjectLabel")}</Label>
                  <select
                    id="embedded-object"
                    className="mt-[length:var(--space-2)] w-full rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-1)] px-[length:var(--space-3)] py-2 text-[length:var(--text-sm)]"
                    value={embeddedSchemaId}
                    onChange={(event) => {
                      setEmbeddedSchemaId(event.target.value);
                      setEmbeddedLinkFieldApiName("");
                    }}
                  >
                    <option value="">{t("embedded.selectObject")}</option>
                    {schemas
                      .filter((schema) => schema.id !== primarySchemaId)
                      .map((schema) => (
                        <option key={schema.id} value={schema.id}>
                          {schema.name}
                        </option>
                      ))}
                  </select>
                </div>
                {embeddedSchema ? (
                  <>
                    <div>
                      <Label htmlFor="embedded-link">
                        {t("embedded.linkFieldLabel", { objectName: primarySchema?.name ?? "" })}
                      </Label>
                      <select
                        id="embedded-link"
                        className="mt-[length:var(--space-2)] w-full rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-1)] px-[length:var(--space-3)] py-2 text-[length:var(--text-sm)]"
                        value={embeddedLinkFieldApiName}
                        onChange={(event) => setEmbeddedLinkFieldApiName(event.target.value)}
                      >
                        <option value="">{t("embedded.selectLookupField")}</option>
                        {lookupFieldsForEmbedded.map((field) => (
                          <option key={field.apiName} value={field.apiName}>
                            {field.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <Label htmlFor="embedded-match">{t("embedded.matchKeyLabel")}</Label>
                      <select
                        id="embedded-match"
                        className="mt-[length:var(--space-2)] w-full rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-1)] px-[length:var(--space-3)] py-2 text-[length:var(--text-sm)]"
                        value={embeddedMatchKeyColumn}
                        onChange={(event) => setEmbeddedMatchKeyColumn(event.target.value)}
                      >
                        <option value="">{t("embedded.selectColumn")}</option>
                        {headers.map((header) => (
                          <option key={header} value={header}>
                            {header}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-[length:var(--space-3)]">
                      <p className="text-[length:var(--text-sm)] font-medium text-[var(--fg-2)]">
                        {t("embedded.mapColumnsHeading", { objectName: embeddedSchema.name })}
                      </p>
                      {headers.map((header) => (
                        <div key={header} className="grid gap-[length:var(--space-2)] sm:grid-cols-2">
                          <div className="text-[length:var(--text-sm)] text-[var(--fg-2)]">
                            {header}
                          </div>
                          <select
                            className="rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-1)] px-[length:var(--space-3)] py-2 text-[length:var(--text-sm)]"
                            value={
                              embeddedMappings.find((item) => item.fileColumn === header)
                                ?.fieldApiName ?? ""
                            }
                            onChange={(event) =>
                              updateEmbeddedMapping(header, event.target.value)
                            }
                          >
                            <option value="">{t("mapping.ignore")}</option>
                            {listImportMappableFields(embeddedSchema).map((field) => (
                              <option key={field.apiName} value={field.apiName}>
                                {field.name}
                                {field.required ? " *" : ""}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  </>
                ) : null}
              </div>
            ) : null}
          </section>
        ) : null}

        {step === "duplicates" ? (
          <section className="platform-admin-section space-y-[length:var(--space-4)]">
            <h2 className="text-[length:var(--text-lg)] font-semibold text-[var(--fg-1)]">
              {t("duplicates.heading")}
            </h2>
            <div className="grid gap-[length:var(--space-3)]">
              {duplicateModeOptions.map(([value, labelKey, descriptionKey]) => (
                <label
                  key={value}
                  className={cn(
                    "flex cursor-pointer gap-[length:var(--space-3)] rounded-[length:var(--radius-md)] border p-[length:var(--space-4)]",
                    duplicateMode === value
                      ? "border-[var(--accent)] bg-[var(--surface-2)]"
                      : "border-[var(--border-1)]",
                  )}
                >
                  <input
                    type="radio"
                    name="duplicateMode"
                    value={value}
                    checked={duplicateMode === value}
                    onChange={() => setDuplicateMode(value)}
                  />
                  <span>
                    <span className="block font-medium text-[var(--fg-1)]">{t(labelKey)}</span>
                    <span className="block text-[length:var(--text-sm)] text-[var(--fg-3)]">
                      {t(descriptionKey)}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </section>
        ) : null}

        {step === "review" && validation ? (
          <section className="platform-admin-section space-y-[length:var(--space-4)]">
            <h2 className="text-[length:var(--text-lg)] font-semibold text-[var(--fg-1)]">
              {t("review.heading")}
            </h2>
            {validation.ok ? (
              <div className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-2)] p-[length:var(--space-4)] text-[length:var(--text-sm)] text-[var(--fg-2)]">
                <p>{t("review.totalRows", { count: validation.summary.totalRows })}</p>
                <p>
                  {t("review.primarySummary", {
                    objectName: primarySchema?.name ?? t("review.primaryObjectFallback"),
                    creates: validation.summary.primaryCreates,
                    updates: validation.summary.primaryUpdates,
                    skips: validation.summary.primarySkips,
                  })}
                </p>
                {embeddedEnabled && embeddedSchema ? (
                  <p>
                    {t("review.embeddedSummary", {
                      objectName: embeddedSchema.name,
                      creates: validation.summary.embeddedCreates,
                      updates: validation.summary.embeddedUpdates,
                      skips: validation.summary.embeddedSkips,
                    })}
                  </p>
                ) : null}
              </div>
            ) : (
              <div className="space-y-[length:var(--space-2)]">
                {validation.errors.map((item) => (
                  <p
                    key={`${item.row}-${item.message}`}
                    className="text-[length:var(--text-sm)] text-destructive"
                  >
                    {t("review.rowError", { row: item.row, message: item.message })}
                  </p>
                ))}
              </div>
            )}
            {validation.warnings.map((warning) => (
              <p
                key={warning.message}
                className="text-[length:var(--text-sm)] text-[var(--fg-3)]"
              >
                {warning.message}
              </p>
            ))}
          </section>
        ) : null}

        {step === "running" ? (
          <section className="platform-admin-section space-y-[length:var(--space-4)]">
            <h2 className="text-[length:var(--text-lg)] font-semibold text-[var(--fg-1)]">
              {t("running.heading")}
            </h2>
            <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">
              {t("running.description")}
            </p>
            <Button asChild variant="outline">
              <Link href="/dashboard/import/history">{t("running.openHistory")}</Link>
            </Button>
          </section>
        ) : null}

        {previewRows.length > 0 && step !== "upload" ? (
          <details className="platform-admin-section">
            <summary className="cursor-pointer text-[length:var(--text-sm)] font-medium text-[var(--fg-2)]">
              {t("preview.summary")}
            </summary>
            <pre className="mt-[length:var(--space-3)] overflow-auto text-[length:var(--text-xs)] text-[var(--fg-3)]">
              {JSON.stringify(previewRows, null, 2)}
            </pre>
          </details>
        ) : null}
      </div>

      <ImportGuidePanel step={step} />
    </div>
  );
}
