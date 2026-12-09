// Turns the Firebase web config (pasted from the Firebase console: the JSON, or the whole
// `const firebaseConfig = { ... };` snippet) into web/.env.production.local for the build.
// Usage: FIREBASE_WEB_CONFIG='...' node scripts/write-env.mjs
// Prints only which keys were found, never their values.
import { appendFileSync, writeFileSync } from "node:fs";

const raw = (process.env.FIREBASE_WEB_CONFIG ?? "")
  .replace(/^﻿/, "")
  .replace(/[“”‘’`]/g, '"'); // smart quotes / backticks from phone keyboards or docs
const keys = {
  apiKey: "VITE_FIREBASE_API_KEY",
  authDomain: "VITE_FIREBASE_AUTH_DOMAIN",
  projectId: "VITE_FIREBASE_PROJECT_ID",
  storageBucket: "VITE_FIREBASE_STORAGE_BUCKET",
  messagingSenderId: "VITE_FIREBASE_MESSAGING_SENDER_ID",
  appId: "VITE_FIREBASE_APP_ID",
};
const found = {};
for (const m of raw.matchAll(/["']?(\w+)["']?\s*[:=]\s*["']([^"'\s]+)["']/g)) {
  const k = Object.keys(keys).find((x) => x.toLowerCase() === m[1].toLowerCase());
  if (k) found[k] = m[2];
}

if (!found.apiKey || !found.projectId) {
  if (!raw.trim()) console.log("FIREBASE_WEB_CONFIG is not set (or empty): building in Demo mode.");
  else console.log(`FIREBASE_WEB_CONFIG is set (${raw.length} characters) but apiKey/projectId weren't found in it. Keys found: ${Object.keys(found).join(", ") || "none"}. Building in Demo mode.`);
  process.exit(0);
}
writeFileSync(".env.production.local", Object.entries(found).map(([k, v]) => `${keys[k]}=${v}`).join("\n") + "\n");
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `project_id=${found.projectId}\n`);
console.log(`Building for Firebase project ${found.projectId} (keys: ${Object.keys(found).join(", ")}).`);
