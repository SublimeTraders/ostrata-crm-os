-- Record attachment storage bucket + RLS (idempotent).

INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('record-attachments', 'record-attachments', false, 10485760)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit;

DROP POLICY IF EXISTS record_attachments_storage_select ON storage.objects;
CREATE POLICY record_attachments_storage_select
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'record-attachments'
    AND public.is_workspace_member((split_part(name, '/', 2))::uuid)
  );

DROP POLICY IF EXISTS record_attachments_storage_insert ON storage.objects;
CREATE POLICY record_attachments_storage_insert
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'record-attachments'
    AND public.is_workspace_member((split_part(name, '/', 2))::uuid)
  );

DROP POLICY IF EXISTS record_attachments_storage_delete ON storage.objects;
CREATE POLICY record_attachments_storage_delete
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'record-attachments'
    AND public.is_workspace_member((split_part(name, '/', 2))::uuid)
  );
