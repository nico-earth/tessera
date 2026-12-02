// Offline shell: cache the app files; never cache the AI endpoint.
const CACHE = "tessera-v8";
const SHELL = ["/", "/index.html", "/styles.css", "/app.js", "/util.js", "/store.js", "/api.js", "/input.js", "/providers.js", "/settings.js", "/diag.js", "/views/plan.js", "/views/settings.js", "/build/engine.js", "/build/native.js",
  "/shapes/itinerary.js", "/shapes/recipe.js", "/shapes/document.js", "/shapes/board.js", "/shapes/canvas.js", "/shapes/calculator.js", "/shapes/decision.js", "/shapes/guide.js", "/formula.js", "/places-search.js", "/shapes/list.js", "/shapes/lesson.js", "/shapes/places.js", "/manifest.webmanifest", "/icons/icon.svg", "/icons/icon-192.png", "/icons/icon-512.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))); self.clients.claim(); });
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.pathname.startsWith("/api/") || url.origin !== location.origin) return;
  // network first so updates show immediately; fall back to cache offline
  e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request).then((r) => r || caches.match("/index.html"))));
});
