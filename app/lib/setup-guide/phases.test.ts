import { describe, expect, it } from "vitest";

import {
  defaultPhase,
  inferPhaseFromPath,
  isActionGatedPhase,
  nextPhase,
  previousPhase,
  phaseAnchor,
  syncPhaseWithPath,
} from "@/lib/setup-guide/phases";

describe("setup-guide phases", () => {
  it("builds phase anchors", () => {
    expect(phaseAnchor("permissions", "list")).toBe("permissions--list");
    expect(phaseAnchor("permissions", "col-view")).toBe("permissions--col-view");
    expect(phaseAnchor("personal-ai", "save")).toBe("personal-ai--save");
  });

  it("advances through personal-ai phases", () => {
    expect(defaultPhase("personal-ai")).toBe("role");
    expect(nextPhase("personal-ai", "role")).toBe("address");
    expect(nextPhase("personal-ai", "address")).toBe("tone");
    expect(nextPhase("personal-ai", "tone")).toBe("save");
    expect(nextPhase("personal-ai", "save")).toBeNull();
  });

  it("retreats through personal-ai phases", () => {
    expect(previousPhase("personal-ai", "save")).toBe("tone");
    expect(previousPhase("personal-ai", "role")).toBeNull();
  });

  it("walks permissions matrix phases in order", () => {
    expect(defaultPhase("permissions")).toBe("list");
    expect(nextPhase("permissions", "list")).toBe("name");
    expect(nextPhase("permissions", "name")).toBe("create");
    expect(nextPhase("permissions", "create")).toBe("expand");
    expect(nextPhase("permissions", "expand")).toBe("col-view");
    expect(nextPhase("permissions", "col-view")).toBe("col-create");
    expect(nextPhase("permissions", "col-create")).toBe("col-update");
    expect(nextPhase("permissions", "col-update")).toBe("col-delete");
    expect(nextPhase("permissions", "col-delete")).toBe("field-read");
    expect(nextPhase("permissions", "field-read")).toBe("field-edit");
    expect(nextPhase("permissions", "field-edit")).toBe("save");
    expect(nextPhase("permissions", "save")).toBeNull();
  });

  it("infers permissions phases from path", () => {
    expect(inferPhaseFromPath("permissions", "/dashboard/permissions")).toBe("list");
    expect(inferPhaseFromPath("permissions", "/dashboard/permissions/new")).toBe("name");
    expect(inferPhaseFromPath("permissions", "/dashboard/permissions/abc")).toBeNull();
  });

  it("keeps editor matrix phases when syncing path", () => {
    expect(
      syncPhaseWithPath({
        stepId: "permissions",
        logicalPath: "/dashboard/permissions/abc",
        currentPhase: "col-create",
      }),
    ).toBe("col-create");
    expect(
      syncPhaseWithPath({
        stepId: "permissions",
        logicalPath: "/dashboard/permissions/abc",
        currentPhase: "name",
      }),
    ).toBe("expand");
    expect(
      syncPhaseWithPath({
        stepId: "permissions",
        logicalPath: "/dashboard/permissions",
        currentPhase: "expand",
      }),
    ).toBe("list");
    expect(
      syncPhaseWithPath({
        stepId: "permissions",
        logicalPath: "/dashboard/permissions/new",
        currentPhase: "expand",
      }),
    ).toBe("name");
    expect(
      syncPhaseWithPath({
        stepId: "permissions",
        logicalPath: "/dashboard/permissions/new",
        currentPhase: "create",
      }),
    ).toBe("create");
  });

  it("keeps create-object dialog phases on objects list path", () => {
    expect(
      syncPhaseWithPath({
        stepId: "create-object",
        logicalPath: "/dashboard/objects",
        currentPhase: "name-in-dialog",
      }),
    ).toBe("name-in-dialog");
    expect(
      syncPhaseWithPath({
        stepId: "create-object",
        logicalPath: "/dashboard/objects",
        currentPhase: "save",
      }),
    ).toBe("save");
  });

  it("does not force integration entry phases over post-connect tips", () => {
    expect(inferPhaseFromPath("google-drive", "/dashboard/integrations/google")).toBeNull();
    expect(inferPhaseFromPath("telegram-workspace", "/dashboard/integrations/telegram")).toBeNull();
    expect(inferPhaseFromPath("registry", "/dashboard/integrations/registry")).toBeNull();

    expect(
      syncPhaseWithPath({
        stepId: "google-drive",
        logicalPath: "/dashboard/integrations/google",
        currentPhase: "disconnect",
      }),
    ).toBe("disconnect");
    expect(
      syncPhaseWithPath({
        stepId: "telegram-workspace",
        logicalPath: "/dashboard/integrations/telegram",
        currentPhase: "disable",
      }),
    ).toBe("disable");
    expect(
      syncPhaseWithPath({
        stepId: "registry",
        logicalPath: "/dashboard/integrations/registry",
        currentPhase: "disable",
      }),
    ).toBe("disable");
    expect(
      syncPhaseWithPath({
        stepId: "google-drive",
        logicalPath: "/dashboard/integrations/google",
        currentPhase: "connect",
      }),
    ).toBe("connect");
  });

  it("starts create-field on type after object-detail handoff", () => {
    expect(
      inferPhaseFromPath("create-field", "/dashboard/objects/abc-123"),
    ).toBe("type");
    expect(
      syncPhaseWithPath({
        stepId: "create-field",
        logicalPath: "/dashboard/objects/abc-123",
        currentPhase: "open-form",
      }),
    ).toBe("type");
    expect(
      syncPhaseWithPath({
        stepId: "create-field",
        logicalPath: "/dashboard/objects/abc-123",
        currentPhase: "fill",
      }),
    ).toBe("fill");
    expect(
      syncPhaseWithPath({
        stepId: "create-field",
        logicalPath: "/dashboard/objects/abc-123",
        currentPhase: "save",
      }),
    ).toBe("save");
    expect(inferPhaseFromPath("create-field", "/dashboard/fields")).toBeNull();
  });

  it("walks create-field type before fill", () => {
    expect(defaultPhase("create-field")).toBe("open-form");
    expect(nextPhase("create-field", "open-form")).toBe("type");
    expect(nextPhase("create-field", "type")).toBe("fill");
    expect(nextPhase("create-field", "fill")).toBe("save");
    expect(isActionGatedPhase("create-field", "type")).toBe(false);
  });

  it("walks google-calendar connect then disconnect", () => {
    expect(defaultPhase("google-calendar")).toBe("connect");
    expect(nextPhase("google-calendar", "connect")).toBe("disconnect");
    expect(nextPhase("google-calendar", "disconnect")).toBeNull();
    expect(previousPhase("google-calendar", "disconnect")).toBe("connect");
  });

  it("walks telegram-workspace enable then disable", () => {
    expect(defaultPhase("telegram-workspace")).toBe("enable");
    expect(nextPhase("telegram-workspace", "enable")).toBe("disable");
    expect(nextPhase("telegram-workspace", "disable")).toBeNull();
  });

  it("marks only structural click-required phases as action-gated", () => {
    // Must open UI / create before next tip target exists.
    expect(isActionGatedPhase("mcp", "create")).toBe(true);
    expect(isActionGatedPhase("create-object", "open-create")).toBe(true);
    expect(isActionGatedPhase("create-field", "open-form")).toBe(true);
    expect(isActionGatedPhase("permissions", "list")).toBe(true);
    expect(isActionGatedPhase("permissions", "create")).toBe(true);

    // Optional / educational — Next step or Next tip OK.
    expect(isActionGatedPhase("mcp", "name")).toBe(false);
    expect(isActionGatedPhase("mcp", "reference")).toBe(false);
    expect(isActionGatedPhase("workspace-branding", "save")).toBe(false);
    expect(isActionGatedPhase("workspace-branding", "names")).toBe(false);
    expect(isActionGatedPhase("workspace-ai", "save")).toBe(false);
    expect(isActionGatedPhase("personal-ai", "save")).toBe(false);
    expect(isActionGatedPhase("create-object", "save")).toBe(false);
    expect(isActionGatedPhase("create-field", "save")).toBe(false);
    expect(isActionGatedPhase("permissions", "save")).toBe(false);
    expect(isActionGatedPhase("permissions", "col-view")).toBe(false);
    expect(isActionGatedPhase("telegram-workspace", "enable")).toBe(false);
    expect(isActionGatedPhase("google-drive", "connect")).toBe(false);
    expect(isActionGatedPhase("google-calendar", "connect")).toBe(false);
    expect(isActionGatedPhase("registry", "enable")).toBe(false);
    expect(isActionGatedPhase("telegram-personal", "connect")).toBe(false);
  });
});
