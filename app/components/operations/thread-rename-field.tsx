"use client";

import { Check, X } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";

import { cn } from "@/lib/utils";

type Props = {
  value: string;
  onCommit: (title: string) => void;
  onCancel?: () => void;
  className?: string;
  inputClassName?: string;
  placeholder?: string;
  "aria-label"?: string;
};

export function ThreadRenameField({
  value,
  onCommit,
  onCancel,
  className,
  inputClassName,
  placeholder = "Thread name",
  "aria-label": ariaLabel = "Thread name",
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  function commit() {
    const trimmed = draft.trim();
    if (trimmed) {
      onCommit(trimmed);
      return;
    }
    onCancel?.();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      commit();
    }
    if (event.key === "Escape") {
      event.preventDefault();
      onCancel?.();
    }
  }

  function preventBlurOnAction(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
  }

  const canCommit = draft.trim().length > 0;

  return (
    <div className={cn("operations-thread-rename-field", className)}>
      <input
        ref={inputRef}
        type="text"
        value={draft}
        maxLength={120}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={cn("operations-thread-rename-input", inputClassName)}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={handleKeyDown}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      />
      <div className="operations-thread-rename-actions" role="group" aria-label="Rename actions">
        <button
          type="button"
          className="operations-thread-rename-btn operations-thread-rename-btn--confirm"
          aria-label="Save thread name"
          title="Save"
          disabled={!canCommit}
          onMouseDown={preventBlurOnAction}
          onClick={(e) => {
            e.stopPropagation();
            commit();
          }}
        >
          <Check className="size-3.5" strokeWidth={2} aria-hidden />
        </button>
        {onCancel ? (
          <button
            type="button"
            className="operations-thread-rename-btn operations-thread-rename-btn--cancel"
            aria-label="Cancel rename"
            title="Cancel"
            onMouseDown={preventBlurOnAction}
            onClick={(e) => {
              e.stopPropagation();
              onCancel();
            }}
          >
            <X className="size-3.5" strokeWidth={2} aria-hidden />
          </button>
        ) : null}
      </div>
    </div>
  );
}
