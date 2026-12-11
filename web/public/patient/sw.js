// NMConnect patient app: opens instantly and offline from the Home Screen, and never gets stuck on an old version.
// - The page itself: network first (so each new release arrives), the cached copy only when offline.
// - Hashed /assets/ files: cache first (their names change with every release).
// - version.json and this file: never cached here, so the app can always see which version is live.
// - Each release registers sw.js?v=<build>, so a fresh worker and cache come with it and old caches are removed.
// Firestore and other sites are never cached here (Firestore keeps its own offline copy).
const VERSION = new URL(self.location.href).searchParams.get("v") || "1";
const CACHE = "nmconnect-patient-" + VERSION;
const SHELL = ["/patient/", "/patient/manifest.webmanifest", "/patient/apple-touch-icon.png", "/patient/icon-192.png"];
const NEVER_CACHE = ["/patient/version.json", "/patient/sw.js"];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" }))))
      // The very first install takes over at once. Later ones wait until the patient taps "Update" (or reopens the app),
      // so a page that is open keeps working with the files it started with.
      .then(() => { if (!self.registration.active) return self.skipWaiting(); }),
  );
});

self.addEventListener("message", (e) => {
  if (e.data === "skip-waiting") self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("nmconnect-patient-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;
  if (NEVER_CACHE.includes(url.pathname)) return;

  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put("/patient/", copy)); }
          return res;
        })
        .catch(() => caches.match("/patient/")),
    );
    return;
  }

  if (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/patient/")) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      })),
    );
  }
});
