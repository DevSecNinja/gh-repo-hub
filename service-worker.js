/* eslint-env serviceworker */
/**
 * gh-repo-hub service worker (offline-capable PWA).
 *
 * Strategy:
 *   - Precache the full app shell on install (cache:'reload' to bypass HTTP cache).
 *   - Network-first for navigations, ES modules, and the snapshot data (fresh
 *     content ships fast; falls back to cache when offline).
 *   - Cache-first for everything else (css, icons, fonts, images).
 *
 * BUILD_ID is replaced by the deploy workflow on every commit, busting the
 * cache and triggering an auto-update in the page.
 */
const BUILD_ID = "__BUILD_ID__";
const CACHE_NAME = `repo-hub-${BUILD_ID}`;

const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./assets/css/styles.css",
  "./assets/css/design-apple.css",
  "./assets/js/main.js",
  "./assets/js/snapshot.js",
  "./assets/js/filter-sort.js",
  "./assets/js/ui/profile.js",
  "./assets/js/ui/controls.js",
  "./assets/js/ui/showcase.js",
  "./assets/js/ui/repo-card.js",
  "./assets/js/ui/states.js",
  "./assets/js/ui/icons.js",
  "./assets/js/ui/footer.js",
  "./assets/js/ui/view-toggle.js",
  "./assets/js/ui/header-scroll.js",
  "./assets/js/ui/deviations.js",
  "./assets/js/ui/workflows-center.js",
  "./assets/js/config.js",
  "./assets/js/auth/init.js",
  "./assets/js/auth/session.js",
  "./assets/js/github/client.js",
  "./assets/js/github/workflows.js",
  "./assets/js/compliance/evidence.js",
  "./assets/js/compliance/engine.js",
  "./assets/js/renovate/classify.js",
  "./assets/js/workflows/classify.js",
  "./assets/js/workflows/parse-triggers.js",
  "./assets/js/ui/compliance-badge.js",
  "./assets/js/ui/auth-controls.js",
  "./assets/js/ui/token-entry.js",
  "./assets/js/ui/renovate-center.js",
  "./assets/js/vendor/json5.min.js",
  "./assets/img/logo.svg",
  "./assets/img/favicon-16.png",
  "./assets/img/favicon-32.png",
  "./assets/img/apple-touch-icon.png",
  "./assets/img/icon-192.png",
  "./assets/img/icon-512.png",
  "./assets/img/icon-maskable-512.png",
  "./data/snapshot.json",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await cache.addAll(
        APP_SHELL.map((url) => new Request(url, { cache: "reload" })),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isHtml =
    req.mode === "navigate" ||
    (req.headers.get("accept") ?? "").includes("text/html");
  const isModule = url.pathname.endsWith(".js");
  const isData = url.pathname.endsWith("/data/snapshot.json");

  if (isHtml || isModule || isData) {
    event.respondWith(networkFirst(req));
  } else {
    event.respondWith(cacheFirst(req));
  }
});

async function networkFirst(req) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const fresh = await fetch(new Request(req, { cache: "no-cache" }));
    if (fresh.ok) cache.put(req, fresh.clone());
    return fresh;
  } catch {
    const cached = await cache.match(req);
    if (cached) return cached;
    const fallback =
      (await cache.match(new URL("./index.html", self.location.href).href)) ??
      (await cache.match("./index.html")) ??
      (await cache.match("./"));
    if (fallback) return fallback;
    throw new Error("offline-and-not-cached");
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(req);
  if (cached) return cached;
  try {
    const fresh = await fetch(new Request(req, { cache: "no-cache" }));
    if (fresh.ok) cache.put(req, fresh.clone());
    return fresh;
  } catch {
    return new Response("", { status: 503, statusText: "Service Unavailable" });
  }
}
