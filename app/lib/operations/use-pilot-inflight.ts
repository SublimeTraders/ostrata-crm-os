"use client";

import { useCallback, useRef, useState } from "react";

function setsEqual(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a.size !== b.size) {
    return false;
  }
  for (const id of a) {
    if (!b.has(id)) {
      return false;
    }
  }
  return true;
}

/**
 * Tracks in-flight Pilot turns per thread. Server actions cannot be aborted mid-flight;
 * we ignore their results once a thread is cancelled (explicit stop or delete).
 */
export function usePilotInflight() {
  const cancelledRef = useRef(new Set<string>());
  const thinkingThreadIdsRef = useRef(new Set<string>());
  const [thinkingThreadIds, setThinkingThreadIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );

  const syncThinkingState = useCallback((next: Set<string>) => {
    thinkingThreadIdsRef.current = next;
    setThinkingThreadIds((prev) => (setsEqual(prev, next) ? prev : new Set(next)));
  }, []);

  const cancelThread = useCallback(
    (threadId: string) => {
      cancelledRef.current.add(threadId);
      if (thinkingThreadIdsRef.current.has(threadId)) {
        const next = new Set(thinkingThreadIdsRef.current);
        next.delete(threadId);
        syncThinkingState(next);
      }
    },
    [syncThinkingState],
  );

  const beginThread = useCallback(
    (threadId: string) => {
      cancelledRef.current.delete(threadId);
      const next = new Set(thinkingThreadIdsRef.current);
      next.add(threadId);
      syncThinkingState(next);
    },
    [syncThinkingState],
  );

  const endThread = useCallback(
    (threadId: string) => {
      if (!thinkingThreadIdsRef.current.has(threadId)) {
        return;
      }
      const next = new Set(thinkingThreadIdsRef.current);
      next.delete(threadId);
      syncThinkingState(next);
    },
    [syncThinkingState],
  );

  const isCancelled = useCallback(
    (threadId: string) => cancelledRef.current.has(threadId),
    [],
  );

  const isThinkingOnThread = useCallback(
    (threadId: string | null | undefined) =>
      Boolean(threadId && thinkingThreadIds.has(threadId)),
    [thinkingThreadIds],
  );

  return {
    thinkingThreadIds,
    isThinkingOnThread,
    beginThread,
    endThread,
    cancelThread,
    isCancelled,
  };
}
