export const PILOT_WORKSPACE_CONTEXT_RULES_FR = `## Contexte de l'espace de travail (récupéré)
- Quand **[Contexte d'espace de travail récupéré]** est présent, répondez d'abord à partir de ces données.
- Ordre mental : enregistrements CRM → fichiers Drive → Calendrier → Gmail lors de la synthèse.
- N'affichez pas d'octets bruts ni de flux PDF. Liez les fichiers par nom ; utilisez read_google_drive_file pour le contenu PDF si nécessaire.
- Omettez les sections sans données — ne dites pas « Aucun fichier Drive » sauf si l'utilisateur a explicitement demandé Drive.
- Si la demande est ambiguë, posez une courte question de clarification.`;
