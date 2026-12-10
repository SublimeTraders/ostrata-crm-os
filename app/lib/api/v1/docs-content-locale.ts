import type { AppLocale } from "@/i18n/config";
import { API_V1_BASE_PATH } from "@/lib/api/v1/catalog";
import {
  API_DOCS_NAV_MCP_TITLE,
  API_DOCS_NAV_MCP_TITLE_FR,
  getMcpDocsGuideSectionsForLocale,
} from "@/lib/mcp/docs-content-locale";
import {
  API_DOCS_NAV_GUIDE_TITLE,
  buildApiDocsNavFromParts,
  buildDocumentedEndpoints,
  endpointGroupTitle,
  getApiDocsGuideSections,
  getDocumentedEndpoints,
  type ApiDocsGuideSection,
  type ApiDocsNavGroup,
  type ApiDocsEndpointDoc,
  type EndpointDocExtra,
} from "@/lib/api/v1/docs-content";

export type ApiDocsUiStrings = {
  sidebarTitle: string;
  sidebarAriaLabel: string;
  searchLabel: string;
  searchPlaceholder: string;
  emptyNav: string;
  heroEyebrow: string;
  heroTitle: string;
  heroLead: string;
  endpointsTitle: string;
  endpointsIntroBefore: string;
  endpointsIntroAfter: string;
  tableName: string;
  tableDescription: string;
  pathParameters: string;
  queryParameters: string;
  requestBodyExample: string;
  responseExample: string;
  example: string;
  permission: string;
  since: string;
  deprecated: string;
  required: string;
  mcpHeroLead: string;
};

const API_DOCS_UI_EN: ApiDocsUiStrings = {
  sidebarTitle: "Documentation",
  sidebarAriaLabel: "API documentation navigation",
  searchLabel: "Search endpoints",
  searchPlaceholder: "Search endpoints…",
  emptyNav: "No matching sections.",
  heroEyebrow: "OSTRATA · Developer documentation",
  heroTitle: "API & MCP reference",
  heroLead:
    "Integrate with OSTRATA using the REST API (osk_ keys) or connect AI clients via MCP (omk_ keys). REST base URL:",
  mcpHeroLead: "Remote MCP server URL:",
  endpointsTitle: "Endpoints",
  endpointsIntroBefore: "All paths below are relative to",
  endpointsIntroAfter:
    "Path segments in italics (e.g. :objectApiName) are replaced with real values.",
  tableName: "Name",
  tableDescription: "Description",
  pathParameters: "Path parameters",
  queryParameters: "Query parameters",
  requestBodyExample: "Request body example",
  responseExample: "Response example",
  example: "Example",
  permission: "Permission",
  since: "Since",
  deprecated: "Deprecated",
  required: "required",
};

const API_DOCS_UI_FR: ApiDocsUiStrings = {
  sidebarTitle: "Documentation",
  sidebarAriaLabel: "Navigation de la documentation API",
  searchLabel: "Rechercher des points de terminaison",
  searchPlaceholder: "Rechercher des points de terminaison…",
  emptyNav: "Aucune section correspondante.",
  heroEyebrow: "OSTRATA · Documentation développeur",
  heroTitle: "CRM API",
  heroLead:
    "Intégrez OSTRATA via l'API REST (clés osk_) ou connectez des clients IA via MCP (clés omk_). URL de base REST :",
  mcpHeroLead: "URL du serveur MCP distant :",
  endpointsTitle: "Points de terminaison",
  endpointsIntroBefore: "Tous les chemins ci-dessous sont relatifs à",
  endpointsIntroAfter:
    "Les segments de chemin en italique (p. ex. :objectApiName) sont remplacés par des valeurs réelles.",
  tableName: "Nom",
  tableDescription: "Description",
  pathParameters: "Paramètres de chemin",
  queryParameters: "Paramètres de requête",
  requestBodyExample: "Exemple de corps de requête",
  responseExample: "Exemple de réponse",
  example: "Exemple",
  permission: "Permission",
  since: "Depuis",
  deprecated: "Obsolète",
  required: "obligatoire",
};

export function getApiDocsUiStrings(locale: AppLocale): ApiDocsUiStrings {
  return locale === "fr" ? API_DOCS_UI_FR : API_DOCS_UI_EN;
}

function endpointGroupTitleFr(path: string): string {
  if (path.includes("/import/")) return "Import en masse";
  if (path.includes("/notes")) return "Notes";
  if (path.includes("/records")) return "Enregistrements";
  if (path.includes("/fields")) return "Champs";
  return "Objets";
}

