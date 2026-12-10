"use client";

import { RefreshCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useRef, useState } from "react";

import { HELP_PUBLIC_PATH } from "@/lib/help/constants";

import { getLiveViewAction } from "@/app/[locale]/dashboard/views/actions";
import {
  LiveViewChatPanel,
  LiveViewModifyButton,
} from "@/components/live-views/live-view-chat-dock";
import { LiveViewDetailClient } from "@/components/live-views/live-view-detail-client";
import { LiveViewRenameTitle } from "@/components/live-views/live-view-rename-title";
import { LiveViewShareButton } from "@/components/live-views/live-view-share-button";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { LiveViewSelectedElement } from "@/lib/live-views/live-view-element-picker";
import { useLiveViewPreviewCapture } from "@/lib/live-views/use-live-view-preview-capture";
import type { LiveViewRuntimeSeed } from "@/lib/live-views/types";
import { cn } from "@/lib/utils";

type Props = {
  viewId: string;
  title: string;
  storedHtml: string;
  htmlVersion: number;
  canEdit: boolean;
  initialSeed: LiveViewRuntimeSeed;
  pilotName: string;
  pilotAvatarUrl?: string | null;
};

export function LiveViewPageShell({
  viewId,
  title,
  storedHtml: initialHtml,
  htmlVersion: initialVersion,
  canEdit,
  initialSeed,
  pilotName,
  pilotAvatarUrl,
}: Props) {
  const t = useTranslations("views");
  const [html, setHtml] = useState(initialHtml);
  const [htmlVersion, setHtmlVersion] = useState(initialVersion);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatBusy, setChatBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [viewTitle, setViewTitle] = useState(title);
  const [selectingElement, setSelectingElement] = useState(false);
  const [selectedElement, setSelectedElement] = useState<LiveViewSelectedElement | null>(null);
  const refreshViewRef = useRef<(() => Promise<void>) | null>(null);
  const setSelectModeRef = useRef<((active: boolean) => void) | null>(null);
  const { capturePreview } = useLiveViewPreviewCapture({
    viewId,
    htmlVersion,
    enabled: true,
  });

  const toggleSelectElement = useCallback(() => {
    setSelectingElement((prev) => {
      const next = !prev;
      setSelectModeRef.current?.(next);
      return next;
    });
  }, []);

  const handleElementSelected = useCallback((element: LiveViewSelectedElement) => {
    setSelectedElement(element);
    setSelectingElement(false);
  }, []);

  const handleElementSelectCancelled = useCallback(() => {
    setSelectingElement(false);
  }, []);

  const handleChatOpenChange = useCallback((open: boolean) => {
    setChatOpen(open);
    if (!open) {
      setSelectModeRef.current?.(false);
      setSelectingElement(false);
    }
  }, []);

  const handleViewUpdated = useCallback(
    async (version: number) => {
      const result = await getLiveViewAction(viewId);
      if (result.ok) {
        setHtml(result.view.html);
        setHtmlVersion(result.view.htmlVersion);
      } else {
        setHtmlVersion(version);
      }
    },
    [viewId],
  );

  const handleRefresh = useCallback(async () => {
    if (!refreshViewRef.current || refreshing) return;
    setRefreshing(true);
    try {
      await refreshViewRef.current();
    } finally {
      setRefreshing(false);
    }
  }, [refreshing]);

  return (
    <div className="flex h-[calc(100dvh-var(--site-nav-height))] max-h-[calc(100dvh-var(--site-nav-height))] min-h-0 flex-1 flex-col overflow-hidden bg-[var(--surface-0)]">
      <header
        className="flex min-w-0 shrink-0 flex-col gap-[length:var(--space-3)] overflow-hidden border-b border-[var(--border-1)] px-[length:var(--space-3)] py-[length:var(--space-3)] sm:flex-row sm:items-start sm:justify-between sm:gap-[length:var(--space-4)] sm:px-[length:var(--space-4)]"
        data-live-view-header
      >
        <div className="min-w-0 flex-1">
          <Link
            href="/dashboard/views"
            className="inline-block whitespace-nowrap text-[length:var(--text-2xs)] text-[var(--fg-3)] hover:text-[var(--accent)]"
          >
            {t("backToList")}
          </Link>
          <LiveViewRenameTitle
            viewId={viewId}
            title={viewTitle}
            canRename={canEdit}
            variant="header"
            onRenamed={setViewTitle}
          />
          {canEdit ? (
            <p className="mt-[length:var(--space-1)] text-[length:var(--text-2xs)] text-[var(--fg-3)]">
              {t.rich("refineHint", {
                helpLink: (chunks) => (
                  <a
                    href={`${HELP_PUBLIC_PATH}#views-modify`}
                    className="text-[var(--accent)] hover:underline"
                  >
                    {chunks}
                  </a>
                ),
              })}
            </p>
          ) : null}
        </div>
        <div className="flex w-full shrink-0 flex-wrap items-center gap-[length:var(--space-2)] sm:w-auto sm:justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-[length:var(--space-2)]"
            onClick={() => void handleRefresh()}
            disabled={refreshing}
            aria-busy={refreshing}
            aria-label={refreshing ? t("refreshingAria") : t("refreshAria")}
          >
            <RefreshCw
              className={refreshing ? "animate-spin" : undefined}
              strokeWidth={1.5}
              aria-hidden="true"
            />
            {refreshing ? t("refreshing") : t("refresh")}
          </Button>
          {canEdit ? (
            <LiveViewModifyButton
              open={chatOpen}
              busy={chatBusy}
              onOpenChange={handleChatOpenChange}
            />
          ) : null}
          {canEdit ? <LiveViewShareButton viewId={viewId} /> : null}
        </div>
      </header>

      <div className="live-view-stage relative min-h-0 flex-1 overflow-hidden">
        <div
          className={cn(
            "live-view-stage__scroll h-full min-h-0 overflow-y-auto overscroll-contain",
            chatOpen && "live-view-stage__scroll--chat-open",
          )}
          data-live-view-scroll
        >
          <LiveViewDetailClient
            viewId={viewId}
            storedHtml={html}
            htmlVersion={htmlVersion}
            initialSeed={initialSeed}
            onRegisterRefresh={(refresh) => {
              refreshViewRef.current = refresh;
            }}
            onRegisterSelectMode={(setSelectMode) => {
              setSelectModeRef.current = setSelectMode;
            }}
            onElementSelected={handleElementSelected}
            onElementSelectCancelled={handleElementSelectCancelled}
            onPreviewCaptureReady={(iframe) => void capturePreview(iframe)}
          />
        </div>
        {canEdit ? (
          <LiveViewChatPanel
            open={chatOpen}
            viewId={viewId}
            pilotName={pilotName}
            pilotAvatarUrl={pilotAvatarUrl}
            onMinimize={() => handleChatOpenChange(false)}
            onClose={() => handleChatOpenChange(false)}
            onViewUpdated={(version) => void handleViewUpdated(version)}
            onBusyChange={setChatBusy}
            selectedElement={selectedElement}
            selectingElement={selectingElement}
            onToggleSelectElement={toggleSelectElement}
            onClearSelectedElement={() => setSelectedElement(null)}
          />
        ) : null}
      </div>
    </div>
  );
}
