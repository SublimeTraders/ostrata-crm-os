-- Align FR marketing SEO overrides with locale-seo-defaults (titles/descriptions/og).
-- Idempotent upsert on (canonical_key, locale). Does not delete other overrides.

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
) VALUES
  (
    'static:home',
    'fr',
    '/fr',
    'CRM conversationnel pour PME | OSTRATA',
    'Définissez votre schéma, travaillez avec Pilot : créez, recherchez, mettez à jour, épinglez des vues. Données workspace hébergées dans l''UE, exploitées depuis Paris.',
    'CRM conversationnel pour PME | OSTRATA',
    'Définissez votre schéma, travaillez avec Pilot : créez, recherchez, mettez à jour, épinglez des vues. Données workspace hébergées dans l''UE, exploitées depuis Paris.',
    true,
    now()
  ),
  (
    'mcp',
    'fr',
    '/fr/fonctionnalites/mcp',
    'CRM MCP | OSTRATA',
    'CRM utilisable via MCP (Claude, Cursor, etc.) : clés personnelles pour rechercher et mettre à jour des enregistrements selon votre profil.',
    'CRM MCP | OSTRATA',
    'CRM utilisable via MCP (Claude, Cursor, etc.) : clés personnelles pour rechercher et mettre à jour des enregistrements selon votre profil.',
    true,
    now()
  ),
  (
    'schema',
    'fr',
    '/fr/fonctionnalites/schema-personnalise',
    'CRM objets personnalisés | OSTRATA',
    'Schéma CRM flexible : objets personnalisés, champs custom et types riches. Pilot opère directement sur le modèle de votre espace de travail.',
    'CRM objets personnalisés | OSTRATA',
    'Schéma CRM flexible : objets personnalisés, champs custom et types riches. Pilot opère directement sur le modèle de votre espace de travail.',
    true,
    now()
  ),
  (
    'static:pricing',
    'fr',
    '/fr/tarifs',
    'Prix CRM PME | OSTRATA',
    'Prix CRM pour PME : à partir de 72 € / siège / mois en annuel, essai gratuit 30 jours. Un plan, produit entier inclus, sans frais cachés.',
    'Prix CRM PME | OSTRATA',
    'Prix CRM pour PME : à partir de 72 € / siège / mois en annuel, essai gratuit 30 jours. Un plan, produit entier inclus, sans frais cachés.',
    true,
    now()
  ),
  (
    'static:featuresIndex',
    'fr',
    '/fr/fonctionnalites',
    'CRM headless | OSTRATA',
    'CRM headless pour équipes : Opérations en chat, schéma personnalisé, vues dynamiques, API, MCP et intégrations. Toutes les capacités OSTRATA.',
    'CRM headless | OSTRATA',
    'CRM headless pour équipes : Opérations en chat, schéma personnalisé, vues dynamiques, API, MCP et intégrations. Toutes les capacités OSTRATA.',
    true,
    now()
  ),
  (
    'small-business',
    'fr',
    '/fr/secteurs/petites-entreprises',
    'CRM PME français | OSTRATA',
    'CRM pour PME : pipeline partagé, chat Opérations et vues épinglées. Données workspace hébergées dans l''UE — sans admin CRM à plein temps.',
    'CRM PME français | OSTRATA',
    'CRM pour PME : pipeline partagé, chat Opérations et vues épinglées. Données workspace hébergées dans l''UE — sans admin CRM à plein temps.',
    true,
    now()
  ),
  (
    'french-registry',
    'fr',
    '/fr/fonctionnalites/registre-entreprises-fr',
    'CRM SIREN | OSTRATA',
    'Enrichissement registre / SIREN : recherchez une société et appliquez les champs officiels INSEE depuis Opérations ou les vues standard.',
    'CRM SIREN | OSTRATA',
    'Enrichissement registre / SIREN : recherchez une société et appliquez les champs officiels INSEE depuis Opérations ou les vues standard.',
    true,
    now()
  ),
  (
    'static:docsApi',
    'fr',
    '/fr/docs/api',
    'CRM API | OSTRATA',
    'API CRM headless : objets, champs et enregistrements via REST avec clés Bearer à périmètre. Même gouvernance que les membres en Opérations.',
    'CRM API | OSTRATA',
    'API CRM headless : objets, champs et enregistrements via REST avec clés Bearer à périmètre. Même gouvernance que les membres en Opérations.',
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
