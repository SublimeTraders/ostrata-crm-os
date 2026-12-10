import Image from "next/image";
import type { ReactNode } from "react";

import {
  IntegrationConnectionStatus,
  type IntegrationConnectionState,
} from "@/components/workspace/integration-connection-status";
import { cn } from "@/lib/utils";

type PersonalConnectCardProps = {
  name: string;
  description: string;
  logoSrc: string;
  /** Card-level status; omit when status is shown per connected account. */
  status?: IntegrationConnectionState;
  statusDetail?: string;
  children?: ReactNode;
  className?: string;
  /** Coachmark target for first-login setup guide. */
  setupGuideAnchor?: string;
};

export function PersonalConnectCard({
  name,
  description,
  logoSrc,
  status,
  statusDetail,
  children,
  className,
  setupGuideAnchor,
}: PersonalConnectCardProps) {
  return (
    <article
      className={cn(
        "flex min-w-0 flex-col gap-[length:var(--space-4)] overflow-hidden rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-5)]",
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-[length:var(--space-3)]">
        <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] p-2">
          <Image
            src={logoSrc}
            alt=""
            width={28}
            height={28}
            className="size-7 object-contain"
          />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[length:var(--text-base)] font-semibold text-[var(--fg-1)]">
            {name}
          </h2>
          <p className="mt-[length:var(--space-1)] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
            {description}
          </p>
        </div>
      </div>

      {status ? (
        <div className="flex min-w-0 flex-wrap items-center gap-x-[length:var(--space-3)] gap-y-1 text-[length:var(--text-sm)]">
          <IntegrationConnectionStatus status={status} />
          {statusDetail ? (
            <span className="min-w-0 truncate text-[var(--fg-3)]">{statusDetail}</span>
          ) : null}
        </div>
      ) : null}

      {children ? (
        <div
          className="flex min-w-0 flex-col gap-[length:var(--space-3)]"
          data-setup-guide={setupGuideAnchor}
        >
          {children}
        </div>
      ) : null}
    </article>
  );
}
