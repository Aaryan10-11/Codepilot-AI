import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Builds the Manifest V3 extension into dist/: the side panel page, the service
// worker as a fixed-name background.js, and public/ (manifest + icons) as-is.
// `npm run dev` serves the side panel on its own with a sample problem, proxying
// /v1 to the API, so the UI can be worked on without reloading the extension.
export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
  server: {
    port: 5174,
    proxy: { "/v1": { target: "http://127.0.0.1:8000", changeOrigin: true } },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    // Loaded from disk by the browser, so one larger bundle is fine.
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: {
        sidepanel: resolve(__dirname, "sidepanel.html"),
        background: resolve(__dirname, "src/background.ts"),
      },
      output: {
        entryFileNames: (chunk) => (chunk.name === "background" ? "background.js" : "assets/[name]-[hash].js"),
      },
    },
  },
});
