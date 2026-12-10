/** First-login setup guide step catalogs and coachmark anchors. */

export type SetupGuideTrack = "admin" | "member";

export type SetupGuideStepId =
  | "workspace-branding"
  | "google-drive"
  | "telegram-workspace"
  | "registry"
  | "create-object"
  | "create-field"
  | "permissions"
  | "workspace-ai"
  | "personal-ai"
  | "google-calendar"
  | "telegram-personal"
  | "mcp";

export type SetupGuideLiveFactId =
  | "pilotNameSet"
  | "driveConnected"
  | "telegramWorkspaceEnabled"
  | "registryEnabled"
  | "hasCustomObject"
  | "hasCustomField"
  | "hasCustomPermissionProfile"
  | "workspaceAiSet"
  | "personalAiSet"
  | "calendarConnected"
  | "telegramPersonalLinked"
  | "mcpConnected";

export type SetupGuideStepDef = {
  id: SetupGuideStepId;
  track: SetupGuideTrack;
  /** Path under dashboard (locale-agnostic logical path). */
  href: string;
  /**
   * Default `data-setup-guide` when not using phases.
   * Prefer `phaseAnchor(stepId, phase)` from phases.ts during tours.
   */
  anchor: string;
  /** Live fact that auto-completes this step; null = mark only after real action. */
  liveFact: SetupGuideLiveFactId | null;
  /**
   * When true, step is omitted from % until workspace Telegram is enabled.
   * Only applies to telegram-personal.
   */
  requiresWorkspaceTelegram?: boolean;
};

export const ADMIN_SETUP_STEPS: readonly SetupGuideStepDef[] = [
  {
    id: "workspace-branding",
    track: "admin",
    href: "/dashboard/settings",
    anchor: "workspace-branding--names",
    liveFact: "pilotNameSet",
  },
  {
    id: "google-drive",
    track: "admin",
    href: "/dashboard/integrations/google",
    anchor: "google-drive--connect",
    liveFact: "driveConnected",
  },
  {
    id: "telegram-workspace",
    track: "admin",
    href: "/dashboard/integrations/telegram",
    anchor: "telegram-workspace--enable",
    liveFact: "telegramWorkspaceEnabled",
  },
  {
    id: "registry",
    track: "admin",
    href: "/dashboard/integrations/registry",
    anchor: "registry--enable",
    liveFact: "registryEnabled",
  },
  {
    id: "create-object",
    track: "admin",
    href: "/dashboard/objects",
    anchor: "create-object--open-create",
    liveFact: "hasCustomObject",
  },
  {
    id: "create-field",
    track: "admin",
    href: "/dashboard/fields?guide=create-field",
    anchor: "create-field--open-form",
    liveFact: "hasCustomField",
  },
  {
    id: "permissions",
    track: "admin",
    href: "/dashboard/permissions?guide=permissions",
    anchor: "permissions--list",
    liveFact: "hasCustomPermissionProfile",
  },
  {
    id: "workspace-ai",
    track: "admin",
    href: "/dashboard/ai-and-agents?tab=instructions",
    anchor: "workspace-ai--write",
    liveFact: "workspaceAiSet",
  },
] as const;

export const MEMBER_SETUP_STEPS: readonly SetupGuideStepDef[] = [
  {
    id: "personal-ai",
    track: "member",
    href: "/dashboard/personal/ai",
    anchor: "personal-ai--role",
    liveFact: "personalAiSet",
  },
  {
    id: "google-calendar",
    track: "member",
    href: "/dashboard/personal/connect",
    anchor: "google-calendar--connect",
    liveFact: "calendarConnected",
  },
  {
    id: "telegram-personal",
    track: "member",
    href: "/dashboard/personal/connect",
    anchor: "telegram-personal--connect",
    liveFact: "telegramPersonalLinked",
    requiresWorkspaceTelegram: true,
  },
  {
    id: "mcp",
    track: "member",
    href: "/dashboard/personal/mcp",
    anchor: "mcp--name",
    liveFact: "mcpConnected",
  },
] as const;

export const ALL_SETUP_STEPS: readonly SetupGuideStepDef[] = [
  ...ADMIN_SETUP_STEPS,
  ...MEMBER_SETUP_STEPS,
];

export function getSetupStepById(id: string): SetupGuideStepDef | undefined {
  return ALL_SETUP_STEPS.find((step) => step.id === id);
}

export function getStepsForTrack(track: SetupGuideTrack): readonly SetupGuideStepDef[] {
  return track === "admin" ? ADMIN_SETUP_STEPS : MEMBER_SETUP_STEPS;
}

