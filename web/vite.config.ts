import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// One id per build. The patient app compares it with /patient/version.json to know when a new version is live.
const BUILD = [(process.env.GITHUB_SHA ?? "").slice(0, 10), Date.now().toString(36)].filter(Boolean).join("-");

// Two pages from one build: the staff dashboard at / and the patient web app at /patient/.
export default defineConfig({
  define: { __APP_BUILD__: JSON.stringify(BUILD) },
  plugins: [
    react(),
    {
      name: "patient-version",
      apply: "build",
      generateBundle() {
        this.emitFile({ type: "asset", fileName: "patient/version.json", source: JSON.stringify({ build: BUILD }) });
      },
    },
  ],
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      input: {
        staff: resolve(import.meta.dirname, "index.html"),
        patient: resolve(import.meta.dirname, "patient/index.html"),
      },
    },
  },
});
