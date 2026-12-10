"use client";

import { Pencil, X } from "lucide-react";
import { useLocale } from "next-intl";

import { PilotAddressField } from "@/components/operations/pilot-address-field";
import { PilotAiLongTextField } from "@/components/operations/pilot-ai-long-text-field";
import { PilotAiScoreField } from "@/components/operations/pilot-ai-score-field";
import { PilotCountryField } from "@/components/operations/pilot-country-field";
import { PilotLookupField } from "@/components/operations/pilot-lookup-field";
import { isAddressFieldType } from "@/lib/workspace/address-field";
import { isCountryFieldType } from "@/lib/workspace/country-field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  formatCheckboxDisplay,
  formatCheckboxStoredValue,
  isCheckboxFieldType,
  parseCheckboxValue,
} from "@/lib/workspace/checkbox-field";
import { formatCurrencyAmount } from "@/lib/workspace/currency-field";
import { formatPercentAmount, isPercentFieldType } from "@/lib/workspace/percent-field";
import {
  isAiLongTextFieldType,
  isAiScoreFieldType,
} from "@/lib/workspace/ai-field";
import { formatRequiredFieldLabel } from "@/lib/operations/field-values";
import { getSelectLabelsForPilotField } from "@/lib/operations/record-display";
import {
  formatFieldDateForDisplay,
  formatFieldDateTimeForDisplay,
} from "@/lib/format/field-datetime";
import type { AppLocale } from "@/i18n/config";
import { formatDateTimeForDateTimeLocalInput } from "@/lib/operations/resolve-relative-datetime";
import {
  isSetReminderEnabled,
  valuesAfterSetReminderToggle,
} from "@/lib/operations/task-reminder-fields";
import type { PilotRecordListField } from "@/lib/operations/types";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import {
  REMINDER_AT_FIELD_API_NAME,
  SET_REMINDER_FIELD_API_NAME,
} from "@/lib/workspace/users-schema";
import { cn } from "@/lib/utils";

const SELECT_NONE_VALUE = "__none__";

