import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SensitivityTornado } from "./Charts";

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
