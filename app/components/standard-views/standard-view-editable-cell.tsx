"use client";

import { Pencil, X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

import { PilotAddressField } from "@/components/operations/pilot-address-field";
import { PilotCountryField } from "@/components/operations/pilot-country-field";
import { PilotLookupField } from "@/components/operations/pilot-lookup-field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  lookupDisplayKey,
  lookupSchemaIdKey,
  stringifyFieldValue,
} from "@/lib/operations/record-display";
import { formatDateTimeForDateTimeLocalInput } from "@/lib/operations/resolve-relative-datetime";
import type { PilotRecordListField } from "@/lib/operations/types";
import { isStandardViewSystemFilterApi } from "@/lib/standard-views/system-filter-fields";
import { cn } from "@/lib/utils";
import {
  isAddressFieldType,
  readAddressParts,
  writeAddressPartsComplete,
} from "@/lib/workspace/address-field";
import {
  isAiLongTextFieldType,
  isAiScoreFieldType,
} from "@/lib/workspace/ai-field";
import {
  formatCheckboxStoredValue,
  isCheckboxFieldType,
  parseCheckboxValue,
} from "@/lib/workspace/checkbox-field";
import { isCountryFieldType } from "@/lib/workspace/country-field";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";
import { isPercentFieldType } from "@/lib/workspace/percent-field";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";
import {
  getSelectOptionsForField,
  isSelectFieldType,
} from "@/lib/workspace/select-field";

const SELECT_NONE_VALUE = "__none__";

type PopoverPosition = {
  top: number;
  left: number;
  width: number;
  placement: "below" | "above";
};

export type StandardViewCellCommitHandle = {
  commit: () => Promise<boolean>;
};

function toPilotField(field: SchemaFieldDefinition): PilotRecordListField {
  return {
    apiName: field.apiName,
    name: field.name,
    type: field.type,
    required: field.required,
    selectOptions: field.selectOptions,
    currencyCode: field.currencyCode,
    currencyDecimals: field.currencyDecimals,
    lookup: field.lookup,
    createdBy: field.createdBy,
  };
}

function stringifyCustomData(
  customData: Record<string, unknown>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(customData)) {
    out[key] = stringifyFieldValue(value);
  }
  return out;
}

export function isStandardViewListFieldEditable(
  apiName: string,
  field: SchemaFieldDefinition | undefined,
): boolean {
  if (isStandardViewSystemFilterApi(apiName)) return false;
  if (apiName === "name") return true;
  if (!field) return false;
  if (field.type === "auto_number") return false;
  if (isAiLongTextFieldType(field.type) || isAiScoreFieldType(field.type)) {
    return false;
  }
  if (field.type === "lookup" && !field.lookup) return false;
  return true;
}

function usesPopoverEditor(field: SchemaFieldDefinition | undefined, apiName: string): boolean {
  if (apiName === "name") return false;
  if (!field) return false;
  if (isAddressFieldType(field.type)) return true;
  if (field.type === "lookup") return true;
  if (isSelectFieldType(field.type)) return true;
  if (isCountryFieldType(field.type)) return true;
  if (field.type === "text_long") return true;
  return false;
}

