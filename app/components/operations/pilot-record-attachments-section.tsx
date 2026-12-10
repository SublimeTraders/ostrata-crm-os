"use client";

import {
  File,
  FileSpreadsheet,
  FileText,
  ImageIcon,
  Paperclip,
  Upload,
  X,
  ChevronDown,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import {
  deleteRecordAttachmentAction,
  getRecordAttachmentViewUrlAction,
  uploadRecordAttachmentAction,
} from "@/app/[locale]/dashboard/operations/actions";
import { Button } from "@/components/ui/button";
import { PilotSidePanelSkeleton } from "@/components/operations/pilot-side-panel-skeleton";
import { useMediaQuery } from "@/lib/hooks/use-media-query";
import type { RecordAttachmentItem } from "@/lib/operations/record-attachments";
import { pilotPanelCacheKeys, readPilotPanelCache } from "@/lib/operations/pilot-side-panel-cache";
import {
  loadRecordAttachmentCount,
  loadRecordAttachments,
  writeRecordAttachmentCaches,
} from "@/lib/operations/pilot-side-panel-prefetch";
import { cn } from "@/lib/utils";

type AttachmentTarget = {
  schemaId: string;
  recordId: string;
  recordName: string;
};

type PreviewState = {
  id: string;
  url: string;
  downloadUrl: string;
  fileName: string;
  kind: RecordAttachmentItem["kind"];
};

function attachmentCountFromCache(schemaId: string, recordId: string): number | null {
  const count = readPilotPanelCache<number>(
    pilotPanelCacheKeys.attachmentCount(schemaId, recordId),
  );
  if (count !== null) {
    return count;
  }
  const list = readPilotPanelCache<unknown[]>(
    pilotPanelCacheKeys.attachments(schemaId, recordId),
  );
  return list ? list.length : null;
}

function iconForKind(kind: RecordAttachmentItem["kind"]) {
  if (kind === "image") return <ImageIcon className="size-4" aria-hidden />;
  if (kind === "pdf" || kind === "doc") return <FileText className="size-4" aria-hidden />;
  if (kind === "xls") return <FileSpreadsheet className="size-4" aria-hidden />;
  return <File className="size-4" aria-hidden />;
}

function AttachmentPreviewModal({
  preview,
  onClose,
}: {
  preview: PreviewState;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const [displayUrl, setDisplayUrl] = useState(preview.url);
  const [prevPreviewUrl, setPrevPreviewUrl] = useState(preview.url);
  if (preview.url !== prevPreviewUrl) {
    setPrevPreviewUrl(preview.url);
    if (displayUrl !== preview.url) setDisplayUrl(preview.url);
  }

  useEffect(() => {
    if (preview.kind !== "pdf") {
      return;
    }

    let objectUrl: string | null = null;
    let cancelled = false;

    void fetch(preview.url)
      .then((response) => {
        if (!response.ok) {
          throw new Error("Failed to fetch PDF");
        }
        return response.blob();
      })
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setDisplayUrl(objectUrl);
      })
      .catch(() => {
        if (!cancelled) {
          setDisplayUrl(preview.url);
        }
      });

    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [preview.url, preview.kind]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") {
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      onClose();
    }
    document.addEventListener("keydown", onKeyDown, true);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();

    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  return createPortal(
    <div
      className="pilot-attachments-preview-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="pilot-attachments-preview-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={preview.fileName}
        tabIndex={-1}
      >
        <div className="pilot-attachments-preview-toolbar">
          <strong className="pilot-attachments-preview-title">{preview.fileName}</strong>
          <div className="pilot-attachments-preview-actions">
            <Button variant="link" size="sm" className="h-8 shrink-0 px-0" asChild>
              <a href={preview.downloadUrl} target="_blank" rel="noopener noreferrer">
                Open in new tab
              </a>
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              <X aria-hidden />
              Close
            </Button>
          </div>
        </div>
        <div className="pilot-attachments-preview-content">
          {preview.kind === "image" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={displayUrl} alt={preview.fileName} className="object-contain" />
          ) : preview.kind === "pdf" ? (
            <object data={displayUrl} type="application/pdf" className="h-full w-full">
              <iframe src={displayUrl} title={preview.fileName} className="h-full w-full" />
            </object>
          ) : (
            <iframe src={displayUrl} title={preview.fileName} className="h-full w-full" />
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function usePilotRecordAttachments(
  schemaId: string,
  recordId: string,
  active: boolean,
) {
  const attachmentsCacheKey = pilotPanelCacheKeys.attachments(schemaId, recordId);
  const cachedAttachments = readPilotPanelCache<RecordAttachmentItem[]>(attachmentsCacheKey);
  const [attachments, setAttachments] = useState<RecordAttachmentItem[]>(cachedAttachments ?? []);
  const [loading, setLoading] = useState(active && !cachedAttachments);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [thumbUrls, setThumbUrls] = useState<Record<string, string>>({});
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadAttachments = useCallback(
    (options?: { background?: boolean }) => {
      const hasCache = Boolean(readPilotPanelCache<RecordAttachmentItem[]>(attachmentsCacheKey));
      if (!options?.background && !hasCache) {
        queueMicrotask(() => setLoading(true));
      }
      queueMicrotask(() => setError(null));
      return loadRecordAttachments(schemaId, recordId)
        .then((items) => {
          setLoading(false);
          setAttachments(items);
          return items;
        })
        .catch(() => {
          setLoading(false);
          setError("Could not load attachments.");
          return null;
        });
    },
    [attachmentsCacheKey, recordId, schemaId],
  );

  useEffect(() => {
    if (!active) {
      return;
    }
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadAttachments();
    });
    return () => {
      cancelled = true;
    };
  }, [active, loadAttachments]);

  useEffect(() => {
    if (!active) return;
    const imageAttachments = attachments.filter((item) => item.kind === "image");
    if (imageAttachments.length === 0) return;
    let cancelled = false;
    for (const item of imageAttachments) {
      if (thumbUrls[item.id]) continue;
      void getRecordAttachmentViewUrlAction({ id: item.id }).then((result) => {
        if (cancelled || !result.ok) return;
        setThumbUrls((prev) => ({ ...prev, [item.id]: result.url }));
      });
    }
    return () => {
      cancelled = true;
    };
  }, [active, attachments, thumbUrls]);

  function handleFileSelected(file: File) {
    const formData = new FormData();
    formData.append("schemaId", schemaId);
    formData.append("recordId", recordId);
    formData.append("file", file);
    setUploading(true);
    setError(null);
    void uploadRecordAttachmentAction(formData).then((result) => {
      setUploading(false);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setAttachments((prev) => {
        const next = [result.attachment, ...prev];
        writeRecordAttachmentCaches(schemaId, recordId, next);
        return next;
      });
      if (fileInputRef.current) fileInputRef.current.value = "";
    });
  }

  function openAttachment(item: RecordAttachmentItem) {
    void Promise.all([
      getRecordAttachmentViewUrlAction({ id: item.id }),
      getRecordAttachmentViewUrlAction({ id: item.id, download: true }),
    ]).then(([inlineResult, downloadResult]) => {
      if (!inlineResult.ok) {
        setError(inlineResult.error);
        return;
      }

      const kind = inlineResult.kind as RecordAttachmentItem["kind"];
      if (kind === "doc" || kind === "xls" || kind === "other") {
        const tabUrl = downloadResult.ok ? downloadResult.url : inlineResult.url;
        window.open(tabUrl, "_blank", "noopener,noreferrer");
        return;
      }

      setPreview({
        id: item.id,
        url: inlineResult.url,
        downloadUrl: downloadResult.ok ? downloadResult.url : inlineResult.url,
        fileName: inlineResult.fileName,
        kind,
      });
    });
  }

  function removeAttachment(item: RecordAttachmentItem) {
    void deleteRecordAttachmentAction({
      id: item.id,
      schemaId,
    }).then((result) => {
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setAttachments((prev) => {
        const next = prev.filter((entry) => entry.id !== item.id);
        writeRecordAttachmentCaches(schemaId, recordId, next);
        return next;
      });
      if (preview?.id === item.id) {
        setPreview(null);
      }
    });
  }

  return {
    attachments,
    loading,
    error,
    uploading,
    preview,
    setPreview,
    thumbUrls,
    fileInputRef,
    handleFileSelected,
    openAttachment,
    removeAttachment,
    loadAttachments,
  };
}

type BodyProps = {
  schemaId: string;
  recordId: string;
  active: boolean;
  className?: string;
  onCountChange?: (count: number) => void;
  /** When false, hide upload + remove. Defaults to true (Ops). */
  canUpdate?: boolean;
};

export function PilotRecordAttachmentsBody({
  schemaId,
  recordId,
  active,
  className,
  onCountChange,
  canUpdate = true,
}: BodyProps) {
  const {
    attachments,
    loading,
    error,
    uploading,
    preview,
    setPreview,
    thumbUrls,
    fileInputRef,
    handleFileSelected,
    openAttachment,
    removeAttachment,
  } = usePilotRecordAttachments(schemaId, recordId, active);

  useEffect(() => {
    if (!active || loading) {
      return;
    }
    onCountChange?.(attachments.length);
  }, [active, attachments.length, loading, onCountChange]);

  return (
    <>
      <div className={cn("pilot-attachments-panel-body", className)}>
        {canUpdate ? (
          <div className="pilot-attachments-upload-zone">
            <input
              ref={fileInputRef}
              type="file"
              className="sr-only"
              accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) handleFileSelected(file);
              }}
            />
            <button
              type="button"
              className="pilot-attachments-upload-btn"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading || loading}
              aria-label="Upload attachment"
            >
              <Upload className="size-4" strokeWidth={2} aria-hidden />
            </button>
            <p className="pilot-attachments-upload-hint">
              {uploading ? "Uploading…" : "Max 10MB"}
            </p>
          </div>
        ) : null}

        {loading ? (
          <PilotSidePanelSkeleton rows={4} />
        ) : error ? (
          <p className="pilot-related-panel-status pilot-related-panel-status--error">{error}</p>
        ) : attachments.length === 0 ? (
          <p className="pilot-attachments-empty">No attachments yet.</p>
        ) : (
          <ul className="pilot-related-panel-list" role="list">
            {attachments.map((item) => (
              <li key={item.id}>
                <div className="pilot-attachments-list-row">
                  <button
                    type="button"
                    className="pilot-attachments-row"
                    onClick={() => openAttachment(item)}
                  >
                    {item.kind === "image" && thumbUrls[item.id] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={thumbUrls[item.id]}
                        alt=""
                        className="pilot-attachments-row-thumb"
                      />
                    ) : (
                      <span className="pilot-attachments-row-icon">{iconForKind(item.kind)}</span>
                    )}
                    <span className="pilot-attachments-row-name">{item.fileName}</span>
                  </button>
                  {canUpdate ? (
                    <button
                      type="button"
                      className="pilot-attachments-row-remove"
                      onClick={() => removeAttachment(item)}
                    >
                      Remove
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {preview ? <AttachmentPreviewModal preview={preview} onClose={() => setPreview(null)} /> : null}
    </>
  );
}

type SectionProps = AttachmentTarget & {
  sidePanelOpen?: boolean;
  onOpenSidePanel?: (target: AttachmentTarget | null) => void;
  refreshToken?: number;
  /** Always expand inline (standard-view modify panel). */
  forceInline?: boolean;
  canUpdate?: boolean;
  hideToggle?: boolean;
  /** Controlled inline expansion when hideToggle is true. */
  inlineOpen?: boolean;
};

export function PilotRecordAttachmentsSection({
  schemaId,
  recordId,
  recordName,
  sidePanelOpen = false,
  onOpenSidePanel,
  refreshToken = 0,
  forceInline = false,
  canUpdate = true,
  hideToggle = false,
  inlineOpen,
}: SectionProps) {
  const isMobile = useMediaQuery("(max-width: 767px)");
  const [localExpanded, setLocalExpanded] = useState(false);
  const [count, setCount] = useState<number | null>(() =>
    attachmentCountFromCache(schemaId, recordId),
  );

  const syncCount = useCallback(async () => {
    const cached = attachmentCountFromCache(schemaId, recordId);
    if (cached !== null) {
      setCount(cached);
      return;
    }
    const next = await loadRecordAttachmentCount(schemaId, recordId);
    setCount(next);
  }, [schemaId, recordId]);

  useEffect(() => {
    if (refreshToken === 0) {
      return;
    }
    queueMicrotask(() => {
      void syncCount();
    });
  }, [refreshToken, syncCount]);

  const [prevIsMobile, setPrevIsMobile] = useState(isMobile);
  if (isMobile !== prevIsMobile) {
    setPrevIsMobile(isMobile);
    if (!forceInline && !isMobile && localExpanded) setLocalExpanded(false);
  }

  const useInline = forceInline || isMobile;
  const expanded = hideToggle && inlineOpen !== undefined ? inlineOpen : localExpanded;
  const ariaExpanded = useInline ? expanded : sidePanelOpen;
  const showInline = useInline && expanded;
  const countLabel =
    count === null ? null : count === 1 ? "1 file" : `${count} files`;

  function handleToggle() {
    if (useInline) {
      setLocalExpanded((open) => !open);
      return;
    }
    if (sidePanelOpen) {
      onOpenSidePanel?.(null);
      return;
    }
    onOpenSidePanel?.({ schemaId, recordId, recordName });
  }

  return (
    <div
      className={cn(
        "pilot-record-attachments-section",
        forceInline && "pilot-record-attachments-section--force-inline",
        count !== null && count > 0 && "pilot-record-attachments-section--has-files",
      )}
    >
      {hideToggle ? null : (
      <button
        type="button"
        className="pilot-record-collapsible-section-toggle pilot-record-related-toggle pilot-record-attachments-toggle"
        aria-expanded={ariaExpanded}
        aria-label={
          count === null
            ? `Attachments for ${recordName}`
            : `${count} attachment${count === 1 ? "" : "s"} for ${recordName}`
        }
        onMouseEnter={() => void syncCount()}
        onFocus={() => void syncCount()}
        onClick={handleToggle}
      >
        <span className="pilot-record-related-toggle-label">
          <Paperclip className="size-4 shrink-0" aria-hidden />
          Attachments
          {!showInline && countLabel ? (
            <span className="pilot-record-related-summary">{countLabel}</span>
          ) : null}
        </span>
        <ChevronDown
          className={cn(
            "pilot-record-more-caret",
            ariaExpanded && "pilot-record-more-caret--open",
          )}
          strokeWidth={2}
          aria-hidden
        />
      </button>
      )}

      {showInline ? (
        <div className="pilot-record-attachments-inline">
          <PilotRecordAttachmentsBody
            schemaId={schemaId}
            recordId={recordId}
            active={expanded}
            onCountChange={setCount}
            canUpdate={canUpdate}
          />
        </div>
      ) : null}
    </div>
  );
}
