ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS default_locale text NOT NULL DEFAULT 'en';

ALTER TABLE public.organizations
  DROP CONSTRAINT IF EXISTS organizations_default_locale_check;

ALTER TABLE public.organizations
  ADD CONSTRAINT organizations_default_locale_check
  CHECK (default_locale = ANY (ARRAY['en'::text, 'fr'::text]));

COMMENT ON COLUMN public.organizations.default_locale IS 'Workspace language for generated AI Insights (en or fr). Independent of each member interface language.';
