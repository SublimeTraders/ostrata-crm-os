import type { WorkspaceRole } from "@/lib/workspace/membership";

/** System permission profile ids (see migration seed). */
export const SYSTEM_PERMISSION_PROFILE_IDS = {
  WORKSPACE_ADMIN: "00000000-0000-4000-a000-000000000001",
  STANDARD_USER: "00000000-0000-4000-a000-000000000002",
  GUEST: "00000000-0000-4000-a000-000000000003",
} as const;

export const SYSTEM_PERMISSION_PROFILE_API_NAMES = {
  WORKSPACE_ADMIN: "workspace_admin",
  STANDARD_USER: "standard_user",
  GUEST: "guest",
} as const;

export type PermissionProfileRow = {
  id: string;
  organizationId: string | null;
  apiName: string;
  name: string;
  description: string | null;
  isSystem: boolean;
};

export type ObjectPermission = {
  view?: boolean;
  create?: boolean;
  update?: boolean;
  delete?: boolean;
};

export type FieldPermission = {
  read?: boolean;
  edit?: boolean;
};

/** CRED flags for the Dashboards feature (separate from object/record matrix). */
export type DashboardFeaturePermission = {
  create?: boolean;
  read?: boolean;
  edit?: boolean;
  delete?: boolean;
};

export type FeaturePermissions = {
  dashboard?: DashboardFeaturePermission;
};

export type PermissionCapabilities = {
  setup?: { access?: boolean };
  object?: { create?: boolean; update?: boolean; delete?: boolean };
  field?: { create?: boolean; update?: boolean; delete?: boolean };
  /**
   * Global record defaults. `view` is a first-class flag; when undefined
   * (legacy profiles), visibility falls back to create||update||delete.
   */
  record?: { view?: boolean; create?: boolean; update?: boolean; delete?: boolean };
  /** Product features gated outside the object/field matrix (e.g. Dashboards). */
  features?: FeaturePermissions;
  objects?: Record<string, ObjectPermission>;
  fields?: Record<string, Record<string, FieldPermission>>;
};

export type DashboardFeatureAction = keyof DashboardFeaturePermission;

export const FULL_DASHBOARD_FEATURE_PERMISSION: DashboardFeaturePermission = {
  create: true,
  read: true,
  edit: true,
  delete: true,
};

export const NO_DASHBOARD_FEATURE_PERMISSION: DashboardFeaturePermission = {
  create: false,
  read: false,
  edit: false,
  delete: false,
};

export const FULL_PERMISSION_CAPABILITIES: PermissionCapabilities = {
  setup: { access: true },
  object: { create: true, update: true, delete: true },
  field: { create: true, update: true, delete: true },
  record: { view: true, create: true, update: true, delete: true },
  features: { dashboard: { ...FULL_DASHBOARD_FEATURE_PERMISSION } },
};

export const DEFAULT_MEMBER_CAPABILITIES: PermissionCapabilities = {
  setup: { access: false },
  object: { create: false, update: false, delete: false },
  field: { create: false, update: false, delete: false },
  record: { view: true, create: true, update: true, delete: true },
  features: { dashboard: { ...FULL_DASHBOARD_FEATURE_PERMISSION } },
};

/** Fail-closed capabilities for when the permission lookup itself fails. */
export const NO_ACCESS_CAPABILITIES: PermissionCapabilities = {
  setup: { access: false },
  object: { create: false, update: false, delete: false },
  field: { create: false, update: false, delete: false },
  record: { view: false, create: false, update: false, delete: false },
  features: { dashboard: { ...NO_DASHBOARD_FEATURE_PERMISSION } },
};

/** Seeded standard_user template defaults (all objects/fields allowed until tightened). */
export const STANDARD_USER_TEMPLATE_CAPABILITIES: PermissionCapabilities = {
  setup: { access: false },
  object: { create: false, update: false, delete: false },
  field: { create: false, update: false, delete: false },
  record: { view: true, create: true, update: true, delete: true },
  features: { dashboard: { ...FULL_DASHBOARD_FEATURE_PERMISSION } },
};

