-- Ostrata public blog CMS (platform admin).

CREATE TABLE IF NOT EXISTS public.blog_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL,
  name_en text NOT NULL,
  name_fr text NOT NULL,
  description_en text,
  description_fr text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT blog_categories_slug_uidx UNIQUE (slug)
);

CREATE TABLE IF NOT EXISTS public.blog_tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL,
  name_en text NOT NULL,
  name_fr text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT blog_tags_slug_uidx UNIQUE (slug)
);

CREATE TABLE IF NOT EXISTS public.blog_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'scheduled', 'published', 'archived')),
  published_at timestamptz,
  scheduled_for timestamptz,
  category_id uuid REFERENCES public.blog_categories(id) ON DELETE SET NULL,
  cover_storage_path text,
  cover_alt_en text,
  cover_alt_fr text,
  author_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  source text NOT NULL DEFAULT 'manual'
    CHECK (source IN ('manual', 'ai_generated')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS blog_posts_status_published_at_idx
  ON public.blog_posts (status, published_at DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS blog_posts_scheduled_for_idx
  ON public.blog_posts (scheduled_for)
  WHERE status = 'scheduled';
CREATE INDEX IF NOT EXISTS blog_posts_category_id_idx
  ON public.blog_posts (category_id);

CREATE TABLE IF NOT EXISTS public.blog_post_translations (
  post_id uuid NOT NULL REFERENCES public.blog_posts(id) ON DELETE CASCADE,
  locale text NOT NULL CHECK (locale IN ('en', 'fr')),
  slug text NOT NULL,
  title text NOT NULL DEFAULT '',
  excerpt text NOT NULL DEFAULT '',
  body_json jsonb NOT NULL DEFAULT '{"type":"doc","content":[]}'::jsonb,
  body_html text NOT NULL DEFAULT '',
  seo_title text,
  seo_description text,
  og_title text,
  og_description text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, locale),
  CONSTRAINT blog_post_translations_locale_slug_uidx UNIQUE (locale, slug)
);

CREATE TABLE IF NOT EXISTS public.blog_post_tags (
  post_id uuid NOT NULL REFERENCES public.blog_posts(id) ON DELETE CASCADE,
  tag_id uuid NOT NULL REFERENCES public.blog_tags(id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, tag_id)
);

CREATE INDEX IF NOT EXISTS blog_post_tags_tag_id_idx
  ON public.blog_post_tags (tag_id);

CREATE TABLE IF NOT EXISTS public.blog_ai_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brief jsonb NOT NULL DEFAULT '{}'::jsonb,
  scheduled_for timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'running', 'completed', 'failed', 'cancelled')),
  result_post_id uuid REFERENCES public.blog_posts(id) ON DELETE SET NULL,
  error text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS blog_ai_schedules_due_idx
  ON public.blog_ai_schedules (scheduled_for)
  WHERE status = 'pending';

ALTER TABLE public.blog_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blog_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blog_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blog_post_translations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blog_post_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blog_ai_schedules ENABLE ROW LEVEL SECURITY;

CREATE POLICY blog_categories_public_read ON public.blog_categories
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY blog_tags_public_read ON public.blog_tags
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY blog_posts_public_read_published ON public.blog_posts
  FOR SELECT TO anon, authenticated
  USING (status = 'published');

CREATE POLICY blog_post_translations_public_read_published ON public.blog_post_translations
  FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.blog_posts p
      WHERE p.id = post_id AND p.status = 'published'
    )
  );

CREATE POLICY blog_post_tags_public_read_published ON public.blog_post_tags
  FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.blog_posts p
      WHERE p.id = post_id AND p.status = 'published'
    )
  );

CREATE POLICY blog_categories_admin_all ON public.blog_categories
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.platform_admins pa WHERE pa.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.platform_admins pa WHERE pa.user_id = auth.uid()));

CREATE POLICY blog_tags_admin_all ON public.blog_tags
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.platform_admins pa WHERE pa.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.platform_admins pa WHERE pa.user_id = auth.uid()));

CREATE POLICY blog_posts_admin_all ON public.blog_posts
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.platform_admins pa WHERE pa.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.platform_admins pa WHERE pa.user_id = auth.uid()));

CREATE POLICY blog_post_translations_admin_all ON public.blog_post_translations
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.platform_admins pa WHERE pa.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.platform_admins pa WHERE pa.user_id = auth.uid()));

CREATE POLICY blog_post_tags_admin_all ON public.blog_post_tags
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.platform_admins pa WHERE pa.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.platform_admins pa WHERE pa.user_id = auth.uid()));

CREATE POLICY blog_ai_schedules_admin_all ON public.blog_ai_schedules
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.platform_admins pa WHERE pa.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.platform_admins pa WHERE pa.user_id = auth.uid()));

GRANT SELECT ON TABLE public.blog_categories TO anon, authenticated;
GRANT SELECT ON TABLE public.blog_tags TO anon, authenticated;
GRANT SELECT ON TABLE public.blog_posts TO anon, authenticated;
GRANT SELECT ON TABLE public.blog_post_translations TO anon, authenticated;
GRANT SELECT ON TABLE public.blog_post_tags TO anon, authenticated;

GRANT ALL ON TABLE public.blog_categories TO service_role;
GRANT ALL ON TABLE public.blog_tags TO service_role;
GRANT ALL ON TABLE public.blog_posts TO service_role;
GRANT ALL ON TABLE public.blog_post_translations TO service_role;
GRANT ALL ON TABLE public.blog_post_tags TO service_role;
GRANT ALL ON TABLE public.blog_ai_schedules TO service_role;

COMMENT ON TABLE public.blog_posts IS 'Platform marketing blog posts managed by platform admins.';
COMMENT ON TABLE public.blog_ai_schedules IS 'Scheduled AI blog generation jobs (brief → full post).';

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'blog-media',
  'blog-media',
  true,
  5242880,
  ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/gif']::text[]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS blog_media_public_read ON storage.objects;
CREATE POLICY blog_media_public_read
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'blog-media');

DROP POLICY IF EXISTS blog_media_admin_insert ON storage.objects;
CREATE POLICY blog_media_admin_insert
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'blog-media'
    AND EXISTS (SELECT 1 FROM public.platform_admins pa WHERE pa.user_id = auth.uid())
  );

DROP POLICY IF EXISTS blog_media_admin_update ON storage.objects;
CREATE POLICY blog_media_admin_update
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'blog-media'
    AND EXISTS (SELECT 1 FROM public.platform_admins pa WHERE pa.user_id = auth.uid())
  )
  WITH CHECK (
    bucket_id = 'blog-media'
    AND EXISTS (SELECT 1 FROM public.platform_admins pa WHERE pa.user_id = auth.uid())
  );

DROP POLICY IF EXISTS blog_media_admin_delete ON storage.objects;
CREATE POLICY blog_media_admin_delete
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'blog-media'
    AND EXISTS (SELECT 1 FROM public.platform_admins pa WHERE pa.user_id = auth.uid())
  );
