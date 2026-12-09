import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Two pages from one build: the staff dashboard at / and the patient web app at /patient/.
export default defineConfig({
  plugins: [react()],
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
