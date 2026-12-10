-- Workspace outbound/inbound webhooks and delivery logs

CREATE TABLE IF NOT EXISTS public.workspace_outbound_webhooks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  url text NOT NULL,
  schema_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  events text[] NOT NULL DEFAULT '{}'::text[],
  include_import_events boolean NOT NULL DEFAULT false,
  enabled boolean NOT NULL DEFAULT true,
  auth_mode text NOT NULL DEFAULT 'header'
    CHECK (auth_mode IN ('header', 'basic', 'hmac')),
  auth_header_name text NOT NULL DEFAULT 'X-OSTRATA-Webhook-Key',
  auth_header_value text,
  auth_basic_username text,
  auth_basic_password text,
  signing_secret text,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT workspace_outbound_webhooks_name_check CHECK (
    char_length(trim(name)) >= 1 AND char_length(name) <= 120
  ),
  CONSTRAINT workspace_outbound_webhooks_url_check CHECK (
    char_length(trim(url)) >= 8 AND char_length(url) <= 2048
  ),
  CONSTRAINT workspace_outbound_webhooks_events_check CHECK (
    events <@ ARRAY['created', 'updated', 'deleted']::text[]
  )
);

CREATE INDEX workspace_outbound_webhooks_org_idx
  ON public.workspace_outbound_webhooks (organization_id, created_at DESC);

COMMENT ON TABLE public.workspace_outbound_webhooks IS
  'Workspace admin outbound webhook rules: POST CRM record events to external URLs.';

CREATE TABLE IF NOT EXISTS public.workspace_inbound_webhooks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  token_hash text NOT NULL,
  token_prefix text NOT NULL,
  target_schema_id uuid NOT NULL REFERENCES public.custom_object_schemas(id) ON DELETE RESTRICT,
  action text NOT NULL DEFAULT 'create'
    CHECK (action IN ('create', 'update', 'upsert')),
  match_field_api_name text,
  field_mapping jsonb NOT NULL DEFAULT '{}'::jsonb,
  permission_profile_id uuid NOT NULL REFERENCES public.permission_profiles(id),
  enabled boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT workspace_inbound_webhooks_name_check CHECK (
    char_length(trim(name)) >= 1 AND char_length(name) <= 120
  ),
  CONSTRAINT workspace_inbound_webhooks_token_prefix_check CHECK (
    char_length(token_prefix) >= 8
  )
);

CREATE UNIQUE INDEX workspace_inbound_webhooks_token_hash_unique
  ON public.workspace_inbound_webhooks (token_hash);
CREATE INDEX workspace_inbound_webhooks_org_idx
  ON public.workspace_inbound_webhooks (organization_id, created_at DESC);
CREATE INDEX workspace_inbound_webhooks_token_prefix_idx
  ON public.workspace_inbound_webhooks (token_prefix)
  WHERE enabled = true;

COMMENT ON TABLE public.workspace_inbound_webhooks IS
  'Workspace inbound webhook endpoints: external POST creates/updates CRM records.';

CREATE TABLE IF NOT EXISTS public.workspace_webhook_delivery_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  direction text NOT NULL CHECK (direction IN ('outbound', 'inbound')),
  webhook_id uuid,
  event_type text NOT NULL,
  schema_id uuid REFERENCES public.custom_object_schemas(id) ON DELETE SET NULL,
  record_id uuid,
  inbound_action text CHECK (inbound_action IN ('created', 'updated', 'skipped', 'failed')),
  mapped_fields jsonb,
  source text,
  request_payload jsonb,
  response_status integer,
  response_body text,
  error text,
  attempt integer NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'success', 'failed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX workspace_webhook_delivery_logs_org_created_idx
  ON public.workspace_webhook_delivery_logs (organization_id, created_at DESC);
CREATE INDEX workspace_webhook_delivery_logs_pending_idx
  ON public.workspace_webhook_delivery_logs (status, created_at)
  WHERE status = 'pending';
CREATE INDEX workspace_webhook_delivery_logs_direction_idx
  ON public.workspace_webhook_delivery_logs (organization_id, direction, created_at DESC);

COMMENT ON TABLE public.workspace_webhook_delivery_logs IS
  'Audit log for inbound/outbound webhook deliveries. Retained 14 days.';

CREATE OR REPLACE FUNCTION public.purge_webhook_delivery_logs_older_than(cutoff interval DEFAULT interval '14 days')
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  deleted_count integer;
BEGIN
  DELETE FROM public.workspace_webhook_delivery_logs
  WHERE created_at < now() - cutoff;
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;

ALTER TABLE public.workspace_outbound_webhooks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_inbound_webhooks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_webhook_delivery_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY workspace_outbound_webhooks_admin_select ON public.workspace_outbound_webhooks
  FOR SELECT TO authenticated
  USING (public.is_workspace_admin(organization_id));

CREATE POLICY workspace_outbound_webhooks_admin_insert ON public.workspace_outbound_webhooks
  FOR INSERT TO authenticated
  WITH CHECK (public.is_workspace_admin(organization_id));

CREATE POLICY workspace_outbound_webhooks_admin_update ON public.workspace_outbound_webhooks
  FOR UPDATE TO authenticated
  USING (public.is_workspace_admin(organization_id))
  WITH CHECK (public.is_workspace_admin(organization_id));

CREATE POLICY workspace_outbound_webhooks_admin_delete ON public.workspace_outbound_webhooks
  FOR DELETE TO authenticated
  USING (public.is_workspace_admin(organization_id));

CREATE POLICY workspace_inbound_webhooks_admin_select ON public.workspace_inbound_webhooks
  FOR SELECT TO authenticated
  USING (public.is_workspace_admin(organization_id));

CREATE POLICY workspace_inbound_webhooks_admin_insert ON public.workspace_inbound_webhooks
  FOR INSERT TO authenticated
  WITH CHECK (public.is_workspace_admin(organization_id));

CREATE POLICY workspace_inbound_webhooks_admin_update ON public.workspace_inbound_webhooks
  FOR UPDATE TO authenticated
  USING (public.is_workspace_admin(organization_id))
  WITH CHECK (public.is_workspace_admin(organization_id));

CREATE POLICY workspace_inbound_webhooks_admin_delete ON public.workspace_inbound_webhooks
  FOR DELETE TO authenticated
  USING (public.is_workspace_admin(organization_id));

CREATE POLICY workspace_webhook_delivery_logs_admin_select ON public.workspace_webhook_delivery_logs
  FOR SELECT TO authenticated
  USING (public.is_workspace_admin(organization_id));

GRANT EXECUTE ON FUNCTION public.purge_webhook_delivery_logs_older_than(interval) TO service_role;
