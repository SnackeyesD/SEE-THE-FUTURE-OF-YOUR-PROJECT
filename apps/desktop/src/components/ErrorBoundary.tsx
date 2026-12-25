import { t } from "@see/i18n";
import { Button, InlineAlert } from "@see/ui";
import { Component, type ErrorInfo, type ReactNode } from "react";

import { recordCrash } from "../lib/crashlog";
import { scrubDiagnosticText } from "../lib/diagnostic";
import { uiLog } from "../lib/ipc";

interface Props {
  children: ReactNode;
  /** Portée affichée et journalisée : « application » ou le nom d'un écran. */
  scope: string;
  /** Action de repli supplémentaire, par exemple revenir aux projets. */
  onLeave?: () => void;
  leaveLabel?: string;
}

interface State {
  failed: boolean;
}

/**
 * Remplace l'écran blanc d'une exception de rendu par un message et une
 * sortie. Les entrées enregistrées (brouillons, projet) ne sont pas touchées.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    const stack = info.componentStack?.split("\n").slice(0, 6).join(" ") ?? "";
    const message = scrubDiagnosticText(`[${this.props.scope}] ${error.message} ${stack}`);
    recordCrash("error", error);
    void uiLog("error", message);
  }

  private readonly retry = () => {
    this.setState({ failed: false });
  };

  render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    const { scope, onLeave, leaveLabel } = this.props;
    return (
      <div className="screen" role="alert">
        <InlineAlert tone="danger" title={t("Cet écran a rencontré une erreur inattendue")}>
          <p>
            {t("Vos données enregistrées ne sont pas affectées. L'incident ({scope}) est consigné dans le journal local, joint à l'export de diagnostic.", { scope })}
          </p>
          <div className="ui-actions">
            <Button size="small" onClick={this.retry}>
              {t("Réafficher l'écran")}
            </Button>
            {onLeave ? (
              <Button size="small" variant="secondary" onClick={onLeave}>
                {leaveLabel ?? t("Revenir")}
              </Button>
            ) : null}
            <Button size="small" variant="ghost" onClick={() => window.location.reload()}>
              {t("Recharger l'application")}
            </Button>
          </div>
        </InlineAlert>
      </div>
    );
  }
}
