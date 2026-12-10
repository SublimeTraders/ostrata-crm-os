import { describe, expect, it } from "vitest";

import { isSeatGateExemptPath } from "@/lib/workspace/seat-access-paths";

describe("isSeatGateExemptPath", () => {
  it("allows billing in en and fr", () => {
    expect(isSeatGateExemptPath("/dashboard/billing")).toBe(true);
    expect(isSeatGateExemptPath("/fr/tableau-de-bord/facturation")).toBe(true);
  });

  it("allows personal space", () => {
    expect(isSeatGateExemptPath("/dashboard/personal/settings")).toBe(true);
    expect(isSeatGateExemptPath("/fr/tableau-de-bord/personnel/parametres")).toBe(
      true,
    );
  });

  it("allows onboarding payment and plans", () => {
    expect(isSeatGateExemptPath("/onboarding/payment")).toBe(true);
    expect(isSeatGateExemptPath("/fr/prise-en-main/paiement")).toBe(true);
    expect(isSeatGateExemptPath("/onboarding/plans")).toBe(true);
    expect(isSeatGateExemptPath("/fr/prise-en-main/offres")).toBe(true);
    // Legacy trial bookmark stays exempt (page redirects).
    expect(isSeatGateExemptPath("/onboarding/trial")).toBe(true);
    expect(isSeatGateExemptPath("/fr/prise-en-main/essai")).toBe(true);
  });
});
