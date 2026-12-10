"use client";

import { SearchIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import * as React from "react";

import { createSchemaFieldAction } from "@/app/[locale]/dashboard/(configure)/actions";
import { ADMIN_TOOLBAR_ACTION_BUTTON } from "@/components/admin/admin-table-styles";
import { useSetupGuide } from "@/components/setup-guide/setup-guide-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ApiNameField } from "@/components/workspace/api-name-field";
import {
  SelectFieldOptionsEditor,
  suppressSelectTypeahead,
} from "@/components/workspace/select-field-options-editor";
import { isValidApiName } from "@/lib/workspace/api-name";
import { CurrencyCodeSelect } from "@/components/workspace/currency-code-select";
import { normalizeCurrencyCode } from "@/lib/workspace/currency-field";
import {
  DEFAULT_AUTO_NUMBER_FORMAT,
  DEFAULT_AUTO_NUMBER_START,
} from "@/lib/workspace/auto-number-field";
import {
  FIELD_TYPE_LABELS,
  FIELD_TYPES,
  type FieldType,
} from "@/lib/workspace/field-types";
import {
  normalizeDraftSelectOptions,
  type SelectFieldOption,
} from "@/lib/workspace/select-field";

const FIELD_TYPE_SELECT_CLASS =
  "h-10 w-full rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--fg-1)] outline-none focus-visible:border-[var(--border-2)] focus-visible:shadow-[var(--shadow-focus)]";

type LookupTarget = { id: string; name: string };

type CreateSchemaFieldToolbar = {
  headingId?: string;
  label: string;
  count: number;
  headingSuffix?: string;
  searchQuery?: string;
  onSearchChange?: (value: string) => void;
  showSearch?: boolean;
  hint?: React.ReactNode;
};

type CreateSchemaFieldFormProps = {
  schemaId: string;
  objectName: string;
  lookupTargets: LookupTarget[];
  workspaceDefaultCurrency: string;
  /** Stay on the object page after create, or open the new field's detail page. */
  afterCreate?: "object-detail" | "field-detail";
  /** Puts the trigger beside a section heading (object detail page). */
  toolbar?: CreateSchemaFieldToolbar;
  /** Open the create form on mount (setup guide). */
  autoOpenGuide?: boolean;
};

function CreateSchemaFieldToolbarHeading({
  toolbar,
  noMatchingFieldsLabel,
  noFieldsYetLabel,
}: {
  toolbar: CreateSchemaFieldToolbar;
  noMatchingFieldsLabel: string;
  noFieldsYetLabel: string;
}) {
  const standaloneHeading =
    toolbar.headingSuffix === noMatchingFieldsLabel ||
    toolbar.headingSuffix === noFieldsYetLabel;

  if (standaloneHeading) {
    return (
      <h2
        id={toolbar.headingId}
        className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
      >
        {toolbar.headingSuffix}
      </h2>
    );
  }

  return (
    <h2
      id={toolbar.headingId}
      className="flex flex-wrap items-center gap-[length:var(--space-2)] text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
    >
      <span>
        {toolbar.label}
        <span className="ml-[length:var(--space-3)] font-mono font-normal tabular-nums text-[var(--fg-4)]">
          {toolbar.headingSuffix ?? toolbar.count}
        </span>
      </span>
      {toolbar.hint}
    </h2>
  );
}

function CreateSchemaFieldToolbarSearch({
  searchQuery,
  onSearchChange,
  inputId,
  placeholder,
  ariaLabel,
}: {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  inputId: string;
  placeholder: string;
  ariaLabel: string;
}) {
  return (
    <div className="relative w-full min-w-[12rem] sm:w-[16rem]">
      <SearchIcon
        className="pointer-events-none absolute top-1/2 left-[length:var(--space-3)] size-4 -translate-y-1/2 text-[var(--fg-4)]"
        aria-hidden
      />
      <Input
        id={inputId}
        type="search"
        value={searchQuery}
        onChange={(event) => onSearchChange(event.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="h-9 w-full border-[var(--border-1)] bg-[var(--surface-2)] pr-[length:var(--space-3)] pl-9 text-[length:var(--text-sm)]"
      />
    </div>
  );
}

export function CreateSchemaFieldForm({
  schemaId,
  objectName,
  lookupTargets,
  workspaceDefaultCurrency,
  afterCreate = "field-detail",
  toolbar,
  autoOpenGuide = false,
}: CreateSchemaFieldFormProps) {
  const router = useRouter();
  const t = useTranslations("configure.fieldsPage.createForm");
  const tCommon = useTranslations("common");
  const { tourActive, activeStep, setTourPhase, completeStepAndContinueTour } =
    useSetupGuide();
  const guideCreateField = tourActive && activeStep?.id === "create-field";
  const [open, setOpen] = React.useState(autoOpenGuide);
  const [fieldType, setFieldType] = React.useState<FieldType>("text_short");
  const [name, setName] = React.useState("");
  const [apiName, setApiName] = React.useState("");
  const [required, setRequired] = React.useState(false);
  const [lookupTargetId, setLookupTargetId] = React.useState<string>("");
  const [lookupCardinality, setLookupCardinality] = React.useState<"one" | "many">("many");
  const [selectOptions, setSelectOptions] = React.useState<SelectFieldOption[]>([]);
  const [currencyCode, setCurrencyCode] = React.useState(() =>
    normalizeCurrencyCode(undefined, workspaceDefaultCurrency),
  );
  const [autoNumberFormat, setAutoNumberFormat] = React.useState<string>(
    DEFAULT_AUTO_NUMBER_FORMAT,
  );
  const [autoNumberStart, setAutoNumberStart] = React.useState(String(DEFAULT_AUTO_NUMBER_START));
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const searchInputId = React.useId();

  const noMatchingFieldsLabel = t("noMatchingFields");
  const noFieldsYetLabel = t("noFieldsYet");

  function fieldErrorMessage(code: string): string {
    const knownErrors = [
      "invalid_name",
      "invalid_api_name",
      "duplicate_field",
      "duplicate_api_name",
      "invalid_lookup",
      "invalid_options",
      "invalid_currency",
      "not_found",
      "unauthorized",
      "unknown",
    ] as const;

    if ((knownErrors as readonly string[]).includes(code)) {
      return t(`errors.${code as (typeof knownErrors)[number]}`);
    }

    return t("errors.unknown");
  }

  const reset = React.useCallback(() => {
    setName("");
    setApiName("");
    setRequired(false);
    setLookupTargetId("");
    setLookupCardinality("many");
    setSelectOptions([]);
    setCurrencyCode(normalizeCurrencyCode(undefined, workspaceDefaultCurrency));
    setAutoNumberFormat(DEFAULT_AUTO_NUMBER_FORMAT);
    setAutoNumberStart(String(DEFAULT_AUTO_NUMBER_START));
    setFieldType("text_short");
    setError(null);
  }, [workspaceDefaultCurrency]);

  function openForm() {
    setOpen(true);
    if (guideCreateField) {
      setTourPhase("type");
    }
  }

  function closeForm() {
    reset();
    setOpen(false);
    if (guideCreateField) {
      setTourPhase("open-form");
    }
  }

  // When form opens (incl. autoOpen after object create) → type tip, not open-form.
  const wasOpenRef = React.useRef(false);
  React.useEffect(() => {
    if (open && guideCreateField && !wasOpenRef.current) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot open → type tip
      setTourPhase("type");
    }
    wasOpenRef.current = open;
  }, [open, guideCreateField, setTourPhase]);

  if (!open) {
    if (toolbar) {
      return (
        <div className="flex flex-wrap items-center justify-between gap-[length:var(--space-4)]">
          <CreateSchemaFieldToolbarHeading
            toolbar={toolbar}
            noMatchingFieldsLabel={noMatchingFieldsLabel}
            noFieldsYetLabel={noFieldsYetLabel}
          />
          <div className="flex flex-wrap items-center justify-end gap-[length:var(--space-3)]">
            {toolbar.showSearch && toolbar.onSearchChange ? (
              <CreateSchemaFieldToolbarSearch
                inputId={searchInputId}
                searchQuery={toolbar.searchQuery ?? ""}
                onSearchChange={toolbar.onSearchChange}
                placeholder={t("searchPlaceholder")}
                ariaLabel={t("searchAria")}
              />
            ) : null}
            <Button
              type="button"
              className={ADMIN_TOOLBAR_ACTION_BUTTON}
              onClick={openForm}
              data-setup-guide={
                guideCreateField ? "create-field--open-form" : undefined
              }
            >
              {t("newField")}
            </Button>
          </div>
        </div>
      );
    }

    return (
      <div className="mt-[length:var(--space-4)] flex justify-end">
        <Button
          type="button"
          className={ADMIN_TOOLBAR_ACTION_BUTTON}
          onClick={openForm}
          data-setup-guide={guideCreateField ? "create-field--open-form" : undefined}
        >
          {t("newField")}
        </Button>
      </div>
    );
  }

  return (
    <>
      {toolbar ? (
        <CreateSchemaFieldToolbarHeading
          toolbar={toolbar}
          noMatchingFieldsLabel={noMatchingFieldsLabel}
          noFieldsYetLabel={noFieldsYetLabel}
        />
      ) : null}
      <form
      data-setup-guide-host={guideCreateField ? "create-field-form" : undefined}
      className="platform-admin-card relative mt-[length:var(--space-4)] flex w-full flex-col gap-[length:var(--space-5)]"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        startTransition(async () => {
          const result = await createSchemaFieldAction({
            schemaId,
            name,
            apiName,
            type: fieldType,
            required,
            lookupTargetSchemaId: fieldType === "lookup" ? lookupTargetId : undefined,
            lookupCardinality: fieldType === "lookup" ? lookupCardinality : undefined,
            selectOptions:
              fieldType === "select"
                ? normalizeDraftSelectOptions(selectOptions)
                : undefined,
            currencyCode: fieldType === "currency" ? currencyCode : undefined,
            autoNumberFormat: fieldType === "auto_number" ? autoNumberFormat : undefined,
            autoNumberStart:
              fieldType === "auto_number" ? Number.parseInt(autoNumberStart, 10) : undefined,
          });

          if (result.ok) {
            reset();
            setOpen(false);
            if (guideCreateField) {
              completeStepAndContinueTour("create-field");
              return;
            }
            if (afterCreate === "field-detail") {
              router.push(`/dashboard/fields/${schemaId}/${result.apiName}`);
            }
            router.refresh();
            return;
          }

          setError(fieldErrorMessage(result.error));
        });
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-[length:var(--space-3)]">
        <div>
          <h3 className="text-[length:var(--text-md)] font-semibold text-[var(--fg-1)]">{t("title")}</h3>
          <p className="mt-[length:var(--space-1)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
            {t("onObject", { objectName })}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={closeForm}
        >
          {tCommon("cancel")}
        </Button>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--danger)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--danger)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--danger)]"
        >
          {error}
        </div>
      ) : null}

      <div className="grid gap-[length:var(--space-5)] sm:grid-cols-2">
        <div className="flex flex-col gap-[length:var(--space-2)]">
          <Label htmlFor={`field-type-${schemaId}`}>{t("fieldType")}</Label>
          <select
            id={`field-type-${schemaId}`}
            value={fieldType}
            onChange={(event) => {
              setFieldType(event.target.value as FieldType);
              if (guideCreateField) {
                setTourPhase("fill");
              }
            }}
            className={FIELD_TYPE_SELECT_CLASS}
            data-setup-guide={guideCreateField ? "create-field--type" : undefined}
          >
            {FIELD_TYPES.map((type) => (
              <option key={type} value={type}>
                {FIELD_TYPE_LABELS[type]}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-[length:var(--space-2)]">
          <Label htmlFor={`field-name-${schemaId}`}>{t("label")}</Label>
          <Input
            id={`field-name-${schemaId}`}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (guideCreateField && e.target.value.trim()) {
                setTourPhase("save");
              }
            }}
            onKeyDown={suppressSelectTypeahead}
            required
            maxLength={80}
            className="h-10 border-[var(--border-1)] bg-[var(--surface-2)]"
            data-setup-guide={guideCreateField ? "create-field--fill" : undefined}
          />
        </div>

        <ApiNameField
          id={`field-api-name-${schemaId}`}
          value={apiName}
          onChange={setApiName}
          suggestFrom={name}
          onKeyDown={suppressSelectTypeahead}
        />
      </div>

      {fieldType === "lookup" ? (
        <div className="grid gap-[length:var(--space-5)] sm:grid-cols-2">
          <div className="flex flex-col gap-[length:var(--space-2)]">
            <Label>{t("relatedObject")}</Label>
            <Select value={lookupTargetId} onValueChange={setLookupTargetId} required>
              <SelectTrigger className="h-10">
                <SelectValue placeholder={t("selectObject")} />
              </SelectTrigger>
              <SelectContent>
                {lookupTargets
                  .filter((target) => target.id !== schemaId)
                  .map((target) => (
                    <SelectItem key={target.id} value={target.id}>
                      {target.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-[length:var(--space-2)]">
            <Label>{t("relationship")}</Label>
            <Select
              value={lookupCardinality}
              onValueChange={(value) => setLookupCardinality(value as "one" | "many")}
            >
              <SelectTrigger className="h-10">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="one">{t("oneRelated")}</SelectItem>
                <SelectItem value="many">{t("manyRelated")}</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-[length:var(--text-xs)] text-[var(--fg-4)]">{t("lookupHint")}</p>
          </div>
        </div>
      ) : null}

      {fieldType === "address" ? (
        <p className="text-[length:var(--text-xs)] text-[var(--fg-4)]">{t("addressHint")}</p>
      ) : null}

      {fieldType === "select" ? (
        <SelectFieldOptionsEditor
          options={selectOptions}
          onChange={setSelectOptions}
          disabled={pending}
        />
      ) : null}

      {fieldType === "currency" ? (
        <CurrencyCodeSelect
          id={`field-currency-${schemaId}`}
          value={currencyCode}
          onChange={setCurrencyCode}
          disabled={pending}
        />
      ) : null}

      {fieldType === "auto_number" ? (
        <div className="grid gap-[length:var(--space-5)] sm:grid-cols-2">
          <div className="flex flex-col gap-[length:var(--space-2)]">
            <Label htmlFor={`field-autonumber-format-${schemaId}`}>{t("format")}</Label>
            <Input
              id={`field-autonumber-format-${schemaId}`}
              value={autoNumberFormat}
              onChange={(event) => setAutoNumberFormat(event.target.value)}
              placeholder="AUTO-{0000}"
              className="h-10 border-[var(--border-1)] bg-[var(--surface-2)]"
            />
          </div>
          <div className="flex flex-col gap-[length:var(--space-2)]">
            <Label htmlFor={`field-autonumber-start-${schemaId}`}>{t("startingNumber")}</Label>
            <Input
              id={`field-autonumber-start-${schemaId}`}
              type="number"
              min={1}
              step={1}
              value={autoNumberStart}
              onChange={(event) => setAutoNumberStart(event.target.value)}
              className="h-10 border-[var(--border-1)] bg-[var(--surface-2)]"
            />
          </div>
        </div>
      ) : null}

      <label className="flex items-center gap-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--fg-2)]">
        <input
          type="checkbox"
          checked={required}
          onChange={(e) => setRequired(e.target.checked)}
          className="size-4 rounded-[length:var(--radius-xs)] border border-[var(--border-1)] accent-[var(--accent)]"
        />
        {t("requiredOnNew")}
      </label>

      <div className="flex justify-end">
        <Button
          type="submit"
          disabled={
            pending ||
            !name.trim() ||
            !isValidApiName(apiName) ||
            (fieldType === "lookup" && !lookupTargetId)
          }
          data-setup-guide={guideCreateField ? "create-field--save" : undefined}
        >
          {pending ? t("creating") : t("createField")}
        </Button>
      </div>
    </form>
    </>
  );
}
