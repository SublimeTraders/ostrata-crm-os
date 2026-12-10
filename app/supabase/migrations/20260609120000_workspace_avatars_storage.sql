-- Workspace avatar storage (shared by localhost, preprod branch, and production).
-- Idempotent: safe to run on projects that already have the bucket from manual setup.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'workspace-avatars',
  'workspace-avatars',
  true,
  2097152,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']::text[]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE OR REPLACE FUNCTION public.workspace_avatar_org_id(object_name text)
RETURNS uuid
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN object_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
      THEN split_part(object_name, '/', 1)::uuid
    ELSE NULL
  END;
$$;

DROP POLICY IF EXISTS workspace_avatars_public_read ON storage.objects;
CREATE POLICY workspace_avatars_public_read
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'workspace-avatars');

DROP POLICY IF EXISTS workspace_avatars_admin_insert ON storage.objects;
CREATE POLICY workspace_avatars_admin_insert
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'workspace-avatars'
    AND public.is_workspace_admin(public.workspace_avatar_org_id(name))
  );

DROP POLICY IF EXISTS workspace_avatars_admin_update ON storage.objects;
CREATE POLICY workspace_avatars_admin_update
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'workspace-avatars'
    AND public.is_workspace_admin(public.workspace_avatar_org_id(name))
  )
  WITH CHECK (
    bucket_id = 'workspace-avatars'
    AND public.is_workspace_admin(public.workspace_avatar_org_id(name))
  );

DROP POLICY IF EXISTS workspace_avatars_admin_delete ON storage.objects;
CREATE POLICY workspace_avatars_admin_delete
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'workspace-avatars'
    AND public.is_workspace_admin(public.workspace_avatar_org_id(name))
  );
