import { getSupabaseUrl } from "@/lib/supabase/env";

export const LIVE_VIEW_PREVIEWS_BUCKET = "live-view-previews";

export function liveViewPreviewStoragePath(
  organizationId: string,
  viewId: string,
  extension: "png" | "webp" = "png",
): string {
  return `${organizationId}/${viewId}.${extension}`;
}

export function liveViewPreviewPublicUrl(storagePath: string | null | undefined): string | null {
  if (!storagePath) {
    return null;
  }

  const base = getSupabaseUrl();
  if (!base) {
    return null;
  }

  return `${base}/storage/v1/object/public/${LIVE_VIEW_PREVIEWS_BUCKET}/${storagePath}`;
}

export function liveViewPreviewCacheBustUrl(
  storagePath: string | null | undefined,
  version: number,
): string | null {
  const url = liveViewPreviewPublicUrl(storagePath);
  if (!url) {
    return null;
  }
  return `${url}?v=${version}`;
}