const ENDPOINT_DOCS_FR: Partial<Record<string, EndpointDocExtra>> = {
  "GET /api/v1/objects": {
    description:
      "Renvoie tous les types d'objets que la clé API peut consulter, y compris les objets CRM standard (Contacts, Affaires, etc.) et les objets personnalisés. Chaque objet inclut des métadonnées de champs lisibles.",
    responseBodyExample: {
      data: {
        objects: [
          {
            apiName: "contacts",
            name: "Contacts",
            isDefault: true,
            fields: [{ apiName: "email", name: "Email", type: "email", required: false }],
          },
        ],
      },
    },
  },
  "POST /api/v1/objects": {
    description:
      "Crée un nouveau type d'objet personnalisé dans l'espace de travail. Nécessite object.create sur le profil de permissions de la clé.",
    requestBodyExample: { name: "Projects", apiName: "projects", attachmentsEnabled: true },
    responseBodyExample: {
      data: { object: { apiName: "projects", name: "Projects", isDefault: false, fields: [] } },
    },
  },
  "GET /api/v1/objects/:objectApiName": {
    description:
      "Récupère un objet par son nom API, y compris les définitions de champs que la clé peut lire.",
    pathParams: [
      { name: "objectApiName", description: "Nom API stable (p. ex. contacts, deals)." },
    ],
  },
  "PATCH /api/v1/objects/:objectApiName": {
    description: "Met à jour le nom d'affichage et/ou le nom API d'un objet.",
    pathParams: [{ name: "objectApiName", description: "Nom API actuel de l'objet." }],
    requestBodyExample: { name: "Customers", apiName: "customers" },
  },
  "DELETE /api/v1/objects/:objectApiName": {
    description:
      "Supprime un objet personnalisé et son schéma. Les objets CRM par défaut ne peuvent pas être supprimés.",
    pathParams: [{ name: "objectApiName", description: "Nom API de l'objet personnalisé." }],
    responseBodyExample: { data: { deleted: true } },
  },
  "GET /api/v1/objects/:objectApiName/fields": {
    description: "Liste les définitions de champs d'un objet que la clé API peut lire.",
    pathParams: [{ name: "objectApiName", description: "Nom API de l'objet parent." }],
  },
  "POST /api/v1/objects/:objectApiName/fields": {
    description:
      "Ajoute un nouveau champ au schéma d'un objet. Lookups : lookup.targetObjectApiName ou lookupTargetObjectApiName. Picklists : selectOptions ou options, avec label ou name.",
    pathParams: [{ name: "objectApiName", description: "Nom API de l'objet parent." }],
    requestBodyExample: {
      name: "Industry",
      apiName: "industry",
      type: "select",
      required: false,
      selectOptions: [{ label: "SaaS", apiName: "saas" }],
    },
  },
  "GET /api/v1/objects/:objectApiName/fields/:fieldApiName": {
    description: "Renvoie une définition de champ.",
    pathParams: [
      { name: "objectApiName", description: "Nom API de l'objet parent." },
      { name: "fieldApiName", description: "Nom API du champ." },
    ],
  },
  "PATCH /api/v1/objects/:objectApiName/fields/:fieldApiName": {
    description:
      "Met à jour le libellé, le nom API, le type, les options de sélection ou le code devise du champ.",
    pathParams: [
      { name: "objectApiName", description: "Nom API de l'objet parent." },
      { name: "fieldApiName", description: "Nom API du champ." },
    ],
    requestBodyExample: { name: "Industry segment" },
  },
  "DELETE /api/v1/objects/:objectApiName/fields/:fieldApiName": {
    description: "Supprime un champ défini par l'utilisateur d'un objet.",
    pathParams: [
      { name: "objectApiName", description: "Nom API de l'objet parent." },
      { name: "fieldApiName", description: "Nom API du champ." },
    ],
  },
  "GET /api/v1/objects/:objectApiName/records": {
    description:
      "Liste les enregistrements d'un objet. Les valeurs de champs dans les réponses sont filtrées selon ce que la clé peut lire.",
    pathParams: [{ name: "objectApiName", description: "Nom API de l'objet (p. ex. contacts)." }],
    queryParams: [
      {
        name: "limit",
        description: "Nombre max. d'enregistrements à renvoyer (1–100, défaut 25).",
        required: false,
      },
      {
        name: "offset",
        description: "Nombre d'enregistrements correspondants à ignorer pour la pagination (0–10 000, défaut 0).",
        required: false,
      },
      {
        name: "q",
        description: "Recherche textuelle optionnelle sur le nom et les champs de l'enregistrement.",
        required: false,
      },
    ],
    responseBodyExample: {
      data: {
        records: [{ id: "uuid", name: "Jane Doe", fields: { email: "jane@example.com" } }],
        count: 1,
        offset: 0,
        limit: 25,
        hasMore: false,
      },
    },
  },
  "POST /api/v1/objects/:objectApiName/records": {
    description:
      "Crée un enregistrement. Les champs modifiables sont limités par le profil de permissions.",
    pathParams: [{ name: "objectApiName", description: "Nom API de l'objet." }],
    requestBodyExample: {
      name: "Jane Doe",
      fields: { email: "jane@example.com", status: "active" },
    },
  },
  "GET /api/v1/objects/:objectApiName/records/:recordId": {
    description: "Renvoie un enregistrement par UUID.",
    pathParams: [
      { name: "objectApiName", description: "Nom API de l'objet." },
      { name: "recordId", description: "UUID de l'enregistrement." },
    ],
  },
  "PATCH /api/v1/objects/:objectApiName/records/:recordId": {
    description: "Met à jour le nom et/ou les valeurs de champs de l'enregistrement.",
    pathParams: [
      { name: "objectApiName", description: "Nom API de l'objet." },
      { name: "recordId", description: "UUID de l'enregistrement." },
    ],
    requestBodyExample: { fields: { status: "customer" } },
  },
  "DELETE /api/v1/objects/:objectApiName/records/:recordId": {
    description: "Supprime définitivement un enregistrement.",
    pathParams: [
      { name: "objectApiName", description: "Nom API de l'objet." },
      { name: "recordId", description: "UUID de l'enregistrement." },
    ],
  },
  "GET /api/v1/objects/:objectApiName/records/:recordId/notes": {
    description:
      "Liste les notes d'un enregistrement, les plus récentes d'abord. Les notes sont un enfant de l'enregistrement (pas un champ de schéma). La lecture suit la consultation de l'enregistrement parent.",
    pathParams: [
      { name: "objectApiName", description: "Nom API de l'objet." },
      { name: "recordId", description: "UUID de l'enregistrement." },
    ],
    responseBodyExample: {
      data: {
        notes: [
          {
            id: "…",
            body: "Relance après la démo.",
            preview: "Relance après la démo.",
            source: "user",
            createdBy: "…",
            createdByName: "Elena Stan",
            createdAt: "2026-08-18T12:00:00.000Z",
            isSystem: false,
          },
        ],
      },
    },
  },
  "POST /api/v1/objects/:objectApiName/records/:recordId/notes": {
    description:
      "Crée une note sur un enregistrement. Nécessite la mise à jour de l'enregistrement. Passez source=system pour les notes d'intégration / prise de notes (affichées comme Système).",
    pathParams: [
      { name: "objectApiName", description: "Nom API de l'objet." },
      { name: "recordId", description: "UUID de l'enregistrement." },
    ],
    requestBodyExample: { body: "Relance après la démo.", source: "api" },
  },
  "DELETE /api/v1/objects/:objectApiName/records/:recordId/notes/:noteId": {
    description:
      "Supprime une note. Nécessite la mise à jour de l'enregistrement parent.",
    pathParams: [
      { name: "objectApiName", description: "Nom API de l'objet." },
      { name: "recordId", description: "UUID de l'enregistrement." },
      { name: "noteId", description: "UUID de la note." },
    ],
    responseBodyExample: { data: { deleted: true, noteId: "…" } },
  },
  "GET /api/v1/import/jobs": {
    description:
      "Liste les tâches d'import en masse de l'espace de travail. Nécessite un profil de permissions administrateur sur la clé API.",
    queryParams: [
      {
        name: "limit",
        description: "Nombre max. de tâches à renvoyer (1–100, défaut 25).",
        required: false,
      },
    ],
    responseBodyExample: {
      data: {
        jobs: [
          {
            id: "…",
            fileName: "contacts.csv",
            status: "succeeded",
            rowCount: 120,
            primaryObject: { apiName: "contacts", name: "Contacts" },
          },
        ],
      },
    },
  },
  "POST /api/v1/import/jobs": {
    description:
      "Crée une tâche d'import en masse. Envoyez du JSON avec headers et rows, ou du multipart/form-data avec un champ file plus primaryObjectApiName. Abandonne les autres sessions brouillon pour l'acteur de la clé. Mêmes règles de validation et de doublons que Configuration → Import de données.",
    requestBodyExample: {
      fileName: "contacts.csv",
      headers: ["first_name", "last_name", "email"],
      rows: [{ first_name: "Ada", last_name: "Lovelace", email: "ada@example.com" }],
      primaryObjectApiName: "contacts",
      sourceType: "external_crm",
      duplicateMode: "update",
      primaryMappings: [
        { fileColumn: "first_name", fieldApiName: "first_name" },
        { fileColumn: "email", fieldApiName: "email" },
      ],
      embedded: {
        enabled: true,
        objectApiName: "companies",
        linkFieldApiName: "company",
        matchKeyColumn: "company_name",
        mappings: [{ fileColumn: "company_name", fieldApiName: "name" }],
      },
    },
    responseBodyExample: {
      data: {
        job: {
          id: "…",
          status: "draft",
          primaryObject: { apiName: "contacts", name: "Contacts" },
        },
      },
    },
  },
  "GET /api/v1/import/jobs/:jobId": {
    description:
      "Renvoie une tâche d'import avec sa configuration, le résultat de validation et le résumé final une fois terminée.",
    pathParams: [{ name: "jobId", description: "UUID de la tâche d'import." }],
  },
  "PATCH /api/v1/import/jobs/:jobId": {
    description:
      "Met à jour le type de source, l'objet principal, le mode de doublon, les mappages de colonnes ou la configuration d'objet embarqué.",
    pathParams: [{ name: "jobId", description: "UUID de la tâche d'import." }],
    requestBodyExample: {
      duplicateMode: "update",
      primaryMappings: [{ fileColumn: "email", fieldApiName: "email" }],
    },
  },
  "DELETE /api/v1/import/jobs/:jobId": {
    description:
      "Supprime une tâche d'import de l'historique. Impossible de supprimer une tâche en cours d'exécution.",
    pathParams: [{ name: "jobId", description: "UUID de la tâche d'import." }],
    responseBodyExample: { data: { deleted: true } },
  },
  "POST /api/v1/import/jobs/:jobId/validate": {
    description:
      "Exécute une simulation tout-ou-rien sur chaque ligne. En cas de succès, le statut de la tâche devient validated et elle peut être exécutée.",
    pathParams: [{ name: "jobId", description: "UUID de la tâche d'import." }],
  },
  "POST /api/v1/import/jobs/:jobId/run": {
    description:
      "Exécute une tâche d'import validée en arrière-plan. Renvoie 202 Accepted lorsque la plateforme prend en charge le travail différé ; sinon attend et renvoie la tâche terminée.",
    pathParams: [{ name: "jobId", description: "UUID de la tâche d'import." }],
    responseBodyExample: {
      data: { jobId: "…", status: "running" },
    },
  },
};

