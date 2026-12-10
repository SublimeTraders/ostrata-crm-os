import { USERS_OBJECT_API_NAME } from "@/lib/workspace/users-schema";

/** True when schema is the workspace Users object. */
export function isUsersSchema(schema: {
  apiName?: string | null;
  name?: string | null;
}): boolean {
  const apiName = schema.apiName?.trim().toLowerCase();
  if (apiName === USERS_OBJECT_API_NAME) return true;
  const name = schema.name?.trim().toLowerCase();
  return name === USERS_OBJECT_API_NAME || name === "users";
}

export function usersSchemaIds(
  schemas: Array<{ id: string; apiName?: string | null; name?: string | null }>,
): Set<string> {
  return new Set(schemas.filter((schema) => isUsersSchema(schema)).map((s) => s.id));
}

/** Strip Users from Standard views / Operations object lists (lookup target only). */
export function withoutUsersFromBootstrap<
  T extends {
    views?: Array<{ id: string; schemaId: string }>;
    schemas: Array<{ id: string; apiName?: string | null; name?: string | null }>;
    sidebarItems?: Array<{ viewId: string }>;
  },
>(bootstrap: T): T {
  const hideSchemaIds = usersSchemaIds(bootstrap.schemas);
  const hideViewIds = new Set(
    (bootstrap.views ?? [])
      .filter((view) => hideSchemaIds.has(view.schemaId))
      .map((view) => view.id),
  );
  return {
    ...bootstrap,
    views: bootstrap.views
      ? bootstrap.views.filter((view) => !hideViewIds.has(view.id))
      : bootstrap.views,
    schemas: bootstrap.schemas.filter((schema) => !hideSchemaIds.has(schema.id)),
    sidebarItems: bootstrap.sidebarItems
      ? bootstrap.sidebarItems.filter((item) => !hideViewIds.has(item.viewId))
      : bootstrap.sidebarItems,
  };
}
