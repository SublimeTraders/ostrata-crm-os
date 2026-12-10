import { describe, expect, it } from "vitest";

import {
  isAccountDossierRequest,
  isExplicitCompanyCreateRequest,
  parseAccountDossierAnchorName,
  parseExplicitCompanyCreateName,
} from "@/lib/operations/pilot-name-search-intent";
import { makeTestSchemasFromDefaults } from "@/lib/test-fixtures/workspace";

const schemas = makeTestSchemasFromDefaults();

describe("account dossier intent", () => {
  it("detects EN everything-we-have-for phrasing", () => {
    const msg = "give me everything we have for Acme Corp";
    expect(isAccountDossierRequest(msg)).toBe(true);
    expect(parseAccountDossierAnchorName(msg, schemas)).toBe("Acme Corp");
  });

  it("detects FR tout-ce-qu'on-a-pour phrasing", () => {
    const msg = "donne moi tout ce qu'on a pour Sublime traders";
    expect(isAccountDossierRequest(msg)).toBe(true);
    expect(parseAccountDossierAnchorName(msg, schemas)).toBe("Sublime traders");
  });

  it("detects FR tout-sur phrasing", () => {
    const msg = "tout sur TechNova";
    expect(isAccountDossierRequest(msg)).toBe(true);
    expect(parseAccountDossierAnchorName(msg, schemas)).toBe("TechNova");
  });

  it("detects FR montre-moi-tout-sur phrasing and extracts the name", () => {
    const msg = "montre moi tout sur cultiveau";
    expect(isAccountDossierRequest(msg)).toBe(true);
    expect(parseAccountDossierAnchorName(msg, schemas)).toBe("cultiveau");
  });

  it("detects FR fais-moi-un-résumé / resumé / resume de X as dossier", () => {
    for (const msg of [
      "fais moi un résumé de cultiveau",
      "fais moi un resumé de cultiveau",
      "fais moi un resume de cultiveau",
      "fais-moi un résumé de cultiveau",
      "résume cultiveau",
      "resume cultiveau",
    ]) {
      expect(isAccountDossierRequest(msg)).toBe(true);
      expect(parseAccountDossierAnchorName(msg, schemas)).toBe("cultiveau");
    }
  });

  it("detects EN show-me-everything-about phrasing", () => {
    const msg = "show me everything about Acme Corp";
    expect(isAccountDossierRequest(msg)).toBe(true);
    expect(parseAccountDossierAnchorName(msg, schemas)).toBe("Acme Corp");
  });

  it("detects FR donne-moi-tout-pour phrasing", () => {
    const msg = "donne moi tout pour Fidecca";
    expect(isAccountDossierRequest(msg)).toBe(true);
    expect(parseAccountDossierAnchorName(msg, schemas)).toBe("Fidecca");
  });

  it("detects FR donne/dis-moi-tout-sur person name", () => {
    expect(isAccountDossierRequest("donne moi tout sur andrei")).toBe(true);
    expect(parseAccountDossierAnchorName("donne moi tout sur andrei", schemas)).toBe(
      "andrei",
    );
    expect(isAccountDossierRequest("dis moi tout sur andrei")).toBe(true);
    expect(parseAccountDossierAnchorName("dis moi tout sur andrei", schemas)).toBe(
      "andrei",
    );
  });

  it("does not treat bare list-all as dossier", () => {
    expect(isAccountDossierRequest("list all companies")).toBe(false);
    expect(isAccountDossierRequest("montre les sociétés")).toBe(false);
  });

  it("does not treat explicit create as dossier", () => {
    expect(isAccountDossierRequest("crée la société Fidecca")).toBe(false);
    expect(isAccountDossierRequest("create company Acme SAS")).toBe(false);
  });

  it("does not treat create with company name containing tout sur as dossier", () => {
    const msg = "cree moi l'entreprise tout sur le bateau";
    expect(isExplicitCompanyCreateRequest(msg)).toBe(true);
    expect(isAccountDossierRequest(msg)).toBe(false);
    expect(
      isAccountDossierRequest("crée moi la société Tout Sur Le Bateau"),
    ).toBe(false);
    expect(isAccountDossierRequest("create company Tout Sur Le Bateau")).toBe(
      false,
    );
  });

  it("parses company name from explicit FR/EN create prompts including tout sur/pour", () => {
    expect(parseExplicitCompanyCreateName("crée la société Fidecca")).toBe(
      "Fidecca",
    );
    expect(parseExplicitCompanyCreateName("cree la société tout pour le bateau")).toBe(
      "tout pour le bateau",
    );
    expect(
      parseExplicitCompanyCreateName("cree moi l'entreprise tout sur le bateau"),
    ).toBe("tout sur le bateau");
    expect(
      parseExplicitCompanyCreateName("crée moi la société Tout Sur Le Bateau"),
    ).toBe("Tout Sur Le Bateau");
    expect(parseExplicitCompanyCreateName("create company Acme SAS")).toBe(
      "Acme SAS",
    );
    expect(parseExplicitCompanyCreateName("ajoute la société Globex")).toBe(
      "Globex",
    );
    expect(parseExplicitCompanyCreateName("crée une société")).toBeNull();
    expect(parseExplicitCompanyCreateName("tout sur cultiveau")).toBeNull();
  });

  it("detects messy FR compound phrasing as dossier intent without extracting the name", () => {
    const msg =
      "resume moi tout sur cultiveau, cherche le site web aussi et rajoute le dans la fiche société";
    expect(isAccountDossierRequest(msg)).toBe(true);
    expect(parseAccountDossierAnchorName(msg, schemas)).toBeNull();
  });
});