export function getApiDocsGuideSectionsFr(baseUrl: string): ApiDocsGuideSection[] {
  const apiBase = `${baseUrl.replace(/\/$/, "")}${API_V1_BASE_PATH}`;

  return [
    {
      id: "introduction",
      title: "Introduction",
      keywords: ["aperçu", "rest", "headless", "crm", "v1"],
      paragraphs: [
        "L'API REST OSTRATA permet aux systèmes externes de lire et d'écrire les données de l'espace de travail : objets personnalisés, champs et enregistrements. Elle reprend le même modèle de permissions que les membres de l'espace — chaque clé d'intégration est liée à un profil de permissions qui contrôle ce que la clé peut faire.",
        "L'API est versionnée sous /api/v1. Les changements incompatibles seront publiés sous un nouveau préfixe de version ; les ajouts non rupturistes restent sur v1.",
      ],
    },
    {
      id: "authentication",
      title: "Authentification",
      keywords: ["auth", "bearer", "clé api", "osk", "jeton", "en-tête"],
      paragraphs: [
        "Chaque requête doit inclure une clé API d'intégration de l'espace de travail dans l'en-tête Authorization. Les clés sont créées par un administrateur dans Configuration → API et ne sont affichées qu'une seule fois à la création.",
        "Les clés révoquées sont rejetées immédiatement. Les clés n'expirent pas automatiquement — faites une rotation en créant une nouvelle clé et en révoquant l'ancienne.",
      ],
      codeBlocks: [
        {
          label: "En-tête",
          language: "http",
          code: "Authorization: Bearer osk_YOUR_SECRET_KEY",
        },
      ],
      listItems: [
        "Les clés commencent par le préfixe osk_.",
        "Ne commitez jamais de clés dans le code source et ne les exposez pas dans des applications côté client.",
        "Attribuez le profil de permissions le plus restrictif qui satisfait l'intégration.",
      ],
    },
    {
      id: "getting-started",
      title: "Premiers pas",
      keywords: ["démarrage rapide", "curl", "première requête", "configuration"],
      paragraphs: [
        "Vous avez besoin d'une clé API créée par un administrateur de l'espace de travail. Si vous développez une intégration pour l'espace d'un client, demandez à son administrateur de créer un profil de permissions dédié (Configuration → Permissions) et une clé d'intégration (Configuration → API) avec ce profil.",
        "Remplacez l'URL de base ci-dessous par l'origine de votre déploiement OSTRATA (le même hôte que dans le navigateur).",
      ],
      codeBlocks: [
        {
          label: "Lister les contacts",
          language: "bash",
          code: `curl -s -H "Authorization: Bearer osk_YOUR_KEY" \\
  "${apiBase}/objects/contacts/records?limit=5"`,
        },
        {
          label: "Créer un contact",
          language: "bash",
          code: `curl -s -X POST \\
  -H "Authorization: Bearer osk_YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"name":"Jane Doe","fields":{"email":"jane@example.com"}}' \\
  "${apiBase}/objects/contacts/records"`,
        },
      ],
    },
    {
      id: "requests-and-responses",
      title: "Requêtes et réponses",
      keywords: ["json", "format", "erreurs", "data", "enveloppe"],
      paragraphs: [
        "Les corps de requête et de réponse sont en JSON. Utilisez Content-Type: application/json sur les requêtes POST et PATCH avec un corps.",
        "Les réponses réussies utilisent une enveloppe data. Les erreurs utilisent un objet error avec code et message.",
      ],
      codeBlocks: [
        {
          label: "Succès",
          language: "json",
          code: `{
  "data": { "record": { "id": "…", "name": "Jane Doe", "fields": {} } }
}`,
        },
        {
          label: "Erreur",
          language: "json",
          code: `{
  "error": {
    "code": "forbidden",
    "message": "This API key does not have permission for this action."
  }
}`,
        },
      ],
      listItems: [
        "unauthorized (401) — clé API manquante ou invalide",
        "forbidden (403) — clé valide mais action non autorisée par le profil",
        "not_found (404) — objet, champ ou enregistrement introuvable",
        "bad_request (400) — échec de validation",
        "conflict (409) — nom ou nom API en doublon",
      ],
    },
    {
      id: "permissions",
      title: "Permissions",
      keywords: ["profils", "rbac", "accès", "capacités"],
      paragraphs: [
        "L'autorisation est appliquée à partir du profil de permissions attaché à la clé API — et non de l'administrateur qui a créé la clé. Créez des profils restrictifs pour les intégrations (p. ex. « Zapier — sync contacts ») avec uniquement les droits objet, champ et enregistrement requis.",
        "Les réponses d'enregistrements omettent les valeurs de champs que le profil ne peut pas lire. Les requêtes de création et de mise à jour ignorent les champs que le profil ne peut pas modifier.",
      ],
      listItems: [
        "object.create / object.update / object.delete — modifications d'objets au niveau schéma",
        "field.create / field.update / field.delete — définitions de champs sur les objets",
        "Consultation / création / mise à jour / suppression d'enregistrements par objet — configurées dans la matrice du profil",
        "Lecture / modification par champ — surcharges optionnelles par objet",
      ],
    },
    {
      id: "objects-and-fields",
      title: "Objets et champs",
      keywords: ["schéma", "nom api", "objet personnalisé", "métadonnées"],
      paragraphs: [
        "Les objets sont adressés par apiName (p. ex. contacts, deals, projects). Les champs utilisent apiName au sein de leur objet parent.",
        "Les objets CRM standard sont fournis avec chaque espace de travail. Les objets personnalisés sont créés via l'API ou l'interface Configuration.",
      ],
    },
    {
      id: "records",
      title: "Enregistrements",
      keywords: ["données", "custom_data", "champs", "lignes"],
      paragraphs: [
        "Les enregistrements exposent un name plus un objet fields (correspond aux données personnalisées stockées). Les champs de recherche et d'adresse utilisent les mêmes conventions de clés que l'interface OSTRATA.",
        "Chaque enregistrement a aussi une timeline de notes (enfant de l'enregistrement, pas un champ de schéma). Liste / création / suppression sous /records/:recordId/notes. La lecture suit la consultation parent ; création et suppression suivent la mise à jour parent.",
        "La liste des enregistrements prend en charge limit (1–100), offset (0–10 000) et q pour la recherche textuelle. Les réponses incluent count, offset, limit et hasMore pour la pagination.",
        "Pour les migrations volumineuses, utilisez les tâches d'import en masse sous /import/jobs plutôt que de créer les enregistrements un par un.",
      ],
    },
    {
      id: "bulk-import",
      title: "Import en masse",
      keywords: ["import", "masse", "csv", "migration", "tâches", "validate"],
      paragraphs: [
        "L'import en masse reprend Configuration → Import de données : créez une tâche, mappez les colonnes, validez chaque ligne, puis exécutez. Nécessite un profil de permissions administrateur sur la clé API.",
        "Les mêmes limites s'appliquent : fichiers de 10 Mo, 10 000 lignes de données, un objet principal par tâche, un objet lié embarqué optionnel. La validation est tout-ou-rien — pas d'écritures partielles.",
        "Flux : POST /import/jobs → PATCH mappages (optionnel) → POST …/validate → POST …/run. Les tâches s'exécutent en arrière-plan ; interrogez GET …/jobs/:jobId pour le statut.",
      ],
      codeBlocks: [
        {
          label: "Créer et valider",
          language: "bash",
          code: `curl -s -X POST \\
  -H "Authorization: Bearer osk_YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"fileName":"contacts.csv","headers":["email"],"rows":[{"email":"ada@example.com","first_name":"Ada","last_name":"Lovelace"}],"primaryObjectApiName":"contacts","duplicateMode":"update"}' \\
  "${apiBase}/import/jobs"

curl -s -X POST \\
  -H "Authorization: Bearer osk_YOUR_KEY" \\
  "${apiBase}/import/jobs/JOB_ID/validate"`,
        },
        {
          label: "Exécuter l'import",
          language: "bash",
          code: `curl -s -X POST \\
  -H "Authorization: Bearer osk_YOUR_KEY" \\
  "${apiBase}/import/jobs/JOB_ID/run"`,
        },
      ],
      listItems: [
        "Corps JSON — fournissez headers et rows directement (max. 10 000 lignes)",
        "Multipart — téléversez un CSV ou Excel (.csv, .xlsx, .xls) avec le champ de formulaire primaryObjectApiName",
        "Objets standard et personnalisés — primaryObjectApiName correspond aux noms API des objets",
        "embedded — créez/mettez à jour des enregistrements liés depuis les mêmes lignes et liez via un champ de recherche",
        "duplicateMode — create, skip ou update (Contacts correspond par e-mail/téléphone ; les objets basés sur le nom correspondent par nom normalisé)",
        "Les champs auto-numérotés sont générés par le système ; les totaux de devis calculés ne peuvent pas être importés",
        "Les événements se synchronisent avec Google Calendar lorsque l'acteur de la clé API a un calendrier connecté",
      ],
    },
  ];
}

