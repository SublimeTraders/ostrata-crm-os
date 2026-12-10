"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";

import { getLiveViewAction, getLiveViewSeedAction } from "@/app/[locale]/dashboard/views/actions";
import { LiveViewSandbox } from "@/components/live-views/live-view-sandbox";
import { useLiveViewPreviewCapture } from "@/lib/live-views/use-live-view-preview-capture";
import type { LiveViewRuntimeSeed } from "@/lib/live-views/types";
import {
  isServerActionTransportError,
  logUnlessPilotTransportError,
} from "@/lib/operations/server-action-errors";

type QueueItem = {
  viewId: string;
  htmlVersion: number;
};

type PreviewBackfillContextValue = {
  enqueue: (item: QueueItem) => void;
  requestRecapture: (item: QueueItem) => void;
  notifyPreviewSaved: (viewId: string, previewUrl: string) => void;
  notifyPreviewFailed: (viewId: string) => void;
  registerPreviewListener: (
    viewId: string,
    listener: (previewUrl: string) => void,
  ) => () => void;
  registerPreviewFailedListener: (viewId: string, listener: () => void) => () => void;
};

const PreviewBackfillContext = createContext<PreviewBackfillContextValue | null>(null);

export function LiveViewPreviewBackfillProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const queueRef = useRef<QueueItem[]>([]);
  const queuedKeysRef = useRef(new Set<string>());
  const listenersRef = useRef(new Map<string, (previewUrl: string) => void>());
  const failedListenersRef = useRef(new Map<string, () => void>());
  const retryCountsRef = useRef(new Map<string, number>());
  const activeRef = useRef<QueueItem | null>(null);
  const captureInFlightRef = useRef(false);
  const [active, setActive] = useState<QueueItem | null>(null);
  const [captureHtml, setCaptureHtml] = useState("");
  const [captureSeed, setCaptureSeed] = useState<LiveViewRuntimeSeed | null>(null);

  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  const notifyPreviewSaved = useCallback((viewId: string, previewUrl: string) => {
    listenersRef.current.get(viewId)?.(previewUrl);
  }, []);

  const notifyPreviewFailed = useCallback((viewId: string) => {
    failedListenersRef.current.get(viewId)?.();
  }, []);

  const registerPreviewListener = useCallback(
    (viewId: string, listener: (previewUrl: string) => void) => {
      listenersRef.current.set(viewId, listener);
      return () => {
        listenersRef.current.delete(viewId);
      };
    },
    [],
  );

  const registerPreviewFailedListener = useCallback((viewId: string, listener: () => void) => {
    failedListenersRef.current.set(viewId, listener);
    return () => {
      failedListenersRef.current.delete(viewId);
    };
  }, []);

  const finishActive = useCallback(() => {
    setCaptureHtml("");
    setCaptureSeed(null);
    const next = queueRef.current.shift() ?? null;
    setActive(next);
  }, []);

  const queueKey = (item: QueueItem) => `${item.viewId}:${item.htmlVersion}`;

  const enqueue = useCallback((item: QueueItem) => {
    const key = queueKey(item);
    if (queuedKeysRef.current.has(key)) {
      return;
    }
    queuedKeysRef.current.add(key);

    setActive((current) => {
      if (current) {
        queueRef.current.push(item);
        return current;
      }
      return item;
    });
  }, []);

  const requestRecapture = useCallback(
    (item: QueueItem) => {
      retryCountsRef.current.delete(item.viewId);
      queuedKeysRef.current.delete(queueKey(item));
      enqueue(item);
    },
    [enqueue],
  );

  const failActiveCapture = useCallback(
    (current: QueueItem, reason: string) => {
      const key = queueKey(current);
      queuedKeysRef.current.delete(key);

      const attempts = (retryCountsRef.current.get(current.viewId) ?? 0) + 1;
      retryCountsRef.current.set(current.viewId, attempts);
      finishActive();

      if (process.env.NODE_ENV === "development") {
        console.warn("[live-views] preview backfill attempt failed", {
          viewId: current.viewId,
          htmlVersion: current.htmlVersion,
          attempts,
          reason,
        });
      }

      if (attempts < 5) {
        window.setTimeout(() => {
          queuedKeysRef.current.delete(key);
          enqueue(current);
        }, 1000 * attempts);
        return;
      }

      notifyPreviewFailed(current.viewId);
    },
    [enqueue, finishActive, notifyPreviewFailed],
  );

  useEffect(() => {
    if (!active || captureHtml) {
      return;
    }

    let cancelled = false;
    const current = active;

    void Promise.all([getLiveViewAction(current.viewId), getLiveViewSeedAction(current.viewId)])
      .then(([viewResult, seedResult]) => {
        if (cancelled) {
          return;
        }

        if (!viewResult.ok || !seedResult.ok) {
          if (process.env.NODE_ENV === "development") {
            console.warn("[live-views] preview backfill load failed", {
              viewId: current.viewId,
              viewError: viewResult.ok ? null : viewResult.error,
              seedError: seedResult.ok ? null : seedResult.error,
            });
          }
          failActiveCapture(current, "load-failed");
          return;
        }

        setCaptureHtml(viewResult.view.html);
        setCaptureSeed(seedResult.seed);
      })
      .catch((error) => {
        if (cancelled) {
          return;
        }
        logUnlessPilotTransportError("[live-views] preview backfill load", error);
        // HMR / navigation aborts look like transport errors; still free the queue.
        failActiveCapture(
          current,
          isServerActionTransportError(error) ? "transport" : "unexpected",
        );
      });

    return () => {
      cancelled = true;
    };
  }, [active, captureHtml, failActiveCapture]);

  const { capturePreview } = useLiveViewPreviewCapture({
    viewId: active?.viewId ?? "",
    htmlVersion: active?.htmlVersion ?? 0,
    enabled: Boolean(active),
    skipIfCaptured: false,
  });

  const handleCaptured = useCallback(
    async (iframe: HTMLIFrameElement) => {
      const current = activeRef.current;
      if (!current || captureInFlightRef.current) {
        return;
      }

      captureInFlightRef.current = true;
      try {
        const previewUrl = await capturePreview(iframe);
        const latest = activeRef.current;
        if (!latest || latest.viewId !== current.viewId) {
          return;
        }

        const key = queueKey(current);
        queuedKeysRef.current.delete(key);

        if (previewUrl) {
          retryCountsRef.current.delete(current.viewId);
          notifyPreviewSaved(current.viewId, previewUrl);
          router.refresh();
          finishActive();
          return;
        }

        failActiveCapture(current, "empty-capture");
      } finally {
        captureInFlightRef.current = false;
      }
    },
    [capturePreview, failActiveCapture, finishActive, notifyPreviewSaved, router],
  );

  useEffect(() => {
    if (!active || !captureHtml || !captureSeed) {
      return;
    }

    const current = active;
    const timeout = window.setTimeout(() => {
      if (activeRef.current?.viewId !== current.viewId) {
        return;
      }
      if (captureInFlightRef.current) {
        return;
      }
      failActiveCapture(current, "watchdog-timeout");
    }, 45_000);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [active, captureHtml, captureSeed, failActiveCapture]);

  const contextValue = useMemo(
    () => ({
      enqueue,
      requestRecapture,
      notifyPreviewSaved,
      notifyPreviewFailed,
      registerPreviewListener,
      registerPreviewFailedListener,
    }),
    [
      enqueue,
      notifyPreviewFailed,
      notifyPreviewSaved,
      registerPreviewFailedListener,
      registerPreviewListener,
      requestRecapture,
    ],
  );

  return (
    <PreviewBackfillContext.Provider value={contextValue}>
      {children}
      {active && captureHtml && captureSeed ? (
        <div
          aria-hidden
          className="pointer-events-none fixed top-0 -left-[9999px] h-[720px] w-[1000px] overflow-hidden"
        >
          <LiveViewSandbox
            viewId={active.viewId}
            storedHtml={captureHtml}
            htmlVersion={active.htmlVersion}
            initialSeed={captureSeed}
            previewCaptureDelayMs={1600}
            previewCaptureMode
            onPreviewCaptureReady={(iframe) => void handleCaptured(iframe)}
          />
        </div>
      ) : null}
    </PreviewBackfillContext.Provider>
  );
}

