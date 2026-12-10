-- OS-73: Standard Views (structured list/kanban base views)

CREATE TABLE IF NOT EXISTS public.standard_view_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT standard_view_categories_name_check CHECK (
    char_length(trim(name)) >= 1 AND char_length(name) <= 120
  )
);

CREATE INDEX standard_view_categories_org_idx
  ON public.standard_view_categories (organization_id, sort_order, name);

COMMENT ON TABLE public.standard_view_categories IS
  'Sidebar category groups for Standard Views (workspace-scoped).';

CREATE TABLE IF NOT EXISTS public.standard_view_object_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  schema_id uuid NOT NULL REFERENCES public.custom_object_schemas(id) ON DELETE CASCADE,
  category_id uuid REFERENCES public.standard_view_categories(id) ON DELETE SET NULL,
  icon text NOT NULL DEFAULT 'box',
  color text NOT NULL DEFAULT '#64748b',
  sort_order integer NOT NULL DEFAULT 0,
  visible boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT standard_view_object_settings_org_schema_unique UNIQUE (organization_id, schema_id),
  CONSTRAINT standard_view_object_settings_icon_check CHECK (
    char_length(trim(icon)) >= 1 AND char_length(icon) <= 64
  ),
  CONSTRAINT standard_view_object_settings_color_check CHECK (
    color ~ '^#[0-9A-Fa-f]{6}$'
  )
);

CREATE INDEX standard_view_object_settings_org_idx
  ON public.standard_view_object_settings (organization_id, sort_order);

COMMENT ON TABLE public.standard_view_object_settings IS
  'Per-object sidebar presentation for Standard Views (icon, color, category).';

CREATE TABLE IF NOT EXISTS public.standard_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  schema_id uuid NOT NULL REFERENCES public.custom_object_schemas(id) ON DELETE CASCADE,
  title text NOT NULL,
  view_type text NOT NULL DEFAULT 'list'
    CHECK (view_type IN ('list', 'kanban')),
  allowed_types text[] NOT NULL DEFAULT ARRAY['list']::text[],
  kanban_field_api_name text,
  columns jsonb NOT NULL DEFAULT '[]'::jsonb,
  filters jsonb NOT NULL DEFAULT '[]'::jsonb,
  search_fields jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_seeded boolean NOT NULL DEFAULT false,
  show_in_operations boolean NOT NULL DEFAULT false,
  operations_sort_order integer,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT standard_views_title_check CHECK (
    char_length(trim(title)) >= 1 AND char_length(title) <= 200
  ),
  CONSTRAINT standard_views_allowed_types_check CHECK (
    allowed_types <@ ARRAY['list', 'kanban']::text[]
    AND cardinality(allowed_types) >= 1
  )
);

CREATE INDEX standard_views_org_idx
  ON public.standard_views (organization_id, title);
CREATE INDEX standard_views_org_schema_idx
  ON public.standard_views (organization_id, schema_id);
CREATE INDEX standard_views_ops_idx
  ON public.standard_views (organization_id, operations_sort_order)
  WHERE show_in_operations = true;

COMMENT ON TABLE public.standard_views IS
  'Workspace-shared Standard View definitions (list/kanban layouts).';

CREATE TABLE IF NOT EXISTS public.standard_view_user_preferences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  view_id uuid NOT NULL REFERENCES public.standard_views(id) ON DELETE CASCADE,
  columns jsonb,
  filters jsonb,
  preferred_view_type text
    CHECK (preferred_view_type IS NULL OR preferred_view_type IN ('list', 'kanban')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT standard_view_user_preferences_user_view_unique UNIQUE (user_id, view_id)
);

CREATE INDEX standard_view_user_preferences_user_idx
  ON public.standard_view_user_preferences (user_id);

COMMENT ON TABLE public.standard_view_user_preferences IS
  'Per-user column/filter/type overlays for Standard Views.';

ALTER TABLE public.standard_view_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.standard_view_object_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.standard_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.standard_view_user_preferences ENABLE ROW LEVEL SECURITY;

-- Categories: members read; admins write
CREATE POLICY standard_view_categories_select ON public.standard_view_categories
  FOR SELECT TO authenticated
  USING (public.is_workspace_member(organization_id));

CREATE POLICY standard_view_categories_insert ON public.standard_view_categories
  FOR INSERT TO authenticated
  WITH CHECK (public.is_workspace_admin(organization_id));

CREATE POLICY standard_view_categories_update ON public.standard_view_categories
  FOR UPDATE TO authenticated
  USING (public.is_workspace_admin(organization_id))
  WITH CHECK (public.is_workspace_admin(organization_id));

CREATE POLICY standard_view_categories_delete ON public.standard_view_categories
  FOR DELETE TO authenticated
  USING (public.is_workspace_admin(organization_id));

-- Object settings: members read; admins write
CREATE POLICY standard_view_object_settings_select ON public.standard_view_object_settings
  FOR SELECT TO authenticated
  USING (public.is_workspace_member(organization_id));

CREATE POLICY standard_view_object_settings_insert ON public.standard_view_object_settings
  FOR INSERT TO authenticated
  WITH CHECK (public.is_workspace_admin(organization_id));

CREATE POLICY standard_view_object_settings_update ON public.standard_view_object_settings
  FOR UPDATE TO authenticated
  USING (public.is_workspace_admin(organization_id))
  WITH CHECK (public.is_workspace_admin(organization_id));

CREATE POLICY standard_view_object_settings_delete ON public.standard_view_object_settings
  FOR DELETE TO authenticated
  USING (public.is_workspace_admin(organization_id));

-- Views: members read; admins write
CREATE POLICY standard_views_select ON public.standard_views
  FOR SELECT TO authenticated
  USING (public.is_workspace_member(organization_id));

CREATE POLICY standard_views_insert ON public.standard_views
  FOR INSERT TO authenticated
  WITH CHECK (public.is_workspace_admin(organization_id));

CREATE POLICY standard_views_update ON public.standard_views
  FOR UPDATE TO authenticated
  USING (public.is_workspace_admin(organization_id))
  WITH CHECK (public.is_workspace_admin(organization_id));

CREATE POLICY standard_views_delete ON public.standard_views
  FOR DELETE TO authenticated
  USING (public.is_workspace_admin(organization_id));

-- User preferences: owner only (and must be org member of the view's org)
CREATE POLICY standard_view_user_preferences_select ON public.standard_view_user_preferences
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.standard_views v
      WHERE v.id = view_id AND public.is_workspace_member(v.organization_id)
    )
  );

CREATE POLICY standard_view_user_preferences_insert ON public.standard_view_user_preferences
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.standard_views v
      WHERE v.id = view_id AND public.is_workspace_member(v.organization_id)
    )
  );

CREATE POLICY standard_view_user_preferences_update ON public.standard_view_user_preferences
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY standard_view_user_preferences_delete ON public.standard_view_user_preferences
  FOR DELETE TO authenticated
  USING (user_id = auth.uid());
