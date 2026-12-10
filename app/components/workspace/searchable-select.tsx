"use client";

import { Check, ChevronDown, Search, X } from "lucide-react";
import * as React from "react";
import { createPortal } from "react-dom";

import { cn } from "@/lib/utils";

export type SearchableSelectOption = {
  value: string;
  label: string;
  description?: string;
};

const TRIGGER_CLASS =
  "flex w-full items-center justify-between gap-2 rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-2 text-left text-[length:var(--text-sm)] text-[var(--fg-1)] shadow-none outline-none transition-[color,box-shadow,border-color] duration-[length:var(--dur-fast)] ease-[var(--ease-out-quart)] focus-visible:border-[var(--border-2)] focus-visible:shadow-[var(--shadow-focus)] disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none";

const TRIGGER_SIZE_CLASS = {
  default: "min-h-9 px-[length:var(--space-3)] py-1.5",
  sm: "h-7 min-h-7 py-0",
} as const;

const PANEL_CLASS =
  "overflow-hidden rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] shadow-[var(--shadow-2)]";

const OPTION_CLASS =
  "flex w-full cursor-pointer items-start gap-2 rounded-[length:var(--radius-xs)] px-2 py-1.5 text-left text-[length:var(--text-sm)] text-[var(--fg-1)] transition-colors duration-[length:var(--dur-fast)] ease-[var(--ease-out-quart)] hover:bg-[var(--surface-3)] focus-visible:bg-[var(--surface-3)] focus-visible:outline-none motion-reduce:transition-none";

function useFilteredOptions(options: SearchableSelectOption[], query: string) {
  return React.useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) {
      return options;
    }
    return options.filter((option) => {
      const haystack = `${option.label} ${option.description ?? ""}`.toLowerCase();
      return haystack.includes(trimmed);
    });
  }, [options, query]);
}

function useDismissOnOutside(
  rootRef: React.RefObject<HTMLElement | null>,
  panelRef: React.RefObject<HTMLElement | null>,
  open: boolean,
  onClose: () => void,
) {
  React.useEffect(() => {
    if (!open) {
      return;
    }

    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (
        rootRef.current?.contains(target) ||
        panelRef.current?.contains(target)
      ) {
        return;
      }
      onClose();
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose, rootRef, panelRef]);
}

function useFixedPanelStyle(
  rootRef: React.RefObject<HTMLElement | null>,
  open: boolean,
): React.CSSProperties | undefined {
  const [style, setStyle] = React.useState<React.CSSProperties | undefined>();

  React.useLayoutEffect(() => {
    if (!open || !rootRef.current) {
      setStyle(undefined);
      return;
    }

    function update() {
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect) return;
      const gap = 4;
      const maxHeight = 224;
      const spaceBelow = window.innerHeight - rect.bottom - gap;
      const openUp = spaceBelow < 160 && rect.top > spaceBelow;
      setStyle({
        position: "fixed",
        left: Math.min(rect.left, window.innerWidth - rect.width - 8),
        width: Math.max(rect.width, 12 * 16),
        maxWidth: "min(24rem, calc(100vw - 1rem))",
        zIndex: 80,
        ...(openUp
          ? {
              bottom: window.innerHeight - rect.top + gap,
              maxHeight,
            }
          : {
              top: rect.bottom + gap,
              maxHeight: Math.min(maxHeight, Math.max(spaceBelow, 120)),
            }),
      });
    }

    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open, rootRef]);

  return style;
}

type SearchableSelectProps = {
  id?: string;
  options: SearchableSelectOption[];
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyLabel?: string;
  disabled?: boolean;
  size?: "default" | "sm";
  /** When false, hide the search field (short lists). Default true. */
  searchable?: boolean;
  "aria-label"?: string;
};