/** Guest preset: read-only records; no dashboards; app also caps lists at 25 and hides custom objects. */
export const GUEST_PERMISSION_CAPABILITIES: PermissionCapabilities = {
  setup: { access: false },
  object: { create: false, update: false, delete: false },
  field: { create: false, update: false, delete: false },
  record: { view: true, create: false, update: false, delete: false },
  features: { dashboard: { ...NO_DASHBOARD_FEATURE_PERMISSION } },
};

function readBoolSection(
  section: unknown,
  keys: string[],
): Record<string, boolean> | undefined {
  if (!section || typeof section !== "object") {
    return undefined;
  }
  const raw = section as Record<string, unknown>;
  const out: Record<string, boolean> = {};
  for (const key of keys) {
    if (typeof raw[key] === "boolean") {
      out[key] = raw[key];
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function parseObjectPermission(value: unknown): ObjectPermission | undefined {
  const section = readBoolSection(value, ["view", "create", "update", "delete"]);
  return section as ObjectPermission | undefined;
}

function parseFieldPermission(value: unknown): FieldPermission | undefined {
  const section = readBoolSection(value, ["read", "edit"]);
  return section as FieldPermission | undefined;
}

function parseObjectsMap(value: unknown): Record<string, ObjectPermission> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  const raw = value as Record<string, unknown>;
  const out: Record<string, ObjectPermission> = {};
  for (const [schemaId, perm] of Object.entries(raw)) {
    const parsed = parseObjectPermission(perm);
    if (parsed) {
      out[schemaId] = parsed;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function parseFieldsMap(
  value: unknown,
): Record<string, Record<string, FieldPermission>> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  const raw = value as Record<string, unknown>;
  const out: Record<string, Record<string, FieldPermission>> = {};
  for (const [schemaId, fields] of Object.entries(raw)) {
    if (!fields || typeof fields !== "object" || Array.isArray(fields)) {
      continue;
    }
    const fieldMap: Record<string, FieldPermission> = {};
    for (const [apiName, perm] of Object.entries(fields as Record<string, unknown>)) {
      const parsed = parseFieldPermission(perm);
      if (parsed) {
        fieldMap[apiName] = parsed;
      }
    }
    if (Object.keys(fieldMap).length > 0) {
      out[schemaId] = fieldMap;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function parseDashboardFeaturePermission(
  value: unknown,
): DashboardFeaturePermission | undefined {
  return readBoolSection(value, ["create", "read", "edit", "delete"]) as
    | DashboardFeaturePermission
    | undefined;
}

function parseFeaturePermissions(value: unknown): FeaturePermissions | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  const raw = value as Record<string, unknown>;
  const dashboard = parseDashboardFeaturePermission(raw.dashboard);
  if (!dashboard) {
    return undefined;
  }
  return { dashboard };
}

/**
 * Legacy profiles omit `features.dashboard` entirely — treat that as full CRED.
 * When the section is present, each action is allowed unless explicitly false.
 */
export function canAccessDashboardFeature(
  capabilities: PermissionCapabilities,
  action: DashboardFeatureAction,
): boolean {
  const dashboard = capabilities.features?.dashboard;
  if (!dashboard) {
    return true;
  }
  return dashboard[action] !== false;
}

export function parsePermissionCapabilities(value: unknown): PermissionCapabilities {
  if (!value || typeof value !== "object") {
    return { ...DEFAULT_MEMBER_CAPABILITIES };
  }

  const raw = value as Record<string, unknown>;
  const readSection = (key: string, keys: string[]) => {
    const section = raw[key];
    return readBoolSection(section, keys);
  };

  return {
    setup: readSection("setup", ["access"]) as PermissionCapabilities["setup"],
    object: readSection("object", ["create", "update", "delete"]),
    field: readSection("field", ["create", "update", "delete"]),
    record: readSection("record", ["view", "create", "update", "delete"]),
    features: parseFeaturePermissions(raw.features),
    objects: parseObjectsMap(raw.objects),
    fields: parseFieldsMap(raw.fields),
  };
}

export function serializePermissionCapabilities(
  capabilities: PermissionCapabilities,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};

  if (capabilities.setup) {
    out.setup = { ...capabilities.setup };
  }
  if (capabilities.object) {
    out.object = { ...capabilities.object };
  }
  if (capabilities.field) {
    out.field = { ...capabilities.field };
  }
  if (capabilities.record) {
    out.record = { ...capabilities.record };
  }
  if (capabilities.features?.dashboard) {
    out.features = {
      dashboard: { ...capabilities.features.dashboard },
    };
  }
  if (capabilities.objects && Object.keys(capabilities.objects).length > 0) {
    out.objects = capabilities.objects;
  }
  if (capabilities.fields && Object.keys(capabilities.fields).length > 0) {
    out.fields = capabilities.fields;
  }

  return out;
}

export function isWorkspaceAdminProfile(
  profile: Pick<PermissionProfileRow, "apiName" | "id">,
): boolean {
  return (
    profile.id === SYSTEM_PERMISSION_PROFILE_IDS.WORKSPACE_ADMIN ||
    profile.apiName === SYSTEM_PERMISSION_PROFILE_API_NAMES.WORKSPACE_ADMIN
  );
}

export function isStandardUserProfile(
  profile: Pick<PermissionProfileRow, "apiName" | "id">,
): boolean {
  return (
    profile.id === SYSTEM_PERMISSION_PROFILE_IDS.STANDARD_USER ||
    profile.apiName === SYSTEM_PERMISSION_PROFILE_API_NAMES.STANDARD_USER
  );
}

export function isGuestProfile(
  profile: Pick<PermissionProfileRow, "apiName" | "id">,
): boolean {
  return (
    profile.id === SYSTEM_PERMISSION_PROFILE_IDS.GUEST ||
    profile.apiName === SYSTEM_PERMISSION_PROFILE_API_NAMES.GUEST
  );
}

/** Workspace admins cannot edit these — seats/guest gates would be bypassable otherwise. */
export function isPermissionProfileLocked(
  profile: Pick<PermissionProfileRow, "apiName" | "id">,
): boolean {
  return isWorkspaceAdminProfile(profile) || isGuestProfile(profile);
}

/** Maps profile → membership role; owner is preserved. */
export function roleForPermissionProfile(
  profileApiName: string,
  currentRole: WorkspaceRole,
): WorkspaceRole {
  if (currentRole === "owner") {
    return "owner";
  }
  if (profileApiName === SYSTEM_PERMISSION_PROFILE_API_NAMES.GUEST) {
    return "guest";
  }
  if (profileApiName === SYSTEM_PERMISSION_PROFILE_API_NAMES.WORKSPACE_ADMIN) {
    return "admin";
  }
  return "member";
}

export function parsePermissionProfileRow(row: {
  id: string;
  organization_id: string | null;
  api_name: string;
  name: string;
  description: string | null;
  is_system: boolean;
  permissions?: unknown;
}): PermissionProfileRow {
  return {
    id: row.id,
    organizationId: row.organization_id,
    apiName: row.api_name,
    name: row.name,
    description: row.description,
    isSystem: row.is_system,
  };
}

export function parsePermissionProfileWithCapabilities(row: {
  id: string;
  organization_id: string | null;
  api_name: string;
  name: string;
  description: string | null;
  is_system: boolean;
  permissions?: unknown;
}): PermissionProfileRow & { permissions: PermissionCapabilities } {
  return {
    ...parsePermissionProfileRow(row),
    permissions: parsePermissionCapabilities(row.permissions),
  };
}
