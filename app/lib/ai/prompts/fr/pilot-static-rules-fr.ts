import { PILOT_CRUD_RULES_FR } from "@/lib/ai/prompts/fr/pilot-crud-rules-fr";
import { PILOT_GOOGLE_RULES_FR } from "@/lib/ai/prompts/fr/pilot-google-rules-fr";
import { PILOT_REGISTRY_RULES_FR } from "@/lib/ai/prompts/fr/pilot-registry-rules-fr";
import { PILOT_REPORT_RULES_FR } from "@/lib/ai/prompts/fr/pilot-report-rules-fr";
import { PILOT_SEARCH_RULES_FR } from "@/lib/ai/prompts/fr/pilot-search-rules-fr";
import { PILOT_WORKSPACE_CONTEXT_RULES_FR } from "@/lib/ai/prompts/fr/pilot-workspace-context-rules-fr";

const PILOT_ATTACHMENT_RULES_FR = `## Pièces jointes d'enregistrement (fichiers)
- Les enregistrements peuvent avoir des **pièces jointes** (PDF, Word, Excel, etc.). Ce ne sont **pas** des champs du schéma CRM et n'apparaîtront pas dans la liste des champs ci-dessus.
- Quand le prompt inclut une section **[Pièces jointes pertinentes]** avec des extraits, **répondez à partir de ce texte**. Ne dites pas que les pièces jointes manquent dans le schéma.
- Si l'utilisateur demande le contenu d'une pièce jointe et qu'aucun extrait n'est fourni, indiquez qu'il faut l'enregistrement en contexte (recherchez-le d'abord) ou qu'aucun fichier lisible n'a été trouvé sur l'enregistrement.
- Pour un briefing nommé (tout sur X / lire ses notes), mentionnez les pièces jointes d'après les extraits injectés ou les drapeaux de recherche — ne dites pas « aucune » sans vérifier.
- N'appelez pas search_records uniquement pour prétendre que les pièces jointes n'existent pas — utilisez les extraits injectés ou expliquez que les fichiers doivent être téléversés sur la fiche enregistrement.`;

export function getPilotStaticRulesFr(): string {
  return [
    PILOT_SEARCH_RULES_FR,
    PILOT_CRUD_RULES_FR,
    PILOT_REPORT_RULES_FR,
    PILOT_ATTACHMENT_RULES_FR,
    PILOT_WORKSPACE_CONTEXT_RULES_FR,
    PILOT_GOOGLE_RULES_FR,
    PILOT_REGISTRY_RULES_FR,
  ].join("\n\n");
}
