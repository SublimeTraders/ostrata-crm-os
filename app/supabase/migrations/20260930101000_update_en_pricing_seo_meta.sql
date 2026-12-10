-- Update EN pricing SEO meta with exact pricing: €17.10 excl. VAT / seat / month annual
-- Idempotent upsert on (canonical_key='static:pricing', locale='en')

INSERT INTO public.page_seo_overrides (
  canonical_key,
  locale,
  path,
  title,
  description,
  og_title,
  og_description,
  indexable,
  updated_at
) VALUES (
  'static:pricing',
  'en',
  '/pricing',
  'Pricing — OSTRATA',
  'One plan for teams. From €17.10 excl. VAT / seat / month on annual (€205.20 excl. VAT / year). 30-day free trial. Full product per seat, no hidden fees.',
  'Pricing — OSTRATA',
  'One plan for teams. From €17.10 excl. VAT / seat / month on annual (€205.20 excl. VAT / year). 30-day free trial. Full product per seat, no hidden fees.',
  true,
  now()
)
ON CONFLICT (canonical_key, locale) DO UPDATE SET
  path = EXCLUDED.path,
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  og_title = EXCLUDED.og_title,
  og_description = EXCLUDED.og_description,
  indexable = EXCLUDED.indexable,
  updated_at = EXCLUDED.updated_at;
