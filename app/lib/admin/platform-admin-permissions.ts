export const PLATFORM_ADMIN_PERMISSION_KEYS = [
  "organizations",
  "accounts",
  "pricing",
  "discountCodes",
  "feedback",
  "seo",
  "blog",
  "aiPrompts",
  "communications",
  "admins",
  "aiCredits",
] as const;

export type PlatformAdminPermissionKey = (typeof PLATFORM_ADMIN_PERMISSION_KEYS)[number];

export type PlatformAdminPermissions = Record<PlatformAdminPermissionKey, boolean>;

export const FULL_PLATFORM_ADMIN_PERMISSIONS: PlatformAdminPermissions = {
  organizations: true,
  accounts: true,
  pricing: true,
  discountCodes: true,
  feedback: true,
  seo: true,
  blog: true,
  aiPrompts: true,
  communications: true,
  admins: true,
  aiCredits: true,
};

export const NO_PLATFORM_ADMIN_PERMISSIONS: PlatformAdminPermissions = {
  organizations: false,
  accounts: false,
  pricing: false,
  discountCodes: false,
  feedback: false,
  seo: false,
  blog: false,
  aiPrompts: false,
  communications: false,
  admins: false,
  aiCredits: false,
};

const PERMISSION_KEY_SET = new Set<string>(PLATFORM_ADMIN_PERMISSION_KEYS);

function readBool(value: unknown): boolean {
  return value === true;
}

export function parsePlatformAdminPermissions(
  value: unknown,
): PlatformAdminPermissions {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ...NO_PLATFORM_ADMIN_PERMISSIONS };
  }

  const record = value as Record<string, unknown>;
  const parsed = { ...NO_PLATFORM_ADMIN_PERMISSIONS };

  for (const key of PLATFORM_ADMIN_PERMISSION_KEYS) {
    if (key in record) {
      parsed[key] = readBool(record[key]);
    }
  }

  // Legacy: Pricing lived under Accounts before it was a separate page permission.
  if (!("pricing" in record) && record.accounts === true) {
    parsed.pricing = true;
  }

  // Legacy: discountCodes added later — grant when stored perms already equal prior full access.
  if (!("discountCodes" in record)) {
    const priorKeys = PLATFORM_ADMIN_PERMISSION_KEYS.filter(
      (k) => k !== "discountCodes" && k !== "blog" && k !== "aiCredits",
    );
    if (priorKeys.every((k) => parsed[k] === true)) {
      parsed.discountCodes = true;
    }
  }

  // Legacy: blog added later — grant when stored perms already equal prior full access.
  if (!("blog" in record)) {
    const priorKeys = PLATFORM_ADMIN_PERMISSION_KEYS.filter(
      (k) => k !== "blog" && k !== "aiCredits",
    );
    if (priorKeys.every((k) => parsed[k] === true)) {
      parsed.blog = true;
    }
  }

  // Special: AI credit balance edits. Full-access admins inherit it; limited
  // admins do not, even if they can open Organizations.
  if (!("aiCredits" in record)) {
    const priorKeys = PLATFORM_ADMIN_PERMISSION_KEYS.filter((k) => k !== "aiCredits");
    if (priorKeys.every((k) => parsed[k] === true)) {
      parsed.aiCredits = true;
    }
  }

  return parsed;
}

export function hasPlatformAdminPermission(
  permissions: PlatformAdminPermissions,
  key: PlatformAdminPermissionKey,
): boolean {
  return permissions[key] === true;
}

export function hasAllPlatformAdminPermissions(
  permissions: PlatformAdminPermissions,
): boolean {
  return PLATFORM_ADMIN_PERMISSION_KEYS.every((key) => permissions[key] === true);
}

export function hasAnyPlatformAdminPermission(
  permissions: PlatformAdminPermissions,
): boolean {
  return PLATFORM_ADMIN_PERMISSION_KEYS.some((key) => permissions[key] === true);
}

export function canManagePlatformAdmins(permissions: PlatformAdminPermissions): boolean {
  return permissions.admins === true;
}

export function sanitizeGrantedPlatformAdminPermissions(
  requested: PlatformAdminPermissions,
  grantor: PlatformAdminPermissions,
): PlatformAdminPermissions {
  const sanitized = { ...NO_PLATFORM_ADMIN_PERMISSIONS };

  for (const key of PLATFORM_ADMIN_PERMISSION_KEYS) {
    sanitized[key] = requested[key] === true && grantor[key] === true;
  }

  return sanitized;
}

export function isPlatformAdminPermissionKey(value: string): value is PlatformAdminPermissionKey {
  return PERMISSION_KEY_SET.has(value);
}

export function firstAllowedPlatformAdminPath(
  permissions: PlatformAdminPermissions,
):
  | "/admin/organizations"
  | "/admin/accounts"
  | "/admin/billing"
  | "/admin/discount-codes"
  | "/admin/feedback"
  | "/admin/seo"
  | "/admin/blog"
  | "/admin/ai-prompts"
  | "/admin/communications"
  | "/admin/admins"
  | null {
  if (permissions.organizations) return "/admin/organizations";
  if (permissions.accounts) return "/admin/accounts";
  if (permissions.pricing) return "/admin/billing";
  if (permissions.discountCodes) return "/admin/discount-codes";
  if (permissions.feedback) return "/admin/feedback";
  if (permissions.seo) return "/admin/seo";
  if (permissions.blog) return "/admin/blog";
  if (permissions.aiPrompts) return "/admin/ai-prompts";
  if (permissions.communications) return "/admin/communications";
  if (permissions.admins) return "/admin/admins";
  return null;
}

export function summarizePlatformAdminPermissions(
  permissions: PlatformAdminPermissions,
): string {
  if (hasAllPlatformAdminPermissions(permissions)) {
    return "Full access";
  }

  const labels: Record<PlatformAdminPermissionKey, string> = {
    organizations: "Organizations",
    accounts: "Accounts",
    pricing: "Pricing",
    discountCodes: "Discount codes",
    feedback: "Feedback",
    seo: "SEO",
    blog: "Blog",
    aiPrompts: "AI prompts",
    communications: "Communications",
    admins: "Admins",
    aiCredits: "AI credit balances",
  };

  const enabled = PLATFORM_ADMIN_PERMISSION_KEYS.filter((key) => permissions[key])
    .map((key) => labels[key]);

  return enabled.length > 0 ? enabled.join(", ") : "No access";
}