export function buildFieldDraft(
  record: PilotRecordListItem,
  apiName: string,
  field: SchemaFieldDefinition | undefined,
): Record<string, string> {
  const customData = stringifyCustomData(record.customData);

  if (apiName === "name") {
    return { name: record.name || "" };
  }

  if (!field) {
    return { [apiName]: customData[apiName] ?? "" };
  }

  if (isAddressFieldType(field.type)) {
    return writeAddressPartsComplete(apiName, readAddressParts(apiName, customData));
  }

  if (field.type === "lookup") {
    const draft: Record<string, string> = {
      [apiName]: customData[apiName] ?? "",
    };
    const display = customData[lookupDisplayKey(apiName)];
    if (display) draft[lookupDisplayKey(apiName)] = display;
    const schemaId =
      customData[lookupSchemaIdKey(apiName)] || field.lookup?.targetSchemaId || "";
    if (schemaId) draft[lookupSchemaIdKey(apiName)] = schemaId;
    return draft;
  }

  if (isSelectFieldType(field.type)) {
    const raw = customData[apiName] ?? "";
    const options = getSelectOptionsForField(field);
    const byApi = options.find(
      (option) => option.apiName.toLowerCase() === raw.toLowerCase(),
    );
    if (byApi) return { [apiName]: byApi.apiName };
    const byLabel = options.find(
      (option) => option.label.toLowerCase() === raw.toLowerCase(),
    );
    if (byLabel) return { [apiName]: byLabel.apiName };
    return { [apiName]: raw };
  }

  if (isCountryFieldType(field.type)) {
    const raw = customData[apiName] ?? "";
    const options = getSelectOptionsForField(field);
    const byLabel = options.find(
      (option) => option.label.toLowerCase() === raw.toLowerCase(),
    );
    if (byLabel) return { [apiName]: byLabel.label };
    const byApi = options.find(
      (option) => option.apiName.toLowerCase() === raw.toLowerCase(),
    );
    if (byApi) return { [apiName]: byApi.label };
    return { [apiName]: raw };
  }

  if (field.type === "datetime") {
    const raw = customData[apiName] ?? "";
    return {
      [apiName]: raw ? formatDateTimeForDateTimeLocalInput(raw) : "",
    };
  }

  return { [apiName]: customData[apiName] ?? "" };
}

function getPopoverPosition(anchor: HTMLElement, estimatedHeight: number): PopoverPosition {
  const rect = anchor.getBoundingClientRect();
  const edgePad = 8;
  const width = Math.min(Math.max(rect.width, 280), 360);
  const spaceBelow = window.innerHeight - rect.bottom;
  const openAbove = spaceBelow < estimatedHeight + 8;
  const left = Math.min(
    Math.max(edgePad, rect.left),
    window.innerWidth - width - edgePad,
  );
  return {
    left,
    top: openAbove ? rect.top - 4 : rect.bottom + 4,
    width,
    placement: openAbove ? "above" : "below",
  };
}

function inputTypeForField(field: SchemaFieldDefinition | undefined): string {
  if (!field) return "text";
  if (
    field.type === "number" ||
    field.type === "currency" ||
    field.type === "percent"
  ) {
    return "number";
  }
  if (field.type === "date") return "date";
  if (field.type === "datetime") return "datetime-local";
  if (field.type === "email") return "email";
  if (field.type === "url") return "url";
  if (field.type === "phone") return "tel";
  return "text";
}

