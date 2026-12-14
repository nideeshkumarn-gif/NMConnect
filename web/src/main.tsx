import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import type { Driver } from "./backend";
import { DemoDriver } from "./demoDriver";
import { FirebaseDriver, hasFirebaseConfig } from "./firebaseDriver";
import "@fontsource-variable/inter";
import "./styles.css";
import { initTheme } from "./theme";

initTheme();

// Live Firebase when the web config was provided at build time, otherwise Demo mode.
// ?demo forces Demo mode, handy for training new staff without touching real data.
// ?demo&busy adds about 50 more sample patients, to see how the pages look on a full day.
const params = new URLSearchParams(location.search);
const forceDemo = params.has("demo");
const driver: Driver = hasFirebaseConfig && !forceDemo ? new FirebaseDriver() : new DemoDriver(params.has("busy"));

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App driver={driver} />
  </StrictMode>,
);
