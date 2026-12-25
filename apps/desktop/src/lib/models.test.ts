import { MODEL_CATALOG } from "@see/protocol";
import { afterEach, describe, expect, it } from "vitest";

import { inputLabel, modelEvents, modelInputs, unitLabel } from "./models";

describe("modèles déclarés par le moteur", () => {
  const depot = MODEL_CATALOG[0];
  const targets = [...depot.eventTargets];
  afterEach(() => {
    depot.eventTargets = [...targets];
  });

  it("lit les hypothèses et leurs libellés", () => {
    expect(modelInputs("retail_depot").map((input) => input.key)).toContain("unit_price");
    expect(inputLabel("retail_depot", "unit_price")).toBe("Prix de vente unitaire");
    expect(inputLabel("inconnu", "unit_price")).toBe("unit_price");
  });

  it("ne propose que les événements applicables au modèle", () => {
    expect(modelEvents("retail_depot")).toHaveLength(7);
    depot.eventTargets = ["fixed_costs_monthly"];
    expect(modelEvents("retail_depot")).toEqual([
      expect.objectContaining({ type: "power_outage", target: "fixed_costs_monthly" }),
    ]);
  });

  it("écrit les unités dans la devise du projet", () => {
    expect(unitLabel("currency/month", "USD")).toBe("USD/mois");
    expect(unitLabel("fraction", "USD")).toBe("fraction");
  });
});
