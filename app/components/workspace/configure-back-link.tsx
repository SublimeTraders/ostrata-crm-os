import { ChevronLeft } from "lucide-react";
import type { ComponentProps } from "react";

import { Link } from "@/i18n/navigation";

type ConfigureBackLinkProps = {
  href: ComponentProps<typeof Link>["href"];
  label: string;
};

export function ConfigureBackLink({ href, label }: ConfigureBackLinkProps) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-[length:var(--space-2)] text-[length:var(--text-sm)] font-medium text-[var(--fg-3)] transition-colors hover:text-[var(--fg-1)]"
    >
      <ChevronLeft className="size-4" aria-hidden />
      {label}
    </Link>
  );
}
