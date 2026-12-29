/* REPORTS Admin — the laptop app for MotionPlus Physio admins.
   Therapists' weekly WhatsApp PDFs carry their records inside (see ../pdf.js, "MPDATA").
   Drop those PDFs here: patients, sessions, weekly notes, attendance and points are added,
   and monthly reports, discharge summaries and other documents are made from them.
   Everything is kept only on this computer (IndexedDB "reports-admin"). No AI, no server. */
(() => {
"use strict";

/* ---------- helpers ---------- */
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = n => String(n).padStart(2, "0");
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => ymd(new Date());
const parse = s => { const [y, m, d] = String(s).split("-").map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
const monday = s => { const d = parse(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return ymd(d); };
const nice = s => s ? parse(s).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "";
const niceS = s => s ? parse(s).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "";
const dayName = s => parse(s).toLocaleDateString("en-IN", { weekday: "short" });
const ym = s => String(s).slice(0, 7);
const monthName = m => m ? new Date(+m.slice(0, 4), +m.slice(5, 7) - 1, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" }) : "";
const monthRange = m => { const d = new Date(+m.slice(0, 4), +m.slice(5, 7), 0); return [m + "-01", ymd(d)]; };
const weekLabel = w => `${niceS(w)} – ${nice(addDays(w, 5))}`;
const slug = s => String(s || "").toLowerCase().replace(/^\s*dr\.?\s*/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const nameToks = n => String(n || "").toLowerCase().replace(/^\s*dr\.?\s*/, "").replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean);
const sameName = (a, b) => { const x = nameToks(a), y = nameToks(b); if (!x.length || !y.length) return false; const [s2, l] = x.length <= y.length ? [x, y] : [y, x]; return s2.every(w => l.includes(w)); };
const coverForOf = p => (p?.covers || []).slice(-1)[0]?.for || p?.therapist || "";
const has = v => v !== undefined && v !== null && v !== "";
const avg = a => { const v = a.filter(x => x !== null && x !== undefined && !isNaN(x)); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
const round = (x, d = 0) => x === null || x === undefined ? null : Math.round(x * 10 ** d) / 10 ** d;
const plural = (n, w, ws = w + "s") => `${n} ${n === 1 ? w : ws}`;
const short = c => String(c || "").split(",")[0];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const hm = iso => { if (!iso) return ""; const d = new Date(iso); return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }); };
const minsOfDay = iso => { if (!iso) return null; const d = new Date(iso); return d.getHours() * 60 + d.getMinutes(); };
const clock = m => m === null ? "—" : `${((Math.floor(m / 60) + 11) % 12) + 1}:${pad(Math.round(m % 60))} ${m >= 720 ? "pm" : "am"}`;
const CLINICS = ["MotionPlus Rehab, Shimoga", "UniQuorn Pediatric Ability Center, Hyderabad", "UniQuorn EduPlay, Hyderabad", "Smart Rehab, Hyderabad", "Rewire Rehab Centre, Bijapur"];
const LOGO = { "MotionPlus Rehab, Shimoga": "../logos/motionrehab.jpg", "UniQuorn Pediatric Ability Center, Hyderabad": "../logos/uniquorn.jpg", "UniQuorn EduPlay, Hyderabad": "../logos/uniquorn.jpg", "Smart Rehab, Hyderabad": "../logos/smart.jpg", "Rewire Rehab Centre, Bijapur": "../logos/rewire.jpg" };
const STATUS = ["Improvement", "No change", "Regression"];
const toastEl = $("#toast"), main = $("#main");
const toast = t => { toastEl.textContent = t; toastEl.classList.add("on"); clearTimeout(toast.k); toast.k = setTimeout(() => toastEl.classList.remove("on"), 2600); };

/* ---------- storage on this computer ---------- */
const store = (() => {
  const mem = new Map(); let db = null;
  const open = () => new Promise(res => {
    try {
      const rq = indexedDB.open("reports-admin", 1);
      rq.onupgradeneeded = () => { rq.result.createObjectStore("docs"); rq.result.createObjectStore("files"); };
      rq.onsuccess = () => {
        db = rq.result;
        const cur = db.transaction("docs").objectStore("docs").openCursor();
        cur.onsuccess = () => { const c = cur.result; if (c) { mem.set(c.key, c.value); c.continue(); } else res(true); };
        cur.onerror = () => res(false);
      };
      rq.onerror = () => res(false); rq.onblocked = () => res(false);
    } catch { res(false); }
  });
  const tx = (st, fn) => new Promise((res, rej) => {
    if (!db) return res();
    try { const t = db.transaction(st, "readwrite"); fn(t.objectStore(st)); t.oncomplete = () => res(); t.onerror = t.onabort = () => rej(t.error || new Error("Could not save on this computer")); } catch (e) { rej(e); }
  });
  return {
    open, get ok() { return !!db; },
    get: k => mem.get(k), has: k => mem.has(k),
    each: fn => { for (const [k, v] of mem) fn(k, v); },
    all: pre => { const out = [], p = pre + "/"; for (const [k, v] of mem) if (k.startsWith(p)) out.push(v); return out; },
    put: (k, v) => { mem.set(k, v); return tx("docs", s => s.put(v, k)); },
    putMany: list => { list.forEach(([k, v]) => mem.set(k, v)); return tx("docs", s => list.forEach(([k, v]) => s.put(v, k))); },
    del: k => { mem.delete(k); return tx("docs", s => s.delete(k)); },
    putFile: (k, b) => tx("files", s => s.put(b, k)),
    getFile: k => new Promise(res => { if (!db) return res(null); try { const r = db.transaction("files").objectStore("files").get(k); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); } catch { res(null); } }),
    allFiles: () => new Promise(res => { if (!db) return res([]); const out = []; try { const cur = db.transaction("files").objectStore("files").openCursor(); cur.onsuccess = () => { const c = cur.result; if (c) { out.push([c.key, c.value]); c.continue(); } else res(out); }; cur.onerror = () => res(out); } catch { res(out); } }),
    clear: () => { mem.clear(); return Promise.all([tx("docs", s => s.clear()), tx("files", s => s.clear())]); }
  };
})();
const log = (t, text) => store.put("log/" + new Date().toISOString() + "_" + uid(), { at: new Date().toISOString(), t, text }).catch(() => {});

/* ---------- settings, text size, theme ---------- */
const setting = (k, d = {}) => ({ ...d, ...(store.get("set/" + k) || {}) });
const admin = () => setting("admin", { name: "Dr. Jose", title: "" });
const clinicInfo = c => (setting("clinics")[c] || {});
const applyUI = () => { const u = setting("ui", { size: "m", theme: "system" }); document.documentElement.dataset.size = u.size; if (u.theme === "system") delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = u.theme; };

/* ---------- passcode (locks the screen) ---------- */
const enc8 = new TextEncoder();
const b64 = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = x => Uint8Array.from(atob(x), c => c.charCodeAt(0));
async function pinHash(pin, salt, iter) { const k = await crypto.subtle.importKey("raw", enc8.encode(pin), "PBKDF2", false, ["deriveBits"]); return b64(new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, k, 256))); }
async function setPin(pin) { const salt = crypto.getRandomValues(new Uint8Array(16)), iter = 210000; await store.put("set/lock", { salt: b64(salt), hash: await pinHash(pin, salt, iter), iter, at: new Date().toISOString() }); }
async function checkPin(pin) { const L = store.get("set/lock"); return !!L && (await pinHash(pin, unb64(L.salt), L.iter)) === L.hash; }
const okPin = x => /^\d{4,12}$/.test(x || "");
const LOCK = { on: true, last: Date.now(), tries: 0, wait: 0 };
["pointerdown", "keydown", "wheel", "touchstart"].forEach(ev => addEventListener(ev, () => { LOCK.last = Date.now(); }, { passive: true }));
setInterval(() => { if (!LOCK.on && Date.now() - LOCK.last > (setting("ui", { lock: 10 }).lock || 10) * 60000) lock(); }, 15000);
const gate = $("#gate"), gateF = $("#gateF"), gateMsg = $("#gateMsg"), appEl = $("#app");
function lock() { LOCK.on = true; toastEl.classList.remove("on"); if($("#dlg").open) $("#dlg").close("no"); appEl.hidden = true; appEl.inert = true; showGate("unlock"); }
function unlock() { LOCK.on = false; LOCK.last = Date.now(); gate.hidden = true; appEl.hidden = false; appEl.inert = false; render(true); }
function showGate(mode) {
  gate.hidden = false; gateMsg.textContent = ""; gateF.dataset.mode = mode;
  const a = admin();
  if (mode === "create") {
    $("#gateSub").textContent = "Set up your administrator profile on this laptop.";
    $("#gateBody").innerHTML = `<div class="f"><label for="gName">Your name (for report signatures)</label><input id="gName" value="${esc(a.name)}" autocomplete="name"></div>
      <div class="f"><label for="gPin1">Choose a passcode (4–12 digits)</label><input id="gPin1" class="pin" type="password" inputmode="numeric" maxlength="12" autocomplete="new-password"></div>
      <div class="f"><label for="gPin2">Type it again</label><input id="gPin2" class="pin" type="password" inputmode="numeric" maxlength="12" autocomplete="new-password"></div>`;
    $("#gateGo").textContent = "Set up workspace";
    setTimeout(() => $("#gName")?.focus(), 50);
  } else {
    $("#gateSub").textContent = `Welcome back, ${a.name}. Enter your passcode.`;
    $("#gateBody").innerHTML = `<div class="f"><label for="gPin" class="sr">Passcode</label><input id="gPin" class="pin" type="password" inputmode="numeric" maxlength="12" autocomplete="current-password" placeholder="Passcode"></div>
      <p class="small" style="margin:0"><button type="button" class="btn ghost sm" id="gForgot" style="color:#1c64c8;border:0">Forgot the passcode?</button></p>`;
    $("#gateGo").textContent = "Unlock";
    setTimeout(() => $("#gPin")?.focus(), 50);
  }
}
const bad = t => { gateMsg.textContent = t; gateF.classList.remove("shake"); void gateF.offsetWidth; gateF.classList.add("shake"); };
gateF.addEventListener("submit", async e => {
  e.preventDefault();
  if (gateF.dataset.mode === "create") {
    const name = $("#gName").value.trim(), a = $("#gPin1").value.trim(), b = $("#gPin2").value.trim();
    if (!name) return bad("Type your name.");
    if (!okPin(a)) return bad("Use 4 to 12 digits.");
    if (a !== b) return bad("The two passcodes don't match.");
    await store.put("set/admin", { ...admin(), name }); await setPin(a); log("lock", "Passcode set up"); unlock(); return;
  }
  if (Date.now() < LOCK.wait) return bad("Too many tries. Wait 30 seconds.");
  if (await checkPin($("#gPin").value.trim())) { LOCK.tries = 0; unlock(); }
  else { if (++LOCK.tries >= 5) { LOCK.tries = 0; LOCK.wait = Date.now() + 30000; } $("#gPin").value = ""; bad("Wrong passcode."); }
});
gate.addEventListener("click", async e => {
  if (e.target.id !== "gForgot") return;
  $("#gateBody").innerHTML = `<p style="text-align:left">A forgotten passcode can't be recovered, because it never leaves this laptop. You can erase this laptop's REPORTS Admin data and start again, then use <b>Restore backup</b> in Settings to bring your records back.</p>
    <div class="f" style="text-align:left"><label for="gErase">Type ERASE to wipe this laptop's admin data</label><input id="gErase" autocomplete="off"></div>
    <button type="button" class="btn red" id="gEraseGo">Erase and start again</button>`;
  $("#gEraseGo").onclick = async () => { if ($("#gErase").value.trim() !== "ERASE") return bad("Type ERASE in capitals."); await store.clear(); dirty(); showGate("create"); };
});

/* ---------- index of records ---------- */
let IX = null;
const dirty = () => { IX = null; };
function idx() {
  if (IX) return IX;
  const ses = new Map(), wk = new Map(), rcv = new Map(), att = [], pts = [], months = new Set();
  store.each((k, v) => {
    const t = k.slice(0, k.indexOf("/"));
    if (t === "ses") { if (!ses.has(v.patientId)) ses.set(v.patientId, []); ses.get(v.patientId).push(v); months.add(ym(v.date)); }
    else if (t === "wk") { if (!wk.has(v._pid)) wk.set(v._pid, {}); wk.get(v._pid)[v._mon] = v; }
    else if (t === "rcv") { if (!rcv.has(v.pid)) rcv.set(v.pid, {}); rcv.get(v.pid)[v.mon] = v; }
    else if (t === "att") { att.push(v); months.add(ym(v.date)); }
    else if (t === "pts") pts.push(v);
  });
  ses.forEach(a => a.sort((x, y) => x.date.localeCompare(y.date)));
  att.sort((a, b) => a.date.localeCompare(b.date));
  /* compensated patients: a colleague's record of the same patient joins the therapist's own record (same name and clinic) */
  const raw = store.all("pat"), link = new Map(), linked = new Map(), own = new Map(ses), hand = new Map();
  raw.filter(p => p.coverOnly).forEach(p => {
    const forN = coverForOf(p), cands = raw.filter(o => !o.coverOnly && o.id !== p.id && slug(o.name) === slug(p.name) && (!p.clinic || !o.clinic || o.clinic === p.clinic));
    const pref = cands.filter(o => therapistsOf(o).some(t => sameName(t, forN)));
    const hit = pref.length === 1 ? pref[0] : !pref.length && cands.length === 1 ? cands[0] : null;
    if (hit) { link.set(p.id, hit.id); if (!linked.has(hit.id)) linked.set(hit.id, []); linked.get(hit.id).push(p.id); }
  });
  linked.forEach((cps, id) => { const m = [...(own.get(id) || [])]; cps.forEach(c => m.push(...(own.get(c) || []))); m.sort((x, y) => x.date.localeCompare(y.date)); ses.set(id, m); });
  wk.forEach((byMon, pid) => Object.values(byMon).forEach(w => { if (!w.handover) return; const k = link.get(pid) || pid; if (!hand.has(k)) hand.set(k, []); hand.get(k).push(w); }));
  return IX = { ses, own, wk, rcv, att, pts, link, linked, hand, months: [...months].sort().reverse() };
}
const pats = () => { const L = idx().link; return store.all("pat").filter(p => !L.has(p.id)).sort((a, b) => (a.name || "").localeCompare(b.name || "")); };
const P = id => store.get("pat/" + id);
const sessOf = id => idx().ses.get(id) || [];
const fieldName = k => (store.get("meta/fields") || {})[k] || k || "";
const SC = () => store.get("meta/sc") || {};
const measOf = id => store.get("meas/" + id) || [];
const masNum = v => v === "1+" ? 1.5 : Number(v);
const norm = (sc, v) => { const s = SC()[sc]; if (!s || !has(v)) return null; const n = sc === "mas" ? masNum(v) : Number(v); if (isNaN(n)) return null; const p = (n - s.min) / (s.max - s.min) * 100; return s.inv ? 100 - p : p; };
const label = (sc, v) => { const s = SC()[sc]; const o = s?.o?.find(x => String(x[0]) === String(v)); return o ? `${v} · ${o[1]}` : has(v) ? String(v) : "—"; };
const therapistsOf = p => [...new Set([...(p.therapists || []), p.therapist].filter(Boolean))];
const isDischarged = p => p.adminStatus === "discharged";
const statusChip = p => isDischarged(p) ? `<span class="chip">Discharged${p.dischargeDate ? " " + esc(niceS(p.dischargeDate)) : ""}</span>` : p.active === false ? `<span class="chip a">Paused by therapist</span>` : `<span class="chip g">Active</span>`;
const trendChip = o => o === "Improving" ? `<span class="chip g">Improving</span>` : o === "Needs attention" ? `<span class="chip r">Needs attention</span>` : o === "Stable" ? `<span class="chip a">Stable</span>` : o === "Recorded" ? `<span class="chip b">Recorded</span>` : `<span class="chip">No data</span>`;

/* outcome numbers for one patient over a period */
function stats(id, from, to) {
  const p = P(id) || {}, all = sessOf(id), ss = all.filter(s => s.date >= from && s.date <= to);
  const present = ss.filter(s => s.attendance === "Present"), absent = ss.filter(s => s.attendance === "Absent"), cancelled = ss.filter(s => s.attendance === "Cancelled");
  const minutes = present.reduce((t, s) => t + (Number(s.duration) || 0), 0);
  const start = [from, p.startDate, all[0]?.date].filter(Boolean).sort().pop(), lastRec = all[all.length - 1]?.date || from, end = [to, lastRec].sort()[0];
  let workDays = 0; for (let d = start; d <= end; d = addDays(d, 1)) if (parse(d).getDay() !== 0) workDays++;
  const planned = Number(p.plan) && workDays ? Math.max(ss.length, Math.round(Number(p.plan) * workDays / 6)) : 0;
  const base = store.get("base/" + id);
  const meas = measOf(id).map(m => {
    const pts = present.filter(s => has(s.scores?.[m.k])).map(s => ({ d: s.date, raw: s.scores[m.k], v: norm(m.sc, s.scores[m.k]) }));
    const first = pts[0] || null, last = pts[pts.length - 1] || null;
    const allPts = all.filter(s => s.attendance === "Present" && has(s.scores?.[m.k]));
    const b = base && has(base.scores?.[m.k]) ? { d: base.date, raw: base.scores[m.k], v: norm(m.sc, base.scores[m.k]) } : allPts[0] ? { d: allPts[0].date, raw: allPts[0].scores[m.k], v: norm(m.sc, allPts[0].scores[m.k]) } : null;
    const lastEver = allPts.length ? { d: allPts[allPts.length - 1].date, raw: allPts[allPts.length - 1].scores[m.k], v: norm(m.sc, allPts[allPts.length - 1].scores[m.k]) } : null;
    return { ...m, pts, first, last, delta: first && last && pts.length > 1 ? last.v - first.v : null, base: b, lastEver };
  });
  const scored = meas.filter(m => m.sc !== "mas");
  const dayAvg = s => avg(scored.map(m => norm(m.sc, s.scores?.[m.k])));
  const weekly = [];
  for (let w = monday(from); w <= to; w = addDays(w, 7)) { const ws = present.filter(s => s.date >= w && s.date <= addDays(w, 6)); weekly.push({ w, v: avg(ws.map(dayAvg)), n: ws.length }); }
  const daily = present.map(s => ({ d: s.date, v: dayAvg(s) })).filter(x => x.v !== null);
  const change = daily.length > 1 ? daily[daily.length - 1].v - daily[0].v : null;
  const pain = present.filter(s => has(s.pain)).map(s => ({ d: s.date, v: Number(s.pain) }));
  const painChange = pain.length > 1 ? pain[pain.length - 1].v - pain[0].v : null;
  const statusN = Object.fromEntries(STATUS.map(x => [x, ss.filter(s => s.status === x).length]));
  const actsMap = {}; present.forEach(s => Object.entries(s.acts || {}).forEach(([a, on]) => { if (on) actsMap[a] = (actsMap[a] || 0) + 1; }));
  const acts = Object.entries(actsMap).sort((a, b) => b[1] - a[1]);
  const exS = [...present].reverse().find(s => (s.exercises || []).some(x => x.name));
  const ex = exS ? exS.exercises.filter(x => x.name) : [];
  const wks = idx().wk.get(id) || {};
  const notes = Object.values(wks).filter(w => w._mon >= monday(from) && w._mon <= to).sort((a, b) => a._mon.localeCompare(b._mon));
  let overall = "No data";
  if (present.length) {
    const sc = (change ?? 0) - (painChange ?? 0) * 4 + (statusN.Improvement - statusN.Regression) * 3;
    overall = change === null && painChange === null && !statusN.Improvement && !statusN.Regression ? "Recorded" : sc > 4 ? "Improving" : sc < -4 ? "Needs attention" : "Stable";
  }
  const marked = present.length + absent.length + cancelled.length;
  return { p, ss, present, absent, cancelled, minutes, planned, attPct: marked ? Math.round(present.length / marked * 100) : null, meas, weekly, daily, change, pain, painChange, statusN, acts, ex, notes, overall };
}
const changeTxt = d => d === null || d === undefined ? "—" : `${d >= 0 ? "+" : ""}${Math.round(d)} pts`;
const changeCls = d => d === null || d === undefined || Math.abs(d) < 1 ? "" : d > 0 ? "up" : "down";

/* ---------- reading the weekly PDFs ---------- */
async function sha(u8) { return [...new Uint8Array(await crypto.subtle.digest("SHA-256", u8))].map(b => b.toString(16).padStart(2, "0")).join(""); }
async function unpack(u8) {
  let txt = ""; for (let i = 0; i < u8.length; i += 0x8000) txt += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  const m = txt.match(/MPDATA1(Z?):([A-Za-z0-9+/=]+)/);
  if (!m) return null;
  const bytes = unb64(m[2]);
  const json = m[1] === "Z" ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text() : new TextDecoder().decode(bytes);
  const d = JSON.parse(json);
  return d && d.f === "mp-weekly/1" ? d : null;
}
async function merge(d, hash, file, u8) {
  const by = d.by || {}, hit = rosterHit(String(by.name || "").trim()), tname = hit ? hit.name : String(by.name || "Unknown therapist").trim(), ts = slug(tname) || "unknown", at = d.at || new Date().toISOString(), week = d.week;
  const kind = d.kind === "cover" ? "cover" : "weekly", coverFor = String(d.cover?.for || "").trim();
  const W = [["meta/sc", { ...(store.get("meta/sc") || {}), ...(d.sc || {}) }], ["meta/fields", { ...(store.get("meta/fields") || {}), ...(d.fields || {}) }]];
  const th = { ...(store.get("thr/" + ts) || { slug: ts, first: at }) };
  th.name = tname; th.clinics = [...new Set([...(th.clinics || []), ...(by.clinics || []), d.clinic].filter(Boolean))];
  if (!th.lastAt || at > th.lastAt) th.lastAt = at; if (!th.lastWeek || week > th.lastWeek) th.lastWeek = week;
  if (by.rec && /^[A-Z0-9-]{6,12}$/.test(String(by.rec)) && (!th.recAt || at >= th.recAt)) { th.rec = String(by.rec); th.recAt = at; }
  W.push(["thr/" + ts, th]);
  let nNew = 0; const names = [];
  for (const e of d.patients || []) {
    const p = e.p; if (!p?.id) continue;
    const old = store.get("pat/" + p.id);
    const newer = !old || !old._at || at >= old._at;
    const np = newer ? { ...(old || {}), ...p } : { ...old };
    if (old) { np.adminStatus = old.adminStatus; np.dischargeDate = old.dischargeDate; np.adminNotes = old.adminNotes; } else nNew++;
    np._at = newer ? at : old._at; np.therapists = [...new Set([...(old?.therapists || []), tname])];
    np.lastWeek = !old?.lastWeek || week > old.lastWeek ? week : old.lastWeek; np.firstSeen = old?.firstSeen || at;
    names.push(p.name || "Unnamed");
    W.push(["pat/" + p.id, np]);
    if (e.meas?.length && newer) W.push(["meas/" + p.id, e.meas]);
    for (const s of e.sessions || []) { if (!s?.date) continue; const k = "ses/" + p.id + "_" + s.date, o = store.get(k); if (!o || (s.updatedAt || at) >= (o.updatedAt || o._at || "")) W.push([k, { ...s, patientId: p.id, _at: at }]); }
    for (const [m, w] of Object.entries(e.weeks || {})) { const k = "wk/" + p.id + "_" + m, o = store.get(k); if (!o || at >= (o._at || "")) W.push([k, { ...w, _pid: p.id, _mon: m, _at: at }]); }
    if (kind === "weekly") W.push(["rcv/" + p.id + "_" + week, { pid: p.id, mon: week, at, hash, by: tname }]);
    if (e.first?.date) { const ob = store.get("base/" + p.id); if (!ob || e.first.date < ob.date) W.push(["base/" + p.id, e.first]); }
    if (e.totals && newer) W.push(["tot/" + p.id, { ...e.totals, _at: at }]);
    if (Array.isArray(e.assess) && newer) W.push(["asm/" + p.id, e.assess]);
  }
  for (const a of d.log?.att || []) { if (!a?.date) continue; const k = "att/" + a.date + "_" + ts, o = store.get(k); if (o?._at && o._at > at) continue; const doc = { ...a, slug: ts, name: tname, _at: at }; if (doc.leave === "full") ["in", "inAt", "out", "outAt"].forEach(x => delete doc[x]); W.push([k, doc]); }
  if (d.log?.score) W.push(["pts/" + ts + "_" + week, { ...d.log.score, slug: ts, name: tname, week, at }]);
  W.push(["pkt/" + hash, { hash, file: file.name, size: file.size, added: new Date().toISOString(), made: at, week, by: tname, slug: ts, clinic: d.clinic || "", pids: (d.patients || []).map(e => e.p?.id).filter(Boolean), names, kind, coverFor }]);
  await store.putMany(W);
  await store.putFile(hash, new Blob([u8], { type: "application/pdf" }));
  dirty();
  log("import", kind === "cover" ? `${file.name}: compensated report from ${tname} for ${coverFor} · ${plural(names.length, "patient")} · week of ${nice(week)}` : `${file.name}: ${plural(names.length, "report")} from ${tname} · ${short(d.clinic)} · week of ${nice(week)}`);
  return { names, nNew, tname, week, clinic: d.clinic, kind, coverFor };
}
async function importFiles(files) {
  const out = [];
  for (const f of files) {
    if (!/\.pdf$/i.test(f.name) && f.type !== "application/pdf") { out.push({ f, st: "r", msg: "This is not a PDF file." }); continue; }
    try {
      const u8 = new Uint8Array(await f.arrayBuffer()), hash = await sha(u8);
      const seen = store.get("pkt/" + hash);
      if (seen) { out.push({ f, st: "a", msg: `Already added on ${nice(seen.added.slice(0, 10))}. Nothing changed.` }); continue; }
      const d = await unpack(u8);
      if (!d) { out.push({ f, st: "r", msg: "No REPORTS data inside this PDF. It was made before the update or by another app. Ask the therapist to open REPORTS once, then send the weekly PDF again." }); continue; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d.week)||ymd(parse(d.week))!==d.week||!Array.isArray(d.patients)) {
        out.push({f, st:"r", msg:"Missing a valid week or patient list. Request a fresh export."});continue;
      }
      const r = await merge(d, hash, f, u8);
      out.push({ f, st: "g", week: r.week, msg: r.kind === "cover" ? `Compensated report from ${esc(r.tname)} for ${esc(r.coverFor)} · ${plural(r.names.length, "patient")} · week of ${esc(weekLabel(r.week))}` : `${plural(r.names.length, "weekly report")} from ${esc(r.tname)} · ${esc(short(r.clinic))} · week of ${esc(weekLabel(r.week))}${r.nNew ? ` · ${plural(r.nNew, "new patient")}` : ""}`, names: r.names });
      if (roster() && !rosterHit(r.tname)) out[out.length - 1].msg += ` · <b>${esc(r.tname)} is not on your therapist list</b>: records kept, see Therapists`;
    } catch (e) { out.push({ f, st: "r", msg: "Could not read this file: " + (e.message || e) }); }
  }
  return out;
}

