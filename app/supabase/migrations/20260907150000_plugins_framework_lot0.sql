-- Lot0: Plugin system foundation (catalog, versions, workspace entitlements).
-- No Stripe subscription logic yet (deferred to Lot1).

-- =============================================================================
-- Helper: is_platform_admin()
-- Matches is_workspace_admin / is_workspace_member style. Used by plugin RLS.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.is_platform_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.platform_admins pa
    WHERE pa.user_id = auth.uid()
  );
$$;

COMMENT ON FUNCTION public.is_platform_admin() IS
  'True when auth.uid() is in platform_admins. Used by plugin catalog RLS.';

-- =============================================================================
-- Table: plugins
-- Core plugin catalog (platform-wide, owned by platform admins).
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.plugins (
  id text PRIMARY KEY CHECK (id ~ '^[a-z][a-z0-9-]*$' AND char_length(id) >= 3 AND char_length(id) <= 64),
  name text NOT NULL CHECK (char_length(btrim(name)) >= 1 AND char_length(name) <= 120),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 2000),
  icon text CHECK (icon IS NULL OR char_length(icon) <= 500),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'disabled')),
  stripe_product_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id)
);

CREATE INDEX IF NOT EXISTS plugins_status_idx ON public.plugins(status);

COMMENT ON TABLE public.plugins IS 'Plugin catalog (platform-wide). id = slug used in ostrata/plugins/<id>/.';
COMMENT ON COLUMN public.plugins.id IS 'Plugin slug identifier (kebab-case, used as directory name).';
COMMENT ON COLUMN public.plugins.status IS 'draft = not listed, published = visible in catalog, disabled = no new installs.';
COMMENT ON COLUMN public.plugins.stripe_product_id IS 'Stripe Product ID for billing (nullable in Lot0, required Lot1+).';

-- =============================================================================
-- Table: plugin_versions
-- Immutable version records for each plugin.
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.plugin_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plugin_id text NOT NULL REFERENCES public.plugins(id) ON DELETE CASCADE,
  version text NOT NULL CHECK (version ~ '^[0-9]+\.[0-9]+\.[0-9]+(-[a-z0-9.]+)?$'),
  manifest jsonb NOT NULL DEFAULT '{}'::jsonb,
  compat_core text CHECK (compat_core IS NULL OR compat_core ~ '^[\^~]?[0-9]+(\.[0-9x*]+)*$'),
  is_latest boolean NOT NULL DEFAULT false,
  published_at timestamptz NOT NULL DEFAULT now(),
  published_by uuid REFERENCES auth.users(id),
  UNIQUE (plugin_id, version)
);

CREATE INDEX IF NOT EXISTS plugin_versions_plugin_id_idx ON public.plugin_versions(plugin_id);
CREATE INDEX IF NOT EXISTS plugin_versions_is_latest_idx ON public.plugin_versions(plugin_id, is_latest) WHERE is_latest = true;

COMMENT ON TABLE public.plugin_versions IS 'Immutable plugin version records (semver). is_latest = current version for new installs.';
COMMENT ON COLUMN public.plugin_versions.manifest IS 'Full plugin.json + manifest content (schema packs, migrations, flags, etc).';
COMMENT ON COLUMN public.plugin_versions.compat_core IS 'Core version compatibility range (e.g. "^1.0.0" or null = any).';
COMMENT ON COLUMN public.plugin_versions.is_latest IS 'True for exactly one version per plugin (current recommended version).';

-- =============================================================================
-- Table: workspace_plugins
-- Plugin entitlements per workspace (one row per workspace per plugin).
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.workspace_plugins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  plugin_id text NOT NULL REFERENCES public.plugins(id) ON DELETE CASCADE,
  version text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'canceling', 'grace', 'purged')),
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  
  -- Stripe fields (nullable for Lot0, populated in Lot1+)
  stripe_subscription_id text,
  stripe_subscription_item_id text,
  
  -- Lifecycle timestamps
  subscribed_at timestamptz NOT NULL DEFAULT now(),
  cancel_requested_at timestamptz,
  grace_ends_at timestamptz,
  purged_at timestamptz,
  
  installed_by uuid REFERENCES auth.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  
  UNIQUE (workspace_id, plugin_id)
);

CREATE INDEX IF NOT EXISTS workspace_plugins_workspace_id_idx ON public.workspace_plugins(workspace_id);
CREATE INDEX IF NOT EXISTS workspace_plugins_plugin_id_idx ON public.workspace_plugins(plugin_id);
CREATE INDEX IF NOT EXISTS workspace_plugins_status_idx ON public.workspace_plugins(status);

