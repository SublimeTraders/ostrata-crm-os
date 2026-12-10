/** Fields removed from the Contacts object (replaced or belong on other objects). */
export const CONTACTS_REMOVED_FIELD_API_NAMES = ["stage", "notes", "name"] as const;

export const CONTACTS_OBJECT_NAME = "Contacts";

/** Contacts treat email as a unique identifier within a workspace. */
export const CONTACT_EMAIL_FIELD_API = "email" as const;

export const CONTACT_SOURCE_FIELD_API = "contact_source" as const;

export const COMPANIES_SIREN_FIELD_API = "siren" as const;
