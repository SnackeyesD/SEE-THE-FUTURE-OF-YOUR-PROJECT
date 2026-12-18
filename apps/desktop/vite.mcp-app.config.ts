import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/** Vue MCP Apps : une seule page, tout embarqué, inlinée par build-mcp-app.mjs. */
export default defineConfig({
  plugins: [react()],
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
