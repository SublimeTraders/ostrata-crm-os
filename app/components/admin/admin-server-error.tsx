type AdminServerErrorProps = {
  title: string;
  message: string;
  hint?: string;
};

export function AdminServerError({ title, message, hint }: AdminServerErrorProps) {
  return (
    <div
      role="alert"
      className="rounded-[length:var(--radius-md)] border border-[color-mix(in_oklch,var(--danger)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--danger)_8%,var(--surface-1))] p-[length:var(--space-6)]"
    >
      <h2 className="text-[length:var(--text-md)] font-semibold text-[var(--fg-1)]">
        {title}
      </h2>
      <p className="mt-[length:var(--space-2)] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-2)]">
        {message}
      </p>
      {hint ? (
        <p className="mt-[length:var(--space-4)] font-mono text-[length:var(--text-xs)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
