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
function lock() { LOCK.on = true; VAULT = null; clearTimeout(BR.t); toastEl.classList.remove("on"); if($("#dlg").open) $("#dlg").close("no"); appEl.hidden = true; appEl.inert = true; showGate("unlock"); }
function unlock() { LOCK.on = false; LOCK.last = Date.now(); gate.hidden = true; appEl.hidden = false; appEl.inert = false; render(true); setTimeout(() => scanFolder(), 600); setTimeout(() => syncInbox(false), 2500); const bl = brainCfg().last?.at; if (!bl || Date.now() - new Date(bl) > 20 * 36e5) scheduleBrain(4000); }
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
    await store.put("set/admin", { ...admin(), name }); await setPin(a); VAULT = await vaultKey(a).catch(() => null); log("lock", "Passcode set up"); unlock(); return;
  }
  if (Date.now() < LOCK.wait) return bad("Too many tries. Wait 30 seconds.");
  const pin = $("#gPin").value.trim();
  if (await checkPin(pin)) { LOCK.tries = 0; VAULT = await vaultKey(pin).catch(() => null); unlock(); }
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
    if (p.linkTo === "none") return; /* the admin chose to keep it as its own patient */
    const man = p.linkTo && raw.find(o => o.id === p.linkTo && !o.coverOnly);
    const forN = coverForOf(p), cands = man ? [] : raw.filter(o => !o.coverOnly && o.id !== p.id && slug(o.name) === slug(p.name) && (!p.clinic || !o.clinic || o.clinic === p.clinic));
    const pref = cands.filter(o => therapistsOf(o).some(t => sameName(t, forN)));
    const hit = man || (pref.length === 1 ? pref[0] : !pref.length && cands.length === 1 ? cands[0] : null);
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
/* patient codes: phones send a code in the name box; the real name is typed only here, on this laptop */
const isCode = s => /\d/.test(String(s || ""));
const realOf = p => String(p?.realName || "").trim();
const dn = p => realOf(p) || p?.name || "Unnamed";
const codeOf = p => { const n = String(p?.name || "").trim(), r = realOf(p); return r ? (slug(n) === slug(r) ? "" : n) : isCode(n) ? n : ""; };
const pSub = p => realOf(p) && codeOf(p) ? "Code " + codeOf(p) : "";
const firstName = p => realOf(p) ? realOf(p).split(/\s+/)[0] : isCode(p?.name) ? "The patient" : String(p?.name || "The patient").split(" ")[0];
const pHay = p => [dn(p), p.name, p.caseId, p.diagnosis, p.refDoc, fieldName(p.field), ...therapistsOf(p)].join(" ").toLowerCase();
/* fields that only the admin sets on this laptop: a new weekly PDF never overwrites them */
const ADMIN_ONLY = ["adminStatus", "dischargeDate", "adminNotes", "realName", "refDoc", "selfRef", "docRev", "paperConsent", "dsAt", "linkTo"];
const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
const hasScores = s => Object.values(s?.scores || {}).some(has);
const dayScore = (id, s) => avg(measOf(id).filter(m => m.sc !== "mas").map(m => norm(m.sc, s.scores?.[m.k])));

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
    const sc = (change ?? 0) - (painChange ?? 0) * 4 + (statusN.Improvement - statusN.Regression) / present.length * (change === null && painChange === null ? 12 : 4);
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
async function merge(d, hash, file, u8, auto = false) {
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
    if (old) ADMIN_ONLY.forEach(k => { if (old[k] !== undefined) np[k] = old[k]; else delete np[k]; }); else { nNew++; ADMIN_ONLY.forEach(k => delete np[k]); }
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
  W.push(["pkt/" + hash, { hash, file: file.name, size: file.size, added: new Date().toISOString(), made: at, week, by: tname, slug: ts, clinic: d.clinic || "", pids: (d.patients || []).map(e => e.p?.id).filter(Boolean), names, kind, coverFor, src: auto ? "inbox" : "pdf" }]);
  await store.putMany(W);
  if (!auto) await store.putFile(hash, new Blob([u8], { type: "application/pdf" }));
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
const UI = { cClinic: "", lvWeek: "", imp: null, pq: "", pclinic: "", pther: "", pfield: "", pstat: "active", week: "", logTab: "att", logMonth: "", logTher: "", logClinic: "", thMonth: "", rType: "monthly", rMonth: "", rFrom: "", rTo: "", rClinic: "", rTher: "", rPick: null };
let VIEW = { refresh: null };
let EDIT = null;
const routes = { home: vHome, import: vImport, clinical: vClinical, leave: vLeave, brain: vBrain, inbox: vInbox, patients: vPatients, patient: vPatient, therapists: vTherapists, therapist: vTherapist, reports: vReports, editor: vEditor, logs: vLogs, settings: vSettings };
let LASTR = "";
function render(focus) {
  if (LOCK.on) return;
  const [r, ...rest] = (location.hash.slice(1) || "home").split("/");
  if (r !== LASTR) { if (r === "leave") UI.lvWeek = ""; LASTR = r; }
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
  leaveDays(from, to).forEach(l => { const o = leave[l.slug] ||= { name: l.name, slug: l.slug, days: [], by: new Set() }; o.days.push({ date: l.date, leave: l.kind }); if (l.by) o.by.add(l.by); });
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

/* ---------- clinical review: simple rules on the weekly records (no AI, nothing leaves this laptop) ---------- */
const inCare = p => !isDischarged(p) && p.active !== false && !p.oneTime && !p.coverOnly && sessOf(p.id).some(s => s.date >= addDays(today(), -45));
const FLAGS = {
  down: { t: "Scores dropped", c: "r", i: "▼" },
  pain: { t: "Pain went up", c: "r", i: "▲" },
  regress: { t: "Regression marked", c: "r", i: "!" },
  gap: { t: "Not seen recently", c: "a", i: "◷" },
  attend: { t: "Low attendance", c: "a", i: "◔" },
  flat: { t: "No change for 3 weeks", c: "a", i: "→" },
  noscore: { t: "No scores this month", c: "b", i: "?" },
  safety: { t: "Safety events", c: "r", i: "⚠" },
  notclear: { t: "Often not cleared to exercise", c: "a", i: "⛔" },
  stuck: { t: "Same level for 4 weeks", c: "a", i: "→" },
  retest: { t: "Re-test overdue", c: "b", i: "🔁" },
  ready: { t: "Ready for a discharge review", c: "g", i: "✓" },
  first: { t: "First-time moment", c: "g", i: "★" }
};
const SEV = { r: 3, a: 2, b: 1, g: 0 };
const sevOf = f => Math.max(-1, ...f.map(x => SEV[FLAGS[x.k].c]));
function flagsOf(p, withReviewed = false) {
  const id = p.id, ss = sessOf(id), now = today(), pr = ss.filter(s => s.attendance === "Present"), out = [];
  if (!pr.length || isDischarged(p)) return out;
  const win = (a, b) => pr.filter(s => s.date >= addDays(now, -b) && s.date <= addDays(now, -a));
  const sc = l => avg(l.map(s => dayScore(id, s)).filter(v => v !== null));
  const rec = win(0, 13), bef = win(14, 34), r = sc(rec), b = sc(bef);
  if (r !== null && b !== null && r - b <= -8) out.push({ k: "down", d: `Average score ${Math.round(b)}% → ${Math.round(r)}% over the last 2 weeks` });
  const pv = l => avg(l.filter(s => has(s.pain)).map(s => Number(s.pain)));
  const rp = pv(rec), bp = pv(bef);
  if (rp !== null && bp !== null && rp - bp >= 2) out.push({ k: "pain", d: `Pain ${round(bp, 1)} → ${round(rp, 1)} out of 10` });
  const rg = ss.filter(s => s.status === "Regression" && s.date >= addDays(now, -13)).pop();
  if (rg) out.push({ k: "regress", d: `Marked on ${dayName(rg.date)} ${niceS(rg.date)}${rg.therapist ? " by " + rg.therapist : ""}` });
  const RX = window.MPR;
  if (RX) {
    const ev = pr.filter(s => s.date >= addDays(now, -13)).flatMap(s => RX.events(s).map(e => ({ d: s.date, e })));
    const serious = /fall|seizure|desat|storm|spike|line or tube|hurt|bleeding|fever|breathing difficulty|choking|ran off/i;
    if (ev.length >= 2 || ev.some(x => serious.test(x.e) && x.d >= addDays(now, -6))) out.push({ k: "safety", d: ev.slice(-3).map(x => `${x.e} (${niceS(x.d)})`).join(", ") });
    const nc = pr.filter(s => s.date >= addDays(now, -13) && s.w?.clear === "Not today");
    if (nc.length >= 2) out.push({ k: "notclear", d: `${nc.length} sessions in 2 weeks${[...new Set(nc.flatMap(s => s.w.why || []))].length ? ": " + [...new Set(nc.flatMap(s => s.w.why || []))].join(", ") : ""}` });
    const lad = RX.prof(p).lad;
    if (lad && (p.goalType || "restore") === "restore") {
      const lv = pr.filter(s => s.w && has(s.w.lad) && s.date >= addDays(now, -34)), a = lv.filter(s => s.date >= addDays(now, -13)).map(s => Number(s.w.lad)), b = lv.filter(s => s.date < addDays(now, -13)).map(s => Number(s.w.lad));
      if (a.length >= 2 && b.length >= 2) { const ba = lad.inv ? Math.min(...a) : Math.max(...a), bb = lad.inv ? Math.min(...b) : Math.max(...b); if (lad.inv ? ba >= bb : ba <= bb) out.push({ k: "stuck", d: `${lad.name}: ${RX.ladLabel(RX.prof(p), ba)}` }); }
    }
    const rt = RX.retestDue(p, ss, now); if (rt?.due && rt.days >= rt.every + 7) out.push({ k: "retest", d: `${rt.what} · ${rt.days} days since ${rt.last ? "the last re-test" : "the start"}` });
    const f7 = pr.filter(s => s.date >= addDays(now, -6)).flatMap(s => RX.firsts(s).map(f => `${f} (${niceS(s.date)})`));
    if (f7.length) out.push({ k: "first", d: f7.join(", ") });
  }
  const last = pr[pr.length - 1].date, gap = daysBetween(last, now);
  if (gap > 10 && gap <= 45) out.push({ k: "gap", d: `Last session ${dayName(last)} ${niceS(last)}, ${gap} days ago` });
  const m28 = ss.filter(s => s.date >= addDays(now, -27)), n28 = m28.filter(s => s.attendance === "Present").length;
  if (m28.length >= 4 && n28 / m28.length < 0.6) out.push({ k: "attend", d: `${Math.round(n28 * 100 / m28.length)}% attended in 4 weeks (${m28.length - n28} missed)` });
  const cur = monday(now), wk = [1, 2, 3].map(i => { const w = addDays(cur, -7 * i); return sc(pr.filter(s => s.date >= w && s.date <= addDays(w, 6))); });
  if (wk.every(v => v !== null) && daysBetween(pr[0].date, now) >= 28 && Math.max(...wk) - Math.min(...wk) < 3 && wk[0] < 85) out.push({ k: "flat", d: `About ${Math.round(wk[0])}% for 3 weeks` });
  const p28 = pr.filter(s => s.date >= addDays(now, -27));
  if (p28.length >= 3 && !p28.some(hasScores) && measOf(id).length) out.push({ k: "noscore", d: `${plural(p28.length, "session")} in 4 weeks without outcome scores` });
  const lastSc = [...pr].reverse().find(hasScores), lv = lastSc ? dayScore(id, lastSc) : null;
  if (lv !== null && lv >= 85 && lastSc.date >= addDays(now, -21)) out.push({ k: "ready", d: `Latest score ${Math.round(lv)}%: consider a discharge review` });
  return withReviewed ? out : out.filter(f => !((store.get("rev/" + id + "_" + f.k)?.until || "") >= now));
}
function flagList(clinic = "") {
  return pats().filter(p => inCare(p) && (!clinic || p.clinic === clinic)).map(p => ({ p, f: flagsOf(p) })).filter(x => x.f.length)
    .sort((a, b) => sevOf(b.f) - sevOf(a.f) || b.f.length - a.f.length || dn(a.p).localeCompare(dn(b.p)));
}
const flagChips = f => `<ul class="fl">${f.map(x => `<li class="fchip ${FLAGS[x.k].c}"><span class="fi" aria-hidden="true">${FLAGS[x.k].i}</span><b>${esc(FLAGS[x.k].t)}</b><span>${esc(x.d)}</span></li>`).join("")}</ul>`;

/* ---------- records check: what Indian physiotherapy standards ask a centre to keep ----------
   CEA standard for physiotherapy centres: register every patient; at each visit the working diagnosis
   from the referring doctor, history and examination, a plan of care with exercises and modalities,
   the physiotherapist's signature and date; the treating doctor's review after three weeks for continued care.
   NABH: initial assessment, regular reassessment, a discharge summary for every patient. */
const DOC_ITEMS = [
  ["consent", "Consent", "phone", "Patient or guardian consent ticked on the phone, or a paper form on file"],
  ["dx", "Diagnosis", "phone", "Working diagnosis written"],
  ["ref", "Referring doctor", "here", "Doctor's referral noted, or marked self-referred"],
  ["assess", "First assessment", "phone", "Baseline scores or a standard assessment"],
  ["goals", "Goals", "phone", "At least one treatment goal"],
  ["plan", "Care plan", "phone", "Therapy and exercises recorded in sessions"],
  ["scores", "Scores this month", "phone", "Outcome scores in the last 4 weeks"],
  ["weekly", "Weekly reports", "phone", "A weekly report for every week with sessions"],
  ["review", "Doctor's review", "here", "Treating doctor's review in the last 3 weeks"],
  ["dsum", "Discharge summary", "here", "Discharge summary printed or saved"]
];
function docCheck(p) {
  const id = p.id, I = idx(), all = sessOf(id), pr = all.filter(s => s.attendance === "Present"), now = today(), d28 = addDays(now, -27);
  const first = all[0]?.date || p.startDate || "", recent = pr.filter(s => s.date >= d28), live = !isDischarged(p) && recent.length > 0;
  const own = (I.own.get(id) || []).filter(s => s.attendance === "Present" && s.date >= d28), cur = monday(now);
  const wks = [...new Set(own.map(s => monday(s.date)))].filter(w => w < cur);
  const revs = (p.docRev || []).filter(Boolean).sort(), lastRev = revs[revs.length - 1] || "";
  const ok = {
    consent: !!(p.consent || p.paperConsent),
    dx: !!String(p.diagnosis || "").trim(),
    ref: !!(String(p.refDoc || "").trim() || p.selfRef),
    assess: pr.some(hasScores) || (store.get("asm/" + id) || []).length > 0,
    goals: [p.goal1, p.goal2, p.goal3].some(g => String(g || "").trim()),
    plan: pr.some(s => Object.values(s.acts || {}).some(Boolean) || (s.exercises || []).some(x => x.name)),
    scores: live ? recent.some(hasScores) : null,
    weekly: live && wks.length ? wks.every(w => I.rcv.get(id)?.[w]) : null,
    review: !live || p.selfRef || !first || daysBetween(first, now) < 21 ? null : !!lastRev && daysBetween(lastRev, now) <= 21,
    dsum: isDischarged(p) ? !!p.dsAt : null
  };
  const items = DOC_ITEMS.map(([k, t, who, d]) => ({ k, t, who, d, ok: ok[k] })), app = items.filter(x => x.ok !== null);
  return { items, pct: app.length ? Math.round(app.filter(x => x.ok).length * 100 / app.length) : null, miss: app.filter(x => !x.ok), lastRev, revs };
}
const docScope = (c = "") => pats().filter(p => !p.coverOnly && (inCare(p) || (isDischarged(p) && (p.dischargeDate || "") >= addDays(today(), -60))) && (!c || p.clinic === c));
const pctChip = v => v === null || v === undefined ? `<span class="chip">—</span>` : `<span class="chip ${v >= 90 ? "g" : v >= 70 ? "a" : "r"}">${v}% complete</span>`;

/* ---------- leave: from the phones (attendance) and the leave you note here ---------- */
function leaveDays(from, to) {
  const out = new Map();
  idx().att.forEach(a => { if (!a.leave || a.date < from || a.date > to) return; out.set(a.date + "|" + a.slug, { date: a.date, slug: a.slug, name: a.name, kind: a.leave, by: a.coverBy || "", note: a.note || "", src: "phone", clinic: a.clinic || "" }); });
  store.all("lvn").forEach(n => {
    if (n.date < from || n.date > to) return;
    const k = n.date + "|" + n.slug, o = out.get(k);
    if (o) { o.src = "both"; o.by ||= n.by || ""; o.note ||= n.note || ""; } else out.set(k, { date: n.date, slug: n.slug, name: n.name, kind: n.kind, by: n.by || "", note: n.note || "", src: "note" });
  });
  return [...out.values()].sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}
const clinicsOfT = sl => therList().find(t => t.slug === sl)?.clinics || store.get("thr/" + sl)?.clinics || [];
/* how far apart two codes are, reading O as 0 and I or l as 1 (common typing slips) */
const codeGap = (x, y) => { const a = slug(x).replace(/o/g, "0").replace(/[il]/g, "1"), b = slug(y).replace(/o/g, "0").replace(/[il]/g, "1"); const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } } return d[b.length]; };
const looseCovers = () => { const I = idx(); return store.all("pat").filter(c => c.coverOnly && !I.link.has(c.id) && c.linkTo !== "none"); };
/* checks so that no session is lost when someone is on leave */
function coverChecks(from, to) {
  const now = today(), I = idx(), out = [], L = leaveDays(addDays(from, -7), addDays(to, 7)), loose = looseCovers();
  leaveDays(from, to).filter(l => l.kind === "full" && l.date <= now).forEach(l => {
    const regs = pats().filter(p => !p.coverOnly && !isDischarged(p) && p.active !== false && therapistsOf(p).some(t => sameName(t, l.name))
      && sessOf(p.id).filter(s => s.attendance === "Present" && s.date < l.date && s.date >= addDays(l.date, -21)).length >= 2);
    if (!regs.length) return;
    const missing = regs.filter(p => !sessOf(p.id).some(s => s.date === l.date) && !loose.some(c => slug(c.name) === slug(p.name) && (I.own.get(c.id) || []).some(s => s.date === l.date)));
    out.push({ key: `lv|${l.date}|${l.slug}`, kind: "leave", date: l.date, l, regs, missing, wait: addDays(monday(l.date), 6) >= now, ok: !missing.length });
  });
  const g = {};
  I.own.forEach((list, pid) => list.forEach(s => {
    if (!s.cover || s.date < from || s.date > to || L.some(l => l.date === s.date && sameName(l.name, s.cover))) return;
    const k = `cv|${s.date}|${slug(s.therapist)}|${nameToks(s.cover).join("-")}`;
    (g[k] ||= { key: k, kind: "noleave", date: s.date, by: s.therapist || "", for: s.cover, pids: new Set() }).pids.add(pid);
  }));
  out.push(...Object.values(g));
  store.all("lvn").filter(n => n.date >= from && n.date <= to && n.kind === "full").forEach(n => {
    const a = I.att.find(x => x.date === n.date && x.slug === n.slug && x.inAt && !x.leave);
    if (a) out.push({ key: `mm|${n.date}|${n.slug}`, kind: "mismatch", date: n.date, n, a });
  });
  return out.map(x => ({ ...x, done: !!x.ok || !!store.get("chk/" + x.key) })).sort((a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind));
}
const openChecks = () => { const w = monday(today()); return coverChecks(addDays(w, -21), addDays(w, 6)).filter(x => !x.done).length + looseCovers().length; };

