/** Pure placement for setup-guide coachmark tip (desktop + mobile). */

export type CoachmarkTargetRect = {
  top: number;
  left: number;
  width: number;
  height: number;
};

export type CoachmarkTipPlacement = {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  /**
   * Tip position relative to target → caret points toward target.
   * Null = docked bottom sheet (last-resort mobile only).
   */
  side: "below" | "above" | "left" | "right" | null;
  /** Caret offset along the tip edge facing the target. */
  caretOffset: number;
  /** Bottom-sheet style when no bubble gutter fits. */
  docked: boolean;
};

export const COACHMARK_TIP_GAP = 12;
export const COACHMARK_CARET_SIZE = 10;
export const COACHMARK_EDGE = 12;
export const COACHMARK_DESKTOP_TIP_WIDTH = 320;
/** Minimum usable bubble height before falling back to dock. */
export const COACHMARK_MIN_BUBBLE = 112;

export function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(n, max));
}

/**
 * Re-center a left/right tip on the target using the tip’s real rendered height
 * so the caret lines up with the field (estimate often too short for long tips).
 */
export function alignSideCoachmarkTip(input: {
  tip: CoachmarkTipPlacement;
  tipHeight: number;
  target: CoachmarkTargetRect;
  viewportHeight: number;
}): CoachmarkTipPlacement {
  if (input.tip.side !== "left" && input.tip.side !== "right") {
    return input.tip;
  }
  const tipHeight = Math.max(COACHMARK_MIN_BUBBLE, input.tipHeight);
  const targetCenterY = input.target.top + input.target.height / 2;
  const top = clamp(
    targetCenterY - tipHeight / 2,
    COACHMARK_EDGE,
    Math.max(COACHMARK_EDGE, input.viewportHeight - COACHMARK_EDGE - tipHeight),
  );
  const caretOffset = clamp(
    targetCenterY - top,
    COACHMARK_CARET_SIZE + 8,
    Math.max(COACHMARK_CARET_SIZE + 8, tipHeight - COACHMARK_CARET_SIZE - 8),
  );
  return { ...input.tip, top, caretOffset };
}

/**
 * How far to scroll (positive = page down) so the target’s vertical center
 * lands in the middle of the viewport.
 */
export function scrollDeltaToCenterTarget(input: {
  targetTop: number;
  targetHeight: number;
  viewportHeight: number;
}): number {
  const targetCenter = input.targetTop + input.targetHeight / 2;
  const viewportCenter = input.viewportHeight / 2;
  return targetCenter - viewportCenter;
}

/**
 * How far to scroll (positive = page down) so a mobile tip can sit above the
 * target without covering it. Returns 0 when already clear.
 */
export function mobileScrollDeltaForTipAbove(input: {
  targetTop: number;
  tipHeight: number;
  viewportHeight: number;
}): number {
  const preferred = Math.min(
    input.tipHeight || 200,
    Math.floor(input.viewportHeight * 0.42),
  );
  const reserve =
    preferred + COACHMARK_TIP_GAP + COACHMARK_CARET_SIZE + COACHMARK_EDGE;
  if (input.targetTop >= reserve) return 0;
  // Move target down on screen → scroll document up (negative delta).
  return input.targetTop - reserve;
}

export function placeCoachmarkTip(input: {
  target: CoachmarkTargetRect;
  tipHeight: number;
  isMobile: boolean;
  viewport: { width: number; height: number };
}): CoachmarkTipPlacement {
  const { target, tipHeight, isMobile } = input;
  const vw = input.viewport.width;
  const vh = input.viewport.height;

  if (isMobile) {
    return placeMobileTip({ target, tipHeight, vw, vh });
  }

  return placeDesktopTip({ target, tipHeight, vw, vh });
}

/**
 * Place tip outside a host/target in viewport coords.
 * Desktop: prefer side flush against `flushAgainst` (host for modals, target for field highlight).
 * Mobile: above/below.
 */
