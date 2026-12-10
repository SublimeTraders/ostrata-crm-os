import type { ReactNode } from "react";

type PlatformAdminPageHeaderProps = {
  eyebrow: string;
  title: string;
  description: string;
  /** Optional trailing status chips (badges) beside the title. */
  trailing?: ReactNode;
};

/** Page title block — section rhythm comes from PlatformAdminPageShell gap. */
export function PlatformAdminPageHeader({
  eyebrow,
  title,
  description,
  trailing,
}: PlatformAdminPageHeaderProps) {
  return (
    <header className="platform-admin-page-header flex w-full flex-col gap-[length:var(--space-3)]">
      <p className="text-[length:var(--text-xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]">
        {eyebrow}
      </p>
      <div className="flex flex-wrap items-end justify-between gap-[length:var(--space-3)]">
        <h1 className="text-[length:var(--text-2xl)] font-semibold tracking-[var(--tracking-snug)] text-[var(--fg-1)] md:text-[length:var(--text-3xl)]">
          {title}
        </h1>
        {trailing ? (
          <div className="flex flex-wrap items-center gap-[length:var(--space-2)]">
            {trailing}
          </div>
        ) : null}
      </div>
      <p className="max-w-[72ch] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
        {description}
      </p>
    </header>
  );
}
