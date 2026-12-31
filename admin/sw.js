/* REPORTS Admin — works offline once opened. Pages load fresh when online; other files come from this laptop
   and refresh in the background. Bump VERSION when files change. */
const VERSION = "reports-admin-v11";
const SHELL = ["./", "index.html", "admin.css", "admin.js", "../rehab.js", "../inbox.js", "qrcode.js", "manifest.webmanifest", "icons/admin-192.png", "icons/admin-512.png", "icons/admin-180.png",
  "../logo.jpg", "../logos/motionrehab.jpg", "../logos/rewire.jpg", "../logos/smart.jpg", "../logos/uniquorn.jpg"];
self.addEventListener("install", e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith("reports-admin-") && k !== VERSION) await caches.delete(k); await self.clients.claim(); })()); });
self.addEventListener("fetch", e => {
  const r = e.request; if (r.method !== "GET") return;
  const url = new URL(r.url), same = url.origin === self.location.origin;
  if (!same && !/(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) return;
  if (r.mode === "navigate") {
    e.respondWith((async () => { try { const res = await fetch(r); (await caches.open(VERSION)).put("index.html", res.clone()); return res; } catch { return (await caches.match("index.html")) || (await caches.match("./")) || Response.error(); } })());
    return;
  }
  e.respondWith((async () => {
    const c = await caches.open(VERSION), hit = await c.match(r, { ignoreSearch: same });
    const fresh = fetch(r).then(res => { if (res && (res.ok || res.type === "opaque")) c.put(r, res.clone()); return res; }).catch(() => null);
    if (hit) { e.waitUntil(fresh); return hit; }
    return (await fresh) || Response.error();
  })());
});
