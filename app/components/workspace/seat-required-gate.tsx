"use client";

import type { ReactNode } from "react";

import { usePathname } from "@/i18n/navigation";
import { isSeatGateExemptPath } from "@/lib/workspace/seat-access-paths";

type Props = {
  locked: boolean;
  /** Server-rendered lock banner (same copy as Operations). */
  lockBanner: ReactNode;
  children: ReactNode;
};

/**
 * When locked, shows the Operations-style seat lock unless the route is exempt
 * (billing / personal / payment).
 */
export function SeatRequiredGate({ locked, lockBanner, children }: Props) {
  const pathname = usePathname();
  const exempt = isSeatGateExemptPath(pathname);

  if (locked && !exempt) {
    return <div className="relative min-h-[50vh]">{lockBanner}</div>;
  }

  return children;
}
