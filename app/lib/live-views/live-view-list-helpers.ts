import type { LiveViewListItemDisplay } from "@/lib/live-views/types";

export type LiveViewsLayoutMode = "grid" | "list";

export const LIVE_VIEWS_PAGE_SIZE = 9;
export const LIVE_VIEWS_LAYOUT_STORAGE_KEY = "ostrata-live-views-layout";

export function liveViewDisplayDescription(description: string): string {
  const trimmed = description.trim();
  return trimmed || "No description yet.";
}

export function liveViewSharedBadgeLabel(item: LiveViewListItemDisplay): string | null {
  if (!item.isOwner) {
    return item.ownerDisplayName;
  }
  if (item.sharedWithCount > 0) {
    return "Shared";
  }
  return null;
}
