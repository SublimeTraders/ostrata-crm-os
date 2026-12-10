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

export function LiveViewListRow({ item, onRequestRemove }: Props) {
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
          "live-view-list-row group flex items-center gap-[length:var(--space-4)] rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] px-[length:var(--space-4)] py-[length:var(--space-3)]",
          isPinned && "live-view-card--pinned",
        )}
      >
        <Link href={href} className="relative w-[7.5rem] shrink-0 focus-visible:outline-none sm:w-[8.5rem]">
          <LiveViewCardPreviewImage
            title={title}
            previewUrl={previewUrl}
            htmlVersion={item.htmlVersion}
            previewFailed={previewFailed}
            className="live-view-list-row__preview"
            onImageError={handlePreviewImageError}
          />
          {isPinned ? (
            <span className="absolute top-1 left-1 z-10 inline-flex rounded-full border border-[var(--accent)] bg-[var(--surface-1)] p-0.5 text-[var(--accent)]">
              <Pin className="size-2.5" strokeWidth={2} aria-hidden />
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
        </Link>

        <div className="min-w-0 flex-1">
          <Link
            href={href}
            className="block truncate text-[length:var(--text-md)] font-semibold tracking-[var(--tracking-snug)] text-[var(--fg-1)] transition-colors group-hover:text-[var(--accent)]"
            title={title}
          >
            {title}
          </Link>
          <p className="mt-0.5 line-clamp-1 text-[length:var(--text-sm)] text-[var(--fg-3)]">
            {liveViewDisplayDescription(description)}
          </p>
          <div className="mt-[length:var(--space-2)] flex flex-wrap items-center gap-x-[length:var(--space-3)] gap-y-1">
            <p className="text-[length:var(--text-2xs)] text-[var(--fg-4)]">{item.editedAtLabel}</p>
            {!item.isOwner ? (
              <p className="text-[length:var(--text-2xs)] text-[var(--fg-3)]">
                Shared · {item.ownerDisplayName}
              </p>
            ) : item.sharedWithCount > 0 ? (
              <p className="text-[length:var(--text-2xs)] text-[var(--fg-3)]">Shared with others</p>
            ) : null}
            {badgeLabel ? (
              <span className="live-view-card__badge rounded-full px-[length:var(--space-2)] py-0.5 text-[length:var(--text-2xs)] font-medium text-[var(--fg-3)]">
                {badgeLabel}
              </span>
            ) : null}
          </div>
        </div>

        <div className="shrink-0 self-start" onClick={(event) => event.stopPropagation()}>
          <LiveViewCardMenu
            isPinned={isPinned}
            isOwner={item.isOwner}
            pinPending={pinPending}
            onEdit={handleEdit}
            onTogglePin={() => void handleTogglePin()}
            onRemove={onRequestRemove}
          />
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
