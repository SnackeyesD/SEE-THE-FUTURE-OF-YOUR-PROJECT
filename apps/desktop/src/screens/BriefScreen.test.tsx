import type { BriefRecord } from "@see/protocol";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { project } from "../test/fixtures";
import { BriefScreen } from "./BriefScreen";

function record(version: number, problem: string): BriefRecord {
  return {
    id: `b${version}`,
    projectId: project.id,
    version,
    content: { problem },
    status: "draft",
    createdAt: "2026-12-24T10:00:00Z",
    updatedAt: "2026-12-24T10:00:00Z",
  };
}

function view(brief: BriefRecord) {
  return (
    <BriefScreen
      project={project}
      brief={brief}
      busy={false}
      error=""
      onSave={vi.fn().mockResolvedValue(undefined)}
      onNext={vi.fn()}
    />
  );
}

describe("BriefScreen", () => {
  it("affiche la version d'un agent quand rien n'est en cours de saisie", () => {
    const { rerender } = render(view(record(1, "Un")));
    rerender(view(record(2, "Deux")));
    expect(screen.getByLabelText("Problème")).toHaveValue("Deux");
  });

  it("conserve la saisie en cours et propose de charger la nouvelle version", async () => {
    const user = userEvent.setup();
    const { rerender } = render(view(record(1, "Un")));
    await user.type(screen.getByLabelText("Problème"), " modifié");
    rerender(view(record(2, "Deux")));
    expect(screen.getByLabelText("Problème")).toHaveValue("Un modifié");
    await user.click(screen.getByRole("button", { name: "Charger la version 2" }));
    expect(screen.getByLabelText("Problème")).toHaveValue("Deux");
  });

  it("n'annonce rien quand la nouvelle version est sa propre sauvegarde", async () => {
    const user = userEvent.setup();
    const { rerender } = render(view(record(1, "Un")));
    await user.type(screen.getByLabelText("Problème"), " bis ");
    rerender(view(record(2, "Un bis")));
    expect(screen.queryByRole("button", { name: /Charger la version/ })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Problème")).toHaveValue("Un bis");
  });
});
