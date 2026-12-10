-- Dashboard page layouts (tabs + widgets) for Standard Views Dashboards object

CREATE TABLE IF NOT EXISTS public.page_layouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT 'Dashboard',
  type text NOT NULL DEFAULT 'dashboard'
    CHECK (type IN ('dashboard')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT page_layouts_name_check CHECK (
    char_length(trim(name)) >= 1 AND char_length(name) <= 200
  )
);

CREATE INDEX page_layouts_org_idx
  ON public.page_layouts (organization_id)
  WHERE deleted_at IS NULL;

COMMENT ON TABLE public.page_layouts IS
  'Workspace page layouts for Dashboards (grid of widgets).';

CREATE TABLE IF NOT EXISTS public.page_layout_tabs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  page_layout_id uuid NOT NULL REFERENCES public.page_layouts(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'Tab 1',
  position double precision NOT NULL DEFAULT 0,
  icon text,
  layout_mode text NOT NULL DEFAULT 'grid'
    CHECK (layout_mode IN ('grid')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT page_layout_tabs_title_check CHECK (
    char_length(trim(title)) >= 1 AND char_length(title) <= 120
  )
);

CREATE INDEX page_layout_tabs_layout_idx
  ON public.page_layout_tabs (page_layout_id, position)
  WHERE deleted_at IS NULL;

COMMENT ON TABLE public.page_layout_tabs IS
  'Tabs within a dashboard page layout.';

CREATE TABLE IF NOT EXISTS public.page_layout_widgets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  page_layout_tab_id uuid NOT NULL REFERENCES public.page_layout_tabs(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'Widget',
  type text NOT NULL
    CHECK (type IN ('graph', 'view', 'iframe', 'rich_text')),
  source_schema_id uuid REFERENCES public.custom_object_schemas(id) ON DELETE SET NULL,
  grid_position jsonb NOT NULL DEFAULT '{"column":0,"columnSpan":6,"row":0,"rowSpan":4}'::jsonb,
  configuration jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT page_layout_widgets_title_check CHECK (
    char_length(trim(title)) >= 1 AND char_length(title) <= 200
  )
);

CREATE INDEX page_layout_widgets_tab_idx
  ON public.page_layout_widgets (page_layout_tab_id)
  WHERE deleted_at IS NULL;

CREATE INDEX page_layout_widgets_source_schema_idx
  ON public.page_layout_widgets (source_schema_id)
  WHERE source_schema_id IS NOT NULL AND deleted_at IS NULL;

COMMENT ON TABLE public.page_layout_widgets IS
  'Widgets on a dashboard tab (chart, view, iframe, rich text).';

ALTER TABLE public.page_layouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.page_layout_tabs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.page_layout_widgets ENABLE ROW LEVEL SECURITY;

CREATE POLICY page_layouts_select ON public.page_layouts
  FOR SELECT TO authenticated
  USING (public.is_workspace_member(organization_id));

CREATE POLICY page_layouts_insert ON public.page_layouts
  FOR INSERT TO authenticated
  WITH CHECK (public.is_workspace_member(organization_id));

CREATE POLICY page_layouts_update ON public.page_layouts
  FOR UPDATE TO authenticated
  USING (public.is_workspace_member(organization_id))
  WITH CHECK (public.is_workspace_member(organization_id));

CREATE POLICY page_layouts_delete ON public.page_layouts
  FOR DELETE TO authenticated
  USING (public.is_workspace_member(organization_id));

CREATE POLICY page_layout_tabs_select ON public.page_layout_tabs
  FOR SELECT TO authenticated
  USING (public.is_workspace_member(organization_id));

CREATE POLICY page_layout_tabs_insert ON public.page_layout_tabs
  FOR INSERT TO authenticated
  WITH CHECK (public.is_workspace_member(organization_id));

CREATE POLICY page_layout_tabs_update ON public.page_layout_tabs
  FOR UPDATE TO authenticated
  USING (public.is_workspace_member(organization_id))
  WITH CHECK (public.is_workspace_member(organization_id));

CREATE POLICY page_layout_tabs_delete ON public.page_layout_tabs
  FOR DELETE TO authenticated
  USING (public.is_workspace_member(organization_id));

CREATE POLICY page_layout_widgets_select ON public.page_layout_widgets
  FOR SELECT TO authenticated
  USING (public.is_workspace_member(organization_id));

CREATE POLICY page_layout_widgets_insert ON public.page_layout_widgets
  FOR INSERT TO authenticated
  WITH CHECK (public.is_workspace_member(organization_id));

CREATE POLICY page_layout_widgets_update ON public.page_layout_widgets
  FOR UPDATE TO authenticated
  USING (public.is_workspace_member(organization_id))
  WITH CHECK (public.is_workspace_member(organization_id));

CREATE POLICY page_layout_widgets_delete ON public.page_layout_widgets
  FOR DELETE TO authenticated
  USING (public.is_workspace_member(organization_id));
