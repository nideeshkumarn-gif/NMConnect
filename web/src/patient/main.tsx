import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { hasFirebaseConfig } from "../firebaseDriver";
import { App } from "./App";
import { PatientDemoDriver, PatientDriver, PatientFirebaseDriver } from "./driver";
import "./patient.css";
import { initTheme } from "./theme";
import { registerServiceWorker } from "./update";

initTheme();

// Live Firebase when the web config was built in, otherwise Demo mode. ?demo forces Demo mode.
const forceDemo = new URLSearchParams(location.search).has("demo");
const driver: PatientDriver = hasFirebaseConfig && !forceDemo ? new PatientFirebaseDriver() : new PatientDemoDriver();

if (import.meta.env.PROD) registerServiceWorker();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App driver={driver} />
  </StrictMode>,
);
