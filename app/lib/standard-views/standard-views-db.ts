import type { SupabaseClient } from "@supabase/supabase-js";

import {
  parseAllowedTypes,
  parseStoredFilters,
  parseStringArray,
  parseViewType,
} from "@/lib/standard-views/resolve-layout";
import {
  DEFAULT_STANDARD_VIEW_CATEGORY_NAME,
  STANDARD_VIEW_SEED_TEMPLATES,
} from "@/lib/standard-views/seed-templates";
import type {
  StandardViewCategory,
  StandardViewObjectSetting,
  StandardViewRecord,
  StandardViewUserPreferences,
} from "@/lib/standard-views/types";
import { toApiName } from "@/lib/workspace/api-name";

type CategoryRow = {
  id: string;
  organization_id: string;
  name: string;
  sort_order: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

type SettingRow = {
  id: string;
  organization_id: string;
  schema_id: string;
  category_id: string | null;
  icon: string;
  color: string;
  sort_order: number;
  visible: boolean;
};

type ViewRow = {
  id: string;
  organization_id: string;
  schema_id: string;
  title: string;
  view_type: string;
  allowed_types: string[] | null;
  kanban_field_api_name: string | null;
  columns: unknown;
  filters: unknown;
  search_fields: unknown;
  is_seeded: boolean;
  show_in_operations: boolean;
  operations_sort_order: number | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

type PrefRow = {
  id: string;
  user_id: string;
  view_id: string;
  columns: unknown;
  filters: unknown;
  preferred_view_type: string | null;
};

export function mapCategoryRow(row: CategoryRow): StandardViewCategory {
  return {
    id: row.id,
    organizationId: row.organization_id,
    name: row.name,
    sortOrder: row.sort_order,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapSettingRow(row: SettingRow): StandardViewObjectSetting {
  return {
    id: row.id,
    organizationId: row.organization_id,
    schemaId: row.schema_id,
    categoryId: row.category_id,
    icon: row.icon,
    color: row.color,
    sortOrder: row.sort_order,
    visible: row.visible,
  };
}

export function mapViewRow(row: ViewRow): StandardViewRecord {
  return {
    id: row.id,
    organizationId: row.organization_id,
    schemaId: row.schema_id,
    title: row.title,
    viewType: parseViewType(row.view_type),
    allowedTypes: parseAllowedTypes(row.allowed_types),
    kanbanFieldApiName: row.kanban_field_api_name,
    columns: parseStringArray(row.columns),
    filters: parseStoredFilters(row.filters),
    searchFields: parseStringArray(row.search_fields),
    isSeeded: row.is_seeded,
    showInOperations: row.show_in_operations,
    operationsSortOrder: row.operations_sort_order,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapPrefRow(row: PrefRow): StandardViewUserPreferences {
  return {
    id: row.id,
    userId: row.user_id,
    viewId: row.view_id,
    columns: row.columns == null ? null : parseStringArray(row.columns),
    filters: row.filters == null ? null : parseStoredFilters(row.filters),
    preferredViewType:
      row.preferred_view_type === "kanban" || row.preferred_view_type === "list"
        ? row.preferred_view_type
        : null,
  };
}

export async function listStandardViewCategories(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<{ data: StandardViewCategory[]; error: string | null }> {
  const { data, error } = await supabase
    .from("standard_view_categories")
    .select("*")
    .eq("organization_id", organizationId)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (error) {
    return { data: [], error: error.message };
  }
  return { data: (data as CategoryRow[]).map(mapCategoryRow), error: null };
}

export async function listStandardViewObjectSettings(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<{ data: StandardViewObjectSetting[]; error: string | null }> {
  const { data, error } = await supabase
    .from("standard_view_object_settings")
    .select("*")
    .eq("organization_id", organizationId)
    .order("sort_order", { ascending: true });

  if (error) {
    return { data: [], error: error.message };
  }
  return { data: (data as SettingRow[]).map(mapSettingRow), error: null };
}

export async function listStandardViews(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<{ data: StandardViewRecord[]; error: string | null }> {
  const { data, error } = await supabase
    .from("standard_views")
    .select("*")
    .eq("organization_id", organizationId)
    .order("title", { ascending: true });

  if (error) {
    return { data: [], error: error.message };
  }
  return { data: (data as ViewRow[]).map(mapViewRow), error: null };
}

export async function getStandardViewById(
  supabase: SupabaseClient,
  organizationId: string,
  viewId: string,
): Promise<{ data: StandardViewRecord | null; error: string | null }> {
  const { data, error } = await supabase
    .from("standard_views")
    .select("*")
    .eq("organization_id", organizationId)
    .eq("id", viewId)
    .maybeSingle();

  if (error) {
    return { data: null, error: error.message };
  }
  return { data: data ? mapViewRow(data as ViewRow) : null, error: null };
}

export async function getStandardViewUserPreferences(
  supabase: SupabaseClient,
  userId: string,
  viewId: string,
): Promise<{ data: StandardViewUserPreferences | null; error: string | null }> {
  const { data, error } = await supabase
    .from("standard_view_user_preferences")
    .select("*")
    .eq("user_id", userId)
    .eq("view_id", viewId)
    .maybeSingle();

  if (error) {
    return { data: null, error: error.message };
  }
  return { data: data ? mapPrefRow(data as PrefRow) : null, error: null };
}

export async function countOperationsShortcuts(
  supabase: SupabaseClient,
  organizationId: string,
  excludeViewId?: string,
): Promise<number> {
  let query = supabase
    .from("standard_views")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", organizationId)
    .eq("show_in_operations", true);

  if (excludeViewId) {
    query = query.neq("id", excludeViewId);
  }

  const { count } = await query;
  return count ?? 0;
}

/**
 * Idempotent seed: default CRM category + Standard Views for the 7 allowlisted objects.
 * Safe under concurrent ensure calls (upsert / ignore unique violations).
 */
export async function seedStandardViewsForOrg(
  supabase: SupabaseClient,
  organizationId: string,
  createdBy?: string | null,
): Promise<{ ok: true; inserted: number } | { ok: false; error: string }> {
  const { data: schemas, error: schemaError } = await supabase
    .from("custom_object_schemas")
    .select("id, name, api_name")
    .eq("org_id", organizationId);

  if (schemaError) {
    return { ok: false, error: schemaError.message };
  }

  const schemaByApiName = new Map<string, { id: string; name: string }>();
  for (const row of schemas ?? []) {
    const api =
      typeof row.api_name === "string" && row.api_name.trim()
        ? row.api_name.trim()
        : toApiName(row.name);
    schemaByApiName.set(api, { id: row.id, name: row.name });
  }

  const { data: existingViews, error: viewsError } = await supabase
    .from("standard_views")
    .select("id, schema_id, is_seeded")
    .eq("organization_id", organizationId);

  if (viewsError) {
    return { ok: false, error: viewsError.message };
  }

  const seededSchemaIds = new Set(
    (existingViews ?? []).filter((v) => v.is_seeded).map((v) => v.schema_id),
  );

  let categoryId: string | null = null;
  const { data: categories, error: catError } = await supabase
    .from("standard_view_categories")
    .select("id, name")
    .eq("organization_id", organizationId)
    .eq("name", DEFAULT_STANDARD_VIEW_CATEGORY_NAME)
    .order("created_at", { ascending: true })
    .limit(1);

  if (catError) {
    return { ok: false, error: catError.message };
  }

  if (categories && categories.length > 0) {
    categoryId = categories[0].id;
  } else {
    const { data: insertedCat, error: insertCatError } = await supabase
      .from("standard_view_categories")
      .insert({
        organization_id: organizationId,
        name: DEFAULT_STANDARD_VIEW_CATEGORY_NAME,
        sort_order: 0,
        created_by: createdBy ?? null,
      })
      .select("id")
      .single();

    if (insertCatError) {
      // Concurrent ensure / unique (org, name) — re-fetch default category.
      const { data: retryCats, error: retryError } = await supabase
        .from("standard_view_categories")
        .select("id")
        .eq("organization_id", organizationId)
        .eq("name", DEFAULT_STANDARD_VIEW_CATEGORY_NAME)
        .order("created_at", { ascending: true })
        .limit(1);
      if (retryError || !retryCats?.[0]) {
        return { ok: false, error: insertCatError.message };
      }
      categoryId = retryCats[0].id;
    } else if (!insertedCat) {
      return { ok: false, error: "Failed to create category" };
    } else {
      categoryId = insertedCat.id;
    }
  }

  let inserted = 0;

  for (const template of STANDARD_VIEW_SEED_TEMPLATES) {
    const schema = schemaByApiName.get(template.apiName);
    if (!schema) continue;
    if (seededSchemaIds.has(schema.id)) continue;

    // Upsert settings — concurrent ensures must not fail on unique (org, schema).
    const { error: settingError } = await supabase
      .from("standard_view_object_settings")
      .upsert(
        {
          organization_id: organizationId,
          schema_id: schema.id,
          category_id: categoryId,
          icon: template.icon,
          color: template.color,
          sort_order: template.operationsSortOrder,
          visible: true,
        },
        { onConflict: "organization_id,schema_id", ignoreDuplicates: true },
      );

    if (settingError && !isUniqueViolation(settingError.message)) {
      return { ok: false, error: settingError.message };
    }

    // Re-check seeded view in case a concurrent request won the race.
    const { data: racedSeed, error: racedError } = await supabase
      .from("standard_views")
      .select("id")
      .eq("organization_id", organizationId)
      .eq("schema_id", schema.id)
      .eq("is_seeded", true)
      .limit(1)
      .maybeSingle();

    if (racedError) {
      return { ok: false, error: racedError.message };
    }
    if (racedSeed) {
      seededSchemaIds.add(schema.id);
      continue;
    }

    const showInOperations = template.apiName !== "dashboards";
    const { error: viewError } = await supabase.from("standard_views").insert({
      organization_id: organizationId,
      schema_id: schema.id,
      title: template.title,
      view_type: template.viewType,
      allowed_types: template.allowedTypes,
      kanban_field_api_name: template.kanbanFieldApiName,
      columns: template.columns,
      filters: [],
      search_fields: template.searchFields,
      is_seeded: true,
      show_in_operations: showInOperations,
      operations_sort_order: showInOperations ? template.operationsSortOrder : null,
      created_by: createdBy ?? null,
    });

    if (viewError) {
      if (isUniqueViolation(viewError.message)) {
        seededSchemaIds.add(schema.id);
        continue;
      }
      return { ok: false, error: viewError.message };
    }
    inserted += 1;
    seededSchemaIds.add(schema.id);
  }

  const dashboardsSync = await syncDashboardsSeededColumns(
    supabase,
    organizationId,
    schemaByApiName,
  );
  if (!dashboardsSync.ok) {
    return dashboardsSync;
  }

  return { ok: true, inserted };
}

/** Upgrade legacy Dashboards seed columns (name+position → Title/audit set). */
async function syncDashboardsSeededColumns(
  supabase: SupabaseClient,
  organizationId: string,
  schemaByApiName: Map<string, { id: string; name: string }>,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const template = STANDARD_VIEW_SEED_TEMPLATES.find(
    (item) => item.apiName === "dashboards",
  );
  const schema = schemaByApiName.get("dashboards");
  if (!template || !schema) {
    return { ok: true };
  }

  const { data: views, error } = await supabase
    .from("standard_views")
    .select("id, columns, show_in_operations")
    .eq("organization_id", organizationId)
    .eq("schema_id", schema.id)
    .eq("is_seeded", true);

  if (error) {
    return { ok: false, error: error.message };
  }

  for (const view of views ?? []) {
    if (view.show_in_operations) {
      const { error: opsError } = await supabase
        .from("standard_views")
        .update({
          show_in_operations: false,
          operations_sort_order: null,
        })
        .eq("id", view.id);
      if (opsError) {
        return { ok: false, error: opsError.message };
      }
    }

    const cols = parseStringArray(view.columns);
    const isLegacyDefault =
      cols.length === 2 && cols[0] === "name" && cols[1] === "position";
    if (!isLegacyDefault) continue;

    const { error: updateError } = await supabase
      .from("standard_views")
      .update({ columns: template.columns })
      .eq("id", view.id);

    if (updateError) {
      return { ok: false, error: updateError.message };
    }

    const { data: prefs, error: prefsError } = await supabase
      .from("standard_view_user_preferences")
      .select("id, columns")
      .eq("view_id", view.id);

    if (prefsError) {
      return { ok: false, error: prefsError.message };
    }

    for (const pref of prefs ?? []) {
      const prefCols = parseStringArray(pref.columns);
      const prefLegacy =
        prefCols.length === 2 &&
        prefCols[0] === "name" &&
        prefCols[1] === "position";
      if (!prefLegacy) continue;
      const { error: prefUpdateError } = await supabase
        .from("standard_view_user_preferences")
        .update({ columns: template.columns })
        .eq("id", pref.id);
      if (prefUpdateError) {
        return { ok: false, error: prefUpdateError.message };
      }
    }
  }

  return { ok: true };
}

function isUniqueViolation(message: string): boolean {
  return /duplicate key value violates unique constraint/i.test(message);
}
