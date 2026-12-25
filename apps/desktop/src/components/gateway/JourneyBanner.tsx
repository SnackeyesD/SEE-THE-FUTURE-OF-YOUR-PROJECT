import { plural, t } from "@see/i18n";
import type { GatewayJourney } from "@see/protocol";
import { Button } from "@see/ui";
import { useCallback, useEffect, useState } from "react";

import { toIpcError } from "../../lib/errors";
import { listGatewayJourneys, onGatewayJourneys, stopGatewayJourney } from "../../lib/ipc";

interface Active {
  journey: GatewayJourney;
  deadline: number;
}

interface Props {
  now?: () => number;
}

/** Bandeau permanent tant qu'un accord de parcours est en cours (ADR 0024). */
export function JourneyBanner({ now = Date.now }: Props) {
  const [active, setActive] = useState<Active[]>([]);
  const [clock, setClock] = useState(now());
  const [error, setError] = useState("");

  const show = useCallback(
    (journeys: GatewayJourney[]) => {
      const readAt = now();
      setClock(readAt);
      setActive(journeys.map((journey) => ({ journey, deadline: readAt + journey.remainingMs })));
    },
    [now],
  );

  useEffect(() => {
    let mounted = true;
    // Une notification est plus récente que la lecture initiale : elle l'emporte.
    let notified = false;
    let unlisten: (() => void) | undefined;
    void onGatewayJourneys((state) => {
      notified = true;
      show(state.journeys);
    }).then((stop) => {
      if (mounted) unlisten = stop;
      else stop();
    });
    void listGatewayJourneys()
      .then((state) => {
        if (mounted && !notified) show(state.journeys);
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
      unlisten?.();
    };
  }, [show]);

  useEffect(() => {
    if (active.length === 0) return;
    const timer = window.setInterval(() => setClock(now()), 1000);
    return () => window.clearInterval(timer);
  }, [active.length, now]);

  const stop = async (journeyId: string) => {
    setError("");
    try {
      await stopGatewayJourney(journeyId);
      show((await listGatewayJourneys()).journeys);
    } catch (reason) {
      setError(toIpcError(reason).message);
    }
  };

  const current = active.filter((item) => item.deadline > clock);
  if (current.length === 0 && !error) return null;
  return (
    <section className="journey-banner" aria-label={t("Parcours autorisés")}>
      {current.map(({ journey, deadline }) => (
        <div className="journey-banner__item" key={journey.journeyId}>
          <p>
            <strong>{journey.client}</strong>{" "}{t("peut modifier « {projectName} » sans vous redemander. Encore {deadline} min et {writes}.", { projectName: journey.projectName, deadline: Math.ceil((deadline - clock) / 60_000), writes: plural(journey.writesLeft, "{count} proposition", "{count} propositions") })}
          </p>
          <Button variant="danger" size="small" onClick={() => void stop(journey.journeyId)}>
            {t("Arrêter")}
          </Button>
        </div>
      ))}
      {error ? <p role="alert">{t("L'arrêt a échoué : {error}", { error })}</p> : null}
    </section>
  );
}
