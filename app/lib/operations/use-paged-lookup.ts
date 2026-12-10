"use client";

import { useCallback, useEffect, useRef, useState, type UIEvent } from "react";

import {
  loadLookupPage,
  peekLookupPage,
  prefetchLookupOptions,
  type LookupOption,
} from "@/lib/operations/lookup-options-cache";

const SEARCH_DEBOUNCE_MS = 250;

type Args = {
  targetSchemaId: string | null | undefined;
  fieldApiName?: string;
  query?: string;
  enabled: boolean;
  prefetch?: boolean;
};

export function usePagedLookup({
  targetSchemaId,
  fieldApiName,
  query,
  enabled,
  prefetch = false,
}: Args) {
  const queryKey = query?.trim() ?? "";
  const [records, setRecords] = useState<LookupOption[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const loadingMoreRef = useRef(false);
  const recordsRef = useRef(records);
  recordsRef.current = records;

  useEffect(() => {
    if (!prefetch || !targetSchemaId) {
      return;
    }
    prefetchLookupOptions({
      targetSchemaId,
      fieldApiName,
    });
  }, [prefetch, targetSchemaId, fieldApiName]);

  useEffect(() => {
    if (!enabled || !targetSchemaId) {
      return;
    }

    let cancelled = false;
    const peeked = peekLookupPage({
      targetSchemaId,
      fieldApiName,
      query: queryKey,
    });
    if (peeked) {
      setRecords(peeked.records);
      setHasMore(peeked.hasMore);
      setIsLoading(false);
    } else {
      setRecords([]);
      setHasMore(false);
      setIsLoading(true);
    }

    const timer = window.setTimeout(
      () => {
        void loadLookupPage({
          targetSchemaId,
          fieldApiName,
          query: queryKey || undefined,
          offset: 0,
        })
          .then((result) => {
            if (cancelled) {
              return;
            }
            setRecords(result.records);
            setHasMore(result.hasMore);
          })
          .finally(() => {
            if (!cancelled) {
              setIsLoading(false);
            }
          });
      },
      peeked || !queryKey ? 0 : SEARCH_DEBOUNCE_MS,
    );

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [enabled, targetSchemaId, fieldApiName, queryKey]);

  const loadMore = useCallback(() => {
    if (!enabled || !targetSchemaId || !hasMore || loadingMoreRef.current) {
      return;
    }
    loadingMoreRef.current = true;
    setIsLoadingMore(true);
    const offset = recordsRef.current.length;
    void loadLookupPage({
      targetSchemaId,
      fieldApiName,
      query: queryKey || undefined,
      offset,
    })
      .then((result) => {
        setRecords(result.records);
        setHasMore(result.hasMore);
      })
      .finally(() => {
        loadingMoreRef.current = false;
        setIsLoadingMore(false);
      });
  }, [enabled, fieldApiName, hasMore, queryKey, targetSchemaId]);

  const onListScroll = useCallback(
    (event: UIEvent<HTMLElement>) => {
      const el = event.currentTarget;
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 20) {
        loadMore();
      }
    },
    [loadMore],
  );

  return {
    records,
    isLoading,
    isLoadingMore,
    hasMore,
    loadMore,
    onListScroll,
  };
}
