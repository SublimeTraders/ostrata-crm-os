"use client";

import { useLocale } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { getLiveViewSeedAction } from "@/app/[locale]/dashboard/views/actions";
import { startEmailComposeAction } from "@/app/[locale]/dashboard/operations/email-compose-actions";
import { EmailComposeBottomSheet } from "@/components/email/email-compose-bottom-sheet";
import type { AppLocale } from "@/i18n/config";
import { CONTACTS_OBJECT_NAME } from "@/lib/workspace/contacts-schema";
import { catchPilotTransportError } from "@/lib/operations/server-action-errors";
import type { PilotEmailComposeMeta } from "@/lib/operations/types";
import {
  LIVE_VIEW_BRIDGE_CHANNEL,
  type LiveViewBridgeResponse,
} from "@/lib/live-views/bridge-protocol";
import { wrapLiveViewSrcDoc } from "@/lib/live-views/build-runtime-stub";
import type { LiveViewTheme } from "@/lib/live-views/live-view-base-styles";
import type { LiveViewSelectedElement } from "@/lib/live-views/live-view-element-picker";
import type { LiveViewRuntimeSeed } from "@/lib/live-views/types";

const MIN_IFRAME_HEIGHT = 120;
const MAX_IFRAME_HEIGHT = 12000;

type Props = {
  viewId: string;
  storedHtml: string;
  htmlVersion: number;
  initialSeed?: LiveViewRuntimeSeed;
  onRegisterRefresh?: (refresh: () => Promise<void>) => void;
  onRegisterSelectMode?: (setSelectMode: (active: boolean) => void) => void;
  onElementSelected?: (element: LiveViewSelectedElement) => void;
  onElementSelectCancelled?: () => void;
  onPreviewCaptureReady?: (iframe: HTMLIFrameElement) => void;
  previewCaptureDelayMs?: number;
  iframeSizing?: "viewport" | "content";
  /** Omit Google Fonts <link> so html-to-image can rasterize without SecurityError. */
  previewCaptureMode?: boolean;
};

