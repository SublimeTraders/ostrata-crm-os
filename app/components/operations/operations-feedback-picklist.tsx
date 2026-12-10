"use client";

import { Check, ChevronDown } from "lucide-react";
import * as React from "react";

import { cn } from "@/lib/utils";

export type OperationsFeedbackPicklistOption<T extends string> = {
  value: T;
  label: string;
};

type OperationsFeedbackPicklistProps<T extends string> = {
  id: string;
  label: string;
  value: T;
  options: readonly OperationsFeedbackPicklistOption<T>[];
  disabled?: boolean;
  onChange: (value: T) => void;
  getOptionClassName?: (value: T, selected: boolean) => string | undefined;
};

export function OperationsFeedbackPicklist<T extends string>({
  id,
  label,
  value,
  options,
  disabled = false,
  onChange,
  getOptionClassName,
}: OperationsFeedbackPicklistProps<T>) {
  const listboxId = `${id}-listbox`;
  const rootRef = React.useRef<HTMLDivElement>(null);
  const [open, setOpen] = React.useState(false);

  const selectedLabel = options.find((option) => option.value === value)?.label ?? value;

  React.useEffect(() => {
    if (!open) {
      return;
    }

    function handlePointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown, true);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [open]);

  function selectOption(next: T) {
    onChange(next);
    setOpen(false);
  }

  return (
    <div ref={rootRef} className="operations-feedback-picklist">
      <span className="operations-feedback-field-label" id={`${id}-label`}>
        {label}
      </span>
      <button
        id={id}
        type="button"
        className={cn(
          "operations-feedback-picklist-trigger",
          open && "operations-feedback-picklist-trigger--open",
        )}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-labelledby={`${id}-label`}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="min-w-0 flex-1 truncate text-left">{selectedLabel}</span>
        <ChevronDown
          className={cn(
            "operations-feedback-picklist-chevron",
            open && "operations-feedback-picklist-chevron--open",
          )}
          aria-hidden
        />
      </button>

      {open ? (
        <div id={listboxId} className="operations-feedback-picklist-menu" role="listbox" aria-label={label}>
          {options.map((option) => {
            const selected = option.value === value;
            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={selected}
                className={cn(
                  "operations-feedback-picklist-option",
                  selected && "operations-feedback-picklist-option--selected",
                  getOptionClassName?.(option.value, selected),
                )}
                onClick={() => selectOption(option.value)}
              >
                <span className="min-w-0 flex-1 truncate text-left">{option.label}</span>
                {selected ? (
                  <Check className="operations-feedback-picklist-check" aria-hidden />
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
