"use client";

import { ChevronDown, Pencil, Plus, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import { PilotLookupSpinner } from "@/components/operations/pilot-lookup-spinner";
import { formatRequiredFieldLabel } from "@/lib/operations/field-values";
import { invalidateLookupOptions } from "@/lib/operations/lookup-options-cache";
import { usePagedLookup } from "@/lib/operations/use-paged-lookup";
import {
  getLookupDisplayName,
  lookupDisplayKey,
  lookupSchemaIdKey,
} from "@/lib/operations/record-display";
import { resolveLookupTargetSchemaId } from "@/lib/operations/resolve-lookup-target";
import type { PilotRecordListField } from "@/lib/operations/types";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { cn } from "@/lib/utils";

type LookupOption = { id: string; name: string };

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
  onChange: (next: Record<string, string>) => void;
  schemas?: CustomObjectSchemaListItem[];
  onOpenLinkedRecord?: (targetSchemaId: string, recordId: string) => void;
  canCreateLookup?: boolean;
  onCreateLookupRecord?: () => void;
};

export function PilotLookupField({
  field,
  values,
  canEdit,
  isEditing,
  showEditActions = true,
  disabled = false,
  onStartEdit,
  onCancelEdit,
  onCommitEdit,
  onChange,
  schemas = [],
  onOpenLinkedRecord,
  canCreateLookup = false,
  onCreateLookupRecord,
}: Props) {
  const targetSchemaId = useMemo(
    () => resolveLookupTargetSchemaId(field, schemas),
    [field, schemas],
  );
  const recordId = values[field.apiName]?.trim() ?? "";
  const displayName =
    values[lookupDisplayKey(field.apiName)]?.trim() ||
    getLookupDisplayName(values, field.apiName) ||
    "";

  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [inputQuery, setInputQuery] = useState(displayName);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  /** True after the user types in the input; chevron browse keeps this false. */
  const [userIsSearching, setUserIsSearching] = useState(false);
  const [prevIsEditing, setPrevIsEditing] = useState(isEditing);

  const trimmed = inputQuery.trim();
  const filterQuery =
    userIsSearching && trimmed.length > 0 ? trimmed : undefined;
  const {
    records: options,
    isLoading,
    isLoadingMore,
    hasMore,
    onListScroll,
  } = usePagedLookup({
    targetSchemaId,
    fieldApiName: field.apiName,
    query: filterQuery,
    enabled: Boolean(isEditing && dropdownOpen && targetSchemaId),
    prefetch: Boolean(isEditing && targetSchemaId),
  });
  if (isEditing !== prevIsEditing) {
    setPrevIsEditing(isEditing);
    if (!isEditing) {
      if (dropdownOpen) setDropdownOpen(false);
      if (userIsSearching) setUserIsSearching(false);
    } else {
      if (inputQuery !== displayName) setInputQuery(displayName);
      if (userIsSearching) setUserIsSearching(false);
    }
  }

  useEffect(() => {
    if (!isEditing || userIsSearching || recordId) {
      return;
    }
    if (displayName && inputQuery !== displayName) {
      setInputQuery(displayName);
    }
  }, [displayName, inputQuery, isEditing, recordId, userIsSearching]);

  const onCommitEditRef = useRef(onCommitEdit);
  onCommitEditRef.current = onCommitEdit;

  useEffect(() => {
    if (!isEditing && !dropdownOpen) {
      return;
    }

    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (rootRef.current?.contains(target)) {
        return;
      }
      const row = rootRef.current?.closest(".pilot-record-field-row");
      if (row?.contains(target)) {
        setDropdownOpen(false);
        return;
      }
      setDropdownOpen(false);
      if (isEditing) {
        onCommitEditRef.current();
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [dropdownOpen, isEditing]);

  function openDropdown(browseAll = false) {
    if (browseAll) {
      setUserIsSearching(false);
    }
    setDropdownOpen(true);
  }

  function toggleDropdown() {
    if (dropdownOpen) {
      setDropdownOpen(false);
      return;
    }
    openDropdown(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  function applySelection(option: LookupOption) {
    onChange({
      ...values,
      [field.apiName]: option.id,
      [lookupDisplayKey(field.apiName)]: option.name,
      [lookupSchemaIdKey(field.apiName)]: targetSchemaId ?? "",
    });
    setInputQuery(option.name);
    setDropdownOpen(false);
    onCommitEdit();
  }

  function clearSelection() {
    if (field.required) {
      return;
    }
    onChange({
      ...values,
      [field.apiName]: "",
      [lookupDisplayKey(field.apiName)]: "",
      [lookupSchemaIdKey(field.apiName)]: targetSchemaId ?? "",
    });
    setInputQuery("");
    setDropdownOpen(false);
    onCommitEdit();
  }

  const showLink = Boolean(recordId && displayName && onOpenLinkedRecord && targetSchemaId);

  const selectedInList =
    recordId && !options.some((option) => option.id === recordId) && displayName
      ? [{ id: recordId, name: displayName }]
      : [];

  const listOptions = [
    ...selectedInList,
    ...options.filter((option) => option.id !== recordId),
  ];

  const isSearching = userIsSearching && inputQuery.trim().length > 0;

  return (
    <LookupFieldRowShell
      field={field}
      canEdit={canEdit}
      isEditing={isEditing}
      showEditActions={showEditActions}
      disabled={disabled}
      onStartEdit={onStartEdit}
      onCancelEdit={onCancelEdit}
      onCommitEdit={onCommitEdit}
      isEditingContent={
        <div ref={rootRef} className="pilot-lookup-wrap">
          <div
            className={cn(
              "pilot-lookup-control",
              dropdownOpen && "pilot-lookup-control--open",
            )}
          >
            <input
              ref={inputRef}
              type="text"
              value={inputQuery}
              disabled={disabled || !targetSchemaId}
              className="pilot-lookup-input"
              placeholder={`Search ${field.name.toLowerCase()}…`}
              aria-label={field.name}
              aria-expanded={dropdownOpen}
              aria-controls={listboxId}
              aria-autocomplete="list"
              role="combobox"
              onChange={(event) => {
                setUserIsSearching(true);
                setInputQuery(event.target.value);
                openDropdown();
              }}
              onFocus={() => openDropdown()}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  setDropdownOpen(false);
                  onCancelEdit();
                }
              }}
            />
            {canCreateLookup && onCreateLookupRecord ? (
              <button
                type="button"
                className="pilot-lookup-create"
                aria-label={`Create new ${field.name.toLowerCase()}`}
                disabled={disabled || !targetSchemaId}
                onClick={() => {
                  if (targetSchemaId) {
                    invalidateLookupOptions(targetSchemaId);
                  }
                  setDropdownOpen(false);
                  onCreateLookupRecord();
                }}
              >
                <Plus className="size-3.5" strokeWidth={2} />
              </button>
            ) : null}
            <button
              type="button"
              className="pilot-lookup-chevron"
              aria-label={dropdownOpen ? "Hide options" : `Browse ${field.name.toLowerCase()}`}
              aria-expanded={dropdownOpen}
              disabled={disabled || !targetSchemaId}
              onClick={toggleDropdown}
            >
              <ChevronDown
                className={cn(
                  "size-3.5 transition-transform",
                  dropdownOpen && "rotate-180",
                )}
                strokeWidth={2}
              />
            </button>
          </div>

          {dropdownOpen ? (
            <div
              id={listboxId}
              className="pilot-lookup-dropdown"
              role="listbox"
              aria-label={field.name}
              aria-busy={isLoading || isLoadingMore}
              onScroll={onListScroll}
            >
              {isLoading && listOptions.length === 0 ? (
                <PilotLookupSpinner />
              ) : listOptions.length === 0 ? (
                <p className="pilot-lookup-dropdown-empty">
                  {isSearching ? "No matches." : "No records yet."}
                </p>
              ) : (
                <>
                  {listOptions.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      role="option"
                      aria-selected={option.id === recordId}
                      className={cn(
                        "pilot-lookup-dropdown-option",
                        option.id === recordId && "pilot-lookup-dropdown-option--selected",
                      )}
                      onClick={() => applySelection(option)}
                    >
                      {option.name}
                    </button>
                  ))}
                  {hasMore ? (
                    isLoadingMore ? (
                      <PilotLookupSpinner compact label="Loading more" />
                    ) : (
                      <div className="pilot-lookup-load-more" aria-hidden />
                    )
                  ) : null}
                </>
              )}
              {!field.required ? (
                <button
                  type="button"
                  className="pilot-lookup-dropdown-option pilot-lookup-dropdown-option--clear"
                  onClick={clearSelection}
                >
                  Clear selection
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      }
      displayContent={
        showLink ? (
          <button
            type="button"
            className="pilot-record-lookup-link"
            onClick={() => onOpenLinkedRecord?.(targetSchemaId!, recordId)}
          >
            {displayName}
          </button>
        ) : (
          <span className="pilot-record-field-value">{displayName || "—"}</span>
        )
      }
    />
  );
}

type RowShellProps = {
  field: PilotRecordListField;
  canEdit: boolean;
  isEditing: boolean;
  showEditActions?: boolean;
  disabled?: boolean;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onCommitEdit: () => void;
  isEditingContent: React.ReactNode;
  displayContent: React.ReactNode;
};

function LookupFieldRowShell({
  field,
  canEdit,
  isEditing,
  showEditActions = true,
  disabled = false,
  onStartEdit,
  onCancelEdit,
  onCommitEdit,
  isEditingContent,
  displayContent,
}: RowShellProps) {
  return (
    <div
      className={cn(
        "pilot-record-field-row",
        isEditing && "pilot-record-field-row--editing",
        !canEdit && "pilot-record-field-row--readonly",
      )}
    >
      <span className="pilot-record-field-label">
        {formatRequiredFieldLabel(field.name, field.required)}
      </span>
      <div className="pilot-record-field-value-wrap">
        {isEditing ? (
          <>
            {isEditingContent}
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
            {displayContent}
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
