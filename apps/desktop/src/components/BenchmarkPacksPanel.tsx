import { t } from "@see/i18n";
import type { BenchmarkPackInfo, BenchmarkPackListResult } from "@see/protocol";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Field,
  InlineAlert,
  Table,
} from "@see/ui";
import { useCallback, useEffect, useState } from "react";
import { importBenchmarkPack, listBenchmarkPacks } from "../lib/ipc";
import { formatDateTime } from "../lib/format";
import type { LogLevel } from "../lib/logs";
import { statusLabel } from "../lib/statusLabels";

interface Props {
  disabled: boolean;
  onLog: (level: LogLevel, message: string) => void;
}

function statusTone(status: BenchmarkPackInfo["status"]) {
  if (status === "verified") return "ok" as const;
  if (status === "unverified") return "warn" as const;
  return "danger" as const;
}

export function BenchmarkPacksPanel({ disabled, onLog }: Props) {
  const [result, setResult] = useState<BenchmarkPackListResult | null>(null);
  const [path, setPath] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setResult(await listBenchmarkPacks());
      setError("");
    } catch (reason) {
      setError(String(reason));
      onLog("error", t("Packs de références: {reason}", { reason: String(reason) }));
    }
  }, [onLog]);

  useEffect(() => {
    if (!disabled) void load();
  }, [disabled, load]);

  const importPack = async () => {
    if (!path.trim()) {
      setError(t("Chemin du pack requis."));
      return;
    }
    setBusy(true);
    try {
      const imported = await importBenchmarkPack(path.trim());
      setPath("");
      setError("");
      await load();
      onLog(
        "success",
        t("Pack {name} {version} importé ({status}).", { name: imported.pack.name, version: imported.pack.version, status: imported.pack.status }),
      );
    } catch (reason) {
      setError(String(reason));
      onLog("error", t("Import du pack: {reason}", { reason: String(reason) }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader
        eyebrow={t("Références de marché")}
        title={t("Packs de benchmarks signés")}
        description={t("Les valeurs sont sourcées, datées et vérifiées par clé Ed25519 avant usage.")}
        action={
          <Button variant="ghost" size="small" onClick={() => void load()} disabled={disabled}>
            {t("Recharger")}
          </Button>
        }
      />
      {error ? (
        <InlineAlert tone="danger" title={t("Packs indisponibles")}>
          {error}
        </InlineAlert>
      ) : null}
      <Table
        columns={[
          {
            key: "name",
            header: t("Pack"),
            render: (pack) => (
              <div>
                <strong>{pack.name}</strong>
                <p className="ui-muted">{pack.packId}</p>
              </div>
            ),
          },
          { key: "version", header: t("Version"), mono: true },
          {
            key: "zone",
            header: t("Zone"),
            render: (pack) => `${pack.country}${pack.region ? ` — ${pack.region}` : ""}`,
          },
          { key: "valueCount", header: t("Valeurs"), mono: true },
          {
            key: "publishedAt",
            header: t("Publié"),
            mono: true,
            render: (pack) => formatDateTime(pack.publishedAt),
          },
          {
            key: "status",
            header: t("Statut"),
            render: (pack) => <Badge tone={statusTone(pack.status)}>{statusLabel(pack.status)}</Badge>,
          },
          {
            key: "source",
            header: t("Origine"),
            render: (pack) => (
              <div>
                <span>{pack.source}</span>
                <p className="ui-muted">{pack.keyId || t("clé inconnue")}</p>
              </div>
            ),
          },
        ]}
        rows={result?.packs ?? []}
        rowKey={(pack) => `${pack.packId}@${pack.version}`}
        empty={t("Aucun pack installé.")}
      />
      {result && result.errors.length > 0 ? (
        <InlineAlert tone="warn" title={t("Packs ignorés")}>
          {result.errors.join(" · ")}
        </InlineAlert>
      ) : null}
      <div className="ui-field-grid">
        <Field
          label={t("Fichier .json à importer")}
          value={path}
          placeholder={t("C:\\chemin\\pack.json")}
          onChange={(event) => setPath(event.target.value)}
        />
      </div>
      <div className="ui-actions ui-actions--end">
        <Button
          variant="secondary"
          onClick={() => void importPack()}
          disabled={disabled || busy}
        >
          {t("Importer le pack et sa signature")}
        </Button>
      </div>
    </Card>
  );
}
