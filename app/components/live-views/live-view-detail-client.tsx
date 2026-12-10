"use client";

import { LiveViewSandbox } from "@/components/live-views/live-view-sandbox";
import type { LiveViewSelectedElement } from "@/lib/live-views/live-view-element-picker";
import type { LiveViewRuntimeSeed } from "@/lib/live-views/types";

type Props = {
  viewId: string;
  storedHtml: string;
  htmlVersion: number;
  initialSeed: LiveViewRuntimeSeed;
  onRegisterRefresh?: (refresh: () => Promise<void>) => void;
  onRegisterSelectMode?: (setSelectMode: (active: boolean) => void) => void;
  onElementSelected?: (element: LiveViewSelectedElement) => void;
  onElementSelectCancelled?: () => void;
  onPreviewCaptureReady?: (iframe: HTMLIFrameElement) => void;
};

export function LiveViewDetailClient({
  viewId,
  storedHtml,
  htmlVersion,
  initialSeed,
  onRegisterRefresh,
  onRegisterSelectMode,
  onElementSelected,
  onElementSelectCancelled,
  onPreviewCaptureReady,
}: Props) {
  return (
    <div className="w-full">
      <LiveViewSandbox
        viewId={viewId}
        storedHtml={storedHtml}
        htmlVersion={htmlVersion}
        initialSeed={initialSeed}
        onRegisterRefresh={onRegisterRefresh}
        onRegisterSelectMode={onRegisterSelectMode}
        onElementSelected={onElementSelected}
        onElementSelectCancelled={onElementSelectCancelled}
        onPreviewCaptureReady={onPreviewCaptureReady}
      />
    </div>
  );
}
