import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { hasFirebaseConfig } from "../firebaseDriver";
import { App } from "./App";
import { PatientDemoDriver, PatientDriver, PatientFirebaseDriver } from "./driver";
import "./patient.css";
import { initTheme } from "./theme";

initTheme();

// Live Firebase when the web config was built in, otherwise Demo mode. ?demo forces Demo mode.
const forceDemo = new URLSearchParams(location.search).has("demo");
const driver: PatientDriver = hasFirebaseConfig && !forceDemo ? new PatientFirebaseDriver() : new PatientDemoDriver();

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(() => undefined));
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App driver={driver} />
  </StrictMode>,
);
