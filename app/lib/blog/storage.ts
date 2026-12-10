import { getSupabaseUrl } from "@/lib/supabase/env";
import type { SupabaseClient } from "@supabase/supabase-js";

export const BLOG_MEDIA_BUCKET = "blog-media";
export const BLOG_MEDIA_MAX_BYTES = 5 * 1024 * 1024;
export const BLOG_MEDIA_MIME = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

export function blogMediaPublicUrl(storagePath: string | null | undefined): string | null {
  if (!storagePath) return null;
  const base = getSupabaseUrl();
  if (!base) return null;
  return `${base}/storage/v1/object/public/${BLOG_MEDIA_BUCKET}/${storagePath}`;
}

/** Extract storage object path from a public blog-media URL (or return null). */
export function blogMediaPathFromPublicUrl(url: string | null | undefined): string | null {
  if (!url?.trim()) return null;
  try {
    const parsed = new URL(url);
    const marker = `/storage/v1/object/public/${BLOG_MEDIA_BUCKET}/`;
    const index = parsed.pathname.indexOf(marker);
    if (index === -1) return null;
    const path = decodeURIComponent(parsed.pathname.slice(index + marker.length));
    return path || null;
  } catch {
    return null;
  }
}

export function blogCoverStoragePath(postId: string, ext: string): string {
  const safeExt = ext.replace(/^\./, "").toLowerCase() || "webp";
  return `covers/${postId}/${crypto.randomUUID()}.${safeExt}`;
}

export function blogInlineStoragePath(postId: string, ext: string): string {
  const safeExt = ext.replace(/^\./, "").toLowerCase() || "webp";
  return `inline/${postId}/${crypto.randomUUID()}.${safeExt}`;
}

export function extensionFromMime(mime: string): string {
  switch (mime) {
    case "image/png":
      return "png";
    case "image/jpeg":
      return "jpg";
    case "image/gif":
      return "gif";
    case "image/webp":
    default:
      return "webp";
  }
}

export async function uploadBlogMedia(params: {
  supabase: SupabaseClient;
  path: string;
  bytes: ArrayBuffer | Buffer | Uint8Array;
  contentType: string;
}): Promise<{ ok: true; path: string; url: string } | { ok: false; error: string }> {
  if (!BLOG_MEDIA_MIME.has(params.contentType)) {
    return { ok: false, error: "Unsupported image type." };
  }

  const { error } = await params.supabase.storage
    .from(BLOG_MEDIA_BUCKET)
    .upload(params.path, params.bytes, {
      contentType: params.contentType,
      upsert: false,
    });

  if (error) {
    return { ok: false, error: error.message };
  }

  const url = blogMediaPublicUrl(params.path);
  if (!url) {
    return { ok: false, error: "Could not build public URL for uploaded media." };
  }

  return { ok: true, path: params.path, url };
}

export async function removeBlogMedia(
  supabase: SupabaseClient,
  path: string | null | undefined,
): Promise<void> {
  if (!path) return;
  await supabase.storage.from(BLOG_MEDIA_BUCKET).remove([path]);
}
