-- Cut over to Composio: revoke legacy Google OAuth tokens and prompt existing members to reconnect.

-- 1) Disconnect legacy workspace Drive OAuth (clear tokens).
UPDATE public.workspace_google_connections
SET
  status = 'disconnected',
  encrypted_refresh_token = NULL,
  token_expires_at = NULL,
  last_error = 'Migrated to Composio — reconnect Drive under Setup → Integrations → Google.',
  updated_at = now()
WHERE encrypted_refresh_token IS NOT NULL
   OR status = 'connected';

-- 2) Disconnect legacy personal Calendar/Gmail OAuth (clear tokens).
UPDATE public.user_google_calendar_connections
SET
  status = 'disconnected',
  encrypted_refresh_token = NULL,
  token_expires_at = NULL,
  scopes = '{}'::text[],
  last_error = 'Migrated to Composio — reconnect under Personal → Connect.',
  updated_at = now()
WHERE encrypted_refresh_token IS NOT NULL
   OR status = 'connected';

-- 3) Force all orgs onto Composio provider switch.
INSERT INTO public.organization_google_provider_settings (organization_id, provider, updated_at)
SELECT o.id, 'composio', now()
FROM public.organizations o
ON CONFLICT (organization_id) DO UPDATE
SET provider = 'composio',
    updated_at = now();

-- 4) Existing members only: show one-time reconnect notice on next dashboard visit.
-- New members get DEFAULT false (no notice). Idempotent: only backfill when the column is first added.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'organization_members'
      AND column_name = 'composio_reconnect_notice_pending'
  ) THEN
    ALTER TABLE public.organization_members
      ADD COLUMN composio_reconnect_notice_pending boolean NOT NULL DEFAULT false;

    COMMENT ON COLUMN public.organization_members.composio_reconnect_notice_pending IS
      'True for members who must see the one-time Composio reconnect notice (set for existing members at cutover; new members stay false).';

    UPDATE public.organization_members
    SET composio_reconnect_notice_pending = true;
  END IF;
END $$;
