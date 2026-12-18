import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// One id per build. The patient app compares it with /patient/version.json to know when a new version is live.
const BUILD = [(process.env.GITHUB_SHA ?? "").slice(0, 10), Date.now().toString(36)].filter(Boolean).join("-");
// When this build was made, shown with the version at the foot of the menu and the patient More page.
const BUILT_AT = new Date().toISOString();

// Two pages from one build: the staff dashboard at / and the patient web app at /patient/.
export default defineConfig({
  define: { __APP_BUILD__: JSON.stringify(BUILD), __APP_BUILT_AT__: JSON.stringify(BUILT_AT) },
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