export function getApiDocsGuideSectionsForLocale(
  baseUrl: string,
  locale: AppLocale,
): ApiDocsGuideSection[] {
  return locale === "fr" ? getApiDocsGuideSectionsFr(baseUrl) : getApiDocsGuideSections(baseUrl);
}

export function getDocumentedEndpointsForLocale(locale: AppLocale): ApiDocsEndpointDoc[] {
  return locale === "fr"
    ? buildDocumentedEndpoints(ENDPOINT_DOCS_FR)
    : getDocumentedEndpoints();
}

export function buildApiDocsNavForLocale(locale: AppLocale): ApiDocsNavGroup[] {
  const guideTitle = API_DOCS_NAV_GUIDE_TITLE;
  const groupTitleForPath = locale === "fr" ? endpointGroupTitleFr : endpointGroupTitle;
  const mcpGuideTitle = locale === "fr" ? API_DOCS_NAV_MCP_TITLE_FR : API_DOCS_NAV_MCP_TITLE;

  return buildApiDocsNavFromParts(
    getApiDocsGuideSectionsForLocale("https://YOUR_APP", locale),
    getDocumentedEndpointsForLocale(locale),
    guideTitle,
    groupTitleForPath,
    getMcpDocsGuideSectionsForLocale("https://YOUR_APP", locale),
    mcpGuideTitle,
  );
}
