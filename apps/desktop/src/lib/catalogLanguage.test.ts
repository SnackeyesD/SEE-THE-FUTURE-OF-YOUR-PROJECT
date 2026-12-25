import { registerCatalogs, setLanguage } from "@see/i18n";
import { CATALOGS } from "@see/i18n/catalogs";
import { MODEL_CATALOG } from "@see/protocol";
import { afterEach, describe, expect, it } from "vitest";

import { MODELS } from "./models";

/** Textes du catalogue brut encore présents tels quels une fois traduits. */
function untouched(raw: unknown, shown: unknown, path = ""): string[] {
  if (typeof raw === "string")
    return / /.test(raw) && !raw.startsWith("currency") && raw === shown ? [`${path}: ${raw}`] : [];
  if (typeof raw !== "object" || raw === null) return [];
  return Object.entries(raw).flatMap(([key, value]) =>
    key === "unit" ? [] : untouched(value, (shown as Record<string, unknown>)[key], `${path}.${key}`),
  );
}

describe("langue du catalogue moteur", () => {
  afterEach(() => setLanguage("fr"));

  it("ne laisse aucune phrase française dans un modèle affiché en allemand", () => {
    registerCatalogs(CATALOGS);
    setLanguage("de");
    expect(untouched(MODEL_CATALOG, MODELS)).toEqual([]);
  });
});
