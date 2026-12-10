"use client";

import * as React from "react";
import {
  EyeOff,
  GripVertical,
  Link2,
  Pencil,
  Trash2,
} from "lucide-react";
import { useTranslations } from "next-intl";

import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { isPicklistFieldType } from "@/lib/workspace/select-field";
import { localizedFieldTypeDisplay } from "@/lib/workspace/localized-field-type";
import { getFormEligibleFields } from "@/lib/workspace/web-forms";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";
import {
  DEFAULT_WEB_FORM_SUBMIT_LABEL,
  DEFAULT_WEB_FORM_SUCCESS_MESSAGE,
  localizedWebFormCopy,
  type WebFormDefinition,
  type WebFormField,
} from "@/lib/workspace/web-form-types";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

type WebFormBuilderProps = {
  schema: CustomObjectSchemaListItem;
  definition: WebFormDefinition;
  onDefinitionChange: (definition: WebFormDefinition) => void;
  disabled?: boolean;
};

function reorderFormFields(fields: WebFormField[], dragId: string, dropId: string): WebFormField[] {
  const fromIndex = fields.findIndex((field) => field.id === dragId);
  const toIndex = fields.findIndex((field) => field.id === dropId);
  if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) {
    return fields;
  }

  const next = [...fields];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved!);
  return next;
}

function newFormField(fieldApiName: string): WebFormField {
  return {
    id: crypto.randomUUID(),
    fieldApiName,
    width: "full",
  };
}

