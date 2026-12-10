/**
 * OSS stub: Request access context removed from public mirror
 * @proprietary
 */
"use client";

import { createContext, useContext, type ReactNode } from "react";

const RequestAccessContext = createContext<{
  isOpen: boolean;
  open: () => void;
  close: () => void;
  openRequestAccess: () => void;
}>({
  isOpen: false,
  open: () => {},
  close: () => {},
  openRequestAccess: () => {},
});

export function RequestAccessProvider({ children }: { children: ReactNode }) {
  return (
    <RequestAccessContext.Provider
      value={{ isOpen: false, open: () => {}, close: () => {}, openRequestAccess: () => {} }}
    >
      {children}
    </RequestAccessContext.Provider>
  );
}

export function useRequestAccess() {
  return useContext(RequestAccessContext);
}
