-- Fix preview storage path parser: strip file extension before casting view id.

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
