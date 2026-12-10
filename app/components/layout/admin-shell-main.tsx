"use client";

import type { ReactNode } from "react";

import { SidebarExpandButton } from "@/components/layout/collapsible-sidebar";

type Props = {
  children: ReactNode;
  expandLabel: string;
};

/**
 * Main pane chrome for Setup / Platform admin — mirrors Operations header + scroll body.
 */
export function AdminShellMain({ children, expandLabel }: Props) {
  return (
    <div className="platform-admin-workspace">
      <header className="platform-admin-workspace-header">
        <SidebarExpandButton
          label={expandLabel}
          className="platform-admin-workspace-sidebar-toggle"
        />
      </header>
      <div className="platform-admin-workspace-body">{children}</div>
    </div>
  );
}
