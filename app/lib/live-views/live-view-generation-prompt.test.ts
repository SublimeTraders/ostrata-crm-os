import { describe, expect, it } from "vitest";

import { getLiveViewGenerationPrompt } from "@/lib/ai/live-view-system-prompt";
import { buildGenerationUserPrompt } from "@/lib/live-views/live-view-generation-prompt";

describe("live-view-generation-prompt", () => {
  it("includes French reinforcement when locale is fr", () => {
    const prompt = buildGenerationUserPrompt({
      locale: "fr",
      userPrompt: "Tableau de bord des affaires",
      datasetCatalog: "",
      bindingInstructions: "## Catalogue",
    });

    expect(prompt).toContain("Demande utilisateur: Tableau de bord des affaires");
    expect(prompt).toContain("Rédigez tout le contenu visible");
    expect(prompt).toContain("Clés graphiques et jeux de données");
    expect(prompt).toContain("Générez maintenant le document HTML");
  });

  it("uses English scaffolding when locale is en", () => {
    const prompt = buildGenerationUserPrompt({
      locale: "en",
      userPrompt: "Deals dashboard",
      datasetCatalog: "",
      bindingInstructions: "## Catalog",
    });

    expect(prompt).toContain("User request: Deals dashboard");
    expect(prompt).not.toContain("Rédigez tout le contenu visible");
    expect(prompt).toContain("Chart & dataset keys");
  });
});

describe("live-view-system-prompt locale", () => {
  it("prepends French instruction block for fr generation prompt", () => {
    const prompt = getLiveViewGenerationPrompt("fr");
    expect(prompt).toContain("Langue de l'interface");
    expect(prompt).toContain("français (fr-FR)");
  });
});
