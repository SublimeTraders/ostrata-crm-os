import type { Page, Route } from "@playwright/test";

const RECHERCHE_HOST = "**/recherche-entreprises.api.gouv.fr/**";
const BODACC_HOST = "**/bodacc-datadila.opendatasoft.com/**";
const VIES_HOST = "**/ec.europa.eu/taxation_customs/vies/**";

export function skipUnlessRegistryE2EReady(test: { skip: () => void }) {
  if (!process.env.PLAYWRIGHT_TEST_EMAIL || !process.env.PLAYWRIGHT_TEST_PASSWORD) {
    test.skip();
  }
}

const DEFAULT_COMPANY = {
  siren: "552100554",
  siret: "55210055400015",
  nom_complet: "E2E Registry Co",
  nom_raison_sociale: "E2E Registry Co",
  nature_juridique: "5710",
  activite_principale: "62.01Z",
  date_creation: "2000-01-01",
  etat_administratif: "A",
  siege: {
    siret: "55210055400015",
    adresse: "1 rue de Test",
    code_postal: "75001",
    libelle_commune: "Paris",
  },
  dirigeants: [
    {
      nom: "MARTIN",
      prenoms: "Alice",
      qualite: "Directeur général",
      type_dirigeant: "personne physique",
    },
    {
      nom: "E2E HOLDING SAS",
      qualite: "Président",
      type_dirigeant: "personne morale",
    },
  ],
};

export async function mockRegistryApis(
  page: Page,
  options?: { bodaccEvents?: boolean; multiMatch?: boolean },
): Promise<void> {
  await page.route(RECHERCHE_HOST, async (route: Route) => {
    const url = route.request().url();
    if (options?.multiMatch && url.includes("q=")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          results: [
            { ...DEFAULT_COMPANY, siren: "111111111", nom_complet: "Match One" },
            { ...DEFAULT_COMPANY, siren: "222222222", nom_complet: "Match Two" },
          ],
          total_results: 2,
        }),
      });
      return;
    }
    if (
      url.includes("552100554") ||
      url.includes("q=552100554") ||
      url.includes("E2E%20Registry") ||
      url.includes("E2E+Registry")
    ) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          results: [DEFAULT_COMPANY],
          total_results: 1,
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ results: [], total_results: 0 }),
    });
  });

  await page.route(BODACC_HOST, async (route: Route) => {
    if (options?.bodaccEvents) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          total_count: 1,
          results: [
            {
              recordid: "bodacc-e2e-001",
              fields: {
                typeavis_lib: "Modification",
                dateparution: "2024-06-01",
                registre: ["552100554"],
                listepersonnes: "Changement de dénomination",
              },
            },
          ],
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ total_count: 0, results: [] }),
    });
  });

  await page.route(VIES_HOST, async (route: Route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ valid: true }),
    });
  });
}

export async function openRegistryIntegrationSettings(page: Page): Promise<void> {
  await page.goto("/dashboard/integrations/registry");
  await page.waitForLoadState("networkidle");
}

export async function enableRegistryIntegration(page: Page): Promise<void> {
  const toggle = page.locator('input[type="checkbox"]').first();
  if (!(await toggle.isChecked())) {
    await toggle.check();
  }
}

export async function fillRegistryEnrichForm(
  page: Page,
  input: { recordId?: string; siren?: string; name?: string },
): Promise<void> {
  if (input.recordId) {
    await page.getByLabel(/^company record$|^fiche société$/i).fill(input.recordId);
  }
  if (input.siren) {
    await page.getByLabel(/SIREN/i).fill(input.siren);
  }
  if (input.name) {
    await page
      .getByLabel(/search by company name|rechercher par nom de société/i)
      .fill(input.name);
  }
}