export function placeCoachmarkTipOutsideHost(input: {
  target: CoachmarkTargetRect;
  host: CoachmarkTargetRect;
  tipHeight: number;
  isMobile: boolean;
  viewport: { width: number; height: number };
  /** What the tip should touch. Default `host` (modal card). Use `target` for inline fields. */
  flushAgainst?: "host" | "target";
}): CoachmarkTipPlacement {
  const { target, host, tipHeight, isMobile } = input;
  const flush = input.flushAgainst ?? "host";
  const edge = flush === "target" ? target : host;
  const vw = input.viewport.width;
  const vh = input.viewport.height;
  const tipWidth = isMobile
    ? Math.min(vw - COACHMARK_EDGE * 2, Math.max(280, COACHMARK_DESKTOP_TIP_WIDTH))
    : Math.min(COACHMARK_DESKTOP_TIP_WIDTH, vw - COACHMARK_EDGE * 2);
  const preferred = tipHeight || 200;
  // Side placement sits flush (touches edge). Caret overlaps the shared edge.
  const spaceLeft = edge.left - COACHMARK_EDGE;
  const spaceRight = vw - (edge.left + edge.width) - COACHMARK_EDGE;
  const spaceAbove = edge.top - COACHMARK_TIP_GAP - COACHMARK_EDGE;
  const spaceBelow =
    vh - (edge.top + edge.height) - COACHMARK_TIP_GAP - COACHMARK_EDGE;

  const targetCenterY = target.top + target.height / 2;
  const targetCenterX = target.left + target.width / 2;

  const horizontal = (
    side: "left" | "right",
    avail: number,
  ): CoachmarkTipPlacement | null => {
    if (avail < 200) return null;
    const maxHeight = Math.min(Math.floor(vh * 0.55), vh - COACHMARK_EDGE * 2);
    const measured = Math.min(preferred, maxHeight);
    const width = Math.min(tipWidth, avail);
    const top = clamp(
      targetCenterY - measured / 2,
      COACHMARK_EDGE,
      vh - COACHMARK_EDGE - measured,
    );
    // Flush against host (modal) or target (highlighted field).
    // Leave CARET_SIZE so the caret tip touches the edge instead of sitting inside it.
    const left =
      side === "right"
        ? edge.left + edge.width + COACHMARK_CARET_SIZE
        : edge.left - width - COACHMARK_CARET_SIZE;
    if (left < COACHMARK_EDGE - 4 || left + width > vw - COACHMARK_EDGE + 4) {
      if (left + width > vw - 4 && side === "right") return null;
      if (left < 4 && side === "left") return null;
    }
    const caretOffset = clamp(
      targetCenterY - top,
      COACHMARK_CARET_SIZE + 8,
      measured - COACHMARK_CARET_SIZE - 8,
    );
    return {
      top,
      left,
      width,
      maxHeight,
      side,
      caretOffset,
      docked: false,
    };
  };

  const vertical = (
    side: "above" | "below",
    avail: number,
  ): CoachmarkTipPlacement | null => {
    if (avail < COACHMARK_MIN_BUBBLE) return null;
    const maxHeight = Math.min(
      Math.floor(vh * 0.42),
      Math.max(COACHMARK_MIN_BUBBLE, avail - COACHMARK_CARET_SIZE),
    );
    const measured = Math.min(preferred, maxHeight);
    // Leave CARET_SIZE so the caret tip touches the edge instead of sitting inside it.
    const top =
      side === "above"
        ? edge.top - measured - COACHMARK_CARET_SIZE
        : edge.top + edge.height + COACHMARK_CARET_SIZE;
    if (top < COACHMARK_EDGE || top + measured > vh - COACHMARK_EDGE) {
      return null;
    }
    const left = clamp(
      targetCenterX - tipWidth / 2,
      COACHMARK_EDGE,
      vw - tipWidth - COACHMARK_EDGE,
    );
    const caretOffset = clamp(
      targetCenterX - left,
      COACHMARK_CARET_SIZE + 8,
      tipWidth - COACHMARK_CARET_SIZE - 8,
    );
    return {
      top,
      left,
      width: tipWidth,
      maxHeight,
      side,
      caretOffset,
      docked: false,
    };
  };

  if (!isMobile) {
    // Beside a field: prefer the side away from the form center so the tip
    // sits outside the card when possible, still flush to the highlight.
    if (flush === "target") {
      const preferRight =
        target.left + target.width / 2 >= host.left + host.width / 2;
      return (
        (preferRight
          ? horizontal("right", spaceRight) ?? horizontal("left", spaceLeft)
          : horizontal("left", spaceLeft) ?? horizontal("right", spaceRight)) ??
        vertical("above", spaceAbove) ??
        vertical("below", spaceBelow) ??
        {
          top: vh - Math.min(preferred, Math.floor(vh * 0.36)) - COACHMARK_EDGE,
          left: COACHMARK_EDGE,
          width: vw - COACHMARK_EDGE * 2,
          maxHeight: Math.min(Math.floor(vh * 0.36), vh - COACHMARK_EDGE * 2),
          side: null,
          caretOffset: (vw - COACHMARK_EDGE * 2) / 2,
          docked: true,
        }
      );
    }

    // Modal host: prefer right, then left.
    return (
      horizontal("right", spaceRight) ??
      horizontal("left", spaceLeft) ??
      vertical("above", spaceAbove) ??
      vertical("below", spaceBelow) ??
      {
        top: vh - Math.min(preferred, Math.floor(vh * 0.36)) - COACHMARK_EDGE,
        left: COACHMARK_EDGE,
        width: vw - COACHMARK_EDGE * 2,
        maxHeight: Math.min(Math.floor(vh * 0.36), vh - COACHMARK_EDGE * 2),
        side: null,
        caretOffset: (vw - COACHMARK_EDGE * 2) / 2,
        docked: true,
      }
    );
  }

  // Mobile: above/below — sides are too tight.
  return (
    vertical("above", spaceAbove) ??
    vertical("below", spaceBelow) ??
    {
      top: vh - Math.min(preferred, Math.floor(vh * 0.36)) - COACHMARK_EDGE,
      left: COACHMARK_EDGE,
      width: vw - COACHMARK_EDGE * 2,
      maxHeight: Math.min(Math.floor(vh * 0.36), vh - COACHMARK_EDGE * 2),
      side: null,
      caretOffset: (vw - COACHMARK_EDGE * 2) / 2,
      docked: true,
    }
  );
}

