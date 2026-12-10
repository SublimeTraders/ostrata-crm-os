"use client";

import { ChevronDown, Pencil, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import { formatRequiredFieldLabel } from "@/lib/operations/field-values";
import { getSelectOptionsForField } from "@/lib/workspace/select-field";
import type { PilotRecordListField } from "@/lib/operations/types";
import { cn } from "@/lib/utils";

type Props = {
  field: PilotRecordListField;
  value: string;
  canEdit: boolean;
  isEditing: boolean;
  showEditActions?: boolean;
  disabled?: boolean;
  /** Renders only the searchable dropdown (no field row chrome). */
  embedded?: boolean;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onCommitEdit: () => void;
  onChange: (next: string) => void;
};

export function PilotCountryField({
  field,
  value,
  canEdit,
  isEditing,
  showEditActions = true,
  disabled = false,
  embedded = false,
  onStartEdit,
  onCancelEdit,
  onCommitEdit,
  onChange,
}: Props) {
  const listboxId = useId();
  const searchId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const options = useMemo(() => getSelectOptionsForField(field), [field]);
  const displayValue = value.trim() || "—";

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [prevIsEditing, setPrevIsEditing] = useState(isEditing);
  if (isEditing !== prevIsEditing) {
    setPrevIsEditing(isEditing);
    if (!isEditing) {
      if (dropdownOpen) setDropdownOpen(false);
      if (searchQuery) setSearchQuery("");
    }
  }

  const filteredOptions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) {
      return options;
    }
    return options.filter(
      (option) =>
        option.label.toLowerCase().includes(query) ||
        option.apiName.toLowerCase().includes(query),
    );
  }, [options, searchQuery]);

  const onCommitEditRef = useRef(onCommitEdit);
  onCommitEditRef.current = onCommitEdit;

  useEffect(() => {
    if (!dropdownOpen && !(isEditing && !embedded)) {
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
      if (isEditing && !embedded) {
        onCommitEditRef.current();
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [dropdownOpen, embedded, isEditing]);

  function openDropdown() {
    setDropdownOpen(true);
    requestAnimationFrame(() => searchRef.current?.focus());
  }

  function selectOption(label: string) {
    onChange(label);
    setDropdownOpen(false);
    setSearchQuery("");
    if (!embedded) {
      onCommitEdit();
    }
  }

  function clearSelection() {
    if (field.required) {
      return;
    }
    onChange("");
    setDropdownOpen(false);
    setSearchQuery("");
    if (!embedded) {
      onCommitEdit();
    }
  }

  const countryControl = (
    <div ref={rootRef} className="pilot-country-wrap">
              <button
                type="button"
                className={cn(
                  "pilot-country-trigger",
                  dropdownOpen && "pilot-country-trigger--open",
                )}
                disabled={disabled}
                aria-haspopup="listbox"
                aria-expanded={dropdownOpen}
                aria-controls={listboxId}
                onClick={() => {
                  if (dropdownOpen) {
                    setDropdownOpen(false);
                    return;
                  }
                  openDropdown();
                }}
              >
                <span className="min-w-0 flex-1 truncate text-left">
                  {value.trim() || `Select ${field.name.toLowerCase()}`}
                </span>
                <ChevronDown
                  className={cn(
                    "size-3.5 shrink-0 transition-transform",
                    dropdownOpen && "rotate-180",
                  )}
                  strokeWidth={2}
                  aria-hidden
                />
              </button>

              {dropdownOpen ? (
                <div className="pilot-country-dropdown">
                  <div className="pilot-country-search-wrap">
                    <input
                      ref={searchRef}
                      id={searchId}
                      type="search"
                      value={searchQuery}
                      disabled={disabled}
                      className="pilot-country-search"
                      placeholder="Search countries…"
                      aria-controls={listboxId}
                      autoComplete="off"
                      onChange={(event) => setSearchQuery(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Escape") {
                          event.preventDefault();
                          setDropdownOpen(false);
                          onCancelEdit();
                        }
                      }}
                    />
                  </div>
                  <div
                    id={listboxId}
                    className="pilot-country-dropdown-list"
                    role="listbox"
                    aria-label={field.name}
                  >
                    {filteredOptions.length === 0 ? (
                      <p className="pilot-lookup-dropdown-empty">No matches.</p>
                    ) : (
                      filteredOptions.map((option) => (
                        <button
                          key={option.apiName}
                          type="button"
                          role="option"
                          aria-selected={option.label === value}
                          className={cn(
                            "pilot-lookup-dropdown-option",
                            option.label === value &&
                              "pilot-lookup-dropdown-option--selected",
                          )}
                          onClick={() => selectOption(option.label)}
                        >
                          {option.label}
                        </button>
                      ))
                    )}
                  </div>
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
  );

  if (embedded) {
    return countryControl;
  }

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
            {countryControl}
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
            <span className="pilot-record-field-value">{displayValue}</span>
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
