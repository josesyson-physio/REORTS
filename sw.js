/* REPORTS phone app — keeps the app working offline once it has been opened.
   Pages load fresh when online; everything else is served from the phone and refreshed in the background.
   Bump VERSION when files change so phones pick up the new copy. */
const VERSION = "reports-v7";
const SHELL = ["./", "index.html", "local.js", "rehab.js", "app.js", "pdf.js", "vibe.js", "tools.js", "inbox.js", "outbox.js", "manifest.webmanifest",
  "learn-feed.json", "library.json", "exercises.json", "logo.jpg", "reports.webp", "strip.webp", "growth-map.jpg",
  "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png",
  "logos/motionrehab.jpg", "logos/rewire.jpg", "logos/smart.jpg", "logos/uniquorn.jpg"];
const EXTRA = ["https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"];

self.addEventListener("install", e => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    await c.addAll(SHELL);
    await Promise.all(EXTRA.map(u => c.add(new Request(u, { mode: "cors" })).catch(() => {})));
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("reports-v") && k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET") return;
  const url = new URL(r.url);
  const same = url.origin === self.location.origin;
  if (same && url.pathname.includes("/admin/")) return;   /* REPORTS Admin has its own offline worker */
  const cacheable = same || /(^|\.)cdnjs\.cloudflare\.com$|(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!cacheable) return;
  if (r.mode === "navigate") {
    e.respondWith((async () => {
      try { const res = await fetch(r); const c = await caches.open(VERSION); c.put("index.html", res.clone()); return res; }
      catch { return (await caches.match("index.html")) || (await caches.match("./")) || Response.error(); }
    })());
    return;
  }
  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    const hit = await c.match(r, { ignoreSearch: same });
    const fresh = fetch(r).then(res => { if (res && (res.ok || res.type === "opaque")) c.put(r, res.clone()); return res; }).catch(() => null);
    if (hit) { e.waitUntil(fresh); return hit; }
    return (await fresh) || Response.error();
  })());
});
