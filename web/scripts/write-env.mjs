// Turns the Firebase web config (pasted from the Firebase console, either the JSON or the
// `const firebaseConfig = { ... }` snippet) into web/.env.production.local for the build.
// Usage: FIREBASE_WEB_CONFIG='...' node scripts/write-env.mjs
import { appendFileSync, writeFileSync } from "node:fs";

const raw = process.env.FIREBASE_WEB_CONFIG ?? "";
const keys = {
  apiKey: "VITE_FIREBASE_API_KEY",
  authDomain: "VITE_FIREBASE_AUTH_DOMAIN",
  projectId: "VITE_FIREBASE_PROJECT_ID",
  storageBucket: "VITE_FIREBASE_STORAGE_BUCKET",
  messagingSenderId: "VITE_FIREBASE_MESSAGING_SENDER_ID",
  appId: "VITE_FIREBASE_APP_ID",
};
const found = {};
for (const m of raw.matchAll(/["']?(\w+)["']?\s*:\s*["']([^"']+)["']/g)) if (m[1] in keys) found[m[1]] = m[2];

if (!found.apiKey || !found.projectId) {
  console.log("No Firebase web config found: building in Demo mode.");
  process.exit(0);
}
writeFileSync(".env.production.local", Object.entries(found).map(([k, v]) => `${keys[k]}=${v}`).join("\n") + "\n");
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `project_id=${found.projectId}\n`);
console.log(`Building for Firebase project ${found.projectId}.`);