function placeMobileTip(input: {
  target: CoachmarkTargetRect;
  tipHeight: number;
  vw: number;
  vh: number;
}): CoachmarkTipPlacement {
  const { target, tipHeight, vw, vh } = input;
  const tipWidth = vw - COACHMARK_EDGE * 2;
  const preferred = tipHeight || 200;
  const spaceBelow =
    vh - (target.top + target.height) - COACHMARK_TIP_GAP - COACHMARK_EDGE;
  const spaceAbove = target.top - COACHMARK_TIP_GAP - COACHMARK_EDGE;

  // Connect cards are tall; tip above keeps the CTA (bottom of card) free.
  const tallTarget = target.height > 140;
  const preferAbove =
    tallTarget || target.top + target.height / 2 > vh * 0.42;

  const targetCenterX = target.left + target.width / 2;

  const bubble = (
    side: "above" | "below",
    avail: number,
  ): CoachmarkTipPlacement => {
    const maxHeight = Math.min(
      Math.floor(vh * 0.48),
      Math.max(COACHMARK_MIN_BUBBLE, avail - COACHMARK_CARET_SIZE),
    );
    const measured = Math.min(preferred, maxHeight);
    let top: number;
    if (side === "below") {
      top = clamp(
        target.top + target.height + COACHMARK_TIP_GAP,
        COACHMARK_EDGE,
        vh - COACHMARK_EDGE - measured,
      );
    } else {
      top = clamp(
        target.top - COACHMARK_TIP_GAP - measured,
        COACHMARK_EDGE,
        vh - COACHMARK_EDGE - measured,
      );
    }
    const left = COACHMARK_EDGE;
    const caretOffset = clamp(
      targetCenterX - left,
      COACHMARK_CARET_SIZE + 8,
      tipWidth - COACHMARK_CARET_SIZE - 8,
    );
    return {
      top,
      left,
      width: tipWidth,
      maxHeight,
      side,
      caretOffset,
      docked: false,
    };
  };

  if (preferAbove && spaceAbove >= COACHMARK_MIN_BUBBLE) {
    return bubble("above", spaceAbove);
  }
  if (spaceBelow >= COACHMARK_MIN_BUBBLE) {
    return bubble("below", spaceBelow);
  }
  if (spaceAbove >= COACHMARK_MIN_BUBBLE) {
    return bubble("above", spaceAbove);
  }

  // Last resort: dock opposite the target so the spotlight stays free.
  const maxHeight = Math.min(Math.floor(vh * 0.36), vh - COACHMARK_EDGE * 2);
  const height = Math.min(preferred || maxHeight, maxHeight);
  const targetMid = target.top + target.height / 2;
  if (targetMid < vh * 0.5) {
    // Target in upper half → dock bottom.
    return {
      top: vh - height - COACHMARK_EDGE,
      left: COACHMARK_EDGE,
      width: tipWidth,
      maxHeight,
      side: null,
      caretOffset: tipWidth / 2,
      docked: true,
    };
  }
  // Target in lower half → tip at top (still a bubble pointing down).
  return bubble("above", Math.max(spaceAbove, COACHMARK_MIN_BUBBLE));
}

