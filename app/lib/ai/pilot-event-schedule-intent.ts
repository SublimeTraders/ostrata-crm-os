function normalize(text: string): string {
  return text
    .trim()
    .replace(/[.!?]+$/g, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

const SCHEDULE_VERB =
  /\b(set|schedule|book|arrange|plan|organize|organise|setup|set up|line up|fix|cree|crée|creer|créer|planifier|organiser|réserver|reserver|fixer|ajouter)\b/;

const CALL_MEETING =
  /\b(call|meeting|meetings|meet|appointment|appointments|catch[- ]?up|sync|demo|session|réunion|réunions|reunion|rendez[- ]?vous|rdv|événement|evenement)\b/;

const TIME_HINT =
  /\b(today|tomorrow|yesterday|demain|aujourd'hui|hier|monday|tuesday|wednesday|thursday|friday|saturday|sunday|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|next week|this week|\d{1,2}\s*(?:am|pm|h)|\d{1,2}:\d{2}|\d{1,2}h\d{0,2})\b/;

/** User wants to create an Events / calendar meeting (not Gmail, not generic CRM update). */
export function isEventScheduleIntent(text: string): boolean {
  const n = normalize(text);
  if (!n) {
    return false;
  }

  if (SCHEDULE_VERB.test(n) && CALL_MEETING.test(n)) {
    return true;
  }

  if (SCHEDULE_VERB.test(n) && /\b(?:with|avec)\b/.test(n) && TIME_HINT.test(n)) {
    return true;
  }

  if (CALL_MEETING.test(n) && /\b(?:with|avec)\b/.test(n) && TIME_HINT.test(n)) {
    return true;
  }

  if (/\bhave a\b/.test(n) && CALL_MEETING.test(n) && TIME_HINT.test(n)) {
    return true;
  }

  return false;
}

export function isExplicitGmailIntent(text: string): boolean {
  const n = normalize(text);
  return /\b(gmail|inbox|e-mail|email|mail|messages?)\b/.test(n);
}
