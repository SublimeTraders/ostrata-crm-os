"use client";

import { useCallback, useRef, useState } from "react";

export {
  shouldShowThreadAttentionDot,
  threadAttentionAriaKey,
  threadRequiresPilotInput,
} from "@/lib/operations/pilot-thread-attention-logic";

export function usePilotThreadAttention() {
  const unreadCompletionRef = useRef(new Set<string>());
  const [unreadVersion, setUnreadVersion] = useState(0);

  const bumpUnread = useCallback(() => {
    setUnreadVersion((value) => value + 1);
  }, []);

  const markUnreadCompletion = useCallback(
    (threadId: string) => {
      if (!unreadCompletionRef.current.has(threadId)) {
        unreadCompletionRef.current.add(threadId);
        bumpUnread();
      }
    },
    [bumpUnread],
  );

  const clearUnreadCompletion = useCallback(
    (threadId: string) => {
      if (unreadCompletionRef.current.delete(threadId)) {
        bumpUnread();
      }
    },
    [bumpUnread],
  );

  const hasUnreadCompletion = useCallback(
    (threadId: string) => unreadCompletionRef.current.has(threadId),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version forces re-read after Set mutation
    [unreadVersion],
  );

  return {
    markUnreadCompletion,
    clearUnreadCompletion,
    hasUnreadCompletion,
  };
}
