import { describe, expect, it } from "vitest";

import {
  getSiteNavMegaMenus,
  PUBLIC_FEATURES_MENU,
  PUBLIC_RESOURCES_MENU,
  PUBLIC_USE_CASES_MENU,
  SETUP_MENU,
  VIEWS_MENU,
} from "@/lib/site/nav-config";

describe("getSiteNavMegaMenus", () => {
  it("shows marketing menus when signed out", () => {
    expect(getSiteNavMegaMenus({ loggedIn: false, isWorkspaceAdmin: false }).map((m) => m.id)).toEqual([
      PUBLIC_FEATURES_MENU.id,
      PUBLIC_USE_CASES_MENU.id,
      PUBLIC_RESOURCES_MENU.id,
    ]);
  });

  it("shows app menus when signed in, including Setup for workspace admins", () => {
    expect(getSiteNavMegaMenus({ loggedIn: true, isWorkspaceAdmin: false }).map((m) => m.id)).toEqual([
      VIEWS_MENU.id,
    ]);
    expect(getSiteNavMegaMenus({ loggedIn: true, isWorkspaceAdmin: true }).map((m) => m.id)).toEqual([
      VIEWS_MENU.id,
      SETUP_MENU.id,
    ]);
  });

  it("does not keep marketing menus for signed-in workspace admins", () => {
    const ids = getSiteNavMegaMenus({ loggedIn: true, isWorkspaceAdmin: true }).map((m) => m.id);
    expect(ids).not.toContain(PUBLIC_FEATURES_MENU.id);
    expect(ids).not.toContain(PUBLIC_USE_CASES_MENU.id);
    expect(ids).not.toContain(PUBLIC_RESOURCES_MENU.id);
  });

  it("includes Plugins in the Setup workspace section", () => {
    const workspace = SETUP_MENU.sections.find((section) => section.key === "workspace");
    expect(workspace?.items.map((item) => item.id)).toContain("plugins");
    expect(workspace?.items.find((item) => item.id === "plugins")?.href).toBe(
      "/dashboard/plugins",
    );
  });
});
