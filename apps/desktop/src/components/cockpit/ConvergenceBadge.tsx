import { t } from "@see/i18n";
import { formatNumber } from "../../lib/format";
import type { ConvergenceState } from "@see/protocol";
import { Badge } from "@see/ui";

import type { SessionStatus } from "../../store/cockpitStore";

/**
 * Badge de convergence : la couleur ne porte jamais seule l'information, le
 * libellé et la variation relative sont toujours présents.
 */
export function ConvergenceBadge({
  convergence,
  status,
}: {
  convergence?: ConvergenceState | null;
  status?: SessionStatus;
}) {
  if (!convergence) {
    return <Badge tone="neutral">{t("Convergence inconnue")}</Badge>;
  }
  const stability = Math.round(convergence.stability * 100);
  const label = convergence.converged
    ? t("Convergé")
    : status === "drafting" || status === "finalizing"
      ? t("Stabilisation {stability} %", { stability })
      : t("Stabilité {stability} %", { stability });
  const tone = convergence.converged ? "ok" : stability >= 60 ? "warn" : "neutral";
  const detail = t("Variation relative max {toFixed} % · {stableBlocks} blocs stables", { toFixed: formatNumber(convergence.maxRelativeChange * 100, 1), stableBlocks: convergence.stableBlocks });
  return (
    <span title={detail}>
      <Badge tone={tone}>{label}</Badge>
    </span>
  );
}
