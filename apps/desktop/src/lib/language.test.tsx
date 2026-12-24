import {
  LANGUAGES,
  type Language,
  getLanguage,
  inputNumber,
  parseNumber,
  plural,
  registerCatalogs,
  setLanguage,
  systemLanguage,
  t,
} from "@see/i18n";
import { CATALOGS } from "@see/i18n/catalogs";
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { useLanguage } from "./language";
import { inputLabel } from "./models";
import { outcomeLabel, statusLabel } from "./statusLabels";

beforeAll(() => registerCatalogs(CATALOGS));
afterEach(() => act(() => setLanguage("fr")));

describe("langues", () => {
  it("propose la langue du système, sinon l'anglais", () => {
    expect(systemLanguage(["de-AT", "en"])).toBe("de");
    expect(systemLanguage(["pt-PT"])).toBe("pt-BR");
    expect(systemLanguage(["ja-JP"])).toBe("en");
  });

  it("traduit à l'affichage, catalogue du moteur compris", () => {
    setLanguage("en");
    expect(t("Projet « {name} » créé.", { name: "Vélo" })).toBe("Project “Vélo” created.");
    expect(inputLabel("retail_depot", "initial_cash")).toBe("Starting cash");
    setLanguage("de");
    expect(inputLabel("retail_depot", "initial_cash")).toBe("Anfangsliquidität");
  });

  it("accorde le nombre selon la langue", () => {
    expect(plural(0, "{count} projet sur cet appareil.", "{count} projets sur cet appareil.")).toBe(
      "0 projet sur cet appareil.",
    );
    setLanguage("en");
    expect(plural(0, "{count} projet sur cet appareil.", "{count} projets sur cet appareil.")).toBe(
      "0 projects on this device.",
    );
  });

  it("revient au français quand un texte n'est pas traduit", () => {
    setLanguage("es");
    expect(t("texte inconnu")).toBe("texte inconnu");
  });

  it.each<[Language, string, number]>([
    ["en", "1,234.5", 1234.5],
    ["en", "0,05", 0.05],
    ["de", "1.234,5", 1234.5],
    ["es", "1234,5", 1234.5],
    ["pt-BR", "1.234.567,89", 1234567.89],
    ["fr", "1 234,5", 1234.5],
  ])("lit un nombre saisi en %s : %s", (language, raw, expected) => {
    setLanguage(language);
    expect(parseNumber(raw)).toBe(expected);
  });

  it("refuse une saisie ambiguë ou vide", () => {
    expect(parseNumber("")).toBeNaN();
    expect(parseNumber("12 abc")).toBeNaN();
    setLanguage("en");
    expect(parseNumber("1,2,3")).toBeNaN();
  });

  it("relit à l'identique ce qu'il préremplit, dans chaque langue", () => {
    for (const { id } of LANGUAGES) {
      setLanguage(id);
      for (const value of [0, 0.05, 1.234, 1234, 1234.567, -12.5, 1e7])
        expect(parseNumber(inputNumber(value))).toBe(value);
    }
  });

  it("traduit les statuts et laisse visible un code inconnu", () => {
    setLanguage("de");
    expect(statusLabel("archived")).toBe("archiviert");
    expect(outcomeLabel("arguments invalides")).toBe("ungültige Argumente");
    expect(statusLabel("futur")).toBe("futur");
  });

  it("rafraîchit l'écran quand la langue change", () => {
    function Title() {
      useLanguage();
      return <h1>{t("Vos projets")}</h1>;
    }
    render(<Title />);
    expect(screen.getByRole("heading")).toHaveTextContent("Vos projets");
    act(() => setLanguage("pt-BR"));
    expect(screen.getByRole("heading")).toHaveTextContent("Seus projetos");
    expect(getLanguage()).toBe("pt-BR");
  });
});
