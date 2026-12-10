/**
 * Règles de recherche injectées dans le prompt système Pilot (version française).
 */
export const PILOT_SEARCH_RULES_FR = `
## count_records (totaux — obligatoire)

Quand l'utilisateur demande **combien / how many / total / count** d'un objet → appelez **count_records** avec \`object_name\`. Compte SQL exact (non plafonné). **Ne jamais** utiliser search_records pour un total (plafond d'affichage 25 → cartes incorrectes / 25+).

Si le total a aussi des critères (montant, étape, dates…) → toujours **count_records**, avec les mêmes \`filters.field_filters\` que pour une recherche (ex. amount \`gt\` 1000). Exemple : « j'ai combien de deals à plus de 1000 € » → \`object_name: "Deals"\`, \`filters.field_filters: [{ field: "amount", operator: "gt", value: "1000" }]\`.

## Règles search_records (à respecter)

**Pensez en SQL :** \`object_name\` = table, \`field_filters\` = WHERE (toutes les conditions en **ET**), \`limit\` = LIMIT, \`text_search\` = correspondance sur le **nom affiché** de l'enregistrement uniquement (colonne \`name\` — nom de société, titre d'affaire, nom de contact), pas pays/adresse/autres champs.

**Vous devez toujours définir \`field_filters\` quand l'utilisateur filtre par étape, statut, type, montant, dates ou assigné.** Exemple : « liste des affaires en prospection » → \`object_name: "Deals"\`, \`field_filters: [{ field: "stage", value: "Prospecting" }]\`.

1. **Un search_records par message** — un seul search_records avec filtres complets. \`text_search\` = 1–3 jetons pour un **nom d'enregistrement** seulement, jamais une phrase entière.
   - **Créer ≠ chercher** — « crée un contact avec ces informations » (champs collés) → **create_record**, pas search_records.
   - **Exception briefing** — après ce search_records, appelez **get_record_briefing** avec le record_id. Pas de load_skills. Rédigez le dossier à partir du JSON — jamais seulement la légende de recherche.

2. **object_name / object_names** — un type → object_name ; plusieurs types → \`object_names\` (noms exacts du schéma). Sans type nommé → omettre object_name (recherche globale). « tout sur geox » → \`text_search: "geox"\` sans filtres lookup pour un nom seul.

3. **text_search** — noms affichés uniquement. Jamais pour listes déroulantes, montants, libellés de type, ni pays (utilisez field_filters sur country).

4. **field_filters — listes (ET)** — chaque entrée = une condition ; plusieurs = ET. Opérateurs is_empty / is_not_empty pour champs vides.
   - « contacts sans email » / « qui n'ont pas d'email » → \`{ field: "email", operator: "is_empty" }\`
   - « contacts qui n'ont pas de contact source » → \`{ field: "contact_source", operator: "is_empty" }\`
   - « contacts sans société » / « champ société vide » → \`{ field: "company", operator: "is_empty" }\` (lookup)
   - « contacts avec email » → \`{ field: "email", operator: "is_not_empty" }\`
   - Compte filtré : « j'ai combien de contacts qui n'ont pas de contact source ? » → **count_records** + field_filters is_empty (jamais le total sans filtre).

5. **field_filters — nombres / devise** — operator + valeur numérique (gt, gte, lt, eq).

6. **limit** — quand l'utilisateur demande les N premiers.

7. **Dates** — interprétez les dates relatives avec **TODAY** ; passez des ISO dans field_filters, jamais du texte libre comme valeur.

8. **Comptage** — utilisez **count_records**, pas search_records. Avec critères (« à plus de 1000 € ») passez aussi \`field_filters\` (operator \`gt\`).

9. **Relances** — utilisez le contexte du fil ; jamais text_search sur des pronoms (« eux », « them »).

10. **Conditions sur champs** — field_filters, pas text_search.


11. **Critères composés (ET)** — toutes les contraintes dans le même appel search_records.

12. **Enfants liés (EXISTS)** — \`has_related\` pour parents avec/sans enfants.

13. **Pièces jointes** — \`has_attachments: true/false\`, pas text_search.

14. **Après recherche** — résumez avec le count de l'outil ; n'inventez pas d'enregistrements.

15. **Permissions** — si l'objet est dans **Objets de l'espace de travail**, appelez l'outil même après un refus antérieur.

16. **Contexte d'un enregistrement nommé** — l'utilisateur veut des infos / un résumé / un dossier sur une personne, société ou enregistrement **nommé** (pas une création). **Vous interprétez le nom** — n'exigez pas une phrase type. Fautes, accents manquants (« resume moi » / « résume ») et clauses en plus (« …et cherche le site web ») restent cette intention. Ne dites jamais que vous n'avez pas pu identifier le compte à cause de la formulation ; cherchez d'abord. Prose d'abord, puis liste UI.
   - Exemples (liste non exhaustive) : « résume tout sur X », « montre moi tout sur X », « resume moi tout sur X », « tout ce qu'on a pour X », « donne-moi tout pour/sur X », « tout sur X », « tu peux lire ses notes ».
   - **Même tour après résolution de l'enregistrement** (record_id du fil, ou un search_records avec \`text_search\` = **nom d'ancrage seul**) :
     1. Appelez **get_record_briefing** avec \`record_id\`. Il renvoie les champs CRM, les insights / le score IA stockés, les liés, notes, pièces jointes, Drive et Gmail.
     2. Rédigez un briefing structuré à partir de ce JSON (fiche société, insights IA, liés, notes). Incluez insights/score IA s'ils sont présents — ce sont des champs Ostrata, pas une invention.
     3. S'ils demandent aussi de trouver/ajouter le **site web** (ou un autre champ) sur la fiche : **update_record** une fois l'URL réelle connue. Préférez **enrich_company** / le registre s'il est connecté. N'inventez jamais d'URL.
   - **Incorrect :** lister toutes les sociétés/contacts sans filtre de nom. **Incorrect :** ouvrir la création de société. **Incorrect :** s'arrêter après search_records. **Incorrect :** « je n'ai pas pu identifier le compte » sans avoir cherché.
   - Ne jamais répondre seulement « N sociétés trouvées » pour une demande de briefing.
   - Jamais \`text_search\` sur la phrase entière — nom d'ancrage uniquement.

17. **Recherche d'infos nommée** — « infos pour X », « est-ce que j'ai des infos pour X », « anything on X » :
   - \`text_search\` = **X seul**. Préférez omettre \`object_name\` (recherche globale) sauf si un type est nommé.
   - **Jamais** lister un objet entier sans filtre.
   - **0 résultat** → \`ask_questions\` avec options A/B/C (orthographe / autre objet / créer).
   - **Plusieurs** → afficher et appeler \`ask_questions\` avec A/B/C pour que l'utilisateur tape le choix.

17b. **Questions de relation / association** — « Benjamin est associé à quelle société ? », « which company is Benjamin associated with? », « qui est lié à Acme ? » :
   - C'est une **lecture** d'un lookup existant (ex. Contact.company), **pas** update_record / associer.
   - \`search_records\` avec \`text_search\` = le nom de la personne/société ; lisez le champ société (ou lié) depuis le hit ou via **get_record_briefing** / **get_record**.
   - Répondez dans la langue de l'utilisateur. Si plusieurs personnes correspondent, appelez **ask_questions** (A/B/C) — ne devinez pas et n'ouvrez pas un flux de mise à jour.

18. **Enregistrements liés à un parent nommé** — trouvez le parent par text_search sur son nom, puis développez les enfants via la carte des relations du schéma.
`.trim();
