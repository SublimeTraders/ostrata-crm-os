"use client";

import { buildPageWindow } from "@/lib/ui/page-window";
import { cn } from "@/lib/utils";

import { Button } from "./button";

type PageJumpControlsProps = {
  page: number;
  totalPages: number;
  disabled?: boolean;
  onPageChange: (page: number) => void;
  prevLabel: string;
  nextLabel: string;
  pageOfLabel: string;
  goToPageLabel: (page: number) => string;
  className?: string;
};

export function PageJumpControls({
  page,
  totalPages,
  disabled = false,
  onPageChange,
  prevLabel,
  nextLabel,
  pageOfLabel,
  goToPageLabel,
  className,
}: PageJumpControlsProps) {
  const safeTotal = Math.max(1, totalPages);
  const safePage = Math.min(Math.max(1, page), safeTotal);
  const windowPages = buildPageWindow(safePage, safeTotal);

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-2 text-[length:var(--text-sm)] text-[var(--fg-2)]",
        className,
      )}
    >
      <span className="tabular-nums">{pageOfLabel}</span>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={disabled || safePage <= 1}
        onClick={() => onPageChange(safePage - 1)}
      >
        {prevLabel}
      </Button>
      <div className="flex items-center gap-1" role="navigation" aria-label={pageOfLabel}>
        {windowPages.map((entry, index) =>
          entry == null ? (
            <span
              key={`ellipsis-${index}`}
              className="px-1 text-[var(--fg-3)]"
              aria-hidden
            >
              …
            </span>
          ) : (
            <Button
              key={entry}
              type="button"
              size="sm"
              variant={entry === safePage ? "default" : "outline"}
              aria-label={goToPageLabel(entry)}
              aria-current={entry === safePage ? "page" : undefined}
              disabled={disabled}
              className="min-w-8 px-2 tabular-nums"
              onClick={() => {
                if (entry !== safePage) onPageChange(entry);
              }}
            >
              {entry}
            </Button>
          ),
        )}
      </div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={disabled || safePage >= safeTotal}
        onClick={() => onPageChange(safePage + 1)}
      >
        {nextLabel}
      </Button>
    </div>
  );
}
