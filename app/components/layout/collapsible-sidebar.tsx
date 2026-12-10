"use client";

/**
 * Collapsible sidebar shell for backoffice layouts (operations, setup, platform).
 * Mobile drawer portals to document.body; desktop collapses in-place.
 */

import { PanelLeft, PanelLeftClose } from "lucide-react";
import { usePathname } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

import {
  useCloseSidebarOnNavigate,
  useCollapsibleSidebar,
  useSidebarBodyScrollLock,
} from "@/lib/layout/use-collapsible-sidebar";
import { cn } from "@/lib/utils";

const MOBILE_DRAWER_QUERY = "(max-width: 767px)";

function useMobileDrawerPortal() {
  const [usePortal, setUsePortal] = useState(false);

  useLayoutEffect(() => {
    const media = window.matchMedia(MOBILE_DRAWER_QUERY);
    const sync = () => setUsePortal(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  return usePortal;
}

type SidebarContextValue = {
  panelId: string;
  open: boolean;
  openSidebar: () => void;
  closeSidebar: () => void;
};

const SidebarContext = createContext<SidebarContextValue | null>(null);

function useSidebar() {
  const value = useContext(SidebarContext);
  if (!value) {
    throw new Error("Sidebar controls must be used within CollapsibleSidebarShell");
  }
  return value;
}

export function useSidebarOptional() {
  return useContext(SidebarContext);
}

type ControlProps = {
  className?: string;
  label: string;
};

export function SidebarCollapseButton({ className, label }: ControlProps) {
  const { panelId, open, closeSidebar } = useSidebar();
  if (!open) return null;

  return (
    <button
      type="button"
      className={cn("btn-icon app-shell-sidebar-control", className)}
      aria-expanded={open}
      aria-controls={panelId}
      aria-label={label}
      onClick={closeSidebar}
    >
      <PanelLeftClose width={16} height={16} strokeWidth={1.5} aria-hidden />
    </button>
  );
}

export function SidebarExpandButton({ className, label }: ControlProps) {
  const { panelId, open, openSidebar } = useSidebar();
  if (open) return null;

  return (
    <button
      type="button"
      className={cn("btn-icon app-shell-sidebar-control", className)}
      aria-expanded={open}
      aria-controls={panelId}
      aria-label={label}
      onClick={openSidebar}
    >
      <PanelLeft width={16} height={16} strokeWidth={1.5} aria-hidden />
    </button>
  );
}

export type CollapsibleSidebarShellProps = {
  storageKey: string;
  sidebar: ReactNode;
  children: ReactNode;
  sidebarLabel: string;
  layoutClassName: "platform-admin-layout" | "operations-layout";
  sidebarClassName: "platform-admin-sidebar" | "operations-sidebar";
  mainClassName?: string;
  /** Operations: expand control lives in the Pilot header. */
  expandInMainHeader?: boolean;
};

export function CollapsibleSidebarShell({
  storageKey,
  sidebar,
  children,
  sidebarLabel,
  layoutClassName,
  sidebarClassName,
  mainClassName = "platform-admin-main",
  expandInMainHeader = false,
}: CollapsibleSidebarShellProps) {
  const pathname = usePathname();
  const panelId = useId();
  const mobilePortal = useMobileDrawerPortal();
  const { open, ready, openSidebar, closeSidebar } = useCollapsibleSidebar(storageKey);

  useCloseSidebarOnNavigate(closeSidebar, pathname);
  useSidebarBodyScrollLock(open, true);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeSidebar();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, closeSidebar]);

  const contextValue = { panelId, open, openSidebar, closeSidebar };

  const drawer = (
    <div
      className="app-shell-drawer-root"
      data-open={open ? "" : undefined}
      data-sidebar={sidebarClassName}
    >
      <button
        type="button"
        className="app-shell-sidebar-backdrop"
        aria-label="Close sidebar"
        tabIndex={open ? 0 : -1}
        onClick={closeSidebar}
      />
      <aside
        id={panelId}
        className={cn("app-shell-drawer-panel", sidebarClassName)}
        aria-label={sidebarLabel}
        aria-hidden={!open ? true : undefined}
      >
        {sidebar}
      </aside>
    </div>
  );

  return (
    <SidebarContext.Provider value={contextValue}>
      <div
        className={cn(
          layoutClassName,
          ready && `${layoutClassName}--sidebar-ready`,
          ready && !open && `${layoutClassName}--sidebar-collapsed`,
        )}
      >
        {mobilePortal ? createPortal(drawer, document.body) : drawer}

        <div className={cn(mainClassName, "app-shell-main")}>
          {!expandInMainHeader && !open ? (
            <div className="app-shell-main-bar">
              <SidebarExpandButton label="Open sidebar" />
            </div>
          ) : null}
          {children}
        </div>
      </div>
    </SidebarContext.Provider>
  );
}

/** @deprecated Use CollapsibleSidebarShell — kept for existing imports during migration. */
export const AppSidebarShell = CollapsibleSidebarShell;
