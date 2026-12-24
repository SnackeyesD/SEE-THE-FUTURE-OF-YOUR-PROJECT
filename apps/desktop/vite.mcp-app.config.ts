import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

import { extractUi } from "../../packages/i18n/scripts/extract.mjs";

const LOCALES = fileURLToPath(new URL("../../packages/i18n/locales/", import.meta.url));
const VIEW_SOURCES = [
  "apps/desktop/src/mcp-app",
  "apps/desktop/src/lib/format.ts",
  "packages/ui/src/viz",
];

/** N'embarque que les textes de la vue : le catalogue entier dépasserait son budget. */
function viewCatalogs(): Plugin {
  return {
    name: "view-catalogs",
    enforce: "pre",
    load(id) {
      const language = /\/i18n\/locales\/([\w-]+)\/ui\.json$/.exec(id.replace(/\\/g, "/"))?.[1];
      if (language) {
        const catalog = JSON.parse(readFileSync(`${LOCALES}${language}/ui.json`, "utf8"));
        const keys = [...extractUi(VIEW_SOURCES).keys.keys()].sort();
        return JSON.stringify(Object.fromEntries(keys.map((key) => [key, catalog[key]])));
      }
      return /\/i18n\/locales\/[\w-]+\/core\.json$/.test(id.replace(/\\/g, "/")) ? "{}" : null;
    },
  };
}

/** Vue MCP Apps : une seule page, tout embarqué, inlinée par build-mcp-app.mjs. */
export default defineConfig({
  plugins: [viewCatalogs(), react()],
  base: "./",
  build: {
    outDir: process.env.MCP_APP_OUT ?? "dist-mcp-app",
    emptyOutDir: true,
    assetsInlineLimit: 1024 * 1024,
    cssCodeSplit: false,
    modulePreload: false,
    rollupOptions: {
      input: "mcp-app.html",
      output: { inlineDynamicImports: true },
    },
  },
});