function DefaultValueField({
  field,
  schemaField,
  onChange,
}: {
  field: WebFormField;
  schemaField: SchemaFieldDefinition | undefined;
  onChange: (value: string) => void;
}) {
  const t = useTranslations("configure.formsEditor");
  const selectOptions = schemaField?.selectOptions ?? [];
  const isPicklist = schemaField && isPicklistFieldType(schemaField.type);

  return (
    <div className="flex flex-col gap-[length:var(--space-2)]">
      <Label htmlFor="field-default">{t("defaultValue")}</Label>
      <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
        {field.hidden ? t("defaultHiddenHint") : t("defaultVisibleHint")}
      </p>
      {isPicklist && selectOptions.length > 0 ? (
        <Select
          value={field.defaultValue ?? "__none__"}
          onValueChange={(value) => onChange(value === "__none__" ? "" : value)}
        >
          <SelectTrigger id="field-default">
            <SelectValue placeholder={t("noDefault")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__none__">{t("noDefault")}</SelectItem>
            {selectOptions.map((option) => (
              <SelectItem key={option.apiName} value={option.apiName}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : schemaField && isPicklistFieldType(schemaField.type) ? (
        <Input
          id="field-default"
          value={field.defaultValue ?? ""}
          onChange={(event) => onChange(event.target.value)}
          placeholder={t("picklistApiPlaceholder")}
          className="font-mono text-[length:var(--text-sm)]"
        />
      ) : schemaField?.type === "checkbox" ? (
        <Select
          value={field.defaultValue ?? "__none__"}
          onValueChange={(value) => onChange(value === "__none__" ? "" : value)}
        >
          <SelectTrigger id="field-default">
            <SelectValue placeholder={t("noDefault")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__none__">{t("noDefault")}</SelectItem>
            <SelectItem value="true">{t("checked")}</SelectItem>
            <SelectItem value="false">{t("unchecked")}</SelectItem>
          </SelectContent>
        </Select>
      ) : (
        <Input
          id="field-default"
          value={field.defaultValue ?? ""}
          onChange={(event) => onChange(event.target.value)}
          placeholder={field.hidden ? t("requiredForHidden") : t("optional")}
        />
      )}
    </div>
  );
}

export function WebFormBuilder({
  schema,
  definition,
  onDefinitionChange,
  disabled = false,
}: WebFormBuilderProps) {
  const t = useTranslations("configure.formsEditor");
  const tFieldTypes = useTranslations("configure.fieldTypes");
  const eligibleFields = React.useMemo(() => getFormEligibleFields(schema), [schema]);
  const schemaFieldByApi = React.useMemo(
    () => new Map(schema.fields.map((field) => [field.apiName, field])),
    [schema.fields],
  );

  const usedApiNames = new Set(definition.fields.map((field) => field.fieldApiName));
  const paletteFields = eligibleFields.filter((field) => !usedApiNames.has(field.apiName));

  const [selectedFieldId, setSelectedFieldId] = React.useState<string | null>(
    definition.fields[0]?.id ?? null,
  );
  const [dragFieldId, setDragFieldId] = React.useState<string | null>(null);
  const [paletteDragApiName, setPaletteDragApiName] = React.useState<string | null>(null);

  const selectedField = definition.fields.find((field) => field.id === selectedFieldId) ?? null;
  const submitLabel = localizedWebFormCopy(
    definition.submitLabel,
    DEFAULT_WEB_FORM_SUBMIT_LABEL,
    t("defaultSubmit"),
  );
  const successMessage = localizedWebFormCopy(
    definition.successMessage,
    DEFAULT_WEB_FORM_SUCCESS_MESSAGE,
    t("defaultSuccess"),
  );

  function fieldTypeName(type: string): string {
    return localizedFieldTypeDisplay(type, null, tFieldTypes);
  }

  function patchDefinition(patch: Partial<WebFormDefinition>) {
    if (disabled) {
      return;
    }
    onDefinitionChange({ ...definition, ...patch });
  }

  function patchField(fieldId: string, patch: Partial<WebFormField>) {
    if (disabled) {
      return;
    }
    onDefinitionChange({
      ...definition,
      fields: definition.fields.map((field) =>
        field.id === fieldId ? { ...field, ...patch } : field,
      ),
    });
  }

  function addFieldFromPalette(apiName: string) {
    if (disabled || usedApiNames.has(apiName)) {
      return;
    }
    const nextField = newFormField(apiName);
    onDefinitionChange({
      ...definition,
      fields: [...definition.fields, nextField],
    });
    setSelectedFieldId(nextField.id);
  }

  function removeField(fieldId: string) {
    if (disabled) {
      return;
    }
    const nextFields = definition.fields.filter((field) => field.id !== fieldId);
    onDefinitionChange({ ...definition, fields: nextFields });
    if (selectedFieldId === fieldId) {
      setSelectedFieldId(nextFields[0]?.id ?? null);
    }
  }

  function handleCanvasDrop(event: React.DragEvent) {
    event.preventDefault();
    if (disabled) {
      return;
    }
    if (paletteDragApiName) {
      addFieldFromPalette(paletteDragApiName);
      setPaletteDragApiName(null);
      return;
    }

    if (dragFieldId) {
      const dropTarget = (event.target as HTMLElement).closest("[data-form-field-id]");
      const dropId = dropTarget?.getAttribute("data-form-field-id");
      if (dropId && dropId !== dragFieldId) {
        onDefinitionChange({
          ...definition,
          fields: reorderFormFields(definition.fields, dragFieldId, dropId),
        });
      }
      setDragFieldId(null);
    }
  }

  return (
    <div
      className={cn(
        "grid min-h-[36rem] grid-cols-1 gap-[length:var(--space-4)] xl:grid-cols-[16rem_minmax(0,1fr)_18rem]",
        disabled && "pointer-events-none opacity-60",
      )}
      aria-disabled={disabled}
    >
      <aside className="rounded-[length:var(--radius-lg)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-4)]">
        <h3 className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
          {t("objectFields")}
        </h3>
        <p className="mt-1 text-[length:var(--text-xs)] text-[var(--fg-3)]">{t("dragOntoForm")}</p>
        <ul className="mt-[length:var(--space-3)] flex flex-col gap-[length:var(--space-2)]">
          {paletteFields.length === 0 ? (
            <li className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
              {t("allFieldsOnForm")}
            </li>
          ) : (
            paletteFields.map((field) => (
              <li key={field.apiName}>
                <button
                  type="button"
                  draggable
                  onDragStart={() => setPaletteDragApiName(field.apiName)}
                  onDragEnd={() => setPaletteDragApiName(null)}
                  onClick={() => addFieldFromPalette(field.apiName)}
                  className="flex w-full cursor-grab items-center justify-between rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-0)] px-[length:var(--space-3)] py-[length:var(--space-2)] text-left text-[length:var(--text-sm)] hover:border-[var(--border-2)]"
                >
                  <span>{field.name}</span>
                  <span className="text-[length:var(--text-2xs)] text-[var(--fg-3)]">
                    {fieldTypeName(field.type)}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      </aside>

      <section
        className="rounded-[length:var(--radius-lg)] border border-[var(--border-1)] bg-[var(--surface-0)] p-[length:var(--space-5)]"
        onDragOver={(event) => event.preventDefault()}
        onDrop={handleCanvasDrop}
      >
        <div className="mb-[length:var(--space-4)] flex flex-col gap-[length:var(--space-2)]">
          <Label htmlFor="form-header">{t("introText")}</Label>
          <textarea
            id="form-header"
            value={definition.headerHtml ?? ""}
            onChange={(event) => patchDefinition({ headerHtml: event.target.value })}
            rows={3}
            placeholder={t("introPlaceholder")}
            className="w-full rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] px-[length:var(--space-3)] py-[length:var(--space-2)] text-[length:var(--text-sm)]"
          />
        </div>

        {definition.fields.length === 0 ? (
          <div className="flex min-h-[12rem] items-center justify-center rounded-[length:var(--radius-md)] border border-dashed border-[var(--border-2)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
            {t("canvasEmpty")}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-[length:var(--space-3)] md:grid-cols-2">
            {definition.fields.map((field) => {
              const schemaField = schemaFieldByApi.get(field.fieldApiName);
              const label = field.label?.trim() || schemaField?.name || field.fieldApiName;
              const required =
                field.required === true || (field.required !== false && schemaField?.required);

              return (
                <div
                  key={field.id}
                  data-form-field-id={field.id}
                  draggable
                  onDragStart={() => setDragFieldId(field.id)}
                  onDragEnd={() => setDragFieldId(null)}
                  onClick={() => setSelectedFieldId(field.id)}
                  className={cn(
                    "group relative rounded-[length:var(--radius-md)] border p-[length:var(--space-3)] transition-colors",
                    field.width === "half" ? "md:col-span-1" : "md:col-span-2",
                    field.hidden && "border-dashed bg-[var(--surface-1)]",
                    selectedFieldId === field.id
                      ? "border-[var(--fg-1)] ring-1 ring-[var(--fg-1)]"
                      : "border-[var(--border-1)] hover:border-[var(--border-2)]",
                  )}
                >
                  <div className="mb-[length:var(--space-2)] flex items-center justify-between gap-[length:var(--space-2)]">
                    <div className="flex items-center gap-[length:var(--space-2)] text-[length:var(--text-xs)] text-[var(--fg-3)]">
                      <GripVertical className="size-3.5 cursor-grab" aria-hidden />
                      {field.hidden ? (
                        <span className="inline-flex items-center gap-1 text-[var(--fg-2)]">
                          <EyeOff className="size-3.5" aria-hidden />
                          {t("hidden")}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <span className="size-1.5 rounded-full bg-[var(--success)]" aria-hidden />
                          {t("connected")}
                        </span>
                      )}
                      <span className="font-mono">{field.fieldApiName}</span>
                    </div>
                    <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                      <button
                        type="button"
                        className="rounded p-1 hover:bg-[var(--surface-2)]"
                        aria-label={t("editFieldAria")}
                        onClick={(event) => {
                          event.stopPropagation();
                          setSelectedFieldId(field.id);
                        }}
                      >
                        <Pencil className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        className="rounded p-1 hover:bg-[var(--surface-2)]"
                        aria-label={t("removeFieldAria")}
                        onClick={(event) => {
                          event.stopPropagation();
                          removeField(field.id);
                        }}
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </div>

                  {field.hidden ? (
                    <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">
                      {t("notShownToVisitors")}
                      {field.defaultValue
                        ? t("hiddenDefault", { value: field.defaultValue })
                        : t("hiddenSetDefault")}
                    </p>
                  ) : (
                    <>
                      <label className="mb-1 block text-[length:var(--text-sm)] font-medium text-[var(--fg-1)]">
                        {label}
                        {required ? <span className="text-[var(--danger)]"> *</span> : null}
                      </label>
                      {field.helpText ? (
                        <p className="mb-2 text-[length:var(--text-xs)] text-[var(--fg-3)]">
                          {field.helpText}
                        </p>
                      ) : null}
                      <Input
                        readOnly
                        placeholder={
                          field.defaultValue ||
                          field.placeholder ||
                          (schemaField ? fieldTypeName(schemaField.type) : t("valueFallback"))
                        }
                        className="pointer-events-none bg-[var(--surface-1)]"
                      />
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-[length:var(--space-5)] flex justify-end">
          <button
            type="button"
            className="rounded-[length:var(--radius-md)] bg-[var(--accent)] px-[length:var(--space-4)] py-[length:var(--space-2)] text-[length:var(--text-sm)] font-medium text-white"
          >
            {submitLabel}
          </button>
        </div>
      </section>

      <aside className="rounded-[length:var(--radius-lg)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-4)]">
        <h3 className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
          {t("editField")}
        </h3>

        {!selectedField ? (
          <p className="mt-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
            {t("selectFieldHint")}
          </p>
        ) : (
          <div className="mt-[length:var(--space-4)] flex flex-col gap-[length:var(--space-4)]">
            <div className="flex items-center gap-2 rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-0)] px-[length:var(--space-3)] py-[length:var(--space-2)] text-[length:var(--text-xs)] text-[var(--fg-3)]">
              <Link2 className="size-3.5" aria-hidden />
              {t("mappedTo", { apiName: selectedField.fieldApiName })}
            </div>

            <div className="flex items-center justify-between gap-[length:var(--space-3)]">
              <div className="flex flex-col gap-0.5">
                <Label htmlFor="field-hidden">{t("hiddenField")}</Label>
                <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
                  {t("hiddenFieldHint")}
                </p>
              </div>
              <Switch
                id="field-hidden"
                checked={selectedField.hidden === true}
                onCheckedChange={(checked) =>
                  patchField(selectedField.id, { hidden: checked ? true : undefined })
                }
              />
            </div>

            <DefaultValueField
              field={selectedField}
              schemaField={schemaFieldByApi.get(selectedField.fieldApiName)}
              onChange={(defaultValue) =>
                patchField(selectedField.id, { defaultValue: defaultValue || undefined })
              }
            />

            <div className="flex flex-col gap-[length:var(--space-2)]">
              <Label htmlFor="field-label">{t("label")}</Label>
              <Input
                id="field-label"
                value={selectedField.label ?? ""}
                onChange={(event) =>
                  patchField(selectedField.id, { label: event.target.value || undefined })
                }
                placeholder={schemaFieldByApi.get(selectedField.fieldApiName)?.name}
              />
            </div>

            <div className="flex flex-col gap-[length:var(--space-2)]">
              <Label htmlFor="field-placeholder">{t("placeholder")}</Label>
              <Input
                id="field-placeholder"
                value={selectedField.placeholder ?? ""}
                onChange={(event) =>
                  patchField(selectedField.id, { placeholder: event.target.value || undefined })
                }
                placeholder={t("placeholderHint")}
              />
            </div>

            <div className="flex flex-col gap-[length:var(--space-2)]">
              <Label htmlFor="field-help">{t("helpText")}</Label>
              <Input
                id="field-help"
                value={selectedField.helpText ?? ""}
                onChange={(event) =>
                  patchField(selectedField.id, { helpText: event.target.value || undefined })
                }
              />
            </div>

            {selectedField.hidden ? null : (
              <>
                <div className="flex items-center justify-between gap-[length:var(--space-3)]">
                  <Label htmlFor="field-required">{t("required")}</Label>
                  <Switch
                    id="field-required"
                    checked={selectedField.required === true}
                    onCheckedChange={(checked) =>
                      patchField(selectedField.id, { required: checked ? true : undefined })
                    }
                  />
                </div>

                <div className="flex flex-col gap-[length:var(--space-2)]">
                  <Label htmlFor="field-width">{t("width")}</Label>
                  <Select
                    value={selectedField.width}
                    onValueChange={(value: "full" | "half") =>
                      patchField(selectedField.id, { width: value })
                    }
                  >
                    <SelectTrigger id="field-width">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="full">{t("fullWidth")}</SelectItem>
                      <SelectItem value="half">{t("halfWidth")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}
          </div>
        )}

        <div className="mt-[length:var(--space-6)] flex flex-col gap-[length:var(--space-3)] border-t border-[var(--border-1)] pt-[length:var(--space-4)]">
          <div className="flex flex-col gap-[length:var(--space-2)]">
            <Label htmlFor="submit-label">{t("submitButton")}</Label>
            <Input
              id="submit-label"
              value={submitLabel}
              onChange={(event) => patchDefinition({ submitLabel: event.target.value })}
            />
          </div>
          <div className="flex flex-col gap-[length:var(--space-2)]">
            <Label htmlFor="success-message">{t("successMessage")}</Label>
            <Input
              id="success-message"
              value={successMessage}
              onChange={(event) => patchDefinition({ successMessage: event.target.value })}
            />
          </div>
        </div>
      </aside>
    </div>
  );
}
