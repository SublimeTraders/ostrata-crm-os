-- Update FR SEO/OG meta for blog post: comparatif-crm-pme
-- SEO subject #3 Cap 1 ONLY — FR comparatif CRM PME title/meta

UPDATE public.blog_post_translations
SET
  seo_title = 'Comparatif CRM PME 2026 : schéma flexible vs HubSpot, Pipedrive et plus',
  seo_description = 'Comparez HubSpot, Pipedrive, Salesforce, Zoho, monday et Ostrata. Pilot IA, schéma flexible, SIREN, dès 17,10 € HT/siège/mois annuel. Pas de facturation.',
  og_title = 'Comparatif CRM PME 2026 : schéma flexible vs HubSpot, Pipedrive et plus',
  og_description = 'Comparez HubSpot, Pipedrive, Salesforce, Zoho, monday et Ostrata. Pilot IA, schéma flexible, SIREN, dès 17,10 € HT/siège/mois annuel. Pas de facturation.',
  updated_at = now()
WHERE
  locale = 'fr'
  AND slug = 'comparatif-crm-pme';