export function useLiveViewPreviewBackfill() {
  return useContext(PreviewBackfillContext);
}

type CardBackfillProps = {
  viewId: string;
  htmlVersion: number;
  hasPreview: boolean;
  onPreviewSaved: (previewUrl: string) => void;
  onPreviewFailed?: () => void;
  onPreviewStale?: () => void;
  recaptureToken?: number;
  previewFailed?: boolean;
};

export function LiveViewCardPreviewBackfill({
  viewId,
  htmlVersion,
  hasPreview,
  onPreviewSaved,
  onPreviewFailed,
  onPreviewStale,
  recaptureToken = 0,
  previewFailed = false,
}: CardBackfillProps) {
  const backfill = useLiveViewPreviewBackfill();
  const lastVersionRef = useRef(htmlVersion);
  const failedRecaptureRef = useRef(false);

  useEffect(() => {
    if (!backfill) {
      return;
    }

    return backfill.registerPreviewListener(viewId, onPreviewSaved);
  }, [backfill, onPreviewSaved, viewId]);

  useEffect(() => {
    if (!backfill || !onPreviewFailed) {
      return;
    }

    return backfill.registerPreviewFailedListener(viewId, onPreviewFailed);
  }, [backfill, onPreviewFailed, viewId]);

  useEffect(() => {
    if (!backfill || !previewFailed || failedRecaptureRef.current) {
      return;
    }

    failedRecaptureRef.current = true;
    onPreviewStale?.();
    backfill.requestRecapture({ viewId, htmlVersion });
  }, [backfill, htmlVersion, onPreviewStale, previewFailed, viewId]);

  useEffect(() => {
    if (!backfill || recaptureToken < 1) {
      return;
    }

    onPreviewStale?.();
    backfill.requestRecapture({ viewId, htmlVersion });
  }, [backfill, htmlVersion, onPreviewStale, recaptureToken, viewId]);

  useEffect(() => {
    if (!backfill) {
      return;
    }

    if (lastVersionRef.current !== htmlVersion) {
      lastVersionRef.current = htmlVersion;
      onPreviewStale?.();
      backfill.enqueue({ viewId, htmlVersion });
      return;
    }

    if (!hasPreview) {
      backfill.enqueue({ viewId, htmlVersion });
    }
  }, [backfill, hasPreview, htmlVersion, onPreviewStale, viewId]);

  return null;
}