/* ---------- charts: one axis, thin marks, solid hairline grid, hover and keyboard tooltips, a table view for each ---------- */
const nf = n => Number(n || 0).toLocaleString("en-IN");
const clamp = v => Math.max(0, Math.min(100, Number(v) || 0));
const niceMax = v => { if (v <= 5) return 5; const p = 10 ** Math.floor(Math.log10(v)), m = v / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; };
const topRound = (x, y, w, h, r) => { r = Math.min(r, w / 2, h); return `M${x.toFixed(1)},${(y + h).toFixed(1)}V${(y + r).toFixed(1)}Q${x.toFixed(1)},${y.toFixed(1)} ${(x + r).toFixed(1)},${y.toFixed(1)}H${(x + w - r).toFixed(1)}Q${(x + w).toFixed(1)},${y.toFixed(1)} ${(x + w).toFixed(1)},${(y + r).toFixed(1)}V${(y + h).toFixed(1)}Z`; };
/* columns: rows [{ l: axis label, t: tooltip label, v }] */
function colViz(rows, { title, unit = "", h = 196 }) {
  const W = 560, L = 36, R = 12, T = 20, B = 26, iw = W - L - R, ih = h - T - B, n = rows.length, max = niceMax(Math.max(1, ...rows.map(r => r.v || 0)));
  const step = iw / n, bw = Math.min(24, step * .58), y = v => T + ih - v / max * ih, every = Math.ceil(n / 6);
  let g = "";
  [0, max / 2, max].forEach(v => { g += `<line class="gl" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="tk" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${nf(round(v, 1))}</text>`; });
  rows.forEach((r, i) => {
    const x = L + step * i + (step - bw) / 2, v = r.v || 0, top = y(v);
    g += `<g class="mk" tabindex="0" data-tv="${esc(nf(v) + unit)}" data-tl="${esc(r.t || r.l)}"><rect class="hit" x="${(L + step * i).toFixed(1)}" y="${T}" width="${step.toFixed(1)}" height="${ih}"/>${v > 0 ? `<path class="bar" d="${topRound(x, top, bw, T + ih - top, 4)}"/>` : ""}</g>`;
    if (i === n - 1 || (i % every === 0 && n - 1 - i > every / 2)) g += `<text class="tk" x="${(x + bw / 2).toFixed(1)}" y="${h - 8}" text-anchor="middle">${esc(r.l)}</text>`;
  });
  if (n) { const lv = rows[n - 1].v || 0; g += `<text class="vl" x="${(L + step * (n - .5)).toFixed(1)}" y="${(y(lv) - 7).toFixed(1)}" text-anchor="middle">${nf(lv)}${esc(unit)}</text>`; }
  g += `<line class="ax" x1="${L}" x2="${W - R}" y1="${T + ih}" y2="${T + ih}"/>`;
  return `<svg class="viz" viewBox="0 0 ${W} ${h}" role="img" aria-label="${esc(title)}">${g}</svg>`;
}
/* one line with a crosshair: rows [{ l, t, v|null }] */
function lineViz(rows, { title, max = 100, unit = "%", h = 196 }) {
  const W = 560, L = 36, R = 40, T = 20, B = 26, iw = W - L - R, ih = h - T - B, n = rows.length, every = Math.ceil(n / 6);
  const x = i => L + (n <= 1 ? iw / 2 : i * iw / (n - 1)), y = v => T + ih - Math.max(0, Math.min(max, v)) / max * ih;
  let g = "", d = "", pen = false;
  [0, max / 2, max].forEach(v => { g += `<line class="gl" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="tk" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${round(v)}${esc(unit)}</text>`; });
  rows.forEach((r, i) => { if (r.v === null || r.v === undefined) { pen = false; return; } d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(r.v).toFixed(1)}`; pen = true; });
  g += `<line class="ax" x1="${L}" x2="${W - R}" y1="${T + ih}" y2="${T + ih}"/>`;
  rows.forEach((r, i) => { if (i === n - 1 || (i % every === 0 && n - 1 - i > every / 2)) g += `<text class="tk" x="${x(i).toFixed(1)}" y="${h - 8}" text-anchor="middle">${esc(r.l)}</text>`; });
  const bw = n > 1 ? iw / (n - 1) : iw;
  rows.forEach((r, i) => { g += `<g class="band" tabindex="0" data-tv="${esc(r.v === null || r.v === undefined ? "No sessions" : round(r.v) + unit)}" data-tl="${esc(r.t || r.l)}"><rect class="hit" x="${(x(i) - bw / 2).toFixed(1)}" y="${T}" width="${bw.toFixed(1)}" height="${ih}"/><line class="xh" x1="${x(i).toFixed(1)}" x2="${x(i).toFixed(1)}" y1="${T}" y2="${T + ih}"/></g>`; });
  g += `<path class="ln" d="${d}"/>`;
  rows.forEach((r, i) => { if (r.v !== null && r.v !== undefined) g += `<circle class="dt" cx="${x(i).toFixed(1)}" cy="${y(r.v).toFixed(1)}" r="4"/>`; });
  const li = rows.map((r, i) => r.v === null || r.v === undefined ? -1 : i).filter(i => i >= 0).pop();
  if (li !== undefined) g += `<text class="vl" x="${(x(li) + 8).toFixed(1)}" y="${(y(rows[li].v) + 4).toFixed(1)}">${round(rows[li].v)}${esc(unit)}</text>`;
  return `<svg class="viz" viewBox="0 0 ${W} ${h}" role="img" aria-label="${esc(title)}">${g}</svg>`;
}
/* one whole split into parts (tall segmented bar), status colours with icon and label */
function segViz(parts, title) {
  const tot = parts.reduce((t, p) => t + p.v, 0);
  if (!tot) return `<p class="muted">No patients with sessions in these 4 weeks.</p>`;
  return `<div class="seg" role="img" aria-label="${esc(title + ": " + parts.map(p => `${p.l} ${p.v}`).join(", "))}">${parts.filter(p => p.v).map(p => `<span class="sb ${p.k}" style="flex:${p.v}" tabindex="0" data-tv="${esc(`${p.v} (${Math.round(p.v * 100 / tot)}%)`)}" data-tl="${esc(p.l)}"><em>${p.v}</em></span>`).join("")}</div>
  <ul class="lg">${parts.map(p => `<li><i class="sw ${p.k}" aria-hidden="true">${p.i}</i>${esc(p.l)}</li>`).join("")}</ul>`;
}
/* ranked horizontal bars, one hue */
function hbarViz(rows, title, unit = "") {
  if (!rows.length) return `<p class="muted">No sessions in these 4 weeks.</p>`;
  const max = Math.max(1, ...rows.map(r => r.v));
  return `<div class="hb" role="img" aria-label="${esc(title)}">${rows.map(r => `<div class="hr" tabindex="0" data-tv="${esc(nf(r.v) + unit)}" data-tl="${esc(r.l)}"><span class="hl">${esc(r.l)}</span><span class="ht"><i style="width:${(r.v / max * 100).toFixed(1)}%"></i><b>${nf(r.v)}</b></span></div>`).join("")}</div>`;
}
const tview = (id, head, rows) => `<button type="button" class="btn sm ghost tvb" data-act="tbl" aria-expanded="false" aria-controls="${id}">Show as table</button><div class="tv" id="${id}" hidden><table class="t"><thead><tr>${head.map(h => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td${i ? ' class="n"' : ""}>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;

/* the front page: how clinical care is going */
function pulse(clinic, endW) {
  const weeks = Array.from({ length: 12 }, (_, i) => addDays(endW, -7 * (11 - i))), wk = Object.fromEntries(weeks.map(w => [w, { w, pres: 0, mark: 0 }]));
  const okP = id => { const p = P(id); return !!p && (!clinic || p.clinic === clinic); };
  const end = addDays(endW, 6), from = addDays(end, -27), byField = {};
  idx().own.forEach((list, pid) => { if (!okP(pid)) return; const p = P(pid); list.forEach(s => {
    const o = wk[monday(s.date)]; if (o) { o.mark++; if (s.attendance === "Present") o.pres++; }
    if (s.attendance === "Present" && s.date >= from && s.date <= end) { const k = fieldName(s.field || p.field) || "Other"; byField[k] = (byField[k] || 0) + 1; }
  }); });
  const tr = { Improving: 0, Stable: 0, "Needs attention": 0, none: 0 };
  pats().filter(p => !isDischarged(p) && !p.coverOnly && (!clinic || p.clinic === clinic) && sessOf(p.id).some(s => s.date >= from && s.date <= end)).forEach(p => { const o = stats(p.id, from, end).overall; if (o in tr) tr[o]++; else tr.none++; });
  return { weeks: weeks.map(w => wk[w]), tr, from, end, byField: Object.entries(byField).sort((a, b) => b[1] - a[1]) };
}
function pulseHTML(w) {
  const d = pulse(desk.clinic, w);
  if (!d.weeks.some(x => x.mark)) return "";
  const lab = x => niceS(x.w), tl = x => "Week of " + weekLabel(x.w);
  const ses = d.weeks.map(x => ({ l: lab(x), t: tl(x), v: x.pres })), att = d.weeks.map(x => ({ l: lab(x), t: tl(x), v: x.mark ? x.pres * 100 / x.mark : null }));
  const parts = [{ k: "good", l: "Improving", v: d.tr.Improving, i: "✓" }, { k: "warn", l: "Stable", v: d.tr.Stable, i: "–" }, { k: "crit", l: "Needs attention", v: d.tr["Needs attention"], i: "!" }, { k: "none", l: "No scores yet", v: d.tr.none, i: "○" }];
  const four = `${niceS(d.from)} – ${nice(d.end)}`;
  return `<section class="pulse" aria-labelledby="pulseH"><div class="row between"><div><h2 id="pulseH">How clinical care is going</h2><p class="muted small">${esc(desk.clinic ? short(desk.clinic) : "All clinics")} · 12 weeks to ${esc(weekLabel(w))}</p></div><a href="#clinical">Clinical review →</a></div>
  <div class="pgrid">
    <figure class="card vc"><figcaption><b>Sessions each week</b><span>Sessions where the patient came</span></figcaption>${colViz(ses, { title: "Sessions each week" })}${tview("tvSes", ["Week", "Sessions"], d.weeks.map(x => [weekLabel(x.w), nf(x.pres)]))}</figure>
    <figure class="card vc"><figcaption><b>Attendance each week</b><span>Came, out of all sessions marked</span></figcaption>${lineViz(att, { title: "Attendance each week" })}${tview("tvAtt", ["Week", "Attendance", "Came", "Marked"], d.weeks.map(x => [weekLabel(x.w), x.mark ? Math.round(x.pres * 100 / x.mark) + "%" : "—", nf(x.pres), nf(x.mark)]))}</figure>
    <figure class="card vc"><figcaption><b>Patients by progress</b><span>Scores and the therapist's progress marks, ${esc(four)}</span></figcaption>${segViz(parts, "Patients by progress")}${tview("tvPro", ["Progress", "Patients"], parts.map(p => [p.l, nf(p.v)]))}</figure>
    <figure class="card vc"><figcaption><b>Sessions by therapy</b><span>${esc(four)}</span></figcaption>${hbarViz(d.byField.map(([l, v]) => ({ l, v })), "Sessions by therapy")}${tview("tvFld", ["Therapy", "Sessions"], d.byField.map(([l, v]) => [l, nf(v)]))}</figure>
  </div></section>`;
}
/* today's jobs: one list in plain words, for an admin who is not a computer person */
function jobsHTML(w, wait) {
  const c = desk.clinic, fl = flagList(c).length, ch = openChecks();
  const rev = docScope(c).filter(p => docCheck(p).items.find(i => i.k === "review").ok === false).length;
  const dis = pats().filter(p => isDischarged(p) && !p.dsAt && (!c || p.clinic === c)).length;
  const lb = lastBackup(), stale = !lb || Date.now() - new Date(lb) > 7 * 864e5;
  const dd = parse(today()).getDate(), mm = dd <= 5 ? ym(addDays(today(), -10)) : ym(today());
  const J = [
    [wait ? `${plural(wait, "weekly report")} still to come` : "Weekly reports are in", `Week of ${weekLabel(w)}`, wait, `<button class="btn sm" data-act="homeFiles">Import PDFs</button>`],
    [fl ? `${plural(fl, "patient")} to look at` : "No patient needs a look", "Scores, pain, attendance and gaps", fl, `<a class="btn sm" href="#clinical">Open</a>`],
    [ch ? `${plural(ch, "leave check")} to finish` : "Leave and cover checked", "No session missed during leave", ch, `<a class="btn sm" href="#leave">Open</a>`],
    [rev ? `${plural(rev, "doctor's review", "doctor's reviews")} due` : "Doctor's reviews up to date", "Every 3 weeks of continued care", rev, `<a class="btn sm" href="#clinical/records">Open</a>`],
    ...(dis ? [[`${plural(dis, "discharge summary", "discharge summaries")} to give`, "Patients you marked discharged", dis, `<button class="btn sm" data-act="rtype" data-t="discharge">Make</button>`]] : []),
    ...(dd >= 26 || dd <= 5 ? [[`Monthly reports for ${monthName(mm)}`, "One report per patient", 1, `<button class="btn sm" data-act="quickMonthly" data-m="${mm}">Make</button>`]] : []),
    ...(ibxOn() ? (() => { const X = ibxCfg(), np = Object.keys(X.pending || {}).length; return [...(X.err ? [["Inbox check failed", X.err.slice(0, 90), 1, `<a class="btn sm" href="#inbox">Open</a>`]] : []), ...(np ? [[`Approve ${plural(np, "clinic admin laptop")}`, "Waiting on the Inbox page", 1, `<a class="btn sm" href="#inbox">Open</a>`]] : [])]; })() : []),
    ...(brainOn() ? (() => { const bL = brainCfg().last, bE = brainCfg().err, old = !bL || Date.now() - new Date(bL.at) > 7 * 864e5; return [[bE ? "Brain update failed" : old ? "Update the brain" : "Brain is up to date", bE ? "Open Brain to see why" : bL ? "Last update " + nice(bL.at.slice(0, 10)) : "Not updated yet", bE || old ? 1 : 0, `<a class="btn sm" href="#brain">Open</a>`]]; })() : []),
    [stale ? "Back up this laptop" : "Backed up this week", lb ? "Last backup " + nice(lb.slice(0, 10)) : "No backup yet", stale ? 1 : 0, `<button class="btn sm" data-act="backup" data-pdf="1">Back up now</button>`]
  ];
  const todo = J.filter(j => j[2]).length, away = leaveDays(today(), today()).filter(l => !c || clinicsOfT(l.slug).includes(c));
  return `<section class="jobs card" aria-labelledby="jobsH"><div class="row between"><h2 id="jobsH">Today's jobs</h2><span class="chip ${todo ? "a" : "g"}">${todo ? plural(todo, "job") + " to do" : "All done"}</span></div>
  ${away.length ? `<p class="away"><span aria-hidden="true">🌴</span><span>On leave today: ${away.map(l => `<b>${esc(l.name)}</b>${l.kind === "half" ? " (half day)" : ""}${l.by ? ` · compensated by ${esc(l.by)}` : " · <b>no one named to compensate</b>"}`).join("; ")}</span><a href="#leave">Leave &amp; cover →</a></p>` : ""}
  <ol>${J.map(([t, s, n, b]) => `<li class="${n ? "todo" : "done"}"><span class="jn" aria-hidden="true">${n ? (n > 99 ? "99+" : n) : "✓"}</span><div><b>${esc(t)}</b><small>${esc(s)}</small></div>${n ? b : ""}</li>`).join("")}</ol></section>`;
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
  [r.name.toLowerCase(),...r.wait.map(pHay),...r.got.map(pHay)].some(x=>String(x||"").toLowerCase().includes(q)));
 const patient=p=>`<a href="#patient/${encodeURIComponent(p.id)}">${esc(dn(p))}</a>`;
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
  $$(".seg .sb").forEach(b=>{const em=b.querySelector("em");if(em&&em.scrollWidth+14>b.clientWidth)b.classList.add("nolab")});
 };
 return `<div class="deskTop"><div><span class="eyebrow">OPERATIONS　 /　 ${esc(admin().name)}</span><h1>Weekly overview</h1></div>
 <div class="row"><select id="scope" aria-label="Clinic">${opt("","All clinics",desk.clinic)}${clinics.map(c=>opt(c,c,desk.clinic)).join("")}</select>
 <button class="btn primary" data-act="homeFiles">${ico("upload")}Import PDFs</button><input id="homeFiles" type="file" class="sr" tabindex="-1" aria-label="Weekly PDF files" accept=".pdf,application/pdf" multiple></div></div>
 <div class="period"><select id="wkSel" aria-label="Reporting week" data-ui="week">${weeks.map(d=>opt(d,weekLabel(d),w)).join("")}</select>
 <button id="currentWeek" class="btn sm" ${current===w?"disabled":""}>This week</button>
 <a href="#settings" class="backup ${stale?"stale":""}">${ico("shield")}${lb?"Last backup · "+esc(nice(lb.slice(0,10))):"No backup yet"} →</a></div>
 ${folderBanner()}
 ${!all.length?`<div class="welcome"><div><span class="eyebrow">GET STARTED</span><h2>Bring in your first weekly reports</h2><p>Save the therapists’ REPORTS PDFs from WhatsApp. Drop them anywhere here or select multiple files.</p></div><a class="btn" href="#import">Import guide →</a></div>`:jobsHTML(w,wait)}
 <div class="indicators">
 <div class="metric heroMetric"><div class="meter" style="--pct:${pct}%"><span>${total?pct+"%":"–"}</span></div><div><small>Weekly coverage</small><b>${got} of ${total}</b></div></div>
 ${[["Received",got,ncov?"patient reports · "+plural(ncov,"compensated report"):"patient reports"],["Pending",wait,"estimated from activity"],["Therapists",board.length,done+" complete"]].map(([label,value,note])=>`<div class="metric"><small>${label}</small><b>${value}</b><span>${note}</span></div>`).join("")}</div>
 ${pulseHTML(w)}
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
  VIEW.after = () => { const input = $("#files"); input.onchange = () => { if (input.files.length) doImport([...input.files]); input.value = ""; }; };
  const sc = store.get("set/scan") || {}, F = FOLDER.h, needOk = F && FOLDER.perm && FOLDER.perm !== "granted";
  const fold = !FOLDER.ok ? `<p class="muted">To read a folder by itself, open REPORTS Admin in Google Chrome or Microsoft Edge on this laptop. Choosing files below works everywhere.</p>`
    : F ? `<p>Reading the folder <b>📁 ${esc(F.name)}</b>${sc.at ? ` · last checked ${esc(nice(sc.at.slice(0, 10)))} ${esc(hm(sc.at))}` : ""}${sc.n ? ` · ${plural(sc.n, "PDF")} added from it` : ""}.</p>
      ${needOk ? `<p class="tip">After the laptop restarts, Chrome asks once more before REPORTS Admin can read the folder. Press <b>Allow and check</b>.</p>` : ""}
      <div class="row"><button class="btn primary" data-act="scanNow">${needOk ? "Allow and check" : "Check the folder now"}</button><button class="btn ghost" data-act="pickFolder">Choose another folder</button><button class="btn ghost" data-act="stopFolder">Stop reading the folder</button></div>`
    : `<ol class="fsteps"><li>Make one folder for the weekly PDFs, for example <b>Documents › REPORTS PDFs</b>.</li><li>In WhatsApp on this laptop, save each REPORTS PDF into that folder.</li><li>Press the button and choose that folder. REPORTS Admin then adds new PDFs by itself when you open it, and every few minutes while it is open.</li></ol><p><button class="btn primary" data-act="pickFolder">📁 Choose the PDF folder</button></p>`;
  return `<div class="head"><div><span class="eyebrow">IMPORT</span><h1>Import PDFs</h1><p class="lead">Nothing is typed by hand. Each weekly PDF from a therapist carries that week's records inside it.</p></div></div>
  ${folderBanner()}
  <ol class="isteps" aria-label="How the weekly PDFs arrive">
    <li><span aria-hidden="true">1</span><div><b>Therapists send</b><small>On Saturday each therapist taps Weekly reports → Prepare for admin → Share, and sends the PDF on WhatsApp.</small></div></li>
    <li><span aria-hidden="true">2</span><div><b>You save the PDFs</b><small>Open WhatsApp on this laptop and download each PDF.</small></div></li>
    <li><span aria-hidden="true">3</span><div><b>Add them here</b><small>Drop the PDFs below, or press Choose PDF files. The same PDF is never added twice.</small></div></li>
  </ol>
  <div class="drop" id="drop">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h9l5 5v15H6zM14 2v6h6M12 11v6m0 0l-3-3m3 3l3-3"/></svg>
    <h2>Drop weekly PDFs here</h2><p class="muted">Many files at once is fine.</p>
    <p><button type="button" class="btn primary big" data-act="pickFiles">Choose PDF files</button><input type="file" id="files" accept="application/pdf,.pdf" multiple class="sr" tabindex="-1" aria-hidden="true"></p>
  </div>
  <div class="res" id="impRes" aria-live="polite">${impResults()}</div>
  <section class="card fold"><h2>Read a folder by itself <span class="chip b">Optional</span></h2>${fold}</section>
  <div class="card"><h2>Compensated reports</h2><p>A therapist who saw a colleague's patients during leave also sends a <b>compensated report</b>. Add it the same way: its sessions join the colleague's patient records. Then open <a href="#leave">Leave &amp; cover</a> to see that no session was missed.</p></div>`;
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
  if (ok) scheduleBrain();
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
    && (!q || pHay(p).includes(q)))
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
  ${rows.map(({ p, n, last, trend }) => `<tr><td><a class="rowlink" href="#patient/${encodeURIComponent(p.id)}">${esc(dn(p))}</a><small>${esc([pSub(p), p.caseId && "Case " + p.caseId, [p.age && p.age + " y", p.sex].filter(Boolean).join(" · ")].filter(Boolean).join(" · "))}</small></td><td>${esc(fieldName(p.field))}</td><td>${esc(short(p.clinic))}</td><td>${esc(therapistsOf(p).join(", "))}${p.coverOnly ? `<small>Seen while compensating for ${esc(coverForOf(p))}</small>` : ""}</td><td class="n">${n}</td><td>${esc(niceS(last))}</td><td>${trendChip(trend)}</td><td>${statusChip(p)}</td></tr>`).join("")}</tbody></table></div>`;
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
  const cvNote = p.coverOnly ? `<div class="card cvn"><p><span aria-hidden="true">🤝</span> ${esc(dn(p))} was seen by ${esc([...new Set(all.map(s => s.therapist).filter(Boolean))].join(", ") || "a colleague")} while compensating for <b>${esc(coverForOf(p))}</b>. ${main0 ? `These sessions are part of the <a href="#patient/${encodeURIComponent(main0)}">main record</a>.` : `When ${esc(coverForOf(p))}'s own weekly PDF for this patient arrives, these sessions join that record. <a href="#leave">Join it now on Leave &amp; cover →</a>`}</p></div>`
    : cvS.length ? `<div class="card cvn"><p><span aria-hidden="true">🤝</span> Includes ${plural(cvS.length, "session")} given by ${esc([...new Set(cvS.map(s => s.therapist))].join(", "))} while compensating for ${esc([...new Set(cvS.map(s => s.cover))].join(", "))}.</p></div>` : "";
  const allChange = avg(st.meas.filter(m => m.sc !== "mas" && m.base && m.lastEver).map(m => m.lastEver.v - m.base.v));
  const fl = flagsOf(p), dc = docCheck(p), code = codeOf(p);
  const codeLine = code ? `<p class="pcode">Patient code <b>${esc(code)}</b>${p.caseId ? ` · Case ${esc(p.caseId)}` : ""}${realOf(p) ? "" : ` · <a href="#pnCard" data-act="focusName">Add the name (only on this laptop)</a>`}</p>` : "";
  const flagCard = fl.length ? `<section class="card flagc"><div class="row between"><h2>Needs a look</h2><button class="btn sm" data-act="revFlags" data-id="${esc(id)}">Mark reviewed</button></div>${flagChips(fl)}</section>` : "";
  const loCard = `<section class="card lo" id="pnCard"><h2>Name and referral <small>only on this laptop</small></h2>
    <div class="grid g2" style="margin-top:8px">
      <div class="f"><label for="pnReal">Patient's name</label><input id="pnReal" value="${esc(realOf(p))}" autocomplete="off" placeholder="Full name"><small class="hint">Reports print this name above the code. Leave it empty to write the name by hand on the printout.</small></div>
      <div class="f"><label for="pnRef">Referring doctor</label><input id="pnRef" value="${esc(p.refDoc || "")}" autocomplete="off" placeholder="Doctor's name and hospital"${p.selfRef ? " disabled" : ""}><label class="ck"><input type="checkbox" id="pnSelf"${p.selfRef ? " checked" : ""}> Self-referred (no doctor's referral)</label></div>
    </div>
    <label class="ck"><input type="checkbox" id="pnCons"${p.paperConsent ? " checked" : ""}> Consent form signed on paper and kept at the clinic</label>
    <div class="revs"><b>Doctor's reviews</b><small class="hint">For continued physiotherapy the treating doctor reviews the patient every 3 weeks. Add each review date.</small>
      ${dc.revs.length ? `<ul>${[...dc.revs].reverse().map(d => `<li>${esc(dayName(d))} ${esc(nice(d))} <button class="btn sm ghost" data-act="delRev" data-id="${esc(id)}" data-d="${esc(d)}" aria-label="Remove the review of ${esc(nice(d))}">Remove</button></li>`).join("")}</ul>` : ""}
      <div class="row"><label for="pnRevD" class="sr">Review date</label><input id="pnRevD" type="date" value="${esc(today())}" max="${esc(today())}" style="width:auto"><button class="btn sm" data-act="addRev" data-id="${esc(id)}">Add review</button></div></div>
  </section>`;
  const rcCard = `<section class="card"><div class="row between"><h2>Records check</h2>${pctChip(dc.pct)}</div><ul class="chk">${dc.items.map(it => `<li class="${it.ok === null ? "na" : it.ok ? "ok" : "no"}"><span class="ci" aria-hidden="true">${it.ok === null ? "–" : it.ok ? "✓" : "✕"}</span><span><b>${esc(it.t)}</b><small>${esc(it.ok === null ? "Not needed yet" : it.d)}</small></span>${it.ok === false ? `<em>${it.who === "here" ? "You, on this page" : "Therapist, on the phone"}</em>` : ""}</li>`).join("")}</ul></section>`;
  VIEW.after = () => {
    const n = $("#adminNotes"); if (n) n.onchange = async () => { await store.put("pat/" + id, { ...P(id), adminNotes: n.value }); log("edit", `Notes updated for ${dn(p)}`); toast("Notes saved"); };
    const save = async (patch, msg) => { await store.put("pat/" + id, { ...P(id), ...patch }); dirty(); log("edit", msg); toast("Saved on this laptop"); };
    $("#pnReal").onchange = async e => { const v = e.target.value.trim(); await save({ realName: v }, `${v ? "Name saved" : "Name removed"} for ${p.name}`); const h = $("main h1"); if (h) h.textContent = dn(P(id)); };
    $("#pnRef").onchange = e => save({ refDoc: e.target.value.trim() }, `Referring doctor saved for ${p.name}`);
    $("#pnSelf").onchange = async e => { $("#pnRef").disabled = e.target.checked; await save({ selfRef: e.target.checked }, `${p.name} marked ${e.target.checked ? "self-referred" : "referred by a doctor"}`); };
    $("#pnCons").onchange = e => save({ paperConsent: e.target.checked }, `Paper consent ${e.target.checked ? "noted" : "removed"} for ${p.name}`);
  };
  return `<p><a href="#patients">← All patients</a></p>
  <div class="phead">
    <div class="card"><div class="row between"><div><h1>${esc(dn(p))}</h1>${codeLine}</div>${statusChip(p)}</div>
      <div class="facts">
        <div><span>Therapy</span>${esc(fieldName(p.field))}</div><div><span>Clinic</span>${esc(short(p.clinic))}</div><div><span>Therapist</span>${esc(therapistsOf(p).join(", ") || "—")}</div>
        <div><span>Case number</span>${esc(p.caseId || "—")}</div><div><span>Referred by</span>${esc(p.selfRef ? "Self-referred" : p.refDoc || "—")}</div><div><span>Age / sex</span>${esc([p.age && p.age + " years", p.sex].filter(Boolean).join(" · ") || "—")}</div><div><span>Started</span>${esc(nice(p.startDate || first))}</div>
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
  ${cvNote}${flagCard}
  <div class="tiles" style="margin-top:18px">
    <div class="tile"><span>Sessions attended</span><b>${totals.present}</b><small>${st.attPct === null ? "" : st.attPct + "% attendance"}</small></div>
    <div class="tile" style="--c:var(--red)"><span>Therapy time</span><b>${round(totals.minutes / 60, 1) ?? 0} h</b><small>${totals.minutes} minutes</small></div>
    <div class="tile" style="--c:var(--yel)"><span>Weekly reports</span><b>${Object.keys(rcv).length}</b><small>received</small></div>
    <div class="tile" style="--c:var(--grn)"><span>Change since start</span><b>${allChange === null ? "—" : changeTxt(allChange)}</b><small>average of outcome scores</small></div>
  </div>
  <div class="grid g2 pmid">${loCard}${rcCard}</div>
  ${rehabCard(p, all)}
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
    ${same.length ? `<h2 style="margin-top:14px">Same name, other records</h2><ul style="padding-left:18px;margin:0">${same.map(o => `<li><a href="#patient/${encodeURIComponent(o.id)}">${esc(dn(o))}</a> · ${esc(fieldName(o.field))} · ${esc(therapistsOf(o).join(", "))}</li>`).join("")}</ul>` : ""}</section>
  </div>`;
}

function therStats(t, from, to) {
  const att0 = idx().att.filter(a => a.slug === t.slug && a.date >= from && a.date <= to);
  const noted = store.all("lvn").filter(n => n.slug === t.slug && n.date >= from && n.date <= to && !att0.some(a => a.date === n.date && a.leave)).map(n => ({ date: n.date, slug: n.slug, name: n.name, leave: n.kind, coverBy: n.by, note: n.note, noted: true, clinic: "" }));
  const attAll = [...att0, ...noted].sort((a, b) => a.date.localeCompare(b.date)), att = att0.filter(a => a.inAt), leave = attAll.filter(a => a.leave);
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
  <section class="card"><h2>Attendance log</h2>${s.attAll.length ? `<div class="tw"><table class="t"><thead><tr><th scope="col">Date</th><th scope="col">Clinic</th><th scope="col">Check-in</th><th scope="col">Check-out</th><th scope="col" class="n">Hours</th></tr></thead><tbody>${s.attAll.map(a => `<tr><td>${esc(dayName(a.date))} ${esc(nice(a.date))}</td><td>${esc(short(a.clinic))}</td><td>${a.leave === "full" ? `<span class="chip a">Leave</span>${a.coverBy ? `<small>compensated by ${esc(a.coverBy)}</small>` : ""}${a.noted ? "<small>noted in REPORTS Admin</small>" : ""}` : esc(a.in || hm(a.inAt) || "—") + (a.leave ? `<small>half-day leave${a.coverBy ? " · " + esc(a.coverBy) : ""}${a.noted ? " · noted in REPORTS Admin" : ""}</small>` : "")}</td><td>${esc(a.out || hm(a.outAt) || "—")}</td><td class="n">${a.inAt && a.outAt ? round((new Date(a.outAt) - new Date(a.inAt)) / 36e5, 1) : "—"}</td></tr>`).join("")}</tbody></table></div>` : '<p class="muted">No check-ins this month.</p>'}</section>
  ${leaveCover(s, "card")}
  <section class="card"><h2>Patients this month</h2>${s.pids.length ? `<div class="tw"><table class="t"><thead><tr><th scope="col">Patient</th><th scope="col">Therapy</th><th scope="col" class="n">Sessions</th><th scope="col" class="n">Minutes</th><th scope="col">Trend</th></tr></thead><tbody>${s.pids.map(id => { const p = P(id) || {}, ps = s.present.filter(x => x.patientId === id); return `<tr><td><a class="rowlink" href="#patient/${encodeURIComponent(id)}">${esc(dn(p))}</a></td><td>${esc(fieldName(p.field))}</td><td class="n">${ps.length}</td><td class="n">${ps.reduce((a, x) => a + (Number(x.duration) || 0), 0)}</td><td>${trendChip(stats(id, from, to).overall)}</td></tr>`; }).join("")}</tbody></table></div>` : '<p class="muted">No sessions this month.</p>'}</section>
  <section class="card"><h2>Weekly points</h2>${s.pts.length ? `<div class="tw"><table class="t"><thead><tr><th scope="col">Week</th><th scope="col" class="n">Total</th>${["improve", "punctual", "regular", "therapy", "patients", "learn"].map(k => `<th scope="col" class="n">${esc(PNAMES[k])}</th>`).join("")}</tr></thead><tbody>${s.pts.map(x => `<tr><td>${esc(weekLabel(x.week))}</td><td class="n"><b>${Math.round(x.total)}</b></td>${["improve", "punctual", "regular", "therapy", "patients", "learn"].map(k => `<td class="n">${x.pillars?.[k] ?? "—"}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : '<p class="muted">No points received this month.</p>'}</section>`;
}
function leaveCover(s, mode) {
  if (!s.leave.length && !s.coverGiven.length && !s.coverGot.length) return "";
  const pn = id => dn(P(id) || {}), tb = mode === "card" ? "t" : "dt";
  const by = [...new Set(s.leave.map(a => a.coverBy).filter(Boolean))];
  const leaveP = s.leave.length ? `<p><b>Leave:</b> ${esc(spans(s.leave.filter(a => a.leave === "full").map(a => a.date)) || "—")}${s.leave.some(a => a.leave === "half") ? ` · half day: ${esc(spans(s.leave.filter(a => a.leave === "half").map(a => a.date)))}` : ""}${by.length ? ` · compensated by ${esc(by.join(", "))}` : ""}</p>` : "";
  const tab = (rows, who) => `<table class="${tb}"><thead><tr><th scope="col">Date</th><th scope="col">Patient</th><th scope="col">${who}</th><th scope="col" class="n">Minutes</th></tr></thead><tbody>${[...rows].sort((a, b) => a.date.localeCompare(b.date) || pn(a.patientId).localeCompare(pn(b.patientId))).map(x => `<tr><td>${esc(dayName(x.date))} ${esc(niceS(x.date))}</td><td>${esc(pn(x.patientId))}</td><td>${esc(who === "Compensating for" ? x.cover : x.therapist)}</td><td class="n">${esc(x.duration || "")}</td></tr>`).join("")}</tbody></table>`;
  const given = s.coverGiven.length ? `<h3>Compensated for colleagues: ${plural(s.coverGiven.length, "session")}</h3>${mode === "card" ? `<div class="tw">${tab(s.coverGiven, "Compensating for")}</div>` : tab(s.coverGiven, "Compensating for")}` : "";
  const got = s.coverGot.length ? `<h3>Compensated by colleagues: ${plural(s.coverGot.length, "session")}</h3>${mode === "card" ? `<div class="tw">${tab(s.coverGot, "Compensated by")}</div>` : tab(s.coverGot, "Compensated by")}` : "";
  return mode === "card" ? `<section class="card lcv"><h2>Leave and compensation</h2>${leaveP}${given}${got}</section>` : `<h2>Leave and compensation</h2>${leaveP}${given}${got}`;
}
/* ---------- Clinical review page ---------- */
function vClinical(sub) {
  const clinics = clinicList(); if (!clinics.includes(UI.cClinic)) UI.cClinic = "";
  const c = UI.cClinic, now = today(), from = addDays(now, -27), care = pats().filter(p => inCare(p) && (!c || p.clinic === c));
  const fl = flagList(c), st = new Map(care.map(p => [p.id, stats(p.id, from, now)]));
  const tr = [...st.values()].map(s => s.overall), imp = tr.filter(t => t === "Improving").length, scored = tr.filter(t => ["Improving", "Stable", "Needs attention"].includes(t)).length;
  const dc = docScope(c).map(p => ({ p, r: docCheck(p) })), docPct = avg(dc.map(x => x.r.pct).filter(v => v !== null));
  const T = {};
  dc.forEach(({ p, r }) => { const t = therapistsOf(p).slice(-1)[0] || p.therapist || "—"; const o = T[t] ||= { t, rows: [], miss: {} }; o.rows.push({ p, r }); r.miss.forEach(m => { o.miss[m.t] = (o.miss[m.t] || 0) + 1; }); });
  const ther = Object.values(T).sort((a, b) => (avg(a.rows.map(x => x.r.pct).filter(v => v !== null)) ?? 0) - (avg(b.rows.map(x => x.r.pct).filter(v => v !== null)) ?? 0));
  const load = {}, fld = {};
  care.forEach(p => {
    const s = st.get(p.id), t = therapistsOf(p).slice(-1)[0] || p.therapist || "—", o = load[t] ||= { t, n: 0, ses: 0, mark: 0, Improving: 0, Stable: 0, "Needs attention": 0, flags: 0 };
    o.n++; o.ses += s.present.length; o.mark += s.present.length + s.absent.length + s.cancelled.length; if (s.overall in o) o[s.overall]++; if (fl.some(x => x.p.id === p.id)) o.flags++;
    const f = fieldName(p.field) || "Other", q = fld[f] ||= { f, n: 0, ses: 0, imp: 0, ch: [] };
    q.n++; q.ses += s.present.length; if (s.overall === "Improving") q.imp++;
    const all = sessOf(p.id), sa = stats(p.id, all[0]?.date || now, all[all.length - 1]?.date || now), ch = avg(sa.meas.filter(m => m.sc !== "mas" && m.base && m.lastEver).map(m => m.lastEver.v - m.base.v)); if (ch !== null) q.ch.push(ch);
  });
  VIEW.after = () => { if (sub === "records") $("#records")?.scrollIntoView(); };
  const who = w => w === "here" ? "You, on the patient page" : "Therapist, on the phone";
  return `<div class="head"><div><span class="eyebrow">CLINICAL REVIEW</span><h1>Clinical review</h1><p class="lead">Patients who need a look, records checked against Indian physiotherapy standards, and how each therapy is going. Worked out from the weekly records with simple rules, on this laptop.</p></div>
    <div class="row"><label for="cc" class="sr">Clinic</label><select id="cc" data-ui="cClinic" style="width:auto">${opt("", "All clinics", c)}${clinics.map(x => opt(x, short(x), c)).join("")}</select></div></div>
  <div class="tiles">
    <div class="tile"><span>Patients in care</span><b>${care.length}</b><small>sessions in the last 6 weeks</small></div>
    <div class="tile" style="--c:var(--grn)"><span>Improving</span><b>${scored ? Math.round(imp * 100 / scored) + "%" : "—"}</b><small>${scored ? `${imp} of ${plural(scored, "patient")} with scores, 4 weeks` : "no scores in 4 weeks"}</small></div>
    <div class="tile" style="--c:var(--red)"><span>Need a look</span><b>${fl.length}</b><small>${fl.filter(x => sevOf(x.f) === 3).length} urgent</small></div>
    <div class="tile" style="--c:var(--yel)"><span>Records complete</span><b>${docPct === null ? "—" : Math.round(docPct) + "%"}</b><small>${plural(dc.length, "patient")} checked</small></div>
  </div>
  <section class="card" aria-labelledby="flH"><div class="row between"><h2 id="flH">Patients to look at</h2><span class="muted small">Mark reviewed hides a patient for 2 weeks</span></div>
    ${fl.length ? `<div class="flags">${fl.map(({ p, f }) => `<div class="flag"><div class="fp"><a href="#patient/${encodeURIComponent(p.id)}"><b>${esc(dn(p))}</b></a><small>${esc([pSub(p), fieldName(p.field), short(p.clinic), therapistsOf(p).join(", ")].filter(Boolean).join(" · "))}</small></div>${flagChips(f)}<div class="fa"><button class="btn sm" data-act="revFlags" data-id="${esc(p.id)}">Mark reviewed</button></div></div>`).join("")}</div>` : `<p class="muted">Nothing needs a look right now. Flags appear when scores drop, pain goes up, a patient stops coming, attendance falls or progress stays flat.</p>`}
  </section>
  <section class="card" id="records" aria-labelledby="rcH"><div class="row between"><h2 id="rcH">Records check</h2>${pctChip(docPct === null ? null : Math.round(docPct))}</div>
    <p class="muted">What a physiotherapy centre in India is asked to keep for every patient: consent, diagnosis and the doctor's referral, first assessment, goals and a care plan, regular scores, the treating doctor's review after three weeks of continued care, and a discharge summary. REPORTS dates and names every session by itself.</p>
    ${ther.length ? `<div class="tw" style="margin-top:10px"><table class="t"><thead><tr><th scope="col">Therapist</th><th scope="col" class="n">Patients</th><th scope="col">Complete</th><th scope="col">Missing most often</th></tr></thead><tbody>${ther.map(o => { const v = avg(o.rows.map(x => x.r.pct).filter(x => x !== null)); const mm = Object.entries(o.miss).sort((a, b) => b[1] - a[1]).slice(0, 3); return `<tr><td><b>${esc(o.t)}</b></td><td class="n">${o.rows.length}</td><td>${pctChip(v === null ? null : Math.round(v))}</td><td>${mm.length ? esc(mm.map(([k, n]) => `${k} (${n})`).join(", ")) : "Nothing"}</td></tr>`; }).join("")}</tbody></table></div>
    ${ther.map(o => `<details class="rcd"><summary>${esc(o.t)}: ${plural(o.rows.length, "patient")}</summary><ul class="rcl">${o.rows.sort((a, b) => (a.r.pct ?? 101) - (b.r.pct ?? 101)).map(({ p, r }) => `<li><a href="#patient/${encodeURIComponent(p.id)}"><b>${esc(dn(p))}</b></a>${pctChip(r.pct)}<span>${r.miss.length ? r.miss.map(m => `<span class="mchip ${m.who}" title="${esc(who(m.who))}">${esc(m.t)}<small>${m.who === "here" ? "you" : "phone"}</small></span>`).join("") : '<span class="muted small">All kept</span>'}</span></li>`).join("")}</ul></details>`).join("")}` : '<p class="muted">No patients in care yet.</p>'}
  </section>
  <div class="grid" style="margin-top:18px">
    <section class="card"><h2>Caseload by therapist</h2><p class="muted small">Last 4 weeks</p>${Object.keys(load).length ? `<div class="tw"><table class="t"><thead><tr><th scope="col">Therapist</th><th scope="col" class="n">Patients</th><th scope="col" class="n">Sessions</th><th scope="col" class="n">Attendance</th><th scope="col" class="n">Improving</th><th scope="col" class="n">Need a look</th></tr></thead><tbody>${Object.values(load).sort((a, b) => b.n - a.n).map(o => `<tr><td>${esc(o.t)}</td><td class="n">${o.n}</td><td class="n">${o.ses}</td><td class="n">${o.mark ? Math.round(o.ses * 100 / o.mark) + "%" : "—"}</td><td class="n">${o.Improving}</td><td class="n">${o.flags}</td></tr>`).join("")}</tbody></table></div>` : '<p class="muted">No sessions yet.</p>'}</section>
    <section class="card"><h2>Outcomes by therapy</h2><p class="muted small">Change since each patient started, out of 100</p>${Object.keys(fld).length ? `<div class="tw"><table class="t"><thead><tr><th scope="col">Therapy</th><th scope="col" class="n">Patients</th><th scope="col" class="n">Sessions</th><th scope="col" class="n">Average change</th><th scope="col" class="n">Improving</th></tr></thead><tbody>${Object.values(fld).sort((a, b) => b.n - a.n).map(q => `<tr><td>${esc(q.f)}</td><td class="n">${q.n}</td><td class="n">${q.ses}</td><td class="n">${q.ch.length ? changeTxt(avg(q.ch)) : "—"}</td><td class="n">${q.imp}</td></tr>`).join("")}</tbody></table></div>` : '<p class="muted">No sessions yet.</p>'}</section>
  </div>
  ${rehabReview(care, from, now)}`;
}

/* ---------- Leave & cover page ---------- */
function vLeave() {
  const cur = monday(today()), w = /^\d{4}-\d{2}-\d{2}$/.test(UI.lvWeek || "") ? monday(UI.lvWeek) : cur, end = addDays(w, 6), days = [0, 1, 2, 3, 4, 5].map(i => addDays(w, i));
  const ts = therList(), L = leaveDays(w, end), I = idx(), now = today(), checks = coverChecks(w, end), loose = looseCovers();
  const open = checks.filter(x => !x.done), shut = checks.filter(x => x.done);
  const given = {}; I.own.forEach((list, pid) => list.forEach(s => { if (!s.cover || s.date < w || s.date > end) return; const k = slug(s.therapist) + "|" + s.date, o = given[k] ||= { for: new Set(), pids: new Set() }; o.for.add(s.cover); o.pids.add(pid); }));
  const cell = (t, d) => {
    const l = L.find(x => x.date === d && x.slug === t.slug), cv = given[t.slug + "|" + d], a = I.att.find(x => x.date === d && x.slug === t.slug && x.inAt && !x.leave);
    const out = [];
    if (l) out.push(`<span class="lvc l">🌴 ${l.kind === "half" ? "Half day" : "Leave"}</span>${l.by ? `<small>by ${esc(l.by)}</small>` : ""}${l.src === "note" ? `<small class="nt">noted here</small>` : ""}`);
    if (cv) out.push(`<span class="lvc c">🤝 For ${esc([...cv.for].join(", "))}</span><small>${plural(cv.pids.size, "patient")}</small>`);
    if (a && !l) out.push(`<span class="lvc p">✓ ${esc(a.in || hm(a.inAt))}</span>`);
    return out.join("") || (d > now ? "" : `<span class="lvc e" aria-label="Nothing recorded">·</span>`);
  };
  const rows = ts.map(t => `<tr${t.branch ? ` data-b="${esc(t.branch)}"` : ""}><th scope="row"><b>${esc(t.name)}</b><small>${esc((t.clinics || []).map(short).join(" · "))}</small></th>${days.map(d => `<td class="${d === now ? "today" : ""}">${cell(t, d)}</td>`).join("")}</tr>`).join("");
  const todayL = leaveDays(now, now), todayC = Object.entries(given).filter(([k]) => k.endsWith("|" + now));
  const chkHTML = x => {
    if (x.kind === "leave") {
      const l = x.l, head = `${dayName(l.date)} ${niceS(l.date)} · <b>${esc(l.name)}</b> on leave${l.by ? ` · compensated by ${esc(l.by)}` : ""}`;
      if (x.ok) return `<li class="ok"><span class="ci" aria-hidden="true">✓</span><div>${head}<small>All ${plural(x.regs.length, "regular patient")} have a session recorded that day.</small></div></li>`;
      const names = x.missing.map(p => `<a href="#patient/${encodeURIComponent(p.id)}">${esc(dn(p))}</a>`).join(", ");
      return `<li class="${x.wait ? "wait" : "no"}"><span class="ci" aria-hidden="true">${x.wait ? "⏳" : "!"}</span><div>${head}<small>${x.missing.length} of ${plural(x.regs.length, "regular patient")} ${x.missing.length === 1 ? "has" : "have"} no session recorded that day: ${names}. ${x.wait ? "The compensated report comes at the weekend." : `Ask ${esc(l.by || "the colleague who compensated")} for the compensated report, or mark it checked if the patient did not come.`}</small></div>${x.done ? "" : `<button class="btn sm" data-act="chk" data-k="${esc(x.key)}">Mark checked</button>`}</li>`;
    }
    if (x.kind === "noleave") return `<li class="no"><span class="ci" aria-hidden="true">!</span><div>${dayName(x.date)} ${niceS(x.date)} · <b>${esc(x.by)}</b> compensated for ${esc(x.for)} (${plural(x.pids.size, "patient")})<small>No leave is recorded for ${esc(x.for)} that day. Note the leave, or mark it checked.</small></div>${x.done ? "" : `<div class="row"><button class="btn sm" data-act="noteLeave" data-d="${esc(x.date)}" data-n="${esc(x.for)}" data-by="${esc(x.by)}">Note the leave</button><button class="btn sm ghost" data-act="chk" data-k="${esc(x.key)}">Mark checked</button></div>`}</li>`;
    if (x.kind === "mismatch") return `<li class="no"><span class="ci" aria-hidden="true">!</span><div>${dayName(x.date)} ${niceS(x.date)} · You noted leave for <b>${esc(x.n.name)}</b><small>The phone shows a check-in at ${esc(x.a.in || hm(x.a.inAt))} that day.</small></div>${x.done ? "" : `<div class="row"><button class="btn sm" data-act="delNote" data-k="${esc(x.n.date + "_" + x.n.slug)}">Remove my note</button><button class="btn sm ghost" data-act="chk" data-k="${esc(x.key)}">Mark checked</button></div>`}</li>`;
    return "";
  };
  const joinHTML = c => {
    const forN = coverForOf(c), mine = o => therapistsOf(o).some(t => sameName(t, forN)), opts = pats().filter(o => !o.coverOnly && (!c.clinic || !o.clinic || o.clinic === c.clinic)).sort((a, b) => (mine(b) - mine(a)) || dn(a).localeCompare(dn(b)));
    const best = opts.map(o => [o, codeGap(o.name, c.name) - (mine(o) ? .5 : 0)]).sort((a, b) => a[1] - b[1])[0]?.[0];
    const ds = (I.own.get(c.id) || []).map(s => s.date), waitW = ds.length && addDays(monday(ds[ds.length - 1]), 13) >= now;
    return `<li><div><b>${esc(dn(c))}</b> · seen by ${esc([...new Set((I.own.get(c.id) || []).map(s => s.therapist).filter(Boolean))].join(", ") || "a colleague")} while compensating for ${esc(forN)}<small>${plural(ds.length, "session")}${ds.length ? ": " + esc(spans(ds)) : ""}. ${waitW ? `It joins by itself when ${esc(forN)}'s weekly PDF for this patient arrives, or join it now.` : "Choose the patient it belongs to."}</small></div>
      <div class="row"><label class="sr" for="jn_${esc(c.id)}">Patient</label><select id="jn_${esc(c.id)}" style="width:auto;max-width:280px">${opts.map(o => opt(o.id, `${dn(o)}${pSub(o) ? " (" + pSub(o) + ")" : ""} · ${therapistsOf(o).join(", ")}`, best?.id || "")).join("")}${opt("none", "Keep as a separate patient", "")}</select><button class="btn sm" data-act="join" data-id="${esc(c.id)}">Join</button></div></li>`;
  };
  const m = ym(w), [mf, mt] = monthRange(m), reg = leaveDays(mf, mt);
  return `<div class="head"><div><span class="eyebrow">LEAVE &amp; COVER</span><h1>Leave &amp; cover</h1><p class="lead">Who is on leave, who compensated, and checks so that no session is missed.</p></div>
    <div class="row"><button class="btn primary" data-act="noteLeave">🌴 Note a leave</button></div></div>
  <section class="card today2"><h2>Today, ${esc(dayName(now))} ${esc(nice(now))}</h2>${todayL.length || todayC.length ? `<ul class="tdl">${todayL.map(l => `<li><span aria-hidden="true">🌴</span><b>${esc(l.name)}</b> ${l.kind === "half" ? "half day" : "on leave"}${l.by ? ` · compensated by <b>${esc(l.by)}</b>` : " · <span class=\"chip a\">No one named to compensate</span>"}${l.note ? ` · ${esc(l.note)}` : ""}${l.src === "note" ? ' <span class="chip">noted here</span>' : ""}</li>`).join("")}${todayC.map(([k, o]) => `<li><span aria-hidden="true">🤝</span><b>${esc(ts.find(t => k.startsWith(t.slug + "|"))?.name || k.split("|")[0])}</b> compensating for ${esc([...o.for].join(", "))}</li>`).join("")}</ul>` : `<p class="muted">No leave noted for today. When a therapist calls in, press <b>Note a leave</b> so their patients are looked after.</p>`}</section>
  ${loose.length ? `<section class="card" style="border-left:5px solid var(--yel)"><h2>Compensated records to join</h2><p class="muted">Sessions a colleague gave while compensating. Join each one to the patient's own record so the reports count every session.</p><ul class="jl">${loose.map(joinHTML).join("")}</ul></section>` : ""}
  <section class="card"><div class="row between"><h2>Week of ${esc(weekLabel(w))}</h2><div class="row"><button class="btn sm" data-act="lvWeek" data-d="${esc(addDays(w, -7))}" aria-label="Previous week">‹ Previous</button><button class="btn sm" data-act="lvWeek" data-d="${esc(cur)}" ${w === cur ? "disabled" : ""}>This week</button><button class="btn sm" data-act="lvWeek" data-d="${esc(addDays(w, 7))}" aria-label="Next week" ${w >= cur ? "disabled" : ""}>Next ›</button></div></div>
    ${ts.length ? `<div class="tw" style="margin-top:12px"><table class="t lvb"><thead><tr><th scope="col">Therapist</th>${days.map(d => `<th scope="col" class="${d === now ? "today" : ""}">${esc(dayName(d))} ${esc(niceS(d))}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>
    <p class="hint">🌴 leave · 🤝 compensating for a colleague · ✓ checked in. The phones send these with the weekly PDF; leave you note here shows straight away.</p>` : '<p class="muted">Add your therapist list in Settings to see the week.</p>'}
  </section>
  <section class="card"><div class="row between"><h2>Checks for this week</h2>${open.length ? `<span class="chip a">${open.length} to check</span>` : `<span class="chip g">All clear</span>`}</div>
    ${checks.length ? `<ul class="chks">${open.map(chkHTML).join("")}</ul>${shut.length ? `<details class="rcd"><summary>Checked and clear (${shut.length})</summary><ul class="chks">${shut.map(chkHTML).join("")}</ul></details>` : ""}` : `<p class="muted">No leave or compensation this week.</p>`}
  </section>
  <section class="card"><div class="row between"><h2>Leave in ${esc(monthName(m))}</h2><a href="#logs" data-act="logTab" data-t="cover">Full log →</a></div>
    ${reg.length ? `<div class="tw" style="margin-top:10px"><table class="t"><thead><tr><th scope="col">Date</th><th scope="col">Therapist</th><th scope="col">Leave</th><th scope="col">Compensated by</th><th scope="col">Note</th><th scope="col">Recorded</th><th scope="col"><span class="sr">Actions</span></th></tr></thead><tbody>${reg.map(l => `<tr><td>${esc(dayName(l.date))} ${esc(nice(l.date))}</td><td>${esc(l.name)}</td><td>${l.kind === "half" ? "Half day" : "Full day"}</td><td>${esc(l.by || "—")}</td><td>${esc(l.note || "")}</td><td>${l.src === "phone" ? "Phone" : l.src === "both" ? "Phone and you" : "You, here"}</td><td>${l.src !== "phone" ? `<button class="btn sm ghost" data-act="delNote" data-k="${esc(l.date + "_" + l.slug)}">Remove note</button>` : ""}</td></tr>`).join("")}</tbody></table></div>` : '<p class="muted">No leave this month.</p>'}
  </section>`;
}

/* ---------- Brain page ---------- */
function vBrain() {
  const B = brainCfg(), on = brainOn(), last = B.last, I = idx();
  const pool = pats().filter(p => (!p.coverOnly || p.linkTo === "none") && brainSess(p.id).length), okC = p => !!(p.consent || p.paperConsent);
  const inc = pool.filter(p => B.noConsent || okC(p)), noC = pool.length - pool.filter(okC).length, loose = looseCovers().length;
  const months = new Set(), nS = inc.reduce((t, p) => { const s = brainSess(p.id); s.forEach(x => months.add(ym(x.date))); return t + s.length; }, 0);
  const nW = inc.reduce((t, p) => t + Object.keys(I.wk.get(p.id) || {}).filter(brainWkOk).length, 0), mN = months.size, pct = Math.min(100, Math.round(mN * 100 / 6));
  VIEW.after = () => {
    const sel = $("#brPv"); if (!sel) return;
    const show = async () => { const box = $("#brPre"); box.textContent = "Preparing…"; try { const r = await buildBrain(sel.value); box.textContent = Object.values(r.files)[0] || "Nothing to send for this patient."; } catch (e) { box.textContent = "Could not prepare the preview: " + (e.message || e); } };
    sel.onchange = show; show();
  };
  const after0 = VIEW.after;
  VIEW.after = () => { after0();
    [["#brNotes", "notes"], ["#brNoC", "noConsent"], ["#brAuto", "auto"]].forEach(([q, k]) => { const el = $(q); if (el) el.onchange = async () => { await saveBrain({ [k]: el.checked }); log("brain", `Brain choice changed: ${k} ${el.checked ? "on" : "off"}`); toast("Saved. The brain follows this at its next update"); render(); scheduleBrain(1500); }; });
    const fr = $("#brFrom"); if (fr) fr.onchange = async () => { const v = /^\d{4}-\d{2}-\d{2}$/.test(fr.value) ? fr.value : ""; await saveBrain({ from: v }); log("brain", v ? `Brain now sends records from ${v}` : "Brain now sends all records"); toast(v ? `Saved. Records before ${nice(v)} leave the brain at its next update` : "Saved. All records go to the brain at its next update"); render(); scheduleBrain(1500); };
  };
  const ago = iso => { const m = Math.round((Date.now() - new Date(iso)) / 60000); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : nice(iso.slice(0, 10)); };
  const status = on ? `<div class="brst"><div><span class="chip g">✓ Private repository</span><h2>${esc(B.repo)}</h2>
      <p class="muted">${BR.busy ? "Updating now…" : last ? `Last update ${esc(ago(last.at))}${last.changed ? ` · ${plural(last.changed, "file")} changed` : " · nothing new"}` : "Not updated yet"}. ${B.auto === false ? "Updates only when you press the button." : "Updates by itself after new PDFs are added, while REPORTS Admin is unlocked."}</p>
      ${B.err ? `<p class="brerr" role="alert"><b>Last try failed:</b> ${esc(B.err)}</p>` : ""}</div>
      <div class="row"><button class="btn primary" data-act="brainSync"${BR.busy ? " disabled" : ""}>Update the brain now</button><a class="btn" href="https://github.com/${esc(B.repo)}" target="_blank" rel="noopener">Open on GitHub</a><button class="btn ghost" data-act="brainOff">Disconnect</button></div></div>
      ${B.err && /token/i.test(B.err) ? `<div class="grid g2 brf" style="margin-top:14px"><div class="f"><label for="brTok">New access token</label><input id="brTok" type="password" autocomplete="off" spellcheck="false" placeholder="github_pat_…"></div><div class="f" style="align-content:end"><input type="hidden" id="brRepo" value="${esc(B.repo)}"><button class="btn" data-act="brainConnect">Save the new token</button></div></div>` : ""}`
    : `<h2>Connect your private repository</h2>
      <ol class="brsteps">
        <li><b>Make the repository.</b> On github.com press <b>New repository</b>, name it <code>motionplus-brain</code> and choose <b>Private</b>.</li>
        <li><b>Make an access token.</b> GitHub → Settings → Developer settings → Personal access tokens → <b>Fine-grained tokens</b> → Generate new token. Repository access: <b>Only select repositories</b> → motionplus-brain. Permissions → <b>Contents: Read and write</b>. Generate, then copy it.</li>
        <li><b>Paste both here</b> and press Connect. The token is locked with your REPORTS Admin passcode and stays on this laptop. Never send it on WhatsApp or in a chat.</li>
      </ol>
      <div class="grid g2 brf"><div class="f"><label for="brRepo">Repository (owner/name)</label><input id="brRepo" autocomplete="off" spellcheck="false" placeholder="josesyson-physio/motionplus-brain" value="${esc(B.repo || "")}"></div>
      <div class="f"><label for="brTok">Access token</label><input id="brTok" type="password" autocomplete="off" spellcheck="false" placeholder="github_pat_…"></div></div>
      <p class="row" style="margin-top:12px"><button class="btn primary" data-act="brainConnect"${BR.busy ? " disabled" : ""}>Connect</button><span class="muted small">Free. REPORTS Admin refuses a public repository.</span></p>`;
  return `<div class="head"><div><span class="eyebrow">MOTIONPLUS BRAIN</span><h1>Brain</h1><p class="lead">Your clinics' records without names, kept in your own private GitHub repository that only you can open. After six months it becomes a second brain beside Learn Anywhere: real outcomes from MotionPlus patients, ready for study, teaching and your physio AI.</p></div></div>
  <div class="tiles">
    <div class="tile"><span>Patients in the brain</span><b>${inc.length}</b><small>${noC && !B.noConsent ? `${noC} left out: no consent recorded` : "all with records"}</small></div>
    <div class="tile" style="--c:var(--grn)"><span>Sessions</span><b>${nf(nS)}</b><small>${plural(nW, "weekly note")}</small></div>
    <div class="tile" style="--c:var(--sky)"><span>Months of records</span><b>${mN}<small class="of"> of 6</small></b><span class="grow" role="img" aria-label="${mN} of 6 months"><i style="width:${pct}%"></i></span><small>${mN >= 6 ? "Ready to use as a second brain" : `${plural(Math.max(0, 6 - mN), "month")} to go`}</small></div>
  </div>
  <section class="card brs">${status}</section>
  <div class="grid g2" style="margin-top:18px">
    <section class="card brl"><h2>What goes to the brain</h2><ul><li>Age, sex, therapy, clinic, diagnosis and goals</li><li>Every session: attendance, minutes, scores, pain, status, therapy given and exercises</li><li>Weekly notes: functional change, barriers, plan, handover</li><li>The month and the <b>day in care</b> (day 0 is the first session)</li><li>Random IDs for patients and therapists</li></ul></section>
    <section class="card brl no"><h2>What never leaves this laptop</h2><ul><li>Patient names (also the ones you type here)</li><li>Patient codes and case numbers</li><li>Dates of birth and exact dates</li><li>Phone numbers and emails, even inside notes</li><li>Therapists' and doctors' names, admin notes, the PDFs</li><li>The key behind the random IDs</li></ul></section>
  </div>
  <section class="card"><h2>Choices</h2>
    <div class="f" style="max-width:320px;margin-bottom:10px"><label for="brFrom">Only send records from</label><input type="date" id="brFrom" value="${esc(B.from || "")}"><span class="hint">Older records, such as trial weeks, stay on this laptop and are removed from the repository at the next update. Leave empty to send everything.</span></div>
    <label class="ck"><input type="checkbox" id="brNotes"${B.notes !== false ? " checked" : ""}> Include therapists' notes, with names, phone numbers, emails and dates removed</label>
    <label class="ck"><input type="checkbox" id="brNoC"${B.noConsent ? " checked" : ""}> Also include patients with no consent recorded <span class="muted small">(${plural(noC, "patient")} now)</span></label>
    <label class="ck"><input type="checkbox" id="brAuto"${B.auto !== false ? " checked" : ""}> Update by itself after new PDFs are added</label>
    <p class="hint">Inside notes, REPORTS Admin removes the names it knows (the name you save on the patient's page, staff names), any “Dr. …”, and a name after words like mother, father, Mr or Mrs. Other names typed by therapists can still slip through: save each patient's name here, or switch notes off.${loose ? ` ${plural(loose, "compensated record")} will join once matched on <a href="#leave">Leave &amp; cover</a>.` : ""}</p></section>
  <section class="card"><div class="row between"><h2>See exactly what is sent</h2><div class="row"><label for="brPv" class="sr">Patient</label><select id="brPv" style="width:auto;max-width:320px">${inc.map(p => opt(p.id, dn(p) + (pSub(p) ? ` (${pSub(p)})` : ""), inc[0]?.id)).join("")}</select></div></div>
    ${inc.length ? `<p class="muted small">The case file for one patient, as it appears in the brain. The name in the list above stays here.</p><pre class="brpre" id="brPre" tabindex="0" aria-live="polite"></pre>` : `<p class="muted">No patients to send yet${noC ? ": none have consent recorded" : ""}.</p>`}</section>
  <section class="card"><h2>Keep a copy without GitHub</h2><p>Download the same files as a ZIP and keep it in your own private drive.</p><button class="btn" data-act="brainZip"${inc.length ? "" : " disabled"}>Download the brain (ZIP)</button></section>`;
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
  return { m, from, to, items: list.map(p => ({ id: p.id, label: dn(p), sub: `${pSub(p) ? pSub(p) + " · " : ""}${fieldName(p.field)} · ${short(p.clinic)} · ${therapistsOf(p).join(", ")}`, on: t !== "discharge" })) };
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
const dtitle = (t, sub) => `<div class="band"><div><span class="cap">MotionPlus Physio</span><h1>${esc(t)}</h1></div><div class="bm"><span>${sub}</span></div></div>`;
const foot = (ref = "") => `<footer class="dfoot"><span>MotionPlus Physio · Confidential patient record${ref ? " · " + esc(ref) : ""}</span><span>Made ${esc(nice(today()))}</span></footer>`;
const sigs = (left, right = `${admin().name}${admin().title ? ", " + admin().title : ""}`) => `<div class="sig"><div><b>${esc(left || "")}</b>Therapist signature</div><div><b>${esc(right)}</b>Clinical lead / admin signature</div></div>`;
const badge = o => `<span class="badge ${o === "Improving" ? "g" : o === "Needs attention" ? "r" : o === "Stable" ? "a" : ""}">${esc(o)}</span>`;
function autoSummary(p, s, period) {
  const nm = firstName(p);
  let t = `${nm} attended ${s.present.length}${s.planned ? ` of ${s.planned} planned` : ""} sessions ${period}${s.attPct !== null ? ` (${s.attPct}% attendance)` : ""}, ${s.minutes} minutes of therapy in total.`;
  if (s.change !== null) t += Math.abs(s.change) < 3 ? " Outcome scores stayed about the same." : s.change > 0 ? ` Outcome scores improved by about ${Math.round(s.change)} points out of 100.` : ` Outcome scores dropped by about ${Math.round(-s.change)} points out of 100.`;
  if (s.painChange !== null) t += s.painChange < 0 ? ` Pain came down from ${s.pain[0].v} to ${s.pain[s.pain.length - 1].v} out of 10.` : s.painChange > 0 ? ` Pain went up from ${s.pain[0].v} to ${s.pain[s.pain.length - 1].v} out of 10.` : "";
  return t;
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
/* ---------- premium patient reports ---------- */
const rid = (...a) => { let h = 2166136261; for (const ch of a.join("|")) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return "MP-" + (h >>> 0).toString(36).toUpperCase().padStart(7, "0").slice(-7); };
const fmtH = m => m >= 60 ? `${round(m / 60, 1)}<small>h</small>` : `${m}<small>min</small>`;
const kpi = (k, v, sub = "") => `<div><span>${esc(k)}</span><b>${v}</b>${sub ? `<small>${sub}</small>` : ""}</div>`;
/* name on top (typed here, or a line to write it by hand), the code below */
function idBlock(p, extra = []) {
  const real = realOf(p), code = codeOf(p);
  const nameH = real ? `<b class="pn">${esc(real)}</b>` : isCode(p.name) ? `<b class="pn wl ed" contenteditable="true" spellcheck="false" data-k="pname" role="textbox" aria-label="Patient name, write it by hand or type it here"></b>` : `<b class="pn">${esc(p.name || "")}</b>`;
  const f = [["Age / sex", [p.age && p.age + " years", p.sex].filter(Boolean).join(" · ")], ["Therapy", fieldName(p.field)], ["Therapist", therapistsOf(p).join(", ")], ["Clinic", short(p.clinic)], ["Case number", p.caseId], ["Referred by", p.selfRef ? "Self-referred" : p.refDoc], ...extra, ["Diagnosis", p.diagnosis]].filter(([, v]) => has(v));
  return `<section class="idb"><div class="idn"><span class="cap">Patient name</span>${nameH}${code ? `<span class="pc">Patient code <b>${esc(code)}</b></span>` : ""}</div><dl class="idf">${f.map(([k, v]) => `<div${k === "Diagnosis" ? ' class="w"' : ""}><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl></section>`;
}
function heroOutcome(nowV, startV, change, overall, la, lb) {
  if (nowV === null || nowV === undefined) return `<div class="hero none"><span class="cap">Outcome score</span><b class="hv">—</b><small>No outcome scores in this period</small>${badge(overall)}</div>`;
  return `<div class="hero"><span class="cap">Outcome score, ${esc(lb.toLowerCase())}</span><div class="hn"><b class="hv">${Math.round(nowV)}</b><span>/ 100</span></div>
    ${change !== null && change !== undefined ? `<span class="hd ${changeCls(change)}">${changeTxt(change)} since ${esc(la.toLowerCase())}</span>` : ""}
    <div class="meter2" role="img" aria-label="Outcome score ${Math.round(nowV)} out of 100${startV !== null && startV !== undefined ? `, ${la} ${Math.round(startV)}` : ""}"><i class="mf" style="width:${clamp(nowV)}%"></i>${startV !== null && startV !== undefined ? `<i class="mt" style="left:${clamp(startV)}%"></i>` : ""}</div>
    <div class="ml2"><span>${startV !== null && startV !== undefined ? `${esc(la)} ${Math.round(startV)}` : ""}</span><span>${esc(lb)} ${Math.round(nowV)}</span></div>${badge(overall)}</div>`;
}
/* one row per outcome measure: bar = now, tick = start */
function measList(meas, a, b, la, lb) {
  const rows = meas.filter(m => m[a] || m[b]);
  if (!rows.length) return '<p class="mute">No outcome scores recorded in this period.</p>';
  return `<div class="mlist">${rows.map(m => { const s = m[a], e = m[b] || m[a], d = s && e && s !== e ? e.v - s.v : null;
    return `<div class="mrow"><div class="mn"><b>${esc(m.n)}</b>${m.goal ? `<small>Goal: ${esc(m.goal)}</small>` : `<small>${esc(SC()[m.sc]?.name || "")}</small>`}</div>
    <div class="mtr"><span class="trk">${e?.v !== null && e?.v !== undefined ? `<i class="fill" style="width:${clamp(e.v)}%"></i>` : ""}${d !== null && s?.v !== null ? `<i class="st" style="left:${clamp(s.v)}%"></i>` : ""}</span>
    <span class="mlab"><span>${esc(la)}: ${esc(label(m.sc, s?.raw))}</span><span>${esc(lb)}: <b>${esc(label(m.sc, e?.raw))}</b></span></span></div>
    <div class="md ${changeCls(d)}">${changeTxt(d)}</div></div>`; }).join("")}</div>`;
}
/* static chart for print: one series, solid hairline grid, 2px line, ringed dots, end label in ink */
function sChart(vals, labels, { max = 100, c = "b" } = {}) {
  const W = 320, H = 118, L = 24, R = 22, T = 10, B = 18, iw = W - L - R, ih = H - T - B, n = vals.length;
  const x = i => L + (n <= 1 ? iw / 2 : i * iw / (n - 1)), y = v => T + ih - Math.max(0, Math.min(max, v)) / max * ih, every = Math.ceil(n / 6);
  let g = "", d = "", pen = false;
  [0, max / 2, max].forEach(v => { g += `<line class="gl" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 4}" y="${y(v) + 3}" text-anchor="end">${round(v)}</text>`; });
  labels.forEach((l, i) => { if (i === n - 1 || (i % every === 0 && n - 1 - i > every / 2)) g += `<text x="${x(i).toFixed(1)}" y="${H - 5}" text-anchor="middle">${esc(l)}</text>`; });
  vals.forEach((v, i) => { if (v === null || v === undefined) { pen = false; return; } d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`; pen = true; });
  g += `<line class="ax" x1="${L}" x2="${W - R}" y1="${T + ih}" y2="${T + ih}"/><path class="ln" d="${d}"/>`;
  vals.forEach((v, i) => { if (v !== null && v !== undefined) g += `<circle class="dot" cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="3.5"/>`; });
  const li = vals.map((v, i) => v === null || v === undefined ? -1 : i).filter(i => i >= 0).pop();
  if (li !== undefined) g += `<text class="vl" x="${(x(li) + 6).toFixed(1)}" y="${(y(vals[li]) + 3).toFixed(1)}">${round(vals[li], max <= 10 ? 1 : 0)}</text>`;
  return `<svg class="sc ${c}" viewBox="0 0 ${W} ${H}" role="img" aria-hidden="true">${g}</svg>`;
}
/* attendance calendar for the last weeks of the period (Mon–Sat) */
function attCal(ss, from, to) {
  const start = [from, addDays(monday(to), -35)].sort().pop(), by = {};
  ss.forEach(s => { by[s.date] = s.attendance === "Present" || by[s.date] === "Present" ? "Present" : s.attendance; });
  let rows = "";
  for (let w = monday(start); w <= to; w = addDays(w, 7)) rows += `<tr><th scope="row">${esc(niceS(w))}</th>${[0, 1, 2, 3, 4, 5].map(i => { const d = addDays(w, i), a = by[d], out = d < from || d > to;
    return `<td class="${out ? "x" : a === "Present" ? "p" : a === "Absent" ? "ab" : a === "Cancelled" ? "cn" : ""}">${out ? "" : `<span>${parse(d).getDate()}</span>${a === "Present" ? "<i>✓</i>" : a === "Absent" ? "<i>✕</i>" : a === "Cancelled" ? "<i>–</i>" : ""}`}</td>`; }).join("")}</tr>`;
  return `<table class="cal"><thead><tr><th><span class="sr">Week of</span></th>${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(d => `<th>${d}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table><p class="cal-k"><span class="p"><i>✓</i> Came</span><span class="ab"><i>✕</i> Absent</span><span class="cn"><i>–</i> Cancelled</span></p>`;
}
function goalsBlock(p, s, mode) {
  const goals = [1, 2, 3].map(i => [p["goal" + i], s.meas.find(m => m.k === "g" + i)]).filter(x => x[0]);
  if (!goals.length) return "";
  return `<h2>Goals</h2><div class="goals">${goals.map(([g, m], i) => { const e = mode === "discharge" ? m?.lastEver : m?.last || m?.lastEver, v = e?.v ?? null;
    return `<div class="goal"><div class="gt"><span class="gnum">${i + 1}</span><b>${esc(g)}</b></div><div class="gm"><span class="trk">${v !== null ? `<i class="fill" style="width:${clamp(v)}%"></i>` : ""}</span><small>${e ? "Latest: " + esc(label(m.sc, e.raw)) : "No score recorded for this goal yet"}</small></div>${mode === "discharge" ? `<div class="gs">${ed("goal" + i, !e ? "—" : v >= 75 ? "Achieved" : v >= 40 ? "Partly achieved" : "Not yet")}</div>` : ""}</div>`; }).join("")}</div>`;
}
const chips = acts => acts.length ? `<div class="tchips">${acts.slice(0, 12).map(([a, n]) => `<span>${esc(a)}<b>${n}</b></span>`).join("")}</div>` : '<p class="mute">No activities recorded.</p>';
const hepTable = (ex, full) => ex.length ? (full ? `<table class="dt"><thead><tr><th>Exercise</th><th>Sets</th><th>Reps</th><th>Hold</th><th>How often</th></tr></thead><tbody>${ex.map(x => `<tr><td>${esc(x.name)}</td><td>${esc(x.sets || "")}</td><td>${esc(x.reps || "")}</td><td>${esc(x.hold ? x.hold + " s" : "")}</td><td>${esc(x.freq || "")}</td></tr>`).join("")}</tbody></table>`
  : `<table class="dt"><thead><tr><th>Exercise</th><th>Dose</th></tr></thead><tbody>${ex.map(x => `<tr><td>${esc(x.name)}</td><td>${esc([x.sets && x.sets + " sets", x.reps && x.reps + " reps", x.hold && x.hold + " s hold", x.freq].filter(Boolean).join(" · ") || "—")}</td></tr>`).join("")}</tbody></table>`) : '<p class="mute">None recorded.</p>';
const notesBlock = notes => notes.length ? `<h2>Therapist's weekly notes</h2><div class="tl">${notes.map(w => `<div class="tli"><b>${esc(weekLabel(w._mon))}</b><p>${esc(w.functional || w.overall || "—")}</p>${w.barriers ? `<p class="bars"><span>Barriers:</span> ${esc(w.barriers)}</p>` : ""}</div>`).join("")}</div>` : "";
const trendCharts = s => {
  const wks = trimWeeks(s.weekly), painW = wks.map(w => { const v = s.pain.filter(x => x.d >= w.w && x.d <= addDays(w.w, 6)).map(x => x.v); return v.length ? avg(v) : null; });
  const a = wks.some(w => w.v !== null), b = painW.some(v => v !== null);
  return a || b ? `<div class="charts">${a ? `<figure><figcaption>Outcome score by week <small>0–100, higher is better</small></figcaption>${sChart(wks.map(w => w.v), wks.map(w => niceS(w.w)))}</figure>` : ""}${b ? `<figure><figcaption>Pain by week <small>0–10, lower is better</small></figcaption>${sChart(painW, wks.map(w => niceS(w.w)), { max: 10, c: "o" })}</figure>` : ""}</div>` : "";
};
const band = (cap, title, ref, cls = "") => `<div class="band ${cls}"><div><span class="cap">${esc(cap)}</span><h1>${esc(title)}</h1></div><div class="bm"><span>Report date <b>${esc(nice(today()))}</b></span>${ref ? `<span>Report ID <b>${esc(ref)}</b></span>` : ""}</div></div>`;
/* ---------- rehab wrap-ups from the phones (shared profiles in ../rehab.js) ---------- */
const lvlTxt = (Pf, v) => window.MPR.ladLabel(Pf, v).replace(/^\S+ · /, "");
function rehabCard(p, all) {
  const RX = window.MPR; if (!RX) return "";
  const pr = all.filter(s => s.attendance === "Present"), wr = pr.filter(s => s.w);
  if (!wr.length && !p.closed) return "";
  const Pf = RX.prof(p), L = Pf.lad, lad = L ? wr.filter(s => has(s.w.lad)).map(s => ({ v: Number(s.w.lad), l: niceS(s.date), t: `${dayName(s.date)} ${niceS(s.date)}` })) : [];
  const fs = wr.flatMap(s => RX.firsts(s).map(f => [s.date, f])), ev = wr.flatMap(s => RX.events(s).map(e => [s.date, e]));
  const hm = wr.filter(s => s.w.home && s.w.home !== "Not given"), hd = hm.filter(s => s.w.home === "Done daily").length, cpl = pr.filter(s => RX.complete(p, s).ok).length;
  const last = wr[wr.length - 1], rt = RX.retestDue(p, all, today()), gt = RX.GOALT.find(g => g[0] === (p.goalType || "restore")), max = L ? Math.max(...L.o.map(o => o[0])) : 0;
  return `<section class="card"><div class="row between"><h2>${Pf.icon} Rehab record</h2><span class="chip">${esc(Pf.name)} · ${esc(gt ? gt[1] : "Restore")}</span></div>
   <div class="tiles">
     ${L && lad.length ? `<div class="tile"><span>${esc(L.name)}</span><b>${lad[lad.length - 1].v}<small class="of"> of ${max}</small></b><small>${esc(lvlTxt(Pf, lad[lad.length - 1].v))}</small></div>` : ""}
     <div class="tile" style="--c:var(--grn)"><span>Complete wrap-ups</span><b>${cpl}<small class="of"> of ${pr.length}</small></b><small>${pr.length ? Math.round(cpl * 100 / pr.length) + "% of sessions" : "—"}</small></div>
     ${Pf.noHome ? "" : `<div class="tile" style="--c:var(--sky)"><span>Home practice done daily</span><b>${hm.length ? Math.round(hd * 100 / hm.length) + "%" : "—"}</b><small>${plural(hm.length, "visit")} with a home plan</small></div>`}
     <div class="tile" style="--c:${ev.length ? "var(--red)" : "var(--grn)"}"><span>Safety events</span><b>${ev.length}</b><small>${ev.length ? esc(ev.slice(-2).map(x => x[1]).join(", ")) : "none recorded"}</small></div>
   </div>
   ${L && lad.length > 1 ? `<figure class="vc"><figcaption><b>${esc(L.name)}</b><span>Best level at each session${L.inv ? " · lower is better" : ""}</span></figcaption>${lineViz(lad, { title: L.name, max, unit: "" })}${tview("tvLad", ["Session", L.name], lad.map(x => [x.t, RX.ladLabel(Pf, x.v)]))}</figure>` : ""}
   ${fs.length ? `<h3>First-time moments</h3><ol class="mtl">${fs.map(([d, f]) => `<li><b>${esc(niceS(d))}</b> ${esc(f)}</li>`).join("")}</ol>` : ""}
   ${rt?.due ? `<p class="muted">🔁 Re-test due: ${esc(rt.what)} · ${rt.days} days since ${rt.last ? "the last re-test" : "the start"}</p>` : ""}
   ${last ? `<details><summary>Latest wrap-up · ${esc(dayName(last.date))} ${esc(niceS(last.date))}</summary><dl class="wdl">${RX.describe(p, last).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl></details>` : ""}
   ${p.closed ? `<p class="muted">Case closed on the phone on ${esc(nice(p.closed.at))}: ${esc(p.closed.reason)}${p.closed.result ? " · result " + esc(p.closed.result.toLowerCase()) : ""}${p.closed.note ? ". " + esc(p.closed.note) : ""}</p>` : ""}
  </section>`;
}
/* for the premium reports: one headline, the milestones and the rehab measures of the period */
function rehabDoc(p, ss) {
  const RX = window.MPR; if (!RX) return "";
  const Pf = RX.prof(p), L = Pf.lad, wr = ss.filter(s => s.attendance === "Present" && s.w);
  if (!wr.length) return "";
  const lv = L ? wr.filter(s => has(s.w.lad)) : [], fs = wr.flatMap(s => RX.firsts(s).map(f => [s.date, f])), ev = wr.flatMap(s => RX.events(s));
  let head = "";
  if (lv.length) { const a = lv[0], b = lv[lv.length - 1], dd = Math.max(1, daysBetween(a.date, b.date)), span = dd < 10 ? plural(dd, "day") : plural(Math.round(dd / 7), "week"); head = Number(a.w.lad) === Number(b.w.lad) ? `${L.name}: ${lvlTxt(Pf, b.w.lad)}` : `${lvlTxt(Pf, a.w.lad)} → ${lvlTxt(Pf, b.w.lad)} in ${span}`; }
  else if (Pf.states) { const n = wr.filter(s => s.w.st1).length, r = wr.filter(s => s.w.st1 === "Just right").length; if (n) head = `Left the session calm, "just right", in ${r} of ${n} sessions`; }
  const tests = {}; wr.forEach(s => Object.entries(s.w.tests || {}).forEach(([k, v]) => { (tests[k] ||= []).push(v); }));
  const unit = k => ((Pf.tests || []).find(t => t[0] === k) || [])[1] || "";
  const hm = wr.filter(s => s.w.home && s.w.home !== "Not given"), hd = hm.filter(s => s.w.home === "Done daily").length;
  const rows = [...Object.entries(tests).map(([k, a]) => [k, (a.length > 1 ? `${a[0]} → ${a[a.length - 1]}` : a[0]) + " " + unit(k)]),
    ...(hm.length && !Pf.noHome ? [["Home practice done daily", `${Math.round(hd * 100 / hm.length)}% of visits`]] : []),
    ["Safety", ev.length ? `${plural(ev.length, "event")}: ${[...new Set(ev)].join(", ")}` : "No problems recorded"]];
  return `${head ? `<div class="rhead"><span aria-hidden="true">${Pf.icon}</span><b>${esc(head)}</b></div>` : ""}
   ${fs.length ? `<h2>Milestones</h2><ol class="mtl">${fs.map(([d, f]) => `<li><b>${esc(niceS(d))}</b> ${esc(f)}</li>`).join("")}</ol>` : ""}
   <h2>Rehab measures</h2><table class="dt2"><tbody>${rows.map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}</tbody></table>`;
}
const OG = { pat: "Patterns seen", safe: "Safety", first: "First-time moments" };
function otherList() {
  const RX = window.MPR, m = {}; if (!RX) return [];
  pats().forEach(p => sessOf(p.id).forEach(s => Object.entries(s.w?.oth || {}).forEach(([g, v]) => { const t = String(v || "").trim(); if (!t) return; const pf = RX.profileOf(p), k = pf + "|" + g + "|" + t.toLowerCase(); const o = m[k] ||= { k, pf, g, t, n: 0, last: "" }; o.n++; if (s.date > o.last) o.last = s.date; })));
  return Object.values(m).sort((a, b) => b.n - a.n || b.last.localeCompare(a.last));
}
function rehabReview(care, from, now) {
  const RX = window.MPR; if (!RX) return "";
  const rows = {}, ev = [], fs = [];
  /* only sessions saved with the wrap-up cards (wv): records from before the update had no cards to fill, so they never count as missing */
  care.forEach(p => sessOf(p.id).filter(s => s.date >= from && s.date <= now && s.attendance === "Present" && s.wv).forEach(s => {
    const t = s.therapist || "—", o = rows[t] ||= { t, n: 0, ok: 0, miss: {} }, c = RX.complete(p, s); o.n++;
    if (c.ok) o.ok++; else c.miss.forEach(m => { o.miss[m[0]] = (o.miss[m[0]] || 0) + 1; });
    RX.events(s).forEach(e => ev.push({ p, d: s.date, e })); RX.firsts(s).forEach(f => fs.push({ p, d: s.date, f }));
  }));
  const T = Object.values(rows).sort((a, b) => a.ok / a.n - b.ok / b.n), ol = otherList(), pick = new Set(store.get("set/otherPick")?.keys || []);
  return `<div class="grid g2" style="margin-top:18px">
    <section class="card"><h2>After-therapy wrap-ups</h2><p class="muted small">Last 4 weeks · complete means every key tap was made</p>${T.length ? `<div class="tw"><table class="t"><thead><tr><th scope="col">Therapist</th><th scope="col" class="n">Sessions</th><th scope="col">Complete</th><th scope="col">Missed most often</th></tr></thead><tbody>${T.map(o => `<tr><td>${esc(o.t)}</td><td class="n">${o.n}</td><td>${pctChip(Math.round(o.ok * 100 / o.n))}</td><td>${esc(Object.entries(o.miss).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, n]) => `${k.toLowerCase()} (${n})`).join(", ") || "—")}</td></tr>`).join("")}</tbody></table></div>` : '<p class="muted">No wrap-ups yet. They arrive once therapists start using the new cards.</p>'}</section>
    <section class="card"><h2>Milestones and safety</h2><p class="muted small">Last 4 weeks</p>
      ${fs.length ? `<h3>★ First-time moments (${fs.length})</h3><ol class="mtl">${fs.sort((a, b) => b.d.localeCompare(a.d)).slice(0, 12).map(x => `<li><b>${esc(niceS(x.d))}</b> <a href="#patient/${esc(x.p.id)}">${esc(dn(x.p))}</a> · ${esc(x.f)}</li>`).join("")}</ol>` : '<p class="muted">No first-time moments recorded yet.</p>'}
      <h3>⚠ Safety events (${ev.length})</h3>${ev.length ? `<ul class="mtl">${ev.sort((a, b) => b.d.localeCompare(a.d)).slice(0, 12).map(x => `<li><b>${esc(niceS(x.d))}</b> <a href="#patient/${esc(x.p.id)}">${esc(dn(x.p))}</a> · ${esc(x.e)}</li>`).join("")}</ul>` : '<p class="muted">None recorded.</p>'}</section>
  </div>
  <section class="card"><div class="row between"><h2>Therapists' own words</h2>${ol.length ? `<button class="btn sm" data-act="otherCopy">Copy the chosen list</button>` : ""}</div>
    <p class="muted small">What therapists typed under "Other" in the wrap-up. Tick the ones that should become a button for everyone at the next app update, then copy the list. Check that no names are in it before you share it.</p>
    ${ol.length ? `<div class="tw"><table class="t"><thead><tr><th scope="col">Add</th><th scope="col">Typed</th><th scope="col">Where</th><th scope="col">Profile</th><th scope="col" class="n">Times</th></tr></thead><tbody>${ol.slice(0, 60).map(o => `<tr><td><input type="checkbox" data-act="otherPick" data-k="${esc(o.k)}" aria-label="Add ${esc(o.t)} at the next update"${pick.has(o.k) ? " checked" : ""}></td><td>${esc(o.t)}</td><td>${esc(OG[o.g] || o.g)}</td><td>${esc(RX.PROFILES[o.pf]?.name || o.pf)}</td><td class="n">${o.n}</td></tr>`).join("")}</tbody></table></div>` : '<p class="muted">Nothing typed under "Other" yet.</p>'}</section>`;
}
function docProgress(id, from, to, title, periodTxt, phrase) {
  const s = stats(id, from, to), p = s.p, last = s.notes[s.notes.length - 1] || {}, ref = rid(title, id, from, to);
  const nowV = s.daily.length ? s.daily[s.daily.length - 1].v : null, startV = s.daily.length > 1 ? s.daily[0].v : null;
  const painNow = s.pain.length ? s.pain[s.pain.length - 1].v : null, monthly = /^Monthly/.test(title), goals = goalsBlock(p, s, "progress");
  return `<article class="doc prem" data-type="progress" data-ref="${esc(id)}">${letterhead(p.clinic)}
  ${band(title, periodTxt, ref)}
  <div class="top2">${idBlock(p, [["In care since", nice(p.startDate || sessOf(id)[0]?.date)]])}${heroOutcome(nowV, startV, s.change, s.overall, "Start of period", "Now")}</div>
  <div class="sumb">${ed("summary", autoSummary(p, s, phrase || "in " + periodTxt))}</div>
  <div class="kpi">${kpi("Sessions attended", `${s.present.length}${s.planned ? `<small>of ${s.planned}</small>` : ""}`)}${kpi("Attendance", s.attPct === null ? "—" : s.attPct + "%")}${kpi("Therapy time", fmtH(s.minutes))}${kpi("Pain now", painNow === null ? "—" : `${painNow}<small>/ 10</small>`, s.painChange ? `${s.painChange < 0 ? "Down" : "Up"} ${Math.abs(s.painChange)} in this period` : "")}${kpi("Outcome change", changeTxt(s.change))}</div>
  ${cvLine(s.present)}
  <h2>Progress at a glance</h2>${rehabDoc(p, sessOf(id).filter(x => x.date >= from && x.date <= to))}${measList(s.meas, "first", "last", "Start", "Now")}
  ${trendCharts(s)}
  <div class="two"><div><h2>Attendance</h2>${attCal(s.ss, from, to)}</div><div>${goals || `<h2>Therapy given</h2>${chips(s.acts)}`}</div></div>
  <div class="two">${goals ? `<div><h2>Therapy given</h2>${chips(s.acts)}</div>` : ""}<div><h2>Home exercises</h2>${hepTable(s.ex, false)}</div></div>
  ${notesBlock(s.notes)}
  <div class="two"><div><h2>${monthly ? "Plan for next month" : "Plan from here"}</h2>${ed("plan", last.next || "Continue the current programme and review goals.")}</div><div><h2>Message for family / patient</h2>${ed("message", last.comments || "Please continue the home exercises every day and attend all sessions.")}</div></div>
  ${sigs(therapistsOf(p).join(", "))}${foot(ref)}</article>`;
}
function docDischarge(id) {
  const all = sessOf(id), p = P(id), first = all[0]?.date || p.startDate || today(), last = all.filter(s => s.attendance === "Present").pop()?.date || today();
  const s = stats(id, first, last), lastWk = s.notes[s.notes.length - 1] || {}, dd = p.dischargeDate || last, ref = rid("Discharge Summary", id, first, dd);
  const weeks = Math.max(1, Math.ceil(((parse(last) - parse(first)) / 864e5 + 1) / 7)), sc = s.meas.filter(m => m.sc !== "mas");
  const admV = avg(sc.filter(m => m.base).map(m => m.base.v)), disV = avg(sc.filter(m => m.lastEver).map(m => m.lastEver.v)), ch = admV !== null && disV !== null ? disV - admV : null;
  return `<article class="doc prem" data-type="discharge" data-ref="${esc(id)}">${letterhead(p.clinic)}
  ${band("Discharge Summary", `${nice(p.startDate || first)} – ${nice(dd)}`, ref, "dis")}
  <div class="top2">${idBlock(p, [["Admitted", nice(p.startDate || first)], ["Discharged", nice(dd)]])}${heroOutcome(disV, admV, ch, s.overall, "Admission", "At discharge")}</div>
  <div class="kpi">${kpi("Sessions attended", String(s.present.length))}${kpi("Weeks of care", String(weeks))}${kpi("Therapy time", fmtH(s.minutes))}${kpi("Attendance", s.attPct === null ? "—" : s.attPct + "%")}${kpi("Outcome change", changeTxt(ch))}</div>
  <div class="two"><div><h2>Reason for discharge</h2>${ed("reason", p.closed ? [p.closed.reason, p.closed.result && "Result: " + p.closed.result.toLowerCase(), p.closed.note].filter(Boolean).join(". ") + "." : "Goals achieved; continuing with a home programme.")}</div><div><h2>Condition at discharge</h2>${ed("condition", [lastWk.overall, lastWk.functional].filter(Boolean).join(" ") || autoSummary(p, s, "during treatment"))}</div></div>
  ${cvLine(s.present)}
  <h2>Outcome: admission and discharge</h2>${rehabDoc(p, all)}${measList(s.meas, "base", "lastEver", "Admission", "Discharge")}
  ${trendCharts(s)}
  ${goalsBlock(p, s, "discharge")}
  <h2>Treatment provided</h2><p class="tp">${esc(fieldName(p.field))}</p>${chips(s.acts)}
  <h2>Home exercise programme</h2>${s.ex.length ? hepTable(s.ex, true) : ""}${ed("hep", s.ex.length ? "Do these exercises once or twice a day. Stop and call us if pain increases." : "Home exercises as taught by the therapist.")}
  <h2>Advice and follow-up</h2>${ed("advice", "Review in 4 weeks, or sooner if any problem returns. Call the clinic to book.")}
  ${sigs(therapistsOf(p).join(", "))}${foot(ref)}</article>`;
}
function docAttendance(id, from, to) {
  const s = stats(id, from, to), p = s.p;
  return `<article class="doc" data-type="attendance" data-ref="${esc(id)}">${letterhead(p.clinic)}
  ${dtitle("Attendance Summary", `${esc(nice(from))} – ${esc(nice(to))}`)}
  ${idBlock(p)}
  <div class="stmt">${ed("stmt", `This is to confirm that ${realOf(p) || (isCode(p.name) ? "the patient named above" : p.name)} attended ${plural(s.present.length, "therapy session")} (${s.minutes} minutes in total) at ${short(p.clinic)} between ${nice(from)} and ${nice(to)}.`)}</div>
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
  <h2>Patients</h2><table class="dt"><thead><tr><th>Patient</th><th>Therapy</th><th class="n">Sessions</th><th class="n">Minutes</th><th>Trend</th></tr></thead><tbody>${s.pids.map(id => { const p = P(id) || {}, ps = s.present.filter(x => x.patientId === id); return `<tr><td>${esc(dn(p))}</td><td>${esc(fieldName(p.field))}</td><td class="n">${ps.length}</td><td class="n">${ps.reduce((a, x) => a + (Number(x.duration) || 0), 0)}</td><td>${esc(stats(id, from, to).overall)}</td></tr>`; }).join("") || '<tr><td colspan="5">No sessions.</td></tr>'}</tbody></table>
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
  <h2>Patients</h2><table class="dt"><thead><tr><th>Patient</th><th>Therapy</th><th>Therapist</th><th class="n">Sessions</th><th class="n">Attendance</th><th>Trend</th></tr></thead><tbody>${rows.map(({ p, s }) => `<tr><td>${esc(dn(p))}</td><td>${esc(fieldName(p.field))}</td><td>${esc(therapistsOf(p).join(", "))}</td><td class="n">${s.present.length}</td><td class="n">${s.attPct === null ? "—" : s.attPct + "%"}</td><td>${esc(s.overall)}</td></tr>`).join("") || '<tr><td colspan="6">No patients this month.</td></tr>'}</tbody></table>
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
  const who = ids.length === 1 ? (t === "therapist" ? store.get("thr/" + ids[0])?.name : t === "clinic" ? short(ids[0]) : dn(P(ids[0]))) : plural(ids.length, t === "therapist" ? "therapist" : t === "clinic" ? "clinic" : "patient");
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
  const go2 = () => { window.print(); log("print", `Printed: ${EDIT?.title || "report"}`); markDs(); };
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
  if (tab === "ses") { const out = []; idx().own.forEach(list => list.forEach(s => { if (s.date >= from && s.date <= to && okT(slug(s.therapist)) && okC(s.clinic)) out.push(s); })); out.sort((a, b) => b.date.localeCompare(a.date)); return { head: ["Date", "Patient", "Therapy", "Therapist", "Compensating for", "Clinic", "Attendance", "Minutes", "Status", "Notes"], rows: out.map(s => [`${dayName(s.date)} ${nice(s.date)}`, dn(P(s.patientId) || {}), fieldName(s.field), s.therapist || "", s.cover || "", short(s.clinic), s.attendance, s.attendance === "Present" ? String(s.duration || "") : "", s.status || "", s.remarks || ""]) }; }
  if (tab === "cover") {
    const rows = [], g = {};
    leaveDays(from, to).filter(l => okT(l.slug) && (!UI.logClinic || l.clinic === UI.logClinic || (l.src === "note" && (store.get("thr/" + l.slug)?.clinics || []).includes(UI.logClinic)))).forEach(l => rows.push([l.date, `${dayName(l.date)} ${nice(l.date)}`, l.name, l.kind === "full" ? "Leave (full day)" : "Leave (half day)", [l.by && "Compensated by " + l.by, l.note, l.src === "note" ? "noted in REPORTS Admin" : l.src === "both" ? "phone and REPORTS Admin" : ""].filter(Boolean).join(" · ")]));
    idx().own.forEach((list, pid) => list.forEach(s => { if (!s.cover || s.date < from || s.date > to || !okT(slug(s.therapist)) || !okC(s.clinic)) return; const k = s.date + "|" + slug(s.therapist) + "|" + nameToks(s.cover).join("-"), o = g[k] ||= { d: s.date, by: s.therapist || "", for: s.cover, p: new Set(), n: 0, m: 0 }; o.p.add(dn(P(pid) || {})); if (s.attendance === "Present") { o.n++; o.m += Number(s.duration) || 0; } }));
    Object.values(g).forEach(o => rows.push([o.d, `${dayName(o.d)} ${nice(o.d)}`, o.by, "Compensating for " + o.for, `${[...o.p].join(", ")} · ${plural(o.n, "session")} · ${o.m} min`]));
    rows.sort((a, b) => b[0].localeCompare(a[0]) || a[3].localeCompare(b[3]));
    return { head: ["Date", "Therapist", "What", "Details"], rows: rows.map(r => r.slice(1)) };
  }
  if (tab === "pdf") return { head: ["File", "Added", "From", "Clinic", "Week", "Reports"], rows: store.all("pkt").sort((a, b) => b.added.localeCompare(a.added)).map(k => [k.src === "inbox" ? `<span class="chip">📡 Automatic</span> ${esc(k.file)}` : `<button class="btn sm" data-act="openPdf" data-h="${esc(k.hash)}">Open</button> ${esc(k.file)}`, `${nice(k.added.slice(0, 10))} ${hm(k.added)}`, k.kind === "cover" ? `${k.by} (compensated for ${k.coverFor})` : k.by, short(k.clinic), weekLabel(k.week), k.names.join(", ")]) };
  return { head: ["When", "What", "Details"], rows: store.all("log").sort((a, b) => b.at.localeCompare(a.at)).map(l => [`${nice(l.at.slice(0, 10))} ${hm(l.at)}`, ({ import: "PDF added", print: "Printed", save: "Saved", edit: "Edited", discharge: "Discharged", backup: "Backup", restore: "Restore", lock: "Passcode", review: "Reviewed", leave: "Leave", folder: "Folder", key: "Backup key", brain: "Brain" })[l.t] || l.t, l.text]) };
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
  <section class="card"><h2>About</h2><p class="muted">REPORTS Admin reads the weekly PDFs that therapists send from the REPORTS phone app. Nothing is sent anywhere unless you connect the Brain to your own private GitHub repository; then only records without names go there. There is no AI: the clinical review uses simple rules on your records. Version 2.</p>
    <details><summary>Erase everything on this laptop</summary><p>Removes every record, PDF and setting from this laptop. Download a backup first.</p><div class="row"><label for="eraseT" class="sr">Type ERASE</label><input id="eraseT" placeholder="Type ERASE" style="max-width:220px"><button class="btn red" data-act="erase">Erase</button></div></details></section>`;
}
async function backup(withPdf) {
  toast("Preparing backup…");
  const docs = {}; store.each((k, v) => { if (k !== "set/lock") docs[k] = v; });
  const files = {};
  if (withPdf) for (const [k, b] of await store.allFiles()) if (b instanceof Blob) files[k] = b64(new Uint8Array(await b.arrayBuffer()));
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
  brainConnect: () => connectBrain(),
  brainSync: () => syncBrain(true),
  brainOff: async () => { if (!(await ask("Disconnect the brain?", "<p>REPORTS Admin forgets the access token. Everything already in your repository stays there.</p>", "Disconnect"))) return; await saveBrain({ tok: null, err: "" }); log("brain", "Disconnected the brain repository"); toast("Disconnected"); render(); },
  brainZip: async () => { toast("Preparing the ZIP…"); const r = await buildBrain(); downloadBlob(zipStore(Object.entries(r.files).sort((a, b) => a[0].localeCompare(b[0])).map(([n, t]) => ["motionplus-brain/" + n, t])), `MotionPlus brain ${today()}.zip`); log("brain", `Brain ZIP downloaded (${plural(r.counts.patients, "patient")})`); },
  ibxMain: async el => {
    const I = window.MPI, repo = $("#ibRepo").value.trim().replace(/^https?:\/\/github\.com\//, "").replace(/\.git$/, "").replace(/\/+$/, ""), useB = !!$("#ibUseB")?.checked, lt = ($("#ibTok")?.value || "").trim(), pt = $("#ibPTok").value.trim(), B = brainCfg();
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return toast("Type the repository as owner/name, for example josesyson-physio/therapy_inbox");
    if (!pt) return toast("Paste the token for phones");
    IBX.busy = true; el.disabled = true; let done = false;
    try {
      const tok = useB && B.tok ? await unseal(B.tok) : lt; if (!tok) throw new Error("Paste this laptop's token");
      const r1 = await I.gh(repo, tok, "GET", ""); if (!r1.ok) throw new Error("This laptop's token: " + I.words(r1));
      if (r1.j?.private === false) throw new Error("This repository is public. Make it private on GitHub first.");
      const r2 = await I.gh(repo, pt, "GET", ""); if (!r2.ok) throw new Error("Token for phones: " + I.words(r2));
      const k = await I.newKeys();
      const w = await I.gh(repo, pt, "PUT", `/contents/keys/main-${k.kid}.json`, { message: "REPORTS Admin: main laptop key", content: I.b64(new TextEncoder().encode(JSON.stringify({ kid: k.kid, pub: k.pub, n: "Dr. Jose", role: "main", at: new Date().toISOString() }, null, 2))) });
      if (!w.ok) throw new Error("Token for phones can't write: " + I.words(w));
      await saveIbx({ repo, role: "main", useBrain: !!(useB && B.tok), tok: useB && B.tok ? null : await seal(lt), ptok: await seal(pt), kid: k.kid, pub: k.pub, jwk: await seal(JSON.stringify(k.jwk)), clinics: Object.keys(I.CLN), approved: {}, pending: {}, ignored: {}, at: new Date().toISOString(), err: "" });
      log("inbox", "Automatic inbox connected: " + repo); toast("Inbox connected. Show each clinic its QR"); done = true;
    } catch (e) { toast(e.message || String(e)); }
    finally { IBX.busy = false; if (done) { render(); syncInbox(false); } else el.disabled = false; }
  },
  ibxSync: async () => { await syncInbox(true); },
  ibxOff: async () => { if (!(await ask("Disconnect the inbox?", "<p>This laptop stops reading new records. The keys are forgotten, so phones need a new QR if you connect again. Records already here stay.</p>", "Disconnect"))) return; await store.put("set/inbox", { repo: "" }); log("inbox", "Automatic inbox disconnected"); toast("Inbox disconnected"); render(); },
  ibxQR: async el => {
    const L = el.dataset.c; try { IBX.link = await ibxLink(L); } catch { return toast("Unlock REPORTS Admin first"); }
    await ask(`${cName(L)}: scan once in REPORTS`, `<div class="ibqr">${qrSvg(IBX.link)}</div><p class="muted small">On the phone: REPORTS → My account → <b>Scan clinic QR</b>, or point the phone's camera at it. Opens on: ${esc(ibxReaders(L).map(r => r.n).join(", "))}.</p><p><button class="btn sm" data-act="ibxCopy">Copy the setup link</button></p><p class="muted small">Show this in person. It holds the phones' inbox token, so don't post it in a group.</p>`, "Done", "Close");
  },
  ibxCopy: async () => { try { await navigator.clipboard.writeText(IBX.link); toast("Setup link copied. Send it only to that therapist"); } catch { prompt("Copy the setup link", IBX.link); } },
  ibxFile: async el => {
    const X = ibxCfg(), L = el.dataset.c, I = window.MPI;
    const code = I.code("MPA1.", { r: X.repo, t: await unseal(X.ptok), c: L, main: { kid: X.kid, pub: X.pub, n: "Dr. Jose" } });
    downloadBlob(new Blob([JSON.stringify({ f: "mp-admin-setup/1", clinic: I.CLN[L], note: "Open this file in REPORTS Admin → Inbox on the clinic admin's laptop. Keep it private: it contains the inbox token.", code }, null, 2)], { type: "application/json" }), `REPORTS Admin setup - ${cName(L)}.json`);
    log("inbox", `Setup file made for the ${cName(L)} admin laptop`); toast("Setup file saved. Give it only to that clinic's admin");
  },
  ibxApprove: async el => { const X = ibxCfg(), k = X.pending?.[el.dataset.k]; if (!k) return; const pend = { ...X.pending }; delete pend[k.kid]; await saveIbx({ approved: { ...(X.approved || {}), [k.kid]: k }, pending: pend }); log("inbox", `Approved the ${cName(k.clinic)} admin laptop`); toast("Approved. Show that clinic's QR to the phones again so they include it"); render(); },
  ibxIgnore: async el => { const X = ibxCfg(), k = X.pending?.[el.dataset.k]; if (!k) return; const pend = { ...X.pending }; delete pend[k.kid]; await saveIbx({ ignored: { ...(X.ignored || {}), [k.kid]: 1 }, pending: pend }); toast("Ignored"); render(); },
  ibxRemove: async el => { const X = ibxCfg(), ap = { ...(X.approved || {}) }, k = ap[el.dataset.k]; if (!k) return; delete ap[k.kid]; await saveIbx({ approved: ap, ignored: { ...(X.ignored || {}), [k.kid]: 1 } }); log("inbox", `Removed the ${cName(k.clinic)} admin laptop`); toast("Removed. Show the clinic's QR again so phones stop locking for it"); render(); },
  otherPick: async el => { const k = el.dataset.k, cur = new Set(store.get("set/otherPick")?.keys || []); if (el.checked) cur.add(k); else cur.delete(k); await store.put("set/otherPick", { keys: [...cur] }); toast(el.checked ? "Added to the list for the next update" : "Removed from the list"); },
  otherCopy: async () => { const RX = window.MPR, pick = new Set(store.get("set/otherPick")?.keys || []), l = otherList().filter(o => pick.has(o.k)); if (!l.length) return toast("Tick at least one first"); const txt = "Add to the REPORTS wrap-up buttons:\n" + l.map(o => `- ${RX.PROFILES[o.pf]?.name || o.pf} · ${OG[o.g] || o.g}: ${o.t} (${plural(o.n, "time")})`).join("\n"); try { await navigator.clipboard.writeText(txt); toast("Copied. Paste it into your message"); } catch { prompt("Copy this list", txt); } },
  revFlags: async el => { const p = P(el.dataset.id); if (!p) return; const f = flagsOf(p), until = addDays(today(), 14); if (!f.length) return; await store.putMany(f.map(x => ["rev/" + p.id + "_" + x.k, { k: x.k, at: new Date().toISOString(), until }])); log("review", `Reviewed ${dn(p)}: ${f.map(x => FLAGS[x.k].t).join(", ")}`); toast("Marked reviewed. Hidden for 2 weeks"); render(); },
  chk: async el => { const k = el.dataset.k; await store.put("chk/" + k, { at: new Date().toISOString() }); log("review", `Leave check marked checked: ${k.split("|").slice(0, 2).join(" ")}`); toast("Marked checked"); render(); },
  noteLeave: el => noteLeave(el.dataset || {}),
  delNote: async el => { const n = store.get("lvn/" + el.dataset.k); if (!n) return; if (!(await ask("Remove this leave note?", `<p>${esc(n.name)} · ${esc(dayName(n.date))} ${esc(nice(n.date))}</p><p class="muted">Leave that the phone recorded stays.</p>`, "Remove"))) return; await store.del("lvn/" + el.dataset.k); log("leave", `Leave note removed: ${n.name}, ${nice(n.date)}`); toast("Leave note removed"); render(); },
  join: async el => { const c = P(el.dataset.id), to = $("#jn_" + CSS.escape(el.dataset.id))?.value; if (!c || !to) return; await store.put("pat/" + c.id, { ...c, linkTo: to }); dirty(); log("edit", to === "none" ? `Kept the compensated record ${c.name} as a separate patient` : `Joined the compensated record ${c.name} to ${P(to)?.name || "a patient"}`); toast(to === "none" ? "Kept as a separate patient" : "Joined. Its sessions now count in the patient's reports"); render(); },
  lvWeek: el => { UI.lvWeek = el.dataset.d; render(); },
  tbl: el => { const t = document.getElementById(el.getAttribute("aria-controls")); if (!t) return; const on = el.getAttribute("aria-expanded") !== "true"; el.setAttribute("aria-expanded", String(on)); t.hidden = !on; el.textContent = on ? "Hide table" : "Show as table"; },
  addRev: async el => { const p = P(el.dataset.id), d = $("#pnRevD")?.value; if (!p || !/^\d{4}-\d{2}-\d{2}$/.test(d || "")) return toast("Choose the date of the doctor's review"); if (d > today()) return toast("The review date can't be in the future"); await store.put("pat/" + p.id, { ...p, docRev: [...new Set([...(p.docRev || []), d])].sort() }); log("edit", `Doctor's review on ${nice(d)} added for ${p.name}`); toast("Doctor's review added"); render(); },
  delRev: async el => { const p = P(el.dataset.id); if (!p) return; await store.put("pat/" + p.id, { ...p, docRev: (p.docRev || []).filter(x => x !== el.dataset.d) }); log("edit", `Doctor's review on ${nice(el.dataset.d)} removed for ${p.name}`); toast("Review removed"); render(); },
  focusName: () => { const i = $("#pnReal"); if (i) { i.scrollIntoView({ block: "center" }); i.focus(); } },
  pickFolder: () => pickFolder(),
  scanNow: () => scanFolder(true, true),
  stopFolder: async () => { if (!(await ask("Stop reading the folder?", "<p>PDFs already added stay. You can choose a folder again any time.</p>", "Stop reading"))) return; FOLDER.h = null; FOLDER.perm = ""; await store.putFile("fs/dir", null); log("folder", "Stopped reading the PDF folder"); toast("Stopped reading the folder"); render(); },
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
    EDIT.savedId = id; EDIT.html = html; EDIT.dirty = false; await markDs(); log("save", `Saved: ${EDIT.title}`); toast("Saved — find it under Make reports or on the patient's page"); render();
  },
  openSaved: el => { const s = store.get("saved/" + el.dataset.id); if (!s) return; EDIT = { t: s.type, ids: s.ref ? [s.ref] : [], o: {}, html: s.html, title: s.title, savedId: s.id }; go("editor"); },
  delSaved: async el => { const s = store.get("saved/" + el.dataset.id); if (!s || !(await ask("Delete this document?", `<p>${esc(s.title)}</p><p class="muted">The patient records stay. Only this saved copy is removed.</p>`, "Delete"))) return; await store.del("saved/" + s.id); toast("Deleted"); render(); },
  markDis: async () => {
    const id = EDIT.ids[0], p = P(id); if (!p) return;
    const last = sessOf(id).filter(s => s.attendance === "Present").pop()?.date || today();
    if (!(await ask("Mark as discharged?", `<p>${esc(dn(p))} moves to <b>Discharged</b> and stops appearing in "still to come".</p><div class="f"><label for="dDate">Discharge date</label><input id="dDate" type="date" value="${esc(p.dischargeDate || last)}"></div>`, "Mark discharged"))) return;
    const dd = $("#dDate").value || last;
    await store.put("pat/" + id, { ...p, adminStatus: "discharged", dischargeDate: dd }); log("discharge", `${dn(p)} discharged on ${nice(dd)}`); toast(`${dn(p)} marked as discharged`); render();
  },
  reactivate: async el => { const p = P(el.dataset.id); await store.put("pat/" + p.id, { ...p, adminStatus: "", dischargeDate: "" }); log("edit", `${dn(p)} marked active again`); toast("Marked as active"); render(); },
  csv: () => csv(),
  backup: el => backup(!!el.dataset.pdf),
  changePin: async () => {
    const okD = await ask("Change passcode", `<div class="f"><label for="cp0">Current passcode</label><input id="cp0" type="password" inputmode="numeric"></div><div class="f" style="margin-top:8px"><label for="cp1">New passcode (4–12 digits)</label><input id="cp1" type="password" inputmode="numeric"></div><div class="f" style="margin-top:8px"><label for="cp2">Type it again</label><input id="cp2" type="password" inputmode="numeric"></div>`, "Change");
    if (!okD) return;
    const a = $("#cp0").value.trim(), b = $("#cp1").value.trim(), c = $("#cp2").value.trim();
    if (!(await checkPin(a))) return toast("The current passcode is wrong.");
    if (!okPin(b) || b !== c) return toast("New passcode: 4–12 digits, typed the same twice.");
    const BB = store.get("set/brain"); let tk = null; if (BB?.tok) { try { tk = await unseal(BB.tok, await vaultKey(a)); } catch {} }
    const XX = store.get("set/inbox"), oldK = await vaultKey(a), ib = {}; if (XX) for (const k of ["tok", "ptok", "jwk"]) if (XX[k]) { try { ib[k] = await unseal(XX[k], oldK); } catch {} }
    await setPin(b); VAULT = await vaultKey(b); if (tk) await saveBrain({ tok: await seal(tk) });
    if (Object.keys(ib).length) { const up = {}; for (const [k, v] of Object.entries(ib)) up[k] = await seal(v); await saveIbx(up); }
    log("lock", "Passcode changed"); toast("Passcode changed");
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

/* ---------- MotionPlus brain: the records without names, in your own private GitHub repository ----------
   Leaves this laptop: age, sex, therapy, clinic, diagnosis, goals, scores, pain, attendance, minutes,
   activities, exercises and notes with names removed, by month and day in care.
   Never leaves: names, patient codes, case numbers, dates of birth, exact dates, phone numbers, emails,
   admin notes, therapists' names (random IDs instead), the PDFs. The key behind the random IDs stays here. */
const brainCfg = () => setting("brain", { repo: "", branch: "", notes: true, noConsent: false, auto: true, from: "2027-01-04" });
const brainSess = id => { const f = brainCfg().from || ""; return sessOf(id).filter(s => !f || s.date >= f); };
const brainWkOk = mon => { const f = brainCfg().from || ""; return !f || addDays(mon, 6) >= f; };
const saveBrain = patch => store.put("set/brain", { ...(store.get("set/brain") || {}), ...patch });
const escRe = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const hex = u => [...new Uint8Array(u)].map(b => b.toString(16).padStart(2, "0")).join("");
async function brainSalt() { const B = store.get("set/brain") || {}; if (B.salt) return B.salt; const salt = hex(crypto.getRandomValues(new Uint8Array(32))); await saveBrain({ salt }); return salt; }
async function idMaker(salt) {
  const k = await crypto.subtle.importKey("raw", enc8.encode(salt), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]), memo = new Map();
  return async (kind, v, n) => { const key = kind + "|" + v; if (!memo.has(key)) memo.set(key, (kind === "p" ? "P-" : "T-") + hex(await crypto.subtle.sign("HMAC", k, enc8.encode(key))).slice(0, n).toUpperCase()); return memo.get(key); };
}
/* a capitalised name after a family or title word ("Mother <name>", "Mrs. <name>") is a name too */
const REL = new RegExp(`\\b(${["mother", "father", "mom", "mum", "dad", "amma", "appa", "brother", "sister", "grandmother", "grandfather", "grandma", "grandpa", "aunty", "aunt", "uncle", "wife", "husband", "son", "daughter", "guardian", "caretaker", "nanny", "teacher", "mr", "mrs", "ms", "miss", "shri", "smt", "sri"].map(w => `[${w[0].toUpperCase()}${w[0]}]${w.slice(1)}`).join("|")})\\.?\\s+[A-Z][a-z'’-]+(?:\\s+[A-Z][a-z'’-]+)?`, "g");
/* removes the patient's name and code, staff names, doctors, phone numbers, emails and dates from free text */
function scrubber(p, staff) {
  const pt = new Set(), st = new Set(), words = (s, set) => String(s || "").replace(/^\s*dr\.?\s*/i, "").split(/[\s.,;:()'"\/-]+/).filter(w => w.length >= 3 && !/^dr$/i.test(w)).forEach(w => set.add(w));
  words(realOf(p), pt); if (!isCode(p.name)) words(p.name, pt); staff.forEach(n => words(n, st));
  const codes = [isCode(p.name) ? p.name : "", p.caseId].map(x => String(x || "").trim()).filter(x => x.length >= 2);
  const re = set => { const a = [...set].filter(w => /^[\x20-\x7e]+$/.test(w)), b = [...set].filter(w => !/^[\x20-\x7e]+$/.test(w)); return [a.length ? new RegExp(`\\b(?:${a.map(escRe).join("|")})\\b`, "gi") : null, b.length ? new RegExp(b.map(escRe).join("|"), "g") : null]; };
  const [pa, pb] = re(pt), [ta, tb] = re(st);
  return t => {
    let s = String(t ?? "").trim(); if (!s) return "";
    s = s.replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[email]").replace(/\+?\d[\d\s-]{8,}\d/g, m => m.replace(/\D/g, "").length >= 10 ? "[phone]" : m)
      .replace(/\b\d{4}-\d{1,2}-\d{1,2}\b|\b\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}\b/g, "[date]");
    codes.forEach(c => { s = s.replace(new RegExp(escRe(c), "gi"), "[patient]"); });
    s = s.replace(/\bDr\.?\s+[A-Z][\w'-]*(?:\s+[A-Z][\w'-]*)?/g, "[doctor]").replace(REL, (m, r) => r + " [name]");
    [ta, tb].forEach(r => { if (r) s = s.replace(r, "[therapist]"); }); [pa, pb].forEach(r => { if (r) s = s.replace(r, "[patient]"); });
    return s;
  };
}
const DXG = [["Cerebral palsy", /cerebral palsy|\bcp\b|diplegi|quadripleg/i], ["Autism", /autis|\basd\b/i], ["Down syndrome", /down'?s? syndrome|trisomy/i], ["Developmental delay", /development(?:al)? delay|\bgdd\b|motor delay/i], ["ADHD", /adhd|attention deficit/i],
  ["Stroke", /stroke|\bcva\b|hemipare|hemipleg/i], ["Spinal cord injury", /spinal cord|\bsci\b|parapleg|tetrapleg/i], ["Parkinson's", /parkinson/i], ["Knee ligament", /\bacl\b|\bpcl\b|ligament/i], ["Osteoarthritis", /osteoarthritis|\boa\b/i],
  ["Back pain", /back pain|\blbp\b|lumbar|disc/i], ["Neck pain", /neck pain|cervical/i], ["Shoulder", /shoulder|capsulitis|rotator cuff/i], ["Ankle and foot", /ankle|plantar|achilles|foot/i], ["Fracture", /fracture/i]];
const dxGroup = d => (DXG.find(([, re]) => re.test(d || "")) || ["Other"])[0];
const sgn = v => v === null || v === undefined ? "–" : (v >= 0 ? "+" : "") + v;
const lab2 = (sc, v) => has(v) ? label(sc, v) : "–";
const DAYNAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/* builds every file of the brain from the records on this laptop */
async function buildBrain(onlyId) {
  const B = brainCfg(), mk = await idMaker(await brainSalt()), I = idx(), at = new Date().toISOString();
  const staff = [...new Set([...store.all("thr").map(t => t.name), ...(roster() || []).flatMap(b => b.names || [])].filter(Boolean))];
  const pool = pats().filter(p => (!p.coverOnly || p.linkTo === "none") && brainSess(p.id).length), okC = p => !!(p.consent || p.paperConsent);
  const list = pool.filter(p => (B.noConsent || okC(p)) && (!onlyId || p.id === onlyId)), from = B.from || "";
  const T = n => n ? mk("t", slug(n), 8) : Promise.resolve("");
  const files = {}, S = {}, W = {}, A = [], PR = [], acts = {};
  const jl = a => a.map(o => JSON.stringify(o)).join("\n") + (a.length ? "\n" : "");
  for (const p of list) {
    const id = await mk("p", p.id, 10), clean = scrubber(p, staff), ss = brainSess(p.id), d0 = ss[0].date, last = ss[ss.length - 1].date;
    const day = d => daysBetween(d0, d), wkNo = d => Math.floor(daysBetween(monday(d0), monday(d)) / 7) + 1, meas = measOf(p.id), st = stats(p.id, d0, last);
    for (const s of ss) {
      const pct = {}; meas.forEach(m => { const v = norm(m.sc, s.scores?.[m.k]); if (v !== null) pct[m.n] = Math.round(v); });
      const a = Object.keys(s.acts || {}).filter(k => s.acts[k]); if (s.attendance === "Present") a.forEach(k => { acts[k] = (acts[k] || 0) + 1; });
      const o = { pid: id, ym: ym(s.date), day: day(s.date), week: wkNo(s.date), weekday: DAYNAMES[parse(s.date).getDay()], therapist: await T(s.therapist), compensating: !!s.cover, attendance: s.attendance || "", minutes: s.attendance === "Present" ? Number(s.duration) || 0 : 0,
        scores: s.scores || {}, score_pct: pct, avg_pct: round(dayScore(p.id, s)), pain: has(s.pain) ? Number(s.pain) : null, status: s.status || "", activities: a,
        exercises: (s.exercises || []).filter(x => x.name).map(x => ({ name: clean(x.name), sets: x.sets || "", reps: x.reps || "", hold: x.hold || "", freq: x.freq || "", ...(x.lvl ? { level: clean(x.lvl) } : {}), ...(x.how ? { how_it_went: x.how } : {}), ...(x.vs ? { vs_last_time: x.vs } : {}), ...(B.notes && x.remarks ? { cue: clean(x.remarks) } : {}) })) };
      const rw = window.MPR && s.attendance === "Present" ? window.MPR.brainRow(p, s, B.notes ? clean : () => "[note]") : null; if (rw) o.rehab = rw;
      if (B.notes) o.note = clean([s.remarks, s.actNotes].filter(Boolean).join(" "));
      (S[o.ym] ||= []).push(o);
    }
    const wks = [...Object.values(I.wk.get(p.id) || {}), ...(I.linked.get(p.id) || []).flatMap(c => Object.values(I.wk.get(c) || {}))].filter(w => brainWkOk(w._mon)).sort((a, b) => a._mon.localeCompare(b._mon));
    const notes = [];
    for (const w of wks) {
      const o = { pid: id, ym: ym(w._mon), week: wkNo(w._mon), therapist: await T(w.therapist || w.handoverBy) };
      if (B.notes) [["overall", w.overall], ["functional", w.functional], ["barriers", w.barriers], ["plan", w.next], ["family_message", w.comments], ["handover", w.handover]].forEach(([k, v]) => { const c = clean(v); if (c) o[k] = c; });
      const hep = (w.hep || []).filter(x => x.name).map(x => ({ name: clean(x.name), sets: x.sets || "", reps: x.reps || "", hold: x.hold || "", freq: x.freq || "" })); if (hep.length) o.home_programme = hep;
      if (w.gp && Object.values(w.gp).some(Boolean)) o.goal_progress = Object.fromEntries(Object.entries(w.gp).filter(([, v]) => v));
      if (w.use) o.used_at_home_or_school = w.use; if (w.fam) o.family_view = Number(w.fam);
      if (w.plan && Object.values(w.plan).some(Boolean)) o.next_week_plan = Object.fromEntries(Object.entries(w.plan).filter(([, v]) => v).map(([k, v]) => [clean(k), v]));
      if (Object.keys(o).length > 4) { (W[o.ym] ||= []).push(o); notes.push(o); }
    }
    (store.get("asm/" + p.id) || []).forEach(x => { const d = String(x.date || x.at || "").slice(0, 10); if (from && !(d >= from)) return; A.push({ pid: id, tool: x.title || x.tool || "", result: String(x.big ?? x.value ?? ""), ...(B.notes && x.summary ? { summary: clean(x.summary) } : {}), day: /^\d{4}-\d{2}-\d{2}$/.test(d) ? day(d) : null }); });
    const ch = avg(st.meas.filter(m => m.sc !== "mas" && m.base && m.lastEver).map(m => m.lastEver.v - m.base.v));
    const RXp = window.MPR, pf = RXp ? RXp.profileOf(p) : "";
    const P = { pid: id, clinic: short(p.clinic), therapy: fieldName(p.field), age: Number(p.age) || null, sex: p.sex || "", diagnosis: clean(p.diagnosis), condition: p.dxk || "", condition_group: dxGroup(p.dxk ? p.dxk + " " + (p.diagnosis || "") : p.diagnosis), profile: pf, goal_type: p.goalType || "restore", side: p.side || "", stage: p.stage || "", severity: p.sev || "", consent_by: p.consentBy || "", goals: [p.goal1, p.goal2, p.goal3].filter(Boolean).map(clean),
      sessions_planned_per_week: Number(p.plan) || null, start_month: ym(d0), days_in_care: day(last), injury_to_start_days: /^\d{4}-\d{2}-\d{2}$/.test(p.injuryDate || "") ? daysBetween(p.injuryDate, d0) : null,
      status: isDischarged(p) ? "discharged" : p.active === false ? "paused" : "active", discharged_day: isDischarged(p) && p.dischargeDate ? day(p.dischargeDate) : null, consent: okC(p), therapists: await Promise.all(therapistsOf(p).map(T)),
      sessions: ss.length, attended: st.present.length, absent: st.absent.length, cancelled: st.cancelled.length, minutes: st.minutes, attendance_pct: st.attPct,
      measures: st.meas.filter(m => m.base || m.lastEver).map(m => ({ name: m.n, scale: m.sc, start: m.base?.raw ?? null, start_pct: m.base ? round(m.base.v) : null, latest: m.lastEver?.raw ?? null, latest_pct: m.lastEver ? round(m.lastEver.v) : null, change: m.base && m.lastEver ? round(m.lastEver.v - m.base.v) : null })),
      change_since_start: round(ch), outcome_last_4_weeks: stats(p.id, addDays(last, -27), last).overall,
      ...(p.closed ? { closed: { reason: p.closed.reason || "", result: p.closed.result || "", family_view: Number(p.closed.fam) || null, day: /^\d{4}-\d{2}-\d{2}$/.test(p.closed.at || "") ? day(p.closed.at) : null, ...(B.notes && p.closed.note ? { note: clean(p.closed.note) } : {}) } } : {}) };
    PR.push(P);
    const wk = trimWeeks(st.weekly), pw = w => { const v = st.pain.filter(x => x.d >= w.w && x.d <= addDays(w.w, 6)).map(x => x.v); return v.length ? round(avg(v), 1) : "–"; };
    const L = [`# Case ${id}`, "", `${P.therapy || "Therapy"} · ${P.clinic || "MotionPlus Physio"}`, [P.age ? P.age + " years" : "", P.sex].filter(Boolean).join(", ") + (P.diagnosis ? ` · ${P.diagnosis}` : ""),
      `Started ${P.start_month} · ${P.days_in_care + 1} days in care · ${P.attended} of ${P.sessions} sessions attended${P.attendance_pct !== null ? ` (${P.attendance_pct}%)` : ""} · ${round(P.minutes / 60, 1)} hours · ${P.status}`, ""];
    if (P.goals.length) L.push("## Goals", ...P.goals.map((g, i) => `${i + 1}. ${g}`), "");
    if (P.measures.length) L.push("## Outcome measures", "Scores out of 100, higher is better.", "", "| Measure | Start | Latest | Change |", "|---|---|---|---|", ...P.measures.map(m => `| ${m.name} | ${lab2(m.scale, m.start)} (${m.start_pct ?? "–"}) | ${lab2(m.scale, m.latest)} (${m.latest_pct ?? "–"}) | ${sgn(m.change)} |`), "");
    if (wk.length) L.push("## Week by week", "", "| Week | Sessions attended | Average score | Pain (0–10) |", "|---|---|---|---|", ...wk.map(w => `| ${wkNo(w.w)} | ${w.n} | ${w.v === null ? "–" : Math.round(w.v)} | ${pw(w)} |`), "");
    if (st.acts.length) L.push("## Therapy given", st.acts.slice(0, 15).map(([a, n]) => `${a} (${n})`).join(", "), "");
    if (st.ex.length) L.push("## Latest home programme", ...st.ex.map(x => `- ${clean(x.name)}: ${[x.sets && x.sets + " sets", x.reps && x.reps + " reps", x.hold && x.hold + " s hold", x.freq].filter(Boolean).join(", ") || "as taught"}`), "");
    if (notes.some(n => n.functional || n.overall || n.barriers || n.plan || n.handover)) L.push("## Therapist notes", ...notes.filter(n => n.functional || n.overall || n.barriers || n.plan || n.handover).map(n => `- Week ${n.week}: ${[n.functional || n.overall, n.barriers && "Barriers: " + n.barriers, n.plan && "Plan: " + n.plan, n.handover && "Handover: " + n.handover].filter(Boolean).join(" · ")}`), "");
    if (RXp) {
      const Pf = RXp.prof(p), wr = ss.filter(x => x.attendance === "Present" && x.w), rl = [];
      if (Pf.lad) { const lv = wr.filter(x => has(x.w.lad)); if (lv.length) rl.push(`${Pf.lad.name}${Pf.lad.inv ? " (lower is better)" : ""}: ${lv.map(x => `day ${day(x.date)} ${x.w.lad}`).join(", ")}`); }
      if (Pf.states) { const n = wr.filter(x => x.w.st1).length; if (n) rl.push(`Left the session "just right" in ${wr.filter(x => x.w.st1 === "Just right").length} of ${n} sessions`); }
      const fs = wr.flatMap(x => RXp.firsts(x).map(f => `day ${day(x.date)}: ${clean(f)}`)), ev = wr.flatMap(x => RXp.events(x).map(e => `day ${day(x.date)}: ${clean(e)}`));
      if (fs.length) rl.push("First-time moments: " + fs.join("; "));
      rl.push(ev.length ? "Safety: " + ev.join("; ") : "Safety: no problems recorded");
      const hm = wr.filter(x => x.w.home && x.w.home !== "Not given"); if (hm.length && !Pf.noHome) rl.push(`Home practice done daily at ${Math.round(hm.filter(x => x.w.home === "Done daily").length * 100 / hm.length)}% of visits`);
      if (p.closed) rl.push(`Closed: ${p.closed.reason}${p.closed.result ? ", result " + p.closed.result.toLowerCase() : ""}`);
      if (wr.length) L.push(`## Rehab (${Pf.name}, goal: ${P.goal_type})`, ...rl.map(x => "- " + x), "");
    }
    L.push(`Outcome change since start: ${sgn(P.change_since_start)} points · last 4 weeks: ${P.outcome_last_4_weeks}`, "");
    files[`cases/${id}.md`] = L.join("\n");
  }
  if (onlyId) return { files, counts: {} };
  const by = key => { const g = {}; PR.forEach(p => { const o = g[p[key] || "Other"] ||= { patients: 0, sessions: 0, attended: 0, minutes: 0, ch: [], per4: [] }; o.patients++; o.sessions += p.sessions; o.attended += p.attended; o.minutes += p.minutes; if (p.change_since_start !== null) { o.ch.push(p.change_since_start); if (p.days_in_care >= 14) o.per4.push(p.change_since_start / ((p.days_in_care + 1) / 28)); } });
    return Object.fromEntries(Object.entries(g).sort((a, b) => b[1].patients - a[1].patients || a[0].localeCompare(b[0])).map(([k, o]) => [k, { patients: o.patients, sessions: o.sessions, attendance_pct: o.sessions ? Math.round(o.attended * 100 / o.sessions) : null, therapy_hours: round(o.minutes / 60, 1), average_change: o.ch.length ? round(avg(o.ch)) : null, average_change_per_4_weeks: o.per4.length ? round(avg(o.per4), 1) : null }])); };
  const ins = { therapies: by("therapy"), conditions: by("condition_group"), clinics: by("clinic"), top_activities: Object.entries(acts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 20).map(([name, sessions]) => ({ name, sessions })) };
  const months = Object.keys(S).sort(), nS = Object.values(S).reduce((t, a) => t + a.length, 0), nW = Object.values(W).reduce((t, a) => t + a.length, 0);
  PR.sort((a, b) => a.pid.localeCompare(b.pid)); files["data/patients.jsonl"] = jl(PR);
  months.forEach(m => { files[`data/sessions/${m}.jsonl`] = jl(S[m].sort((x, y) => x.pid.localeCompare(y.pid) || x.day - y.day)); });
  Object.keys(W).sort().forEach(m => { files[`data/weeks/${m}.jsonl`] = jl(W[m].sort((x, y) => x.pid.localeCompare(y.pid) || x.week - y.week)); });
  if (A.length) files["data/assessments.jsonl"] = jl(A.sort((x, y) => x.pid.localeCompare(y.pid) || (x.day ?? 0) - (y.day ?? 0)));
  files["data/scales.json"] = JSON.stringify({ scales: SC(), therapies: store.get("meta/fields") || {} }, null, 2) + "\n";
  if (window.MPR) files["data/dictionary.json"] = JSON.stringify({ about: "What each rehab field in data/sessions means. Each session's rehab object follows its patient's profile.", profiles: window.MPR.dictionary(), session_fields: { tolerance: window.MPR.TOL, engagement: window.MPR.ENG, home_carry_over: window.MPR.HOME, exercise_how_it_went: window.MPR.HOW, exercise_vs_last_time: window.MPR.VS.map(v => v[0]), hands_on_help: Object.values(window.MPR.HELP), weekly_goal_progress: window.MPR.GP, used_at_home_or_school: window.MPR.USE, family_view: Object.fromEntries(window.MPR.FACES.map(f => [f[0], f[2]])), closing_reasons: window.MPR.CLOSE, closing_result: window.MPR.RESULT, goal_types: Object.fromEntries(window.MPR.GOALT.map(g => [g[0], g[2]])) } }, null, 2) + "\n";
  files["insights/summary.json"] = JSON.stringify(ins, null, 2) + "\n";
  const tab = (o, first) => [`| ${first} | Patients | Sessions | Attendance | Therapy hours | Average change | Change per 4 weeks |`, "|---|---|---|---|---|---|---|", ...Object.entries(o).map(([k, v]) => `| ${k} | ${v.patients} | ${v.sessions} | ${v.attendance_pct ?? "–"}% | ${v.therapy_hours} | ${sgn(v.average_change)} | ${sgn(v.average_change_per_4_weeks)} |`)].join("\n");
  files["insights/summary.md"] = [`# What the brain shows so far`, "", `${plural(PR.length, "patient")}, ${plural(nS, "session")} and ${plural(nW, "weekly note")} from ${months[0] || "–"} to ${months[months.length - 1] || "–"}. Change is in points out of 100 on each patient's outcome measures, from the first to the latest score. These are plain averages, a starting point for questions, not proof.`, "",
    "## By therapy", "", tab(ins.therapies, "Therapy"), "", "## By condition", "", tab(ins.conditions, "Condition"), "", "## By clinic", "", tab(ins.clinics, "Clinic"), "", "## Therapy used most", "", ...ins.top_activities.map(a => `- ${a.name}: ${a.sessions} sessions`), ""].join("\n");
  const counts = { patients: PR.length, sessions: nS, weeks: nW, assessments: A.length, months, first: months[0] || "", last: months[months.length - 1] || "" };
  files["README.md"] = brainReadme(counts);
  files["brain.json"] = JSON.stringify({ format: "motionplus-brain/1", made_by: "REPORTS Admin by MotionPlus Physio", updated: at, patients: counts.patients, sessions: counts.sessions, weekly_notes: counts.weeks, assessments: counts.assessments, months, privacy: "No names, patient codes, case numbers, contact details or exact dates. Patients and therapists have random IDs; the key that links them stays on the REPORTS Admin laptop." }, null, 2) + "\n";
  return { files, counts, left: pool.length - list.length, at };
}
function brainReadme(c) {
  return `# MotionPlus brain

The clinical records of MotionPlus Physio's clinics, **without names**, collected week by week by REPORTS Admin. It grows into a second brain beside Learn Anywhere: Learn Anywhere holds what the books teach; this holds what happened with real patients in our clinics.

**Keep this repository private.** REPORTS Admin stops sending if it becomes public.

So far: ${plural(c.patients, "patient")}, ${plural(c.sessions, "session")}, ${plural(c.weeks, "weekly note")}${c.first ? `, ${c.first} to ${c.last}` : ""}.

## What is here

| Path | What it holds |
|---|---|
| \`cases/P-….md\` | One readable story per patient: goals, outcome measures from start to latest, week by week scores and pain, therapy given, home programme, therapist notes |
| \`data/patients.jsonl\` | One line per patient: clinic, therapy, age, sex, diagnosis, condition group, goals, days in care, attendance, measures, change since start |
| \`data/sessions/YYYY-MM.jsonl\` | One line per session: day in care, weekday, therapist ID, attendance, minutes, raw scores and scores out of 100, pain, status, activities, exercises (with level, how it went and how it compared with last time), the after-therapy wrap-up in \`rehab\`, note |
| \`data/weeks/YYYY-MM.jsonl\` | Therapists' weekly notes: functional change, barriers, plan, message for the family, handover, home programme |
| \`data/assessments.jsonl\` | Standardised assessments: tool, result, day in care |
| \`data/scales.json\` | What every score means (assistance, participation, 1–5, Modified Ashworth, pain) |
| \`data/dictionary.json\` | The 9 condition profiles and what every wrap-up field means: ladders and their levels, repetitions, tests, patterns, safety events, first-time moments |
| \`insights/summary.md\` | Plain averages by therapy, condition and clinic, and the therapy used most |
| \`brain.json\` | Counts and the time of the last update |

## Privacy

- **Never sent:** patient names, patient codes, case numbers, dates of birth, exact dates, phone numbers, emails, admin notes, therapists' names, the weekly PDFs.
- Patients have IDs like \`P-3F9A12BC0D\` and therapists like \`T-7C21A9E4\`. The key behind them stays on the REPORTS Admin laptop, so nobody can turn an ID back into a person from this repository.
- Dates are shown as the month and the **day in care** (day 0 is the first session).
- In notes, the names REPORTS Admin knows (the patient, staff), doctors' names, phone numbers, emails and dates are replaced with [patient], [therapist], [doctor], [phone], [email], [date].
- By default only patients with consent recorded (on the phone, or a paper form) are included.
- Old versions stay in the repository's history. To remove everything, delete the repository on GitHub.

## Using it after six months

Open this repository with Claude (or another AI) and ask, for example:

- Which therapies and activities go with the biggest change for children with cerebral palsy in the first 12 weeks?
- How many weeks does it usually take to reach Supervision on standing balance?
- Which barriers do therapists note most often when progress stops?
- How does attendance relate to change per 4 weeks?

Treat every answer as a question to study further: these are records from routine care, not a trial.
`;
}
/* git's own fingerprint of a file, so only changed files are sent */
async function gitSha(text) { const b = enc8.encode(text), h = enc8.encode(`blob ${b.length}\0`), u = new Uint8Array(h.length + b.length); u.set(h); u.set(b, h.length); return hex(await crypto.subtle.digest("SHA-1", u)); }

/* the GitHub token is locked with a key made from your passcode; it opens only while REPORTS Admin is unlocked */
let VAULT = null;
async function vaultKey(pin) {
  let v = store.get("set/vault"); if (!v?.salt) { v = { salt: b64(crypto.getRandomValues(new Uint8Array(16))) }; await store.put("set/vault", v); }
  const k = await crypto.subtle.importKey("raw", enc8.encode(pin), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: unb64(v.salt), iterations: 210000 }, k, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function seal(text, key = VAULT) { const iv = crypto.getRandomValues(new Uint8Array(12)); return { iv: b64(iv), ct: b64(new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc8.encode(text)))) }; }
async function unseal(box, key = VAULT) { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(box.iv) }, key, unb64(box.ct))); }

/* talking to GitHub (free; only your own private repository) */
async function gh(tok, path, method = "GET", body) {
  let r;
  try { r = await fetch("https://api.github.com" + path, { method, cache: "no-store", headers: { Accept: "application/vnd.github+json", Authorization: "Bearer " + tok, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }); }
  catch { throw Object.assign(new Error("Can't reach GitHub. Check the internet connection and try again."), { code: "net" }); }
  const j = await r.json().catch(() => null);
  if (!r.ok) throw Object.assign(new Error(j?.message || `GitHub answered ${r.status}`), { status: r.status });
  return j;
}
const ghWords = e => e.code ? e.message : e.status === 401 ? "GitHub didn't accept the token. It may have expired: make a new one and paste it here." : e.status === 403 ? "The token can't write to this repository. Give it Contents: Read and write, for this repository only." : e.status === 404 ? "Repository not found. Check the name, and that the token was made for this repository." : e.status === 409 || e.status === 422 ? "GitHub couldn't take the update just now. Try again in a minute." : e.message || String(e);
const BR = { busy: false, t: null };
const brainOn = () => { const B = brainCfg(); return !!(B.repo && B.tok); };
const scheduleBrain = (ms = 8000) => { if (!brainOn() || brainCfg().auto === false || !VAULT) return; clearTimeout(BR.t); BR.t = setTimeout(() => syncBrain(false), ms); };
async function syncBrain(loud = false) {
  const B = brainCfg();
  if (!B.repo || !B.tok) { if (loud) toast("Connect your private repository first"); return null; }
  if (!VAULT || LOCK.on) { if (loud) toast("Unlock REPORTS Admin first"); return null; }
  if (BR.busy) { if (loud) toast("The brain is already updating"); return null; }
  BR.busy = true; if (hereIs("brain")) render();
  let res = null;
  try {
    let tok; try { tok = await unseal(B.tok); } catch { throw Object.assign(new Error("The token can't be opened on this laptop. Paste it again below."), { code: "tok" }); }
    const [o, r] = B.repo.split("/"), base = `/repos/${encodeURIComponent(o)}/${encodeURIComponent(r)}`, repo = await gh(tok, base);
    if (repo.private !== true) throw Object.assign(new Error("This repository is public, so nothing was sent. Make it private on GitHub (Settings → Danger zone → Change visibility), then try again."), { code: "public" });
    if (repo.permissions && repo.permissions.push === false) throw Object.assign(new Error("no push"), { status: 403 });
    const branch = B.branch || repo.default_branch || "main", refP = `${base}/git/ref/heads/${encodeURIComponent(branch)}`, { files, counts } = await buildBrain();
    let ref = await gh(tok, refP).catch(e => { if (e.status === 404 || e.status === 409) return null; throw e; });
    if (!ref) { await gh(tok, `${base}/contents/README.md`, "PUT", { message: "Start the MotionPlus brain", content: b64(enc8.encode(files["README.md"])), branch }); ref = await gh(tok, refP); }
    const head = ref.object.sha, cm = await gh(tok, `${base}/git/commits/${head}`), tr = await gh(tok, `${base}/git/trees/${cm.tree.sha}?recursive=1`);
    const remote = new Map((tr.tree || []).filter(t => t.type === "blob").map(t => [t.path, t.sha])), ent = [];
    for (const [path, text] of Object.entries(files)) if (path !== "brain.json" && remote.get(path) !== await gitSha(text)) ent.push({ path, mode: "100644", type: "blob", content: text });
    for (const path of remote.keys()) if (/^(data|cases|insights)\//.test(path) && !(path in files)) ent.push({ path, mode: "100644", type: "blob", sha: null });
    if (ent.length) {
      ent.push({ path: "brain.json", mode: "100644", type: "blob", content: files["brain.json"] });
      const nt = await gh(tok, `${base}/git/trees`, "POST", { base_tree: cm.tree.sha, tree: ent });
      const nc = await gh(tok, `${base}/git/commits`, "POST", { message: `Brain update ${today()}: ${plural(counts.patients, "patient")}, ${plural(counts.sessions, "session")}`, tree: nt.sha, parents: [head] });
      await gh(tok, `${base}/git/refs/heads/${encodeURIComponent(branch)}`, "PATCH", { sha: nc.sha });
      res = { changed: ent.length - 1, sha: nc.sha };
    } else res = { changed: 0, sha: head };
    await saveBrain({ branch, last: { at: new Date().toISOString(), ...res, counts }, err: "" });
    log("brain", res.changed ? `Brain updated in ${B.repo}: ${plural(res.changed, "file")} changed (${plural(counts.patients, "patient")}, ${plural(counts.sessions, "session")})` : `Brain checked in ${B.repo}: already up to date`);
    if (loud || res.changed) toast(res.changed ? `Brain updated: ${plural(res.changed, "file")} changed` : "The brain is already up to date");
  } catch (e) { const msg = ghWords(e); await saveBrain({ err: msg, errAt: new Date().toISOString() }); log("brain", "Brain update failed: " + msg); if (loud) toast(msg); }
  BR.busy = false; if (hereIs("brain")) render();
  return res;
}
async function connectBrain() {
  const repo = ($("#brRepo")?.value || "").trim().replace(/^https?:\/\/github\.com\//i, "").replace(/\.git$/i, "").replace(/\/+$/, ""), tok = ($("#brTok")?.value || "").trim();
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return toast("Type the repository as owner/name, for example josesyson-physio/motionplus-brain");
  if (tok.length < 20) return toast("Paste the access token you made on GitHub");
  if (!VAULT) return toast("Unlock REPORTS Admin first");
  BR.busy = true; toast("Checking the repository…");
  try {
    const [o, r] = repo.split("/"), info = await gh(tok, `/repos/${encodeURIComponent(o)}/${encodeURIComponent(r)}`);
    if (info.private !== true) throw Object.assign(new Error("This repository is public. Make it private on GitHub first (Settings → Danger zone → Change visibility)."), { code: "public" });
    if (info.permissions && info.permissions.push === false) throw Object.assign(new Error("no push"), { status: 403 });
    await saveBrain({ repo: info.full_name || repo, branch: info.default_branch || "main", tok: await seal(tok), err: "", connectedAt: new Date().toISOString() });
    log("brain", `Connected the private repository ${info.full_name || repo}`); BR.busy = false; render(); await syncBrain(true);
  } catch (e) { BR.busy = false; toast(ghWords(e)); }
}
/* a ZIP of the brain to keep anywhere, no GitHub needed (stored, not compressed) */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function zipStore(list) {
  const crc = u => { let c = 0xffffffff; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const d = new Date(), dt = ((((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) * 65536 + ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1))) >>> 0;
  const out = [], cen = []; let off = 0;
  for (const [name, text] of list) {
    const nm = enc8.encode(name), data = enc8.encode(text), c = crc(data), lh = new DataView(new ArrayBuffer(30)), ch = new DataView(new ArrayBuffer(46));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint32(10, dt, true); lh.setUint32(14, c, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, nm.length, true);
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint32(12, dt, true); ch.setUint32(16, c, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, nm.length, true); ch.setUint32(42, off, true);
    out.push(new Uint8Array(lh.buffer), nm, data); cen.push(new Uint8Array(ch.buffer), nm); off += 30 + nm.length + data.length;
  }
  const size = cen.reduce((t, u) => t + u.length, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, list.length, true); end.setUint16(10, list.length, true); end.setUint32(12, size, true); end.setUint32(16, off, true);
  return new Blob([...out, ...cen, new Uint8Array(end.buffer)], { type: "application/zip" });
}

/* ---------- a folder that REPORTS Admin reads by itself (Chrome or Edge on a laptop; no login, no cloud) ---------- */
const FOLDER = { h: null, perm: "", busy: false, ok: typeof window.showDirectoryPicker === "function" };
async function folderLoad() { try { const h = await store.getFile("fs/dir"); FOLDER.h = h && typeof h.values === "function" ? h : null; } catch { FOLDER.h = null; } }
async function folderPerm(askNow) {
  const h = FOLDER.h; if (!h) return "none";
  try { let s = h.queryPermission ? await h.queryPermission({ mode: "read" }) : "granted"; if (s !== "granted" && askNow && h.requestPermission) s = await h.requestPermission({ mode: "read" }); return s; } catch { return "denied"; }
}
const hereIs = (...r) => r.includes((location.hash.slice(1) || "home").split("/")[0]);
async function pickFolder() {
  if (!FOLDER.ok) return toast("Open REPORTS Admin in Google Chrome or Microsoft Edge to read a folder");
  try {
    const h = await window.showDirectoryPicker({ id: "reports-pdfs", mode: "read" });
    FOLDER.h = h; FOLDER.perm = "granted"; await store.putFile("fs/dir", h); await store.put("set/scan", { seen: {}, name: h.name, at: "", n: 0 });
    log("folder", `Reading weekly PDFs from the folder ${h.name}`); await scanFolder(false, true); render();
  } catch (e) { if (e?.name !== "AbortError") toast("That folder can't be opened. Make a folder inside Documents or Desktop and choose it."); }
}
async function scanFolder(askNow = false, loud = false) {
  if (!FOLDER.h || FOLDER.busy || LOCK.on || UI.imp === "busy") return 0;
  const before = FOLDER.perm; FOLDER.perm = await folderPerm(askNow);
  if (FOLDER.perm !== "granted") { if (loud) toast("Allow REPORTS Admin to read the folder"); if (before !== FOLDER.perm && hereIs("home", "import")) render(); return 0; }
  FOLDER.busy = true; let added = 0;
  try {
    const sc = store.get("set/scan") || {}, seen = { ...(sc.seen || {}) }, files = [];
    for await (const e of FOLDER.h.values()) { if (e.kind !== "file" || !/\.pdf$/i.test(e.name)) continue; const f = await e.getFile(), k = `${e.name}|${f.size}|${f.lastModified}`; if (!seen[k]) files.push([k, f]); }
    const res = files.length ? await importFiles(files.map(x => x[1])) : [];
    res.forEach((r, i) => { seen[files[i][0]] = r.st; if (r.st === "g") added++; });
    await store.put("set/scan", { seen, name: FOLDER.h.name, at: new Date().toISOString(), n: (sc.n || 0) + added });
    if (added) { const wk = res.filter(x => x.st === "g").map(x => x.week).sort().pop(); if (wk) { UI.week = wk; desk.clinic = ""; desk.query = ""; desk.filter = "all"; } log("folder", `${plural(added, "PDF")} added from the folder ${FOLDER.h.name}`); scheduleBrain(); }
    if (added || loud) toast(added ? `Added ${plural(added, "PDF")} from your folder` : "Folder checked: nothing new");
  } catch (e) { if (loud) toast("Could not read the folder: " + (e.message || e)); }
  FOLDER.busy = false;
  if ((added || loud || before !== FOLDER.perm) && hereIs("home", "import")) render();
  return added;
}
const folderBanner = () => FOLDER.h && FOLDER.perm && !["granted", "none"].includes(FOLDER.perm) ? `<div class="fban" role="status"><span aria-hidden="true">📁</span><span>REPORTS Admin needs your OK to read the folder <b>${esc(FOLDER.h.name)}</b> again.</span><button class="btn sm primary" data-act="scanNow">Allow and check</button></div>` : "";
setInterval(() => { if (!LOCK.on && document.visibilityState === "visible") scanFolder(); }, 180000);
let lastFocusScan = 0;
addEventListener("focus", () => { if (Date.now() - lastFocusScan > 30000) { lastFocusScan = Date.now(); scanFolder(); } });

/* ---------- chart tooltips: hover and keyboard focus show the same text ---------- */
const tipEl = document.createElement("div"); tipEl.id = "tip"; tipEl.setAttribute("role", "tooltip"); tipEl.hidden = true; document.body.append(tipEl);
function showTip(el, x, y) {
  const b = document.createElement("b"), s = document.createElement("span"); b.textContent = el.dataset.tv || ""; s.textContent = el.dataset.tl || "";
  tipEl.replaceChildren(b, s); tipEl.hidden = false;
  const r = tipEl.getBoundingClientRect(); tipEl.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, x - r.width / 2)) + "px"; tipEl.style.top = (y - r.height - 12 < 8 ? y + 18 : y - r.height - 12) + "px";
}
document.addEventListener("pointermove", e => { const el = e.target.closest?.("[data-tv]"); if (el) showTip(el, e.clientX, e.clientY); else if (!tipEl.hidden && !document.activeElement?.matches?.("[data-tv]")) tipEl.hidden = true; });
document.addEventListener("focusin", e => { const el = e.target.closest?.("[data-tv]"); if (!el) { tipEl.hidden = true; return; } const r = el.getBoundingClientRect(); showTip(el, r.left + r.width / 2, r.top); });
document.addEventListener("focusout", () => { tipEl.hidden = true; });
document.documentElement.addEventListener("pointerleave", () => { tipEl.hidden = true; });

/* ---------- note a leave (when a therapist calls in) ---------- */
async function noteLeave(o = {}) {
  const ts = therList(); if (!ts.length) return toast("Add your therapist list in Settings first");
  const pre = ts.find(t => o.n && sameName(t.name, o.n))?.slug || "", d = o.d || today(), byPre = ts.find(t => o.by && sameName(t.name, o.by))?.name || "";
  const body = `<div class="grid g2"><div class="f"><label for="nlT">Therapist on leave</label><select id="nlT">${ts.map(t => opt(t.slug, t.name, pre)).join("")}</select></div>
    <div class="f"><label for="nlK">Leave</label><select id="nlK">${opt("full", "Full day", "full")}${opt("half", "Half day", "")}</select></div>
    <div class="f"><label for="nlF">From</label><input id="nlF" type="date" value="${esc(d)}"></div><div class="f"><label for="nlE">To</label><input id="nlE" type="date" value="${esc(d)}"></div>
    <div class="f"><label for="nlB">Compensated by</label><select id="nlB">${opt("", "Not decided yet", byPre)}${ts.map(t => opt(t.name, t.name, byPre)).join("")}</select></div>
    <div class="f"><label for="nlN">Note <span class="muted small">(optional)</span></label><input id="nlN" autocomplete="off" placeholder="e.g. Fever, family function"></div></div>
    <p class="muted small">Sundays are skipped. Leave the therapist marks on the phone is kept too; both show here.</p>`;
  if (!(await ask("Note a leave", body, "Save leave"))) return;
  const t = ts.find(x => x.slug === $("#nlT").value), kind = $("#nlK").value, a = $("#nlF").value, b = $("#nlE").value || a, by = $("#nlB").value, note = $("#nlN").value.trim();
  if (!t || !/^\d{4}-\d{2}-\d{2}$/.test(a) || !/^\d{4}-\d{2}-\d{2}$/.test(b)) return toast("Choose the therapist and the dates");
  if (by && sameName(by, t.name)) return toast("Choose a different colleague to compensate");
  const [x, y] = [a, b].sort(), W = [];
  for (let dd = x; dd <= y && W.length < 31; dd = addDays(dd, 1)) if (parse(dd).getDay() !== 0) W.push(["lvn/" + dd + "_" + t.slug, { date: dd, slug: t.slug, name: t.name, kind, by, note, at: new Date().toISOString() }]);
  if (!W.length) return toast("Those dates are only Sundays");
  await store.putMany(W); log("leave", `Leave noted for ${t.name}: ${spans(W.map(w => w[1].date))}${by ? ", compensated by " + by : ""}`);
  toast(`Leave noted for ${t.name}`); render();
}
const markDs = async () => { if (EDIT?.t !== "discharge") return; const W = EDIT.ids.map(id => P(id)).filter(p => p && !p.dsAt).map(p => ["pat/" + p.id, { ...p, dsAt: today() }]); if (W.length) { await store.putMany(W); dirty(); } };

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
  await folderLoad();
  applyUI();
  try { navigator.storage?.persist?.(); } catch {}
  if (!location.hash) history.replaceState(null, "", "#home");
  showGate(store.get("set/lock") ? "unlock" : "create");
})();
/* ---------- automatic inbox: locked records from the phones (locking code shared in ../inbox.js) ----------
   Phones lock each record for the laptops that should read it and drop it in a private GitHub repository.
   The main laptop reads every clinic; a clinic admin laptop reads only its own clinic. */
const IBX = { busy: false, link: "" };
const ibxCfg = () => setting("inbox", { repo: "", role: "", clinics: [], approved: {}, pending: {}, ignored: {} });
const saveIbx = patch => store.put("set/inbox", { ...(store.get("set/inbox") || {}), ...patch });
const ibxOn = () => { const X = ibxCfg(); return !!(X.repo && X.kid && X.jwk && X.ptok); };
const cName = L => (window.MPI?.CLN[L] || L).split(",")[0];
const b64txt = s => new TextDecoder().decode(Uint8Array.from(atob(String(s || "").replace(/\s+/g, "")), c => c.charCodeAt(0)));
async function ibxTok(X = ibxCfg()) { if (X.role === "main") { if (X.useBrain) { const B = brainCfg(); if (B.tok) return unseal(B.tok); throw new Error("The Brain's token was removed. Connect the inbox again."); } return unseal(X.tok); } return unseal(X.ptok); }
function ibxReaders(L, X = ibxCfg()) {
  const me = { kid: X.kid, pub: X.pub, n: X.role === "main" ? "Dr. Jose" : cName(L) + " admin" }, out = X.role === "main" ? [me, ...Object.values(X.approved || {}).filter(a => a.clinic === L)] : [X.main, me];
  return out.filter((r, i, a) => r && a.findIndex(x => x.kid === r.kid) === i).map(r => ({ kid: r.kid, pub: r.pub, n: r.n }));
}
async function ibxLink(L) { const X = ibxCfg(); return new URL("../", location.href).href + "#inbox=" + window.MPI.code("MPI1.", { r: X.repo, t: await unseal(X.ptok), c: L, k: ibxReaders(L, X) }); }
function qrSvg(text) { const q = qrcode(0, "M"); q.addData(text, "Byte"); q.make(); return q.createSvgTag({ cellSize: 4, margin: 4, scalable: true, alt: "Setup QR for the REPORTS phone app" }); }
async function syncInbox(loud = false) {
  const X = ibxCfg(); if (!ibxOn() || !VAULT || LOCK.on || IBX.busy) return null;
  IBX.busy = true; const I = window.MPI, now = new Date().toISOString();
  try {
    const tok = await ibxTok(X), jwk = JSON.parse(await unseal(X.jwk));
    const r0 = await I.gh(X.repo, tok, "GET", ""); if (!r0.ok) throw new Error(I.words(r0));
    if (r0.j?.private === false) throw new Error("The inbox repository is public. Make it private on GitHub first; nothing is read until then.");
    const tr = await I.gh(X.repo, tok, "GET", `/git/trees/${encodeURIComponent(r0.j?.default_branch || "main")}?recursive=1`);
    if (tr.status === 409 || tr.status === 404) { await saveIbx({ last: { at: now, n: 0 }, err: "" }); return { n: 0 }; }
    if (!tr.ok) throw new Error(I.words(tr));
    const tree = tr.j?.tree || [], mine = L => X.role === "main" || (X.clinics || []).includes(L);
    const files = tree.filter(t => t.type === "blob" && /^inbox\/[SUEHB]\/\d{4}-\d{2}-\d{2}\/[^/]+\.json$/.test(t.path) && mine(t.path.split("/")[1]));
    let n = 0, other = 0; const names = [];
    for (const f of files) {
      if (store.get("ibx/" + f.sha)) continue;
      const b = await I.gh(X.repo, tok, "GET", `/git/blobs/${f.sha}`); if (!b.ok) throw new Error(I.words(b));
      let d = null; try { d = await I.open(JSON.parse(b64txt(b.j.content)), X.kid, jwk); } catch { d = null; }
      const ok = !!d && d.f === "mp-weekly/1" && /^\d{4}-\d{2}-\d{2}$/.test(d.week || "") && ymd(parse(d.week)) === d.week && Array.isArray(d.patients);
      if (ok) { const r = await merge(d, "ibx-" + f.sha, { name: `${cName(f.path.split("/")[1])} · ${f.path.split("/").pop().slice(0, 13)}`, size: f.size || 0 }, null, true); n++; names.push(...r.names); } else other++;
      await store.put("ibx/" + f.sha, { path: f.path, at: now, ok });
    }
    const up = { last: { at: now, n, other }, err: "", got: (X.got || 0) + n };
    if (X.role === "main") {
      const pend = { ...(X.pending || {}) };
      for (const f of tree.filter(t => t.type === "blob" && /^keys\/[SUEHB]\/[0-9a-f]{12}\.json$/.test(t.path))) {
        const kid = f.path.split("/")[2].slice(0, 12); if (X.approved?.[kid] || X.ignored?.[kid] || pend[kid] || kid === X.kid) continue;
        const b = await I.gh(X.repo, tok, "GET", `/git/blobs/${f.sha}`); if (!b.ok) continue;
        try { const k = JSON.parse(b64txt(b.j.content)); if (k.kid === kid && await I.kidOf(k.pub) === kid && I.CLN[k.clinic] && f.path.split("/")[1] === k.clinic) pend[kid] = { kid, pub: k.pub, clinic: k.clinic, n: String(k.n || cName(k.clinic) + " admin").slice(0, 60), at: String(k.at || now).slice(0, 25) }; } catch {}
      }
      up.pending = pend;
      /* tidy: records older than 5 weeks that this laptop has already read */
      for (const f of files.filter(f => f.path.split("/")[2] < addDays(today(), -35) && store.get("ibx/" + f.sha)).slice(0, 15))
        await I.gh(X.repo, tok, "DELETE", "/contents/" + f.path, { message: "REPORTS Admin: tidy a record already read", sha: f.sha });
    }
    await saveIbx(up);
    if (n) { log("import", `Automatic inbox: ${plural(n, "record")} added${names.length ? " (" + [...new Set(names)].slice(0, 6).join(", ") + ")" : ""}`); dirty(); scheduleBrain(); }
    if (loud) toast(n ? `${plural(n, "new record")} added from the phones` : "Inbox checked. Nothing new");
    return { n };
  } catch (e) { await saveIbx({ err: e.message || String(e), last: { at: now, n: 0 } }); if (loud) toast(e.message || String(e)); return null; }
  finally { IBX.busy = false; if (!LOCK.on && /^#(inbox|home|import)?$/.test(location.hash || "")) render(); }
}
setInterval(() => { if (!LOCK.on && ibxOn() && document.visibilityState === "visible") syncInbox(false); }, 5 * 60e3);
function vInbox() {
  const X = ibxCfg(), on = ibxOn(), I = window.MPI;
  const ago = iso => { const m = Math.round((Date.now() - new Date(iso)) / 60000); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : nice(iso.slice(0, 10)); };
  const head = `<div class="head"><div><span class="eyebrow">AUTOMATIC INBOX</span><h1>Inbox</h1><p class="lead">Records come from the therapists' phones by themselves: no PDFs to import. Each phone locks every record so only the admin laptops of that clinic can open it, and drops it in your private GitHub repository. Free: no API keys, no billing.</p></div></div>`;
  const priv = `<section class="card brl no"><h2>How it stays private</h2><ul><li>GitHub only ever holds locked files it cannot read</li><li>The keys that open them stay on the admin laptops, locked with the REPORTS Admin passcode</li><li>A clinic admin laptop reads only its own clinic</li><li>Phones keep their records too; the weekly PDF still works as a backup</li><li>Show the QR in person. It carries the phones' inbox token: never post it in a group</li></ul></section>`;
  if (!on) {
    const B = brainCfg();
    VIEW.after = () => {
      const u = $("#ibUseB"); if (u) u.onchange = () => { $("#ibTokF").hidden = u.checked; };
      const f = $("#ibFile"); if (f) f.onchange = async () => {
        const file = f.files?.[0]; f.value = ""; if (!file) return;
        let c = null; try { const t = await file.text(); c = I.uncode("MPA1.", (() => { try { return JSON.parse(t).code; } catch { return t; } })()); } catch {}
        if (!c || !c.r || !c.t || !I.CLN[c.c] || !c.main?.pub) return toast("This is not a REPORTS Admin setup file.");
        if (!(await ask(`Set up this laptop for ${cName(c.c)}?`, `<p>This laptop will read the records of <b>${esc(cName(c.c))}</b> only. Dr. Jose approves it from his laptop, then shows the phones the QR again.</p>`, "Set up"))) return;
        try {
          const r = await I.gh(c.r, c.t, "GET", ""); if (!r.ok) throw new Error(I.words(r)); if (r.j?.private === false) throw new Error("The inbox repository is public. Ask Dr. Jose to make it private.");
          const k = await I.newKeys(), label = `${cName(c.c)} admin`;
          const w = await I.gh(c.r, c.t, "PUT", `/contents/keys/${c.c}/${k.kid}.json`, { message: `REPORTS Admin: ${label} laptop key`, content: I.b64(new TextEncoder().encode(JSON.stringify({ kid: k.kid, pub: k.pub, clinic: c.c, n: label, at: new Date().toISOString() }, null, 2))) });
          if (!w.ok) throw new Error(I.words(w));
          await saveIbx({ repo: c.r, role: "clinic", ptok: await seal(c.t), clinics: [c.c], main: { kid: c.main.kid, pub: c.main.pub, n: c.main.n || "Dr. Jose" }, kid: k.kid, pub: k.pub, jwk: await seal(JSON.stringify(k.jwk)), at: new Date().toISOString(), err: "" });
          log("inbox", `This laptop set up as the ${label}`); toast("Set up. Ask Dr. Jose to approve this laptop, then show the clinic QR to the phones"); render(); syncInbox(false);
        } catch (e) { toast(e.message || String(e)); }
      };
    };
    return head + `<div class="grid g2">
    <section class="card"><h2>Main laptop (Dr. Jose)</h2><p class="muted">Reads every clinic, sends to the Brain and lets clinic admin laptops join.</p>
      <ol class="brsteps"><li>Make a private repository, for example <code>therapy_inbox</code>.</li><li>This laptop's token needs it: tick <code>therapy_inbox</code> in its repository access, with <b>Contents: Read and write</b>.</li><li>Make a second token for <b>phones</b>, for <code>therapy_inbox</code> only, Contents: Read and write. It goes inside the clinic QR codes.</li></ol>
      <div class="f"><label for="ibRepo">Repository (owner/name)</label><input id="ibRepo" spellcheck="false" autocomplete="off" value="${esc(X.repo || (B.repo ? B.repo.split("/")[0] + "/therapy_inbox" : ""))}" placeholder="josesyson-physio/therapy_inbox"></div>
      ${B.tok ? `<label class="ck"><input type="checkbox" id="ibUseB" checked> Use the Brain's token for this laptop (it must include the inbox repository)</label>` : ""}
      <div class="f" id="ibTokF"${B.tok ? " hidden" : ""}><label for="ibTok">This laptop's token</label><input id="ibTok" type="password" spellcheck="false" autocomplete="off" placeholder="github_pat_…"></div>
      <div class="f"><label for="ibPTok">Token for phones (therapy_inbox only)</label><input id="ibPTok" type="password" spellcheck="false" autocomplete="off" placeholder="github_pat_…"></div>
      <p class="row" style="margin-top:12px"><button class="btn primary" data-act="ibxMain"${IBX.busy ? " disabled" : ""}>Connect the inbox</button></p></section>
    <section class="card"><h2>Clinic admin laptop</h2><p class="muted">Dr. Jose makes a setup file for your clinic from his laptop. Open it here once.</p>
      <div class="f"><label for="ibFile">Setup file from Dr. Jose</label><input type="file" id="ibFile" accept=".json,application/json"></div></section>
    </div>` + priv;
  }
  const L = X.role === "main" ? Object.keys(I.CLN) : (X.clinics || []), pend = Object.values(X.pending || {}), appr = Object.values(X.approved || {});
  const status = `<section class="card brs"><div class="brst"><div><span class="chip g">✓ Private repository</span> <span class="chip">${X.role === "main" ? "Main laptop · all clinics" : "Clinic admin · " + esc(L.map(cName).join(", "))}</span><h2>${esc(X.repo)}</h2>
    <p class="muted">${IBX.busy ? "Checking now…" : X.last?.at ? `Last checked ${esc(ago(X.last.at))}${X.last.n ? ` · ${plural(X.last.n, "new record")}` : " · nothing new"}` : "Not checked yet"}. ${nf(X.got || 0)} records received so far. Checks by itself every 5 minutes while unlocked.</p>
    ${X.err ? `<p class="brerr" role="alert"><b>Last check failed:</b> ${esc(X.err)}</p>` : ""}</div>
    <div class="row"><button class="btn primary" data-act="ibxSync"${IBX.busy ? " disabled" : ""}>Check now</button><a class="btn" href="https://github.com/${esc(X.repo)}" target="_blank" rel="noopener">Open on GitHub</a><button class="btn ghost" data-act="ibxOff">Disconnect</button></div></div></section>`;
  const qrs = `<section class="card"><h2>Clinic QR codes for the phones</h2><p class="muted">Each therapist scans their clinic's QR once in REPORTS (My account → Scan clinic QR, or with the phone camera). After that their records arrive here by themselves.</p>
    <div class="ibq">${L.map(c => { const rd = ibxReaders(c, X); return `<div class="ibc"><b>${esc(cName(c))}</b><small>Opens on: ${esc(rd.map(r => r.n).join(", "))}</small><button class="btn sm" data-act="ibxQR" data-c="${c}">Show QR</button></div>`; }).join("")}</div></section>`;
  const admins = X.role !== "main" ? "" : `<section class="card"><h2>Clinic admin laptops</h2>
    ${pend.length ? `<div class="ibpend" role="status"><h3>Waiting for your approval</h3>${pend.map(k => `<div class="row between"><span><b>${esc(k.n)}</b> · ${esc(cName(k.clinic))} · joined ${esc(nice(String(k.at).slice(0, 10)))}</span><span class="row"><button class="btn sm primary" data-act="ibxApprove" data-k="${esc(k.kid)}">Approve</button><button class="btn sm ghost" data-act="ibxIgnore" data-k="${esc(k.kid)}">Ignore</button></span></div>`).join("")}<p class="muted small">Approve only a laptop you set up yourself. Phones that scan your QR afterwards also lock records for it.</p></div>` : ""}
    ${appr.length ? `<ul class="mtl">${appr.map(k => `<li><b>${esc(k.n)}</b> · ${esc(cName(k.clinic))} <button class="btn sm ghost" data-act="ibxRemove" data-k="${esc(k.kid)}">Remove</button></li>`).join("")}</ul>` : '<p class="muted">No clinic admin laptops yet.</p>'}
    <p class="muted small">Make a setup file for a clinic's admin. Give it to them in person or by a private message: it contains the phones' inbox token.</p>
    <div class="row">${Object.keys(I.CLN).map(c => `<button class="btn sm" data-act="ibxFile" data-c="${c}">${esc(cName(c))}</button>`).join("")}</div></section>`;
  return head + status + qrs + admins + priv;
}
if (/[?&]test\b/.test(location.search)) window.ADMIN = { store, idx, importFiles, stats, flagsOf, docCheck, coverChecks, dirty, buildBrain, syncBrain, gitSha, zipStore, syncInbox, ibxLink, ibxCfg, ibxReaders, scanWith: async h => { FOLDER.h = h; FOLDER.perm = ""; return scanFolder(false, true); } };
})();