/** Whether the current dashboard path hosts this step's coachmark target. */
export function isSetupGuideStepPath(step: SetupGuideStepDef, logicalPath: string): boolean {
  if (step.id === "create-field") {
    // Fields list, or a specific object detail (post create-object handoff).
    return (
      logicalPath === "/dashboard/fields" ||
      logicalPath.startsWith("/dashboard/objects/")
    );
  }
  if (step.id === "permissions") {
    // List or a specific profile editor (Modify handoff).
    return (
      logicalPath === "/dashboard/permissions" ||
      logicalPath.startsWith("/dashboard/permissions/")
    );
  }
  const stepPath = step.href.split("?")[0] ?? "";
  return Boolean(stepPath) && logicalPath.startsWith(stepPath);
}

export type SetupGuideLiveFacts = Record<SetupGuideLiveFactId, boolean>;

export function emptyLiveFacts(): SetupGuideLiveFacts {
  return {
    pilotNameSet: false,
    driveConnected: false,
    telegramWorkspaceEnabled: false,
    registryEnabled: false,
    hasCustomObject: false,
    hasCustomField: false,
    hasCustomPermissionProfile: false,
    workspaceAiSet: false,
    personalAiSet: false,
    calendarConnected: false,
    telegramPersonalLinked: false,
    mcpConnected: false,
  };
}

export function isStepApplicable(
  step: SetupGuideStepDef,
  facts: SetupGuideLiveFacts,
): boolean {
  // Personal Telegram is gated on the same live fact as the admin enable step.
  if (step.requiresWorkspaceTelegram && !facts.telegramWorkspaceEnabled) {
    return false;
  }
  return true;
}

export function isStepComplete(
  step: SetupGuideStepDef,
  facts: SetupGuideLiveFacts,
  markedStepIds: readonly string[],
): boolean {
  if (markedStepIds.includes(step.id)) {
    return true;
  }
  if (step.liveFact && facts[step.liveFact]) {
    return true;
  }
  return false;
}

export function computeTrackProgress(
  track: SetupGuideTrack,
  facts: SetupGuideLiveFacts,
  markedStepIds: readonly string[],
): { completed: number; total: number; percent: number; incomplete: SetupGuideStepDef[] } {
  const applicable = getStepsForTrack(track).filter((step) =>
    isStepApplicable(step, facts),
  );
  const incomplete = applicable.filter(
    (step) => !isStepComplete(step, facts, markedStepIds),
  );
  const completed = applicable.length - incomplete.length;
  const total = applicable.length;
  const percent = total === 0 ? 100 : Math.round((completed / total) * 100);
  return { completed, total, percent, incomplete };
}

export function computeOverallProgress(
  isWorkspaceAdmin: boolean,
  facts: SetupGuideLiveFacts,
  markedStepIds: readonly string[],
): { completed: number; total: number; percent: number } {
  const tracks: SetupGuideTrack[] = isWorkspaceAdmin ? ["admin", "member"] : ["member"];
  let completed = 0;
  let total = 0;
  for (const track of tracks) {
    const p = computeTrackProgress(track, facts, markedStepIds);
    completed += p.completed;
    total += p.total;
  }
  const percent = total === 0 ? 100 : Math.round((completed / total) * 100);
  return { completed, total, percent };
}

export function nextIncompleteStep(
  track: SetupGuideTrack,
  facts: SetupGuideLiveFacts,
  markedStepIds: readonly string[],
  fromStepId?: string | null,
): SetupGuideStepDef | null {
  const applicable = getStepsForTrack(track).filter((step) =>
    isStepApplicable(step, facts),
  );
  const incomplete = applicable.filter(
    (step) => !isStepComplete(step, facts, markedStepIds),
  );
  if (incomplete.length === 0) {
    return null;
  }
  if (!fromStepId) {
    return incomplete[0] ?? null;
  }
  const fromIndex = applicable.findIndex((step) => step.id === fromStepId);
  if (fromIndex < 0) {
    return incomplete[0] ?? null;
  }
  const after = incomplete.find((step) => {
    const idx = applicable.findIndex((s) => s.id === step.id);
    return idx > fromIndex;
  });
  return after ?? null;
}

/**
 * Ordered tips for the walkthrough starting from a step's track
 * (admin continues into member for workspace admins).
 */
