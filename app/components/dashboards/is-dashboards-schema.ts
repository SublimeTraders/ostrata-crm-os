import { DASHBOARDS_OBJECT_API_NAME } from "@/lib/dashboards/types";

/** True when schema is the workspace Dashboards object. */
export function isDashboardsSchema(schema: {
  apiName?: string;
  name?: string;
}): boolean {
  const apiName = schema.apiName?.trim().toLowerCase();
  if (apiName === DASHBOARDS_OBJECT_API_NAME) return true;
  const name = schema.name?.trim().toLowerCase();
  return name === DASHBOARDS_OBJECT_API_NAME;
}

/** Schema ids for the workspace Dashboards object. */
export function dashboardsSchemaIds(
  schemas: Array<{ id: string; apiName?: string; name?: string }>,
): Set<string> {
  return new Set(schemas.filter((schema) => isDashboardsSchema(schema)).map((s) => s.id));
}

/** View ids whose primary schema is Dashboards. */
export function dashboardsViewIds(input: {
  views: Array<{ id: string; schemaId: string }>;
  schemas: Array<{ id: string; apiName?: string; name?: string }>;
}): Set<string> {
  const schemaIds = dashboardsSchemaIds(input.schemas);
  return new Set(
    input.views.filter((view) => schemaIds.has(view.schemaId)).map((view) => view.id),
  );
}

/** Strip Dashboards from Standard views sidebar bootstrap (lives under Views → Dashboards). */
export function withoutDashboardsFromBootstrap<
  T extends {
    views: Array<{ id: string; schemaId: string }>;
    schemas: Array<{ id: string; apiName?: string; name?: string }>;
    sidebarItems: Array<{ viewId: string }>;
  },
>(bootstrap: T): T {
  const hideViewIds = dashboardsViewIds(bootstrap);
  const hideSchemaIds = dashboardsSchemaIds(bootstrap.schemas);
  return {
    ...bootstrap,
    views: bootstrap.views.filter((view) => !hideViewIds.has(view.id)),
    schemas: bootstrap.schemas.filter((schema) => !hideSchemaIds.has(schema.id)),
    sidebarItems: bootstrap.sidebarItems.filter((item) => !hideViewIds.has(item.viewId)),
  };
}
