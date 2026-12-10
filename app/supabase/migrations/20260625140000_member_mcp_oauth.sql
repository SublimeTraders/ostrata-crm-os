-- OAuth client credentials and tokens for Claude Desktop / web MCP connectors.

ALTER TABLE public.member_mcp_connections
  ADD COLUMN IF NOT EXISTS oauth_client_id text,
  ADD COLUMN IF NOT EXISTS oauth_client_secret_hash text;

CREATE UNIQUE INDEX IF NOT EXISTS member_mcp_connections_oauth_client_id_unique
  ON public.member_mcp_connections (oauth_client_id)
  WHERE oauth_client_id IS NOT NULL;

COMMENT ON COLUMN public.member_mcp_connections.oauth_client_id IS
  'Public OAuth client id (omc_ prefix) for Claude custom connector advanced settings.';
COMMENT ON COLUMN public.member_mcp_connections.oauth_client_secret_hash IS
  'SHA-256 hash of OAuth client secret (ocs_ prefix), shown once at creation.';

CREATE TABLE IF NOT EXISTS public.member_mcp_oauth_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  connection_id uuid NOT NULL REFERENCES public.member_mcp_connections(id) ON DELETE CASCADE,
  code_hash text NOT NULL,
  code_challenge text NOT NULL,
  code_challenge_method text NOT NULL DEFAULT 'S256',
  redirect_uri text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT member_mcp_oauth_codes_method_check CHECK (code_challenge_method = 'S256')
);

CREATE UNIQUE INDEX IF NOT EXISTS member_mcp_oauth_codes_code_hash_unique
  ON public.member_mcp_oauth_codes (code_hash);

CREATE INDEX IF NOT EXISTS member_mcp_oauth_codes_connection_idx
  ON public.member_mcp_oauth_codes (connection_id);

CREATE TABLE IF NOT EXISTS public.member_mcp_oauth_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  connection_id uuid NOT NULL REFERENCES public.member_mcp_connections(id) ON DELETE CASCADE,
  access_token_hash text NOT NULL,
  refresh_token_hash text,
  access_expires_at timestamptz NOT NULL,
  refresh_expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS member_mcp_oauth_tokens_access_hash_unique
  ON public.member_mcp_oauth_tokens (access_token_hash);

CREATE UNIQUE INDEX IF NOT EXISTS member_mcp_oauth_tokens_refresh_hash_unique
  ON public.member_mcp_oauth_tokens (refresh_token_hash)
  WHERE refresh_token_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS member_mcp_oauth_tokens_connection_idx
  ON public.member_mcp_oauth_tokens (connection_id);

ALTER TABLE public.member_mcp_oauth_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_mcp_oauth_tokens ENABLE ROW LEVEL SECURITY;

GRANT ALL ON TABLE public.member_mcp_oauth_codes TO service_role;
GRANT ALL ON TABLE public.member_mcp_oauth_tokens TO service_role;
