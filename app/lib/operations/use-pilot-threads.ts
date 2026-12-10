"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale } from "next-intl";

import type { AppLocale } from "@/i18n/config";
import {
  createPilotThreadViaApi,
  deletePilotThreadViaApi,
  fetchPilotThread,
  fetchPilotThreadList,
  fetchPilotThreadListsPrefetch,
  markPilotThreadShareOpenedViaApi,
  savePilotThreadViaApi,
  togglePilotThreadPinViaApi,
} from "@/lib/operations/pilot-api-client";
import {
  countUnopenedSharedThreads,
  type PilotThreadListItem,
} from "@/lib/operations/pilot-threads-db";
import { mergeMessagesPreservingAuthors } from "@/lib/operations/pilot-message-author";
import { sortPilotThreadListItems } from "@/lib/operations/pilot-thread-pins-db";
import { isPilotApiTransportError } from "@/lib/operations/server-action-errors";
import { getDefaultPilotThreadTitle } from "@/lib/operations/pilot-thread-default-title";
import { titleFromFirstMessage } from "@/lib/operations/thread-storage";
import type {
  PilotChatThread,
  PilotCreateDraft,
  PilotMessage,
  PilotThreadListMode,
} from "@/lib/operations/types";

type ListCache = Partial<Record<PilotThreadListMode, PilotThreadListItem[]>>;

const LOCAL_PILOT_THREAD_PREFIX = "pending-";

function isLocalPilotThreadId(threadId: string): boolean {
  return threadId.startsWith(LOCAL_PILOT_THREAD_PREFIX);
}

function mergeOptimisticPilotThread(
  serverThread: PilotChatThread,
  optimistic: PilotChatThread | undefined,
): PilotChatThread {
  if (!optimistic) {
    return serverThread;
  }

  return {
    ...serverThread,
    messages: optimistic.messages,
    title: optimistic.title,
    titleManuallySet: optimistic.titleManuallySet ?? false,
    createDraft: optimistic.createDraft ?? serverThread.createDraft ?? null,
    updatedAt: Math.max(optimistic.updatedAt, serverThread.updatedAt),
  };
}

function threadToSummary(thread: PilotChatThread, userId?: string): PilotThreadListItem {
  return {
    id: thread.id,
    title: thread.title,
    updatedAt: thread.updatedAt,
    messageCount: thread.messages.length,
    isOwner: thread.isOwner ?? true,
    ownerUserId: thread.ownerUserId ?? userId ?? "",
    ownerDisplayName: thread.ownerDisplayName ?? "You",
    sharedWithCount: thread.sharedWithCount ?? thread.sharedWith?.length ?? 0,
    isPinned: false,
    pinnedAt: null,
  };
}

function summaryToListThread(item: PilotThreadListItem): PilotChatThread {
  return {
    id: item.id,
    title: item.title,
    messages: [],
    createdAt: item.updatedAt,
    updatedAt: item.updatedAt,
    isOwner: item.isOwner,
    ownerDisplayName: item.ownerDisplayName,
    sharedWithCount: item.sharedWithCount,
  };
}

function patchSummaryInList(
  list: PilotThreadListItem[],
  threadId: string,
  patch: Partial<PilotThreadListItem>,
): PilotThreadListItem[] {
  return list.map((item) => (item.id === threadId ? { ...item, ...patch } : item));
}

