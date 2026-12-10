/** Common INSEE `nature_juridique` codes → French legal form labels. */
export const LEGAL_FORM_LABELS: Readonly<Record<string, string>> = {
  "1000": "Entrepreneur individuel",
  "2110": "Indivision entre personnes physiques",
  "5202": "Société en nom collectif",
  "5306": "Société en commandite simple",
  "5308": "Société en commandite par actions",
  "5410": "SARL nationale",
  "5485": "Société d'exercice libéral à responsabilité limitée",
  "5498": "EURL",
  "5499": "SARL",
  "5510": "SA nationale à conseil d'administration",
  "5599": "SA à conseil d'administration",
  "5610": "SA nationale à directoire",
  "5699": "SA à directoire",
  "5710": "SAS",
  "5720": "SASU",
  "5785": "Société d'exercice libéral par actions simplifiée",
  "5800": "Société européenne",
  "6210": "Groupement européen d'intérêt économique (GEIE)",
  "6220": "Groupement d'intérêt économique (GIE)",
  "6317": "Société coopérative agricole",
  "6532": "Société civile immobilière (SCI)",
  "6539": "Société civile professionnelle",
  "6540": "SCI",
  "6599": "Autre société civile",
  "9220": "Association loi 1901 ou assimilée",
  "9221": "Association déclarée d'Alsace-Moselle",
  "9222": "Association déclarée d'insertion par l'économique",
  "9223": "Association intermédiaire",
  "9224": "Association d'avocats à responsabilité professionnelle individuelle",
  "9230": "Association déclarée, reconnue d'utilité publique",
  "9240": "Congrégation",
  "9260": "Association de droit local (Bas-Rhin, Haut-Rhin et Moselle)",
  "9300": "Fondation",
};

/** Resolve a `nature_juridique` code to a French label, or return the code unchanged. */
export function legalFormLabelFromCode(code: string | null | undefined): string | null {
  const normalized = code?.trim();
  if (!normalized) return null;
  return LEGAL_FORM_LABELS[normalized] ?? normalized;
}