function placeDesktopTip(input: {
  target: CoachmarkTargetRect;
  tipHeight: number;
  vw: number;
  vh: number;
}): CoachmarkTipPlacement {
  const { target, tipHeight, vw, vh } = input;
  const tipWidth = Math.min(COACHMARK_DESKTOP_TIP_WIDTH, vw - COACHMARK_EDGE * 2);
  const maxHeight = Math.min(Math.floor(vh * 0.55), vh - COACHMARK_EDGE * 2);
  const measured = Math.min(tipHeight || 200, maxHeight);
  const needV = measured + COACHMARK_CARET_SIZE;
  const minSideWidth = 220;

  const spaceBelow =
    vh - (target.top + target.height) - COACHMARK_TIP_GAP - COACHMARK_EDGE;
  const spaceAbove = target.top - COACHMARK_TIP_GAP - COACHMARK_EDGE;
  const spaceRight =
    vw - (target.left + target.width) - COACHMARK_TIP_GAP - COACHMARK_EDGE;
  const spaceLeft = target.left - COACHMARK_TIP_GAP - COACHMARK_EDGE;
  const verticalTight =
    Math.max(spaceBelow, spaceAbove) < needV + 40 ||
    target.height > vh * 0.45 ||
    Math.min(spaceBelow, spaceAbove) < 56;

  type Candidate = {
    side: "below" | "above" | "left" | "right";
    score: number;
  };

  const candidates: Candidate[] = [];

  if (spaceRight >= minSideWidth + COACHMARK_CARET_SIZE) {
    candidates.push({
      side: "right",
      score: spaceRight + (verticalTight ? 500 : 20),
    });
  }
  if (spaceLeft >= minSideWidth + COACHMARK_CARET_SIZE) {
    candidates.push({
      side: "left",
      score: spaceLeft + (verticalTight ? 480 : 10),
    });
  }
  if (spaceBelow >= needV) {
    candidates.push({
      side: "below",
      score: spaceBelow + (verticalTight ? 0 : 40),
    });
  }
  if (spaceAbove >= needV) {
    candidates.push({ side: "above", score: spaceAbove });
  }

  if (candidates.length === 0) {
    if (spaceRight >= spaceLeft && spaceRight > 80) {
      candidates.push({ side: "right", score: spaceRight });
    } else if (spaceLeft > 80) {
      candidates.push({ side: "left", score: spaceLeft });
    } else {
      const fallback: Candidate[] = [
        { side: "below", score: spaceBelow },
        { side: "above", score: spaceAbove },
        { side: "right", score: spaceRight },
        { side: "left", score: spaceLeft },
      ];
      fallback.sort((a, b) => b.score - a.score);
      candidates.push(fallback[0]!);
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const side = candidates[0]!.side;

  const targetCenterX = target.left + target.width / 2;
  const targetCenterY = target.top + target.height / 2;

  if (side === "below" || side === "above") {
    const left = clamp(
      targetCenterX - tipWidth / 2,
      COACHMARK_EDGE,
      vw - tipWidth - COACHMARK_EDGE,
    );
    const top =
      side === "below"
        ? clamp(
            target.top + target.height + COACHMARK_TIP_GAP,
            COACHMARK_EDGE,
            vh - COACHMARK_EDGE - measured,
          )
        : clamp(
            target.top - COACHMARK_TIP_GAP - measured,
            COACHMARK_EDGE,
            vh - COACHMARK_EDGE - measured,
          );
    const caretOffset = clamp(
      targetCenterX - left,
      COACHMARK_CARET_SIZE + 8,
      tipWidth - COACHMARK_CARET_SIZE - 8,
    );
    return {
      top,
      left,
      width: tipWidth,
      maxHeight,
      side,
      caretOffset,
      docked: false,
    };
  }

  const gutter = side === "right" ? spaceRight : spaceLeft;
  const width = Math.min(tipWidth, Math.max(minSideWidth, gutter));
  const top = clamp(
    targetCenterY - measured / 2,
    COACHMARK_EDGE,
    vh - COACHMARK_EDGE - measured,
  );
  const left =
    side === "right"
      ? clamp(
          target.left + target.width + COACHMARK_TIP_GAP,
          COACHMARK_EDGE,
          vw - width - COACHMARK_EDGE,
        )
      : clamp(
          target.left - COACHMARK_TIP_GAP - width,
          COACHMARK_EDGE,
          vw - width - COACHMARK_EDGE,
        );
  const caretOffset = clamp(
    targetCenterY - top,
    COACHMARK_CARET_SIZE + 8,
    measured - COACHMARK_CARET_SIZE - 8,
  );
  return {
    top,
    left,
    width,
    maxHeight,
    side,
    caretOffset,
    docked: false,
  };
}
