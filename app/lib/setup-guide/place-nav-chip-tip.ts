/** Pure placement for the setup-guide nav-chip hover tooltip. */

export const NAV_CHIP_TIP_EDGE = 8;
export const NAV_CHIP_TIP_GAP = 10;
export const NAV_CHIP_CARET = 8;

export type NavChipTipPlacement = {
  top: number;
  left: number;
  width: number;
  caretLeft: number;
};

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(n, max));
}

/**
 * Center the tip under the chip, then clamp to the viewport.
 * Width is explicit so `position: fixed` + `left` cannot shrink-to-fit
 * against the remaining space on the right (clips text, shifts the body).
 */
export function placeNavChipTip(input: {
  anchorCenterX: number;
  anchorBottom: number;
  tipWidth: number;
  viewportWidth: number;
}): NavChipTipPlacement {
  const maxWidth = Math.max(0, input.viewportWidth - NAV_CHIP_TIP_EDGE * 2);
  const width = Math.min(Math.max(0, input.tipWidth), maxWidth);
  const left = clamp(
    input.anchorCenterX - width / 2,
    NAV_CHIP_TIP_EDGE,
    Math.max(NAV_CHIP_TIP_EDGE, input.viewportWidth - width - NAV_CHIP_TIP_EDGE),
  );
  const caretPad = NAV_CHIP_CARET + 4;
  const caretLeft = clamp(
    input.anchorCenterX - left,
    caretPad,
    Math.max(caretPad, width - caretPad),
  );
  return {
    top: input.anchorBottom + NAV_CHIP_TIP_GAP,
    left,
    width,
    caretLeft,
  };
}