function hrefForUrlField(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed || trimmed === "—") {
    return null;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if (/^[\w.-]+\.[a-z]{2,}/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return null;
}

type Props = {
  field: PilotRecordListField;
  workspaceDefaultCurrency?: string;
  value: string;
  values: Record<string, string>;
  canEdit: boolean;
  isEditing: boolean;
  /** When false (e.g. create review), fields stay editable without per-field pencil/check. */
  showEditActions?: boolean;
  disabled?: boolean;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onCommitEdit: () => void;
  onChange: (value: string) => void;
  onValuesChange?: (next: Record<string, string>) => void;
  schemas?: CustomObjectSchemaListItem[];
  onOpenLinkedRecord?: (targetSchemaId: string, recordId: string) => void;
  canCreateLookup?: boolean;
  onCreateLookupRecord?: () => void;
  canRegenerateAi?: boolean;
  aiConfigured?: boolean;
  onRegenerateAiField?: (fieldApiName: string) => void;
  regeneratingAiField?: string | null;
};

function formatCurrencyDisplay(
  field: PilotRecordListField,
  value: string,
  workspaceDefaultCurrency?: string,
): string {
  const formatted = formatCurrencyAmount(value, {
    currencyCode: field.currencyCode,
    currencyDecimals: field.currencyDecimals,
    workspaceDefaultCurrency,
  });
  return formatted || "—";
}

function CancelEditButton({
  fieldName,
  disabled,
  onCancelEdit,
}: {
  fieldName: string;
  disabled: boolean;
  onCancelEdit: () => void;
}) {
  return (
    <button
      type="button"
      className="pilot-record-field-icon-btn"
      aria-label={`Cancel editing ${fieldName}`}
      disabled={disabled}
      onMouseDown={(event) => {
        event.preventDefault();
        onCancelEdit();
      }}
    >
      <X className="size-3.5" strokeWidth={2} />
    </button>
  );
}

export function PilotRecordFieldRow({
  field,
  workspaceDefaultCurrency,
  value,
  values,
  canEdit,
  isEditing,
  showEditActions = true,
  disabled = false,
  onStartEdit,
  onCancelEdit,
  onCommitEdit,
  onChange,
  onValuesChange,
  schemas,
  onOpenLinkedRecord,
  canCreateLookup,
  onCreateLookupRecord,
  canRegenerateAi = false,
  aiConfigured = true,
  onRegenerateAiField,
  regeneratingAiField = null,
}: Props) {
  const locale: AppLocale = useLocale() === "fr" ? "fr" : "en";
  if (
    field.apiName === REMINDER_AT_FIELD_API_NAME &&
    !isSetReminderEnabled(values)
  ) {
    return null;
  }

  if (isAiLongTextFieldType(field.type)) {
    return (
      <PilotAiLongTextField
        field={field}
        values={values}
        canRegenerate={canRegenerateAi && Boolean(onRegenerateAiField)}
        aiConfigured={aiConfigured}
        isRegenerating={regeneratingAiField === field.apiName}
        onRegenerate={() => onRegenerateAiField?.(field.apiName)}
      />
    );
  }

  if (isAiScoreFieldType(field.type)) {
    return (
      <PilotAiScoreField
        field={field}
        values={values}
        canRegenerate={canRegenerateAi && Boolean(onRegenerateAiField)}
        aiConfigured={aiConfigured}
        isRegenerating={regeneratingAiField === field.apiName}
        onRegenerate={() => onRegenerateAiField?.(field.apiName)}
      />
    );
  }

  if (isAddressFieldType(field.type)) {
    return (
      <PilotAddressField
        field={field}
        values={values}
        canEdit={canEdit}
        isEditing={isEditing}
        showEditActions={showEditActions}
        disabled={disabled}
        onStartEdit={onStartEdit}
        onCancelEdit={onCancelEdit}
        onCommitEdit={onCommitEdit}
        onValuesChange={(next) => onValuesChange?.(next)}
      />
    );
  }

  if (isCountryFieldType(field.type)) {
    return (
      <PilotCountryField
        field={field}
        value={value}
        canEdit={canEdit}
        isEditing={isEditing}
        showEditActions={showEditActions}
        disabled={disabled}
        onStartEdit={onStartEdit}
        onCancelEdit={onCancelEdit}
        onCommitEdit={onCommitEdit}
        onChange={onChange}
      />
    );
  }

  if (field.type === "lookup" && field.lookup) {
    return (
      <PilotLookupField
        field={field}
        values={values}
        canEdit={canEdit}
        isEditing={isEditing}
        showEditActions={showEditActions}
        disabled={disabled}
        onStartEdit={onStartEdit}
        onCancelEdit={onCancelEdit}
        onCommitEdit={onCommitEdit}
        onChange={(next) => onValuesChange?.(next)}
        schemas={schemas}
        onOpenLinkedRecord={onOpenLinkedRecord}
        canCreateLookup={canCreateLookup}
        onCreateLookupRecord={onCreateLookupRecord}
      />
    );
  }

  const selectOptions = getSelectLabelsForPilotField(field);
  const isPicklist = selectOptions.length > 0;
  const isCheckbox = isCheckboxFieldType(field.type);
  const isPercent = isPercentFieldType(field.type);
  const reminderAtRequired =
    field.apiName === REMINDER_AT_FIELD_API_NAME && isSetReminderEnabled(values);
  const editorValue =
    field.type === "datetime" ? formatDateTimeForDateTimeLocalInput(value) : value;
  const displayValue = isCheckbox
    ? formatCheckboxDisplay(value) || "—"
    : field.type === "currency"
      ? formatCurrencyDisplay(field, value, workspaceDefaultCurrency)
      : isPercent
        ? formatPercentAmount(value) || "—"
        : field.type === "date"
          ? formatFieldDateForDisplay(value, locale) || "—"
          : field.type === "datetime"
            ? formatFieldDateTimeForDisplay(value, locale) || "—"
            : value.trim() || "—";
  const urlHref = field.type === "url" ? hrefForUrlField(value) : null;
  const inputType =
    field.type === "number" || field.type === "currency" || field.type === "percent"
      ? "number"
      : field.type === "date"
        ? "date"
        : field.type === "datetime"
          ? "datetime-local"
          : field.type === "email"
            ? "email"
            : field.type === "url"
              ? "url"
            : "text";

  return (
    <div
      className={cn(
        "pilot-record-field-row",
        isEditing && "pilot-record-field-row--editing",
        !canEdit && "pilot-record-field-row--readonly",
      )}
    >
      <span className="pilot-record-field-label">
        {formatRequiredFieldLabel(field.name, field.required || reminderAtRequired)}
      </span>

      <div className="pilot-record-field-value-wrap">
        {isEditing ? (
          <>
            {isCheckbox ? (
              <Switch
                checked={parseCheckboxValue(value)}
                disabled={disabled}
                aria-label={field.name}
                onCheckedChange={(checked) => {
                  if (field.apiName === SET_REMINDER_FIELD_API_NAME) {
                    const next = valuesAfterSetReminderToggle(values, checked);
                    if (onValuesChange) {
                      onValuesChange(next);
                    } else {
                      onChange(formatCheckboxStoredValue(checked));
                    }
                  } else {
                    onChange(formatCheckboxStoredValue(checked));
                  }
                  // Let draft ref update before persist.
                  queueMicrotask(() => onCommitEdit());
                }}
              />
            ) : isPicklist ? (
              <Select
                value={value || SELECT_NONE_VALUE}
                onValueChange={(next) =>
                  onChange(next === SELECT_NONE_VALUE ? "" : next)
                }
                onOpenChange={(open) => {
                  if (!open) {
                    // After value change (if any) has updated the draft ref.
                    queueMicrotask(() => onCommitEdit());
                  }
                }}
                disabled={disabled}
              >
                <SelectTrigger
                  className="pilot-record-field-input h-7 w-full min-w-0"
                  aria-label={field.name}
                >
                  <SelectValue placeholder={`Select ${field.name.toLowerCase()}`} />
                </SelectTrigger>
                <SelectContent>
                  {!field.required ? (
                    <SelectItem value={SELECT_NONE_VALUE}>—</SelectItem>
                  ) : null}
                  {selectOptions.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : isPercent ? (
              <div className="pilot-record-percent-input-wrap">
                <Input
                  type={inputType}
                  value={value}
                  disabled={disabled}
                  className="pilot-record-field-input pilot-record-field-input--percent h-7"
                  aria-label={field.name}
                  onChange={(event) => onChange(event.target.value)}
                  onBlur={() => onCommitEdit()}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      onCommitEdit();
                    }
                    if (event.key === "Escape") {
                      event.preventDefault();
                      onCancelEdit();
                    }
                  }}
                />
                <span className="pilot-record-percent-suffix" aria-hidden="true">
                  %
                </span>
              </div>
            ) : (
              <Input
                type={inputType}
                value={editorValue}
                disabled={disabled}
                autoFocus={showEditActions}
                className="pilot-record-field-input h-7"
                aria-label={field.name}
                required={reminderAtRequired}
                onChange={(event) => onChange(event.target.value)}
                onBlur={() => onCommitEdit()}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    onCommitEdit();
                  }
                  if (event.key === "Escape") {
                    event.preventDefault();
                    onCancelEdit();
                  }
                }}
              />
            )}
            {showEditActions ? (
              <div className="pilot-record-field-edit-actions">
                <CancelEditButton
                  fieldName={field.name}
                  disabled={disabled}
                  onCancelEdit={onCancelEdit}
                />
              </div>
            ) : null}
          </>
        ) : (
          <>
            {urlHref ? (
              <a
                href={urlHref}
                target="_blank"
                rel="noopener noreferrer"
                className="pilot-record-lookup-link"
              >
                {displayValue}
              </a>
            ) : (
              <span className="pilot-record-field-value">{displayValue}</span>
            )}
            {canEdit && showEditActions ? (
              <button
                type="button"
                className="pilot-record-field-icon-btn"
                aria-label={`Edit ${field.name}`}
                disabled={disabled}
                onClick={onStartEdit}
              >
                <Pencil className="size-3.5" strokeWidth={1.75} />
              </button>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