export function LiveViewSandbox({
  viewId,
  storedHtml,
  htmlVersion,
  initialSeed,
  onRegisterRefresh,
  onRegisterSelectMode,
  onElementSelected,
  onElementSelectCancelled,
  onPreviewCaptureReady,
  previewCaptureDelayMs = 900,
  iframeSizing = "viewport",
  previewCaptureMode = false,
}: Props) {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("views");
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [seed, setSeed] = useState<LiveViewRuntimeSeed | null>(initialSeed ?? null);
  const [seedVersion, setSeedVersion] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [contentHeight, setContentHeight] = useState(MIN_IFRAME_HEIGHT);
  const [fillHeight, setFillHeight] = useState(MIN_IFRAME_HEIGHT);
  const [composeSheet, setComposeSheet] = useState<{
    meta: PilotEmailComposeMeta | null;
    loading: boolean;
    error: string | null;
  }>({ meta: null, loading: false, error: null });
  // Keep SSR + first client render aligned; sync real theme after hydration.
  const [theme, setTheme] = useState<LiveViewTheme>("dark");
  const previewCaptureTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [prevViewId, setPrevViewId] = useState(viewId);
  if (viewId !== prevViewId) {
    setPrevViewId(viewId);
    if (contentHeight !== MIN_IFRAME_HEIGHT) setContentHeight(MIN_IFRAME_HEIGHT);
    if (fillHeight !== MIN_IFRAME_HEIGHT) setFillHeight(MIN_IFRAME_HEIGHT);
    if (seedVersion !== 0) setSeedVersion(0);
    if (loadError !== null) setLoadError(null);
    if (initialSeed && seed !== initialSeed) setSeed(initialSeed);
  }
  const [prevInitialSeed, setPrevInitialSeed] = useState(initialSeed);
  if (initialSeed && initialSeed !== prevInitialSeed) {
    setPrevInitialSeed(initialSeed);
    if (seed !== initialSeed) setSeed(initialSeed);
  }

  useLayoutEffect(() => {
    const root = document.documentElement;
    const sync = () => setTheme(readDocumentTheme());
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (initialSeed) {
      return;
    }
    let cancelled = false;
    void catchPilotTransportError(
      getLiveViewSeedAction(viewId).then((result) => {
        if (cancelled) return;
        if (result.ok) {
          setSeed(result.seed);
        } else {
          setLoadError(result.error);
        }
      }),
      "[live-view-sandbox] load seed",
    );
    return () => {
      cancelled = true;
    };
  }, [viewId, initialSeed]);

  const reloadSeed = useCallback(async () => {
    const result = await getLiveViewSeedAction(viewId);
    if (result.ok) {
      setSeed(result.seed);
      setSeedVersion((version) => version + 1);
    }
  }, [viewId]);

  const srcDoc = useMemo(() => {
    if (!seed) return "";
    return wrapLiveViewSrcDoc(storedHtml, seed, {
      theme,
      locale: locale as AppLocale,
      skipExternalFontLink: previewCaptureMode,
    });
  }, [storedHtml, seed, theme, locale, previewCaptureMode]);

  const contactsSchemaId = useMemo(
    () => seed?.schemas.find((schema) => schema.schemaName === CONTACTS_OBJECT_NAME)?.schemaId ?? "",
    [seed?.schemas],
  );

  const openComposeSheet = useCallback(
    async (input: {
      contactId: string;
      instructions?: string;
      sourceSchemaId?: string;
      sourceRecordId?: string;
    }) => {
      setComposeSheet({ meta: null, loading: true, error: null });
      const result = await startEmailComposeAction({
        contactId: input.contactId,
        instructions: input.instructions,
        sourceRecord:
          input.sourceSchemaId && input.sourceRecordId
            ? {
                schemaId: input.sourceSchemaId,
                recordId: input.sourceRecordId,
                schemaName:
                  seed?.schemas.find((schema) => schema.schemaId === input.sourceSchemaId)
                    ?.schemaName ?? "",
              }
            : undefined,
        generateDraft: false,
      });
      if (!result.ok) {
        setComposeSheet({ meta: null, loading: false, error: result.error });
        return;
      }
      setComposeSheet({ meta: result.meta, loading: false, error: null });
    },
    [seed?.schemas],
  );

  const bootIframeView = useCallback(() => {
    iframeRef.current?.contentWindow?.postMessage(
      { channel: LIVE_VIEW_BRIDGE_CHANNEL, type: "live_view_boot" },
      "*",
    );
  }, []);

  const schedulePreviewCapture = useCallback(() => {
    if (!onPreviewCaptureReady) {
      return;
    }

    if (previewCaptureTimerRef.current) {
      clearTimeout(previewCaptureTimerRef.current);
    }

    previewCaptureTimerRef.current = setTimeout(() => {
      const iframe = iframeRef.current;
      if (iframe) {
        onPreviewCaptureReady(iframe);
      }
    }, previewCaptureDelayMs);
  }, [onPreviewCaptureReady, previewCaptureDelayMs]);

  useEffect(() => {
    return () => {
      if (previewCaptureTimerRef.current) {
        clearTimeout(previewCaptureTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    schedulePreviewCapture();
  }, [htmlVersion, seedVersion, theme, schedulePreviewCapture]);

  useEffect(() => {
    onRegisterRefresh?.(reloadSeed);
  }, [onRegisterRefresh, reloadSeed]);

  useEffect(() => {
    onRegisterSelectMode?.((active: boolean) => {
      iframeRef.current?.contentWindow?.postMessage(
        { channel: LIVE_VIEW_BRIDGE_CHANNEL, type: "set_element_select", active },
        "*",
      );
    });
  }, [onRegisterSelectMode]);

  useLayoutEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;

    const measure = () => {
      const scrollHost = frame.closest("[data-live-view-scroll]") as HTMLElement | null;
      const hostHeight = scrollHost?.clientHeight ?? frame.clientHeight;
      const header = document.querySelector("[data-live-view-header]");
      const headerHeight = header?.getBoundingClientRect().height ?? 0;
      const navHeight = Number.parseFloat(
        getComputedStyle(document.documentElement).getPropertyValue("--site-nav-height"),
      );
      const viewportFallback =
        window.innerHeight -
        (Number.isFinite(navHeight) ? navHeight : 56) -
        headerHeight;
      const next = Math.max(hostHeight, viewportFallback, MIN_IFRAME_HEIGHT);
      setFillHeight(next);
    };

    measure();
    const resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(frame);

    let node: HTMLElement | null = frame.parentElement;
    while (node) {
      resizeObserver.observe(node);
      node = node.parentElement;
    }

    return () => resizeObserver.disconnect();
  }, [srcDoc]);

  const iframeHeight =
    iframeSizing === "content"
      ? Math.min(Math.max(contentHeight, fillHeight, MIN_IFRAME_HEIGHT), MAX_IFRAME_HEIGHT)
      : fillHeight;

  const postViewportHeightToIframe = useCallback(() => {
    iframeRef.current?.contentWindow?.postMessage(
      {
        channel: LIVE_VIEW_BRIDGE_CHANNEL,
        type: "live_view_viewport_sync",
        viewportHeight: fillHeight,
      },
      "*",
    );
  }, [fillHeight]);

  useEffect(() => {
    postViewportHeightToIframe();
  }, [fillHeight, srcDoc, postViewportHeightToIframe]);

  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe || !srcDoc) return;

    const syncViewport = () => {
      postViewportHeightToIframe();
    };

    const scrollRoots = new Set<HTMLElement | Window>([window]);
    let node: HTMLElement | null = iframe.parentElement;
    while (node) {
      const style = window.getComputedStyle(node);
      if (/(auto|scroll|overlay)/.test(style.overflowY) || /(auto|scroll|overlay)/.test(style.overflow)) {
        scrollRoots.add(node);
      }
      node = node.parentElement;
    }

    scrollRoots.forEach((root) => {
      root.addEventListener("scroll", syncViewport, { passive: true });
    });
    window.addEventListener("resize", syncViewport, { passive: true });

    const resizeObserver = new ResizeObserver(syncViewport);
    resizeObserver.observe(iframe);

    syncViewport();

    return () => {
      scrollRoots.forEach((root) => {
        root.removeEventListener("scroll", syncViewport);
      });
      window.removeEventListener("resize", syncViewport);
      resizeObserver.disconnect();
    };
  }, [srcDoc, postViewportHeightToIframe]);

  const callBridge = useCallback(
    async (payload: unknown) => {
      const response = await fetch(`/api/live-views/${encodeURIComponent(viewId)}/bridge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        credentials: "same-origin",
      });

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        throw new Error(text || `Bridge request failed (${response.status})`);
      }

      return (await response.json()) as LiveViewBridgeResponse;
    },
    [viewId],
  );

  const onBridgeMessage = useCallback(
    async (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const data = event.data as {
        channel?: string;
        type?: string;
        height?: number;
        deltaY?: number;
        requestId?: string;
        schemaId?: string;
        recordId?: string;
      };
      if (data?.channel !== LIVE_VIEW_BRIDGE_CHANNEL) return;

      if (data.type === "live_view_resize" && typeof data.height === "number") {
        setContentHeight(Math.ceil(data.height));
        schedulePreviewCapture();
        return;
      }

      if (data.type === "live_view_scroll_pass" && typeof data.deltaY === "number") {
        const scrollHost = document.querySelector("[data-live-view-scroll]") as HTMLElement | null;
        if (scrollHost) {
          scrollHost.scrollTop += data.deltaY;
        }
        return;
      }

      if (data.type === "live_view_refresh_done") {
        return;
      }

      if (data.type === "element_selected") {
        const element = (event.data as { element?: LiveViewSelectedElement }).element;
        if (element) onElementSelected?.(element);
        return;
      }

      if (data.type === "element_select_cancelled") {
        onElementSelectCancelled?.();
        return;
      }

      if (data.type === "open_record" && data.schemaId && data.recordId) {
        router.push({
          pathname: "/dashboard/operations",
          query: {
            schemaId: data.schemaId,
            recordId: data.recordId,
          },
        });
        return;
      }

      if (data.type === "compose_email") {
        const payload = event.data as {
          contactId?: string;
          instructions?: string;
          sourceSchemaId?: string;
          sourceRecordId?: string;
        };
        if (payload.contactId) {
          void openComposeSheet({
            contactId: payload.contactId,
            instructions: payload.instructions,
            sourceSchemaId: payload.sourceSchemaId,
            sourceRecordId: payload.sourceRecordId,
          });
        }
        return;
      }

      if (data.type === "download_csv") {
        const payload = event.data as {
          filename?: string;
          content?: string;
        };
        if (typeof payload.content === "string") {
          const blob = new Blob([payload.content], {
            type: "text/csv;charset=utf-8;",
          });
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = url;
          link.download =
            typeof payload.filename === "string" && payload.filename.trim()
              ? payload.filename.trim()
              : "export.csv";
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
        return;
      }

      try {
        const response = await callBridge(event.data);
        iframeRef.current?.contentWindow?.postMessage(response, "*");
      } catch (err) {
        const requestId =
          typeof (event.data as { requestId?: unknown })?.requestId === "string"
            ? (event.data as { requestId: string }).requestId
            : "unknown";
        iframeRef.current?.contentWindow?.postMessage(
          {
            channel: LIVE_VIEW_BRIDGE_CHANNEL,
            requestId,
            ok: false,
            error: err instanceof Error ? err.message : "Bridge request failed",
          },
          "*",
        );
      }
    },
    [router, onElementSelected, onElementSelectCancelled, schedulePreviewCapture, callBridge, openComposeSheet],
  );

  useEffect(() => {
    window.addEventListener("message", onBridgeMessage);
    return () => window.removeEventListener("message", onBridgeMessage);
  }, [onBridgeMessage]);

  if (loadError) {
    return (
      <p className="p-[length:var(--space-4)] text-[length:var(--text-sm)] text-[var(--danger)]">
        {loadError}
      </p>
    );
  }

  if (!srcDoc) {
    return (
      <div className="flex min-h-[20rem] items-center justify-center text-[var(--fg-3)]">
        {t("loadingView")}
      </div>
    );
  }

  return (
    <>
      <div
        ref={frameRef}
        className="relative w-full"
        data-live-view-frame
        style={{ minHeight: fillHeight }}
      >
        <iframe
          key={`${viewId}-${htmlVersion}-${seedVersion}-${theme}`}
          ref={iframeRef}
          title="Live view"
          className="block w-full border-0 bg-transparent"
          style={{ height: iframeHeight, minHeight: fillHeight }}
          sandbox="allow-scripts allow-same-origin allow-modals allow-downloads"
          srcDoc={srcDoc}
          onLoad={() => {
            bootIframeView();
            schedulePreviewCapture();
          }}
        />
      </div>
      <EmailComposeBottomSheet
        open={composeSheet.loading || composeSheet.meta != null || composeSheet.error != null}
        meta={composeSheet.meta}
        contactsSchemaId={contactsSchemaId}
        loading={composeSheet.loading}
        error={composeSheet.error}
        onClose={() => setComposeSheet({ meta: null, loading: false, error: null })}
        onMetaChange={(meta) => setComposeSheet((current) => ({ ...current, meta }))}
      />
    </>
  );
}

function readDocumentTheme(): LiveViewTheme {
  if (typeof document === "undefined") {
    return "dark";
  }
  return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
}
