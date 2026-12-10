const REGISTRY_ENRICH =
  /\b(enrich(?:ir|is(?:e|ez)?)?|compl[eé]ter?|mise[s]? à jour registre|registry enrich|fill from registry|siren|siret)\b/i;

const REGISTRY_SEARCH =
  /\b(recherche(?:r)? registre|search registry|trouver?(?: une)? soci[eé]t[eé]|lookup company|recherche entreprises)\b/i;

const REGISTRY_DIRIGEANTS =
  /\b(dirigeant(?:s)?|officer(?:s)?|qui dirige|management|g[eé]rant|pr[eé]sident|board member)\b/i;

const REGISTRY_BODACC =
  /\b(bodacc|annonces? commerciales?|publication l[eé]gale|legal notice)\b/i;

const REGISTRY_APPROVE =
  /\b(appliquer?|approve|accept(?:er)?|valider?).{0,40}(?:registre|registry|mises? à jour|changes?|bodacc)/i;

const REGISTRY_DISMISS =
  /\b(ignorer?|dismiss|reject(?:er)?|refuser?).{0,40}(?:registre|registry|mises? à jour|changes?|bodacc)/i;

export type RegistryPilotIntents = {
  enrich: boolean;
  search: boolean;
  dirigeants: boolean;
  bodacc: boolean;
  approve: boolean;
  dismiss: boolean;
};

export function resolveRegistryPilotIntents(text: string): RegistryPilotIntents {
  const trimmed = text.trim();
  return {
    enrich: REGISTRY_ENRICH.test(trimmed),
    search: REGISTRY_SEARCH.test(trimmed),
    dirigeants: REGISTRY_DIRIGEANTS.test(trimmed),
    bodacc: REGISTRY_BODACC.test(trimmed),
    approve: REGISTRY_APPROVE.test(trimmed),
    dismiss: REGISTRY_DISMISS.test(trimmed),
  };
}

export function isRegistryPilotIntent(text: string): boolean {
  const intents = resolveRegistryPilotIntents(text);
  return (
    intents.enrich ||
    intents.search ||
    intents.dirigeants ||
    intents.bodacc ||
    intents.approve ||
    intents.dismiss
  );
}
