import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import type { AgentDelta, AgentSession } from "@see/protocol";

const ipc = vi.hoisted(() => {
  const handlers = new Map<string, (delta: AgentDelta) => void>();
  return {
    handlers,
    onAgentDelta: vi.fn((turnId: string, handler: (delta: AgentDelta) => void) => {
      handlers.set(turnId, handler);
      return () => handlers.delete(turnId);
    }),
  };
});
vi.mock("../lib/ipc", () => ({ onAgentDelta: ipc.onAgentDelta }));

import { project } from "../test/fixtures";
import { InterviewScreen } from "./InterviewScreen";

function renderScreen(onSend: (message: string) => Promise<boolean>) {
  return render(
    <InterviewScreen
      project={project}
      session={null}
      pending={[]}
      roles={["interviewer"]}
      busy={false}
      error=""
      onSend={onSend}
      onResume={vi.fn()}
      onOpenSettings={vi.fn()}
    />,
  );
}

const composer = () => screen.getByRole("textbox", { name: /Votre message/ }) as HTMLTextAreaElement;

describe("InterviewScreen", () => {
  beforeAll(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    window.sessionStorage.clear();
  });

  it("restaure le message quand l'envoi échoue", async () => {
    const user = userEvent.setup();
    const onSend = vi.fn().mockResolvedValue(false);
    renderScreen(onSend);

    await user.type(composer(), "Mon idée de dépôt");
    await user.click(screen.getByRole("button", { name: "Envoyer" }));

    expect(onSend).toHaveBeenCalledWith("Mon idée de dépôt");
    await waitFor(() => expect(composer().value).toBe("Mon idée de dépôt"));
    expect(screen.getByText(/conservé ici/)).toBeInTheDocument();
  });

  it("vide le champ seulement après une réponse réussie", async () => {
    const user = userEvent.setup();
    let resolve: (value: boolean) => void = () => undefined;
    const onSend = vi.fn(
      () =>
        new Promise<boolean>((done) => {
          resolve = done;
        }),
    );
    const { unmount } = renderScreen(onSend);

    await user.type(composer(), "Bonjour");
    await user.click(screen.getByRole("button", { name: "Envoyer" }));
    resolve(true);

    await waitFor(() => expect(composer().value).toBe(""));
    unmount();
    renderScreen(onSend);
    expect(composer().value).toBe("");
  });

  it("conserve le brouillon après un changement d'écran", async () => {
    const user = userEvent.setup();
    const { unmount } = renderScreen(vi.fn().mockResolvedValue(true));

    await user.type(composer(), "Brouillon en cours");
    unmount();
    renderScreen(vi.fn().mockResolvedValue(true));

    expect(composer().value).toBe("Brouillon en cours");
  });

  it("garde le message envoyé si l'écran est quitté pendant l'attente", async () => {
    const user = userEvent.setup();
    const onSend = vi.fn(() => new Promise<boolean>(() => undefined));
    const { unmount } = renderScreen(onSend);

    await user.type(composer(), "Message en vol");
    await user.click(screen.getByRole("button", { name: "Envoyer" }));
    unmount();
    renderScreen(onSend);

    expect(composer().value).toBe("Message en vol");
  });

  it("affiche la réponse au fil de l'eau, l'outil en cours et permet d'annuler", async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    render(
      <InterviewScreen
        project={project}
        session={null}
        pending={[]}
        roles={["interviewer"]}
        busy
        error=""
        turnId="tour-1"
        onCancel={onCancel}
        onSend={vi.fn().mockResolvedValue(true)}
        onResume={vi.fn()}
        onOpenSettings={vi.fn()}
      />,
    );
    const emit = (delta: Omit<AgentDelta, "projectId" | "turnId">) =>
      act(() => ipc.handlers.get("tour-1")?.({ projectId: project.id, turnId: "tour-1", ...delta }));

    expect(screen.getByText("Il réfléchit…")).toBeInTheDocument();
    emit({ kind: "iteration" });
    emit({ kind: "text", text: "Combien de " });
    emit({ kind: "text", text: "clients par jour ?" });
    expect(screen.getByText("Combien de clients par jour ?")).toBeInTheDocument();

    emit({ kind: "tool_start", tool: "update_brief" });
    expect(screen.getByText("Mise à jour du brief…")).toBeInTheDocument();
    emit({ kind: "tool_end", tool: "update_brief", ok: true });
    expect(screen.queryByText("Mise à jour du brief…")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Annuler" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Annulation…" })).toBeDisabled();
  });

  it("envoie avec Entrée et garde Maj+Entrée pour aller à la ligne", async () => {
    const user = userEvent.setup();
    const onSend = vi.fn().mockResolvedValue(true);
    render(
      <InterviewScreen
        project={project}
        session={null}
        pending={[]}
        roles={["interviewer"]}
        busy={false}
        error=""
        onSend={onSend}
        onResume={vi.fn()}
        onOpenSettings={vi.fn()}
      />,
    );
    const composer = screen.getByRole("textbox", { name: /Votre message/ });
    await user.type(composer, "Une boulangerie{Shift>}{Enter}{/Shift}de quartier");
    expect(onSend).not.toHaveBeenCalled();
    expect(composer).toHaveValue("Une boulangerie\nde quartier");
    await user.type(composer, "{Enter}");
    expect(onSend).toHaveBeenCalledWith("Une boulangerie\nde quartier");
  });

  it("présente les permissions sans identifiant technique", () => {
    render(
      <InterviewScreen
        project={project}
        session={null}
        pending={[
          {
            tool: "run_simulation",
            callId: "call_8f2c91",
            decision: "ask",
            reason: "La simulation utilise vos hypothèses.",
          },
        ]}
        roles={["interviewer"]}
        busy={false}
        error=""
        onSend={vi.fn()}
        onResume={vi.fn()}
        onOpenSettings={vi.fn()}
      />,
    );
    expect(screen.getByText("Permission requise : Simulation")).toBeInTheDocument();
    expect(screen.getByText("Demande 1 sur 1")).toBeInTheDocument();
    expect(screen.queryByText(/call_8f2c91/)).not.toBeInTheDocument();
  });

  it("nomme l'étape en attente au lieu d'une phrase statique", () => {
    const sessionFor = (state: AgentSession["state"]): AgentSession => ({
      id: "session-1",
      projectId: project.id,
      state,
      role: "interviewer",
      thread: [],
      createdAt: null,
      updatedAt: null,
    });
    const screenFor = (state: AgentSession["state"]) => (
      <InterviewScreen
        project={project}
        session={sessionFor(state)}
        pending={[]}
        roles={["interviewer"]}
        busy
        error=""
        onSend={vi.fn().mockResolvedValue(true)}
        onResume={vi.fn()}
        onOpenSettings={vi.fn()}
      />
    );
    const { unmount } = render(screenFor("interviewing"));
    const interviewing = document.querySelector(".chat-message--thinking p")?.textContent ?? "";
    unmount();

    render(screenFor("brief_draft"));
    const brief = document.querySelector(".chat-message--thinking p")?.textContent ?? "";

    expect(interviewing).toContain("question");
    expect(brief).toContain("brief");
    expect(interviewing).not.toBe(brief);
  });

  it("ne propose pas de mémoriser l'accord sur un modèle", () => {
    render(
      <InterviewScreen
        project={project}
        session={null}
        pending={[
          {
            tool: "set_hypotheses",
            callId: "c1",
            decision: "ask",
            reason: "Modèle de calcul proposé : Service.",
            once: true,
          },
        ]}
        roles={["modeler"]}
        busy={false}
        error=""
        onSend={vi.fn()}
        onResume={vi.fn()}
        onOpenSettings={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Autoriser" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Toujours autoriser" })).not.toBeInTheDocument();
  });
});
