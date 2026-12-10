-- Per-member profile photo (Personal space → Settings). Stored in workspace-avatars bucket.

ALTER TABLE public.organization_members
  ADD COLUMN IF NOT EXISTS avatar_path text;

COMMENT ON COLUMN public.organization_members.avatar_path IS
  'Object path in workspace-avatars bucket for this member profile photo. When null, UI may fall back to OAuth provider picture from auth metadata.';
