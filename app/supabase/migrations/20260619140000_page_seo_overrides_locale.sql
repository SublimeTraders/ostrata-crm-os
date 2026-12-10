-- Locale-aware SEO overrides for platform admin.
ALTER TABLE public.page_seo_overrides
  ADD COLUMN IF NOT EXISTS canonical_key text,
  ADD COLUMN IF NOT EXISTS locale text NOT NULL DEFAULT 'en';

UPDATE public.page_seo_overrides
SET locale = CASE
  WHEN path = '/fr' OR path LIKE '/fr/%' THEN 'fr'
  ELSE 'en'
END
WHERE canonical_key IS NULL;

-- Static pages (EN + FR localized paths)
UPDATE public.page_seo_overrides SET canonical_key = 'static:home', locale = 'en' WHERE path = '/';
UPDATE public.page_seo_overrides SET canonical_key = 'static:home', locale = 'fr' WHERE path = '/fr';
UPDATE public.page_seo_overrides SET canonical_key = 'static:help', locale = 'en' WHERE path = '/help';
UPDATE public.page_seo_overrides SET canonical_key = 'static:help', locale = 'fr' WHERE path = '/fr/aide';
UPDATE public.page_seo_overrides SET canonical_key = 'static:privacy', locale = 'en' WHERE path = '/privacy';
UPDATE public.page_seo_overrides SET canonical_key = 'static:privacy', locale = 'fr' WHERE path = '/fr/confidentialite';
UPDATE public.page_seo_overrides SET canonical_key = 'static:terms', locale = 'en' WHERE path = '/terms';
UPDATE public.page_seo_overrides SET canonical_key = 'static:terms', locale = 'fr' WHERE path = '/fr/conditions';
UPDATE public.page_seo_overrides SET canonical_key = 'static:docsApi', locale = 'en' WHERE path = '/docs/api';
UPDATE public.page_seo_overrides SET canonical_key = 'static:docsApi', locale = 'fr' WHERE path = '/fr/docs/api';

-- Remaining rows: path fallback until next admin save re-keys them
UPDATE public.page_seo_overrides
SET canonical_key = path
WHERE canonical_key IS NULL;

ALTER TABLE public.page_seo_overrides
  ALTER COLUMN canonical_key SET NOT NULL;

ALTER TABLE public.page_seo_overrides DROP CONSTRAINT IF EXISTS page_seo_overrides_pkey;

ALTER TABLE public.page_seo_overrides
  ADD PRIMARY KEY (canonical_key, locale);

CREATE UNIQUE INDEX IF NOT EXISTS page_seo_overrides_path_uidx
  ON public.page_seo_overrides (path);

ALTER TABLE public.page_seo_overrides
  DROP CONSTRAINT IF EXISTS page_seo_overrides_locale_check;

ALTER TABLE public.page_seo_overrides
  ADD CONSTRAINT page_seo_overrides_locale_check
  CHECK (locale IN ('en', 'fr'));

COMMENT ON COLUMN public.page_seo_overrides.canonical_key IS 'Stable page id e.g. operations or static:help';
COMMENT ON COLUMN public.page_seo_overrides.locale IS 'Locale for this override row (en | fr)';
