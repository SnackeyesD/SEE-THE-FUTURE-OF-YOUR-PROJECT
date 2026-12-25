import type { MonthlyAverage } from "@see/protocol";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { runRecord } from "../../test/fixtures";
import { FanChartPanel, type FanMode } from "./FanChartPanel";

const monthly = runRecord.result?.monthly.values ?? [];
const withClients = monthly.map((entry) => ({
  ...entry,
  cashP10: 1, cashP50: 2, cashP90: 3,
  clientsP10: 80, clientsP50: 100, clientsP90: 130,
}));
const withoutClients = withClients.map((entry) => ({ ...entry, clientsP50: null }));

function panel(values: MonthlyAverage[], mode: FanMode, onModeChange = vi.fn()) {
  render(
    <FanChartPanel monthly={values} currency="USD" mode={mode} threshold={0} selectedMonth={null}
      onModeChange={onModeChange} onThresholdChange={vi.fn()} onSelectMonth={vi.fn()} />,
  );
  return onModeChange;
}

describe("FanChartPanel", () => {
  it("propose la courbe des clients pour un modèle à abonnés", async () => {
    const onModeChange = panel(withClients, "cash");
    await userEvent.click(screen.getByRole("tab", { name: "Clients" }));
    expect(onModeChange).toHaveBeenCalledWith("clients");
  });

  it("revient à la trésorerie quand le modèle n'a pas de clients", () => {
    panel(withoutClients, "clients");
    expect(screen.queryByRole("tab", { name: "Clients" })).toBeNull();
    expect(screen.getByText("Trésorerie par mois")).toBeInTheDocument();
  });
});
