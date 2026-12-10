-- Per-path SEO overrides managed from Platform admin (/admin/seo).
CREATE TABLE IF NOT EXISTS public.page_seo_overrides (
  path text PRIMARY KEY,
  title text,
  description text,
  og_title text,
  og_description text,
  og_image_url text,
  canonical_url text,
  indexable boolean,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id)
);

CREATE INDEX IF NOT EXISTS page_seo_overrides_updated_at_idx
  ON public.page_seo_overrides (updated_at DESC);

ALTER TABLE public.page_seo_overrides ENABLE ROW LEVEL SECURITY;

CREATE POLICY page_seo_overrides_public_read
  ON public.page_seo_overrides
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY page_seo_overrides_insert_admin
  ON public.page_seo_overrides
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.platform_admins pa
      WHERE pa.user_id = auth.uid()
    )
  );

CREATE POLICY page_seo_overrides_update_admin
  ON public.page_seo_overrides
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.platform_admins pa
      WHERE pa.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.platform_admins pa
      WHERE pa.user_id = auth.uid()
    )
  );

CREATE POLICY page_seo_overrides_delete_admin
  ON public.page_seo_overrides
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.platform_admins pa
      WHERE pa.user_id = auth.uid()
    )
  );

GRANT SELECT ON TABLE public.page_seo_overrides TO anon;
GRANT SELECT ON TABLE public.page_seo_overrides TO authenticated;
GRANT ALL ON TABLE public.page_seo_overrides TO service_role;

COMMENT ON TABLE public.page_seo_overrides IS 'Platform admin SEO overrides keyed by public route path.';
COMMENT ON COLUMN public.page_seo_overrides.path IS 'Public path e.g. /features/operations';
COMMENT ON COLUMN public.page_seo_overrides.indexable IS 'Null uses registry default; false sets noindex.';