function StandardViewCellEditor({
  record,
  apiName,
  field,
  schemas,
  popoverMode,
  onStopEdit,
  onSave,
  onRegisterCommit,
  display,
}: {
  record: PilotRecordListItem;
  apiName: string;
  field: SchemaFieldDefinition | undefined;
  schemas?: CustomObjectSchemaListItem[];
  popoverMode: boolean;
  onStopEdit: () => void;
  onSave: (values: Record<string, string>) => Promise<boolean>;
  onRegisterCommit?: (handle: StandardViewCellCommitHandle | null) => void;
  display: ReactNode;
}) {
  const initial = buildFieldDraft(record, apiName, field);
  const snapshotRef = useRef(JSON.stringify(initial));
  const draftRef = useRef(initial);
  const [draft, setDraft] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [popoverPos, setPopoverPos] = useState<PopoverPosition | null>(null);
  const cellRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const pilotField = field ? toPilotField(field) : null;
  const fieldLabel = field?.name ?? apiName;
  const singleValue = draft[apiName] ?? "";

  const setDraftValues = useCallback((next: Record<string, string>) => {
    draftRef.current = next;
    setDraft(next);
  }, []);

  const commit = useCallback(async () => {
    if (saving) return false;
    const next = draftRef.current;
    if (JSON.stringify(next) === snapshotRef.current) {
      onStopEdit();
      return true;
    }
    setSaving(true);
    const ok = await onSave(next);
    setSaving(false);
    if (ok) {
      onStopEdit();
    }
    return ok;
  }, [onSave, onStopEdit, saving]);

  const cancel = useCallback(() => {
    if (saving) return;
    onStopEdit();
  }, [onStopEdit, saving]);

  useEffect(() => {
    onRegisterCommit?.({ commit });
    return () => onRegisterCommit?.(null);
  }, [commit, onRegisterCommit]);

  const syncPopoverPosition = useCallback(() => {
    const anchor = cellRef.current;
    if (!anchor) return;
    const height =
      field && isAddressFieldType(field.type)
        ? 320
        : field?.type === "lookup"
          ? 280
          : field?.type === "text_long"
            ? 200
            : 220;
    setPopoverPos(getPopoverPosition(anchor, height));
  }, [field]);

  useLayoutEffect(() => {
    if (!popoverMode) return;
    syncPopoverPosition();
  }, [popoverMode, syncPopoverPosition]);

  useEffect(() => {
    if (!popoverMode) return;
    const onReposition = () => syncPopoverPosition();
    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onReposition, true);
    return () => {
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onReposition, true);
    };
  }, [popoverMode, syncPopoverPosition]);

  useEffect(() => {
    if (!popoverMode) return;

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (cellRef.current?.contains(target) || popoverRef.current?.contains(target)) {
        return;
      }
      const el = event.target as HTMLElement | null;
      if (el?.closest?.("[data-slot='select-content'], [data-radix-popper-content-wrapper]")) {
        return;
      }
      void commit();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        cancel();
      }
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [popoverMode, commit, cancel]);

  function renderInCellEditor() {
    if (field && isCheckboxFieldType(field.type)) {
      return (
        <Switch
          checked={parseCheckboxValue(singleValue)}
          disabled={saving}
          aria-label={fieldLabel}
          onCheckedChange={(checked) => {
            const next = { [apiName]: formatCheckboxStoredValue(checked) };
            setDraftValues(next);
            queueMicrotask(() => {
              void commit();
            });
          }}
        />
      );
    }

    const isPercent = field ? isPercentFieldType(field.type) : false;
    const input = (
      <Input
        type={inputTypeForField(field)}
        value={singleValue}
        disabled={saving}
        autoFocus
        className={cn(
          "h-7 min-w-[6rem] text-[length:var(--text-sm)]",
          isPercent && "pr-6",
        )}
        aria-label={fieldLabel}
        onClick={(event) => event.stopPropagation()}
        onChange={(event) =>
          setDraftValues({ ...draftRef.current, [apiName]: event.target.value })
        }
        onBlur={() => {
          void commit();
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            void commit();
          }
          if (event.key === "Escape") {
            event.preventDefault();
            cancel();
          }
        }}
      />
    );

    if (isPercent) {
      return (
        <div className="relative inline-flex items-center" onClick={(e) => e.stopPropagation()}>
          {input}
          <span
            className="pointer-events-none absolute right-2 text-[length:var(--text-xs)] text-[var(--fg-3)]"
            aria-hidden
          >
            %
          </span>
        </div>
      );
    }

    return input;
  }

  function renderPopoverBody() {
    if (!pilotField) return null;

    if (field && isAddressFieldType(field.type)) {
      return (
        <div className="[&_.pilot-record-field-label]:hidden [&_.pilot-record-field-row]:block">
          <PilotAddressField
            field={pilotField}
            values={draft}
            canEdit
            isEditing
            showEditActions={false}
            disabled={saving}
            onStartEdit={() => {}}
            onCancelEdit={cancel}
            onCommitEdit={() => {
              void commit();
            }}
            onValuesChange={setDraftValues}
          />
          <div className="mt-2 flex justify-end gap-2">
            <button
              type="button"
              className="rounded-[length:var(--radius-sm)] px-2 py-1 text-[length:var(--text-xs)] text-[var(--fg-2)] hover:bg-[var(--surface-3)]"
              disabled={saving}
              onMouseDown={(event) => {
                event.preventDefault();
                cancel();
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              className="rounded-[length:var(--radius-sm)] bg-[var(--accent)] px-2 py-1 text-[length:var(--text-xs)] text-[var(--accent-fg)] hover:opacity-90"
              disabled={saving}
              onClick={() => {
                void commit();
              }}
            >
              Save
            </button>
          </div>
        </div>
      );
    }

    if (field?.type === "lookup" && pilotField.lookup) {
      return (
        <div className="[&_.pilot-record-field-label]:hidden [&_.pilot-record-field-row]:block">
          <PilotLookupField
            field={pilotField}
            values={draft}
            canEdit
            isEditing
            showEditActions={false}
            disabled={saving}
            onStartEdit={() => {}}
            onCancelEdit={cancel}
            onCommitEdit={() => {
              void commit();
            }}
            onChange={setDraftValues}
            schemas={schemas}
            canCreateLookup={false}
          />
        </div>
      );
    }

    if (field && isCountryFieldType(field.type)) {
      return (
        <div className="min-w-[16rem]">
          <PilotCountryField
            field={pilotField}
            value={singleValue}
            canEdit
            isEditing
            showEditActions={false}
            embedded
            disabled={saving}
            onStartEdit={() => {}}
            onCancelEdit={cancel}
            onCommitEdit={() => {
              void commit();
            }}
            onChange={(next) => {
              const values = { [apiName]: next };
              setDraftValues(values);
              queueMicrotask(() => {
                void commit();
              });
            }}
          />
        </div>
      );
    }

    if (field && isSelectFieldType(field.type)) {
      const options = getSelectOptionsForField(field);
      return (
        <div className="min-w-[12rem]" onClick={(e) => e.stopPropagation()}>
          <Select
            value={singleValue || SELECT_NONE_VALUE}
            onValueChange={(next) => {
              setDraftValues({
                [apiName]: next === SELECT_NONE_VALUE ? "" : next,
              });
            }}
            onOpenChange={(open) => {
              if (!open) {
                queueMicrotask(() => {
                  void commit();
                });
              }
            }}
            disabled={saving}
          >
            <SelectTrigger className="h-8 w-full" aria-label={fieldLabel}>
              <SelectValue placeholder={`Select ${fieldLabel.toLowerCase()}`} />
            </SelectTrigger>
            <SelectContent>
              {!field.required ? (
                <SelectItem value={SELECT_NONE_VALUE}>—</SelectItem>
              ) : null}
              {options.map((option) => (
                <SelectItem key={option.apiName} value={option.apiName}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      );
    }

    if (field?.type === "text_long") {
      return (
        <div className="flex min-w-[18rem] flex-col gap-2" onClick={(e) => e.stopPropagation()}>
          <textarea
            value={singleValue}
            disabled={saving}
            autoFocus
            rows={4}
            aria-label={fieldLabel}
            className="w-full resize-y rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-2 py-1.5 text-[length:var(--text-sm)] text-[var(--fg-1)] outline-none focus-visible:border-[var(--border-2)] focus-visible:shadow-[var(--shadow-focus)]"
            onChange={(event) =>
              setDraftValues({ ...draftRef.current, [apiName]: event.target.value })
            }
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                cancel();
              }
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                event.preventDefault();
                void commit();
              }
            }}
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="rounded-[length:var(--radius-sm)] px-2 py-1 text-[length:var(--text-xs)] text-[var(--fg-2)] hover:bg-[var(--surface-3)]"
              disabled={saving}
              onMouseDown={(event) => {
                event.preventDefault();
                cancel();
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              className="rounded-[length:var(--radius-sm)] bg-[var(--accent)] px-2 py-1 text-[length:var(--text-xs)] text-[var(--accent-fg)] hover:opacity-90"
              disabled={saving}
              onClick={() => {
                void commit();
              }}
            >
              Save
            </button>
          </div>
        </div>
      );
    }

    return null;
  }

  const popover =
    popoverMode && popoverPos
      ? createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={`Edit ${fieldLabel}`}
            className={cn(
              "fixed z-[10500] rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] p-[length:var(--space-3)] shadow-[var(--shadow-2)]",
              (field?.type === "text_long" ||
                (field != null && isAddressFieldType(field.type))) &&
                "max-h-[min(24rem,70vh)] overflow-y-auto",
              popoverPos.placement === "above" && "-translate-y-full",
            )}
            style={{
              top: popoverPos.top,
              left: popoverPos.left,
              width: popoverPos.width,
            }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="truncate text-[length:var(--text-xs)] font-medium text-[var(--fg-2)]">
                {fieldLabel}
              </span>
              <button
                type="button"
                className="inline-flex size-6 items-center justify-center rounded-[length:var(--radius-sm)] text-[var(--fg-3)] hover:bg-[var(--surface-3)] hover:text-[var(--fg-1)]"
                aria-label={`Cancel editing ${fieldLabel}`}
                disabled={saving}
                onMouseDown={(event) => {
                  event.preventDefault();
                  cancel();
                }}
              >
                <X className="size-3.5" strokeWidth={2} />
              </button>
            </div>
            {renderPopoverBody()}
          </div>,
          document.body,
        )
      : null;

  if (!popoverMode) {
    return (
      <div
        ref={cellRef}
        className="relative flex min-h-[1.75rem] items-center gap-1"
        onClick={(event) => event.stopPropagation()}
      >
        {renderInCellEditor()}
      </div>
    );
  }

  return (
    <div
      ref={cellRef}
      className="relative flex min-h-[1.75rem] max-w-full items-center gap-1 outline outline-1 outline-[var(--border-2)]"
    >
      <div
        className={cn(
          "min-w-0 flex-1 opacity-60",
          field != null && isAddressFieldType(field.type)
            ? "whitespace-pre-line"
            : "truncate",
        )}
      >
        {display}
      </div>
      {popover}
    </div>
  );
}

export function StandardViewEditableCell({
  record,
  apiName,
  field,
  schemas,
  canUpdate,
  canEditField = true,
  isEditing,
  onStartEdit,
  onStopEdit,
  onSave,
  onRegisterCommit,
  display,
}: {
  record: PilotRecordListItem;
  apiName: string;
  field: SchemaFieldDefinition | undefined;
  schemas?: CustomObjectSchemaListItem[];
  canUpdate: boolean;
  /** Field-level edit permission (defaults true when omitted). */
  canEditField?: boolean;
  isEditing: boolean;
  onStartEdit: () => void;
  onStopEdit: () => void;
  onSave: (values: Record<string, string>) => Promise<boolean>;
  onRegisterCommit?: (handle: StandardViewCellCommitHandle | null) => void;
  display: ReactNode;
}) {
  const editable =
    canUpdate &&
    canEditField &&
    isStandardViewListFieldEditable(apiName, field);
  const popoverMode = usesPopoverEditor(field, apiName);
  const fieldLabel = field?.name ?? apiName;
  const isAddress = field != null && isAddressFieldType(field.type);

  if (isEditing && editable) {
    return (
      <StandardViewCellEditor
        key={`${record.id}:${apiName}`}
        record={record}
        apiName={apiName}
        field={field}
        schemas={schemas}
        popoverMode={popoverMode}
        onStopEdit={onStopEdit}
        onSave={onSave}
        onRegisterCommit={onRegisterCommit}
        display={display}
      />
    );
  }

  return (
    <div
      className={cn(
        "group/cell relative flex min-h-[1.75rem] max-w-full items-center gap-1",
        editable &&
          "rounded-[length:var(--radius-sm)] hover:outline hover:outline-1 hover:outline-[var(--border-2)]",
      )}
    >
      <div
        className={cn(
          "min-w-0 flex-1",
          isAddress ? "whitespace-pre-line" : "truncate",
        )}
      >
        {display}
      </div>
      {editable ? (
        <button
          type="button"
          className="inline-flex size-6 shrink-0 items-center justify-center rounded-[length:var(--radius-sm)] bg-[var(--surface-3)] text-[var(--fg-1)] opacity-0 shadow-sm transition-opacity group-hover/cell:opacity-100 focus-visible:opacity-100"
          aria-label={`Edit ${fieldLabel}`}
          onClick={(event) => {
            event.stopPropagation();
            onStartEdit();
          }}
        >
          <Pencil className="size-3" strokeWidth={2} />
        </button>
      ) : null}
    </div>
  );
}
