-- Update EN SEO/OG meta for blog post: smb-crm-comparison-solutions-to-compare
-- SEO subject #1 ONLY — EN smb-crm comparison title/meta

UPDATE public.blog_post_translations
SET
  seo_title = 'SMB CRM Comparison 2026: Schema-Flexible vs HubSpot, Pipedrive & More',
  seo_description = 'Compare HubSpot, Pipedrive, Salesforce, Zoho, monday & Ostrata for SMBs. Pilot AI, schema-flexible objects, from €17.10 HT/seat/mo annual. Not invoicing.',
  og_title = 'SMB CRM Comparison 2026: Schema-Flexible vs HubSpot, Pipedrive & More',
  og_description = 'Compare HubSpot, Pipedrive, Salesforce, Zoho, monday & Ostrata for SMBs. Pilot AI, schema-flexible objects, from €17.10 HT/seat/mo annual. Not invoicing.',
  updated_at = now()
WHERE
  locale = 'en'
  AND slug = 'smb-crm-comparison-solutions-to-compare';
