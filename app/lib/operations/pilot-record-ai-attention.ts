"use client";

import { useCallback, useRef, useState } from "react";

export {
  collectAiFieldsRefreshedMessageIds,
  findNewSuccessfulAiFieldsRefreshed,
  recordAiAttentionKey,
} from "@/lib/operations/pilot-record-ai-attention-logic";

export function usePilotRecordAiAttention() {
  const unreadRecordKeysRef = useRef(new Set<string>());
  const [unreadVersion, setUnreadVersion] = useState(0);

  const bumpUnread = useCallback(() => {
    setUnreadVersion((value) => value + 1);
  }, []);

  const markRecordAiUpdated = useCallback(
    (threadId: string, recordId: string) => {
      const key = `${threadId}:${recordId}`;
      if (!unreadRecordKeysRef.current.has(key)) {
        unreadRecordKeysRef.current.add(key);
        bumpUnread();
      }
    },
    [bumpUnread],
  );

  const clearRecordAiUpdated = useCallback(
    (threadId: string, recordId: string) => {
      const key = `${threadId}:${recordId}`;
      if (unreadRecordKeysRef.current.delete(key)) {
        bumpUnread();
      }
    },
    [bumpUnread],
  );

  const hasRecordAiUpdated = useCallback(
    (threadId: string, recordId: string) =>
      unreadRecordKeysRef.current.has(`${threadId}:${recordId}`),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version forces re-read after Set mutation
    [unreadVersion],
  );

  return {
    markRecordAiUpdated,
    clearRecordAiUpdated,
    hasRecordAiUpdated,
  };
}