/* ---------- small charts ---------- */
function lineChart(series, labels, { h = 170, max = 100, min = 0, unit = "%", title = "Chart" } = {}) {
  const W = 640, H = h, L = 36, R = 16, T = 14, B = 28, iw = W - L - R, ih = H - T - B, n = labels.length;
  const x = i => L + (n <= 1 ? iw / 2 : i * iw / (n - 1)), y = v => T + ih - (Math.max(min, Math.min(max, v)) - min) / (max - min) * ih;
  let g = "";
  [min, (min + max) / 2, max].forEach(v => { g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#c9d2e3" stroke-dasharray="${v === min ? "" : "3 4"}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${round(v)}${unit}</text>`; });
  const step = Math.max(1, Math.ceil(n / 8));
  labels.forEach((l, i) => { if (i % step === 0 || i === n - 1) g += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${esc(l)}</text>`; });
  series.forEach(s => {
    const pts = s.v.map((v, i) => v === null || v === undefined ? null : [x(i), y(v)]).filter(Boolean);
    if (pts.length > 1) g += `<polyline fill="none" stroke="${s.c}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" points="${pts.map(p => p.join(",")).join(" ")}"/>`;
    pts.forEach(p => { g += `<circle cx="${p[0]}" cy="${p[1]}" r="3.6" fill="${s.c}"/>`; });
    const lastI = s.v.map((v, i) => v === null || v === undefined ? -1 : i).filter(i => i >= 0).pop();
    if (lastI !== undefined) g += `<text x="${Math.min(W - R, x(lastI) + 6)}" y="${y(s.v[lastI]) - 7}" text-anchor="${x(lastI) > W - 70 ? "end" : "start"}" style="fill:${s.c};font-weight:700">${round(s.v[lastI])}${s.unit ?? unit}</text>`;
  });
  const legend = series.length > 1 ? series.map((s, i) => `<g transform="translate(${L + i * 190},2)"><rect width="10" height="10" rx="2" fill="${s.c}"/><text x="15" y="9">${esc(s.n)}</text></g>`).join("") : "";
  return `<svg class="chart" viewBox="0 0 ${W} ${H + (legend ? 10 : 0)}" role="img" aria-label="${esc(title)}"><g transform="translate(0,${legend ? 10 : 0})">${g}</g>${legend}</svg>`;
}

/* ---------- router and views ---------- */
const UI = { imp: null, pq: "", pclinic: "", pther: "", pfield: "", pstat: "active", week: "", logTab: "att", logMonth: "", logTher: "", logClinic: "", thMonth: "", rType: "monthly", rMonth: "", rFrom: "", rTo: "", rClinic: "", rTher: "", rPick: null };
let VIEW = { refresh: null };
let EDIT = null;
const routes = { home: vHome, import: vImport, patients: vPatients, patient: vPatient, therapists: vTherapists, therapist: vTherapist, reports: vReports, editor: vEditor, logs: vLogs, settings: vSettings };
function render(focus) {
  if (LOCK.on) return;
  const [r, ...rest] = (location.hash.slice(1) || "home").split("/");
  const fn = routes[r] || vHome;
  VIEW = { refresh: null };
  $$("#nav a").forEach(a => a.setAttribute("aria-current", a.dataset.r === r || (r === "patient" && a.dataset.r === "patients") || (r === "therapist" && a.dataset.r === "therapists") || (r === "editor" && a.dataset.r === "reports") ? "page" : "false"));
  main.innerHTML = fn(...rest.map(decodeURIComponent));
  VIEW.after?.();
  $("#saveState").textContent = store.ok ? "Saved on this computer" : "Not saving — this browser blocks storage";
  if (focus) { const h = main.querySelector("h1"); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } scrollTo(0, 0); }
}
addEventListener("hashchange", () => render(true));
const go = h => { if (location.hash === "#" + h) render(true); else location.hash = h; };
const greet = () => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; };
const opt = (v, l, sel) => `<option value="${esc(v)}"${String(v) === String(sel) ? " selected" : ""}>${esc(l)}</option>`;
/* therapist list by branch: kept only on this laptop (Settings). With a list, only listed therapists appear;
   a PDF from another name is kept but waits on the Therapists page until it is added */
const BRANCHES = [
  { branch: "MotionPlus Rehab · Shimoga", clinics: ["MotionPlus Rehab, Shimoga"] },
  { branch: "Hyderabad · UniQuorn & Smart Rehab", clinics: ["UniQuorn Pediatric Ability Center, Hyderabad", "UniQuorn EduPlay, Hyderabad", "Smart Rehab, Hyderabad"] },
  { branch: "Rewire Rehab · Bijapur", clinics: ["Rewire Rehab Centre, Bijapur"] }];
const roster = () => { const r = store.get("set/roster")?.branches; return Array.isArray(r) && r.some(b => (b.names || []).length) ? r : null; };
const rosterHit = name => { const r = roster(); if (!r) return null; for (const b of r) for (const n of b.names || []) if (sameName(n, name)) return { name: n, branch: b }; return null; };
const therList = (all = false) => {
  const r = roster(), stored = store.all("thr").sort((a, b) => a.name.localeCompare(b.name));
  if (!r || all) return stored;
  const out = [], seen = new Set();
  r.forEach(b => (b.names || []).forEach(n => { const sl = slug(n); if (seen.has(sl)) return; seen.add(sl); const t = store.get("thr/" + sl);
    out.push({ ...(t || { slug: sl, none: true }), slug: sl, name: n, branch: b.branch, clinics: t?.clinics?.length ? t.clinics : b.clinics }); }));
  return out;
};
const unlisted = () => roster() ? store.all("thr").filter(t => !rosterHit(t.name)) : [];
const clinicList = () => { const s = new Set(); pats().forEach(p => p.clinic && s.add(p.clinic)); store.all("thr").forEach(t => (t.clinics || []).forEach(c => s.add(c))); return CLINICS.filter(c => s.has(c)).concat([...s].filter(c => !CLINICS.includes(c))); };
const lastBackup = () => store.get("set/backup")?.at;

/* leave days and compensated sessions in a date range */
function coverIn(from, to) {
  const I = idx(), cov = {}, leave = {};
  I.own.forEach((list, pid) => list.forEach(s => {
    if (!s.cover || s.date < from || s.date > to) return;
    const k = slug(s.therapist) + "|" + nameToks(s.cover).join("-"), o = cov[k] ||= { by: s.therapist || "—", for: s.cover, pids: new Set(), n: 0, min: 0, dates: new Set() };
    o.pids.add(pid); o.dates.add(s.date); if (s.attendance === "Present") { o.n++; o.min += Number(s.duration) || 0; }
  }));
  I.att.forEach(a => { if (!a.leave || a.date < from || a.date > to) return; const o = leave[a.slug] ||= { name: a.name, slug: a.slug, days: [], by: new Set() }; o.days.push(a); if (a.coverBy) o.by.add(a.coverBy); });
  return { cov: Object.values(cov).sort((a, b) => [...a.dates].sort()[0].localeCompare([...b.dates].sort()[0])), leave: Object.values(leave).sort((a, b) => a.name.localeCompare(b.name)) };
}
/* "Wed 30 Dec – Fri 1 Jan" style runs of working days */
function spans(dates) {
  const ds = [...new Set(dates)].sort(), out = [];
  ds.forEach(d => { const l = out[out.length - 1]; let nx = l && addDays(l.to, 1); if (nx && parse(nx).getDay() === 0) nx = addDays(nx, 1); if (l && nx === d) l.to = d; else out.push({ from: d, to: d }); });
  return out.map(r => r.from === r.to ? `${dayName(r.from)} ${niceS(r.from)}` : `${dayName(r.from)} ${niceS(r.from)} – ${dayName(r.to)} ${niceS(r.to)}`).join(", ");
}
function coverList(from, to) {
  const c = coverIn(from, to); if (!c.leave.length && !c.cov.length) return "";
  return `<div class="lc"><h3>Leave and compensation</h3><ul>${c.leave.map(o => `<li><span aria-hidden="true">🌴</span><span><b>${esc(o.name)}</b> on leave ${esc(spans(o.days.map(a => a.date)))}${o.days.some(a => a.leave === "half") ? " (some half days)" : ""}${o.by.size ? ` · compensated by ${esc([...o.by].join(", "))}` : ""}</span></li>`).join("")}${c.cov.map(o => `<li><span aria-hidden="true">🤝</span><span><b>${esc(o.by)}</b> compensated for ${esc(o.for)} · ${plural(o.pids.size, "patient")} · ${plural(o.n, "session")} · ${esc(spans([...o.dates]))}</span></li>`).join("")}</ul></div>`;
}
/* awaiting = active patients seen in the 4 weeks before, without this week's report */
function weekBoard(w,clinic="") {
  const I = idx(), rows = Object.create(null);
  pats().filter(p => !isDischarged(p) && p.active !== false && !p.oneTime && !p.coverOnly && (!clinic || p.clinic===clinic)).forEach(p => {
    const got = I.rcv.get(p.id)?.[w];
    const recent = sessOf(p.id).some(s => s.date >= addDays(w, -28) && s.date <= addDays(w, 6)) || Object.keys(I.rcv.get(p.id) || {}).some(m => m < w && m >= addDays(w, -28));
    if (!got && !recent) return;
    const t = got?.by || p.therapists?.[p.therapists.length - 1] || p.therapist || "Unknown", k = slug(t);
    const r = rows[k] ||= { name: t, clinics: new Set(), got: [], wait: [] };
    r.clinics.add(short(p.clinic)); (got ? r.got : r.wait).push(p);
  });
  return Object.values(rows).sort((a, b) => b.wait.length - a.wait.length || a.name.localeCompare(b.name));
}

const desk = {clinic:"", filter:"all", query:""};
const marks = {
 upload:"M4 14v6h16v-6M12 16V3m-5 5 5-5 5 5",
 arrow:"M5 12h14m-6-6 6 6-6 6", search:"M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0",
 monthly:"M3 5h18v16H3zM7 3v5m10-5v5M3 10h18M7 15l3 3 6-5",
 discharge:"M12 3H4v18h8M9 12h12m-5-5 5 5-5 5",
 therapist:"M4 21v-2c0-7 16-7 16 0v2M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
 clinic:"M4 21V4h16v17M2 21h20M12 7v6m-3-3h6M10 21v-4h4v4",
 progress:"M3 3v18h18M6 15l5-6 4 3 6-7",attendance:"M4 3h16v18H4zM7 8h10M7 12h10M7 16h6",
 shield:"M12 2l8 3v6q0 7-8 11-8-4-8-11V5zM8 12l3 3 5-6"
};
const ico = key => `<svg class="mark" aria-hidden="true" viewBox="0 0 24 24"><path d="${marks[key]}"/></svg>`;
function queueHTML(board,w){
 const q=desk.query.trim().toLowerCase();
 const matches=board.filter(r=>(desk.filter==="all"||(desk.filter==="pending"?r.wait.length:!r.wait.length)) &&
  [r.name,...r.wait.map(p=>p.name),...r.got.map(p=>p.name)].some(x=>String(x||"").toLowerCase().includes(q)));
 const patient=p=>`<a href="#patient/${encodeURIComponent(p.id)}">${esc(p.name||"Unnamed")}</a>`;
 return matches.map(r=>{
  const count=r.got.length+r.wait.length, pending=r.wait.length;
  return `<details class="assignment" ${q?"open":""}><summary>
   <span class="initial">${esc(r.name.replace(/^dr\.?\s*/i,"").split(/\s+/).slice(0,2).map(x=>x.charAt(0)).join("").toUpperCase())}</span>
   <span class="person"><b>${esc(r.name)}</b><small>${esc([...r.clinics].join(" · "))}</small></span>
   <span class="fraction">${r.got.length} / ${count}<progress value="${r.got.length}" max="${count}"></progress></span>
   <span class="chip ${pending?"a":"g"}">${pending?pending+" pending":"Complete"}</span></summary>
   <div class="cases">${pending?`<b>Awaiting reports</b><p>${r.wait.map(patient).join(" · ")}</p>`:""}
   ${r.got.length?`<b>Received</b><p>${r.got.map(patient).join(" · ")}</p>`:""}
   <div class="row between">${store.has("thr/"+slug(r.name))?`<a href="#therapist/${encodeURIComponent(slug(r.name))}">Therapist profile →</a>`:""}
   ${pending?`<button class="btn sm" data-remind="${board.indexOf(r)}">Preview reminder</button>`:""}</div></div></details>`;
 }).join("") || `<p class="noRows">${board.length?"No matches. Change the search or status.":"No expected reports in this selection."}</p>`;
}
function vHome(){
 const all=pats(), current=monday(today()), dates=store.all("rcv").map(r=>r.mon).filter(Boolean);
 const weeks=[...new Set([...dates,...Array.from({length:9},(_,i)=>addDays(current,-7*i))])].sort().reverse();
 const w=weeks.includes(UI.week)?UI.week:dates.sort().reverse()[0]||current;
 const clinics=clinicList();
 if(!clinics.includes(desk.clinic)) desk.clinic="";
 const board=weekBoard(w,desk.clinic), got=board.reduce((n,r)=>n+r.got.length,0),wait=board.reduce((n,r)=>n+r.wait.length,0);
 const total=got+wait, pct=total?Math.round(got*100/total):0;
 const pk=store.all("pkt").filter(p=>p.week===w&&(!desk.clinic||p.clinic===desk.clinic||p.pids.some(id=>P(id)?.clinic===desk.clinic))).sort((a,b)=>b.added.localeCompare(a.added)).slice(0,6);
 const ncov=store.all("pkt").filter(k=>k.kind==="cover"&&k.week===w&&(!desk.clinic||k.clinic===desk.clinic)).length;
 const lb=lastBackup(), stale=!lb||Date.now()-new Date(lb)>7*864e5;
 const done=board.filter(r=>!r.wait.length).length;
 VIEW.after=()=>{
  const show=()=>{$("#assignments").innerHTML=queueHTML(board,w)};
  $("#scope").onchange=e=>{desk.clinic=e.target.value;desk.query="";desk.filter="all";render();$("#scope").focus()};
  $("#currentWeek").onclick=()=>{UI.week=current;desk.filter="all";desk.query="";render()};
  $("#q").oninput=e=>{desk.query=e.target.value;show()};
  $$(".statusBar button").forEach(b=>b.onclick=()=>{
   desk.filter=b.dataset.status;
   $$(".statusBar button").forEach(a=>a.setAttribute("aria-pressed",String(b===a)));show();
  });
  $("#assignments").onclick=async e=>{
   const el=e.target.closest("[data-remind]");if(!el||LOCK.on)return;
   const r=board[Number(el.dataset.remind)];
   const msg=`Hello ${r.name}, please check the weekly reports for ${weekLabel(w)}${desk.clinic?" at "+desk.clinic:""}. We are awaiting ${plural(r.wait.length,"report")}. Please send the final REPORTS PDF or let us know if no report is due. Thank you.`;
   if(await ask("Review reminder",`<p>${esc(msg)}</p><p class="small muted">Only the count is included. Copy and send it yourself.</p>`,"Copy text")&&!LOCK.on){
    try{await navigator.clipboard.writeText(msg);toast("Reminder copied")}catch{await ask("Copy manually",`<textarea readonly aria-label="Reminder">${esc(msg)}</textarea>`,"Done")}
   }
  };
  $("#homeFiles").onchange=e=>{if(e.target.files.length)doImport([...e.target.files])};
 };
 return `<div class="deskTop"><div><span class="eyebrow">OPERATIONS　 /　 ${esc(admin().name)}</span><h1>Weekly overview</h1></div>
 <div class="row"><select id="scope" aria-label="Clinic">${opt("","All clinics",desk.clinic)}${clinics.map(c=>opt(c,c,desk.clinic)).join("")}</select>
 <button class="btn primary" data-act="homeFiles">${ico("upload")}Import PDFs</button><input id="homeFiles" type="file" class="sr" tabindex="-1" accept=".pdf,application/pdf" multiple></div></div>
 <div class="period"><select id="wkSel" aria-label="Reporting week" data-ui="week">${weeks.map(d=>opt(d,weekLabel(d),w)).join("")}</select>
 <button id="currentWeek" class="btn sm" ${current===w?"disabled":""}>This week</button>
 <a href="#settings" class="backup ${stale?"stale":""}">${ico("shield")}${lb?"Last backup · "+esc(nice(lb.slice(0,10))):"No backup yet"} →</a></div>
 ${!all.length?`<div class="welcome"><div><span class="eyebrow">GET STARTED</span><h2>Bring in your first weekly reports</h2><p>Save the therapists’ REPORTS PDFs from WhatsApp. Drop them anywhere here or select multiple files.</p></div><a class="btn" href="#import">Import guide →</a></div>`:""}
 <div class="indicators">
 <div class="metric heroMetric"><div class="meter" style="--pct:${pct}%"><span>${total?pct+"%":"–"}</span></div><div><small>Weekly coverage</small><b>${got} of ${total}</b></div></div>
 ${[["Received",got,ncov?"patient reports · "+plural(ncov,"compensated report"):"patient reports"],["Pending",wait,"estimated from activity"],["Therapists",board.length,done+" complete"]].map(([label,value,note])=>`<div class="metric"><small>${label}</small><b>${value}</b><span>${note}</span></div>`).join("")}</div>
 <div class="deskBody"><section class="card workload">
 <div class="row between"><h2>Therapist follow-up</h2><div class="statusBar">${[["all","All"],["pending","Pending"],["done","Complete"]].map(([k,t])=>`<button data-status="${k}" aria-pressed="${desk.filter===k}">${t}</button>`).join("")}</div></div>
 <div class="query">${ico("search")}<input type="search" id="q" value="${esc(desk.query)}" placeholder="Find a therapist or patient" aria-label="Find a therapist or patient"><kbd>/</kbd></div>
 <div id="assignments">${queueHTML(board,w)}</div>
 <p class="hint">Expand a row to review patients. Pending counts use recent activity over four prior weeks and the selected week. Confirm before following up.</p>${coverList(w, addDays(w, 6))}
 </section><section class="card build"><h2>Create a report</h2>
 ${RTYPES.map(([key,label])=>`<a href="#reports" data-act="deskReport" data-t="${key}" data-week="${esc(w)}"><i>${ico(key)}</i><b>${esc(label)}</b>${ico("arrow")}</a>`).join("")}
 <p class="hint">Choose the date range and review the selection before printing.</p></section></div>
  <section class="card"><div class="row between"><h2>Latest PDFs for this week</h2><a href="#logs" data-act="logTab" data-t="pdf">All imports →</a></div>${pk.length ? `<div class="tw" style="margin-top:10px"><table class="t"><thead><tr><th scope="col">Added</th><th scope="col">From</th><th scope="col">Clinic</th><th scope="col">Week</th><th scope="col" class="n">Reports</th><th scope="col"><span class="sr">Open</span></th></tr></thead><tbody>${pk.map(k => `<tr><td>${esc(nice(k.added.slice(0, 10)))} <small>${esc(hm(k.added))}</small></td><td>${esc(k.by)}${k.kind === "cover" ? `<small>compensated for ${esc(k.coverFor)}</small>` : ""}</td><td>${esc(short(k.clinic))}</td><td>${esc(weekLabel(k.week))}</td><td class="n">${k.pids.length}</td><td><button class="btn sm" data-act="openPdf" data-h="${esc(k.hash)}">Open PDF</button></td></tr>`).join("")}</tbody></table></div>` : '<p class="muted">None yet.</p>'}</section>`;
}

function vImport() {
  VIEW.after = () => {
    const drop = $("#drop"), input = $("#files");
    input.onchange = () => { if (input.files.length) doImport([...input.files]); input.value = ""; };
  };
  return `<div class="head"><div><h1>Add weekly PDFs</h1><p class="lead">Download the REPORTS PDFs from WhatsApp on this laptop, then drop them here.</p></div></div>
  <div class="drop" id="drop">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h9l5 5v15H6zM14 2v6h6M12 11v6m0 0l-3-3m3 3l3-3"/></svg>
    <h2>Drop weekly PDFs here</h2><p class="muted">Many files at once is fine. The same file is never added twice.</p>
    <p><button type="button" class="btn primary big" data-act="pickFiles">Choose PDF files</button><input type="file" id="files" accept="application/pdf,.pdf" multiple class="sr" tabindex="-1" aria-hidden="true"></p>
  </div>
  <div class="res" id="impRes" aria-live="polite">${impResults()}</div>
  <div class="card" style="margin-top:18px"><h2>Where do the PDFs come from?</h2><p>Each therapist taps <b>Weekly reports → Prepare for admin → Share via WhatsApp</b> in the REPORTS phone app. The PDF looks like a normal report, and it also carries the week's records, so nothing needs typing here. Open WhatsApp on this laptop (WhatsApp Desktop or web.whatsapp.com), download each PDF, then add it above.</p><p>A therapist who saw a colleague's patients during leave also sends a <b>compensated report</b>. Add it here the same way: its sessions join the colleague's patient records.</p></div>`;
}
function impResults() {
  const res = UI.imp; if (!res) return "";
  if (res === "busy") return `<div class="card"><p>Reading the PDFs…</p></div>`;
  const ok = res.filter(r => r.st === "g").length;
  const duplicate = res.filter(r => r.st === "a").length;
  return `<div class="batch"><b>Import results</b><span class="chip g">${ok} added</span><span class="chip">${duplicate} duplicate</span><span class="chip r">${res.length-ok-duplicate} unreadable</span><a href="#home">Review coverage →</a></div>` + res.map(r => `<div class="card"><span class="dot ${r.st === "g" ? "" : r.st}"></span><div><b>${esc(r.f.name)}</b><p style="margin:2px 0 0">${r.st === "g" ? "Added: " + r.msg : esc(r.msg)}</p>${r.names?.length ? `<p class="muted small" style="margin:2px 0 0">${esc(r.names.join(", "))}</p>` : ""}</div></div>`).join("") + (ok ? `<p class="row"><a class="btn primary" href="#home">See this week</a><a class="btn" href="#patients">Open patients</a></p>` : "");
}
async function doImport(files) {
  if(UI.imp === "busy") return toast("An import is already running. Try again when it finishes.");
  UI.imp = "busy"; if (location.hash === "#import") { const b = $("#impRes"); if (b) b.innerHTML = impResults(); }
  const res = await importFiles(files);
  UI.imp = res; if(res.some(x=>x.st==="g")){UI.week=res.filter(x=>x.st==="g").map(x=>x.week).sort().pop()||"";desk.clinic="";desk.query="";desk.filter="all";}
  if (location.hash !== "#import") go("import"); else render();
  const ok = res.filter(r => r.st === "g").length;
  toast(ok ? `Added ${plural(ok, "PDF")}` : "Nothing new was added");
}
/* drag and drop anywhere */
let dragN = 0;
const hasFiles = e => [...(e.dataTransfer?.types || [])].includes("Files");
addEventListener("dragenter", e => { if (LOCK.on || !hasFiles(e)) return; e.preventDefault(); dragN++; $("#drop")?.classList.add("over"); });
addEventListener("dragover", e => { if (!LOCK.on && hasFiles(e)) e.preventDefault(); });
addEventListener("dragleave", () => { if (--dragN <= 0) { dragN = 0; $("#drop")?.classList.remove("over"); } });
addEventListener("drop", e => { if (LOCK.on || !e.dataTransfer?.files?.length) return; e.preventDefault(); dragN = 0; $("#drop")?.classList.remove("over"); doImport([...e.dataTransfer.files]); });

function patientRows() {
  const q = UI.pq.trim().toLowerCase(), now = today(), from = addDays(now, -28);
  return pats().filter(p => (!UI.pclinic || p.clinic === UI.pclinic) && (!UI.pther || therapistsOf(p).some(t => slug(t) === UI.pther)) && (!UI.pfield || p.field === UI.pfield)
    && (UI.pstat === "all" || (UI.pstat === "discharged" ? isDischarged(p) : !isDischarged(p)))
    && (!q || [p.name, p.caseId, p.diagnosis, fieldName(p.field), ...therapistsOf(p)].some(x => String(x || "").toLowerCase().includes(q))))
    .map(p => { const s = sessOf(p.id), last = s[s.length - 1]; return { p, n: s.filter(x => x.attendance === "Present").length, last: last?.date || "", trend: stats(p.id, from, now).overall }; });
}
function vPatients() {
  const fields = [...new Set(pats().map(p => p.field).filter(Boolean))];
  VIEW.refresh = () => { const box = $("#plist"); if (box) box.innerHTML = patientTable(); };
  VIEW.after = () => { const q = $("#q"); if (q && UI.pq) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } };
  return `<div class="head"><div><h1>Patients</h1><p class="lead">Everyone reported by your therapists. Open a patient to see their weeks and make reports.</p></div></div>
  <div class="filters card" style="padding:14px">
    <div class="f"><label for="q">Search</label><input id="q" type="search" data-ui="pq" value="${esc(UI.pq)}" placeholder="Name, case number, diagnosis or therapist" autocomplete="off"></div>
    <div class="f"><label for="fc">Clinic</label><select id="fc" data-ui="pclinic">${opt("", "All clinics", UI.pclinic)}${clinicList().map(c => opt(c, short(c), UI.pclinic)).join("")}</select></div>
    <div class="f"><label for="ft">Therapist</label><select id="ft" data-ui="pther">${opt("", "All therapists", UI.pther)}${therList().map(t => opt(t.slug, t.name, UI.pther)).join("")}</select></div>
    <div class="f"><label for="ff">Therapy</label><select id="ff" data-ui="pfield">${opt("", "All therapies", UI.pfield)}${fields.map(f => opt(f, fieldName(f), UI.pfield)).join("")}</select></div>
    <div class="f"><label for="fs">Status</label><select id="fs" data-ui="pstat">${opt("active", "Active", UI.pstat)}${opt("discharged", "Discharged", UI.pstat)}${opt("all", "All", UI.pstat)}</select></div>
  </div>
  <div id="plist" style="margin-top:14px">${patientTable()}</div>`;
}
function patientTable() {
  const rows = patientRows();
  if (!pats().length) return `<div class="card empty"><h2>No patients yet</h2><p>Add the therapists' weekly PDFs and patients appear here.</p><p><a class="btn red" href="#import">Add weekly PDFs</a></p></div>`;
  if (!rows.length) return `<div class="card empty"><p>No patients match these filters.</p></div>`;
  return `<p class="muted" aria-live="polite">${plural(rows.length, "patient")}</p><div class="tw"><table class="t"><caption class="sr">Patients</caption><thead><tr><th scope="col">Patient</th><th scope="col">Therapy</th><th scope="col">Clinic</th><th scope="col">Therapist</th><th scope="col" class="n">Sessions</th><th scope="col">Last session</th><th scope="col">Last 4 weeks</th><th scope="col">Status</th></tr></thead><tbody>
  ${rows.map(({ p, n, last, trend }) => `<tr><td><a class="rowlink" href="#patient/${encodeURIComponent(p.id)}">${esc(p.name || "Unnamed")}</a><small>${esc([p.caseId && "Case " + p.caseId, [p.age && p.age + " y", p.sex].filter(Boolean).join(" · ")].filter(Boolean).join(" · "))}</small></td><td>${esc(fieldName(p.field))}</td><td>${esc(short(p.clinic))}</td><td>${esc(therapistsOf(p).join(", "))}${p.coverOnly ? `<small>Seen while compensating for ${esc(coverForOf(p))}</small>` : ""}</td><td class="n">${n}</td><td>${esc(niceS(last))}</td><td>${trendChip(trend)}</td><td>${statusChip(p)}</td></tr>`).join("")}</tbody></table></div>`;
}

function vPatient(id) {
  const p = P(id);
  if (!p) return `<p><a href="#patients">← All patients</a></p><div class="card empty"><h2>Patient not found</h2></div>`;
  const all = sessOf(id), first = all[0]?.date || p.startDate || today(), last = all[all.length - 1]?.date || today();
  const st = stats(id, first, last), I = idx(), wks = Object.values(I.wk.get(id) || {}).sort((a, b) => b._mon.localeCompare(a._mon)), rcv = I.rcv.get(id) || {};
  const goals = [p.goal1, p.goal2, p.goal3].filter(Boolean);
  const same = pats().filter(o => o.id !== id && slug(o.name) === slug(p.name));
  const saved = store.all("saved").filter(s => s.ref === id).sort((a, b) => b.at.localeCompare(a.at));
  const asm = store.get("asm/" + id) || [];
  const totals = { present: st.present.length, minutes: st.minutes };
  const cvS = all.filter(s => s.cover && s.attendance === "Present"), hand = (I.hand.get(id) || []).sort((a, b) => b._mon.localeCompare(a._mon)), main0 = I.link.get(id);
  const cvNote = p.coverOnly ? `<div class="card cvn"><p><span aria-hidden="true">🤝</span> ${esc(p.name || "This patient")} was seen by ${esc([...new Set(all.map(s => s.therapist).filter(Boolean))].join(", ") || "a colleague")} while compensating for <b>${esc(coverForOf(p))}</b>. ${main0 ? `These sessions are part of the <a href="#patient/${encodeURIComponent(main0)}">main record</a>.` : `When ${esc(coverForOf(p))}'s own weekly PDF for this patient arrives, these sessions join that record.`}</p></div>`
    : cvS.length ? `<div class="card cvn"><p><span aria-hidden="true">🤝</span> Includes ${plural(cvS.length, "session")} given by ${esc([...new Set(cvS.map(s => s.therapist))].join(", "))} while compensating for ${esc([...new Set(cvS.map(s => s.cover))].join(", "))}.</p></div>` : "";
  const allChange = avg(st.meas.filter(m => m.sc !== "mas" && m.base && m.lastEver).map(m => m.lastEver.v - m.base.v));
  VIEW.after = () => {
    const n = $("#adminNotes"); if (n) n.onchange = async () => { await store.put("pat/" + id, { ...P(id), adminNotes: n.value }); log("edit", `Notes updated for ${p.name}`); toast("Notes saved"); };
  };
  return `<p><a href="#patients">← All patients</a></p>
  <div class="phead">
    <div class="card"><div class="row between"><h1>${esc(p.name || "Unnamed")}</h1>${statusChip(p)}</div>
      <div class="facts">
        <div><span>Therapy</span>${esc(fieldName(p.field))}</div><div><span>Clinic</span>${esc(short(p.clinic))}</div><div><span>Therapist</span>${esc(therapistsOf(p).join(", ") || "—")}</div>
        <div><span>Case number</span>${esc(p.caseId || "—")}</div><div><span>Age / sex</span>${esc([p.age && p.age + " years", p.sex].filter(Boolean).join(" · ") || "—")}</div><div><span>Started</span>${esc(nice(p.startDate || first))}</div>
        <div style="grid-column:1/-1"><span>Diagnosis</span>${esc(p.diagnosis || "—")}</div>
        ${goals.length ? `<div style="grid-column:1/-1"><span>Goals</span><ol style="margin:2px 0 0;padding-left:20px">${goals.map(g => `<li>${esc(g)}</li>`).join("")}</ol></div>` : ""}
      </div></div>
    <div class="card acts"><h2>Make a report</h2>
      <button class="btn red" data-act="make" data-t="monthly" data-id="${esc(id)}">Monthly report</button>
      <button class="btn" data-act="make" data-t="discharge" data-id="${esc(id)}">Discharge summary</button>
      <button class="btn" data-act="make" data-t="progress" data-id="${esc(id)}">Progress report (all dates)</button>
      <button class="btn" data-act="make" data-t="attendance" data-id="${esc(id)}">Attendance summary</button>
      ${isDischarged(p) ? `<button class="btn ghost" data-act="reactivate" data-id="${esc(id)}">Mark as active again</button>` : ""}
    </div>
  </div>
  ${cvNote}
  <div class="tiles" style="margin-top:18px">
    <div class="tile"><span>Sessions attended</span><b>${totals.present}</b><small>${st.attPct === null ? "" : st.attPct + "% attendance"}</small></div>
    <div class="tile" style="--c:var(--red)"><span>Therapy time</span><b>${round(totals.minutes / 60, 1) ?? 0} h</b><small>${totals.minutes} minutes</small></div>
    <div class="tile" style="--c:var(--yel)"><span>Weekly reports</span><b>${Object.keys(rcv).length}</b><small>received</small></div>
    <div class="tile" style="--c:var(--grn)"><span>Change since start</span><b>${allChange === null ? "—" : changeTxt(allChange)}</b><small>average of outcome scores</small></div>
  </div>
  ${st.weekly.some(w => w.v !== null) || st.pain.length ? `<section class="card"><h2>Progress by week</h2>${weekChart(st)}${st.pain.length ? '<p class="muted small">Pain is shown ×10 on the same scale, so lower is better.</p>' : ""}</section>` : ""}
  ${st.meas.some(m => m.base || m.lastEver) ? `<section class="card"><h2>Outcome measures</h2><div class="tw"><table class="t"><thead><tr><th scope="col">Measure</th><th scope="col">First recorded</th><th scope="col">Latest</th><th scope="col" class="n">Change</th></tr></thead><tbody>${st.meas.filter(m => m.base || m.lastEver).map(m => `<tr><td>${esc(m.n)}${m.goal ? `<small>${esc(m.goal)}</small>` : ""}</td><td>${esc(label(m.sc, m.base?.raw))}<small>${esc(niceS(m.base?.d))}</small></td><td>${esc(label(m.sc, m.lastEver?.raw))}<small>${esc(niceS(m.lastEver?.d))}</small></td><td class="n">${m.base && m.lastEver ? changeTxt(m.lastEver.v - m.base.v) : "—"}</td></tr>`).join("")}</tbody></table></div></section>` : ""}
  <section class="card"><h2>Weekly reports</h2>${wks.length ? wks.map(w => { const ws = stats(id, w._mon, addDays(w._mon, 6)); return `<div class="week"><h3>Week of ${esc(weekLabel(w._mon))} ${trendChip(ws.overall)} ${rcv[w._mon] ? `<span class="chip b">Received ${esc(niceS(rcv[w._mon].at.slice(0, 10)))}</span>` : ""}</h3>
    <p class="muted small">${plural(ws.present.length, "session")} attended${ws.absent.length ? ` · ${ws.absent.length} absent` : ""}${ws.cancelled.length ? ` · ${ws.cancelled.length} cancelled` : ""} · ${ws.minutes} minutes</p>
    <div class="notes">${[["overall", "Overall"], ["functional", "Functional improvements"], ["barriers", "Barriers"], ["next", "Plan for next week"], ["comments", "Message for family"]].filter(([k]) => w[k]).map(([k, l]) => `<p><b>${l}</b>${esc(w[k])}</p>`).join("") || '<p class="muted">No notes written.</p>'}</div></div>`; }).join("") : '<p class="muted">No weekly reports yet.</p>'}</section>
  <section class="card"><details><summary>Session log (${all.length})</summary><div class="tw" style="margin-top:10px"><table class="t"><thead><tr><th scope="col">Date</th><th scope="col">Attendance</th><th scope="col" class="n">Minutes</th><th scope="col">Status</th><th scope="col">Pain</th><th scope="col">Therapist</th><th scope="col">Notes</th></tr></thead><tbody>${[...all].reverse().map(s => `<tr><td>${esc(dayName(s.date))} ${esc(niceS(s.date))}</td><td>${s.attendance === "Present" ? '<span class="chip g">Present</span>' : `<span class="chip r">${esc(s.attendance)}</span>`}</td><td class="n">${esc(s.duration || "")}</td><td>${esc(s.status || "")}</td><td>${esc(s.pain ?? "")}</td><td>${esc(s.therapist || "")}${s.cover ? `<small>compensating for ${esc(s.cover)}</small>` : ""}</td><td>${esc(s.remarks || "")}</td></tr>`).join("")}</tbody></table></div></details></section>
  ${hand.length ? `<section class="card"><h2>Handover notes</h2>${hand.map(w => `<div class="week"><h3>Week of ${esc(weekLabel(w._mon))}</h3><p class="muted small">${esc(w.handoverBy || "")} for ${esc(w.handoverFor || "")}</p><p>${esc(w.handover)}</p></div>`).join("")}</section>` : ""}
  ${asm.length ? `<section class="card"><h2>Standardised assessments</h2><div class="tw"><table class="t"><thead><tr><th scope="col">Test</th><th scope="col">Result</th><th scope="col">Date</th></tr></thead><tbody>${asm.map(a => `<tr><td>${esc(a.title || a.tool)}</td><td>${esc(a.big ?? a.value ?? "")}<small>${esc(a.summary || "")}</small></td><td>${esc(nice(a.date || (a.at || "").slice(0, 10)))}</td></tr>`).join("")}</tbody></table></div></section>` : ""}
  <div class="grid g2" style="margin-top:18px">
    <section class="card"><h2><label for="adminNotes">Admin notes</label></h2><p class="muted small">Only on this laptop. Saved when you click outside the box.</p><textarea id="adminNotes">${esc(p.adminNotes || "")}</textarea></section>
    <section class="card"><h2>Saved documents</h2>${saved.length ? `<ul style="padding-left:18px;margin:0">${saved.map(s => `<li><a href="#editor" data-act="openSaved" data-id="${esc(s.id)}">${esc(s.title)}</a> <span class="muted small">${esc(nice(s.at.slice(0, 10)))}</span></li>`).join("")}</ul>` : '<p class="muted">Reports you save appear here.</p>'}
    ${same.length ? `<h2 style="margin-top:14px">Same name, other records</h2><ul style="padding-left:18px;margin:0">${same.map(o => `<li><a href="#patient/${encodeURIComponent(o.id)}">${esc(o.name)}</a> · ${esc(fieldName(o.field))} · ${esc(therapistsOf(o).join(", "))}</li>`).join("")}</ul>` : ""}</section>
  </div>`;
}

function therStats(t, from, to) {
  const attAll = idx().att.filter(a => a.slug === t.slug && a.date >= from && a.date <= to), att = attAll.filter(a => a.inAt), leave = attAll.filter(a => a.leave);
  const ses = [], got = []; idx().own.forEach(list => list.forEach(s => { if (s.date < from || s.date > to) return; if (slug(s.therapist) === t.slug) ses.push(s); else if (s.cover && sameName(s.cover, t.name)) got.push(s); }));
  const present = ses.filter(s => s.attendance === "Present");
  const ins = att.map(a => minsOfDay(a.inAt)).filter(x => x !== null);
  const hours = att.reduce((h, a) => h + (a.inAt && a.outAt ? (new Date(a.outAt) - new Date(a.inAt)) / 36e5 : 0), 0);
  const pts = idx().pts.filter(x => x.slug === t.slug && x.week >= monday(from) && x.week <= to).sort((a, b) => a.week.localeCompare(b.week));
  const weeksIn = new Set(store.all("pkt").filter(k => k.slug === t.slug && k.week >= monday(from) && k.week <= to).map(k => k.week));
  const pids = [...new Set(present.map(s => s.patientId))];
  return { att, attAll, leave, coverGiven: present.filter(s => s.cover), coverGot: got.filter(s => s.attendance === "Present"), ses, present, days: new Set(att.map(a => a.date)).size, avgIn: ins.length ? avg(ins) : null, hours, minutes: present.reduce((m, s) => m + (Number(s.duration) || 0), 0), pids, pts, weeksIn: weeksIn.size, avgPts: pts.length ? avg(pts.map(x => x.total)) : null };
}
function vTherapists() {
  const ts = therList(), m = ym(today()), [from, to] = monthRange(m), r = roster(), un = unlisted();
  if (!ts.length) return `<div class="head"><div><h1>Therapists</h1></div></div><div class="card empty"><h2>No therapists yet</h2><p>Add your therapist list by branch in <a href="#settings">Settings</a>, or import weekly PDFs.</p><p><a class="btn red" href="#settings">Therapist list</a></p></div>`;
  const card = t => { const s = therStats(t, from, to); return `<a class="card" href="#therapist/${encodeURIComponent(t.slug)}" style="text-decoration:none;color:inherit;display:grid;gap:8px">
    <div class="row between"><h2>${esc(t.name)}</h2><span class="chip">${esc(t.lastAt ? "PDF " + niceS(t.lastAt.slice(0, 10)) : "No PDF yet")}</span></div>
    <p class="muted small" style="margin:0">${esc((t.clinics || []).map(short).join(" · "))}</p>
    <div class="facts" style="margin-top:4px"><div><span>Days present</span>${s.days}</div><div><span>Sessions</span>${s.present.length}</div><div><span>Patients</span>${s.pids.length}</div><div><span>Avg check-in</span>${clock(s.avgIn)}</div></div></a>`; };
  const groups = r ? r.filter(b => (b.names || []).length).map(b => `<h2 class="brh">${esc(b.branch)} <small>${plural(ts.filter(t => t.branch === b.branch).length, "therapist")}</small></h2><div class="grid g3">${ts.filter(t => t.branch === b.branch).map(card).join("")}</div>`).join("") : `<div class="grid g3">${ts.map(card).join("")}</div>`;
  return `<div class="head"><div><h1>Therapists</h1><p class="lead">This month so far: ${esc(monthName(m))}. ${r ? "Only the names on your list are shown." : 'Add your list by branch in <a href="#settings">Settings</a> so only your team appears.'}</p></div><div class="row"><a class="btn ghost" href="#settings">Edit list</a><button class="btn" data-act="keysPdf">Backup keys PDF (${ts.filter(t => t.rec).length} of ${ts.length})</button></div></div>
  ${un.length ? `<section class="card" style="border-left:5px solid var(--yel)"><h2>PDFs from names not on your list</h2><p class="muted">Their records are kept. Add a name only if it is one of your therapists.</p>${un.map(t => `<div class="row" style="margin-top:8px"><b style="min-width:180px">${esc(t.name)}</b><label class="sr" for="ub_${esc(t.slug)}">Branch</label><select id="ub_${esc(t.slug)}" style="width:auto">${r.map((b, i) => opt(i, b.branch, "")).join("")}</select><button class="btn sm" data-act="addListed" data-id="${esc(t.slug)}">Add to list</button></div>`).join("")}</section>` : ""}
  ${groups}`;
}
function vTherapist(sl) {
  const t = therList().find(x => x.slug === sl) || store.get("thr/" + sl);
  if (!t) return `<p><a href="#therapists">← All therapists</a></p><div class="card empty"><h2>Therapist not found</h2></div>`;
  const months = idx().months, m = UI.thMonth && months.includes(UI.thMonth) ? UI.thMonth : months[0] || ym(today()), [from, to] = monthRange(m), s = therStats(t, from, to);
  return `<p><a href="#therapists">← All therapists</a></p>
  <div class="head"><div><h1>${esc(t.name)}</h1><p class="lead">${esc((t.clinics || []).map(short).join(" · "))}</p></div>
    <div class="row"><label for="thM" class="sr">Month</label><select id="thM" data-ui="thMonth" style="width:auto">${(months.length ? months : [m]).map(x => opt(x, monthName(x), m)).join("")}</select><button class="btn red" data-act="make" data-t="therapist" data-id="${esc(sl)}" data-m="${m}">Therapist monthly report</button></div></div>
  <div class="tiles">
    <div class="tile"><span>Days present</span><b>${s.days}</b><small>${round(s.hours, 1) || 0} h in clinic${s.leave.length ? ` · ${plural(s.leave.length, "leave day")}` : ""}</small></div>
    <div class="tile" style="--c:var(--grn)"><span>Average check-in</span><b style="font-size:2rem">${clock(s.avgIn)}</b><small>${s.att.length} check-ins</small></div>
    <div class="tile" style="--c:var(--red)"><span>Sessions delivered</span><b>${s.present.length}</b><small>${s.minutes} minutes</small></div>
    <div class="tile" style="--c:var(--yel)"><span>Patients treated</span><b>${s.pids.length}</b><small>${plural(s.weeksIn, "weekly PDF week", "weekly PDF weeks")}</small></div>
    <div class="tile" style="--c:var(--sky)"><span>Average weekly points</span><b>${s.avgPts === null ? "—" : Math.round(s.avgPts)}</b><small>from the phone app</small></div>
  </div>
  <section class="card keyc"><h2>Backup key</h2>${t.rec ? `<p>If ${esc(t.name)} forgets the app passcode, they tap <b>Use my backup key</b> on the passcode screen and type this key, then choose a new passcode. Their records stay on the phone.</p><p><button class="btn" data-act="showKey" data-id="${esc(sl)}">Show backup key</button><code id="keyOut" class="key" hidden></code></p><p class="muted small">From the weekly PDF of ${esc(nice(t.recAt.slice(0, 10)))}. Read it to the therapist yourself; don't forward it.</p>` : `<p class="muted">No key yet. It arrives with ${esc(t.name)}'s next weekly PDF.</p>`}</section>
  <section class="card"><h2>Attendance log</h2>${s.attAll.length ? `<div class="tw"><table class="t"><thead><tr><th scope="col">Date</th><th scope="col">Clinic</th><th scope="col">Check-in</th><th scope="col">Check-out</th><th scope="col" class="n">Hours</th></tr></thead><tbody>${s.attAll.map(a => `<tr><td>${esc(dayName(a.date))} ${esc(nice(a.date))}</td><td>${esc(short(a.clinic))}</td><td>${a.leave === "full" ? `<span class="chip a">Leave</span>${a.coverBy ? `<small>compensated by ${esc(a.coverBy)}</small>` : ""}` : esc(a.in || hm(a.inAt) || "—") + (a.leave ? `<small>half-day leave${a.coverBy ? " · " + esc(a.coverBy) : ""}</small>` : "")}</td><td>${esc(a.out || hm(a.outAt) || "—")}</td><td class="n">${a.inAt && a.outAt ? round((new Date(a.outAt) - new Date(a.inAt)) / 36e5, 1) : "—"}</td></tr>`).join("")}</tbody></table></div>` : '<p class="muted">No check-ins this month.</p>'}</section>
  ${leaveCover(s, "card")}
  <section class="card"><h2>Patients this month</h2>${s.pids.length ? `<div class="tw"><table class="t"><thead><tr><th scope="col">Patient</th><th scope="col">Therapy</th><th scope="col" class="n">Sessions</th><th scope="col" class="n">Minutes</th><th scope="col">Trend</th></tr></thead><tbody>${s.pids.map(id => { const p = P(id) || {}, ps = s.present.filter(x => x.patientId === id); return `<tr><td><a class="rowlink" href="#patient/${encodeURIComponent(id)}">${esc(p.name || "Unnamed")}</a></td><td>${esc(fieldName(p.field))}</td><td class="n">${ps.length}</td><td class="n">${ps.reduce((a, x) => a + (Number(x.duration) || 0), 0)}</td><td>${trendChip(stats(id, from, to).overall)}</td></tr>`; }).join("")}</tbody></table></div>` : '<p class="muted">No sessions this month.</p>'}</section>
  <section class="card"><h2>Weekly points</h2>${s.pts.length ? `<div class="tw"><table class="t"><thead><tr><th scope="col">Week</th><th scope="col" class="n">Total</th>${["improve", "punctual", "regular", "therapy", "patients", "learn"].map(k => `<th scope="col" class="n">${esc(PNAMES[k])}</th>`).join("")}</tr></thead><tbody>${s.pts.map(x => `<tr><td>${esc(weekLabel(x.week))}</td><td class="n"><b>${Math.round(x.total)}</b></td>${["improve", "punctual", "regular", "therapy", "patients", "learn"].map(k => `<td class="n">${x.pillars?.[k] ?? "—"}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : '<p class="muted">No points received this month.</p>'}</section>`;
}
function leaveCover(s, mode) {
  if (!s.leave.length && !s.coverGiven.length && !s.coverGot.length) return "";
  const pn = id => (P(id) || {}).name || "Unnamed", tb = mode === "card" ? "t" : "dt";
  const by = [...new Set(s.leave.map(a => a.coverBy).filter(Boolean))];
  const leaveP = s.leave.length ? `<p><b>Leave:</b> ${esc(spans(s.leave.filter(a => a.leave === "full").map(a => a.date)) || "—")}${s.leave.some(a => a.leave === "half") ? ` · half day: ${esc(spans(s.leave.filter(a => a.leave === "half").map(a => a.date)))}` : ""}${by.length ? ` · compensated by ${esc(by.join(", "))}` : ""}</p>` : "";
  const tab = (rows, who) => `<table class="${tb}"><thead><tr><th scope="col">Date</th><th scope="col">Patient</th><th scope="col">${who}</th><th scope="col" class="n">Minutes</th></tr></thead><tbody>${[...rows].sort((a, b) => a.date.localeCompare(b.date) || pn(a.patientId).localeCompare(pn(b.patientId))).map(x => `<tr><td>${esc(dayName(x.date))} ${esc(niceS(x.date))}</td><td>${esc(pn(x.patientId))}</td><td>${esc(who === "Compensating for" ? x.cover : x.therapist)}</td><td class="n">${esc(x.duration || "")}</td></tr>`).join("")}</tbody></table>`;
  const given = s.coverGiven.length ? `<h3>Compensated for colleagues: ${plural(s.coverGiven.length, "session")}</h3>${mode === "card" ? `<div class="tw">${tab(s.coverGiven, "Compensating for")}</div>` : tab(s.coverGiven, "Compensating for")}` : "";
  const got = s.coverGot.length ? `<h3>Compensated by colleagues: ${plural(s.coverGot.length, "session")}</h3>${mode === "card" ? `<div class="tw">${tab(s.coverGot, "Compensated by")}</div>` : tab(s.coverGot, "Compensated by")}` : "";
  return mode === "card" ? `<section class="card lcv"><h2>Leave and compensation</h2>${leaveP}${given}${got}</section>` : `<h2>Leave and compensation</h2>${leaveP}${given}${got}`;
}
const PNAMES = { improve: "Improvement", punctual: "Punctuality", regular: "Regular records", therapy: "Therapy time", patients: "Patients", learn: "Learning" };

/* ---------- make reports ---------- */
const RTYPES = [
  ["monthly", "Monthly progress report", "One page per patient for a month: sessions, outcomes, notes and next plan."],
  ["discharge", "Discharge summary", "Admission to discharge: outcomes, goals, home programme and advice."],
  ["progress", "Progress report", "Like the monthly report, for any dates you choose."],
  ["attendance", "Attendance summary", "List of sessions with dates, for families, schools or insurance."],
  ["therapist", "Therapist monthly report", "Days present, check-in times, sessions, patients and points."],
  ["clinic", "Clinic monthly summary", "Patients, sessions and therapists for one clinic in a month."]
];
function candidates() {
  const t = UI.rType, months = idx().months, m = UI.rMonth || months[0] || ym(today());
  const [mf, mt] = monthRange(m), from = UI.rFrom || mf, to = UI.rTo || mt;
  if (t === "therapist") return { m, from, to, items: therList().map(x => ({ id: x.slug, label: x.name, sub: (x.clinics || []).map(short).join(" · "), on: therStats(x, mf, mt).att.length + therStats(x, mf, mt).present.length > 0 })) };
  if (t === "clinic") return { m, from, to, items: clinicList().map(c => ({ id: c, label: short(c), sub: c, on: pats().some(p => p.clinic === c && sessOf(p.id).some(s => s.date >= mf && s.date <= mt)) })) };
  const [a, b] = t === "monthly" ? [mf, mt] : [from, to];
  const list = pats().filter(p => (!UI.rClinic || p.clinic === UI.rClinic) && (!UI.rTher || therapistsOf(p).some(x => slug(x) === UI.rTher)) && (t === "discharge" ? true : sessOf(p.id).some(s => s.date >= a && s.date <= b)));
  return { m, from, to, items: list.map(p => ({ id: p.id, label: p.name || "Unnamed", sub: `${fieldName(p.field)} · ${short(p.clinic)} · ${therapistsOf(p).join(", ")}`, on: t !== "discharge" })) };
}
function vReports() {
  VIEW.refresh = () => { const b = $("#rbody"); if (b) b.innerHTML = reportBody(); };
  const saved = store.all("saved").sort((a, b) => b.at.localeCompare(a.at));
  return `<div class="head"><div><h1>Make reports</h1><p class="lead">Pick a report, choose who it is for, then print it or save it as PDF.</p></div></div>
  <section class="card"><h2 id="rtH">1. Which report?</h2><div class="types" role="radiogroup" aria-labelledby="rtH">${RTYPES.map(([k, n, d]) => `<label><input type="radio" name="rtype" value="${k}" data-ui="rType"${UI.rType === k ? " checked" : ""}><b>${esc(n)}</b><span>${esc(d)}</span></label>`).join("")}</div></section>
  <div id="rbody">${reportBody()}</div>
  <section class="card"><h2>Saved documents</h2>${saved.length ? `<div class="tw"><table class="t"><thead><tr><th scope="col">Document</th><th scope="col">Saved</th><th scope="col"><span class="sr">Actions</span></th></tr></thead><tbody>${saved.map(s => `<tr><td><a class="rowlink" href="#editor" data-act="openSaved" data-id="${esc(s.id)}">${esc(s.title)}</a></td><td>${esc(nice(s.at.slice(0, 10)))} ${esc(hm(s.at))}</td><td><div class="row end"><button class="btn sm" data-act="openSaved" data-id="${esc(s.id)}">Open</button><button class="btn sm ghost" data-act="delSaved" data-id="${esc(s.id)}">Delete</button></div></td></tr>`).join("")}</tbody></table></div>` : '<p class="muted">Documents you save from the report screen appear here, ready to print again.</p>'}</section>`;
}
function reportBody() {
  const t = UI.rType, c = candidates(), months = [...new Set([c.m,...idx().months])].sort().reverse();
  if (!pats().length && !therList().length) return `<div class="card empty"><h2>Nothing to report yet</h2><p>Add weekly PDFs first.</p><p><a class="btn red" href="#import">Add weekly PDFs</a></p></div>`;
  const monthSel = `<div class="f"><label for="rM">Month</label><select id="rM" data-ui="rMonth">${(months.length ? months : [c.m]).map(x => opt(x, monthName(x), c.m)).join("")}</select></div>`;
  const dates = `<div class="f"><label for="rF">From</label><input id="rF" type="date" data-ui="rFrom" value="${esc(c.from)}"></div><div class="f"><label for="rT">To</label><input id="rT" type="date" data-ui="rTo" value="${esc(c.to)}"></div>`;
  const filt = t === "therapist" || t === "clinic" ? "" : `<div class="f"><label for="rC">Clinic</label><select id="rC" data-ui="rClinic">${opt("", "All clinics", UI.rClinic)}${clinicList().map(x => opt(x, short(x), UI.rClinic)).join("")}</select></div><div class="f"><label for="rTh">Therapist</label><select id="rTh" data-ui="rTher">${opt("", "All therapists", UI.rTher)}${therList().map(x => opt(x.slug, x.name, UI.rTher)).join("")}</select></div>`;
  const when = t === "monthly" || t === "therapist" || t === "clinic" ? monthSel : t === "discharge" ? "" : dates;
  const pick = UI.rPick && UI.rPick.t === t ? UI.rPick.ids : null;
  const items = c.items.map(x => ({ ...x, checked: pick ? pick.includes(x.id) : x.on }));
  const n = items.filter(x => x.checked).length, word = t === "therapist" ? "therapist" : t === "clinic" ? "clinic" : "patient";
  return `<section class="card"><h2>2. For whom${t === "discharge" ? "" : " and when"}?</h2>
    <div class="grid g3" style="align-items:end">${when}${filt}</div>
    ${items.length ? `<div class="row between" style="margin:14px 0 6px"><b>${plural(items.length, word)}</b><div class="row"><button class="btn sm" data-act="pickAll">Select all</button><button class="btn sm ghost" data-act="pickNone">Clear</button></div></div>
    <div class="picklist" role="group" aria-label="Choose ${word}s">${items.map(x => `<label><input type="checkbox" data-pick="${esc(x.id)}"${x.checked ? " checked" : ""}><span><b>${esc(x.label)}</b><br><span class="muted small">${esc(x.sub)}</span></span></label>`).join("")}</div>` : `<p class="muted" style="margin-top:12px">No ${word}s have records for this choice.</p>`}
  </section>
  <section class="card row between"><div><h2>3. Make the ${t === "discharge" ? "summaries" : "reports"}</h2><p class="muted" style="margin:4px 0 0">You can edit any highlighted text before printing.</p></div><button class="btn red big" data-act="makeMany" ${n ? "" : "disabled"}>Make ${plural(n, "report")}</button></section>`;
}

/* ---------- documents ---------- */
const ed = (k, text, cls = "") => `<div class="ed ${cls}" contenteditable="true" spellcheck="true" data-k="${esc(k)}">${esc(text)}</div>`;
function letterhead(clinic) {
  const c = clinicInfo(clinic);
  return `<header class="lh">${LOGO[clinic] ? `<img class="cl" src="${LOGO[clinic]}" alt="${esc(short(clinic))}">` : ""}<div class="lht"><b>${esc(short(clinic) || "MotionPlus Physio")}</b><small>${esc([c.address || clinic, c.phone].filter(Boolean).join(" · "))}</small></div><div class="mp"><img src="../logo.jpg" alt="MotionPlus Physio"><span>by MotionPlus Physio</span></div></header>`;
}
const dtitle = (t, sub) => `<div class="dtitle"><h1>${esc(t)}</h1><span>${sub}</span></div>`;
const foot = () => `<footer class="dfoot"><span>MotionPlus Physio · Confidential patient record</span><span>Made ${esc(nice(today()))}</span></footer>`;
const sigs = (left, right = `${admin().name}${admin().title ? ", " + admin().title : ""}`) => `<div class="sig"><div><b>${esc(left || "")}</b>Therapist signature</div><div><b>${esc(right)}</b>Clinical lead / admin signature</div></div>`;
const pinfo = (p, extra = []) => `<div class="pi">${[["Patient", p.name], ["Case number", p.caseId], ["Age / sex", [p.age && p.age + " years", p.sex].filter(Boolean).join(" · ")], ["Therapy", fieldName(p.field)], ["Clinic", short(p.clinic)], ["Therapist", therapistsOf(p).join(", ")], ["Diagnosis", p.diagnosis], ...extra].map(([k, v]) => `<div><b>${esc(k)}</b><span>${esc(v || "—")}</span></div>`).join("")}</div>`;
const badge = o => `<span class="badge ${o === "Improving" ? "g" : o === "Needs attention" ? "r" : o === "Stable" ? "a" : ""}">${esc(o)}</span>`;
function autoSummary(p, s, period) {
  const nm = (p.name || "The patient").split(" ")[0];
  let t = `${nm} attended ${s.present.length}${s.planned ? ` of ${s.planned} planned` : ""} sessions ${period}${s.attPct !== null ? ` (${s.attPct}% attendance)` : ""}, ${s.minutes} minutes of therapy in total.`;
  if (s.change !== null) t += Math.abs(s.change) < 3 ? " Outcome scores stayed about the same." : s.change > 0 ? ` Outcome scores improved by about ${Math.round(s.change)} points out of 100.` : ` Outcome scores dropped by about ${Math.round(-s.change)} points out of 100.`;
  if (s.painChange !== null) t += s.painChange < 0 ? ` Pain came down from ${s.pain[0].v} to ${s.pain[s.pain.length - 1].v} out of 10.` : s.painChange > 0 ? ` Pain went up from ${s.pain[0].v} to ${s.pain[s.pain.length - 1].v} out of 10.` : "";
  return t;
}
function measTable(meas, a, b, la, lb) {
  const rows = meas.filter(m => m[a] || m[b]);
  if (!rows.length) return '<p class="muted">No outcome scores recorded.</p>';
  return `<table class="dt"><thead><tr><th>Measure</th><th>${esc(la)}</th><th>${esc(lb)}</th><th class="n">Change</th></tr></thead><tbody>${rows.map(m => { const d = m[a] && m[b] && m[a] !== m[b] ? m[b].v - m[a].v : null; return `<tr><td>${esc(m.n)}</td><td>${esc(label(m.sc, m[a]?.raw))}</td><td>${esc(label(m.sc, m[b]?.raw))}</td><td class="n ${changeCls(d)}">${changeTxt(d)}</td></tr>`; }).join("")}</tbody></table>`;
}
function trimWeeks(weekly) { let a = 0, b = weekly.length - 1; while (a <= b && !weekly[a].n) a++; while (b >= a && !weekly[b].n) b--; return weekly.slice(a, b + 1); }
function weekChart(s0) {
  const s = { ...s0, weekly: trimWeeks(s0.weekly) };
  if (!s.weekly.some(w => w.v !== null) && !s.pain.length) return "";
  const series = [{ n: "Outcome score (average %)", c: "#14204a", v: s.weekly.map(w => w.v) }];
  if (s.pain.length) series.push({ n: "Pain ×10 (lower is better)", c: "#c8102e", unit: "", v: s.weekly.map(w => { const v = s.pain.filter(x => x.d >= w.w && x.d <= addDays(w.w, 6)).map(x => x.v * 10); return v.length ? avg(v) : null; }) });
  return lineChart(series, s.weekly.map(w => niceS(w.w)), { h: 150, title: "Progress by week" });
}
const cvLine = ss => { const cs = ss.filter(x => x.cover); return cs.length ? `<p class="cvl">${plural(cs.length, "session")} ${cs.length === 1 ? "was" : "were"} given by ${esc([...new Set(cs.map(x => x.therapist))].join(", "))} while compensating for ${esc([...new Set(cs.map(x => x.cover))].join(", "))}.</p>` : ""; };
function docProgress(id, from, to, title, periodTxt, phrase) {
  const s = stats(id, from, to), p = s.p, last = s.notes[s.notes.length - 1] || {};
  const goals = [1, 2, 3].map(i => [p["goal" + i], s.meas.find(m => m.k === "g" + i)]).filter(x => x[0]);
  return `<article class="doc" data-type="progress" data-ref="${esc(id)}">${letterhead(p.clinic)}
  ${dtitle(title, `${esc(periodTxt)}<br>Report date ${esc(nice(today()))}`)}
  ${pinfo(p, [["Started", nice(p.startDate || sessOf(id)[0]?.date)], ["Period", `${nice(from)} – ${nice(to)}`]])}
  <div class="banner">${badge(s.overall)}${ed("summary", autoSummary(p, s, phrase || "in " + periodTxt))}</div>
  <div class="kp"><div><span>Sessions attended</span><b>${s.present.length}${s.planned ? " / " + s.planned : ""}</b></div><div><span>Attendance</span><b>${s.attPct === null ? "—" : s.attPct + "%"}</b></div><div><span>Therapy minutes</span><b>${s.minutes}</b></div><div><span>Outcome change</span><b>${changeTxt(s.change)}</b></div></div>
  ${cvLine(s.present)}
  <h2>Outcome measures</h2>${measTable(s.meas, "first", "last", "Start of period", "End of period")}
  ${weekChart(s)}
  ${goals.length ? `<h2>Goals</h2><table class="dt"><thead><tr><th>Goal</th><th>Latest progress</th></tr></thead><tbody>${goals.map(([g, m]) => `<tr><td>${esc(g)}</td><td>${m?.last ? esc(label(m.sc, m.last.raw)) : "—"}</td></tr>`).join("")}</tbody></table>` : ""}
  <div class="two"><div><h2>Therapy given</h2>${s.acts.length ? `<ul>${s.acts.slice(0, 8).map(([a, n]) => `<li>${esc(a)} <span style="color:#667">(${n})</span></li>`).join("")}</ul>` : '<p style="color:#667">No activities recorded.</p>'}</div>
  <div><h2>Home exercises</h2>${s.ex.length ? `<table class="dt"><thead><tr><th>Exercise</th><th>Dose</th></tr></thead><tbody>${s.ex.map(x => `<tr><td>${esc(x.name)}</td><td>${esc([x.sets && x.sets + " sets", x.reps && x.reps + " reps", x.hold && x.hold + " s hold", x.freq].filter(Boolean).join(" · ") || "—")}</td></tr>`).join("")}</tbody></table>` : '<p style="color:#667">None recorded.</p>'}</div></div>
  ${s.notes.length ? `<h2>Therapist's weekly notes</h2><table class="dt"><thead><tr><th style="width:20%">Week</th><th>Functional improvements</th><th>Barriers</th></tr></thead><tbody>${s.notes.map(w => `<tr><td>${esc(weekLabel(w._mon))}</td><td>${esc(w.functional || w.overall || "—")}</td><td>${esc(w.barriers || "—")}</td></tr>`).join("")}</tbody></table>` : ""}
  <h2>Plan for next month</h2>${ed("plan", last.next || "Continue the current programme and review goals.")}
  <h2>Message for family / patient</h2>${ed("message", last.comments || "Please continue the home exercises every day and attend all sessions.")}
  ${sigs(therapistsOf(p).join(", "))}${foot()}</article>`;
}
function docDischarge(id) {
  const all = sessOf(id), p = P(id), first = all[0]?.date || p.startDate || today(), last = all.filter(s => s.attendance === "Present").pop()?.date || today();
  const s = stats(id, first, last), lastWk = s.notes[s.notes.length - 1] || {};
  const weeks = Math.max(1, Math.ceil(((parse(last) - parse(first)) / 864e5 + 1) / 7));
  const goals = [1, 2, 3].map(i => [p["goal" + i], s.meas.find(m => m.k === "g" + i)]).filter(x => x[0]);
  const dd = p.dischargeDate || last;
  return `<article class="doc" data-type="discharge" data-ref="${esc(id)}">${letterhead(p.clinic)}
  ${dtitle("Discharge Summary", `Report date ${esc(nice(today()))}`)}
  ${pinfo(p, [["Admitted", nice(p.startDate || first)], ["Discharged", nice(dd)], ["Sessions attended", String(s.present.length)], ["Therapy time", `${round(s.minutes / 60, 1)} hours over ${plural(weeks, "week")}`]])}
  <h2>Reason for discharge</h2>${ed("reason", "Goals achieved; continuing with a home programme.")}
  <h2>Condition at discharge</h2>${ed("condition", [lastWk.overall, lastWk.functional].filter(Boolean).join(" ") || autoSummary(p, s, "during treatment"))}
  ${cvLine(s.present)}
  <h2>Outcome: admission and discharge</h2>${measTable(s.meas, "base", "lastEver", "On admission", "At discharge")}
  ${weekChart(s)}
  ${goals.length ? `<h2>Goals</h2><table class="dt"><thead><tr><th>Goal</th><th>At discharge</th><th>Achieved?</th></tr></thead><tbody>${goals.map(([g, m], i) => `<tr><td>${esc(g)}</td><td>${m?.lastEver ? esc(label(m.sc, m.lastEver.raw)) : "—"}</td><td>${ed("goal" + i, !m?.lastEver ? "—" : m.lastEver.v >= 75 ? "Achieved" : m.lastEver.v >= 40 ? "Partly achieved" : "Not yet")}</td></tr>`).join("")}</tbody></table>` : ""}
  <h2>Treatment provided</h2><p>${esc(fieldName(p.field))}: ${esc(s.acts.slice(0, 10).map(([a]) => a).join(", ") || "as per plan")}.</p>
  <h2>Home exercise programme</h2>${s.ex.length ? `<table class="dt"><thead><tr><th>Exercise</th><th>Sets</th><th>Reps</th><th>Hold</th><th>How often</th></tr></thead><tbody>${s.ex.map(x => `<tr><td>${esc(x.name)}</td><td>${esc(x.sets || "")}</td><td>${esc(x.reps || "")}</td><td>${esc(x.hold ? x.hold + " s" : "")}</td><td>${esc(x.freq || "")}</td></tr>`).join("")}</tbody></table>` : ""}${ed("hep", s.ex.length ? "Do these exercises once or twice a day. Stop and call us if pain increases." : "Home exercises as taught by the therapist.")}
  <h2>Advice and follow-up</h2>${ed("advice", "Review in 4 weeks, or sooner if any problem returns. Call the clinic to book.")}
  ${sigs(therapistsOf(p).join(", "))}${foot()}</article>`;
}
function docAttendance(id, from, to) {
  const s = stats(id, from, to), p = s.p;
  return `<article class="doc" data-type="attendance" data-ref="${esc(id)}">${letterhead(p.clinic)}
  ${dtitle("Attendance Summary", `${esc(nice(from))} – ${esc(nice(to))}`)}
  ${pinfo(p)}
  <div class="stmt">${ed("stmt", `This is to confirm that ${p.name} attended ${plural(s.present.length, "therapy session")} (${s.minutes} minutes in total) at ${short(p.clinic)} between ${nice(from)} and ${nice(to)}.`)}</div>
  <h2>Sessions</h2><table class="dt"><thead><tr><th class="n">#</th><th>Date</th><th>Day</th><th>Attendance</th><th class="n">Minutes</th><th>Therapist</th></tr></thead><tbody>${s.ss.map((x, i) => `<tr><td class="n">${i + 1}</td><td>${esc(nice(x.date))}</td><td>${esc(dayName(x.date))}</td><td>${esc(x.attendance)}</td><td class="n">${x.attendance === "Present" ? esc(x.duration || "") : ""}</td><td>${esc(x.therapist || "")}${x.cover ? " (compensating)" : ""}</td></tr>`).join("") || '<tr><td colspan="6">No sessions in this period.</td></tr>'}</tbody></table>
  <p style="margin-top:8px"><b>Total:</b> ${s.present.length} present · ${s.absent.length} absent · ${s.cancelled.length} cancelled</p>
  ${sigs(therapistsOf(p).join(", "))}${foot()}</article>`;
}
function docTherapist(sl, m) {
  const t = store.get("thr/" + sl), [from, to] = monthRange(m), s = therStats(t, from, to), clinic = (t.clinics || [])[0] || "";
  return `<article class="doc" data-type="therapist" data-ref="${esc(sl)}">${letterhead(clinic)}
  ${dtitle("Therapist Monthly Report", `${esc(monthName(m))}<br>Report date ${esc(nice(today()))}`)}
  <div class="pi"><div><b>Therapist</b><span>${esc(t.name)}</span></div><div><b>Clinics</b><span>${esc((t.clinics || []).map(short).join(", "))}</span></div><div><b>Month</b><span>${esc(monthName(m))}</span></div><div><b>Weekly PDFs</b><span>${plural(s.weeksIn, "week")} received</span></div></div>
  <div class="kp"><div><span>Days present</span><b>${s.days}</b></div><div><span>Average check-in</span><b>${clock(s.avgIn)}</b></div><div><span>Sessions delivered</span><b>${s.present.length}</b></div><div><span>Patients treated</span><b>${s.pids.length}</b></div></div>
  <div class="kp"><div><span>Therapy minutes</span><b>${s.minutes}</b></div><div><span>Hours in clinic</span><b>${round(s.hours, 1) || 0}</b></div><div><span>Avg weekly points</span><b>${s.avgPts === null ? "—" : Math.round(s.avgPts)}</b></div><div><span>Absent / cancelled</span><b>${s.ses.filter(x => x.attendance !== "Present").length}</b></div></div>
  <h2>Attendance log</h2><table class="dt"><thead><tr><th>Date</th><th>Clinic</th><th>Check-in</th><th>Check-out</th><th class="n">Hours</th></tr></thead><tbody>${s.attAll.map(a => `<tr><td>${esc(dayName(a.date))} ${esc(nice(a.date))}</td><td>${esc(short(a.clinic))}</td><td>${a.leave === "full" ? "Leave" + (a.coverBy ? " (compensated by " + esc(a.coverBy) + ")" : "") : esc(a.in || hm(a.inAt) || "—") + (a.leave ? " · half-day leave" : "")}</td><td>${esc(a.out || hm(a.outAt) || "—")}</td><td class="n">${a.inAt && a.outAt ? round((new Date(a.outAt) - new Date(a.inAt)) / 36e5, 1) : "—"}</td></tr>`).join("") || '<tr><td colspan="5">No check-ins.</td></tr>'}</tbody></table>
  ${leaveCover(s, "doc")}
  <h2>Patients</h2><table class="dt"><thead><tr><th>Patient</th><th>Therapy</th><th class="n">Sessions</th><th class="n">Minutes</th><th>Trend</th></tr></thead><tbody>${s.pids.map(id => { const p = P(id) || {}, ps = s.present.filter(x => x.patientId === id); return `<tr><td>${esc(p.name || "Unnamed")}</td><td>${esc(fieldName(p.field))}</td><td class="n">${ps.length}</td><td class="n">${ps.reduce((a, x) => a + (Number(x.duration) || 0), 0)}</td><td>${esc(stats(id, from, to).overall)}</td></tr>`; }).join("") || '<tr><td colspan="5">No sessions.</td></tr>'}</tbody></table>
  ${s.pts.length ? `<h2>Weekly points</h2><table class="dt"><thead><tr><th>Week</th><th class="n">Total</th>${Object.values(PNAMES).map(n => `<th class="n">${esc(n)}</th>`).join("")}</tr></thead><tbody>${s.pts.map(x => `<tr><td>${esc(weekLabel(x.week))}</td><td class="n"><b>${Math.round(x.total)}</b></td>${Object.keys(PNAMES).map(k => `<td class="n">${x.pillars?.[k] ?? "—"}</td>`).join("")}</tr>`).join("")}</tbody></table>` : ""}
  <div class="two"><div><h2>Strengths</h2>${ed("strengths", "Regular records and good patient progress.")}</div><div><h2>To improve</h2>${ed("improve", "Check in on time every day.")}</div></div>
  <h2>Goals for next month</h2>${ed("goals", "Keep weekly reports on time; add one standardised assessment per patient.")}
  ${sigs(t.name)}${foot()}</article>`;
}
function docClinic(c, m) {
  const [from, to] = monthRange(m), ps = pats().filter(p => p.clinic === c), rows = ps.map(p => ({ p, s: stats(p.id, from, to) })).filter(r => r.s.ss.length);
  const sessions = rows.reduce((t, r) => t + r.s.present.length, 0), minutes = rows.reduce((t, r) => t + r.s.minutes, 0);
  const marked = rows.reduce((t, r) => t + r.s.ss.length, 0), newP = ps.filter(p => { const f = sessOf(p.id)[0]?.date; return f && f >= from && f <= to; }).length;
  const dis = ps.filter(p => isDischarged(p) && (p.dischargeDate || "") >= from && (p.dischargeDate || "") <= to).length;
  const ther = {}; rows.forEach(r => r.s.present.forEach(x => { const k = x.therapist || "—"; const o = ther[k] ||= { p: new Set(), n: 0, m: 0 }; o.p.add(r.p.id); o.n++; o.m += Number(x.duration) || 0; }));
  return `<article class="doc" data-type="clinic" data-ref="${esc(c)}">${letterhead(c)}
  ${dtitle("Clinic Monthly Summary", `${esc(monthName(m))}<br>Report date ${esc(nice(today()))}`)}
  <div class="kp"><div><span>Patients seen</span><b>${rows.length}</b></div><div><span>New patients</span><b>${newP}</b></div><div><span>Discharged</span><b>${dis}</b></div><div><span>Attendance</span><b>${marked ? Math.round(sessions / marked * 100) + "%" : "—"}</b></div></div>
  <div class="kp"><div><span>Sessions</span><b>${sessions}</b></div><div><span>Therapy hours</span><b>${round(minutes / 60, 1)}</b></div><div><span>Therapists</span><b>${Object.keys(ther).length}</b></div><div><span>Improving</span><b>${rows.filter(r => r.s.overall === "Improving").length}</b></div></div>
  <h2>By therapist</h2><table class="dt"><thead><tr><th>Therapist</th><th class="n">Patients</th><th class="n">Sessions</th><th class="n">Minutes</th></tr></thead><tbody>${Object.entries(ther).map(([k, o]) => `<tr><td>${esc(k)}</td><td class="n">${o.p.size}</td><td class="n">${o.n}</td><td class="n">${o.m}</td></tr>`).join("") || '<tr><td colspan="4">No sessions.</td></tr>'}</tbody></table>
  <h2>Patients</h2><table class="dt"><thead><tr><th>Patient</th><th>Therapy</th><th>Therapist</th><th class="n">Sessions</th><th class="n">Attendance</th><th>Trend</th></tr></thead><tbody>${rows.map(({ p, s }) => `<tr><td>${esc(p.name || "Unnamed")}</td><td>${esc(fieldName(p.field))}</td><td>${esc(therapistsOf(p).join(", "))}</td><td class="n">${s.present.length}</td><td class="n">${s.attPct === null ? "—" : s.attPct + "%"}</td><td>${esc(s.overall)}</td></tr>`).join("") || '<tr><td colspan="6">No patients this month.</td></tr>'}</tbody></table>
  <h2>Notes</h2>${ed("notes", "Highlights, staffing and plans for next month.")}
  <div class="sig"><div><b>${esc(admin().name + (admin().title ? ", " + admin().title : ""))}</b>Clinical lead / admin signature</div><div style="visibility:hidden"></div></div>${foot()}</article>`;
}
function makeDoc(t, id, o = {}) {
  if (t === "monthly") { const [a, b] = monthRange(o.m); return docProgress(id, a, b, "Monthly Progress Report", monthName(o.m)); }
  if (t === "progress") { const s = sessOf(id), a = o.from || s[0]?.date || today(), b = o.to || s[s.length - 1]?.date || today(); return docProgress(id, a, b, "Progress Report", `${nice(a)} – ${nice(b)}`, `between ${nice(a)} and ${nice(b)}`); }
  if (t === "discharge") return docDischarge(id);
  if (t === "attendance") { const s = sessOf(id), a = o.from || s[0]?.date || today(), b = o.to || s[s.length - 1]?.date || today(); return docAttendance(id, a, b); }
  if (t === "therapist") return docTherapist(id, o.m || idx().months[0] || ym(today()));
  if (t === "clinic") return docClinic(id, o.m || idx().months[0] || ym(today()));
  return "";
}
const TNAME = Object.fromEntries(RTYPES.map(([k, n]) => [k, n]));
function openEditor(t, ids, o = {}) {
  const docs = ids.map(id => makeDoc(t, id, o)).join("");
  const who = ids.length === 1 ? (t === "therapist" ? store.get("thr/" + ids[0])?.name : t === "clinic" ? short(ids[0]) : P(ids[0])?.name) : plural(ids.length, t === "therapist" ? "therapist" : t === "clinic" ? "clinic" : "patient");
  const when = t === "monthly" || t === "therapist" || t === "clinic" ? monthName(o.m || idx().months[0]) : t === "discharge" ? "" : o.from ? `${niceS(o.from)} – ${niceS(o.to)}` : "";
  EDIT = { t, ids, o, html: docs, title: [TNAME[t], who, when].filter(Boolean).join(" · "), savedId: null };
  go("editor");
}
function vEditor() {
  if (!EDIT) return `<div class="card empty"><h2>No report open</h2><p><a class="btn red" href="#reports">Make reports</a></p></div>`;
  const dis = EDIT.t === "discharge" && EDIT.ids.length === 1 ? P(EDIT.ids[0]) : null;
  VIEW.after = () => { const w = $("#papers"); w.addEventListener("input", () => { EDIT.dirty = true; }); };
  return `<div class="edbar"><div class="row between"><div><p style="margin:0"><a href="#reports">← Make reports</a></p><h1 style="font-size:1.5rem">${esc(EDIT.title)}</h1></div>
    <div class="row">${dis ? `<button class="btn" data-act="markDis">${isDischarged(dis) ? "Discharged " + esc(niceS(dis.dischargeDate)) : "Mark patient as discharged"}</button>` : ""}<button class="btn" data-act="saveDoc">${EDIT.savedId ? "Save changes" : "Save a copy"}</button><button class="btn red big" data-act="print"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9V3h12v6M6 18H4v-7h16v7h-2M7 14h10v7H7z"/></svg>Print or save as PDF</button></div></div>
    <p class="tip" style="margin:10px 0 0">Click any highlighted text to change it. In the print window, choose <b>Save as PDF</b> to make a PDF file.</p></div>
  <div class="paperwrap" id="papers">${EDIT.html}</div>`;
}
function printDocs() {
  const w = $("#papers"); if (!w) return;
  $("#print").innerHTML = w.innerHTML;
  $$("#print [contenteditable]").forEach(e => e.removeAttribute("contenteditable"));
  const imgs = $$("#print img").filter(i => !i.complete);
  const go2 = () => { window.print(); log("print", `Printed: ${EDIT?.title || "report"}`); };
  if (imgs.length) Promise.all(imgs.map(i => new Promise(r => { i.onload = i.onerror = r; }))).then(go2); else go2();
}
addEventListener("afterprint", () => { $("#print").innerHTML = ""; });

/* ---------- logs ---------- */
function vLogs() {
  const months = idx().months, m = UI.logMonth && months.includes(UI.logMonth) ? UI.logMonth : months[0] || ym(today()), [from, to] = monthRange(m);
  const tab = UI.logTab;
  VIEW.refresh = () => render();
  const filt = tab === "activity" || tab === "pdf" ? "" : `<div class="f"><label for="lM">Month</label><select id="lM" data-ui="logMonth">${(months.length ? months : [m]).map(x => opt(x, monthName(x), m)).join("")}</select></div>
    <div class="f"><label for="lT">Therapist</label><select id="lT" data-ui="logTher">${opt("", "All therapists", UI.logTher)}${therList().map(t => opt(t.slug, t.name, UI.logTher)).join("")}</select></div>
    <div class="f"><label for="lC">Clinic</label><select id="lC" data-ui="logClinic">${opt("", "All clinics", UI.logClinic)}${clinicList().map(c => opt(c, short(c), UI.logClinic)).join("")}</select></div>`;
  const { head, rows } = logRows(tab, from, to);
  return `<div class="head"><div><h1>Logs</h1><p class="lead">Every check-in, session, PDF and admin action, kept on this laptop.</p></div><button class="btn" data-act="csv">Download as spreadsheet (CSV)</button></div>
  <div class="tabs" role="tablist">${[["att", "Attendance"], ["ses", "Sessions"], ["cover", "Leave & compensation"], ["pdf", "Weekly PDFs"], ["activity", "Admin activity"]].map(([k, l]) => `<button role="tab" aria-selected="${tab === k}" data-act="logTab" data-t="${k}">${l}</button>`).join("")}</div>
  ${filt ? `<div class="grid g3 card" style="padding:14px;align-items:end">${filt}</div>` : ""}
  <p class="muted" style="margin-top:12px">${plural(rows.length, "entry", "entries")}</p>
  ${rows.length ? `<div class="tw"><table class="t"><thead><tr>${head.map(h => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.slice(0, 1500).map(r => `<tr>${r.map((c, i) => `<td>${i === 0 && tab === "pdf" ? c : esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>${rows.length > 1500 ? '<p class="muted">Showing the first 1,500. Download the CSV for all.</p>' : ""}` : '<div class="card empty"><p>Nothing here yet.</p></div>'}`;
}
function logRows(tab, from, to) {
  const okT = sl => !UI.logTher || sl === UI.logTher, okC = c => !UI.logClinic || c === UI.logClinic;
  if (tab === "att") return { head: ["Date", "Therapist", "Clinic", "Check-in", "Check-out", "Hours", "Leave"], rows: idx().att.filter(a => a.date >= from && a.date <= to && okT(a.slug) && okC(a.clinic)).map(a => [`${dayName(a.date)} ${nice(a.date)}`, a.name, short(a.clinic), a.leave === "full" ? "—" : a.in || hm(a.inAt) || "", a.out || hm(a.outAt) || "", a.inAt && a.outAt ? String(round((new Date(a.outAt) - new Date(a.inAt)) / 36e5, 1)) : "", a.leave ? [a.leave === "full" ? "Full day" : "Half day", a.coverBy && "compensated by " + a.coverBy, a.note].filter(Boolean).join(" · ") : ""]) };
  if (tab === "ses") { const out = []; idx().own.forEach(list => list.forEach(s => { if (s.date >= from && s.date <= to && okT(slug(s.therapist)) && okC(s.clinic)) out.push(s); })); out.sort((a, b) => b.date.localeCompare(a.date)); return { head: ["Date", "Patient", "Therapy", "Therapist", "Compensating for", "Clinic", "Attendance", "Minutes", "Status", "Notes"], rows: out.map(s => [`${dayName(s.date)} ${nice(s.date)}`, P(s.patientId)?.name || "", fieldName(s.field), s.therapist || "", s.cover || "", short(s.clinic), s.attendance, s.attendance === "Present" ? String(s.duration || "") : "", s.status || "", s.remarks || ""]) }; }
  if (tab === "cover") {
    const rows = [], g = {};
    idx().att.filter(a => a.leave && a.date >= from && a.date <= to && okT(a.slug) && okC(a.clinic)).forEach(a => rows.push([a.date, `${dayName(a.date)} ${nice(a.date)}`, a.name, a.leave === "full" ? "Leave (full day)" : "Leave (half day)", [a.coverBy && "Compensated by " + a.coverBy, a.note].filter(Boolean).join(" · ")]));
    idx().own.forEach((list, pid) => list.forEach(s => { if (!s.cover || s.date < from || s.date > to || !okT(slug(s.therapist)) || !okC(s.clinic)) return; const k = s.date + "|" + slug(s.therapist) + "|" + nameToks(s.cover).join("-"), o = g[k] ||= { d: s.date, by: s.therapist || "", for: s.cover, p: new Set(), n: 0, m: 0 }; o.p.add(P(pid)?.name || "Unnamed"); if (s.attendance === "Present") { o.n++; o.m += Number(s.duration) || 0; } }));
    Object.values(g).forEach(o => rows.push([o.d, `${dayName(o.d)} ${nice(o.d)}`, o.by, "Compensating for " + o.for, `${[...o.p].join(", ")} · ${plural(o.n, "session")} · ${o.m} min`]));
    rows.sort((a, b) => b[0].localeCompare(a[0]) || a[3].localeCompare(b[3]));
    return { head: ["Date", "Therapist", "What", "Details"], rows: rows.map(r => r.slice(1)) };
  }
  if (tab === "pdf") return { head: ["File", "Added", "From", "Clinic", "Week", "Reports"], rows: store.all("pkt").sort((a, b) => b.added.localeCompare(a.added)).map(k => [`<button class="btn sm" data-act="openPdf" data-h="${esc(k.hash)}">Open</button> ${esc(k.file)}`, `${nice(k.added.slice(0, 10))} ${hm(k.added)}`, k.kind === "cover" ? `${k.by} (compensated for ${k.coverFor})` : k.by, short(k.clinic), weekLabel(k.week), k.names.join(", ")]) };
  return { head: ["When", "What", "Details"], rows: store.all("log").sort((a, b) => b.at.localeCompare(a.at)).map(l => [`${nice(l.at.slice(0, 10))} ${hm(l.at)}`, ({ import: "PDF added", print: "Printed", save: "Saved", edit: "Edited", discharge: "Discharged", backup: "Backup", restore: "Restore", lock: "Passcode" })[l.t] || l.t, l.text]) };
}
function downloadBlob(blob, name) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); }
function csv() {
  const months = idx().months, m = UI.logMonth && months.includes(UI.logMonth) ? UI.logMonth : months[0] || ym(today()), [from, to] = monthRange(m);
  const { head, rows } = logRows(UI.logTab, from, to);
  const clean = v => String(v ?? "").replace(/<[^>]+>/g, "").trim();
  const text = [head, ...rows].map(r => r.map(c => `"${clean(c).replace(/"/g, '""')}"`).join(",")).join("\r\n");
  downloadBlob(new Blob(["\ufeff" + text], { type: "text/csv" }), `REPORTS ${({ att: "attendance", ses: "sessions", cover: "leave and compensation", pdf: "weekly PDFs", activity: "admin activity" })[UI.logTab]} ${["att", "ses", "cover"].includes(UI.logTab) ? m : today()}.csv`);
}

/* ---------- settings ---------- */
function vSettings() {
  const a = admin(), u = setting("ui", { size: "m", theme: "system", lock: 10 }), cl = setting("clinics"), lb = lastBackup();
  VIEW.after = () => {
    $("#setF").onsubmit = async e => {
      e.preventDefault();
      const clinics = {}; CLINICS.forEach((c, i) => { clinics[c] = { address: $("#ca" + i).value.trim(), phone: $("#cp" + i).value.trim() }; });
      await store.put("set/roster", { branches: BRANCHES.map((b, i) => ({ ...b, names: [...new Set($("#rs" + i).value.split("\n").map(x => x.trim()).filter(Boolean))] })) });
      await store.putMany([["set/admin", { name: $("#sName").value.trim() || "Dr. Jose", title: $("#sTitle").value.trim() }], ["set/ui", { size: $("#sSize").value, theme: $("#sTheme").value, lock: Number($("#sLock").value) }], ["set/clinics", clinics]]);
      applyUI(); log("edit", "Settings saved"); toast("Settings saved"); render();
    };
    $("#rsLoad").onclick = () => $("#rsFile").click();
    $("#rsFile").onchange = async e => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; try { const j = JSON.parse(await f.text()); if (j.format !== "reports-roster/1") throw 0; BRANCHES.forEach((b, i) => { const m = (j.branches || []).find(x => x.branch === b.branch); if (m) $("#rs" + i).value = (m.names || []).join("\n"); }); toast("List loaded. Check it, then Save settings"); } catch { toast("This is not a therapist list file"); } };
    $("#rsF").onchange = e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) restore(f); };
  };
  return `<div class="head"><div><h1>Settings</h1><p class="lead">Names on reports, clinic details, display and backups.</p></div></div>
  <form id="setF" class="grid" style="gap:18px">
    <section class="card grid g2"><h2 style="grid-column:1/-1">Your details for report signatures</h2>
      <div class="f"><label for="sName">Name</label><input id="sName" value="${esc(a.name)}"></div>
      <div class="f"><label for="sTitle">Title (optional)</label><input id="sTitle" value="${esc(a.title)}" aria-describedby="sTitleH"><small id="sTitleH" class="hint">Shown after your name where you sign reports. Leave it empty to show only your name.</small></div></section>
    <section class="card"><h2>Clinic details on letterheads</h2><p class="muted">Shown under each clinic's name at the top of its reports.</p>
      <div class="grid" style="margin-top:10px">${CLINICS.map((c, i) => `<div class="grid g2" style="align-items:end"><div class="f"><label for="ca${i}">${esc(c)}: address</label><input id="ca${i}" value="${esc(cl[c]?.address || "")}" placeholder="Address"></div><div class="f"><label for="cp${i}">Phone</label><input id="cp${i}" value="${esc(cl[c]?.phone || "")}" placeholder="Phone number"></div></div>`).join("")}</div></section>
    <section class="card"><h2>Therapist list by branch</h2><p class="muted">One name per line. Only these therapists appear in REPORTS Admin; a PDF from any other name waits on the Therapists page until you add it. The list stays on this laptop.</p>
      <div class="grid g3" style="margin-top:10px">${BRANCHES.map((b, i) => `<div class="f"><label for="rs${i}">${esc(b.branch)}</label><textarea id="rs${i}" rows="7">${esc(((store.get("set/roster")?.branches || [])[i]?.names || []).join("\n"))}</textarea></div>`).join("")}</div>
      <p style="margin-top:10px"><button type="button" class="btn ghost" id="rsLoad">Load list file</button><input type="file" id="rsFile" accept=".json,application/json" hidden></p></section>
    <section class="card grid g3"><h2 style="grid-column:1/-1">Display and lock</h2>
      <div class="f"><label for="sSize">Text size</label><select id="sSize">${opt("m", "Normal", u.size)}${opt("l", "Large", u.size)}${opt("xl", "Extra large", u.size)}</select></div>
      <div class="f"><label for="sTheme">Colours</label><select id="sTheme">${opt("system", "Same as this laptop", u.theme)}${opt("light", "Light", u.theme)}${opt("dark", "Dark", u.theme)}</select></div>
      <div class="f"><label for="sLock">Lock when not used for</label><select id="sLock">${[5, 10, 15, 30, 60].map(n => opt(n, n + " minutes", u.lock || 10)).join("")}</select></div></section>
    <div class="row end"><button class="btn red big" type="submit">Save settings</button></div>
  </form>
  <section class="card"><h2>Passcode</h2><p class="muted">The passcode locks this screen. Anyone who can sign in to this laptop could still reach the browser's saved files, so keep the laptop's own login locked too.</p><button class="btn" data-act="changePin">Change passcode</button></section>
  <section class="card"><h2>Backup</h2><p>Records live only on this laptop. Download a backup every week and keep it somewhere safe, such as your own Google Drive. The file holds patient records, so don't share it. ${lb ? `Last backup: <b>${esc(nice(lb.slice(0, 10)))}</b>.` : "<b>No backup yet.</b>"}</p>
    <div class="row"><button class="btn red" data-act="backup" data-pdf="1">Download backup (with PDFs)</button><button class="btn" data-act="backup">Records only (smaller)</button><button type="button" class="btn ghost" data-act="pickRestore">Restore a backup</button><input type="file" id="rsF" accept="application/json,.json" class="sr" tabindex="-1" aria-hidden="true"></div></section>
  <section class="card"><h2>About</h2><p class="muted">REPORTS Admin reads the weekly PDFs that therapists send from the REPORTS phone app. Nothing is sent anywhere, and there is no AI. Version 1.</p>
    <details><summary>Erase everything on this laptop</summary><p>Removes every record, PDF and setting from this laptop. Download a backup first.</p><div class="row"><label for="eraseT" class="sr">Type ERASE</label><input id="eraseT" placeholder="Type ERASE" style="max-width:220px"><button class="btn red" data-act="erase">Erase</button></div></details></section>`;
}
async function backup(withPdf) {
  toast("Preparing backup…");
  const docs = {}; store.each((k, v) => { if (k !== "set/lock") docs[k] = v; });
  const files = {};
  if (withPdf) for (const [k, b] of await store.allFiles()) files[k] = b64(new Uint8Array(await b.arrayBuffer()));
  downloadBlob(new Blob([JSON.stringify({ format: "reports-admin-backup/1", at: new Date().toISOString(), docs, files })], { type: "application/json" }), `REPORTS Admin backup ${today()}.json`);
  await store.put("set/backup", { at: new Date().toISOString(), pdf: !!withPdf });
  log("backup", `Backup downloaded${withPdf ? " with PDFs" : ""}`); render();
}
async function restore(f) {
  try {
    const j = JSON.parse(await f.text());
    if (j?.format !== "reports-admin-backup/1" || typeof j.docs !== "object") return toast("This file is not a REPORTS Admin backup.");
    const entries = Object.entries(j.docs).filter(([k]) => k !== "set/lock");
    const np = entries.filter(([k]) => k.startsWith("pat/")).length;
    if (!(await ask("Restore this backup?", `<p>It holds ${plural(np, "patient")} and was made on ${esc(nice((j.at || "").slice(0, 10)))}. Records with the same name and date are replaced; nothing else is removed.</p>`, "Restore"))) return;
    await store.putMany(entries);
    for (const [k, v] of Object.entries(j.files || {})) await store.putFile(k, new Blob([unb64(v)], { type: "application/pdf" }));
    dirty(); applyUI(); log("restore", `Backup restored (${plural(np, "patient")})`); toast("Backup restored"); go("home");
  } catch (e) { toast("Could not read this backup: " + (e.message || e)); }
}

/* ---------- dialog ---------- */
function ask(title, body, ok = "OK", cancel = "Cancel") {
  const d = $("#dlg");
  $("#dlgT").textContent = title; $("#dlgB").innerHTML = body;
  $("#dlgA").innerHTML = `<button class="btn" value="no">${esc(cancel)}</button><button class="btn red" value="yes">${esc(ok)}</button>`;
  return new Promise(res => { d.onclose = () => res(d.returnValue === "yes"); d.returnValue = ""; d.showModal(); });
}

/* ---------- actions ---------- */
const ACT = {
  addListed: async el => { const t = store.get("thr/" + el.dataset.id), r = roster(); if (!t || !r) return; const bi = Number($("#ub_" + el.dataset.id).value) || 0; r[bi] = { ...r[bi], names: [...(r[bi].names || []), t.name] }; await store.put("set/roster", { branches: r }); log("edit", `Added ${t.name} to ${r[bi].branch}`); toast(`${t.name} added to ${r[bi].branch}`); render(); },
  keysPdf: () => {
    const ts = therList();
    $("#print").innerHTML = `<article class="doc">${letterhead("")}<h1>Therapist backup keys</h1><p>For a forgotten app passcode: on the phone tap <b>Use my backup key</b>, type the key, then choose a new passcode. Keep this sheet private.</p>
    <table class="dt"><thead><tr><th>Therapist</th><th>Clinics</th><th>Backup key</th><th>Received</th></tr></thead><tbody>${ts.map(t => `<tr><td>${esc(t.name)}</td><td>${esc((t.clinics || []).map(short).join(", "))}</td><td style="font:700 12pt ui-monospace,monospace;letter-spacing:.08em">${esc(t.rec || "not yet")}</td><td>${t.recAt ? esc(nice(t.recAt.slice(0, 10))) : "after their next weekly PDF"}</td></tr>`).join("")}</tbody></table>
    <p class="muted small">A key opens only that therapist's own phone. A new phone starts empty, so it needs a new setup.</p>${foot()}</article>`;
    log("print", "Printed the backup keys sheet"); window.print();
  },
  showKey: el => { const t = store.get("thr/" + el.dataset.id); if (!t?.rec) return; const o = $("#keyOut"); o.textContent = t.rec; o.hidden = false; el.hidden = true; log("key", `Viewed the backup key of ${t.name}`); },
  homeFiles: () => $("#homeFiles")?.click(),
  deskReport: el => {
    const w=el.dataset.week, t=el.dataset.t;
    Object.assign(UI,{rType:t,rPick:null,rMonth:ym(w),rFrom:w,rTo:addDays(w,5),rClinic:desk.clinic,rTher:""});
    if(t==="clinic" && desk.clinic) UI.rPick={t,ids:[desk.clinic]};
    if(t==="therapist" && desk.clinic) UI.rPick={t,ids:therList().filter(x=>x.clinics?.includes(desk.clinic)).map(x=>x.slug)};
    go("reports");
  },
  openPdf: async el => { const b = await store.getFile(el.dataset.h); if (!b) return toast("This PDF is not on this laptop (restored without PDFs)."); window.open(URL.createObjectURL(b), "_blank", "noopener"); },
  rtype: el => { UI.rType = el.dataset.t; UI.rPick = null; go("reports"); },
  quickMonthly: el => { UI.rType = "monthly"; UI.rMonth = el.dataset.m; UI.rPick = null; go("reports"); },
  logTab: el => { UI.logTab = el.dataset.t; go("logs"); render(); },
  make: el => { const t = el.dataset.t, id = el.dataset.id; const s = sessOf(id); const m = el.dataset.m || (t === "monthly" ? ym(s[s.length - 1]?.date || today()) : ""); openEditor(t, [id], { m: m || idx().months[0] }); },
  pickAll: () => { UI.rPick = { t: UI.rType, ids: candidates().items.map(x => x.id) }; VIEW.refresh(); },
  pickNone: () => { UI.rPick = { t: UI.rType, ids: [] }; VIEW.refresh(); },
  makeMany: () => {
    const ids = $$("[data-pick]").filter(x => x.checked).map(x => x.dataset.pick); if (!ids.length) return;
    const c = candidates(); openEditor(UI.rType, ids, { m: c.m, from: c.from, to: c.to });
  },
  print: () => printDocs(),
  pickFiles: () => $("#files")?.click(),
  pickRestore: () => $("#rsF")?.click(),
  saveDoc: async () => {
    const html = $("#papers").innerHTML, id = EDIT.savedId || uid();
    await store.put("saved/" + id, { id, type: EDIT.t, title: EDIT.title, ref: EDIT.ids.length === 1 ? EDIT.ids[0] : "", html, at: new Date().toISOString() });
    EDIT.savedId = id; EDIT.html = html; EDIT.dirty = false; log("save", `Saved: ${EDIT.title}`); toast("Saved — find it under Make reports or on the patient's page"); render();
  },
  openSaved: el => { const s = store.get("saved/" + el.dataset.id); if (!s) return; EDIT = { t: s.type, ids: s.ref ? [s.ref] : [], o: {}, html: s.html, title: s.title, savedId: s.id }; go("editor"); },
  delSaved: async el => { const s = store.get("saved/" + el.dataset.id); if (!s || !(await ask("Delete this document?", `<p>${esc(s.title)}</p><p class="muted">The patient records stay. Only this saved copy is removed.</p>`, "Delete"))) return; await store.del("saved/" + s.id); toast("Deleted"); render(); },
  markDis: async () => {
    const id = EDIT.ids[0], p = P(id); if (!p) return;
    const last = sessOf(id).filter(s => s.attendance === "Present").pop()?.date || today();
    if (!(await ask("Mark as discharged?", `<p>${esc(p.name)} moves to <b>Discharged</b> and stops appearing in "still to come".</p><div class="f"><label for="dDate">Discharge date</label><input id="dDate" type="date" value="${esc(p.dischargeDate || last)}"></div>`, "Mark discharged"))) return;
    const dd = $("#dDate").value || last;
    await store.put("pat/" + id, { ...p, adminStatus: "discharged", dischargeDate: dd }); log("discharge", `${p.name} discharged on ${nice(dd)}`); toast(`${p.name} marked as discharged`); render();
  },
  reactivate: async el => { const p = P(el.dataset.id); await store.put("pat/" + p.id, { ...p, adminStatus: "", dischargeDate: "" }); log("edit", `${p.name} marked active again`); toast("Marked as active"); render(); },
  csv: () => csv(),
  backup: el => backup(!!el.dataset.pdf),
  changePin: async () => {
    const okD = await ask("Change passcode", `<div class="f"><label for="cp0">Current passcode</label><input id="cp0" type="password" inputmode="numeric"></div><div class="f" style="margin-top:8px"><label for="cp1">New passcode (4–12 digits)</label><input id="cp1" type="password" inputmode="numeric"></div><div class="f" style="margin-top:8px"><label for="cp2">Type it again</label><input id="cp2" type="password" inputmode="numeric"></div>`, "Change");
    if (!okD) return;
    const a = $("#cp0").value.trim(), b = $("#cp1").value.trim(), c = $("#cp2").value.trim();
    if (!(await checkPin(a))) return toast("The current passcode is wrong.");
    if (!okPin(b) || b !== c) return toast("New passcode: 4–12 digits, typed the same twice.");
    await setPin(b); log("lock", "Passcode changed"); toast("Passcode changed");
  },
  erase: async () => { if ($("#eraseT").value.trim() !== "ERASE") return toast("Type ERASE in capitals to confirm."); await store.clear(); dirty(); EDIT = null; location.hash = "home"; showGate("create"); appEl.hidden = true; LOCK.on = true; }
};
document.addEventListener("click", e => {
  const el = e.target.closest("[data-act]"); if (!el || LOCK.on) return;
  const f = ACT[el.dataset.act]; if (!f) return;
  if (el.tagName === "A") e.preventDefault();
  f(el);
});
document.addEventListener("change", e => {
  const el = e.target;
  if (el.matches("[data-pick]")) { const ids = $$("[data-pick]").filter(x => x.checked).map(x => x.dataset.pick); UI.rPick = { t: UI.rType, ids }; const b = $('[data-act="makeMany"]'); if (b) { b.disabled = !ids.length; b.textContent = `Make ${plural(ids.length, "report")}`; } return; }
  if (!el.matches("[data-ui]")) return;
  const k = el.dataset.ui; UI[k] = el.value; if(k==="week"){desk.query="";desk.filter="all";}
  if (k === "rType" || k === "rMonth" || k === "rClinic" || k === "rTher" || k === "rFrom" || k === "rTo") UI.rPick = null;
  const fid = el.id;
  VIEW.refresh ? VIEW.refresh() : render();
  if (fid) { const again = document.getElementById(fid); if (again && again !== document.activeElement) again.focus(); }
});
document.addEventListener("input", e => { if (e.target.matches("[data-ui=pq]")) { UI.pq = e.target.value; VIEW.refresh?.(); } });
document.addEventListener("keydown", e => {
  if (LOCK.on || $("#dlg").open) return;
  if (e.key === "/" && !/input|textarea|select/i.test(document.activeElement?.tagName || "") && !document.activeElement?.isContentEditable) { const q = $("#q"); if (q) { e.preventDefault(); q.focus(); } }
});
$("#lockB").onclick = () => lock();

/* ---------- install and offline ---------- */
let promptEv = null;
addEventListener("beforeinstallprompt", e => { e.preventDefault(); promptEv = e; $("#installB").hidden = false; });
$("#installB").onclick = async () => { if (!promptEv) return; promptEv.prompt(); try { await promptEv.userChoice; } catch {} promptEv = null; $("#installB").hidden = true; };
addEventListener("appinstalled", () => { $("#installB").hidden = true; });
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));

/* ---------- start ---------- */
(async () => {
  applyUI();
  await store.open();
  applyUI();
  try { navigator.storage?.persist?.(); } catch {}
  if (!location.hash) history.replaceState(null, "", "#home");
  showGate(store.get("set/lock") ? "unlock" : "create");
})();
if (/[?&]test\b/.test(location.search)) window.ADMIN = { store, idx, importFiles, stats };
})();
