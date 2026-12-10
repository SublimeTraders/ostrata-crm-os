import type { AppLocale } from "@/i18n/config";

import {
  SYSTEM_PERMISSION_PROFILE_API_NAMES,
  SYSTEM_PERMISSION_PROFILE_IDS,
  type PermissionProfileRow,
} from "@/lib/workspace/permission-profiles";

type ProfileLike = Pick<PermissionProfileRow, "id" | "apiName" | "name" | "description">;

type SystemProfileCopy = {
  name: string;
  description: string;
};

const SYSTEM_PROFILE_FR: Record<string, SystemProfileCopy> = {
  [SYSTEM_PERMISSION_PROFILE_IDS.WORKSPACE_ADMIN]: {
    name: "Administrateur d'espace",
    description:
      "Accès complet à la configuration : créer, modifier et supprimer des objets et des champs.",
  },
  [SYSTEM_PERMISSION_PROFILE_IDS.STANDARD_USER]: {
    name: "Utilisateur standard",
    description:
      "Utiliser les objets et enregistrements ; ne peut pas créer ni supprimer des objets ou des champs.",
  },
  [SYSTEM_PERMISSION_PROFILE_API_NAMES.WORKSPACE_ADMIN]: {
    name: "Administrateur d'espace",
    description:
      "Accès complet à la configuration : créer, modifier et supprimer des objets et des champs.",
  },
  [SYSTEM_PERMISSION_PROFILE_API_NAMES.STANDARD_USER]: {
    name: "Utilisateur standard",
    description:
      "Utiliser les objets et enregistrements ; ne peut pas créer ni supprimer des objets ou des champs.",
  },
};

export function localizePermissionProfileDisplay(
  profile: ProfileLike,
  locale: AppLocale,
): { name: string; description: string | null } {
  if (locale !== "fr") {
    return { name: profile.name, description: profile.description };
  }

  const localized =
    SYSTEM_PROFILE_FR[profile.id] ?? SYSTEM_PROFILE_FR[profile.apiName] ?? null;
  if (!localized) {
    return { name: profile.name, description: profile.description };
  }

  return {
    name: localized.name,
    description: localized.description,
  };
}

const KNOWN_PROFILE_NAMES_EN_TO_FR: Record<string, string> = {
  "Workspace admin": SYSTEM_PROFILE_FR[SYSTEM_PERMISSION_PROFILE_IDS.WORKSPACE_ADMIN]!.name,
  "Standard user": SYSTEM_PROFILE_FR[SYSTEM_PERMISSION_PROFILE_IDS.STANDARD_USER]!.name,
};

export function localizeKnownPermissionProfileName(name: string, locale: AppLocale): string {
  if (locale !== "fr") return name;
  return KNOWN_PROFILE_NAMES_EN_TO_FR[name] ?? name;
}
