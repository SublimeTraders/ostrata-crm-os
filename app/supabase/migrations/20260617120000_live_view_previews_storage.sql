-- Live view card preview screenshots (public bucket, org/view path).

ALTER TABLE public.live_views
  ADD COLUMN IF NOT EXISTS preview_storage_path text;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'live-view-previews',
  'live-view-previews',
  true,
  1048576,
  ARRAY['image/png', 'image/jpeg', 'image/webp']::text[]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE OR REPLACE FUNCTION public.live_view_preview_view_id(object_name text)
RETURNS uuid
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN object_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-'
      THEN split_part(split_part(object_name, '/', 2), '.', 1)::uuid
    ELSE NULL
  END;
$$;

DROP POLICY IF EXISTS live_view_previews_public_read ON storage.objects;
CREATE POLICY live_view_previews_public_read
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'live-view-previews');

DROP POLICY IF EXISTS live_view_previews_insert ON storage.objects;
CREATE POLICY live_view_previews_insert
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'live-view-previews'
    AND public.can_access_live_view(public.live_view_preview_view_id(name))
  );

DROP POLICY IF EXISTS live_view_previews_update ON storage.objects;
CREATE POLICY live_view_previews_update
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'live-view-previews'
    AND public.can_access_live_view(public.live_view_preview_view_id(name))
  )
  WITH CHECK (
    bucket_id = 'live-view-previews'
    AND public.can_access_live_view(public.live_view_preview_view_id(name))
  );

DROP POLICY IF EXISTS live_view_previews_delete ON storage.objects;
CREATE POLICY live_view_previews_delete
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'live-view-previews'
    AND public.is_live_view_owner(public.live_view_preview_view_id(name))
  );
