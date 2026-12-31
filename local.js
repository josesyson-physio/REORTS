/* REPORTS phone app — used when REPORTS is opened from GitHub Pages or from the home-screen icon.
   No Claude and no AI: every record is kept only on this phone (IndexedDB).
   Nobody's name or email is in the repo: each therapist opens a personal setup link from Dr. Jose
   (…/REORTS/#join=CODE), or pastes it on the setup screen. Inside Claude this file does nothing. */
(() => {
  const on = /\.github\.io$/i.test(location.hostname) || /[?&]app(=|&|$)/.test(location.search);
  if (!on) return;
  window.MP_STANDALONE = true;
  document.documentElement.classList.add("app");

  /* ---------- storage on this phone ---------- */
  const mem = new Map(), subs = new Set(), LS = "reports.docs";
  let idb = null, lsT = null;
  const clone = v => (v == null ? v : JSON.parse(JSON.stringify(v)));
  const openStore = () => new Promise(res => {
    try {
      const rq = indexedDB.open("reports-app", 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore("docs");
      rq.onsuccess = () => {
        idb = rq.result;
        const cur = idb.transaction("docs").objectStore("docs").openCursor();
        cur.onsuccess = () => { const c = cur.result; if (c) { mem.set(c.key, c.value); c.continue(); } else res(); };
        cur.onerror = () => res();
      };
      rq.onerror = () => res(); rq.onblocked = () => res();
    } catch { res(); }
  }).then(() => {
    if (idb) return;
    try { Object.entries(JSON.parse(localStorage.getItem(LS) || "{}")).forEach(([k, v]) => mem.set(k, v)); } catch {}
  });
  const inColl = (k, c) => k.startsWith(c + "/") && !k.slice(c.length + 1).includes("/");
  const OPS = { ">=": (a, b) => a >= b, "<=": (a, b) => a <= b, ">": (a, b) => a > b, "<": (a, b) => a < b, "==": (a, b) => a === b, "!=": (a, b) => a !== b };
  const snapOf = (c, f) => {
    const docs = [];
    for (const [k, v] of mem) if (inColl(k, c) && (!f || f(v))) { const d = clone(v); docs.push({ id: k.slice(c.length + 1), exists: true, data: () => clone(d) }); }
    return { docs, size: docs.length, empty: !docs.length };
  };
  const notify = path => { const c = path.slice(0, path.lastIndexOf("/")); subs.forEach(s => { if (s.c === c) setTimeout(() => s.cb(snapOf(s.c, s.f)), 0); }); };
  const HOOKS = [];
  const write = (path, val) => new Promise((res, rej) => {
    if (val === undefined) mem.delete(path); else mem.set(path, clone(val));
    notify(path); HOOKS.forEach(h => { try { h(path, val); } catch {} });
    if (!idb) {
      clearTimeout(lsT);
      lsT = setTimeout(() => { try { localStorage.setItem(LS, JSON.stringify(Object.fromEntries(mem))); } catch {} }, 50);
      return res();
    }
    try {
      const tx = idb.transaction("docs", "readwrite"), st = tx.objectStore("docs");
      if (val === undefined) st.delete(path); else st.put(clone(val), path);
      tx.oncomplete = () => res();
      tx.onerror = tx.onabort = () => rej(new Error("Could not save on this phone — is the storage full?"));
    } catch (e) { rej(e); }
  });
  const coll = (c, f) => ({
    where: (field, op, v) => coll(c, d => (!f || f(d)) && (OPS[op] || OPS["=="])(d?.[field], v)),
    get: async () => snapOf(c, f),
    onSnapshot: cb => { const s = { c, f, cb }; subs.add(s); setTimeout(() => cb(snapOf(c, f)), 0); return () => subs.delete(s); }
  });
  const DB = {
    collection: c => coll(c),
    doc: p => {
      const id = p.split("/").pop();
      return {
        id,
        get: async () => { const v = mem.get(p); return { id, exists: v !== undefined, data: () => clone(v) }; },
        set: d => write(p, d),
        delete: () => write(p, undefined),
        update: d => (mem.has(p) ? write(p, { ...mem.get(p), ...d }) : Promise.reject(new Error("Not found")))
      };
    }
  };

  /* ---------- personal setup links: #join=CODE, CODE = base64url("t-id|Dr. Name|clinic letters") ---------- */
  const CL = { S: "MotionPlus Rehab, Shimoga", U: "UniQuorn Pediatric Ability Center, Hyderabad", E: "UniQuorn EduPlay, Hyderabad", H: "Smart Rehab, Hyderabad", B: "Rewire Rehab Centre, Bijapur" };
  const decode = text => {
    try {
      const m = String(text || "").trim().match(/join=([A-Za-z0-9_-]{8,400})/) || String(text || "").trim().match(/^([A-Za-z0-9_-]{8,400})$/);
      if (!m) return null;
      const b = m[1].replace(/-/g, "+").replace(/_/g, "/"), pad = b + "=".repeat((4 - b.length % 4) % 4);
      const [id, name, codes] = new TextDecoder().decode(Uint8Array.from(atob(pad), c => c.charCodeAt(0))).split("|");
      const clinics = [...new Set(String(codes || "").split(""))].map(k => CL[k]).filter(Boolean);
      if (!/^t-[a-z0-9-]{1,40}$/.test(id || "") || !name || name.length > 60 || !clinics.length) return null;
      return { id, name: name.trim(), clinic: clinics[0], clinics, role: "physio" };
    } catch { return null; }
  };
  const join = async text => { const t = decode(text); if (!t) return null; await write("team/" + t.id, t); await write("app/joined", { id: t.id, at: new Date().toISOString() }); return t; };
  window.MP_APP = { join, joined: () => mem.get("app/joined")?.id || null, onWrite: f => HOOKS.push(f) };

  /* ---------- this phone's id ---------- */
  let dev = "d_local";
  const ready = openStore().then(async () => {
    dev = mem.get("app/device")?.id;
    if (!dev) { dev = "d_" + Array.from(crypto.getRandomValues(new Uint8Array(9)), b => b.toString(16).padStart(2, "0")).join(""); await write("app/device", { id: dev, at: new Date().toISOString() }).catch(() => {}); }
    const link = (location.hash + "&" + location.search).match(/join=[A-Za-z0-9_-]+/);
    if (link) { await join(link[0]).catch(() => {}); try { history.replaceState(null, "", location.pathname + location.search.replace(/[?&]join=[^&]*/, "")); } catch {} }
    try { navigator.storage?.persist?.(); } catch {}
  });
  const blank = id => ({ id, name: "", email: null, avatarUrl: "", color: "#70dafa", isMe: id === dev, guest: false, roles: null });
  const USER = {
    id: async () => dev, isOwner: async () => false, canEdit: async () => false, can: async () => null,
    me: async () => ({ ...blank(dev), isOwner: false, canEdit: false }),
    profiles: async ids => Object.fromEntries([].concat(ids).map(i => [i, blank(i)])),
    name: async () => "", email: async () => null, avatarUrl: async () => null, search: async () => []
  };
  window.claude = { use: async n => { await ready; return n === "db" ? DB : n === "user" ? USER : null; } };

  /* ---------- works offline once opened ---------- */
  if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));

  /* ---------- opening screen ---------- */
  const t0 = Date.now();
  ready.then(() => setTimeout(() => {
    document.documentElement.classList.add("booted");
    setTimeout(() => document.getElementById("splash")?.remove(), 600);
  }, Math.max(0, 1100 - (Date.now() - t0))));

  /* ---------- install, backup and restore ---------- */
  const isInstalled = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  let promptEv = null;
  addEventListener("beforeinstallprompt", e => { e.preventDefault(); promptEv = e; showInstall(); });
  addEventListener("appinstalled", () => { promptEv = null; document.getElementById("instBar")?.remove(); const b = document.getElementById("instB"); if (b) b.hidden = true; });
  const install = async () => {
    if (promptEv) { promptEv.prompt(); try { await promptEv.userChoice; } catch {} promptEv = null; document.getElementById("instBar")?.remove(); return; }
    alert(isIOS ? "On iPhone: tap the Share button in Safari, then “Add to Home Screen”." : "Open your browser menu (⋮) and tap “Install app” or “Add to Home screen”.");
  };
  function showInstall() {
    const b = document.getElementById("instB"); if (b) b.hidden = isInstalled();
    if (isInstalled() || document.getElementById("instBar")) return;
    let later = 0; try { later = Number(localStorage.getItem("reports.installLater") || 0); } catch {}
    if (Date.now() - later < 864e5) return;
    if (!promptEv && !isIOS) return;
    const bar = document.createElement("div"); bar.id = "instBar"; bar.setAttribute("role", "region"); bar.setAttribute("aria-label", "Install REPORTS");
    bar.innerHTML = `<img src="icons/icon-192.png" alt=""><span><b>Install REPORTS</b><small>${isIOS && !promptEv ? "Tap Share, then “Add to Home Screen”." : "Opens like an app and keeps your records safe."}</small></span>${promptEv ? '<button class="btn red" data-i="go">Install</button>' : ""}<button class="btn ghost" data-i="later" aria-label="Not now">✕</button>`;
    bar.onclick = e => { const a = e.target.closest("[data-i]")?.dataset.i; if (a === "go") install(); if (a === "later") { try { localStorage.setItem("reports.installLater", String(Date.now())); } catch {} bar.remove(); } };
    document.body.append(bar);
  }
  const SKIP = /^(team|claims|vault|app)\//;
  const backup = () => {
    const docs = {}; for (const [k, v] of mem) if (!SKIP.test(k)) docs[k] = v;
    const n = Object.keys(docs).filter(k => k.startsWith("patients/")).length;
    const blob = new Blob([JSON.stringify({ format: "reports-backup/1", exportedAt: new Date().toISOString(), docs })], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `REPORTS backup ${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    try { localStorage.setItem("reports.lastBackup", new Date().toISOString()); } catch {}
    const s = document.getElementById("bkWhen"); if (s) s.textContent = `Backed up just now · ${n} patient${n === 1 ? "" : "s"}`;
  };
  const restore = async file => {
    try {
      const j = JSON.parse(await file.text());
      if (j?.format !== "reports-backup/1" || typeof j.docs !== "object") return alert("This file is not a REPORTS backup.");
      const entries = Object.entries(j.docs).filter(([k]) => !SKIP.test(k) && /^[a-z]+\/[^/]+$/i.test(k));
      const n = entries.filter(([k]) => k.startsWith("patients/")).length;
      if (!confirm(`Restore ${n} patient${n === 1 ? "" : "s"} and their records from this backup? Records already on this phone with the same ID are replaced.`)) return;
      for (const [k, v] of entries) await write(k, v);
      alert("Backup restored ✅"); location.reload();
    } catch { alert("Could not read this backup file."); }
  };
  const addPanel = () => {
    const acc = document.getElementById("account"); if (!acc || document.getElementById("appBox")) return;
    let last = ""; try { last = localStorage.getItem("reports.lastBackup") || ""; } catch {}
    const box = document.createElement("div"); box.id = "appBox"; box.className = "appbox";
    box.innerHTML = `<h3>📱 This phone</h3><p class="note">Your records are saved only on this phone. Back up once a week and keep the file private — it holds patient records.</p>
      <p class="note" id="bkWhen">${last ? "Last backup: " + new Date(last).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "No backup yet"}</p>
      <div class="row"><button class="btn" id="bkB" type="button">⬇ Back up</button><button class="btn" id="rsB" type="button">⬆ Restore</button><input type="file" id="rsF" accept="application/json,.json" hidden></div>
      <button class="btn red" id="instB" type="button" hidden>📲 Install REPORTS</button>`;
    acc.append(box);
    box.querySelector("#bkB").onclick = backup;
    box.querySelector("#rsB").onclick = () => box.querySelector("#rsF").click();
    box.querySelector("#rsF").onchange = e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) restore(f); };
    box.querySelector("#instB").onclick = install;
    showInstall();
  };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", addPanel); else addPanel();
})();
