"use client";

import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

export type IntegrationConnectionState = "connected" | "disconnected" | "error" | "loading";

type IntegrationConnectionStatusProps = {
  status: IntegrationConnectionState;
  className?: string;
};

export function IntegrationConnectionStatus({
  status,
  className,
}: IntegrationConnectionStatusProps) {
  const t = useTranslations("configure.connectionStatus");
  const label = t(status);

  if (status === "connected") {
    return (
      <span
        className={cn("inline-flex items-center gap-[length:var(--space-2)]", className)}
        role="status"
      >
        <span className="relative flex size-2 shrink-0" aria-hidden>
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-[var(--success)] opacity-60" />
          <span className="relative inline-flex size-2 rounded-full bg-[var(--success)]" />
        </span>
        <span className="font-medium text-[var(--success)]">{label}</span>
      </span>
    );
  }

  if (status === "error") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-[length:var(--space-2)] font-medium text-[var(--danger-fg)]",
          className,
        )}
        role="status"
      >
        <span className="size-2 shrink-0 rounded-full bg-[var(--danger)]" aria-hidden />
        {label}
      </span>
    );
  }

  return (
    <span
      className={cn("text-[var(--fg-3)]", status === "loading" && "text-[var(--fg-4)]", className)}
      role="status"
    >
      {label}
    </span>
  );
}
