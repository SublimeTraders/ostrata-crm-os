import type { SupabaseClient } from "@supabase/supabase-js";

import {
  listStandardViewCategories,
  listStandardViewObjectSettings,
  listStandardViews,
} from "@/lib/standard-views/standard-views-db";
import type {
  StandardViewUserCategory,
  StandardViewUserSidebarItem,
} from "@/lib/standard-views/types";

type UserCategoryRow = {
  id: string;
  organization_id: string;
  user_id: string;
  name: string;
  sort_order: number;
  label_color: string;
  created_at: string;
  updated_at: string;
};

type UserSidebarItemRow = {
  id: string;
  organization_id: string;
  user_id: string;
  view_id: string;
  category_id: string | null;
  title: string;
  icon: string;
  color: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export function mapUserCategoryRow(row: UserCategoryRow): StandardViewUserCategory {
  return {
    id: row.id,
    organizationId: row.organization_id,
    userId: row.user_id,
    name: row.name,
    sortOrder: row.sort_order,
    labelColor: row.label_color,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapUserSidebarItemRow(row: UserSidebarItemRow): StandardViewUserSidebarItem {
  return {
    id: row.id,
    organizationId: row.organization_id,
    userId: row.user_id,
    viewId: row.view_id,
    categoryId: row.category_id,
    title: row.title,
    icon: row.icon,
    color: row.color,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listUserCategories(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
): Promise<{ data: StandardViewUserCategory[]; error: string | null }> {
  const { data, error } = await supabase
    .from("standard_view_user_categories")
    .select("*")
    .eq("organization_id", organizationId)
    .eq("user_id", userId)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (error) return { data: [], error: error.message };
  return { data: (data as UserCategoryRow[]).map(mapUserCategoryRow), error: null };
}

export async function listUserSidebarItems(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
): Promise<{ data: StandardViewUserSidebarItem[]; error: string | null }> {
  const { data, error } = await supabase
    .from("standard_view_user_sidebar_items")
    .select("*")
    .eq("organization_id", organizationId)
    .eq("user_id", userId)
    .order("sort_order", { ascending: true });

  if (error) return { data: [], error: error.message };
  return { data: (data as UserSidebarItemRow[]).map(mapUserSidebarItemRow), error: null };
}

/** Postgres / PostgREST unique_violation — concurrent ensure raced another request. */
function isUniqueViolation(message: string | undefined): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes("duplicate key") ||
    lower.includes("unique constraint") ||
    lower.includes("23505")
  );
}

/**
 * Seed personal sidebar from org admin defaults when empty.
 * Always attach any newly admin-created Standard Views the user is missing.
 *
 * Concurrent layout + page bootstrap can race inserts; unique violations
 * recover by re-listing instead of returning an empty/error sidebar.
 */
export async function ensureUserStandardViewSidebar(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
): Promise<{
  categories: StandardViewUserCategory[];
  items: StandardViewUserSidebarItem[];
  error: string | null;
}> {
  const [orgCats, orgSettings, orgViews, existingCats, existingItems] = await Promise.all([
    listStandardViewCategories(supabase, organizationId),
    listStandardViewObjectSettings(supabase, organizationId),
    listStandardViews(supabase, organizationId),
    listUserCategories(supabase, organizationId, userId),
    listUserSidebarItems(supabase, organizationId, userId),
  ]);

  if (
    orgCats.error ||
    orgSettings.error ||
    orgViews.error ||
    existingCats.error ||
    existingItems.error
  ) {
    return {
      categories: [],
      items: [],
      error:
        orgCats.error ??
        orgSettings.error ??
        orgViews.error ??
        existingCats.error ??
        existingItems.error ??
        "Failed to load sidebar",
    };
  }

  let categories = existingCats.data;
  const items = existingItems.data;
  const categoryIdByOrgId = new Map<string, string>();

  if (categories.length === 0 && items.length === 0 && orgCats.data.length > 0) {
    const inserts = orgCats.data.map((cat, index) => ({
      organization_id: organizationId,
      user_id: userId,
      name: cat.name,
      sort_order: cat.sortOrder ?? index,
      label_color: "#64748b",
    }));
    const { data: inserted, error } = await supabase
      .from("standard_view_user_categories")
      .insert(inserts)
      .select("*");
    if (error) {
      if (!isUniqueViolation(error.message)) {
        return { categories: [], items: [], error: error.message };
      }
      // Sibling request won the insert race — reload personal categories.
      const reloaded = await listUserCategories(supabase, organizationId, userId);
      if (reloaded.error) {
        return { categories: [], items: [], error: reloaded.error };
      }
      categories = reloaded.data;
    } else {
      categories = (inserted as UserCategoryRow[]).map(mapUserCategoryRow);
    }
  }

  for (const orgCat of orgCats.data) {
    const userCat = categories.find(
      (c) => c.name.toLowerCase() === orgCat.name.toLowerCase(),
    );
    if (userCat) categoryIdByOrgId.set(orgCat.id, userCat.id);
  }

  const itemsByViewId = new Map(items.map((item) => [item.viewId, item]));
  const settingBySchema = new Map(orgSettings.data.map((s) => [s.schemaId, s]));
  const missingViews = orgViews.data.filter((view) => !itemsByViewId.has(view.id));

  if (missingViews.length > 0) {
    const maxSort = items.reduce((max, item) => Math.max(max, item.sortOrder), -1);
    const inserts = missingViews.map((view, index) => {
      const setting = settingBySchema.get(view.schemaId);
      const categoryId = setting?.categoryId
        ? (categoryIdByOrgId.get(setting.categoryId) ?? null)
        : null;
      return {
        organization_id: organizationId,
        user_id: userId,
        view_id: view.id,
        category_id: categoryId,
        title: view.title,
        icon: setting?.icon ?? "box",
        color: setting?.color ?? "#64748b",
        sort_order: setting?.sortOrder ?? maxSort + 1 + index,
      };
    });
    const { error } = await supabase.from("standard_view_user_sidebar_items").insert(inserts);
    if (error && !isUniqueViolation(error.message)) {
      return { categories, items, error: error.message };
    }
  }

  const refreshedItems = await listUserSidebarItems(supabase, organizationId, userId);
  const refreshedCats = await listUserCategories(supabase, organizationId, userId);

  return {
    categories: refreshedCats.data,
    items: refreshedItems.data,
    error: refreshedCats.error ?? refreshedItems.error,
  };
}
