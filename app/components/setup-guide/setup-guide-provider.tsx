"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { useSearchParams } from "next/navigation";
import type { AppPathname } from "@/i18n/routing";

import {
  completeAdminTrackAndOpenMemberAction,
  dismissSetupGuideIntroAction,
  markSetupGuideStepAction,
  pauseSetupGuideTourAction,
  refreshSetupGuideSnapshotAction,
  startSetupGuideTourAction,
} from "@/app/[locale]/dashboard/setup-guide/actions";
import type { MemberSetupProgressRow } from "@/lib/setup-guide/progress";
import {
  defaultPhase,
  isActionGatedPhase,
  isValidPhase,
  nextPhase,
  previousPhase,
  phaseAnchor,
  syncPhaseWithPath,
} from "@/lib/setup-guide/phases";
import {
  buildTourCatalog,
  computeOverallProgress,
  computeTrackProgress,
  emptyLiveFacts,
  getSetupStepById,
  getStepsForTrack,
  isSetupGuideStepPath,
  isSetupGuideTourNavigating,
  isStepApplicable,
  isStepComplete,
  nextCatalogStep,
  nextIncompleteStep,
  nextTourStep,
  previousCatalogStep,
  resolveSetupGuideTourHref,
  setupGuideIntlHref,
  type SetupGuideLiveFacts,
  type SetupGuideStepDef,
  type SetupGuideStepId,
  type SetupGuideTrack,
} from "@/lib/setup-guide/steps";
import { toLogicalPathname } from "@/lib/i18n/auth-paths";

const EMPTY_MARKED: string[] = [];

export type SetupGuideInitialState = {
  organizationId: string;
  userId: string;
  isWorkspaceAdmin: boolean;
  progress: MemberSetupProgressRow | null;
  liveFacts: SetupGuideLiveFacts;
} | null;

type SetupGuideContextValue = {
  enabled: boolean;
  isWorkspaceAdmin: boolean;
  progress: MemberSetupProgressRow | null;
  liveFacts: SetupGuideLiveFacts;
  modalOpen: boolean;
  modalTrack: SetupGuideTrack;
  /** Checklist row to emphasize after Next/Skip returns to the modal. */
  highlightedStepId: SetupGuideStepId | null;
  pending: boolean;
  overall: { completed: number; total: number; percent: number };
  adminProgress: { completed: number; total: number; percent: number };
  memberProgress: { completed: number; total: number; percent: number };
  activeStep: SetupGuideStepDef | null;
  tourActive: boolean;
  /** Current micro-tip phase within the active catalog step. */
  tourPhase: string | null;
  /** Resolved `data-setup-guide` for the active phase. */
  tourAnchor: string | null;
  /** True when the step became complete during this visit (show Terminé + Continuer). */
  stepJustCompleted: boolean;
  /** True while navigating to the next tip (DB step activates after path matches). */
  tourNavigating: boolean;
  openModal: (track?: SetupGuideTrack) => void;
  closeModal: () => void;
  startTour: (track: SetupGuideTrack, stepId?: SetupGuideStepId) => void;
  skipStep: (stepId: SetupGuideStepId) => void;
  /**
   * Mark step done and immediately start the next tour step (no checklist modal).
   * Used when the user finishes the real action (e.g. creates an object).
   */
  completeStepAndContinueTour: (
    stepId: SetupGuideStepId,
    options?: { href?: string },
  ) => void;
  nextStep: () => void;
  /** Browse previous tip/phase without marking (coachmark arrows). */
  goToPreviousTip: () => void;
  /** Browse next tip/phase without marking (coachmark arrows). */
  goToNextTip: () => void;
  canGoToPreviousTip: boolean;
  canGoToNextTip: boolean;
  /** 1-based index in the current tour catalog. */
  tourStepPosition: { current: number; total: number } | null;
  setTourPhase: (phase: string) => void;
  advanceTourPhase: () => void;
  /** True when a next tip exists in this step (footer may still show Next when action-gated). */
  hasNextTourPhase: boolean;
  /** True when footer Next tip may advance without a UI click. */
  canAdvancePhaseOnly: boolean;
  /** True when tip Next/arrow was blocked because an action is required. */
  tourAdvanceBlocked: boolean;
  /** Last catalog tip — show Finish instead of Next step. */
  isLastCatalogStep: boolean;
  /** Pause tour and hide coachmark (checklist stays closed). */
  closeTour: () => void;
  dismissLater: (track: SetupGuideTrack) => void;
  finishAdminAndOpenMember: () => void;
  refreshLiveFacts: () => void;
};

const SetupGuideContext = createContext<SetupGuideContextValue | null>(null);

