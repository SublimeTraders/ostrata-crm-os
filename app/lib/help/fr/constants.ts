import { getStaticLocalizedPath } from "@/lib/i18n/marketing-slugs";

export const HELP_PUBLIC_PATH_FR = getStaticLocalizedPath("help", "fr");

/** Markdown link line for Pilot chat (French). */
export function helpDocumentationLinkMarkdownFr(): string {
  return `**Documentation complète :** [Centre d'aide](${HELP_PUBLIC_PATH_FR})`;
}