export function usePilotThreads(organizationId: string) {
  void organizationId;
  const locale = useLocale() as AppLocale;
  const [listMode, setListModeState] = useState<PilotThreadListMode>("personal");
  const [summaries, setSummaries] = useState<PilotThreadListItem[]>([]);
  const [activeThread, setActiveThread] = useState<PilotChatThread | null>(null);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasHydrated, setHasHydrated] = useState(false);
  const [unopenedSharedCount, setUnopenedSharedCount] = useState(0);

  const activeThreadRef = useRef(activeThread);
  const activeThreadIdRef = useRef(activeThreadId);
  const listModeRef = useRef(listMode);
  const threadCacheRef = useRef(new Map<string, PilotChatThread>());

  useEffect(() => {
    activeThreadRef.current = activeThread;
  }, [activeThread]);

  useEffect(() => {
    activeThreadIdRef.current = activeThreadId;
  }, [activeThreadId]);

  useEffect(() => {
    listModeRef.current = listMode;
  }, [listMode]);

  const listCacheRef = useRef<ListCache>({});
  const didBootstrapRef = useRef(false);
  const isMountedRef = useRef(true);
  const pendingPersistRef = useRef(new Map<string, PilotChatThread>());
  const pendingThreadIdMapRef = useRef(new Map<string, string>());
  const persistFlushRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fetchInflightRef = useRef(new Map<string, Promise<PilotChatThread | null>>());
  const hydratedThreadIdsRef = useRef(new Set<string>());

  const markThreadHydrated = useCallback((threadId: string) => {
    hydratedThreadIdsRef.current.add(threadId);
  }, []);

  const isThreadHydrated = useCallback((threadId: string) => {
    return hydratedThreadIdsRef.current.has(threadId);
  }, []);

  const syncUnopenedSharedCount = useCallback(() => {
    const shared = listCacheRef.current.shared ?? [];
    setUnopenedSharedCount(countUnopenedSharedThreads(shared));
  }, []);

  const resolveThreadId = useCallback((threadId: string) => {
    return pendingThreadIdMapRef.current.get(threadId) ?? threadId;
  }, []);

  const seedThreadCache = useCallback((thread: PilotChatThread) => {
    threadCacheRef.current.set(thread.id, thread);
  }, []);

  const getThread = useCallback((threadId: string): PilotChatThread | null => {
    return threadCacheRef.current.get(threadId) ?? null;
  }, []);

  const patchSummariesEverywhere = useCallback(
    (threadId: string, patch: Partial<PilotThreadListItem>) => {
      setSummaries((prev) => patchSummaryInList(prev, threadId, patch));
      for (const mode of ["personal", "shared"] as const) {
        const cached = listCacheRef.current[mode];
        if (cached) {
          listCacheRef.current[mode] = patchSummaryInList(cached, threadId, patch);
        }
      }
    },
    [],
  );

  const markShareOpenedInCache = useCallback(
    (threadId: string, openedAt: number) => {
      const shared = listCacheRef.current.shared;
      if (!shared?.some((item) => item.id === threadId && item.shareOpenedAt === null)) {
        return;
      }

      const nextShared = shared.map((item) =>
        item.id === threadId ? { ...item, shareOpenedAt: openedAt } : item,
      );
      listCacheRef.current.shared = nextShared;
      if (listModeRef.current === "shared") {
        setSummaries(nextShared);
      }
      syncUnopenedSharedCount();
    },
    [syncUnopenedSharedCount],
  );

  const maybeMarkShareOpened = useCallback(
    (threadId: string) => {
      const resolvedThreadId = resolveThreadId(threadId);
      if (isLocalPilotThreadId(resolvedThreadId)) {
        return;
      }

      const sharedSummary = listCacheRef.current.shared?.find(
        (item) => item.id === resolvedThreadId,
      );
      if (sharedSummary && !sharedSummary.isOwner && sharedSummary.shareOpenedAt === null) {
        markShareOpenedInCache(resolvedThreadId, Date.now());
        void markPilotThreadShareOpenedViaApi(resolvedThreadId);
      }
    },
    [markShareOpenedInCache, resolveThreadId],
  );

  const findSummaryInCache = useCallback((threadId: string): PilotThreadListItem | undefined => {
    return (
      listCacheRef.current.personal?.find((item) => item.id === threadId) ??
      listCacheRef.current.shared?.find((item) => item.id === threadId)
    );
  }, []);

  const threadHasCompleteMessages = useCallback(
    (threadId: string, thread: PilotChatThread) => {
      const summary = findSummaryInCache(threadId);
      if (!summary || summary.messageCount === 0) {
        return true;
      }
      return thread.messages.length >= summary.messageCount;
    },
    [findSummaryInCache],
  );

  const evictStaleThread = useCallback((threadId: string) => {
    threadCacheRef.current.delete(threadId);
    hydratedThreadIdsRef.current.delete(threadId);
    pendingThreadIdMapRef.current.delete(threadId);

    for (const mode of ["personal", "shared"] as const) {
      const cached = listCacheRef.current[mode];
      if (cached) {
        listCacheRef.current[mode] = cached.filter((item) => item.id !== threadId);
      }
    }

    if (listModeRef.current === "personal") {
      setSummaries(listCacheRef.current.personal ?? []);
    } else if (listModeRef.current === "shared") {
      setSummaries(listCacheRef.current.shared ?? []);
      syncUnopenedSharedCount();
    }
  }, [syncUnopenedSharedCount]);

  const resolveThreadFromServer = useCallback(async (threadId: string): Promise<PilotChatThread | null> => {
    const inflight = fetchInflightRef.current.get(threadId);
    if (inflight) {
      return inflight;
    }

    const promise = (async () => {
      const result = await fetchPilotThread(threadId);
      if (!result.ok) {
        if (result.error === "not_found") {
          evictStaleThread(threadId);
        }
        return null;
      }

      const cached = threadCacheRef.current.get(threadId);
      const merged =
        cached &&
        cached.updatedAt > result.thread.updatedAt &&
        cached.messages.length >= result.thread.messages.length
          ? { ...result.thread, ...cached, messages: cached.messages }
          : result.thread;

      threadCacheRef.current.set(threadId, merged);
      markThreadHydrated(threadId);
      return merged;
    })().finally(() => {
      fetchInflightRef.current.delete(threadId);
    });

    fetchInflightRef.current.set(threadId, promise);
    return promise;
  }, [evictStaleThread, markThreadHydrated]);

  const prefetchThread = useCallback(
    (threadId: string) => {
      if (
        threadCacheRef.current.has(threadId) &&
        hydratedThreadIdsRef.current.has(threadId)
      ) {
        return;
      }
      if (fetchInflightRef.current.has(threadId)) {
        return;
      }
      void resolveThreadFromServer(threadId)
        .then((merged) => {
          if (merged && activeThreadIdRef.current === threadId && isMountedRef.current) {
            setActiveThread(merged);
          }
        })
        .catch((error) => {
          if (!isPilotApiTransportError(error)) {
            console.error("[pilot-threads] prefetch", error);
          }
        });
    },
    [resolveThreadFromServer],
  );

  const prefetchThreadsInBackground = useCallback(
    (items: PilotThreadListItem[], skipThreadId?: string, limit = 3) => {
      let count = 0;
      for (const item of items) {
        if (item.id === skipThreadId) {
          continue;
        }
        prefetchThread(item.id);
        count += 1;
        if (count >= limit) {
          break;
        }
      }
    },
    [prefetchThread],
  );

  const persistThread = useCallback(
    async (thread: PilotChatThread) => {
      const threadId = resolveThreadId(thread.id);
      if (isLocalPilotThreadId(threadId)) {
        return;
      }

      try {
        const result = await savePilotThreadViaApi({
          threadId,
          title: thread.title,
          titleManuallySet: Boolean(thread.titleManuallySet),
          messages: thread.messages,
          createDraft: thread.createDraft ?? null,
        });

        if (!result.ok) {
          return;
        }

        const mergedMessages = mergeMessagesPreservingAuthors(
          thread.messages,
          result.thread.messages,
        );
        const persisted: PilotChatThread = {
          ...result.thread,
          messages: mergedMessages,
        };
        threadCacheRef.current.set(persisted.id, persisted);

        if (!isMountedRef.current) {
          return;
        }

        if (activeThreadIdRef.current === persisted.id) {
          setActiveThread(persisted);
        }

        const summaryPatch = {
          title: persisted.title,
          updatedAt: persisted.updatedAt,
          messageCount: persisted.messages.length,
          sharedWithCount: persisted.sharedWithCount ?? 0,
        };
        patchSummariesEverywhere(persisted.id, summaryPatch);
      } catch (error) {
        if (!isPilotApiTransportError(error)) {
          console.error("[pilot-threads] persist failed", error);
        }
      }
    },
    [patchSummariesEverywhere, resolveThreadId],
  );

  const persistThreadRef = useRef(persistThread);
  persistThreadRef.current = persistThread;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (persistFlushRef.current !== null) {
        clearTimeout(persistFlushRef.current);
        persistFlushRef.current = null;
      }
      const pending = new Map(pendingPersistRef.current);
      pendingPersistRef.current.clear();
      for (const thread of pending.values()) {
        void persistThreadRef.current(thread);
      }
    };
  }, []);

  const flushScheduledPersist = useCallback(() => {
    persistFlushRef.current = null;
    const pending = new Map(pendingPersistRef.current);
    pendingPersistRef.current.clear();
    for (const thread of pending.values()) {
      void persistThread(thread);
    }
  }, [persistThread]);

  const schedulePersist = useCallback(
    (thread: PilotChatThread) => {
      const threadId = resolveThreadId(thread.id);
      if (isLocalPilotThreadId(threadId)) {
        return;
      }

      const normalized = threadId === thread.id ? thread : { ...thread, id: threadId };
      pendingPersistRef.current.set(threadId, normalized);
      if (persistFlushRef.current !== null) {
        return;
      }
      persistFlushRef.current = setTimeout(() => {
        flushScheduledPersist();
      }, 50);
    },
    [flushScheduledPersist, resolveThreadId],
  );

  const updateThread = useCallback(
    (threadId: string, updater: (thread: PilotChatThread) => PilotChatThread) => {
      const resolvedThreadId = resolveThreadId(threadId);
      let cached = threadCacheRef.current.get(resolvedThreadId) ?? null;
      const activeId = activeThreadRef.current?.id;
      if (
        !cached &&
        (activeId === threadId || activeId === resolvedThreadId)
      ) {
        if (
          !hydratedThreadIdsRef.current.has(threadId) &&
          !hydratedThreadIdsRef.current.has(resolvedThreadId)
        ) {
          return;
        }
        cached = activeThreadRef.current;
        if (!cached) {
          return;
        }
        threadCacheRef.current.set(resolvedThreadId, cached);
      }

      if (!cached) {
        return;
      }

      const next = updater(cached);
      if (next === cached) {
        return;
      }

      const persistedThread =
        resolvedThreadId === next.id ? next : { ...next, id: resolvedThreadId };
      threadCacheRef.current.set(resolvedThreadId, persistedThread);

      if (isMountedRef.current) {
        if (activeThreadIdRef.current === threadId || activeThreadIdRef.current === resolvedThreadId) {
          activeThreadRef.current = persistedThread;
          setActiveThread(persistedThread);
        }

        patchSummariesEverywhere(resolvedThreadId, {
          title: persistedThread.title,
          updatedAt: persistedThread.updatedAt,
          messageCount: persistedThread.messages.length,
        });
      }

      schedulePersist(persistedThread);
    },
    [patchSummariesEverywhere, resolveThreadId, schedulePersist],
  );

  const refreshList = useCallback(async (mode: PilotThreadListMode) => {
    const result = await fetchPilotThreadList(mode);
    if (!result.ok) {
      return listCacheRef.current[mode] ?? [];
    }
    listCacheRef.current[mode] = result.threads;
    return result.threads;
  }, []);

  const applyListForMode = useCallback(
    (mode: PilotThreadListMode, list: PilotThreadListItem[]) => {
      listCacheRef.current[mode] = list;
      if (mode === "shared") {
        syncUnopenedSharedCount();
      }
      if (listModeRef.current === mode) {
        setSummaries(list);
      }
    },
    [syncUnopenedSharedCount],
  );

  const loadThread = useCallback(
    async (threadId: string, options?: { forceFetch?: boolean }) => {
      if (!options?.forceFetch) {
        const cached = threadCacheRef.current.get(threadId);
        if (cached && threadHasCompleteMessages(threadId, cached)) {
          setActiveThread(cached);
          setActiveThreadId(threadId);
          markThreadHydrated(threadId);
          maybeMarkShareOpened(threadId);
          return cached;
        }
      }

      const merged = await resolveThreadFromServer(threadId);
      if (!merged) {
        if (activeThreadIdRef.current === threadId) {
          setActiveThread(null);
          setActiveThreadId(null);
          const fallback = (listCacheRef.current.personal ?? []).find(
            (item) => item.id !== threadId,
          );
          if (fallback) {
            await loadThread(fallback.id);
          }
        }
        return null;
      }

      setActiveThread(merged);
      setActiveThreadId(threadId);
      maybeMarkShareOpened(threadId);
      return merged;
    },
    [
      markThreadHydrated,
      maybeMarkShareOpened,
      resolveThreadFromServer,
      threadHasCompleteMessages,
    ],
  );

  const ensureDefaultPersonalThread = useCallback(async () => {
    const cachedPersonal = listCacheRef.current.personal;
    const list = cachedPersonal ?? (await refreshList("personal"));

    if (list[0]) {
      await loadThread(list[0].id);
      return list[0];
    }

    const created = await createPilotThreadViaApi();
    if (!created.ok) {
      console.error("[pilot-threads] create default", created.error);
      return null;
    }

    const summary = threadToSummary(created.thread);
    const nextList = [summary];
    listCacheRef.current.personal = nextList;
    setSummaries(nextList);
    seedThreadCache(created.thread);
    markThreadHydrated(created.thread.id);
    setActiveThread(created.thread);
    setActiveThreadId(created.thread.id);
    return summary;
  }, [loadThread, refreshList, seedThreadCache]);

  const bootstrap = useCallback(async () => {
    setLoading(true);
    setListModeState("personal");

    const prefetchResult = await fetchPilotThreadListsPrefetch();
    if (prefetchResult.ok) {
      listCacheRef.current.personal = prefetchResult.personal;
      listCacheRef.current.shared = prefetchResult.shared;
      syncUnopenedSharedCount();
      if (prefetchResult.personal.length > 0) {
        setSummaries(prefetchResult.personal);
        const firstId = prefetchResult.personal[0]!.id;
        await loadThread(firstId);
        prefetchThreadsInBackground(prefetchResult.personal.slice(1), firstId, 3);
      }
      prefetchThreadsInBackground(prefetchResult.shared, undefined, 2);
    }

    await ensureDefaultPersonalThread();

    setLoading(false);
    setHasHydrated(true);
  }, [ensureDefaultPersonalThread, loadThread, prefetchThreadsInBackground, syncUnopenedSharedCount]);

  useEffect(() => {
    if (didBootstrapRef.current) {
      return;
    }
    didBootstrapRef.current = true;
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (!hasHydrated || loading || listMode !== "personal") {
      return;
    }
    if (summaries.length === 0 && !activeThreadId) {
      void ensureDefaultPersonalThread();
    }
  }, [
    activeThreadId,
    ensureDefaultPersonalThread,
    hasHydrated,
    listMode,
    loading,
    summaries.length,
  ]);

  const setListMode = useCallback(
    async (mode: PilotThreadListMode) => {
      setListModeState(mode);

      const cached = listCacheRef.current[mode];
      if (cached) {
        setSummaries(cached);
        setLoading(false);
        prefetchThreadsInBackground(cached.slice(0, 3), activeThreadId ?? undefined, 3);

        const pickId =
          cached.find((item) => item.id === activeThreadId)?.id ?? cached[0]?.id ?? null;

        if (pickId) {
          void loadThread(pickId);
        } else {
          setActiveThread(null);
          setActiveThreadId(null);
        }

        void refreshList(mode).then((list) => {
          applyListForMode(mode, list);
          if (list.length === 0) {
            setActiveThread(null);
            setActiveThreadId(null);
            return;
          }
          const stillValid = list.some((item) => item.id === activeThreadRef.current?.id);
          if (!stillValid) {
            void loadThread(list[0]!.id);
          }
        });
        return;
      }

      setLoading(true);
      const list = await refreshList(mode);
      applyListForMode(mode, list);

      if (list[0]) {
        await loadThread(list[0].id);
      } else {
        setActiveThread(null);
        setActiveThreadId(null);
      }
      setLoading(false);
    },
    [activeThreadId, applyListForMode, loadThread, prefetchThreadsInBackground, refreshList],
  );

  const selectThread = useCallback(
    (threadId: string) => {
      if (activeThreadRef.current?.id !== threadId && activeThreadRef.current) {
        schedulePersist(activeThreadRef.current);
      }

      const cached = threadCacheRef.current.get(threadId);
      if (cached && threadHasCompleteMessages(threadId, cached)) {
        setActiveThreadId(threadId);
        setActiveThread(cached);
        markThreadHydrated(threadId);
        maybeMarkShareOpened(threadId);
        return;
      }

      setActiveThreadId(threadId);
      const summary = findSummaryInCache(threadId);
      if (summary) {
        setActiveThread(summaryToListThread(summary));
      }

      void loadThread(threadId);
    },
    [
      findSummaryInCache,
      loadThread,
      markThreadHydrated,
      maybeMarkShareOpened,
      schedulePersist,
      threadHasCompleteMessages,
    ],
  );

  const refreshActiveThread = useCallback(async () => {
    if (!activeThreadId) {
      return;
    }
    await loadThread(activeThreadId, { forceFetch: true });
  }, [activeThreadId, loadThread]);

  const createThread = useCallback(async () => {
    const pendingId = `pending-${crypto.randomUUID()}`;
    const optimisticThread: PilotChatThread = {
      id: pendingId,
      title: getDefaultPilotThreadTitle(locale),
      messages: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
      isOwner: true,
    };
    const optimisticSummary = threadToSummary(optimisticThread);
    const nextList = sortPilotThreadListItems([
      optimisticSummary,
      ...(listCacheRef.current.personal ?? []),
    ]);
    listCacheRef.current.personal = nextList;
    setListModeState("personal");
    setSummaries(nextList);
    seedThreadCache(optimisticThread);
    markThreadHydrated(pendingId);
    setActiveThread(optimisticThread);
    setActiveThreadId(pendingId);

    const result = await createPilotThreadViaApi();
    if (!result.ok) {
      pendingThreadIdMapRef.current.delete(pendingId);
      const rolledBack = (listCacheRef.current.personal ?? []).filter(
        (item) => item.id !== pendingId,
      );
      listCacheRef.current.personal = rolledBack;
      setSummaries(rolledBack);
      threadCacheRef.current.delete(pendingId);
      hydratedThreadIdsRef.current.delete(pendingId);
      if (activeThreadIdRef.current === pendingId) {
        const fallback = rolledBack[0];
        if (fallback) {
          void loadThread(fallback.id);
        } else {
          setActiveThread(null);
          setActiveThreadId(null);
        }
      }
      return null;
    }

    const optimistic = threadCacheRef.current.get(pendingId);
    pendingThreadIdMapRef.current.set(pendingId, result.thread.id);
    const mergedThread = mergeOptimisticPilotThread(result.thread, optimistic);

    const summary = threadToSummary(mergedThread);
    const replacedList = sortPilotThreadListItems([
      summary,
      ...(listCacheRef.current.personal ?? []).filter(
        (item) => item.id !== pendingId && item.id !== summary.id,
      ),
    ]);
    listCacheRef.current.personal = replacedList;
    setSummaries(replacedList);
    threadCacheRef.current.delete(pendingId);
    hydratedThreadIdsRef.current.delete(pendingId);
    seedThreadCache(mergedThread);
    markThreadHydrated(mergedThread.id);
    setActiveThread(mergedThread);
    setActiveThreadId(mergedThread.id);
    schedulePersist(mergedThread);
    return mergedThread.id;
  }, [loadThread, locale, markThreadHydrated, schedulePersist, seedThreadCache]);

  const deleteThread = useCallback(
    async (threadId: string) => {
      const resolvedThreadId = resolveThreadId(threadId);
      if (isLocalPilotThreadId(resolvedThreadId)) {
        return false;
      }

      const result = await deletePilotThreadViaApi(resolvedThreadId);
      if (!result.ok) {
        return false;
      }

      threadCacheRef.current.delete(threadId);

      const list = await refreshList(listMode);
      applyListForMode(listMode, list);

      if (activeThreadId === threadId) {
        if (list[0]) {
          await loadThread(list[0].id);
        } else if (listMode === "personal") {
          const created = await createPilotThreadViaApi();
          if (created.ok) {
            const summary = threadToSummary(created.thread);
            const personalList = [summary];
            listCacheRef.current.personal = personalList;
            setSummaries(personalList);
            seedThreadCache(created.thread);
            await loadThread(created.thread.id);
          }
        } else {
          setActiveThread(null);
          setActiveThreadId(null);
        }
      }
      return true;
    },
    [activeThreadId, applyListForMode, listMode, loadThread, refreshList, resolveThreadId, seedThreadCache],
  );

  const updateThreadMessages = useCallback(
    (
      threadId: string,
      updater: (messages: PilotMessage[]) => PilotMessage[],
      options?: { titleFromText?: string },
    ) => {
      updateThread(threadId, (thread) => {
        const hadUserMessages = thread.messages.some((m) => m.role === "user");
        const messages = updater(thread.messages);
        const shouldAutoTitle =
          !hadUserMessages &&
          !thread.titleManuallySet &&
          Boolean(options?.titleFromText);

        return {
          ...thread,
          messages,
          title: shouldAutoTitle
            ? titleFromFirstMessage(options!.titleFromText!, locale)
            : thread.title,
          updatedAt: Date.now(),
        };
      });
    },
    [updateThread, locale],
  );

  const setThreadCreateDraft = useCallback(
    (threadId: string, createDraft: PilotCreateDraft | null) => {
      updateThread(threadId, (thread) => ({ ...thread, createDraft, updatedAt: Date.now() }));
    },
    [updateThread],
  );

  const renameThread = useCallback(
    (threadId: string, title: string) => {
      const trimmed = title.trim();
      if (!trimmed) {
        return false;
      }

      updateThread(threadId, (thread) => ({
        ...thread,
        title: trimmed,
        titleManuallySet: true,
        updatedAt: Date.now(),
      }));
      return true;
    },
    [updateThread],
  );

  const togglePin = useCallback(
    async (threadId: string) => {
      const summary =
        summaries.find((item) => item.id === threadId) ??
        listCacheRef.current.personal?.find((item) => item.id === threadId) ??
        listCacheRef.current.shared?.find((item) => item.id === threadId);

      if (!summary) {
        return false;
      }

      const nextPinned = !summary.isPinned;
      const pinnedAt = nextPinned ? new Date().toISOString() : null;
      const patch = { isPinned: nextPinned, pinnedAt };

      const applyPinPatch = (patchToApply: Partial<PilotThreadListItem>) => {
        for (const mode of ["personal", "shared"] as const) {
          const cached = listCacheRef.current[mode];
          if (!cached) {
            continue;
          }
          const next = sortPilotThreadListItems(
            patchSummaryInList(cached, threadId, patchToApply),
          );
          listCacheRef.current[mode] = next;
          if (listModeRef.current === mode) {
            setSummaries(next);
          }
        }
      };

      applyPinPatch(patch);

      const result = await togglePilotThreadPinViaApi({
        threadId: resolveThreadId(threadId),
        pinned: nextPinned,
      });
      if (!result.ok) {
        applyPinPatch({
          isPinned: summary.isPinned,
          pinnedAt: summary.pinnedAt ?? null,
        });
        return false;
      }

      return true;
    },
    [summaries, resolveThreadId],
  );

  const threads = summaries.map(summaryToListThread);

  return {
    listMode,
    setListMode,
    threads,
    summaries,
    activeThread,
    activeThreadId,
    loading,
    hasHydrated,
    unopenedSharedCount,
    selectThread,
    prefetchThread,
    isThreadHydrated,
    createThread,
    deleteThread,
    updateThreadMessages,
    setThreadCreateDraft,
    renameThread,
    togglePin,
    refreshActiveThread,
    refreshList: () => refreshList(listMode),
    setActiveThreadFromServer: (thread: PilotChatThread) => {
      seedThreadCache(thread);
      setActiveThread(thread);
    },
    cacheThreadFromServer: (thread: PilotChatThread) => {
      seedThreadCache(thread);
      patchSummariesEverywhere(thread.id, {
        title: thread.title,
        updatedAt: thread.updatedAt,
        messageCount: thread.messages.length,
        sharedWithCount: thread.sharedWithCount ?? 0,
      });
      if (activeThreadIdRef.current === thread.id) {
        setActiveThread(thread);
      }
    },
    getThread,
  };
}