export function buildTourCatalog(input: {
  fromStepId: string;
  facts: SetupGuideLiveFacts;
  isWorkspaceAdmin: boolean;
}): SetupGuideStepDef[] {
  const from = getSetupStepById(input.fromStepId);
  if (!from) {
    return [];
  }

  const tracks: SetupGuideTrack[] =
    from.track === "admin" && input.isWorkspaceAdmin
      ? ["admin", "member"]
      : [from.track];

  const catalog: SetupGuideStepDef[] = [];
  for (const track of tracks) {
    for (const step of getStepsForTrack(track)) {
      if (isStepApplicable(step, input.facts)) {
        catalog.push(step);
      }
    }
  }
  return catalog;
}

/**
 * Immediate next tip in catalog order (even if already complete).
 * Manual Continue/Skip use this so the wizard always moves feature → feature.
 */
export function nextCatalogStep(input: {
  fromStepId: string;
  facts: SetupGuideLiveFacts;
  isWorkspaceAdmin: boolean;
}): SetupGuideStepDef | null {
  const catalog = buildTourCatalog(input);
  const fromIndex = catalog.findIndex((step) => step.id === input.fromStepId);
  if (fromIndex < 0) {
    return catalog[0] ?? null;
  }
  return catalog[fromIndex + 1] ?? null;
}

/** Immediate previous tip in catalog order (even if already complete). */
export function previousCatalogStep(input: {
  fromStepId: string;
  facts: SetupGuideLiveFacts;
  isWorkspaceAdmin: boolean;
}): SetupGuideStepDef | null {
  const catalog = buildTourCatalog(input);
  const fromIndex = catalog.findIndex((step) => step.id === input.fromStepId);
  if (fromIndex <= 0) {
    return null;
  }
  return catalog[fromIndex - 1] ?? null;
}

/**
 * Next incomplete tip after the current one (skips already-done).
 * Used when auto-advancing after a live fact flips.
 */
export function nextTourStep(input: {
  fromStepId: string;
  facts: SetupGuideLiveFacts;
  markedStepIds: readonly string[];
  isWorkspaceAdmin: boolean;
}): SetupGuideStepDef | null {
  const catalog = buildTourCatalog(input);
  const fromIndex = catalog.findIndex((step) => step.id === input.fromStepId);
  const start = fromIndex < 0 ? 0 : fromIndex + 1;
  for (let i = start; i < catalog.length; i++) {
    const step = catalog[i]!;
    if (!isStepComplete(step, input.facts, input.markedStepIds)) {
      return step;
    }
  }
  return null;
}

/** Tour navigation href; always carries `guide` so same-page step handoffs remount anchors. */
export function resolveSetupGuideTourHref(
  step: SetupGuideStepDef,
  overrideHref?: string,
): string {
  const href = overrideHref ?? step.href;
  const qIndex = href.indexOf("?");
  const pathPart = qIndex >= 0 ? href.slice(0, qIndex) : href;
  const params = new URLSearchParams(qIndex >= 0 ? href.slice(qIndex + 1) : "");
  params.set("guide", step.id);
  const qs = params.toString();
  return qs ? `${pathPart}?${qs}` : pathPart;
}

/**
 * Split a tour href so next-intl can localize the pathname.
 * Passing `"/dashboard/settings?guide=…"` as one string is an unknown route key
 * and lands FR production on `/fr/dashboard/settings` instead of `tableau-de-bord`.
 */
export type SetupGuideIntlHref = {
  pathname: string;
  query: Record<string, string>;
  params?: Record<string, string>;
};

export function setupGuideIntlHref(href: string): SetupGuideIntlHref {
  const qIndex = href.indexOf("?");
  const pathname = qIndex >= 0 ? href.slice(0, qIndex) : href;
  const search = qIndex >= 0 ? href.slice(qIndex + 1) : "";
  const query = Object.fromEntries(new URLSearchParams(search));

  const objectDetail = pathname.match(/^\/dashboard\/objects\/([^/]+)$/);
  if (objectDetail?.[1]) {
    return {
      pathname: "/dashboard/objects/[id]",
      params: { id: objectDetail[1] },
      query,
    };
  }
  const profileDetail = pathname.match(/^\/dashboard\/permissions\/([^/]+)$/);
  if (profileDetail?.[1] && profileDetail[1] !== "new") {
    return {
      pathname: "/dashboard/permissions/[profileId]",
      params: { profileId: profileDetail[1] },
      query,
    };
  }
  return { pathname, query };
}

/** True while a catalog jump is in flight to a *different* page (hide tip on the old page). */
export function isSetupGuideTourNavigating(
  pendingStep: SetupGuideStepDef | null,
  logicalPath: string,
): boolean {
  if (!pendingStep) return false;
  return !isSetupGuideStepPath(pendingStep, logicalPath);
}
