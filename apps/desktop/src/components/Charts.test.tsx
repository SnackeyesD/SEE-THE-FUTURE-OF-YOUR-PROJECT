import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { MonthlyProfitChart, SensitivityTornado } from "./Charts";

describe("SensitivityTornado", () => {
  it("affiche une part de variance en pourcentage, pas un montant", () => {
    const { container } = render(
      <SensitivityTornado
        entries={[{ hypothesis: "unit_price", correlation: 0.7, contribution: 0.525 }]}
      />,
    );
    expect(screen.getByText("Analyse de sensibilité")).toBeInTheDocument();
    expect(container.textContent).toMatch(/52,5\s%/);
    expect(container.textContent).not.toMatch(/FCFA|XAF/);
  });
});

describe("MonthlyProfitChart", () => {
  it("numérote les mois jusqu'à la fin de l'horizon", () => {
    const { container } = render(
      <MonthlyProfitChart
        currency="USD"
        values={Array.from({ length: 36 }, (_, index) => ({
          index: index + 1,
          month: (index % 12) + 1,
          meanProfit: index,
        })) as never}
      />,
    );
    expect(container.textContent).toContain("M36");
  });
});
