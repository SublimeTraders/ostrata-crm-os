"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { DEFAULT_FREE_SEAT_POOL_SIZE } from "@/lib/billing/free-seat-constants";

type HelpPanelContextValue = {
  setupDrawerOpen: boolean;
  freeSeatPoolSize: number;
  openSetupHelp: () => void;
  closeSetupHelp: () => void;
  toggleSetupHelp: () => void;
};

const HelpPanelContext = createContext<HelpPanelContextValue | null>(null);

export function HelpPanelProvider({
  children,
  freeSeatPoolSize = DEFAULT_FREE_SEAT_POOL_SIZE,
}: {
  children: ReactNode;
  freeSeatPoolSize?: number;
}) {
  const [setupDrawerOpen, setSetupDrawerOpen] = useState(false);

  const openSetupHelp = useCallback(() => setSetupDrawerOpen(true), []);
  const closeSetupHelp = useCallback(() => setSetupDrawerOpen(false), []);
  const toggleSetupHelp = useCallback(() => setSetupDrawerOpen((value) => !value), []);

  const value = useMemo(
    () => ({
      setupDrawerOpen,
      freeSeatPoolSize,
      openSetupHelp,
      closeSetupHelp,
      toggleSetupHelp,
    }),
    [setupDrawerOpen, freeSeatPoolSize, openSetupHelp, closeSetupHelp, toggleSetupHelp],
  );

  return <HelpPanelContext.Provider value={value}>{children}</HelpPanelContext.Provider>;
}

export function useHelpPanel() {
  const value = useContext(HelpPanelContext);
  if (!value) {
    throw new Error("useHelpPanel must be used within HelpPanelProvider");
  }
  return value;
}

export function useHelpPanelOptional() {
  return useContext(HelpPanelContext);
}
