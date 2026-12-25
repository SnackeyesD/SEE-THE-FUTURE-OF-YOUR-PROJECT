import { t } from "@see/i18n";
/**
 * Dialogue minimal vue ↔ hôte MCP Apps (JSON-RPC 2.0 sur postMessage,
 * spécification 2026-01-26). La vue ne fait aucun appel d'outil.
 */

export const MCP_APPS_PROTOCOL = "2026-01-26";

export type HostTheme = "light" | "dark";

export interface ToolResultParams {
  content?: { type: string; text?: string }[];
  structuredContent?: unknown;
  isError?: boolean;
}

export interface HostHandlers {
  onTheme: (theme: HostTheme) => void;
  /** Étiquette BCP 47 annoncée par l'hôte, par exemple « de-DE ». */
  onLocale?: (locale: string) => void;
  onResult: (result: ToolResultParams) => void;
  onCancelled: (reason: string) => void;
}

interface Target {
  postMessage: (message: unknown, origin: string) => void;
}

interface Source {
  addEventListener: (type: "message", listener: (event: MessageEvent) => void) => void;
  removeEventListener: (type: "message", listener: (event: MessageEvent) => void) => void;
}

function themeOf(context: unknown): HostTheme | null {
  if (typeof context !== "object" || context === null) return null;
  const theme = (context as { theme?: unknown }).theme;
  return theme === "light" || theme === "dark" ? theme : null;
}

function localeOf(context: unknown): string | null {
  if (typeof context !== "object" || context === null) return null;
  const locale = (context as { locale?: unknown }).locale;
  return typeof locale === "string" && locale ? locale : null;
}

/** Se présente à l'hôte puis relaie thème, résultat et annulation. */
export function connectToHost(
  handlers: HostHandlers,
  target: Target = window.parent,
  source: Source = window,
): () => void {
  const initializeId = 1;
  const send = (message: object) => target.postMessage({ jsonrpc: "2.0", ...message }, "*");

  const listener = (event: MessageEvent) => {
    if (event.source !== null && event.source !== (target as unknown)) return;
    const message = event.data as {
      id?: unknown;
      method?: unknown;
      params?: unknown;
      result?: unknown;
    };
    if (typeof message !== "object" || message === null) return;
    if (message.id === initializeId && "result" in message) {
      const context = (message.result as { hostContext?: unknown })?.hostContext;
      const theme = themeOf(context);
      const locale = localeOf(context);
      if (locale) handlers.onLocale?.(locale);
      if (theme) handlers.onTheme(theme);
      send({ method: "ui/notifications/initialized", params: {} });
      return;
    }
    if (message.method === "ui/notifications/tool-result") {
      handlers.onResult((message.params ?? {}) as ToolResultParams);
    } else if (message.method === "ui/notifications/host-context-changed") {
      const theme = themeOf(message.params);
      const locale = localeOf(message.params);
      if (locale) handlers.onLocale?.(locale);
      if (theme) handlers.onTheme(theme);
    } else if (message.method === "ui/notifications/tool-cancelled") {
      const reason = (message.params as { reason?: unknown })?.reason;
      handlers.onCancelled(typeof reason === "string" ? reason : t("appel annulé"));
    } else if (message.method === "ui/resource-teardown" && message.id !== undefined) {
      send({ id: message.id, result: {} });
    }
  };
  source.addEventListener("message", listener);
  send({
    id: initializeId,
    method: "ui/initialize",
    params: {
      protocolVersion: MCP_APPS_PROTOCOL,
      clientInfo: { name: "see-the-future-run-results", version: "1" },
      capabilities: {},
      appCapabilities: { availableDisplayModes: ["inline"] },
    },
  });
  return () => source.removeEventListener("message", listener);
}

/** Signale à l'hôte la taille réelle du contenu. */
export function reportSize(width: number, height: number, target: Target = window.parent) {
  target.postMessage(
    {
      jsonrpc: "2.0",
      method: "ui/notifications/size-changed",
      params: { width: Math.ceil(width), height: Math.ceil(height) },
    },
    "*",
  );
}
