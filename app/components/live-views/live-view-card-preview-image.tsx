"use client";

import { useState } from "react";

import { cn } from "@/lib/utils";

type Props = {
  title: string;
  previewUrl: string | null;
  htmlVersion: number;
  previewFailed?: boolean;
  className?: string;
  onImageError?: () => void;
};

export function LiveViewCardPreviewImage({
  title,
  previewUrl,
  htmlVersion,
  previewFailed = false,
  className,
  onImageError,
}: Props) {
  const [imageFailed, setImageFailed] = useState(false);
  const previewKey = `${previewUrl ?? ""}:${htmlVersion}`;
  const [prevPreviewKey, setPrevPreviewKey] = useState(previewKey);
  if (previewKey !== prevPreviewKey) {
    setPrevPreviewKey(previewKey);
    if (imageFailed) setImageFailed(false);
  }
  const unavailable = previewFailed || imageFailed;
  const src = previewUrl && !unavailable ? previewUrl : null;

  return (
    <div className={cn("live-view-card__preview-wrap relative w-full", className)}>
      <div className="live-view-card__preview-frame relative aspect-[5/2] w-full bg-[var(--surface-3)]">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt=""
            className="absolute inset-0 h-full w-full object-cover object-top"
            loading="lazy"
            decoding="async"
            onError={() => {
              setImageFailed(true);
              onImageError?.();
            }}
          />
        ) : (
          <div
            className={cn(
              "absolute inset-0 flex items-center justify-center px-[length:var(--space-4)] text-center",
              !unavailable && "live-view-card__preview-loading",
            )}
          >
            <p className="text-[length:var(--text-2xs)] text-[var(--fg-3)]">
              {unavailable ? "Preview unavailable" : "Generating preview…"}
            </p>
          </div>
        )}
      </div>
      <span className="sr-only">{title} preview</span>
    </div>
  );
}