export function SearchableSelect({
  id,
  options,
  value,
  onValueChange,
  placeholder = "Select…",
  searchPlaceholder = "Search…",
  emptyLabel = "No matches",
  disabled = false,
  size = "default",
  searchable = true,
  "aria-label": ariaLabel,
}: SearchableSelectProps) {
  const rootRef = React.useRef<HTMLDivElement>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const filtered = useFilteredOptions(options, searchable ? query : "");
  const selected = options.find((option) => option.value === value);
  const panelStyle = useFixedPanelStyle(rootRef, open);

  const close = React.useCallback(() => setOpen(false), []);
  useDismissOnOutside(rootRef, panelRef, open, close);

  const panel =
    open && panelStyle && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={panelRef}
            className={PANEL_CLASS}
            style={panelStyle}
            role="listbox"
          >
            {searchable ? (
              <div className="border-b border-[var(--border-1)] p-2">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-[var(--fg-4)]"
                    aria-hidden
                  />
                  <input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder={searchPlaceholder}
                    className="h-8 w-full rounded-[length:var(--radius-xs)] border border-[var(--border-1)] bg-[var(--surface-1)] pl-7 pr-2 text-[length:var(--text-sm)] text-[var(--fg-1)] outline-none focus-visible:border-[var(--border-2)] focus-visible:shadow-[var(--shadow-focus)]"
                    autoFocus
                  />
                </div>
              </div>
            ) : null}
            <div className="max-h-56 overflow-y-auto p-1">
              {filtered.length === 0 ? (
                <p className="px-2 py-2 text-[length:var(--text-sm)] text-[var(--fg-3)]">
                  {emptyLabel}
                </p>
              ) : (
                filtered.map((option) => {
                  const isSelected = option.value === value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      className={cn(
                        OPTION_CLASS,
                        isSelected && "bg-[var(--surface-3)]",
                      )}
                      onClick={() => {
                        onValueChange(option.value);
                        setOpen(false);
                        setQuery("");
                      }}
                    >
                      <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center">
                        {isSelected ? (
                          <Check
                            className="size-3.5 text-[var(--accent)]"
                            aria-hidden
                          />
                        ) : null}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate">{option.label}</span>
                        {option.description ? (
                          <span className="block truncate text-[length:var(--text-xs)] text-[var(--fg-3)]">
                            {option.description}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <div ref={rootRef} className="relative min-w-0">
      <button
        id={id}
        type="button"
        className={cn(TRIGGER_CLASS, TRIGGER_SIZE_CLASS[size])}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => {
          if (disabled) return;
          setOpen((prev) => !prev);
          setQuery("");
        }}
      >
        <span
          className={cn(
            "min-w-0 flex-1 truncate",
            !selected && "text-[var(--fg-4)]",
          )}
        >
          {selected?.label ?? placeholder}
        </span>
        <ChevronDown className="size-4 shrink-0 opacity-60" aria-hidden />
      </button>
      {panel}
    </div>
  );
}

type SearchableMultiSelectProps = {
  id?: string;
  options: SearchableSelectOption[];
  values: string[];
  onValuesChange: (values: string[]) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyLabel?: string;
  disabled?: boolean;
  "aria-label"?: string;
};

export function SearchableMultiSelect({
  id,
  options,
  values,
  onValuesChange,
  placeholder = "Select…",
  searchPlaceholder = "Search…",
  emptyLabel = "No matches",
  disabled = false,
  "aria-label": ariaLabel,
}: SearchableMultiSelectProps) {
  const rootRef = React.useRef<HTMLDivElement>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const filtered = useFilteredOptions(options, query);
  const selectedOptions = options.filter((option) =>
    values.includes(option.value),
  );
  const panelStyle = useFixedPanelStyle(rootRef, open);
  const close = React.useCallback(() => setOpen(false), []);
  useDismissOnOutside(rootRef, panelRef, open, close);

  function toggleValue(nextValue: string) {
    onValuesChange(
      values.includes(nextValue)
        ? values.filter((value) => value !== nextValue)
        : [...values, nextValue],
    );
  }

  const panel =
    open && panelStyle && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={panelRef}
            className={PANEL_CLASS}
            style={panelStyle}
            role="listbox"
            aria-multiselectable="true"
          >
            <div className="border-b border-[var(--border-1)] p-2">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-[var(--fg-4)]"
                  aria-hidden
                />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={searchPlaceholder}
                  className="h-8 w-full rounded-[length:var(--radius-xs)] border border-[var(--border-1)] bg-[var(--surface-1)] pl-7 pr-2 text-[length:var(--text-sm)] text-[var(--fg-1)] outline-none focus-visible:border-[var(--border-2)] focus-visible:shadow-[var(--shadow-focus)]"
                  autoFocus
                />
              </div>
            </div>
            <div className="max-h-56 overflow-y-auto p-1">
              {filtered.length === 0 ? (
                <p className="px-2 py-2 text-[length:var(--text-sm)] text-[var(--fg-3)]">
                  {emptyLabel}
                </p>
              ) : (
                filtered.map((option) => {
                  const isSelected = values.includes(option.value);
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      className={cn(
                        OPTION_CLASS,
                        isSelected && "bg-[var(--surface-3)]",
                      )}
                      onClick={() => toggleValue(option.value)}
                    >
                      <span
                        className={cn(
                          "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-[length:var(--radius-xs)] border",
                          isSelected
                            ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                            : "border-[var(--border-1)] bg-[var(--surface-1)]",
                        )}
                        aria-hidden
                      >
                        {isSelected ? <Check className="size-3" /> : null}
                      </span>
                      <span className="min-w-0 truncate">{option.label}</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <div ref={rootRef} className="relative min-w-0 space-y-2">
      <button
        id={id}
        type="button"
        className={cn(TRIGGER_CLASS, TRIGGER_SIZE_CLASS.default)}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => {
          if (disabled) return;
          setOpen((prev) => !prev);
          setQuery("");
        }}
      >
        <span
          className={cn(
            "min-w-0 flex-1 text-left",
            values.length === 0 && "text-[var(--fg-4)]",
          )}
        >
          {values.length === 0 ? placeholder : `${values.length} selected`}
        </span>
        <ChevronDown className="size-4 shrink-0 opacity-60" aria-hidden />
      </button>

      {selectedOptions.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {selectedOptions.map((option) => (
            <span
              key={option.value}
              className="inline-flex max-w-full items-center gap-1 rounded-[length:var(--radius-xs)] border border-[var(--border-1)] bg-[var(--surface-1)] px-2 py-0.5 text-[length:var(--text-xs)] text-[var(--fg-2)]"
            >
              <span className="truncate">{option.label}</span>
              <button
                type="button"
                className="rounded-[length:var(--radius-xs)] text-[var(--fg-3)] transition-colors hover:text-[var(--fg-1)]"
                aria-label={`Remove ${option.label}`}
                onClick={() => toggleValue(option.value)}
              >
                <X className="size-3" aria-hidden />
              </button>
            </span>
          ))}
        </div>
      ) : null}
      {panel}
    </div>
  );
}
