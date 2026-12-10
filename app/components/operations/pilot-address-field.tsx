"use client";

import { ExternalLink, Pencil, X } from "lucide-react";
import { useMemo, useRef } from "react";

import {
  addressSubfieldKey,
  formatAddressParts,
  googleMapsSearchUrl,
  readAddressParts,
  writeAddressPartsComplete,
  type AddressPartKey,
} from "@/lib/workspace/address-field";
import { PilotCountryField } from "@/components/operations/pilot-country-field";
import { formatRequiredFieldLabel } from "@/lib/operations/field-values";
import type { PilotRecordListField } from "@/lib/operations/types";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const PART_LABELS: Record<AddressPartKey, string> = {
  street: "Street",
  street2: "Street line 2",
  city: "City",
  state: "State / region",
  postal_code: "Postal code",
  country: "Country",
};

const ADDRESS_STACK_PARTS: AddressPartKey[] = ["street", "street2", "city"];
const ADDRESS_ROW_PARTS: AddressPartKey[] = ["state", "postal_code"];

type Props = {
  field: PilotRecordListField;
  values: Record<string, string>;
  canEdit: boolean;
  isEditing: boolean;
  showEditActions?: boolean;
  disabled?: boolean;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onCommitEdit: () => void;
  onValuesChange: (next: Record<string, string>) => void;
};

export function PilotAddressField({
  field,
  values,
  canEdit,
  isEditing,
  showEditActions = true,
  disabled = false,
  onStartEdit,
  onCancelEdit,
  onCommitEdit,
  onValuesChange,
}: Props) {
  const valueWrapRef = useRef<HTMLDivElement>(null);
  const parts = useMemo(
    () => readAddressParts(field.apiName, values),
    [field.apiName, values],
  );
  const formatted = formatAddressParts(parts);
  const mapsUrl = googleMapsSearchUrl(parts);

  function updatePart(part: AddressPartKey, value: string) {
    const nextParts = { ...parts, [part]: value };
    onValuesChange({
      ...values,
      ...writeAddressPartsComplete(field.apiName, nextParts),
    });
  }

  function renderPartInput(part: AddressPartKey) {
    return (
      <div key={part} className="pilot-address-editor-part">
        <Label
          htmlFor={`${field.apiName}-${part}`}
          className="pilot-address-editor-label"
        >
          {PART_LABELS[part]}
        </Label>
        <Input
          id={`${field.apiName}-${part}`}
          value={parts[part]}
          disabled={disabled}
          className="pilot-record-field-input h-8 text-[length:var(--text-sm)]"
          onChange={(event) => updatePart(part, event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              onCancelEdit();
            }
          }}
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "pilot-record-field-row pilot-record-field-row--address",
        isEditing && "pilot-record-field-row--editing",
        !canEdit && "pilot-record-field-row--readonly",
      )}
    >
      <span className="pilot-record-field-label">
        {formatRequiredFieldLabel(field.name, field.required)}
      </span>

      <div
        ref={valueWrapRef}
        className="pilot-record-field-value-wrap"
        onBlur={(event) => {
          if (!isEditing) {
            return;
          }
          const next = event.relatedTarget as Node | null;
          if (next && valueWrapRef.current?.contains(next)) {
            return;
          }
          onCommitEdit();
        }}
      >
        {isEditing ? (
          <>
            <div className="pilot-address-editor">
              {ADDRESS_STACK_PARTS.map((part) => renderPartInput(part))}
              <div className="pilot-address-editor-row">
                {ADDRESS_ROW_PARTS.map((part) => renderPartInput(part))}
              </div>
              <div className="pilot-address-editor-part pilot-address-editor-part--country">
                <Label
                  htmlFor={`${field.apiName}-country`}
                  className="pilot-address-editor-label"
                >
                  {PART_LABELS.country}
                </Label>
                <PilotCountryField
                  field={{
                    apiName: addressSubfieldKey(field.apiName, "country"),
                    name: PART_LABELS.country,
                    type: "country",
                    required: false,
                  }}
                  value={parts.country}
                  canEdit
                  isEditing
                  embedded
                  disabled={disabled}
                  onStartEdit={() => {}}
                  onCancelEdit={() => {}}
                  onCommitEdit={() => {}}
                  onChange={(value) => updatePart("country", value)}
                />
              </div>
            </div>
            {showEditActions ? (
              <div className="pilot-record-field-edit-actions">
                <button
                  type="button"
                  className="pilot-record-field-icon-btn"
                  aria-label={`Cancel editing ${field.name}`}
                  disabled={disabled}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    onCancelEdit();
                  }}
                >
                  <X className="size-3.5" strokeWidth={2} />
                </button>
              </div>
            ) : null}
          </>
        ) : (
          <>
            {formatted && mapsUrl ? (
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="pilot-record-address-link"
              >
                <span className="whitespace-pre-line">{formatted}</span>
                <ExternalLink className="size-3 shrink-0 opacity-70" aria-hidden />
              </a>
            ) : (
              <span className="pilot-record-field-value">—</span>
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
