import type { GatewayJourneyListResult } from "@see/protocol";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { JourneyBanner } from "./JourneyBanner";

const ipc = vi.hoisted(() => ({
  listGatewayJourneys: vi.fn(),
  onGatewayJourneys: vi.fn(),
  stopGatewayJourney: vi.fn(),
}));
vi.mock("../../lib/ipc", () => ipc);

const state: GatewayJourneyListResult = {
  journeys: [
    {
      journeyId: "j1",
      client: "claude-code",
      projectId: "p1",
      projectName: "Dépôt",
      remainingMs: 3_540_000,
      writesLeft: 19,
    },
  ],
};
let emit: (next: GatewayJourneyListResult) => void = () => undefined;

beforeEach(() => {
  ipc.listGatewayJourneys.mockReset().mockResolvedValue({ journeys: [] });
  ipc.stopGatewayJourney.mockReset().mockResolvedValue({ stopped: 1 });
  ipc.onGatewayJourneys.mockReset().mockImplementation((handler: typeof emit) => {
    emit = handler;
    return Promise.resolve(() => undefined);
  });
});

describe("JourneyBanner", () => {
  it("affiche la portée restante et arrête l'accord", async () => {
    render(<JourneyBanner />);
    await waitFor(() => expect(ipc.listGatewayJourneys).toHaveBeenCalled());
    expect(screen.queryByLabelText("Parcours autorisés")).not.toBeInTheDocument();
    act(() => emit(state));
    expect(screen.getByText(/Encore 59 min et 19 propositions/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Arrêter" }));
    expect(ipc.stopGatewayJourney).toHaveBeenCalledWith("j1");
    await waitFor(() =>
      expect(screen.queryByLabelText("Parcours autorisés")).not.toBeInTheDocument(),
    );
  });

  it("ne perd pas un accord donné pendant la lecture initiale", async () => {
    let answer: (state: GatewayJourneyListResult) => void = () => undefined;
    ipc.listGatewayJourneys.mockReturnValue(
      new Promise<GatewayJourneyListResult>((resolve) => {
        answer = resolve;
      }),
    );
    render(<JourneyBanner />);
    act(() => emit(state));
    await act(async () => answer({ journeys: [] }));
    expect(screen.getByLabelText("Parcours autorisés")).toBeInTheDocument();
  });

  it("garde le bandeau et prévient si l'arrêt échoue", async () => {
    ipc.listGatewayJourneys.mockResolvedValue(state);
    ipc.stopGatewayJourney.mockRejectedValue(new Error("moteur injoignable"));
    render(<JourneyBanner />);
    await userEvent.click(await screen.findByRole("button", { name: "Arrêter" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("moteur injoignable");
    expect(screen.getByRole("button", { name: "Arrêter" })).toBeInTheDocument();
  });

  it("affiche une durée exacte même si l'horloge avance pendant la lecture", async () => {
    let time = 0;
    render(<JourneyBanner now={() => time++} />);
    act(() => emit(state));
    expect(screen.getByText(/Encore 59 min/)).toBeInTheDocument();
  });

  it("disparaît à l'échéance", async () => {
    let time = 0;
    render(<JourneyBanner now={() => time} />);
    act(() => emit({ journeys: [{ ...state.journeys[0], remainingMs: 1_000 }] }));
    expect(screen.getByText(/Encore 1 min/)).toBeInTheDocument();
    time = 1_001;
    await waitFor(
      () => expect(screen.queryByLabelText("Parcours autorisés")).not.toBeInTheDocument(),
      { timeout: 2_500 },
    );
  });
});
