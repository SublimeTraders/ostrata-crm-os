-- Bind Composio OAuth callbacks to the organization that started them.
-- Do not edit 20261014180000_composio_google_outlook_connections.sql.

-- Accounts already stored under more than one organization.
-- Review manually. This migration does not rewrite or delete those rows.
-- SELECT composio_connected_account_id,
--        count(DISTINCT organization_id) AS organization_count
-- FROM (
--   SELECT organization_id, composio_connected_account_id
--   FROM public.user_composio_connections
--   UNION ALL
--   SELECT organization_id, composio_connected_account_id
--   FROM public.workspace_composio_drive_connections
-- ) AS bound
-- GROUP BY composio_connected_account_id
-- HAVING count(DISTINCT organization_id) > 1;

ALTER TABLE public.user_composio_connections
  DROP CONSTRAINT user_composio_connections_account_id_key;

ALTER TABLE public.user_composio_connections
  ADD CONSTRAINT user_composio_connections_org_account_id_key
  UNIQUE (organization_id, composio_connected_account_id);

ALTER TABLE public.workspace_composio_drive_connections
  DROP CONSTRAINT workspace_composio_drive_connections_account_id_key;

ALTER TABLE public.workspace_composio_drive_connections
  ADD CONSTRAINT workspace_composio_drive_connections_org_account_id_key
  UNIQUE (organization_id, composio_connected_account_id);

CREATE TABLE public.composio_oauth_requests (
  nonce text PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  toolkit text NOT NULL,
  connection_request_id text NOT NULL,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT composio_oauth_requests_toolkit_check
    CHECK (toolkit IN ('gmail', 'googlecalendar', 'outlook', 'googledrive'))
);

COMMENT ON TABLE public.composio_oauth_requests IS
  'Single-use Composio OAuth state nonces. Readable and writable by service_role only.';

ALTER TABLE public.composio_oauth_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_google_provider_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_composio_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_composio_drive_connections ENABLE ROW LEVEL SECURITY;

-- Supabase default privileges grant new tables to anon and authenticated.
REVOKE ALL ON TABLE public.composio_oauth_requests FROM anon;
REVOKE ALL ON TABLE public.composio_oauth_requests FROM authenticated;
GRANT ALL ON TABLE public.composio_oauth_requests TO service_role;

REVOKE ALL ON TABLE public.organization_google_provider_settings FROM anon;
REVOKE ALL ON TABLE public.user_composio_connections FROM anon;
REVOKE ALL ON TABLE public.workspace_composio_drive_connections FROM anon;

REVOKE INSERT, UPDATE, DELETE ON TABLE public.user_composio_connections FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.workspace_composio_drive_connections FROM authenticated;
