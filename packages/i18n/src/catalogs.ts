import type { Catalog, Language } from "./index";

import deCore from "../locales/de/core.json";
import deUi from "../locales/de/ui.json";
import enCore from "../locales/en/core.json";
import enUi from "../locales/en/ui.json";
import esCore from "../locales/es/core.json";
import esUi from "../locales/es/ui.json";
import ptCore from "../locales/pt-BR/core.json";
import ptUi from "../locales/pt-BR/ui.json";

/** Traductions embarquées : `core` vient du moteur et du sidecar, `ui` des écrans. */
export const CATALOGS: Partial<Record<Language, readonly Catalog[]>> = {
  en: [enCore, enUi],
  es: [esCore, esUi],
  de: [deCore, deUi],
  "pt-BR": [ptCore, ptUi],
};