COMMENT ON TABLE public.workspace_plugins IS 'Plugin entitlements per workspace. status=active grants access to plugin features.';
COMMENT ON COLUMN public.workspace_plugins.status IS 'active = entitled, canceling = pending end of period (Lot2+), grace = post-cancel grace period (Lot4+), purged = removed.';
COMMENT ON COLUMN public.workspace_plugins.config IS 'Plugin-specific configuration (JSON).';
COMMENT ON COLUMN public.workspace_plugins.stripe_subscription_id IS 'Stripe Subscription ID (Lot1+).';
COMMENT ON COLUMN public.workspace_plugins.stripe_subscription_item_id IS 'Stripe Subscription Item ID for this plugin (Lot1+).';
COMMENT ON COLUMN public.workspace_plugins.cancel_requested_at IS 'When user requested cancellation (Lot2+).';
COMMENT ON COLUMN public.workspace_plugins.grace_ends_at IS 'End of grace period after cancellation (Lot4+).';
COMMENT ON COLUMN public.workspace_plugins.purged_at IS 'When plugin data was purged (Lot4+).';

-- =============================================================================
-- RLS policies (multi-tenant)
-- =============================================================================

-- plugins: public read for published, platform admin write
ALTER TABLE public.plugins ENABLE ROW LEVEL SECURITY;

CREATE POLICY plugins_published_read ON public.plugins
  FOR SELECT
  USING (status = 'published' OR public.is_platform_admin());

CREATE POLICY plugins_platform_admin_all ON public.plugins
  FOR ALL
  USING (public.is_platform_admin())
  WITH CHECK (public.is_platform_admin());

-- plugin_versions: public read, platform admin write
ALTER TABLE public.plugin_versions ENABLE ROW LEVEL SECURITY;

CREATE POLICY plugin_versions_read ON public.plugin_versions
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.plugins p
      WHERE p.id = plugin_versions.plugin_id
        AND (p.status = 'published' OR public.is_platform_admin())
    )
  );

CREATE POLICY plugin_versions_platform_admin_all ON public.plugin_versions
  FOR ALL
  USING (public.is_platform_admin())
  WITH CHECK (public.is_platform_admin());

-- workspace_plugins: workspace members read/write their workspace, platform admin all
ALTER TABLE public.workspace_plugins ENABLE ROW LEVEL SECURITY;

CREATE POLICY workspace_plugins_member_read ON public.workspace_plugins
  FOR SELECT
  USING (public.is_workspace_member(workspace_id));

CREATE POLICY workspace_plugins_admin_write ON public.workspace_plugins
  FOR INSERT
  WITH CHECK (public.is_workspace_admin(workspace_id) OR public.is_platform_admin());

CREATE POLICY workspace_plugins_admin_update ON public.workspace_plugins
  FOR UPDATE
  USING (public.is_workspace_admin(workspace_id) OR public.is_platform_admin())
  WITH CHECK (public.is_workspace_admin(workspace_id) OR public.is_platform_admin());

CREATE POLICY workspace_plugins_admin_delete ON public.workspace_plugins
  FOR DELETE
  USING (public.is_workspace_admin(workspace_id) OR public.is_platform_admin());

-- =============================================================================
-- Seed: Demo plugin (fake-cartridge for Lot0 testing)
-- =============================================================================

INSERT INTO public.plugins (id, name, description, icon, status, stripe_product_id)
VALUES (
  'demo-cartridge',
  'Demo Cartridge',
  'Minimal demo plugin for Lot0 testing. Includes stub schema pack and feature flag. Not a real ERP connector.',
  '🎭',
  'published',
  NULL
)
ON CONFLICT (id) DO NOTHING;

-- Latest version for demo-cartridge
INSERT INTO public.plugin_versions (plugin_id, version, manifest, compat_core, is_latest)
VALUES (
  'demo-cartridge',
  '0.1.0',
  jsonb_build_object(
    'id', 'demo-cartridge',
    'name', 'Demo Cartridge',
    'version', '0.1.0',
    'description', 'Minimal demo plugin for Lot0 testing',
    'schemaPacks', jsonb_build_array(
      jsonb_build_object(
        'id', 'demo-schema-pack',
        'name', 'Demo Schema Pack',
        'objects', jsonb_build_array()
      )
    ),
    'flags', jsonb_build_array('demo-feature-flag')
  ),
  NULL,
  true
)
ON CONFLICT (plugin_id, version) DO NOTHING;
