import type { OstrataTheme } from "@/components/theme/theme-provider";
import type { StripeElementsAppearance } from "@/lib/billing/stripe-types-stub";

/** Resolve a CSS custom property to a browser `rgb()`/`rgba()` string Stripe accepts. */
function readCssColor(token: `--${string}`): string {
  const probe = document.createElement("div");
  probe.style.cssText = `position:absolute;left:-9999px;top:0;background:var(${token})`;
  document.body.appendChild(probe);
  const color = getComputedStyle(probe).backgroundColor;
  document.body.removeChild(probe);
  return color;
}

function readCssValue(token: `--${string}`): string {
  return getComputedStyle(document.documentElement).getPropertyValue(token).trim();
}

export type StripeElementsAppearanceVariant = "full" | "slim";

/**
 * Stripe Elements Appearance aligned to Ostrata design tokens.
 * Must run in the browser (reads computed CSS). Remount Elements when theme changes.
 *
 * `slim` — trial picker: no nested grey accordion chrome; inputs sit on the parent card.
 */
export function buildStripeElementsAppearance(
  theme: OstrataTheme,
  variant: StripeElementsAppearanceVariant = "full",
): StripeElementsAppearance {
  const surface2 = readCssColor("--surface-2");
  const surface1 = readCssColor("--surface-1");
  const surface0 = readCssColor("--surface-0");
  const fg1 = readCssColor("--fg-1");
  const fg3 = readCssColor("--fg-3");
  const fg4 = readCssColor("--fg-4");
  const border1 = readCssColor("--border-1");
  const border2 = readCssColor("--border-2");
  const accent = readCssColor("--accent");
  const accentSoft = readCssColor("--accent-soft");
  const danger = readCssColor("--danger");
  const radiusSm = readCssValue("--radius-sm") || "5px";
  const textMd = readCssValue("--text-md") || "14px";
  const textSm = readCssValue("--text-sm") || "13px";
  const fontSans =
    readCssValue("--font-sans") ||
    'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif';

  const slim = variant === "slim";
  // Slim sits inside our orange-bordered card — match panel surface, not grey inset.
  const canvas = slim ? surface1 : surface2;
  const fieldBg = slim ? surface0 : surface2;

  return {
    theme: theme === "dark" ? "night" : "stripe",
    labels: "above",
    variables: {
      colorPrimary: accent,
      colorBackground: canvas,
      colorText: fg1,
      colorTextSecondary: fg3,
      colorTextPlaceholder: fg4,
      colorDanger: danger,
      colorIcon: fg3,
      colorIconHover: fg1,
      tabLogoColor: theme === "dark" ? "light" : "dark",
      tabLogoSelectedColor: theme === "dark" ? "light" : "dark",
      fontFamily: fontSans,
      fontSizeBase: textMd,
      fontSizeSm: textSm,
      borderRadius: radiusSm,
      spacingUnit: "4px",
      gridRowSpacing: slim ? "12px" : "16px",
      gridColumnSpacing: "12px",
      tabSpacing: "8px",
    },
    rules: {
      ".Label": {
        color: fg3,
        fontSize: textSm,
        fontWeight: "500",
        marginBottom: "6px",
      },
      ".Input": {
        backgroundColor: fieldBg,
        border: `1px solid ${border1}`,
        boxShadow: "none",
        color: fg1,
        padding: slim ? "10px 12px" : "8px 12px",
        transition: "border-color 150ms ease, box-shadow 150ms ease",
      },
      ".Input:hover": {
        borderColor: border2,
        backgroundColor: fieldBg,
      },
      ".Input:focus": {
        borderColor: accent,
        boxShadow: `0 0 0 3px ${accentSoft}`,
        outline: "none",
      },
      ".Input--invalid": {
        borderColor: danger,
        boxShadow: "none",
      },
      ".Input--invalid:focus": {
        borderColor: danger,
        boxShadow: `0 0 0 3px ${accentSoft}`,
      },
      ".Tab": {
        backgroundColor: surface1,
        border: `1px solid ${border1}`,
        boxShadow: "none",
        color: fg1,
        padding: "12px 10px",
      },
      ".Tab:hover": {
        backgroundColor: surface2,
        color: fg1,
      },
      ".Tab--selected": {
        backgroundColor: surface2,
        borderColor: accent,
        color: fg1,
        boxShadow: `0 0 0 1px ${accent}`,
      },
      ".TabLabel": {
        color: fg1,
        fontWeight: "500",
      },
      ".TabLabel--selected": {
        color: fg1,
        fontWeight: "600",
      },
      ".TabIcon": {
        color: fg3,
      },
      ".TabIcon--selected": {
        color: accent,
        fill: accent,
      },
      // Slim: strip accordion chrome so card fields feel native to the trial card.
      ".AccordionItem": slim
        ? {
            backgroundColor: "transparent",
            border: "none",
            boxShadow: "none",
            color: fg1,
            padding: "0",
          }
        : {
            backgroundColor: surface2,
            border: `1px solid ${border1}`,
            boxShadow: "none",
            color: fg1,
          },
      ".AccordionItem:hover": slim
        ? {
            backgroundColor: "transparent",
            color: fg1,
          }
        : {
            backgroundColor: readCssColor("--surface-3"),
            color: fg1,
          },
      ".AccordionItem--selected": slim
        ? {
            backgroundColor: "transparent",
            border: "none",
            boxShadow: "none",
            color: fg1,
          }
        : {
            backgroundColor: surface2,
            borderColor: accent,
            color: fg1,
          },
      ".AccordionItemAction": slim
        ? {
            display: "none",
          }
        : {},
      ".Block": {
        backgroundColor: "transparent",
        borderColor: slim ? "transparent" : border1,
        boxShadow: "none",
        ...(slim ? { border: "none" } : {}),
      },
      ".Error": {
        color: danger,
        fontSize: textSm,
      },
      ".PickerItem": {
        backgroundColor: fieldBg,
        borderColor: border1,
        color: fg1,
      },
      ".PickerItem:hover": {
        backgroundColor: surface2,
      },
      ".CheckboxInput": {
        backgroundColor: fieldBg,
        borderColor: border1,
      },
      ".CheckboxInput--checked": {
        backgroundColor: accent,
        borderColor: accent,
      },
      ".RedirectText": {
        color: fg3,
        fontSize: textSm,
      },
      ".TermsText": {
        color: fg4,
        fontSize: textSm,
      },
    },
  };
}
