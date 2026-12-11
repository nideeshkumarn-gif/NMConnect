// Keeps the iPhone app up to date. A Home Screen web app can stay open in the background for days, so we
// ask the server which version is live (/patient/version.json, never cached) when the app opens, when it
// comes back to the front, and every 30 minutes. If it differs, the app shows a gentle "new version" card.
import { useEffect, useState } from "react";
export const APP_BUILD = typeof __APP_BUILD__ === "string" ? __APP_BUILD__ : "dev";
const CHECK_EVERY_MS = 30 * 60 * 1000;
let registration = null;
/** Registers the service worker. Its URL carries the build id, so every release installs a fresh worker and cache. */
export function registerServiceWorker() {
    if (!("serviceWorker" in navigator) || APP_BUILD === "dev")
        return;
    window.addEventListener("load", () => {
        navigator.serviceWorker.register(`./sw.js?v=${encodeURIComponent(APP_BUILD)}`, { scope: "./" })
            .then((r) => { registration = r; })
            .catch(() => undefined);
    });
}
async function liveBuild() {
    try {
        const res = await fetch(`/patient/version.json?t=${Date.now()}`, { cache: "no-store" });
        if (!res.ok)
            return null;
        const v = (await res.json());
        return typeof v.build === "string" ? v.build : null;
    }
    catch {
        return null; // offline or the file isn't there (local preview): say nothing
    }
}
/** True when a newer version is live than the one running now. */
export function useUpdateReady() {
    const [ready, setReady] = useState(false);
    useEffect(() => {
        if (APP_BUILD === "dev")
            return;
        let stopped = false;
        const check = async () => {
            if (document.visibilityState !== "visible")
                return;
            registration?.update().catch(() => undefined);
            const live = await liveBuild();
            if (!stopped && live && live !== APP_BUILD)
                setReady(true);
        };
        const first = setTimeout(check, 4000);
        const timer = setInterval(check, CHECK_EVERY_MS);
        const onShow = () => { void check(); };
        document.addEventListener("visibilitychange", onShow);
        window.addEventListener("focus", onShow);
        window.addEventListener("online", onShow);
        return () => {
            stopped = true;
            clearTimeout(first);
            clearInterval(timer);
            document.removeEventListener("visibilitychange", onShow);
            window.removeEventListener("focus", onShow);
            window.removeEventListener("online", onShow);
        };
    }, []);
    return ready;
}
/** Loads the new version: lets the waiting service worker take over, then reloads. Sign-in is kept. */
export async function applyUpdate() {
    const reload = () => location.reload();
    try {
        const reg = registration ?? (await navigator.serviceWorker?.getRegistration("./")) ?? null;
        await reg?.update().catch(() => undefined);
        const waiting = reg?.waiting ?? reg?.installing;
        if (waiting && navigator.serviceWorker.controller) {
            navigator.serviceWorker.addEventListener("controllerchange", reload, { once: true });
            waiting.postMessage("skip-waiting");
            setTimeout(reload, 2500); // just in case the worker is slow
            return;
        }
    }
    catch {
        /* fall through */
    }
    reload();
}
