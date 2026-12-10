-- Update FR pricing SEO meta with exact pricing: €17.10 excl. VAT / seat / month annual
-- Idempotent upsert on (canonical_key='static:pricing', locale='fr')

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
  'fr',
  '/fr/tarifs',
  'Prix CRM PME | OSTRATA',
  'Prix CRM pour PME : à partir de 17,10 € HT / siège / mois en annuel (205,20 € HT / an), essai gratuit 30 jours. Un plan, produit entier inclus, sans frais cachés.',
  'Prix CRM PME | OSTRATA',
  'Prix CRM pour PME : à partir de 17,10 € HT / siège / mois en annuel (205,20 € HT / an), essai gratuit 30 jours. Un plan, produit entier inclus, sans frais cachés.',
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
