import Image from "next/image";
import { ChevronRight } from "lucide-react";
import type { ComponentProps } from "react";

import {
  IntegrationConnectionStatus,
  type IntegrationConnectionState,
} from "@/components/workspace/integration-connection-status";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

type IntegrationCardProps = {
  name: string;
  description: string;
  logoSrc: string;
  href: ComponentProps<typeof Link>["href"];
  status: IntegrationConnectionState;
  statusDetail?: string;
  driveKnowledgeSummary?: string;
  configured: boolean;
};

export function IntegrationCard({
  name,
  description,
  logoSrc,
  href,
  status,
  statusDetail,
  driveKnowledgeSummary,
  configured,
}: IntegrationCardProps) {
  return (
    <Link
      href={href}
      className={cn(
        "group flex flex-col gap-[length:var(--space-4)] rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-5)] transition-colors",
        "hover:border-[var(--border-2)] hover:bg-[var(--surface-2)]",
        !configured && "opacity-80",
      )}
    >
      <div className="flex items-start justify-between gap-[length:var(--space-3)]">
        <div className="flex items-center gap-[length:var(--space-3)]">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] p-2">
            <Image src={logoSrc} alt="" width={24} height={24} className="size-6" />
          </span>
          <div>
            <h2 className="text-[length:var(--text-base)] font-semibold text-[var(--fg-1)]">
              {name}
            </h2>
            {!configured ? (
              <p className="text-[length:var(--text-xs)] text-[var(--fg-4)]">Not configured on server</p>
            ) : null}
          </div>
        </div>
        <ChevronRight
          className="size-5 shrink-0 text-[var(--fg-4)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--fg-2)]"
          aria-hidden
        />
      </div>

      <p className="text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
        {description}
      </p>

      <div className="flex flex-col gap-1 text-[length:var(--text-sm)]">
        <div className="flex flex-wrap items-center gap-x-[length:var(--space-3)] gap-y-1">
          <IntegrationConnectionStatus status={status} />
          {statusDetail ? (
            <span className="text-[var(--fg-3)]">{statusDetail}</span>
          ) : null}
        </div>
        {driveKnowledgeSummary ? (
          <p className="text-[var(--fg-3)]">{driveKnowledgeSummary}</p>
        ) : null}
      </div>
    </Link>
  );
}
