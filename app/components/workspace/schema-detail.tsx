import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function SchemaDetailGrid({ children }: { children: ReactNode }) {
  return (
    <dl className="grid gap-[length:var(--space-6)] sm:grid-cols-2 lg:grid-cols-3">{children}</dl>
  );
}

export function SchemaDetailItem({
  label,
  value,
  mono,
}: {
  label: string;
  value: ReactNode;
  mono?: boolean;
}) {
  return (
    <div>
      <dt className="text-[length:var(--text-xs)] font-medium text-[var(--fg-3)]">{label}</dt>
      <dd
        className={cn(
          "mt-[length:var(--space-2)] text-[length:var(--text-md)] text-[var(--fg-1)]",
          mono && "font-mono text-[length:var(--text-sm)]",
        )}
      >
        {value}
      </dd>
    </div>
  );
}
