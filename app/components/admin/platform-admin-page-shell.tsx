import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Vertical rhythm + max width; viewport gutters are from the admin layout. */
export function PlatformAdminPageShell({
  children,
  dense = false,
}: {
  children: ReactNode;
  /** Tighter section gaps for dense admin detail pages. */
  dense?: boolean;
}) {
  return (
    <div
      className={cn("platform-admin-page", dense && "platform-admin-page--dense")}
    >
      {children}
    </div>
  );
}
