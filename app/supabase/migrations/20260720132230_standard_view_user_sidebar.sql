-- Personal Standard Views sidebar (per-user layout seeded from admin defaults).

CREATE TABLE IF NOT EXISTS public.standard_view_user_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  label_color text NOT NULL DEFAULT '#64748b',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT standard_view_user_categories_name_check CHECK (
    char_length(trim(name)) >= 1 AND char_length(name) <= 120
  ),
  CONSTRAINT standard_view_user_categories_label_color_check CHECK (
    label_color ~ '^#[0-9A-Fa-f]{6}$'
  ),
  CONSTRAINT standard_view_user_categories_org_user_name_unique
    UNIQUE (organization_id, user_id, name)
);

CREATE INDEX standard_view_user_categories_user_idx
  ON public.standard_view_user_categories (user_id, organization_id, sort_order);

COMMENT ON TABLE public.standard_view_user_categories IS
  'Per-user Standard Views sidebar categories (seeded from workspace defaults).';

CREATE TABLE IF NOT EXISTS public.standard_view_user_sidebar_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  view_id uuid NOT NULL REFERENCES public.standard_views(id) ON DELETE CASCADE,
  category_id uuid REFERENCES public.standard_view_user_categories(id) ON DELETE SET NULL,
  title text NOT NULL,
  icon text NOT NULL DEFAULT 'box',
  color text NOT NULL DEFAULT '#64748b',
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT standard_view_user_sidebar_items_user_view_unique UNIQUE (user_id, view_id),
  CONSTRAINT standard_view_user_sidebar_items_title_check CHECK (
    char_length(trim(title)) >= 1 AND char_length(title) <= 200
  ),
  CONSTRAINT standard_view_user_sidebar_items_icon_check CHECK (
    char_length(trim(icon)) >= 1 AND char_length(icon) <= 64
  ),
  CONSTRAINT standard_view_user_sidebar_items_color_check CHECK (
    color ~ '^#[0-9A-Fa-f]{6}$'
  )
);

CREATE INDEX standard_view_user_sidebar_items_user_idx
  ON public.standard_view_user_sidebar_items (user_id, organization_id, sort_order);

COMMENT ON TABLE public.standard_view_user_sidebar_items IS
  'Per-user Standard Views sidebar list placement, title, icon, and color.';

ALTER TABLE public.standard_view_user_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.standard_view_user_sidebar_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY standard_view_user_categories_select
  ON public.standard_view_user_categories
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    AND public.is_workspace_member(organization_id)
  );

CREATE POLICY standard_view_user_categories_insert
  ON public.standard_view_user_categories
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND public.is_workspace_member(organization_id)
  );

CREATE POLICY standard_view_user_categories_update
  ON public.standard_view_user_categories
  FOR UPDATE TO authenticated
  USING (
    user_id = auth.uid()
    AND public.is_workspace_member(organization_id)
  )
  WITH CHECK (
    user_id = auth.uid()
    AND public.is_workspace_member(organization_id)
  );

CREATE POLICY standard_view_user_categories_delete
  ON public.standard_view_user_categories
  FOR DELETE TO authenticated
  USING (
    user_id = auth.uid()
    AND public.is_workspace_member(organization_id)
  );

CREATE POLICY standard_view_user_sidebar_items_select
  ON public.standard_view_user_sidebar_items
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    AND public.is_workspace_member(organization_id)
  );

CREATE POLICY standard_view_user_sidebar_items_insert
  ON public.standard_view_user_sidebar_items
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND public.is_workspace_member(organization_id)
  );

CREATE POLICY standard_view_user_sidebar_items_update
  ON public.standard_view_user_sidebar_items
  FOR UPDATE TO authenticated
  USING (
    user_id = auth.uid()
    AND public.is_workspace_member(organization_id)
  )
  WITH CHECK (
    user_id = auth.uid()
    AND public.is_workspace_member(organization_id)
  );

CREATE POLICY standard_view_user_sidebar_items_delete
  ON public.standard_view_user_sidebar_items
  FOR DELETE TO authenticated
  USING (
    user_id = auth.uid()
    AND public.is_workspace_member(organization_id)
  );
