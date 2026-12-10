"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export const MOBILE_SIDEBAR_QUERY = "(max-width: 767px)";

function isMobileSidebarViewport(): boolean {
  return window.matchMedia(MOBILE_SIDEBAR_QUERY).matches;
}

/** SSR + first client paint — must match server output to avoid hydration warnings. */
const SSR_SIDEBAR_OPEN = true;

function readStoredOpen(storageKey: string): boolean | null {
  const raw = localStorage.getItem(storageKey);
  if (raw === "true") return true;
  if (raw === "false") return false;
  return null;
}

function defaultOpenForViewport(): boolean {
  return !isMobileSidebarViewport();
}

export function useCollapsibleSidebar(storageKey: string) {
  const [open, setOpen] = useState(SSR_SIDEBAR_OPEN);
  const [ready, setReady] = useState(false);

  useLayoutEffect(() => {
    queueMicrotask(() => {
      const stored = readStoredOpen(storageKey);
      if (isMobileSidebarViewport()) {
        // Drawer is off-canvas on mobile; desktop persisted "open" must not hide the toggle.
        setOpen(false);
      } else {
        setOpen(stored ?? defaultOpenForViewport());
      }
      setReady(true);
    });
  }, [storageKey]);

  useEffect(() => {
    if (!ready) return;
    if (isMobileSidebarViewport()) return;
    localStorage.setItem(storageKey, String(open));
  }, [open, ready, storageKey]);

  const markReady = useCallback(() => setReady(true), []);

  const openSidebar = useCallback(() => {
    markReady();
    setOpen(true);
  }, [markReady]);

  const closeSidebar = useCallback(() => {
    markReady();
    setOpen(false);
  }, [markReady]);

  const toggleSidebar = useCallback(() => {
    markReady();
    setOpen((value) => !value);
  }, [markReady]);

  return {
    open,
    ready,
    openSidebar,
    closeSidebar,
    toggleSidebar,
  };
}

/** Close the mobile drawer when the route changes — not when open toggles. */
export function useCloseSidebarOnNavigate(closeSidebar: () => void, pathname: string) {
  const pathnameRef = useRef(pathname);

  useEffect(() => {
    if (pathnameRef.current === pathname) return;
    pathnameRef.current = pathname;
    if (!isMobileSidebarViewport()) return;
    closeSidebar();
  }, [pathname, closeSidebar]);
}

export function useSidebarBodyScrollLock(open: boolean, mobileOnly = true) {
  useEffect(() => {
    if (!open) return;
    if (mobileOnly && !isMobileSidebarViewport()) return;
    document.body.classList.add("app-shell-sidebar-open");
    return () => document.body.classList.remove("app-shell-sidebar-open");
  }, [open, mobileOnly]);
}
