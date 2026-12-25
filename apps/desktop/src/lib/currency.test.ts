import { describe, expect, it } from "vitest";

import { currencyOptions, systemCurrency } from "./currency";
import { formatCurrency } from "./format";
import { formatMetricValue } from "./metrics";

describe("devise du projet", () => {
  it("suit la région du système", () => {
    expect(systemCurrency("en-US")).toBe("USD");
    expect(systemCurrency("de-DE")).toBe("EUR");
    expect(systemCurrency("pt-BR")).toBe("BRL");
    expect(systemCurrency("fr-SN")).toBe("XOF");
  });

  it("ne suppose rien pour une région inconnue", () => {
    expect(systemCurrency("en-AQ")).toBe("");
    expect(systemCurrency("***")).toBe("");
  });

  it("propose les devises de la table des régions", () => {
    const codes = currencyOptions().map((option) => option.code);
    for (const code of ["USD", "EUR", "XOF", "XAF", "JPY", "INR"]) expect(codes).toContain(code);
  });

  it("applique les décimales d'usage de chaque devise", () => {
    expect(formatCurrency(12.5, "USD")).toMatch(/12,50/);
    expect(formatCurrency(12.5, "JPY")).not.toMatch(/,/);
    expect(formatMetricValue("profit_p50", 12.5, "EUR")).toMatch(/12,50/);
  });

  it("ne remplace jamais une devise inconnue par une autre", () => {
    expect(formatCurrency(1_000, "")).not.toMatch(/[A-Z€$]/);
  });
});
