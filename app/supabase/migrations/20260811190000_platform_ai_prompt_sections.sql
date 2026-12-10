-- Platform-editable Pilot system prompt sections (code defaults when content is NULL).
CREATE TABLE IF NOT EXISTS public.platform_ai_prompt_sections (
  section_key text PRIMARY KEY,
  content text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  CONSTRAINT platform_ai_prompt_sections_key_check CHECK (
    section_key IN ('base', 'response_format', 'search_rules', 'behavior')
  ),
  CONSTRAINT platform_ai_prompt_sections_content_len CHECK (
    content IS NULL OR char_length(content) <= 50000
  )
);

COMMENT ON TABLE public.platform_ai_prompt_sections IS
  'Platform admin overrides for Pilot system prompt sections. NULL content = use code default.';

INSERT INTO public.platform_ai_prompt_sections (section_key, content)
VALUES
  ('base', NULL),
  ('response_format', NULL),
  ('search_rules', NULL),
  ('behavior', NULL)
ON CONFLICT (section_key) DO NOTHING;

ALTER TABLE public.platform_ai_prompt_sections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS platform_ai_prompt_sections_select_authenticated
  ON public.platform_ai_prompt_sections;
CREATE POLICY platform_ai_prompt_sections_select_authenticated
  ON public.platform_ai_prompt_sections
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS platform_ai_prompt_sections_write_admin
  ON public.platform_ai_prompt_sections;
CREATE POLICY platform_ai_prompt_sections_write_admin
  ON public.platform_ai_prompt_sections
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.platform_admins pa WHERE pa.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.platform_admins pa WHERE pa.user_id = auth.uid()
    )
  );

GRANT SELECT ON TABLE public.platform_ai_prompt_sections TO authenticated;
GRANT ALL ON TABLE public.platform_ai_prompt_sections TO service_role;

-- Grant new page permission to existing platform admins (founders / current team).
UPDATE public.platform_admins
SET permissions = COALESCE(permissions, '{}'::jsonb) || '{"aiPrompts": true}'::jsonb;
