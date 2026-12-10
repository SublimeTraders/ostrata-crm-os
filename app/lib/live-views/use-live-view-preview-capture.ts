"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

import { saveLiveViewPreviewAction } from "@/app/[locale]/dashboard/views/actions";
import { captureLiveViewIframePreview } from "@/lib/live-views/capture-iframe-preview";

type Options = {
  viewId: string;
  htmlVersion: number;
  enabled?: boolean;
  /** When false, allow re-uploading the same html version (list backfill retries). */
  skipIfCaptured?: boolean;
};

/** Capture iframe screenshot and persist to storage (debounced per html version). */
export function useLiveViewPreviewCapture({
  viewId,
  htmlVersion,
  enabled = true,
  skipIfCaptured = true,
}: Options) {
  const router = useRouter();
  const inFlightRef = useRef<Promise<string | null> | null>(null);
  const capturedVersionRef = useRef<number | null>(null);

  useEffect(() => {
    capturedVersionRef.current = null;
    inFlightRef.current = null;
  }, [htmlVersion, viewId]);

  const capturePreview = useCallback(
    async (iframe: HTMLIFrameElement): Promise<string | null> => {
      if (!enabled || !viewId) {
        return null;
      }

      if (skipIfCaptured && capturedVersionRef.current === htmlVersion) {
        return null;
      }

      if (inFlightRef.current) {
        return inFlightRef.current;
      }

      const task = (async () => {
        const blob = await captureLiveViewIframePreview(iframe);
        if (!blob) {
          if (process.env.NODE_ENV === "development") {
            console.debug("[live-views] capture preview produced empty blob", { viewId, htmlVersion });
          }
          return null;
        }

        const extension = blob.type.includes("png") ? "png" : "webp";
        const formData = new FormData();
        formData.append("file", blob, `${viewId}.${extension}`);

        const result = await saveLiveViewPreviewAction(viewId, formData);
        if (result.ok) {
          capturedVersionRef.current = htmlVersion;
          router.refresh();
          return result.previewUrl;
        }

        console.error("[live-views] save preview", result.error);
        return null;
      })();

      inFlightRef.current = task;
      try {
        return await task;
      } finally {
        if (inFlightRef.current === task) {
          inFlightRef.current = null;
        }
      }
    },
    [enabled, htmlVersion, router, skipIfCaptured, viewId],
  );

  return { capturePreview };
}
