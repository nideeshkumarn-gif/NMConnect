import { jsx as _jsx } from "react/jsx-runtime";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { DemoDriver } from "./demoDriver";
import { FirebaseDriver, hasFirebaseConfig } from "./firebaseDriver";
import "@fontsource-variable/inter";
import "./styles.css";
import { initTheme } from "./theme";
initTheme();
// Live Firebase when the web config was provided at build time, otherwise Demo mode.
// ?demo forces Demo mode, handy for training new staff without touching real data.
const forceDemo = new URLSearchParams(location.search).has("demo");
const driver = hasFirebaseConfig && !forceDemo ? new FirebaseDriver() : new DemoDriver();
createRoot(document.getElementById("root")).render(_jsx(StrictMode, { children: _jsx(App, { driver: driver }) }));
