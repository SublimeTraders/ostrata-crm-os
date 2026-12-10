import { cn } from "@/lib/utils";

type SeatsUsageBarProps = {
  consumed: number;
  total: number;
  label: string;
  consumedLabel: string;
  availableLabel: string;
  /** Card = standalone section; inline = sits beside another field. */
  variant?: "card" | "inline";
  className?: string;
};

/** Shared track: brand accent fill, thick, pill corners — used on every seats surface. */
export function SeatsProgressTrack({
  consumed,
  total,
  label,
  className,
}: {
  consumed: number;
  total: number;
  label: string;
  className?: string;
}) {
  const pct = total > 0 ? Math.min(100, (consumed / total) * 100) : 0;
  const safeMax = Math.max(total, 1);

  return (
    <div
      className={cn(
        "h-3.5 w-full overflow-hidden rounded-[length:var(--radius-pill)] bg-[var(--surface-3)]",
        className,
      )}
      role="progressbar"
      aria-valuenow={consumed}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-label={`${label}: ${consumed} / ${total}`}
    >
      <div
        className="h-full rounded-[length:var(--radius-pill)] bg-[var(--accent)] transition-[width]"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function SeatsUsageBar({
  consumed,
  total,
  label,
  consumedLabel,
  availableLabel,
  variant = "card",
  className,
}: SeatsUsageBarProps) {
  const available = Math.max(0, total - consumed);

  if (variant === "inline") {
    return (
      <div
        className={cn(
          "flex w-full min-w-[12rem] flex-col justify-center gap-[length:var(--space-3)]",
          className,
        )}
        aria-label={label}
      >
        <div className="flex items-baseline justify-between gap-[length:var(--space-3)]">
          <p className="text-[length:var(--text-xs)] font-medium text-[var(--fg-3)]">
            {label}
          </p>
          <p className="font-mono text-[length:var(--text-sm)] tabular-nums text-[var(--fg-2)]">
            {consumed} / {total}
          </p>
        </div>
        <SeatsProgressTrack consumed={consumed} total={total} label={label} />
        <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
          {consumedLabel}: {consumed} · {availableLabel}: {available}
        </p>
      </div>
    );
  }

  return (
    <section
      className={cn(
        "rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-5)]",
        className,
      )}
      aria-label={label}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-[length:var(--space-3)]">
        <h2 className="text-[length:var(--text-sm)] font-semibold text-[var(--fg-1)]">
          {label}
        </h2>
        <p className="font-mono text-[length:var(--text-sm)] tabular-nums text-[var(--fg-2)]">
          {consumed} / {total}
        </p>
      </div>
      <SeatsProgressTrack
        className="mt-[length:var(--space-3)]"
        consumed={consumed}
        total={total}
        label={label}
      />
      <p className="mt-[length:var(--space-2)] text-[length:var(--text-xs)] text-[var(--fg-3)]">
        {consumedLabel}: {consumed} · {availableLabel}: {available}
      </p>
    </section>
  );
}