export function SetupGuideProvider({
  initial,
  children,
}: {
  initial: SetupGuideInitialState;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const logicalPath = toLogicalPathname(pathname);

  const [enabled] = useState(Boolean(initial));
  const [isWorkspaceAdmin, setIsWorkspaceAdmin] = useState(
    initial?.isWorkspaceAdmin ?? false,
  );
  const [progress, setProgress] = useState<MemberSetupProgressRow | null>(
    initial?.progress ?? null,
  );
  const [liveFacts, setLiveFacts] = useState<SetupGuideLiveFacts>(
    initial?.liveFacts ?? emptyLiveFacts(),
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTrack, setModalTrack] = useState<SetupGuideTrack>(
    initial?.isWorkspaceAdmin ? "admin" : "member",
  );
  const [highlightedStepId, setHighlightedStepId] = useState<SetupGuideStepId | null>(
    null,
  );
  const [tourPhase, setTourPhaseState] = useState<string | null>(null);
  const [stepJustCompleted, setStepJustCompleted] = useState(false);
  const [tourAdvanceBlocked, setTourAdvanceBlocked] = useState(false);
  const [pendingTourStep, setPendingTourStep] = useState<SetupGuideStepDef | null>(
    null,
  );
  const [pending, startTransition] = useTransition();
  const [autoOpened, setAutoOpened] = useState(false);
  const [ignoreGuideParam, setIgnoreGuideParam] = useState<string | null>(null);

  const applyResult = useCallback(
    (result: Awaited<ReturnType<typeof refreshSetupGuideSnapshotAction>>) => {
      if (!result.ok) return;
      setProgress(result.progress);
      setLiveFacts(result.liveFacts);
      setIsWorkspaceAdmin(result.isWorkspaceAdmin);
    },
    [],
  );

  const applyOptimisticTour = useCallback((step: SetupGuideStepDef) => {
    const now = new Date().toISOString();
    setProgress((prev) => {
      if (!prev) {
        if (!initial) return prev;
        return {
          organizationId: initial.organizationId,
          userId: initial.userId,
          introSeenAt: now,
          adminIntroSeenAt: step.track === "admin" ? now : null,
          memberIntroSeenAt: step.track === "member" ? now : null,
          markedStepIds: [],
          activeTrack: step.track,
          activeStepId: step.id,
          tourActive: true,
        };
      }
      return {
        ...prev,
        tourActive: true,
        activeTrack: step.track,
        activeStepId: step.id,
      };
    });
  }, [initial]);

  const marked = useMemo(
    () => progress?.markedStepIds ?? EMPTY_MARKED,
    [progress?.markedStepIds],
  );

  const overall = useMemo(
    () => computeOverallProgress(isWorkspaceAdmin, liveFacts, marked),
    [isWorkspaceAdmin, liveFacts, marked],
  );
  const adminProgress = useMemo(
    () => computeTrackProgress("admin", liveFacts, marked),
    [liveFacts, marked],
  );
  const memberProgress = useMemo(
    () => computeTrackProgress("member", liveFacts, marked),
    [liveFacts, marked],
  );

  const tourActive = Boolean(progress?.tourActive);
  const activeStepId = progress?.tourActive ? progress.activeStepId : null;
  const activeStep = useMemo(() => {
    if (!activeStepId) return null;
    return getSetupStepById(activeStepId) ?? null;
  }, [activeStepId]);

  const tourAnchor = useMemo(() => {
    if (!activeStep || !tourPhase) return null;
    return phaseAnchor(activeStep.id as SetupGuideStepId, tourPhase);
  }, [activeStep, tourPhase]);

  // Reset / init phase when the active catalog step changes.
  useEffect(() => {
    if (!activeStep) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- clear tour UI when step ends
      setTourPhaseState(null);
      setStepJustCompleted(false);
      setTourAdvanceBlocked(false);
      return;
    }
    const stepId = activeStep.id as SetupGuideStepId;
    const synced = syncPhaseWithPath({
      stepId,
      logicalPath,
      currentPhase: defaultPhase(stepId),
    });
    setTourPhaseState(synced);
    setStepJustCompleted(false);
    setTourAdvanceBlocked(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on step id change
  }, [activeStep?.id]);

  // Keep phase in sync when path changes within the same step (list → editor).
  // Do NOT depend on tourPhase — client advances (and live-fact connect→disconnect)
  // must not re-run path inference or they fight forever.
  useEffect(() => {
    if (!activeStep) return;
    const stepId = activeStep.id as SetupGuideStepId;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- path→phase sync for multi-page steps
    setTourPhaseState((current) => {
      if (current == null) return current;
      const synced = syncPhaseWithPath({
        stepId,
        logicalPath,
        currentPhase: current,
      });
      return synced === current ? current : synced;
    });
  }, [logicalPath, activeStep?.id]);

  // Optional integrations: after connect/enable, tip moves to disconnect/disable.
  useEffect(() => {
    if (!tourActive || !activeStep || !tourPhase) return;
    const stepId = activeStep.id;
    const rules: Array<{
      id: SetupGuideStepId;
      on: boolean;
      offPhase: string;
      onPhase: string;
    }> = [
      {
        id: "google-calendar",
        on: liveFacts.calendarConnected,
        offPhase: "connect",
        onPhase: "disconnect",
      },
      {
        id: "google-drive",
        on: liveFacts.driveConnected,
        offPhase: "connect",
        onPhase: "disconnect",
      },
      {
        id: "telegram-workspace",
        on: liveFacts.telegramWorkspaceEnabled,
        offPhase: "enable",
        onPhase: "disable",
      },
      {
        id: "registry",
        on: liveFacts.registryEnabled,
        offPhase: "enable",
        onPhase: "disable",
      },
      {
        id: "telegram-personal",
        on: liveFacts.telegramPersonalLinked,
        offPhase: "connect",
        onPhase: "disconnect",
      },
    ];
    const rule = rules.find((entry) => entry.id === stepId);
    if (!rule) return;
    if (rule.on && tourPhase === rule.offPhase) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- live fact → post-connect tip
      setTourPhaseState(rule.onPhase);
      setTourAdvanceBlocked(false);
    } else if (!rule.on && tourPhase === rule.onPhase) {
      setTourPhaseState(rule.offPhase);
      setTourAdvanceBlocked(false);
    }
  }, [
    tourActive,
    activeStep?.id,
    tourPhase,
    liveFacts.calendarConnected,
    liveFacts.driveConnected,
    liveFacts.telegramWorkspaceEnabled,
    liveFacts.registryEnabled,
    liveFacts.telegramPersonalLinked,
  ]);

  // MCP: after credentials exist, stay on copy/reference tip until Finish.
  useEffect(() => {
    if (!tourActive || !activeStep || !tourPhase) return;
    if (activeStep.id !== "mcp") return;
    if (
      liveFacts.mcpConnected &&
      (tourPhase === "name" || tourPhase === "create")
    ) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- live fact → reference tip
      setTourPhaseState("reference");
      setTourAdvanceBlocked(false);
    }
  }, [tourActive, activeStep?.id, tourPhase, liveFacts.mcpConnected]);

  const setTourPhase = useCallback(
    (phase: string) => {
      if (!activeStep) return;
      const stepId = activeStep.id as SetupGuideStepId;
      if (!isValidPhase(stepId, phase)) return;
      setTourAdvanceBlocked(false);
      setTourPhaseState(phase);
    },
    [activeStep],
  );

  const advanceTourPhase = useCallback(() => {
    if (!activeStep || !tourPhase) return;
    const stepId = activeStep.id as SetupGuideStepId;
    if (isActionGatedPhase(stepId, tourPhase)) {
      setTourAdvanceBlocked(true);
      return;
    }
    setTourAdvanceBlocked(false);
    // Create-profile page: name → create only (expand lives on the editor).
    if (
      stepId === "permissions" &&
      logicalPath === "/dashboard/permissions/new"
    ) {
      if (tourPhase === "name") {
        setTourPhaseState("create");
      }
      return;
    }
    // Editor: skip create-page phases if we landed on name/create.
    if (
      stepId === "permissions" &&
      /^\/dashboard\/permissions\/[^/]+$/.test(logicalPath) &&
      logicalPath !== "/dashboard/permissions/new" &&
      (tourPhase === "name" || tourPhase === "create" || tourPhase === "list")
    ) {
      setTourPhaseState("expand");
      return;
    }
    const next = nextPhase(stepId, tourPhase);
    if (next) setTourPhaseState(next);
  }, [activeStep, tourPhase, logicalPath]);

  const retreatTourPhase = useCallback(() => {
    if (!activeStep || !tourPhase) return;
    const stepId = activeStep.id as SetupGuideStepId;
    setTourAdvanceBlocked(false);
    if (
      stepId === "permissions" &&
      logicalPath === "/dashboard/permissions/new"
    ) {
      if (tourPhase === "create") {
        setTourPhaseState("name");
      }
      return;
    }
    const prev = previousPhase(stepId, tourPhase);
    if (prev) setTourPhaseState(prev);
  }, [activeStep, tourPhase, logicalPath]);

  const tourCatalog = useMemo(() => {
    if (!activeStep) return [];
    return buildTourCatalog({
      fromStepId: activeStep.id,
      facts: liveFacts,
      isWorkspaceAdmin,
    });
  }, [activeStep, liveFacts, isWorkspaceAdmin]);

  const tourStepPosition = useMemo(() => {
    if (!activeStep || tourCatalog.length === 0) return null;
    const idx = tourCatalog.findIndex((step) => step.id === activeStep.id);
    if (idx < 0) return null;
    return { current: idx + 1, total: tourCatalog.length };
  }, [activeStep, tourCatalog]);

  const canRetreatPhase = useMemo(() => {
    if (!activeStep || !tourPhase) return false;
    const stepId = activeStep.id as SetupGuideStepId;
    if (
      stepId === "permissions" &&
      logicalPath === "/dashboard/permissions/new"
    ) {
      return tourPhase === "create";
    }
    return previousPhase(stepId, tourPhase) != null;
  }, [activeStep, tourPhase, logicalPath]);

  const hasNextTourPhase = useMemo(() => {
    if (!activeStep || !tourPhase) return false;
    const stepId = activeStep.id as SetupGuideStepId;
    if (
      stepId === "permissions" &&
      logicalPath === "/dashboard/permissions/new"
    ) {
      return tourPhase === "name";
    }
    // Optional integrations: entry tip has no tip→tip Next (Next step skips).
    // Post-connect tip is reached via live-fact sync, not Suivant.
    if (
      (stepId === "google-drive" && tourPhase === "connect") ||
      (stepId === "google-calendar" && tourPhase === "connect") ||
      (stepId === "telegram-workspace" && tourPhase === "enable") ||
      (stepId === "telegram-personal" && tourPhase === "connect") ||
      (stepId === "registry" && tourPhase === "enable")
    ) {
      return false;
    }
    return nextPhase(stepId, tourPhase) != null;
  }, [activeStep, tourPhase, logicalPath]);

  const actionGated = Boolean(
    activeStep &&
      tourPhase &&
      isActionGatedPhase(activeStep.id as SetupGuideStepId, tourPhase),
  );

  const canAdvancePhaseOnly = hasNextTourPhase && !actionGated;

  const isLastCatalogStep = useMemo(() => {
    if (!activeStep) return false;
    return (
      nextCatalogStep({
        fromStepId: activeStep.id,
        facts: liveFacts,
        isWorkspaceAdmin,
      }) == null
    );
  }, [activeStep, liveFacts, isWorkspaceAdmin]);

  const canGoToPreviousTip = Boolean(
    activeStep &&
      (canRetreatPhase ||
        previousCatalogStep({
          fromStepId: activeStep.id,
          facts: liveFacts,
          isWorkspaceAdmin,
        })),
  );

  const canGoToNextTip = Boolean(
    activeStep &&
      (actionGated ||
        canAdvancePhaseOnly ||
        nextCatalogStep({
          fromStepId: activeStep.id,
          facts: liveFacts,
          isWorkspaceAdmin,
        })),
  );

  // Keep latest values for stable continueTourFrom / effects.
  const markedRef = useRef(marked);
  const liveFactsRef = useRef(liveFacts);
  const isAdminRef = useRef(isWorkspaceAdmin);
  useEffect(() => {
    markedRef.current = marked;
    liveFactsRef.current = liveFacts;
    isAdminRef.current = isWorkspaceAdmin;
  });

  // Auto-open intro modal once on first dashboard visit.
  useEffect(() => {
    if (!enabled || autoOpened || !logicalPath.startsWith("/dashboard")) {
      return;
    }
    if (progress?.introSeenAt) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot gate
      setAutoOpened(true);
      return;
    }

    if (isWorkspaceAdmin && !progress?.adminIntroSeenAt) {
      setModalTrack("admin");
      setHighlightedStepId(
        (nextIncompleteStep(
          "admin",
          liveFactsRef.current,
          markedRef.current,
        )?.id as SetupGuideStepId | undefined) ?? null,
      );
      setModalOpen(true);
      setAutoOpened(true);
      return;
    }

    if (!progress?.memberIntroSeenAt) {
      // Admins who finished admin intro but not member — or members.
      if (!isWorkspaceAdmin || progress?.adminIntroSeenAt) {
        setModalTrack("member");
        setHighlightedStepId(
          (nextIncompleteStep(
            "member",
            liveFactsRef.current,
            markedRef.current,
          )?.id as SetupGuideStepId | undefined) ?? null,
        );
        setModalOpen(true);
        setAutoOpened(true);
      }
    } else {
      setAutoOpened(true);
    }
  }, [
    enabled,
    autoOpened,
    logicalPath,
    progress?.introSeenAt,
    progress?.adminIntroSeenAt,
    progress?.memberIntroSeenAt,
    isWorkspaceAdmin,
  ]);

  // Soft live-fact refresh while the checklist is open (not during tour — avoids loops).
  useEffect(() => {
    if (!enabled || !modalOpen || tourActive) return;
    const id = window.setInterval(() => {
      startTransition(async () => {
        applyResult(await refreshSetupGuideSnapshotAction());
      });
    }, 10000);
    return () => window.clearInterval(id);
  }, [enabled, modalOpen, tourActive, applyResult]);

  const openModal = useCallback(
    (track?: SetupGuideTrack) => {
      if (!enabled) return;
      const nextTrack = track
        ? track
        : isWorkspaceAdmin && adminProgress.percent < 100
          ? "admin"
          : "member";
      if (track && track !== modalTrack) {
        setHighlightedStepId(null);
      }
      setModalTrack(nextTrack);
      setModalOpen(true);
    },
    [enabled, isWorkspaceAdmin, adminProgress.percent, modalTrack],
  );

  const closeModal = useCallback(() => {
    setHighlightedStepId(null);
    setModalOpen(false);
  }, []);

  const pushTourHref = useCallback(
    (href: string) => {
      const parsed = setupGuideIntlHref(href);
      const query = Object.keys(parsed.query).length > 0 ? parsed.query : undefined;
      router.push({
        pathname: parsed.pathname as AppPathname,
        ...(parsed.params ? { params: parsed.params } : {}),
        ...(query ? { query } : {}),
      } as never);
    },
    [router],
  );

  const clearGuideQuery = useCallback(() => {
    const guide = searchParams.get("guide");
    if (!guide) return;
    setIgnoreGuideParam(guide);
    const nextQuery: Record<string, string> = {};
    searchParams.forEach((value, key) => {
      if (key !== "guide") nextQuery[key] = value;
    });
    router.replace({
      pathname: pathname as AppPathname,
      ...(Object.keys(nextQuery).length > 0 ? { query: nextQuery } : {}),
    } as never);
  }, [pathname, router, searchParams]);

  /**
   * Continuous walkthrough only — never opens the checklist.
   * Checklist is chip / openModal only.
   */
  const advancingRef = useRef(false);
  /** Suppress live-fact auto-advance after a manual continue from this step. */
  const autoAdvancedForStepRef = useRef<string | null>(null);
  const finishAdvance = useCallback(() => {
    advancingRef.current = false;
    setPendingTourStep(null);
  }, []);

  const browseToCatalogStep = useCallback(
    (target: SetupGuideStepDef) => {
      if (advancingRef.current) return;
      advancingRef.current = true;
      setIgnoreGuideParam(null);
      applyOptimisticTour(target);
      setHighlightedStepId(null);
      setModalOpen(false);
      setStepJustCompleted(false);
      setPendingTourStep(target);
      void startSetupGuideTourAction({
        track: target.track,
        stepId: target.id as SetupGuideStepId,
      }).then((result) => {
        applyResult(result);
        if (!result.ok) {
          console.error("[setup-guide] start tour persist failed", result);
        }
      });
      const href = resolveSetupGuideTourHref(target);
      pushTourHref(href);
    },
    [applyOptimisticTour, applyResult, pushTourHref],
  );

  const goToPreviousTip = useCallback(() => {
    if (!activeStep) return;
    if (canRetreatPhase) {
      retreatTourPhase();
      return;
    }
    const prev = previousCatalogStep({
      fromStepId: activeStep.id,
      facts: liveFactsRef.current,
      isWorkspaceAdmin: isAdminRef.current,
    });
    if (prev) browseToCatalogStep(prev);
  }, [activeStep, canRetreatPhase, retreatTourPhase, browseToCatalogStep]);

  const goToNextTip = useCallback(() => {
    if (!activeStep || !tourPhase) return;
    if (isActionGatedPhase(activeStep.id as SetupGuideStepId, tourPhase)) {
      setTourAdvanceBlocked(true);
      return;
    }
    if (canAdvancePhaseOnly) {
      advanceTourPhase();
      return;
    }
    const next = nextCatalogStep({
      fromStepId: activeStep.id,
      facts: liveFactsRef.current,
      isWorkspaceAdmin: isAdminRef.current,
    });
    if (next) browseToCatalogStep(next);
  }, [
    activeStep,
    tourPhase,
    canAdvancePhaseOnly,
    advanceTourPhase,
    browseToCatalogStep,
  ]);

  const continueTourFrom = useCallback(
    async (input: {
      fromStepId: SetupGuideStepId;
      mark: boolean;
      href?: string;
      /** When true, skip tips that are already complete (live-fact auto-advance). */
      skipCompleted?: boolean;
    }) => {
      if (advancingRef.current) {
        console.warn("[setup-guide] continue ignored — advance already in flight");
        return;
      }
      advancingRef.current = true;
      // Block the 900ms live-fact auto-advance for this step (avoid double jump).
      autoAdvancedForStepRef.current = input.fromStepId;
      const unlock = window.setTimeout(() => {
        finishAdvance();
      }, 20000);
      try {
        const step = getSetupStepById(input.fromStepId);
        if (!step) {
          console.error("[setup-guide] continue: unknown step", input.fromStepId);
          finishAdvance();
          return;
        }

        let nextMarked = [...markedRef.current];
        let facts = liveFactsRef.current;

        if (input.mark && !nextMarked.includes(input.fromStepId)) {
          const result = await markSetupGuideStepAction(input.fromStepId);
          if (result.ok) {
            applyResult(result);
            nextMarked = [...result.progress.markedStepIds];
            facts = result.liveFacts;
            markedRef.current = nextMarked;
            liveFactsRef.current = facts;
          }
          // If mark fails, still move to the next tip.
        }

        const next = input.skipCompleted
          ? nextTourStep({
              fromStepId: input.fromStepId,
              facts,
              markedStepIds: nextMarked.includes(input.fromStepId)
                ? nextMarked
                : [...nextMarked, input.fromStepId],
              isWorkspaceAdmin: isAdminRef.current,
            })
          : nextCatalogStep({
              fromStepId: input.fromStepId,
              facts,
              isWorkspaceAdmin: isAdminRef.current,
            });

        setHighlightedStepId(null);
        setModalOpen(false);
        setStepJustCompleted(false);

        if (!next) {
          finishAdvance();
          const paused = await pauseSetupGuideTourAction();
          applyResult(paused);
          const track = step.track;
          setModalTrack(track);
          setModalOpen(true);
          return;
        }

        // Handoff href (e.g. object → create-field) only when it matches next tip.
        const handoffHref =
          input.href && next.id === "create-field" ? input.href : undefined;
        const href = resolveSetupGuideTourHref(next, handoffHref);
        applyOptimisticTour(next);
        setPendingTourStep(next);
        pushTourHref(href);
      } catch (error) {
        console.error("[setup-guide] continue failed", error);
        finishAdvance();
      } finally {
        window.clearTimeout(unlock);
      }
    },
    [applyOptimisticTour, applyResult, pushTourHref, finishAdvance],
  );

  // Activate the next tip only after its page is loaded (avoids coachmark on wrong route).
  useEffect(() => {
    if (!pendingTourStep) return;
    if (!isSetupGuideStepPath(pendingTourStep, logicalPath)) return;

    const step = pendingTourStep;
    void startSetupGuideTourAction({
      track: step.track,
      stepId: step.id as SetupGuideStepId,
    }).then((started) => {
      applyResult(started);
      if (!started.ok) {
        console.error("[setup-guide] start next step failed", started);
      }
      finishAdvance();
    });
  }, [pendingTourStep, logicalPath, applyResult, finishAdvance]);

  // Prod remounts the shell after locale navigation; `?guide=` restores the tip.
  useEffect(() => {
    if (!enabled) return;
    const raw = searchParams.get("guide");
    if (!raw) return;
    const step = getSetupStepById(raw);
    if (!step || !isSetupGuideStepPath(step, logicalPath)) return;
    if (ignoreGuideParam === raw) return;
    if (progress?.tourActive && progress.activeStepId === step.id) return;
    if (pendingTourStep?.id === step.id) return;
    applyOptimisticTour(step);
    setPendingTourStep(step);
  }, [
    enabled,
    searchParams,
    logicalPath,
    ignoreGuideParam,
    progress?.tourActive,
    progress?.activeStepId,
    pendingTourStep?.id,
    applyOptimisticTour,
  ]);

  const continueTourFromRef = useRef(continueTourFrom);
  useEffect(() => {
    continueTourFromRef.current = continueTourFrom;
  });

  // Recover if DB still points at a removed/invalid step id.
  useEffect(() => {
    if (!enabled || !progress?.tourActive || !progress.activeStepId) return;
    if (getSetupStepById(progress.activeStepId)) return;

    const track =
      progress.activeTrack === "admin" || progress.activeTrack === "member"
        ? progress.activeTrack
        : isWorkspaceAdmin
          ? "admin"
          : "member";
    const fallback =
      nextIncompleteStep(track, liveFactsRef.current, markedRef.current) ??
      getStepsForTrack(track).find((step) =>
        isStepApplicable(step, liveFactsRef.current),
      ) ??
      null;

    startTransition(async () => {
      if (!fallback) {
        applyResult(await pauseSetupGuideTourAction());
        return;
      }
      setPendingTourStep(fallback);
      pushTourHref(resolveSetupGuideTourHref(fallback));
    });
  }, [
    enabled,
    progress?.tourActive,
    progress?.activeStepId,
    progress?.activeTrack,
    isWorkspaceAdmin,
    applyResult,
    pushTourHref,
  ]);

  const startTour = useCallback(
    (track: SetupGuideTrack, stepId?: SetupGuideStepId) => {
      let target =
        stepId != null
          ? getSetupStepById(stepId)
          : highlightedStepId != null
            ? getSetupStepById(highlightedStepId)
            : null;
      if (
        !stepId &&
        target &&
        isStepComplete(target, liveFactsRef.current, markedRef.current)
      ) {
        target = null;
      }
      if (!target) {
        target = nextIncompleteStep(
          track,
          liveFactsRef.current,
          markedRef.current,
        );
      }

      if (!target) {
        startTransition(async () => {
          applyResult(await dismissSetupGuideIntroAction(track));
          setHighlightedStepId(null);
          setModalTrack(track);
          setModalOpen(true);
        });
        return;
      }
      browseToCatalogStep(target);
    },
    [applyResult, highlightedStepId, browseToCatalogStep],
  );

  const skipStep = useCallback((stepId: SetupGuideStepId) => {
    // Catalog order — always move tip → tip.
    void continueTourFromRef.current({ fromStepId: stepId, mark: true });
  }, []);

  const completeStepAndContinueTour = useCallback(
    (stepId: SetupGuideStepId, options?: { href?: string }) => {
      setStepJustCompleted(true);
      void continueTourFromRef.current({
        fromStepId: stepId,
        mark: true,
        href: options?.href,
      });
    },
    [],
  );

  const nextStep = useCallback(() => {
    const step = activeStep;
    if (!step) {
      console.warn("[setup-guide] Continue pressed with no active step");
      return;
    }
    if (
      tourPhase &&
      isActionGatedPhase(step.id as SetupGuideStepId, tourPhase)
    ) {
      setTourAdvanceBlocked(true);
      return;
    }
    // Continuer = next catalog tip (even if already complete). Never skipCompleted.
    void continueTourFromRef.current({
      fromStepId: step.id as SetupGuideStepId,
      mark: true,
    });
  }, [activeStep, tourPhase]);

  const closeTour = useCallback(() => {
    startTransition(async () => {
      clearGuideQuery();
      setPendingTourStep(null);
      setHighlightedStepId(null);
      setModalOpen(false);
      applyResult(await pauseSetupGuideTourAction());
    });
  }, [applyResult, clearGuideQuery]);

  const dismissLater = useCallback(
    (track: SetupGuideTrack) => {
      startTransition(async () => {
        applyResult(await dismissSetupGuideIntroAction(track));
        setHighlightedStepId(null);
        setModalOpen(false);
      });
    },
    [applyResult],
  );

  const finishAdminAndOpenMember = useCallback(() => {
    startTransition(async () => {
      applyResult(await completeAdminTrackAndOpenMemberAction());
      setHighlightedStepId(null);
      setModalTrack("member");
      setModalOpen(true);
    });
  }, [applyResult]);

  const refreshLiveFacts = useCallback(() => {
    startTransition(async () => {
      applyResult(await refreshSetupGuideSnapshotAction());
    });
  }, [applyResult]);

  // One-shot auto-advance when a live fact flips true during this step visit.
  const stepEnterFactRef = useRef<{ stepId: string; alreadyDone: boolean } | null>(
    null,
  );

  useEffect(() => {
    if (!activeStep?.liveFact) {
      stepEnterFactRef.current = null;
      return;
    }
    const factOn = Boolean(liveFacts[activeStep.liveFact]);
    stepEnterFactRef.current = {
      stepId: activeStep.id,
      alreadyDone: factOn,
    };
    // New step visit — allow one auto-advance for this id (unless continue already ran).
    if (autoAdvancedForStepRef.current !== activeStep.id) {
      autoAdvancedForStepRef.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- snapshot on step change only
  }, [activeStep?.id]);

  const activeStepLiveFactDone = Boolean(
    activeStep?.liveFact && liveFacts[activeStep.liveFact],
  );

  useEffect(() => {
    if (!tourActive || !activeStep?.liveFact) return;
    if (advancingRef.current) return;
    if (!activeStepLiveFactDone) return;

    const entry = stepEnterFactRef.current;
    if (entry?.stepId === activeStep.id && entry.alreadyDone) return;
    if (autoAdvancedForStepRef.current === activeStep.id) return;

    const stepId = activeStep.id as SetupGuideStepId;
    // Mid-sequence remaining tips (e.g. google-calendar disconnect) — do not skip catalog.
    const next =
      tourPhase != null ? nextPhase(stepId, tourPhase) : null;
    if (next) {
      autoAdvancedForStepRef.current = activeStep.id;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- live fact flips mid-sequence → next tip
      setStepJustCompleted(true);
      setTourAdvanceBlocked(false);
      setTourPhaseState(next);
      return;
    }

    autoAdvancedForStepRef.current = activeStep.id;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot celebrate before catalog advance
    setStepJustCompleted(true);
    setTourAdvanceBlocked(false);

    // Last tip of the tour — wait for Finish (do not close abruptly).
    const hasMoreCatalog =
      nextCatalogStep({
        fromStepId: stepId,
        facts: liveFactsRef.current,
        isWorkspaceAdmin: isAdminRef.current,
      }) != null;
    if (!hasMoreCatalog) {
      return;
    }

    const timer = window.setTimeout(() => {
      if (advancingRef.current) return;
      void continueTourFromRef.current({
        fromStepId: stepId,
        mark: true,
        skipCompleted: true,
      });
    }, 900);

    return () => window.clearTimeout(timer);
  }, [
    tourActive,
    activeStep?.id,
    activeStep?.liveFact,
    activeStepLiveFactDone,
    tourPhase,
  ]);

  const tourNavigating = isSetupGuideTourNavigating(pendingTourStep, logicalPath);

  const value = useMemo<SetupGuideContextValue>(
    () => ({
      enabled,
      isWorkspaceAdmin,
      progress,
      liveFacts,
      modalOpen,
      modalTrack,
      highlightedStepId,
      pending,
      overall,
      adminProgress,
      memberProgress,
      activeStep,
      tourActive,
      tourPhase,
      tourAnchor,
      stepJustCompleted,
      tourNavigating,
      openModal,
      closeModal,
      startTour,
      skipStep,
      completeStepAndContinueTour,
      nextStep,
      goToPreviousTip,
      goToNextTip,
      canGoToPreviousTip,
      canGoToNextTip,
      tourStepPosition,
      setTourPhase,
      advanceTourPhase,
      hasNextTourPhase,
      canAdvancePhaseOnly,
      tourAdvanceBlocked,
      isLastCatalogStep,
      closeTour,
      dismissLater,
      finishAdminAndOpenMember,
      refreshLiveFacts,
    }),
    [
      enabled,
      isWorkspaceAdmin,
      progress,
      liveFacts,
      modalOpen,
      modalTrack,
      highlightedStepId,
      pending,
      overall,
      adminProgress,
      memberProgress,
      activeStep,
      tourActive,
      tourPhase,
      tourAnchor,
      stepJustCompleted,
      tourNavigating,
      openModal,
      closeModal,
      startTour,
      skipStep,
      completeStepAndContinueTour,
      nextStep,
      goToPreviousTip,
      goToNextTip,
      canGoToPreviousTip,
      canGoToNextTip,
      tourStepPosition,
      setTourPhase,
      advanceTourPhase,
      hasNextTourPhase,
      canAdvancePhaseOnly,
      tourAdvanceBlocked,
      isLastCatalogStep,
      closeTour,
      dismissLater,
      finishAdminAndOpenMember,
      refreshLiveFacts,
    ],
  );

  return (
    <SetupGuideContext.Provider value={value}>{children}</SetupGuideContext.Provider>
  );
}

