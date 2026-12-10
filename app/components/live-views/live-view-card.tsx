"use client";

import { Pin } from "lucide-react";

import { LiveViewCardMenu } from "@/components/live-views/live-view-card-menu";
import { LiveViewCardPreviewImage } from "@/components/live-views/live-view-card-preview-image";
import { LiveViewCardPreviewBackfill } from "@/components/live-views/live-view-preview-backfill";
import { LiveViewEditDialog } from "@/components/live-views/live-view-edit-dialog";
import { Link } from "@/i18n/navigation";
import {
  liveViewDisplayDescription,
  liveViewSharedBadgeLabel,
} from "@/lib/live-views/live-view-list-helpers";
import { useLiveViewListItem } from "@/lib/live-views/use-live-view-list-item";
import type { LiveViewListItemDisplay } from "@/lib/live-views/types";
import { cn } from "@/lib/utils";

type Props = {
  item: LiveViewListItemDisplay;
  onRequestRemove: () => void;
};

export function LiveViewCard({ item, onRequestRemove }: Props) {
  const {
    isPinned,
    title,
    description,
    previewUrl,
    previewFailed,
    pinPending,
    editOpen,
    setEditOpen,
    setTitle,
    setDescription,
    href,
    handlePreviewSaved,
    handlePreviewStale,
    handlePreviewFailed,
    handlePreviewImageError,
    recaptureToken,
    handleTogglePin,
    handleEdit,
    router,
  } = useLiveViewListItem(item);

  const badgeLabel = liveViewSharedBadgeLabel(item);

  return (
    <>
      <article
        className={cn(
          "live-view-card group relative flex h-full flex-col overflow-hidden rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)]",
          isPinned && "live-view-card--pinned",
        )}
      >
        <div className="relative shrink-0 overflow-hidden rounded-t-[length:var(--radius-md)]">
          <Link href={href} className="block focus-visible:outline-none">
            <LiveViewCardPreviewImage
              title={title}
              previewUrl={previewUrl}
              htmlVersion={item.htmlVersion}
              previewFailed={previewFailed}
              onImageError={handlePreviewImageError}
            />
          </Link>

          <div
            className="absolute top-[length:var(--space-3)] right-[length:var(--space-3)] z-10 opacity-90 transition-opacity group-hover:opacity-100"
            onClick={(event) => event.stopPropagation()}
          >
            <LiveViewCardMenu
              isPinned={isPinned}
              isOwner={item.isOwner}
              pinPending={pinPending}
              onEdit={handleEdit}
              onTogglePin={() => void handleTogglePin()}
              onRemove={onRequestRemove}
            />
          </div>

          {isPinned ? (
            <span className="absolute top-[length:var(--space-3)] left-[length:var(--space-3)] z-10 inline-flex items-center rounded-full border border-[var(--accent)] bg-[var(--surface-1)] px-1.5 py-0.5 text-[var(--accent)]">
              <Pin className="size-3" strokeWidth={2} aria-hidden />
              <span className="sr-only">Pinned</span>
            </span>
          ) : null}

          <LiveViewCardPreviewBackfill
            viewId={item.id}
            htmlVersion={item.htmlVersion}
            hasPreview={Boolean(previewUrl)}
            onPreviewSaved={handlePreviewSaved}
            onPreviewStale={handlePreviewStale}
            onPreviewFailed={handlePreviewFailed}
            recaptureToken={recaptureToken}
            previewFailed={previewFailed}
          />
        </div>

        <div className="live-view-card__body flex min-h-0 flex-1 flex-col gap-[length:var(--space-2)] p-[length:var(--space-4)] pt-[length:var(--space-3)]">
          <div className="min-w-0">
            <Link
              href={href}
              className="block truncate text-[length:var(--text-md)] font-semibold tracking-[var(--tracking-snug)] text-[var(--fg-1)] transition-colors group-hover:text-[var(--accent)]"
              title={title}
            >
              {title}
            </Link>
            <p className="mt-[length:var(--space-1)] line-clamp-2 text-[length:var(--text-sm)] leading-snug text-[var(--fg-3)]">
              {liveViewDisplayDescription(description)}
            </p>
          </div>

          <div className="mt-auto flex items-center justify-between gap-[length:var(--space-2)]">
            <p className="text-[length:var(--text-2xs)] text-[var(--fg-4)]">{item.editedAtLabel}</p>
            {badgeLabel ? (
              <span className="live-view-card__badge shrink-0 rounded-full px-[length:var(--space-2)] py-0.5 text-[length:var(--text-2xs)] font-medium text-[var(--fg-3)]">
                {badgeLabel}
              </span>
            ) : null}
          </div>
        </div>
      </article>

      {item.isOwner ? (
        <LiveViewEditDialog
          open={editOpen}
          viewId={item.id}
          title={title}
          description={description}
          onClose={() => setEditOpen(false)}
          onSaved={(next) => {
            setTitle(next.title);
            setDescription(next.description);
            setEditOpen(false);
            router.refresh();
          }}
        />
      ) : null}
    </>
  );
}
