"use client";

import { useSyncExternalStore } from "react";

/** True after client hydration — avoids setState-in-effect for portal/mount gates. */
export function useClientOnly(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}
