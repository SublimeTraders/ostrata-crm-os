import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Centered content column for personal space settings pages. */
export function PersonalSettingsPageShell({
  children,
  wide,
}: {
  children: ReactNode;
  /** Wider column for dense grids (e.g. Connect cards). */
  wide?: boolean;
}) {
  return (
    <div
      className={cn(
        "personal-settings-page",
        wide && "personal-settings-page--wide",
      )}
    >
      {children}
    </div>
  );
}
