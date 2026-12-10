import { describe, expect, it } from "vitest";

import { toLogicalPathname } from "@/lib/i18n/auth-paths";
import {
  computeOverallProgress,
  computeTrackProgress,
  emptyLiveFacts,
  getSetupStepById,
  isSetupGuideStepPath,
  isSetupGuideTourNavigating,
  isStepApplicable,
  nextCatalogStep,
  nextIncompleteStep,
  nextTourStep,
  previousCatalogStep,
  resolveSetupGuideTourHref,
  setupGuideIntlHref,
} from "@/lib/setup-guide/steps";

describe("setup-guide progress", () => {
  it("omits personal telegram until workspace telegram is on", () => {
    const facts = emptyLiveFacts();
    facts.telegramWorkspaceEnabled = false;
    const without = computeTrackProgress("member", facts, []);
    expect(without.total).toBe(3);

    facts.telegramWorkspaceEnabled = true;
    const withTg = computeTrackProgress("member", facts, []);
    expect(withTg.total).toBe(4);
  });

  it("counts live facts and marks toward completion", () => {
    const facts = emptyLiveFacts();
    facts.pilotNameSet = true;
    facts.driveConnected = true;
    const progress = computeTrackProgress("admin", facts, ["create-object", "create-field"]);
    expect(progress.completed).toBe(4);
    expect(progress.total).toBe(8);
    expect(progress.percent).toBe(50);
  });

  it("auto-completes create-object when a custom object exists", () => {
    const facts = emptyLiveFacts();
    facts.hasCustomObject = true;
    const progress = computeTrackProgress("admin", facts, []);
    expect(progress.incomplete.find((s) => s.id === "create-object")).toBeUndefined();
    expect(progress.completed).toBe(1);
  });

  it("overall admin includes both tracks", () => {
    const facts = emptyLiveFacts();
    facts.telegramWorkspaceEnabled = true;
    const overall = computeOverallProgress(true, facts, []);
    expect(overall.total).toBe(8 + 4);
  });

  it("overall member is personal only", () => {
    const facts = emptyLiveFacts();
    const overall = computeOverallProgress(false, facts, []);
    expect(overall.total).toBe(3);
  });

  it("nextIncompleteStep advances past current", () => {
    const facts = emptyLiveFacts();
    facts.pilotNameSet = true;
    const next = nextIncompleteStep("admin", facts, [], "workspace-branding");
    expect(next?.id).toBe("google-drive");
  });

  it("nextIncompleteStep does not wrap to earlier steps", () => {
    const facts = emptyLiveFacts();
    const marked = [
      "google-drive",
      "telegram-workspace",
      "registry",
      "create-object",
      "create-field",
      "permissions",
      "workspace-ai",
    ];
    const next = nextIncompleteStep("admin", facts, marked, "workspace-ai");
    expect(next).toBeNull();
  });

  it("nextTourStep crosses admin into member", () => {
    const facts = emptyLiveFacts();
    facts.telegramWorkspaceEnabled = true;
    const marked = [
      "workspace-branding",
      "google-drive",
      "telegram-workspace",
      "registry",
      "create-object",
      "create-field",
      "permissions",
      "workspace-ai",
    ];
    const next = nextTourStep({
      fromStepId: "workspace-ai",
      facts,
      markedStepIds: marked,
      isWorkspaceAdmin: true,
    });
    expect(next?.id).toBe("personal-ai");
  });

  it("nextTourStep skips completed tips ahead", () => {
    const facts = emptyLiveFacts();
    facts.driveConnected = true;
    const next = nextTourStep({
      fromStepId: "workspace-branding",
      facts,
      markedStepIds: ["workspace-branding"],
      isWorkspaceAdmin: true,
    });
    expect(next?.id).toBe("telegram-workspace");
  });

  it("nextCatalogStep always moves to the next tip", () => {
    const facts = emptyLiveFacts();
    facts.personalAiSet = true;
    const next = nextCatalogStep({
      fromStepId: "personal-ai",
      facts,
      isWorkspaceAdmin: true,
    });
    expect(next?.id).toBe("google-calendar");
  });

  it("previousCatalogStep moves to the prior tip", () => {
    const facts = emptyLiveFacts();
    const prev = previousCatalogStep({
      fromStepId: "google-calendar",
      facts,
      isWorkspaceAdmin: false,
    });
    expect(prev?.id).toBe("personal-ai");
    expect(
      previousCatalogStep({
        fromStepId: "personal-ai",
        facts,
        isWorkspaceAdmin: false,
      }),
    ).toBeNull();
  });

  it("create-field path matches object detail", () => {
    const step = getSetupStepById("create-field");
    expect(step).toBeTruthy();
    expect(isSetupGuideStepPath(step!, "/dashboard/objects/abc-123")).toBe(true);
    expect(isSetupGuideStepPath(step!, "/dashboard/fields")).toBe(true);
    expect(isSetupGuideStepPath(step!, "/dashboard/objects")).toBe(false);
  });

  it("permissions path matches profile detail", () => {
    const step = getSetupStepById("permissions");
    expect(step).toBeTruthy();
    expect(isSetupGuideStepPath(step!, "/dashboard/permissions")).toBe(true);
    expect(isSetupGuideStepPath(step!, "/dashboard/permissions/abc-123")).toBe(true);
    expect(isSetupGuideStepPath(step!, "/dashboard/objects")).toBe(false);
  });

  it("isStepApplicable gates telegram-personal", () => {
    const facts = emptyLiveFacts();
    const step = {
      id: "telegram-personal" as const,
      track: "member" as const,
      href: "/dashboard/personal/connect",
      anchor: "telegram-personal--connect",
      liveFact: "telegramPersonalLinked" as const,
      requiresWorkspaceTelegram: true,
    };
    expect(isStepApplicable(step, facts)).toBe(false);
    facts.telegramWorkspaceEnabled = true;
    expect(isStepApplicable(step, facts)).toBe(true);
  });

  it("resolveSetupGuideTourHref adds guide query param", () => {
    const step = getSetupStepById("google-calendar");
    expect(step).toBeTruthy();
    expect(resolveSetupGuideTourHref(step!)).toBe(
      "/dashboard/personal/connect?guide=google-calendar",
    );
    expect(
      resolveSetupGuideTourHref(step!, "/dashboard/personal/connect?schema=abc"),
    ).toBe("/dashboard/personal/connect?schema=abc&guide=google-calendar");
  });

  it("setupGuideIntlHref splits query so next-intl can localize the pathname", () => {
    expect(setupGuideIntlHref("/dashboard/settings?guide=workspace-branding")).toEqual({
      pathname: "/dashboard/settings",
      query: { guide: "workspace-branding" },
    });
    expect(
      setupGuideIntlHref("/dashboard/fields?guide=create-field&tab=x"),
    ).toEqual({
      pathname: "/dashboard/fields",
      query: { guide: "create-field", tab: "x" },
    });
    expect(
      setupGuideIntlHref("/dashboard/objects/abc-123?guide=create-field"),
    ).toEqual({
      pathname: "/dashboard/objects/[id]",
      params: { id: "abc-123" },
      query: { guide: "create-field" },
    });
  });

  it("isSetupGuideTourNavigating is false once the target page is current", () => {
    const branding = getSetupStepById("workspace-branding")!;
    expect(isSetupGuideTourNavigating(branding, "/dashboard/operations")).toBe(true);
    expect(isSetupGuideTourNavigating(branding, "/dashboard/settings")).toBe(false);
    expect(isSetupGuideTourNavigating(null, "/dashboard/settings")).toBe(false);
  });

  it("matches FR locale dashboard paths after toLogicalPathname", () => {
    const branding = getSetupStepById("workspace-branding")!;
    const telegram = getSetupStepById("telegram-personal")!;
    expect(
      isSetupGuideStepPath(
        branding,
        toLogicalPathname("/fr/tableau-de-bord/parametres"),
      ),
    ).toBe(true);
    expect(
      isSetupGuideStepPath(
        telegram,
        toLogicalPathname("/fr/tableau-de-bord/personnel/connexion"),
      ),
    ).toBe(true);
  });
});