export function useSetupGuide(): SetupGuideContextValue {
  const ctx = useContext(SetupGuideContext);
  if (!ctx) {
    return {
      enabled: false,
      isWorkspaceAdmin: false,
      progress: null,
      liveFacts: emptyLiveFacts(),
      modalOpen: false,
      modalTrack: "member",
      highlightedStepId: null,
      pending: false,
      overall: { completed: 0, total: 0, percent: 100 },
      adminProgress: { completed: 0, total: 0, percent: 100 },
      memberProgress: { completed: 0, total: 0, percent: 100 },
      activeStep: null,
      tourActive: false,
      tourPhase: null,
      tourAnchor: null,
      stepJustCompleted: false,
      tourNavigating: false,
      openModal: () => {},
      closeModal: () => {},
      startTour: () => {},
      skipStep: () => {},
      completeStepAndContinueTour: () => {},
      nextStep: () => {},
      goToPreviousTip: () => {},
      goToNextTip: () => {},
      canGoToPreviousTip: false,
      canGoToNextTip: false,
      tourStepPosition: null,
      setTourPhase: () => {},
      advanceTourPhase: () => {},
      hasNextTourPhase: false,
      canAdvancePhaseOnly: false,
      tourAdvanceBlocked: false,
      isLastCatalogStep: false,
      closeTour: () => {},
      dismissLater: () => {},
      finishAdminAndOpenMember: () => {},
      refreshLiveFacts: () => {},
    };
  }
  return ctx;
}
