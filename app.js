/* MotionPlus Records — app logic. Data lives in the artifact database:
   patients/{id}, sessions/{patientId_date}, weeks/{patientId_monday}. */
(() => {
const CLINICS = ["MotionPlus Rehab, Shimoga", "UniQuorn Pediatric Ability Center, Hyderabad", "UniQuorn EduPlay, Hyderabad", "Smart Rehab, Hyderabad", "Rewire Rehab Centre, Bijapur"];
const SC = {
  asst: { name: "Assistance scale", min: 0, max: 5, o: [[0, "Unable"], [1, "Maximum assistance"], [2, "Moderate assistance"], [3, "Minimal assistance"], [4, "Supervision / verbal cue"], [5, "Independent"]] },
  part: { name: "Participation scale", min: 1, max: 4, o: [[1, "Poor"], [2, "Fair"], [3, "Good"], [4, "Excellent"]] },
  five: { name: "1–5 scale", min: 1, max: 5, o: [[1, "Poor"], [2, "Fair"], [3, "Good"], [4, "Very good"], [5, "Excellent"]] },
  mas: { name: "Modified Ashworth (lower is better)", min: 0, max: 4, inv: 1, o: [["0", "No increase in tone"], ["1", "Slight catch"], ["1+", "Catch, minimal resistance"], ["2", "Marked increase"], ["3", "Considerable increase"], ["4", "Rigid"]] }
};
const GOALS = [["Goal 1 progress", "five", "g1"], ["Goal 2 progress", "five", "g2"], ["Goal 3 progress", "five", "g3"]];
const MOTOR = [["Participation", "part"], ["Sitting balance", "asst"], ["Standing balance", "asst"], ["Sit ↔ stand", "asst"], ["Floor ↔ stand", "asst"], ["Walking / gait", "asst"], ["Balance / coordination", "asst"], ["Functional mobility", "asst"], ["Assistance level", "asst"], ["Muscle tone", "mas"]];
const FIELDS = {
  ped: { name: "Pediatric Physiotherapy", c: "p", col: "#e31e24", acts: ["Stretching", "ROM exercises", "Strengthening", "Trunk control", "Sitting activities", "Standing activities", "Weight bearing", "Gait training", "Stair training", "Balance training", "Coordination activities", "Functional play", "Transfers", "Home program given", "Parent education"], meas: MOTOR, ex: 1 },
  si: { name: "Sensory Integration Therapy", c: "s", col: "#7a4fd1", acts: ["Vestibular activities", "Proprioceptive activities", "Tactile activities", "Fine motor activities", "Visual-motor activities", "Bilateral coordination", "Motor planning", "Self-regulation activities", "Home program given", "Parent education"], meas: [["Participation", "five"], ["Regulation during session", "five"], ["Attention to task", "five"], ["Transition between activities", "five"]], ex: 1 },
  st: { name: "Speech Therapy", c: "t", col: "#0d8a8a", acts: ["Receptive language", "Expressive language", "Articulation", "Oral motor activities", "Vocabulary building", "Sentence formation", "Pragmatic / social communication", "AAC / communication aids", "Home program given", "Parent education"], meas: [["Participation", "five"], ["Attention to task", "five"], ["Receptive language", "five"], ["Expressive language", "five"], ["Speech clarity / articulation", "five"], ["Communication (verbal / AAC / gestures)", "five"]], ex: 1 },
  neuro: { name: "Neuro Rehab & SCI", c: "n", col: "#1b5fa8", acts: ["Stretching", "ROM exercises", "Strengthening", "Trunk control", "Mat activities", "Transfers", "Standing / tilt table", "Weight bearing", "Gait training", "Balance training", "Coordination", "Functional training", "Electrotherapy", "Home program given", "Caregiver education"], meas: MOTOR, ex: 1, pain: 1 },
  sports: { name: "Sports & Ortho Rehab", c: "o", col: "#d88a00", acts: ["Pain management / modalities", "Manual therapy", "Mobility / ROM", "Strengthening", "Neuromuscular / proprioception", "Plyometrics", "Agility", "Sport-specific drills", "Return-to-play testing", "Taping / bracing", "Home program given", "Education"], meas: [], ex: 1, pain: 1 }
};
const MPR = window.MPR;
Object.assign(FIELDS, MPR.FIELDS);
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const CLINIC_LOGO = { "MotionPlus Rehab, Shimoga": "logos/motionrehab.jpg", "UniQuorn Pediatric Ability Center, Hyderabad": "logos/uniquorn.jpg", "UniQuorn EduPlay, Hyderabad": "logos/uniquorn.jpg", "Smart Rehab, Hyderabad": "logos/smart.jpg", "Rewire Rehab Centre, Bijapur": "logos/rewire.jpg" };
const clinicLogo = (c, h = 22) => CLINIC_LOGO[c] ? `<img src="${CLINIC_LOGO[c]}" alt="${esc(c.split(",")[0])}" style="height:${h}px;width:auto;background:#fff;border-radius:6px;padding:2px 4px;vertical-align:middle">` : "";
const STATUS = ["Improvement", "No change", "Regression"];
const ATT = ["Present", "Absent", "Cancelled"];
const RSTAT = { none: ["Not started", ""], draft: ["Draft", "a"], submitted: ["Finalised", "n"], reviewed: ["Reviewed", "g"] };

/* ---------- helpers ---------- */
const $ = i => document.getElementById(i);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = n => String(n).padStart(2, "0");
const ymd = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const parse = s => { const [a, b, c] = String(s).split("-").map(Number); return new Date(a, b - 1, c); };
const today = () => ymd(new Date());
const monday = s => { const d = parse(s); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return ymd(d); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
const nice = s => s ? parse(s).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "";
const short = s => s ? parse(s).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }) : "";
const uid = () => "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const toast = m => { const t = $("toast"); t.textContent = m; t.classList.add("on"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), 2600); };
/* phone app (GitHub Pages / home screen): no AI, records stay on this phone — see local.js */
const APP = !!window.MP_STANDALONE, NOAI = APP, SAVED = APP ? "Saved on phone" : "Synced";
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const opt = (arr, sel) => arr.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(sel) ? " selected" : ""}>${esc(l)}</option>`).join("");
const initials = n => String(n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join("");
const scoreLabel = (sc, v) => { const o = SC[sc].o.find(x => String(x[0]) === String(v)); return o ? o[1] : ""; };
const masNum = v => v === "1+" ? 1.5 : Number(v);
const has = v => v !== "" && v !== undefined && v !== null;
/* 0–100 where higher is always better */
const norm = (sc, v) => { if (!has(v)) return null; const s = SC[sc]; const n = sc === "mas" ? masNum(v) : Number(v); if (isNaN(n)) return null; const p = (n - s.min) / (s.max - s.min) * 100; return s.inv ? 100 - p : p; };
const avg = a => { const n = a.filter(x => x !== null && x !== undefined && !isNaN(x)); return n.length ? n.reduce((s, x) => s + x, 0) / n.length : null; };

/* ---------- state ---------- */
let db = null, dl = null, ready = false;
const S = { patients: {}, sessions: {}, weeks: {}, team: {}, att: {}, feed: {}, scores: {}, claims: {}, assess: {}, learn: {} };
let LIB = [], EX = [];
const libReady = Promise.all([
  fetch("library.json").then(r => r.json()).then(j => { LIB = j; }).catch(() => {}),
  fetch("exercises.json").then(r => r.json()).then(j => { EX = j; }).catch(() => {})
]);
const hot = window.claude?.hot;
let ui = { view: "today", pid: null, date: today(), week: monday(today()), libTab: "guide", libField: "", libQ: "", topic: null, pq: "", rClinic: "", gtab: "feed", sid: null };
let draft = null, wdraft = null;

/* ---------- analysis (shared with pdf.js) ---------- */
const measuresFor = p => [...FIELDS[p.field].meas, ...GOALS.filter((g, i) => p["goal" + (i + 1)])].map(([n, sc, k]) => ({ n, sc, k: k || n, goal: k ? p["goal" + k[1]] : "" }));
const sessKey = (pid, d) => pid + "_" + d;
function weekStats(p, mon) {
  const F = FIELDS[p.field];
  const dates = DAYS.map((_, i) => addDays(mon, i));
  const ss = dates.map(d => S.sessions[sessKey(p.id, d)] || null);
  const rec = ss.filter(Boolean), att = rec.filter(s => s.attendance === "Present");
  const planned = Number(p.plan) || rec.length || 0;
  const elapsed = today() >= dates[5] ? 6 : Math.max(1, dates.filter(d => d <= today()).length);
  const plannedSoFar = Math.max(rec.length, Math.min(planned, Math.ceil(planned * elapsed / 6)));
  const minutes = att.reduce((s, x) => s + (Number(x.duration) || 0), 0);
  const meas = measuresFor(p).map(m => {
    const vals = ss.map(s => s?.scores?.[m.k]);
    const nv = vals.map(v => norm(m.sc, v));
    const idx = nv.map((v, i) => v === null ? -1 : i).filter(i => i >= 0);
    const first = idx.length ? nv[idx[0]] : null, last = idx.length ? nv[idx[idx.length - 1]] : null;
    return { ...m, vals, nv, first, last, firstRaw: idx.length ? vals[idx[0]] : "", lastRaw: idx.length ? vals[idx[idx.length - 1]] : "", delta: idx.length > 1 ? last - first : null };
  });
  const scored = meas.filter(m => m.sc !== "mas");
  const dailyAvg = DAYS.map((_, i) => avg(scored.map(m => m.nv[i])));
  const pain = ss.map(s => has(s?.pain) ? Number(s.pain) : null);
  const statusCounts = Object.fromEntries(STATUS.map(x => [x, rec.filter(s => s.status === x).length]));
  const acts = F.acts.map(a => [a, att.filter(s => s.acts?.[a]).length]).filter(x => x[1]);
  const exMap = {};
  att.forEach(s => (s.exercises || []).forEach(x => { if (!x.name) return; const e = exMap[x.name] ||= { name: x.name, days: 0, last: x, first: x }; e.days++; e.last = x; }));
  const exAgg = Object.values(exMap).sort((a, b) => b.days - a.days);
  const da = dailyAvg.filter(x => x !== null);
  let change = da.length > 1 ? da[da.length - 1] - da[0] : null;
  const pf = pain.filter(x => x !== null);
  const painChange = pf.length > 1 ? pf[pf.length - 1] - pf[0] : null;
  let overall = "No data";
  if (att.length) {
    const sc = (change ?? 0) - (painChange ?? 0) * 4 + (statusCounts.Improvement - statusCounts.Regression) * 3;
    overall = (change === null && painChange === null && !statusCounts.Improvement && !statusCounts.Regression) ? "Recorded" : sc > 4 ? "Improving" : sc < -4 ? "Needs attention" : "Stable";
  }
  const goals = meas.filter(m => m.k[0] === "g" && m.k.length === 2);
  return { dates, ss, rec, att, planned, minutes, meas, dailyAvg, pain, statusCounts, acts, exAgg, change, painChange, overall, goals, plannedSoFar, attRate: plannedSoFar ? att.length / plannedSoFar : null };
}
function weekTrend(p, mon, n = 6) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const m = addDays(mon, -7 * i); const st = weekStats(p, m);
    out.push({ mon: m, v: avg(st.dailyAvg), att: st.att.length, pain: avg(st.pain) });
  }
  return out;
}
let DF = null;
const STOP = new Set(["and", "the", "with", "for", "right", "left", "post", "of", "in", "injury", "pain", "disorder", "syndrome", "chronic", "acute", "bilateral", "children", "child", "young", "delay", "delayed", "disease"]);
const FIELD_RX = { st: /Speech/, si: /Sensory/, neuro: /Neurology|Rehabilitation/, sports: /Musculoskeletal|Sports/, ped: /Paediatric/ };
function topicFor(p) {
  if (!LIB.length || !p) return null;
  if (p.topic) { const t = LIB.find(x => x.id === p.topic); if (t) return t; }
  const dx = (p.diagnosis || "").toLowerCase(); if (dx.length < 3) return null;
  if (!DF) { DF = {}; LIB.forEach(t => new Set(t.t.toLowerCase().split(/[^a-z0-9]+/)).forEach(w => DF[w] = (DF[w] || 0) + 1)); }
  let best = null, bs = 0;
  for (const t of LIB) {
    let s = 0;
    for (const a of (t.k || "").split("|")) { const al = a.toLowerCase().trim(); if (al.length >= 3 && new RegExp("\\b" + al.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b").test(dx)) s += Math.max(6, al.length); }
    const tl = t.t.toLowerCase(); if (tl.length > 3 && dx.includes(tl)) s += 30;
    const tw = new Set(tl.split(/[^a-z0-9]+/));
    for (const w of dx.split(/[^a-z0-9]+/)) { if (w.length < 3 || STOP.has(w)) continue; if (tw.has(w)) s += 4 + 12 / (DF[w] || 1); else if (w.length > 4 && tl.includes(w)) s += 3; }
    if (/Early Intervention|Paediatrics/.test(t.s) && /^(ped|si|st)$/.test(p.field)) s *= 1.2;
    if (FIELD_RX[p.field]?.test(t.s + " " + t.t)) s *= 1.3;
    if (s > bs) { bs = s; best = t; }
  }
  return bs >= 6 ? best : null;
}
function focusPoints(p, st) {
  const out = [];
  if (!st.att.length) return ["No sessions recorded this week — confirm the schedule with the family / patient."];
  if (st.attRate !== null && st.attRate < 0.7) out.push(`Attendance was ${st.att.length} of ${st.plannedSoFar} sessions planned so far — address barriers to regular attendance; carry-over at home matters more this week.`);
  const sc = st.meas.filter(m => m.sc !== "mas" && m.last !== null);
  sc.filter(m => m.delta !== null && m.delta < 0).forEach(m => out.push(`${m.n} dropped (${m.firstRaw} → ${m.lastRaw}) — review the cause and grade the task down before progressing.`));
  const low = sc.filter(m => m.k[0] !== "g" || m.k.length !== 2).sort((a, b) => a.last - b.last).slice(0, 2).filter(m => m.last < 60);
  low.forEach(m => out.push(`${m.n} is the weakest area (${m.lastRaw}: ${scoreLabel(m.sc, m.lastRaw)}) — give it priority time each session.`));
  st.goals.filter(g => g.last !== null && g.last < 50).forEach(g => out.push(`Goal “${g.goal}” is below “Good” — break it into smaller steps and practise it in functional play / daily tasks.`));
  const tone = st.meas.find(m => m.sc === "mas" && m.delta !== null && m.delta < 0);
  if (tone) out.push(`Muscle tone increased during the week — add prolonged stretching, positioning and check for pain, illness or fatigue.`);
  if (st.painChange !== null && st.painChange > 0) out.push(`Pain rose from ${st.pain.find(x => x !== null)}/10 to ${[...st.pain].reverse().find(x => x !== null)}/10 — reduce load and re-check technique.`);
  if (st.painChange !== null && st.painChange <= -2) out.push(`Pain is settling — progress loading (sets, resistance or complexity) next week.`);
  const F = FIELDS[p.field];
  if (!st.acts.find(a => /Home program/.test(a[0]))) out.push(`No home programme was marked as given — send a written HEP so practice continues between sessions.`);
  if (/ped|si|st/.test(p.field) && !st.acts.find(a => /Parent education/.test(a[0]))) out.push(`Parent education was not recorded — include a short parent coaching moment in at least two sessions.`);
  const up = sc.filter(m => m.delta > 0).map(m => m.n.toLowerCase());
  if (up.length) out.push(`Keep building on gains in ${up.slice(0, 3).join(", ")}.`);
  if (F && !out.length) out.push("Progress is steady — progress difficulty gradually and re-assess goals at the end of the month.");
  return out.slice(0, 7);
}
function autoSummary(p, st) {
  if (!st.rec.length) return "No sessions recorded for this week.";
  const parts = [`Attended ${st.att.length} of ${st.planned} planned session${st.planned === 1 ? "" : "s"}${st.minutes ? ` (${st.minutes} minutes of therapy)` : ""}.`];
  const up = st.meas.filter(m => m.sc !== "mas" && m.delta > 0).map(m => m.n.toLowerCase());
  const dn = st.meas.filter(m => m.sc !== "mas" && m.delta < 0).map(m => m.n.toLowerCase());
  if (up.length) parts.push(`Improved in ${up.join(", ")}.`);
  if (dn.length) parts.push(`Lower scores in ${dn.join(", ")}.`);
  const pf = st.pain.filter(x => x !== null); if (pf.length > 1) parts.push(`Pain went from ${pf[0]}/10 to ${pf[pf.length - 1]}/10.`);
  const sc = STATUS.filter(x => st.statusCounts[x]).map(x => `${st.statusCounts[x]}× ${x.toLowerCase()}`);
  if (sc.length) parts.push(`Session ratings: ${sc.join(", ")}.`);
  parts.push(`Overall: ${st.overall.toLowerCase()}.`);
  return parts.join(" ");
}
window.MP = { FIELDS, SC, DAYS, STATUS, weekStats, weekTrend, topicFor, focusPoints, autoSummary, scoreLabel, nice, short, addDays, monday, get S() { return S; } };

/* ---------- small chart helpers (SVG) ---------- */
function lineChart(series, labels, opts = {}) {
  const W = 520, H = opts.h || 180, L = 34, R = 10, T = 12, B = 26, max = opts.max ?? 100;
  const x = i => L + (labels.length < 2 ? (W - L - R) / 2 : i * (W - L - R) / (labels.length - 1)), y = v => T + (1 - v / max) * (H - T - B);
  let g = "";
  for (let t = 0; t <= 4; t++) { const v = max * t / 4, yy = y(v); g += `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}" stroke="currentColor" opacity=".12"/><text x="${L - 6}" y="${yy + 4}" font-size="10" text-anchor="end" fill="currentColor" opacity=".6">${Math.round(v)}${opts.unit || ""}</text>`; }
  labels.forEach((l, i) => { g += `<text x="${x(i)}" y="${H - 8}" font-size="10.5" text-anchor="middle" fill="currentColor" opacity=".7">${esc(l)}</text>`; });
  series.forEach(s => {
    const pts = s.v.map((v, i) => v === null || v === undefined ? null : [x(i), y(v)]);
    let d = "", pen = false; pts.forEach(pt => { if (!pt) { return; } d += (pen ? "L" : "M") + pt[0].toFixed(1) + "," + pt[1].toFixed(1); pen = true; });
    g += `<path d="${d}" fill="none" stroke="${s.c}" stroke-width="2.5" stroke-linejoin="round"${s.dash ? ' stroke-dasharray="5 4"' : ""}/>`;
    pts.forEach((pt, i) => { if (pt) g += `<circle cx="${pt[0]}" cy="${pt[1]}" r="3.8" fill="${s.c}"><title>${esc(s.name)}: ${Math.round(s.v[i])}</title></circle>`; });
  });
  return `<svg class="ch1" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.label || "chart")}">${g}</svg>`;
}
function dumbbells(meas) {
  const rows = meas.filter(m => m.sc !== "mas" && m.last !== null);
  if (!rows.length) return '<p class="note">No outcome scores recorded this week.</p>';
  return rows.map(m => {
    const a = m.first, b = m.last, lo = Math.min(a, b), hi = Math.max(a, b), col = b > a ? "var(--grn)" : b < a ? "var(--red)" : "var(--mute)";
    return `<div style="margin:9px 0"><div class="row" style="justify-content:space-between;font-size:13px"><span>${esc(m.n)}</span><span style="color:${col};font-weight:700">${esc(m.firstRaw)} → ${esc(m.lastRaw)}</span></div>
    <div style="position:relative;height:14px;margin-top:4px;background:var(--soft);border-radius:7px"><i style="position:absolute;left:${lo}%;width:${Math.max(hi - lo, 0.5)}%;top:5px;height:4px;background:${col};opacity:.5"></i><i style="position:absolute;left:calc(${a}% - 6px);top:1px;width:12px;height:12px;border-radius:50%;background:var(--card);border:2px solid ${col}"></i><i style="position:absolute;left:calc(${b}% - 6px);top:1px;width:12px;height:12px;border-radius:50%;background:${col}"></i></div></div>`;
  }).join("") + '<p class="note" style="margin-top:6px">Hollow dot: first score this week · solid dot: latest score · scale shown as % of its range.</p>';
}

/* ---------- shell ---------- */
let ID = null; /* set from the account claim once loaded */
$("me").value = ID?.name || store.get("mp.me", "");
const clinicOpts = () => { $("clinic").innerHTML = opt(ID?.owner ? [["mine", "My clinics"], ["", "All clinics"], ...CLINICS.map(c => [c, c])] : [["mine", "My clinics"], ...myClinics().map(c => [c, c])], store.get("mp.clinic", "mine")); };
$("clinic").addEventListener("change", e => { store.set("mp.clinic", e.target.value); render(); });
$("pClinic").innerHTML = opt(CLINICS.map(c => [c, c]));
$("pField").innerHTML = opt(Object.entries(FIELDS).map(([k, f]) => [k, f.name]));
const clinicF = () => $("clinic").value;
const me = () => (ID?.name || $("me").value || "").trim();
$("nav").addEventListener("click",e=>{
 const v=e.target.closest("button")?.dataset.v;
 if(!v)return;
 if(v==="tools")window.MPT?.reset();
 go(v,v==="growth"?{sid:null,gtab:"feed"}:{});
});
document.addEventListener("click",e=>{
 const v=e.target.closest("[data-open]")?.dataset.open;
 if(!v)return;
 if(v==="pal")return openPal();
 go(v,v==="library"?{topic:null}:{});
});
$("account").addEventListener("click",e=>{if(e.target.closest("button:not([popovertarget])"))$("account").hidePopover()});
const TOP=["today","points","growth","tools","patients","reports","library","play"];
function go(view, extra = {}) {
  Object.assign(ui, { view }, extra);
  const top = TOP.includes(view) ? view : { patient: "patients", session: "today", report: "reports" }[view];
  if (location.hash.slice(1) !== top) history.replaceState(null, "", "#" + top);
  const m = $("main"); m.classList.remove("enter"); void m.offsetWidth; m.classList.add("enter"); setTimeout(() => m.classList.remove("enter"), 600);
  render(); window.scrollTo(0, 0);
}
addEventListener("hashchange", () => { const h = location.hash.slice(1); if (TOP.includes(h) && h !== ui.view) go(h); });
const canSee = p => ID?.owner || !ID || myClinics().includes(p.clinic);
const plist = () => Object.values(S.patients).filter(canSee).sort((a, b) => (a.name || "").localeCompare(b.name || ""));
const myClinics = () => ID?.clinics?.length ? ID.clinics : ID?.clinic ? [ID.clinic] : [];
const selClinics = () => { const v = clinicF(); if (v === "mine") { const m = myClinics(); return m.length ? m : null; } return v ? [v] : null; };
const inClinic = p => { const c = selClinics(); return !c || c.includes(p.clinic); };
const clinicLabel = () => { const c = selClinics(); return c ? c.map(x => x.split(",")[0]).join(" + ") : "All MotionPlus clinics"; };
let HIDE = store.get("mp.hide", false);
const pname = p => HIDE ? (initials(p.name) + (p.caseId ? " · #" + p.caseId : "")) : p.name;
/* each condition profile has its own bright tone and short name (avatars, patient rows, patient page) */
const TONES = { stroke: ["#7cc7ff", "Stroke"], sci: ["#b794ff", "Spinal cord"], cp: ["#ffd84d", "CP"], asd: ["#ff8fd8", "Autism"], speech: ["#5ef0ff", "Speech"], ortho: ["#ffb15c", "Ortho"], onc: ["#ff7fa8", "Cancer rehab"], icu: ["#6ff5b5", "ICU"], coma: ["#a9b8ff", "Coma"] };
const toneOf = p => TONES[MPR.profileOf(p)] || ["#7cc7ff", ""];
const ctag = p => { const [c, l] = toneOf(p); return `<small class="ctag" style="--tone:${c}"><span aria-hidden="true">${MPR.prof(p).icon}</span> ${esc(l)}</small>`; };
const avatar = p => `<span class="av" style="--tone:${toneOf(p)[0]}">${esc(initials(p.name))}</span>`;
const wkStatus = (pid, mon) => S.weeks[pid + "_" + mon]?.status || (S.weeks[pid + "_" + mon] ? "draft" : "none");
const statusPill = s => `<span class="pill ${RSTAT[s][1]}">${RSTAT[s][0]}</span>`;
const overallPill = o => `<span class="pill ${o === "Improving" ? "g" : o === "Needs attention" ? "r" : o === "Stable" ? "a" : ""}">${esc(o)}</span>`;
function header(title, sub, right = "") {
  return `<div class="top"><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ""}</div><div class="row">${right}<span id="sync" class="${ready ? "ok" : ""}"><i></i>${ready ? (db ? SAVED : "Offline — sign in to save") : "Connecting…"}</span></div></div>`;
}
function render() {
  document.querySelectorAll("#nav button").forEach(b => b.toggleAttribute("aria-current", false));
  const top = TOP.includes(ui.view) ? ui.view : { patient: "patients", session: "today", report: "reports" }[ui.view];
  const tab=({reports:"today",patients:"today",library:"growth",play:"growth"})[top]||top;
  document.querySelector(`#nav button[data-v="${tab}"]`)?.setAttribute("aria-current", "page");
  const subm = Object.values(S.weeks).filter(w => w.status === "submitted").length;
  $("admCnt").hidden = !subm; $("admCnt").textContent = subm;
  drawSide(); if (ui.view !== "tools") stopTimer?.();
  ({ today: vToday, points:vPoints, patients: vPatients, patient: vPatient, session: vSession, reports: vReports, report: vReport, library: vLibrary, play: vPlay, tools: vTools, growth: vGrowth }[ui.view] || vToday)();
}

/* ---------- TODAY ---------- */
function greet() { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; }
function myClinicPatients() { return plist().filter(p => p.active !== false && inClinic(p) && (!p.coverOnly || coverToday(p))); }
function todayProgress() { const ps = myClinicPatients(), td = today(); const done = ps.filter(p => S.sessions[sessKey(p.id, td)]).length; return { ps, done, total: ps.length, pct: ps.length ? Math.round(done / ps.length * 100) : 100 }; }
/* end-of-day check: today's sessions whose wrap-up still needs taps */
function wrapOpen(d = today()) { return myClinicPatients().map(p => [p, S.sessions[sessKey(p.id, d)]]).filter(([p, s]) => s && s.attendance === "Present" && !MPR.complete(p, s).ok); }
function wrapStreak() {
  const n0 = me().toLowerCase(); let n = 0;
  for (let i = 0; i < 60; i++) {
    const d = addDays(today(), -i), ss = Object.values(S.sessions).filter(s => s.date === d && s.attendance === "Present" && (s.therapist || "").toLowerCase() === n0);
    if (!ss.length) continue;
    if (ss.every(s => MPR.complete(S.patients[s.patientId], s).ok)) n++; else break;
  }
  return n;
}
function wrapBar() {
  const td = today(), all = myClinicPatients().filter(p => S.sessions[sessKey(p.id, td)]?.attendance === "Present");
  if (!all.length) return "";
  const open = wrapOpen(td), sk = wrapStreak();
  if (!open.length) { if (!store.get("mp.wrapDone." + td, false)) { store.set("mp.wrapDone." + td, true); setTimeout(() => window.VIBE?.confetti(140), 300); } return `<div class="wrapbar done" role="status"><span>✅ All wrap-ups done today${sk > 1 ? ` · 🔥 ${sk} days in a row with complete records` : ""}</span></div>`; }
  return `<div class="wrapbar"><span>✍️ ${open.length} wrap-up${open.length === 1 ? "" : "s"} still to finish today${sk ? ` · 🔥 ${sk}-day streak at stake` : ""}</span><div class="chips">${open.slice(0, 8).map(([p, s]) => `<button type="button" class="chip" data-wrap="${esc(p.id)}">${esc(pname(p))} · ${MPR.complete(p, s).miss.length} left</button>`).join("")}</div></div>`;
}
function vToday(){
 const td=today(),mon=monday(td),pr=todayProgress(),ps=pr.ps;
 const left=pr.total-pr.done, next=nextUnrecorded(), lvF=leaveOf()?.leave==="full";
 const due=ps.filter(p=>!p.coverOnly&&weekStats(p,mon).rec.length&&!["submitted","reviewed"].includes(wkStatus(p.id,mon))).length+coverDue(mon);
 $("main").innerHTML=`<section class="daily">
 <div class="titlebar"><div><small>${esc(new Date().toLocaleDateString("en-IN",{weekday:"long",day:"numeric",month:"short"}))}</small><h1>Daily Records</h1></div><button id="addP" class="btn red">+ New patient</button></div>
 <div class="rounds"><div class="dial" style="--pc:${pr.total?pr.pct:0}%"><b>${pr.done}<small>/${pr.total}</small></b></div>
 <div class="roundtext"><small>${esc(clinicLabel())}</small><h2>${lvF?"On leave today":!pr.total?"No active patients":left?left+" record"+(left===1?"":"s")+" left":"All records complete"}</h2>
 ${next&&!lvF?`<button id="nextB" data-n="${esc(next.id)}">Record next · ${esc(pname(next))} →</button>`:'<button data-open="patients">View patients →</button>'}</div></div>
 <div class="pair"><button data-open="patients">👥 Patients</button><button data-open="reports">📝 Weekly reports${due?`<b>${due}</b>`:""}</button><button type="button" id="cvB"${coverActive()?' class="on"':""}>🤝 Compensating</button></div>${leaveBar()}${coverBar()}${wrapBar()}
 <div class="ch"><h2>Today’s list</h2><span id="sync" class="${ready?"ok":""}"><i></i>${ready?(db?SAVED:"Offline"):"Connecting…"}</span></div>
 <input id="tq" type="search" aria-label="Search patients" placeholder="🔎  Name, case ID or diagnosis" value="${esc(ui.pq)}">
 <div class="filterbar">${["All","Pending","Done"].map((t,i)=>`<button aria-pressed="${(ui.filterDay||0)===i}" data-filter="${i}">${t} ${[pr.total,left,pr.done][i]}</button>`).join("")}</div>
 <div id="tList" class="daylist"></div></section>`;
 const draw=()=>{
  const q=ui.pq.trim().toLowerCase();
  const rows=ps.filter(p=>{
   const logged=!!S.sessions[sessKey(p.id,td)];
   return (!ui.filterDay||ui.filterDay===(logged?2:1))&&(!q||[p.name,p.caseId,p.diagnosis].join(" ").toLowerCase().includes(q));
  }).sort((a,b)=>!!S.sessions[sessKey(a.id,td)]-!!S.sessions[sessKey(b.id,td)]);
  $("tList").innerHTML=rows.map(p=>{
   const s=S.sessions[sessKey(p.id,td)],id=esc(p.id);
   return `<div class="caseRow" style="--tone:${toneOf(p)[0]}"><button class="person" data-p="${id}" aria-label="View profile for ${esc(pname(p))}">${avatar(p)}<span><b>${esc(pname(p))}</b>${ctag(p)}<small>${p.coverOnly||coverToday(p)?`<span class="cvTag">🤝 for ${esc(coverFor(p,td))}</span> · `:""}${esc(p.diagnosis||FIELDS[p.field].name)}</small><small class="${s?"complete":"pending"}">${s?esc(s.attendance==="Present"?"Recorded":s.attendance||"Recorded"):"Pending"} · ${esc((p.clinic||"").split(",")[0])}</small></span></button>
   <div><button class="btn sm ${s?"ghost":"red"}" data-s="${id}">${s?"Edit":"Record"}</button>${!s&&prevSession(p.id,td)?`<button class="quickDay" data-q="${id}">Quick log</button>`:""}</div></div>`;
  }).join("")||`<p class="empty">${!ready?"Loading…":!ps.length?"Add a patient to start recording.":q?"No matching patients.":ui.filterDay===1?"All records complete.":"No completed records yet."}</p>`;
 };
 $("main").querySelectorAll("[data-filter]").forEach(b=>b.onclick=()=>{
  ui.filterDay=Number(b.dataset.filter);
  $("main").querySelectorAll("[data-filter]").forEach(el=>el.setAttribute("aria-pressed",String(b===el)));draw();
 });
  draw();
  $("tq").addEventListener("input", e => { ui.pq = e.target.value; draw(); });
  $("tList").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.q) return quickLog(b.dataset.q); if (b.dataset.s) openSession(b.dataset.s, today()); if (b.dataset.p) go("patient", { pid: b.dataset.p }); });
  $("addP").addEventListener("click", () => openPatient(null));
  $("cvB").onclick = openCover; bindBars();
  if ($("nextB")) $("nextB").onclick = () => quickLog($("nextB").dataset.n);
  $("main").querySelectorAll("[data-wrap]").forEach(b => b.onclick = () => { const id = b.dataset.wrap; openSession(id, today()); if (draft && ui.view === "session") { draft._step = MPR.complete(S.patients[id], draft).miss[0]?.[1] ?? 0; drawSessionForm(S.patients[id], sessTitle()); } });
}
function vPoints(){
 const now=today(), start=now.slice(0,8)+"01", current=monday(now);
 const weeks=[];
 // Use whole scoring weeks so capped awards are counted only once.
 for(let d=start;d<=now;d=addDays(d,1)){
  if(d===monday(d)) weeks.push({date:d,score:scoreOf(me(),d)});
 }
 const sum=k=>weeks.reduce((acc,w)=>acc+w.score.pillars[k],0);
 const total=weeks.reduce((acc,w)=>acc+w.score.total,0);
 const peak=Math.max(1,...PILLARS.map(([k])=>sum(k)));
 $("main").innerHTML=`<section class="pointsPage"><div class="titlebar"><div><small>${esc(new Date().toLocaleDateString("en-IN",{month:"long",year:"numeric"}))}</small><h1>Monthly Points</h1></div></div>
 <div class="rounds month"><div><small>Month to date</small><h1>${total} <small>pts</small></h1></div><div><small>This week</small><h2>${scoreOf(me()).total} pts</h2></div></div>
 <p class="note">Weeks count towards the month of their Monday. The current week is still in progress.</p>
 <div class="card"><h2>Points by activity</h2>
 ${PILLARS.map(([k,label,,c])=>`<div class="activity"><span>${label}</span><b>${sum(k)}</b><div><i style="width:${sum(k)/peak*100}%;background:${c}"></i></div></div>`).join("")}</div>
 <button id="photoMonth" class="btn" style="width:100%">Learning achievement photo →</button><h2>Weekly breakdown</h2>
 ${weeks.reverse().map(({date,score})=>`<details class="weekitem"><summary>${esc(short(date))} – ${esc(short(addDays(date,6)))} ${date===current?"· Current":""}<b>${score.total} pts</b></summary>${scoreCard(score)}</details>`).join("")||'<p class="note">The first scoring week starts on Monday.</p>'}
 ${me()?badgeCard(me()):""}${winsCard()}</section>`;
 $("photoMonth").onclick=openAch;
}
/* ---------- PATIENTS ---------- */
function vPatients() {
  const ps = plist().filter(inClinic);
  $("main").innerHTML = header("Patients", `${ps.filter(p => p.active !== false).length} active · ${esc(clinicLabel())}`, `<button class="btn red" id="addP">+ New patient</button>`) +
  `<div class="card"><div class="ch"><input id="pq" placeholder="Search by name, case # or diagnosis" style="max-width:360px" value="${esc(ui.pq)}"><select id="pf" style="max-width:240px">${opt([["", "All therapy fields"], ...Object.entries(FIELDS).map(([k, f]) => [k, f.name])], ui.pf || "")}</select></div><div class="list" id="pList"></div></div>`;
  const draw = () => {
    const q = ui.pq.toLowerCase(), f = ui.pf || "";
    const rows = ps.filter(p => (!f || p.field === f) && (!q || (p.name + " " + p.caseId + " " + p.diagnosis).toLowerCase().includes(q)));
    $("pList").innerHTML = rows.length ? rows.map(p => {
      const last = Object.values(S.sessions).filter(s => s.patientId === p.id && s.attendance === "Present").map(s => s.date).sort().pop();
      return `<div class="it">${avatar(p)}<div class="who"><b>${esc(pname(p))} ${p.active === false ? '<span class="pill">Discharged</span>' : ""}${p.coverOnly ? `<span class="pill a">🤝 for ${esc(coverName(p))}</span>` : ""}</b><small>${esc(FIELDS[p.field].name)} · ${esc(p.clinic)}${p.caseId ? " · #" + esc(p.caseId) : ""}</small><small style="display:block">${esc(p.diagnosis || "")}</small></div><span class="note">Last seen: ${last ? esc(short(last)) : "—"}</span><button class="btn ghost sm" data-p="${esc(p.id)}">Open</button></div>`;
    }).join("") : `<div class="empty">${ready ? "No patients match." : "Loading…"}</div>`;
  };
  draw();
  $("pq").addEventListener("input", e => { ui.pq = e.target.value; draw(); });
  $("pf").addEventListener("change", e => { ui.pf = e.target.value; draw(); });
  $("pList").addEventListener("click", e => { const b = e.target.closest("[data-p]"); if (b) go("patient", { pid: b.dataset.p, allHist: false }); });
  $("addP").addEventListener("click", () => openPatient(null));
}
const AUD = {};
let AUDLOG = null;
async function audit(action, p) {
  if (!db || !p || !UID) return; const k = action + p.id; if (action === "view" && AUD[k] && Date.now() - AUD[k] < 6e5) return; AUD[k] = Date.now();
  try {
    if (!AUDLOG) { const sn = await db.doc("audit/" + UID).get(); AUDLOG = sn.exists ? [...(sn.data().log || [])] : []; }
    AUDLOG.push({ at: new Date().toISOString(), action, pid: p.id, clinic: p.clinic }); AUDLOG = AUDLOG.slice(-400);
    await db.doc("audit/" + UID).set({ by: me() || "", uid: UID, log: AUDLOG });
  } catch {}
}
window.MP.audit = (a, id) => audit(a, S.patients[id]);
function vPatient() {
  const p = S.patients[ui.pid]; if (!p || !canSee(p)) return go("patients");
  audit("view", p);
  const mon = monday(today()), tr = weekTrend(p, mon, 8), st = weekStats(p, mon), t = topicFor(p);
  const sess = Object.values(S.sessions).filter(s => s.patientId === p.id).sort((a, b) => b.date.localeCompare(a.date));
  const meas = measuresFor(p).filter(m => m.sc !== "mas");
  const recent = sess.filter(s => s.attendance === "Present").slice(0, 12).reverse();
  const palette = ["#ff3b47", "#39d0ff", "#ffd400", "#2fe39a", "#9b7bff", "#ff8a3d"];
  const series = meas.map((m, i) => ({ name: m.n, c: palette[i % 6], v: recent.map(s => norm(m.sc, s.scores?.[m.k])) })).filter(s => s.v.some(v => v !== null)).slice(0, 6);
  $("main").innerHTML = header(`${avatar(p)} ${esc(pname(p))}`, `${clinicLogo(p.clinic, 26)} ${esc(FIELDS[p.field].name)} · ${esc(p.clinic)}${p.caseId ? " · Case #" + esc(p.caseId) : ""}`, `<button class="btn ghost" id="edP">Edit details</button><button class="btn ghost" id="rpP">${p.coverOnly ? "Compensated report" : "Weekly report"}</button><button class="btn red" id="rcP">Record session</button>`) +
  `<div class="two"><div>${coverNote(p)}${(() => { const r = MPR.retestDue(p, Object.values(S.sessions), today()); return r?.due ? `<div class="quick due"><span>🔁 Re-test due: <b>${esc(r.what)}</b> · ${r.last ? `last done ${r.days} days ago` : `${r.days} days since the start`}. Mark it in the next wrap-up.</span></div>` : ""; })()}${p.closed ? `<div class="card"><div class="ch"><h2>Case closed</h2><span class="pill">${esc(nice(p.closed.at))}</span></div><p style="margin:0">${esc(p.closed.reason)}${p.closed.result ? ` · Result: <b>${esc(p.closed.result)}</b>` : ""}${p.closed.fam ? ` · Family: ${MPR.FACES.find(f => f[0] === Number(p.closed.fam))?.[1] || ""}` : ""}</p>${p.closed.note ? `<p class="note" style="margin:6px 0 0">${esc(p.closed.note)}</p>` : ""}</div>` : ""}
   <div class="card"><div class="ch"><h2>Progress over recent sessions</h2><span class="note">% of each scale</span></div>${series.length ? lineChart(series, recent.map(s => short(s.date)), { label: "Outcome trend" }) + `<div class="row" style="gap:14px;margin-top:6px">${series.map(s => `<span class="note"><b style="color:${s.c}">●</b> ${esc(s.name)}</span>`).join("")}</div>` : '<p class="note">Scores will chart here once sessions are recorded.</p>'}</div>
   <div class="card"><div class="ch"><h2>Weekly average — last 8 weeks</h2></div>${lineChart([{ name: "Average score", c: "#39d0ff", v: tr.map(w => w.v) }, ...(FIELDS[p.field].pain ? [{ name: "Pain ×10", c: "#ff3b47", dash: 1, v: tr.map(w => w.pain === null ? null : w.pain * 10) }] : [])], tr.map(w => short(w.mon)), { label: "Weekly trend", h: 160 })}<p class="note">Blue: average outcome score${FIELDS[p.field].pain ? " · red dashed: average pain (0–10 shown ×10)" : ""}</p></div>
   ${assessCard(p)}
   <div class="card"><div class="ch"><h2>Session history</h2><span class="note">${sess.length} records</span></div><div class="scroll" tabindex="0"><table><thead><tr><th>Date</th><th>Attendance</th><th>Progress</th><th>Exercises</th><th>Notes</th><th>By</th></tr></thead><tbody>${sess.slice(0, ui.allHist ? 200 : 12).map(s => `<tr data-d="${esc(s.date)}" style="cursor:pointer"><td style="white-space:nowrap">${esc(short(s.date))}</td><td>${esc(s.attendance)}</td><td>${esc(s.status || "—")}</td><td>${(s.exercises || []).length}</td><td style="max-width:280px">${esc((s.remarks || "").slice(0, 90))}</td><td>${esc(s.therapist || "")}</td></tr>`).join("") || '<tr><td colspan="6" class="note">No sessions yet.</td></tr>'}</tbody></table></div>${sess.length > 12 && !ui.allHist ? `<button class="btn ghost sm" id="allH" style="margin-top:10px">Show all ${sess.length}</button>` : ""}</div>
  </div><div>
   <div class="card"><h3 style="margin-bottom:8px">Details</h3><div class="note" style="display:grid;gap:4px"><span>Age: <b>${esc(p.age || "—")}</b> ${p.sex ? "· " + esc(p.sex) : ""}</span><span>Condition: <b>${esc([p.dxk, p.diagnosis].filter(Boolean).join(" · ") || "—")}</b></span><span>Wrap-up: <b>${MPR.prof(p).icon} ${esc(MPR.prof(p).name)}</b>${p.goalType ? ` · ${esc(MPR.GOALT.find(g => g[0] === p.goalType)?.[1] || "")}` : ""}</span>${p.sev || p.stage || p.side ? `<span>${esc([p.side, p.stage, p.sev && MPR.prof(p).sev ? MPR.prof(p).sev[0] + " " + p.sev : ""].filter(Boolean).join(" · "))}</span>` : ""}<span>Therapist: <b>${esc(p.therapist || "—")}</b></span><span>Started: <b>${esc(nice(p.startDate) || "—")}</b></span>${p.injuryDate ? `<span>Injury / surgery: <b>${esc(nice(p.injuryDate))}</b></span>` : ""}<span>Plan: <b>${esc(p.plan || "—")}</b> sessions / week</span></div>
   ${[1, 2, 3].filter(i => p["goal" + i]).map(i => { const g = st.goals.find(x => x.k === "g" + i); return `<div style="margin-top:10px"><div class="row" style="justify-content:space-between"><span style="font-size:13.5px"><b>Goal ${i}:</b> ${esc(p["goal" + i])}</span><span class="note">${g?.lastRaw ? esc(scoreLabel("five", g.lastRaw)) : "—"}</span></div><div class="bar" style="margin-top:4px"><i style="width:${g?.last ?? 0}%"></i></div></div>`; }).join("")}</div>
   <div class="card"><div class="ch"><h3>This week</h3>${overallPill(st.overall)}</div><div class="dots">${st.dates.map((d, i) => { const s = st.ss[i]; return `<span class="${s ? (s.attendance === "Present" ? "p" : s.attendance === "Absent" ? "x" : "c") : ""}" title="${esc(DAYS[i])}">${DAYS[i][0]}</span>`; }).join("")}</div><p class="note" style="margin-top:8px">${esc(autoSummary(p, st))}</p></div>
   ${chatCard(p)}
   ${guideCard(p, t, st)}
  </div></div>
  <div class="ptail"><p class="note">${p.closed ? "This case is closed. Reopen it to record again." : "When therapy ends, close the case with the reason and the result."}</p><button class="btn ghost danger" id="clP">${p.closed ? "Reopen case" : "Close case"}</button></div>`;
  if ($("chatGo")) { $("chatGo").onclick = () => chatAsk(p); $("chatQ").onkeydown = e => { if (e.key === "Enter") chatAsk(p); }; }
  $("edP").onclick = () => openPatient(p); $("rcP").onclick = () => openSession(p.id, today()); $("clP").onclick = () => p.closed ? reopenCase(p) : openClose(p); $("rpP").onclick = () => p.coverOnly ? go("reports", { week: mon }) : openReport(p.id, mon);
  if ($("mvP")) $("mvP").onclick = () => moveToMine(p);
  if ($("allH")) $("allH").onclick = () => { ui.allHist = true; vPatient(); };
  document.querySelector("tbody")?.addEventListener("click", e => { const tr = e.target.closest("tr[data-d]"); if (tr) openSession(p.id, tr.dataset.d); });
  bindGuide();
}
function assessCard(p) {
  const all = window.MP.assessFor(p.id); if (!all.length) return `<div class="card"><div class="ch"><h2>Assessments</h2></div><p class="note" style="margin:0">Score a test in the Toolkit and tap “Save to patient” — results build a history here and go into the weekly PDF.</p></div>`;
  const by = {}; all.forEach(a => (by[a.tool] ||= []).push(a));
  return `<div class="card"><div class="ch"><h2>Assessments</h2><span class="note">${all.length} saved</span></div><div class="scroll" tabindex="0"><table><thead><tr><th>Test</th><th>First</th><th>Latest</th><th>Change</th><th>Times</th></tr></thead><tbody>${Object.values(by).map(xs => { const f = xs[0], l = xs[xs.length - 1], d = f.value !== null && l.value !== null && xs.length > 1 ? l.value - f.value : null; return `<tr title="${esc(l.summary)}"><td><b>${esc(l.title)}</b><br><small class="note">${esc(short(l.date))} · ${esc(l.by || "")}</small></td><td>${esc(f.big)}</td><td>${esc(l.big)}</td><td>${d === null ? "—" : (d > 0 ? "+" : "") + Math.round(d * 10) / 10}</td><td>${xs.length}</td></tr>`; }).join("")}</tbody></table></div><p class="note" style="margin:6px 0 0">Check whether a higher score is better or worse for each test before reading the change.</p></div>`;
}
function guideCard(p, t, st) {
  const fp = focusPoints(p, st);
  return `<div class="card focus"><div class="ch"><h3>Where to focus</h3><span class="pill">From this week's data</span></div><ol>${fp.map(x => `<li>${esc(x)}</li>`).join("")}</ol>
  ${t ? `<div style="border-top:1px solid var(--line);margin-top:12px;padding-top:12px"><div class="ch" style="margin-bottom:6px"><h3>How treatment works</h3><span class="pill">Learn Anywhere</span></div><b style="font-size:14px">${esc(t.t)}</b><p style="margin:6px 0;font-size:14px">${esc(t.simple)}</p><ol style="font-size:13.5px">${t.flow.map(x => `<li>${esc(x)}</li>`).join("")}</ol>${t.fl?.length ? `<div class="note" style="margin-top:8px;font-weight:600">Watch for</div>${t.fl.slice(0, 3).map(x => `<div class="flag">${esc(x)}</div>`).join("")}` : ""}<button class="btn ghost sm" style="margin-top:10px" data-topic="${esc(t.id)}">Open full guide</button></div>` : `<p class="note" style="margin-top:10px">Link a clinical guide in the patient's details to see how treatment works for this condition.</p>`}</div>`;
}
function bindGuide() { document.querySelectorAll("[data-topic]").forEach(b => b.onclick = () => go("library", { libTab: "guide", topic: b.dataset.topic })); }

/* patient dialog */
let editing = null;
const PF = { pName: "name", pCase: "caseId", pAge: "age", pDob: "dob", pSex: "sex", pField: "field", pClinic: "clinic", pTher: "therapist", pStart: "startDate", pInj: "injuryDate", pDx: "diagnosis", pG1: "goal1", pG2: "goal2", pG3: "goal3", pPlan: "plan", pTopic: "topic", pConsent: "consent", pDxK: "dxk", pSide: "side", pStage: "stage", pSev: "sev", pGoalT: "goalType", pConsBy: "consentBy" };
/* condition list, stage and severity follow the therapy field and the chosen condition */
function pfUI(p) {
  const f = $("pField").value || "ped", list = MPR.dxList(f), cur = p ? (p.dxk || "") : $("pDxK").value;
  $("pDxK").innerHTML = `<option value="">Choose…</option>` + list.map(([l]) => `<option${l === cur ? " selected" : ""}>${esc(l)}</option>`).join("");
  const id = list.find(x => x[0] === $("pDxK").value)?.[1] || MPR.profileOf({ field: f, diagnosis: $("pDx").value }), P = MPR.PROFILES[id];
  const st = P.stage || (id === "icu" || id === "coma" ? null : ["Stage", MPR.STAGE]), sv = P.sev;
  const cs = p ? p.stage || "" : $("pStage").value, cv = p ? p.sev || "" : $("pSev").value;
  $("pStage").closest(".f").hidden = !st;
  if (st) { $("pStageL").textContent = st[0]; $("pStage").innerHTML = `<option value="">—</option>` + st[1].map(o => `<option${o === cs ? " selected" : ""}>${esc(o)}</option>`).join(""); } else $("pStage").innerHTML = "";
  $("pSevL").textContent = sv[0]; $("pSev").innerHTML = `<option value="">—</option>` + sv[1].map(o => `<option${o === cv ? " selected" : ""}>${esc(o)}</option>`).join("");
  $("pProf").innerHTML = `${P.icon} Wrap-up cards for <b>${esc(P.name)}</b>`;
  return id;
}
let pcover = null;
function openPatient(p, o = {}) {
  editing = p?.id || null; pcover = !p && o.cover ? o.cover : null;
  $("pDlgT").textContent = p ? "Edit patient" : pcover ? "Add patient · compensating for " + pcover.for : "New patient";
  for (const [i, k] of Object.entries(PF)) if (i !== "pConsent") $(i).value = p?.[k] ?? "";
  if (!p) { $("pClinic").value = (selClinics() || myClinics())[0] || CLINICS[0]; $("pTher").value = me(); $("pStart").value = today(); $("pField").value = "ped"; $("pPlan").value = "6"; $("pGoalT").value = "restore"; }
  else if (!p.goalType) $("pGoalT").value = "restore";
  pfUI(p || {});
  if (pcover) { $("pTher").value = pcover.for; if (pcover.clinic) $("pClinic").value = pcover.clinic; }
  $("pTopicQ").value = p?.topic ? (LIB.find(x => x.id === p.topic)?.t || "") : "";
  $("pConsent").checked = !!p?.consent;
  $("pActive").checked = p ? p.active !== false : true; $("pTopicDrop").hidden = true; $("pDlg").showModal();
}
$("pCancel").onclick = () => $("pDlg").close();
$("pTopicQ").addEventListener("input", e => {
  const q = e.target.value.toLowerCase().trim(); $("pTopic").value = "";
  const r = q.length < 2 ? [] : LIB.filter(t => (t.t + "|" + t.k).toLowerCase().includes(q)).slice(0, 12);
  $("pTopicDrop").innerHTML = r.map(t => `<button type="button" data-id="${esc(t.id)}">${esc(t.t)}<br><small>${esc(t.s)}</small></button>`).join("") || (q.length > 1 ? '<div class="note" style="padding:10px">No match</div>' : "");
  $("pTopicDrop").hidden = q.length < 2;
});
$("pField").addEventListener("change", () => pfUI(null));
$("pDxK").addEventListener("change", () => { pfUI(null); if ($("pTopic").value) return; const t = topicFor({ diagnosis: $("pDxK").value + " " + $("pDx").value, field: $("pField").value }); if (t) { $("pTopic").value = t.id; $("pTopicQ").value = t.t; } });
$("pDx").addEventListener("change", () => { if ($("pTopic").value) return; const t = topicFor({ diagnosis: $("pDx").value, field: $("pField").value }); if (t) { $("pTopic").value = t.id; $("pTopicQ").value = t.t; } });
$("pTopicDrop").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; $("pTopic").value = b.dataset.id; $("pTopicQ").value = LIB.find(x => x.id === b.dataset.id)?.t || ""; $("pTopicDrop").hidden = true; });
$("pForm").addEventListener("submit", async e => {
  e.preventDefault();
  if (!db) return toast("Sign in to claude.ai to save records");
  const p = { ...(editing ? S.patients[editing] : {}), id: editing || uid() };
  for (const [i, k] of Object.entries(PF)) if (i !== "pConsent") p[k] = $(i).value.trim();
  p.active = $("pActive").checked; p.consent = $("pConsent").checked; if (!p.consent) p.consentBy = "";
  p.pf = MPR.dxList(p.field).find(x => x[0] === p.dxk)?.[1] || MPR.profileOf({ ...p, pf: "" });
  if (!p.name) return $("pName").focus();
  const cov = !editing && pcover;
  if (cov) { p.coverOnly = true; p.covers = [{ for: cov.for, by: me(), from: cov.from, to: cov.to }]; }
  try {
    await db.doc("patients/" + p.id).set(p); S.patients[p.id] = p; $("pDlg").close(); pcover = null;
    if (cov) { toast(`Added for ${cov.for} 🤝 Record today's session`); if (coverToday(p)) openSession(p.id, today()); else go("today"); return; }
    toast("Patient saved"); if (!editing) go("patient", { pid: p.id }); else render();
  }
  catch (err) { toast("Could not save: " + (err.message || err)); }
});

/* ---------- closing a case: reason, result and the family's view ---------- */
function openClose(p) {
  if (!db) return toast("Sign in to save");
  const c = { ...(p.closed || {}) }, dl = document.createElement("dialog"); dl.className = "cvdlg"; dl.setAttribute("aria-labelledby", "clT");
  const draw = () => { dl.innerHTML = `<div class="ch"><h2 id="clT">Close the case · ${esc(pname(p))}</h2></div>${MPR.closeHTML(p, c)}<p class="note" id="clMsg" aria-live="polite" style="color:var(--amb)"></p><div class="row" style="justify-content:flex-end;margin-top:10px"><button type="button" class="btn ghost" id="clX">Cancel</button><button type="button" class="btn red" id="clOk">Close the case</button></div>`; };
  draw(); document.body.append(dl); dl.showModal(); dl.onclose = () => dl.remove();
  dl.addEventListener("click", async e => {
    const b = e.target.closest("[data-cg]");
    if (b) { c.note = dl.querySelector("#clNote")?.value || ""; const k = b.dataset.cg, v = k === "fam" ? Number(b.dataset.cv) : b.dataset.cv; c[k] = c[k] === v ? "" : v; buzz(8); draw(); dl.querySelector(`[data-cg="${k}"][data-cv="${CSS.escape(String(v))}"]`)?.focus(); return; }
    if (e.target.id === "clX") return dl.close();
    if (e.target.id === "clOk") {
      c.note = dl.querySelector("#clNote").value.trim();
      if (!c.reason) { dl.querySelector("#clMsg").textContent = "Choose why the case is closing."; return; }
      const np = { ...p, active: false, closed: { reason: c.reason, result: c.result || "", fam: c.fam || "", note: c.note, at: today(), by: me() } };
      try { await db.doc("patients/" + p.id).set(np); S.patients[p.id] = np; dl.close(); toast("Case closed ✅ The final result goes to Dr. Jose with this week's PDF"); window.VIBE?.confetti(80); buzz([20, 30, 20]); render(); }
      catch (err) { toast("Could not save: " + (err.message || err)); }
    }
  });
}
async function reopenCase(p) {
  if (!db || !confirm(`Reopen the case for ${pname(p)}?`)) return;
  const np = { ...p, active: true }; delete np.closed;
  try { await db.doc("patients/" + p.id).set(np); S.patients[p.id] = np; toast("Case reopened"); render(); } catch (err) { toast("Could not save: " + (err.message || err)); }
}

/* ---------- SESSION ---------- */
const blankEx = () => ({ name: "", sets: "", reps: "", hold: "", freq: "", remarks: "" });
function openSession(pid, date) {
  const p = S.patients[pid]; if (!p) return;
  if (!ID && db) { toast("Set up your account first 🔒"); return openSetup(); }
  if (!canSee(p)) return toast("This patient belongs to another clinic");
  const s = S.sessions[sessKey(pid, date)];
  draft = s ? JSON.parse(JSON.stringify(s)) : { patientId: pid, date, field: p.field, clinic: p.clinic, therapist: me() || p.therapist || "", attendance: "Present", duration: "", acts: {}, actNotes: "", scores: {}, pain: "", status: "", exercises: [], remarks: "", w: MPR.carry(prevSession(pid, date)?.w) };
  draft._saved = !!s; draft.exercises ||= []; draft.scores ||= {}; draft.acts ||= {}; draft.w = MPR.fill(draft.w); draft._step = 0;
  draft._re = MPR.retestDue(p, Object.values(S.sessions), date);
  go("session", { pid, date });
}
function prevSession(pid, date) { return Object.values(S.sessions).filter(s => s.patientId === pid && s.date < date && s.attendance === "Present").sort((a, b) => b.date.localeCompare(a.date))[0]; }
function vSession() {
  const p = S.patients[ui.pid]; if (!p || !draft) return go("today");
  const F = FIELDS[p.field], prev = prevSession(p.id, draft.date), st = weekStats(p, monday(draft.date)), t = topicFor(p);
  const dname = parse(draft.date).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short" });
  $("main").innerHTML = header(`${avatar(p)} ${esc(pname(p))}`, `${esc(F.name)} · ${esc(p.diagnosis || "")}`, `<button class="btn ghost" id="back">← Back</button>`) +
  `<div class="two"><div class="card" id="sForm"></div><div>
   ${prev ? `<div class="card"><div class="ch"><h3>Last session · ${esc(short(prev.date))}</h3><span class="pill">${esc(prev.status || "—")}</span></div><p class="note" style="margin:0">${esc(Object.keys(prev.acts || {}).join(", ") || "No protocol ticked")}</p>${prev.remarks ? `<p style="font-size:14px;margin:8px 0 0">“${esc(prev.remarks)}”</p>` : ""}${(prev.exercises || []).length ? `<p class="note" style="margin:8px 0 0">${prev.exercises.length} exercises · ${esc(prev.exercises.map(x => x.name).slice(0, 4).join(", "))}${prev.exercises.length > 4 ? "…" : ""}</p>` : ""}</div>` : ""}
   ${guideCard(p, t, st)}
  </div></div>`;
  $("back").onclick = () => history.length > 1 && ui.prev ? go(ui.prev) : go("today");
  drawSessionForm(p, dname); bindGuide();
  /* swipe left or right to move between the wrap-up cards */
  const sf = $("sForm"); let tx = null, ty = 0;
  sf.addEventListener("touchstart", e => { tx = e.target.closest("input,textarea,select,.hmap,.seg") ? null : e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
  sf.addEventListener("touchend", e => {
    if (tx === null || !draft || draft.attendance !== "Present") return;
    const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty; tx = null;
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
    const n = Math.max(0, Math.min(3, (draft._step || 0) + (dx < 0 ? 1 : -1)));
    if (n !== (draft._step || 0)) { draft._step = n; buzz(8); drawSessionForm(S.patients[draft.patientId], sessTitle()); }
  }, { passive: true });
}
/* body-map parts and other drawn buttons work from the keyboard too */
document.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.matches?.('[role="button"][data-wg]')) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 })); } });
function seg(group, sc, val) {
  return `<div class="seg" data-g="${esc(group)}">${SC[sc].o.map(([v, l]) => `<button type="button" data-v="${esc(v)}" aria-pressed="${has(val) && String(val) === String(v)}" title="${esc(l)}">${esc(v)}</button>`).join("")}</div>`;
}
function drawSessionForm(p, dname) {
  const F = FIELDS[p.field], d = draft, meas = measuresFor(p), P = MPR.prof(p), pv = prevSession(p.id, d.date);
  d.w = MPR.fill(d.w); const step = Math.max(0, Math.min(3, d._step || 0)), c = MPR.complete(p, d);
  const top = `
  <div class="ch"><div><h2>${esc(dname || "")}</h2><span class="note">${d._saved ? "Saved record — you are editing it" : "After-therapy wrap-up"} · recorded by ${esc(me() || d.therapist || "—")}</span></div><input type="date" id="sDate" value="${esc(d.date)}" style="max-width:180px" aria-label="Session date"></div>
  ${!d._saved && pv && !Object.keys(d.acts || {}).length && !(d.exercises || []).length ? `<div class="quick"><span>⚡ Same plan as last time (${esc(short(pv.date))})?</span><button type="button" class="btn sm red" id="cpLast">Copy last session</button></div>` : ""}
  ${coverFor(p, d.date) ? `<div class="quick cvq"><span>🤝 Compensating for <b>${esc(coverFor(p, d.date))}</b> · this session goes into your compensated report</span></div>` : ""}
  <div class="row wtop"><span class="pill">${P.icon} ${esc(P.name)}</span><div class="chips" data-g="att">${ATT.map(a => `<button type="button" class="chip y" data-v="${a}" aria-pressed="${d.attendance === a}">${a}</button>`).join("")}</div><div class="f" style="width:130px"><label for="sDur">Minutes</label><input id="sDur" inputmode="numeric" value="${esc(d.duration)}" placeholder="45"></div></div>`;
  const save = `<div class="savebar${db && d.attendance === "Present" && c.ok ? " ready" : ""}"><span class="note">${db ? (d.attendance !== "Present" ? "Saved with the reason only" : c.ok ? "✅ Complete record · full points" : `${c.n} of ${c.of} done · still to tap: ${esc(c.miss.map(m => m[0].toLowerCase()).join(", "))}`) : "Sign in to claude.ai to save."}</span><div class="row"><button class="btn" id="sSave"${db ? "" : " disabled"}>${d._saved ? "Update" : "Save"}</button><button class="btn red" id="sNext"${db ? "" : " disabled"}>Save & next patient →</button></div></div>`;
  if (d.attendance !== "Present") { $("sForm").innerHTML = top + `<div class="f" style="margin-top:14px"><label for="sRem">Reason / remarks</label><textarea id="sRem">${esc(d.remarks)}</textarea></div>` + save; return snap(); }
  const exH = (x, i) => `<div class="exl">
    <div class="exh"><input class="exn" data-ex="${i}" data-k="name" value="${esc(x.name)}" placeholder="Exercise or activity" aria-label="Exercise ${i + 1} name"><button type="button" class="btn ghost sm" data-rm="${i}" aria-label="Remove ${esc(x.name || "this exercise")}">×</button></div>
    <div class="exa"><label><span>Sets</span><input data-ex="${i}" data-k="sets" value="${esc(x.sets)}" inputmode="numeric"></label><label><span>Reps</span><input data-ex="${i}" data-k="reps" value="${esc(x.reps)}" inputmode="numeric"></label><label><span>Hold s</span><input data-ex="${i}" data-k="hold" value="${esc(x.hold)}" inputmode="numeric"></label><label class="exlv"><span>Level</span><input data-ex="${i}" data-k="lvl" value="${esc(x.lvl || "")}" list="lvlList" placeholder="support, aid or load"></label></div>
    <div class="exb"><span class="note">How it went</span><div class="seg">${MPR.HOW.map(h => `<button type="button" data-exh="${i}" data-v="${esc(h)}" aria-pressed="${x.how === h}">${esc(h)}</button>`).join("")}</div><span class="note">vs last time</span><div class="seg">${MPR.VS.map(([v, l]) => `<button type="button" data-exv="${i}" data-v="${v}" aria-pressed="${x.vs === v}">${l}</button>`).join("")}</div></div>
    <label class="exrm"><span class="sr">Note for ${esc(x.name || "this exercise")}</span><input data-ex="${i}" data-k="remarks" value="${esc(x.remarks)}" placeholder="Note or progression (optional)"></label></div>`;
  const own = {
    acts: () => `<div class="sec">Treatment given <span class="note">tap everything done today</span></div>
      <div class="chips" data-g="acts">${F.acts.map(a => `<button type="button" class="chip act" data-a="${esc(a)}" aria-pressed="${!!d.acts[a]}">${esc(a)}</button>`).join("")}</div>
      <div class="f" style="margin-top:10px"><label for="sActN">Other techniques / protocol notes</label><input id="sActN" value="${esc(d.actNotes)}"></div>`,
    exercises: () => `<div class="sec">Exercises <span class="note">one line each · ${EX.length} in the library</span></div>
      <div class="row" style="align-items:flex-start"><div class="picker" style="flex:1 1 260px"><input id="exQ" placeholder="Search exercises — e.g. bridging, sit to stand, swing" autocomplete="off" aria-label="Search the exercise library"><div class="drop" id="exDrop" hidden></div></div>${pv?.exercises?.length ? '<button type="button" class="btn ghost" id="exPrev">Repeat last session\'s</button>' : ""}<button type="button" class="btn ghost" id="exAdd">+ Custom</button>${aiBtn("aiEx", "Suggest exercises")}</div><div id="aiExBox"></div>
      <datalist id="lvlList">${(P.lvl || []).map(l => `<option value="${esc(l)}">`).join("")}</datalist>
      <div class="exls">${d.exercises.length ? d.exercises.map(exH).join("") : '<p class="note">No exercises added yet.</p>'}</div>`,
    measures: () => meas.length ? `<div class="sec">Outcome measures <span class="note">today's score</span></div>${meas.map(m => `<div class="meas"><div><b style="font-size:14px">${esc(m.n)}</b>${m.goal ? `<small>${esc(m.goal)}</small>` : ""}<small>${esc(SC[m.sc].name)}${has(d.scores[m.k]) ? " · <b>" + esc(scoreLabel(m.sc, d.scores[m.k])) + "</b>" : ""}</small></div>${seg("score:" + m.k, m.sc, d.scores[m.k])}</div>`).join("")}` : "",
    status: () => `<div class="sec">Response today <span class="note">compared with the start of the session</span></div><div class="chips" data-g="status">${STATUS.map(x => `<button type="button" class="chip y" data-v="${x}" aria-pressed="${d.status === x}">${x}</button>`).join("")}</div>`,
    pain: () => F.pain || P.pain ? `<div class="sec">Pain at the end (0–10)</div>${seg("pain", "pain0", d.pain)}` : "",
    notes: () => `<div class="row" style="margin-top:18px;justify-content:space-between"><label for="sRem" class="lbl" style="margin:0">Therapist notes <span class="note">optional</span></label><div class="row">${micBtn("sRem")}${aiBtn("aiNote", "Write note with Claude")}</div></div><div class="f" style="margin-top:6px"><textarea id="sRem" placeholder="Anything the taps don't say: response to treatment, changes made, family feedback…">${esc(d.remarks)}</textarea></div>`
  };
  const body = MPR.CARDS[step][1].map(n => own[n] ? own[n]() : MPR.part(n, p, d, pv)).join("");
  const SHORT = ["What was done", "Performance", "How it went", "Firsts & home"];
  const steps = MPR.CARDS.map(([t], i) => { const ok = MPR.stepDone(p, d, i); return `<button type="button" class="wstep${i === step ? " on" : ""}${ok ? " done" : ""}" data-step="${i}" aria-current="${i === step ? "step" : "false"}" aria-label="Card ${i + 1} of 4: ${esc(t)}${ok ? ", done" : ""}"><b>${ok && i !== step ? "✓" : i + 1}</b><span>${esc(SHORT[i])}</span></button>`; }).join("");
  const nav = `<div class="wnav">${step ? `<button type="button" class="btn ghost" data-step="${step - 1}">← Back</button>` : "<span></span>"}${step < 3 ? `<button type="button" class="btn" data-step="${step + 1}">Next: ${esc(MPR.CARDS[step + 1][0])} →</button>` : c.ok ? '<span class="wok">✅ Record complete</span>' : `<span class="note">Still to tap: ${c.miss.map(m => `<button type="button" class="linkb" data-step="${m[1]}">${esc(m[0].toLowerCase())}</button>`).join(", ")}</span>`}</div>`;
  $("sForm").innerHTML = top + `<div class="wsteps" role="group" aria-label="Wrap-up cards">${steps}</div><div class="wbar" role="progressbar" aria-label="Record complete" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${c.pct}"><i style="width:${c.pct}%"></i></div>
    <div class="wcard" id="wCard"><h3 class="wct" tabindex="-1">${step + 1} · ${esc(MPR.CARDS[step][0])}</h3>${body}${nav}</div>` + save;
  snap();
}
SC.pain0 = { name: "Pain", min: 0, max: 10, o: Array.from({ length: 11 }, (_, i) => [i, String(i)]) };
document.addEventListener("click", e => {
  if (ui.view !== "session" || !draft || !e.target.closest("#sForm")) return;
  const p = S.patients[draft.patientId], t = e.target;
  const wb = t.closest("[data-wg]");
  if (wb && !wb.disabled) {
    const key = [wb.dataset.wg, wb.dataset.wv], kb = e.detail === 0, r = MPR.tap(draft, key[0], key[1]);
    buzz(r.first ? [20, 40, 20] : 10); if (r.first) window.VIBE?.confetti(90);
    drawSessionForm(p, sessTitle());
    if (kb || key[0] === "other") { const el = document.querySelector(`#sForm [data-wg="${CSS.escape(key[0])}"][data-wv="${CSS.escape(key[1])}"]`); el?.focus({ preventScroll: true }); if (key[0] === "other") document.querySelector(`#sForm [data-wi="oth:${CSS.escape(key[1])}"]`)?.focus(); }
    return;
  }
  const stp = t.closest("[data-step]");
  if (stp) { draft._step = Math.max(0, Math.min(3, Number(stp.dataset.step))); buzz(8); drawSessionForm(p, sessTitle()); $("sForm").scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); document.querySelector("#wCard .wct")?.focus?.(); return; }
  const eh = t.closest("[data-exh],[data-exv]");
  if (eh) { const i = +(eh.dataset.exh ?? eh.dataset.exv), k = eh.dataset.exh !== undefined ? "how" : "vs", x = draft.exercises[i]; if (x) x[k] = x[k] === eh.dataset.v ? "" : eh.dataset.v; buzz(8); drawSessionForm(p, sessTitle()); if (e.detail === 0) document.querySelector(`#sForm [data-ex${k === "how" ? "h" : "v"}="${i}"][data-v="${CSS.escape(eh.dataset.v)}"]`)?.focus(); return; }
  const sb = t.closest(".seg button"), ch = t.closest(".chip");
  if (sb) {
    const g = sb.parentElement.dataset.g, v = sb.dataset.v;
    if (g === "pain") draft.pain = String(draft.pain) === v ? "" : Number(v);
    else { const k = g.slice(6); draft.scores[k] = String(draft.scores[k]) === v ? "" : (v === "1+" || g.includes("Muscle tone") ? v : Number(v)); }
    return drawSessionForm(p, sessTitle());
  }
  if (ch) {
    const g = ch.parentElement.dataset.g;
    if (g === "acts") { draft.acts[ch.dataset.a] = !draft.acts[ch.dataset.a]; if (!draft.acts[ch.dataset.a]) delete draft.acts[ch.dataset.a]; ch.setAttribute("aria-pressed", !!draft.acts[ch.dataset.a]); return snap(); }
    if (g === "att") { draft.attendance = ch.dataset.v; return drawSessionForm(p, sessTitle()); }
    if (g === "status") { draft.status = draft.status === ch.dataset.v ? "" : ch.dataset.v; return drawSessionForm(p, sessTitle()); }
  }
  if (t.id === "exAdd") { draft.exercises.push(blankEx()); drawSessionForm(p, sessTitle()); document.querySelector(`[data-ex="${draft.exercises.length - 1}"][data-k=name]`)?.focus(); return; }
  if (t.id === "exPrev") { const pv = prevSession(p.id, draft.date); const names = new Set(draft.exercises.map(x => x.name)); pv.exercises.forEach(x => { if (!names.has(x.name)) draft.exercises.push({ ...x, remarks: "", how: "", vs: "" }); }); return drawSessionForm(p, sessTitle()); }
  if (t.dataset.rm !== undefined) { draft.exercises.splice(+t.dataset.rm, 1); return drawSessionForm(p, sessTitle()); }
  const pick = t.closest("#exDrop button");
  if (pick) { const x = EX[+pick.dataset.i]; draft.exercises.push({ name: x.n, sets: x.s, reps: x.r, hold: x.h === "0" ? "" : x.h, freq: x.q, remarks: x.cue || "" }); toast("Added: " + x.n); return drawSessionForm(p, sessTitle()); }
  if (t.id === "sSave") saveSession();
  if (t.id === "sNext") saveSession(true);
  if (t.id === "cpLast") { copyLast(p); toast("⚡ Plan copied — now rate today's scores"); buzz(15); return drawSessionForm(p, sessTitle()); }
  if (t.id === "aiNote") aiNote(p);
  if (t.id === "aiEx") aiExercises(p);
  const ax = t.closest("[data-aiex]"); if (ax) { const x = EX[+ax.dataset.aiex]; draft.exercises.push({ name: x.n, sets: x.s, reps: x.r, hold: x.h === "0" ? "" : x.h, freq: x.q, remarks: x.cue || "" }); toast("Added: " + x.n); buzz(15); ax.textContent = "✓ Added"; ax.disabled = true; const box = $("aiExBox").innerHTML; drawSessionForm(p, sessTitle()); $("aiExBox").innerHTML = box; }
});
const sessTitle = () => parse(draft.date).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short" });
document.addEventListener("input", e => {
  const t = e.target;
  if (ui.view === "session" && draft && t.closest("#sForm")) {
    if (t.id === "sDur") draft.duration = t.value; if (t.id === "sRem") draft.remarks = t.value; if (t.id === "sActN") draft.actNotes = t.value;
    if (t.dataset.ex !== undefined) draft.exercises[+t.dataset.ex][t.dataset.k] = t.value;
    if (t.dataset.wi) { const j = t.dataset.wi.indexOf(":"); MPR.input(draft, t.dataset.wi.slice(0, j), t.dataset.wi.slice(j + 1), t.value); if (t.dataset.wi.startsWith("reps:")) t.closest(".wrow")?.querySelectorAll(".seg button").forEach(b => b.setAttribute("aria-pressed", "false")); }
    if (t.id === "exQ") exSearch(t.value, FIELDS[S.patients[draft.patientId].field].c, "exDrop");
    snap();
  }
});
document.addEventListener("change", e => { if (e.target.id === "sDate" && draft) { const pid = draft.patientId; openSession(pid, e.target.value); } });
function exSearch(q, fc, dropId) {
  q = q.toLowerCase().trim(); const dr = $(dropId);
  if (q.length < 2) { dr.hidden = true; return; }
  const words = q.split(/\s+/);
  const r = EX.map((x, i) => ({ x, i, s: words.every(w => (x.n + " " + x.c).toLowerCase().includes(w)) ? (x.f.includes(fc) ? 2 : 1) : 0 })).filter(o => o.s).sort((a, b) => b.s - a.s).slice(0, 14);
  dr.innerHTML = r.map(o => `<button type="button" data-i="${o.i}">${esc(o.x.n)}<br><small>${esc(o.x.c)} · ${esc(o.x.s)}×${esc(o.x.r)}${o.x.h !== "0" ? " · hold " + esc(o.x.h) + "s" : ""} · ${esc(o.x.q)}</small></button>`).join("") || '<div class="note" style="padding:10px">No match — use “+ Custom”.</div>';
  dr.hidden = false;
}
document.addEventListener("click", e => { if (!e.target.closest(".picker")) document.querySelectorAll(".drop").forEach(d => d.hidden = true); }, true);
async function saveSession(next) {
  if (!db || !draft) return;
  const d = JSON.parse(JSON.stringify(draft)); delete d._saved; delete d._step; delete d._re;
  d.exercises = (d.exercises || []).filter(x => (x.name || "").trim()); d.therapist = me() || d.therapist; d.updatedAt = new Date().toISOString();
  if (d.attendance === "Present") { d.w = MPR.tidy(d.w); d.pf = MPR.profileOf(S.patients[d.patientId]); d.wv = 1; } else delete d.w;
  const cpl = MPR.complete(S.patients[d.patientId], d), cnote = d.attendance !== "Present" || cpl.ok ? "" : ` · ${cpl.miss.length} to tap later`;
  const cf = coverFor(S.patients[d.patientId], d.date); if (cf) d.cover = cf;
  try {
    await db.doc("sessions/" + sessKey(d.patientId, d.date)).set(d); audit("edit-session", S.patients[d.patientId]); S.sessions[sessKey(d.patientId, d.date)] = d;
    window.VIBE?.confetti(60); buzz(30); draft = null;
    const n = next && nextUnrecorded(d.patientId);
    if (n) { toast(`Saved ✅${cnote} Next up: ${pname(n)}`); quickLog(n.id); }
    else { toast(next ? `Saved ✅${cnote} That's everyone for today 🎉` : cnote ? `Saved ✅${cnote}. Finish them from Today` : "Complete record saved ✅ Full points for this session"); if (next) window.VIBE?.confetti(160); go("today"); }
  } catch (err) { toast("Could not save: " + (err.message || err)); }
}

/* ---------- WEEKLY REPORTS (therapist) ---------- */
function weekPicker() { return `<div class="row"><button class="btn ghost sm" id="wPrev" aria-label="Previous week">‹</button><b style="min-width:180px;text-align:center">${esc(short(ui.week))} – ${esc(nice(addDays(ui.week, 5)))}</b><button class="btn ghost sm" id="wNext" aria-label="Next week">›</button></div>`; }
function bindWeek() { $("wPrev").onclick = () => { ui.week = addDays(ui.week, -7); render(); }; $("wNext").onclick = () => { ui.week = addDays(ui.week, 7); render(); }; }
function handoff(rows,mon){
 const launch=$("pack"), available=rows.filter(r=>["submitted","reviewed"].includes(r.rs));
 launch.disabled=!available.length;
 launch.onclick=()=>{
  const d=document.createElement("dialog");d.className="dispatch";
  const clinics=[...new Set(available.map(r=>r.p.clinic))];
  d.innerHTML=`<div class="ch"><h2>Weekly handoff</h2><button class="btn" id="exitPack">Close</button></div>
  <p>${esc(nice(mon))} – ${esc(nice(addDays(mon,5)))} · Admin only</p>
  <label>Clinic<select id="destination">${clinics.map((c,i)=>`<option value="${i}">${esc(c||"Clinic unassigned")}</option>`).join("")}</select></label>
  <div id="recipientList"></div>
  <p class="note">Select only authorised records. Check the PDF and the admin chat before sending. WhatsApp requires your final tap.</p>
  <button class="btn red" id="makePack">Prepare PDF</button><div id="resultPack" role="status"></div>`;
  document.body.append(d); d.showModal();
  let url, generation=0;
  const reset=()=>{generation++;if(url)URL.revokeObjectURL(url);url=null;$("resultPack").innerHTML="";$("makePack").disabled=false;};
  d.onclose=()=>{reset();d.remove()};
  $("exitPack").onclick=()=>d.close();
  const list=$("recipientList");
  function populate(){
   reset();
   list.innerHTML='<label><input type="checkbox" id="allPack"> Select all final reports in this clinic</label>'+available.map(({p},i)=>p.clinic===clinics[+$("destination").value]?`<label><input type="checkbox" data-case="${i}"> ${esc(pname(p))}</label>`:"").join("");
  }
  $("destination").onchange=populate;populate();
  list.onchange=e=>{reset();const all=[...list.querySelectorAll("[data-case]")];if(e.target.id==="allPack")all.forEach(a=>a.checked=e.target.checked);$("allPack").checked=all.every(a=>a.checked)};
  $("makePack").onclick=async()=>{
   reset();const version=generation, result=$("resultPack");
   const chosen=[...list.querySelectorAll("[data-case]:checked")].map(b=>available[+b.dataset.case].p);
   if(!chosen.length){result.textContent="Choose at least one report.";return}
   const valid=()=>chosen.every(p=>["submitted","reviewed"].includes(wkStatus(p.id,mon))&&S.patients[p.id]?.clinic===p.clinic&&canSee(S.patients[p.id]));
   if(!valid()){result.textContent="Reports changed. Close and reopen the list.";return}
   $("makePack").disabled=true;result.textContent="Creating your packet…";
   try{
    const blob=await window.MPPDF.packet(chosen.map(p=>p.id),mon);
    if(version!==generation)return;
    const name=("REPORTS "+me()+" "+(chosen[0].clinic||"").split(",")[0]+" "+mon).replace(/[^\p{L}\p{N} ._-]/gu,"").replace(/\s+/g," ").trim()+".pdf",file=new File([blob],name,{type:"application/pdf"});
    url=URL.createObjectURL(blob);
    result.innerHTML=`<p>${chosen.length} report(s) · ${Math.ceil(blob.size/1024)} KB</p>
     <div class="row"><a class="btn" target="_blank" rel="noopener" href="${url}">Preview PDF</a><button class="btn" id="savePacket">Download PDF</button></div>
     <label><input type="checkbox" id="approvePack"> I checked the report list and PDF for this admin.</label>
     <button class="btn red" id="sendPacket" disabled>Share via WhatsApp</button>
     <p class="note" id="sendHelp">Choose WhatsApp, then the verified admin contact. If file sharing is unavailable, download and attach the PDF manually in WhatsApp.</p>`;
    $("savePacket").onclick=async()=>{try{if(window.MP.dl)await window.MP.dl.save({filename:name,data:blob});else{const a=document.createElement("a");a.href=url;a.download=name;a.click()}}catch{$("sendHelp").textContent="Download cancelled or unavailable. Try Preview PDF."}};
    const native=navigator.share&&navigator.canShare?.({files:[file]});
    const send=$("sendPacket");
    if(!native)send.textContent="Open WhatsApp · attach manually";
    $("approvePack").onchange=e=>send.disabled=!e.target.checked;
    send.onclick=async()=>{
     if(!valid()){reset();return}
     if(!native){window.open("https://web.whatsapp.com/","_blank","noopener,noreferrer");return}
     try{await navigator.share({files:[file]})}catch(e){if(d.open)$("sendHelp").textContent=e.name==="AbortError"?"Sharing cancelled.":"Download the PDF and attach it in WhatsApp."}
    };
   }catch(e){if(version===generation){result.textContent="Could not prepare PDF. "+e.message;$("makePack").disabled=false}}
  };
 };
}
function vReports() {
  const ps = plist().filter(p => !p.coverOnly && inClinic(p) && (p.active !== false || weekStats(p, ui.week).rec.length));
  const rows = ps.map(p => ({ p, st: weekStats(p, ui.week), rs: wkStatus(p.id, ui.week) })).filter(r => r.st.rec.length || r.rs !== "none");
  $("main").innerHTML = header("Weekly reports", "Write each patient's weekly notes and finalise them before sharing the PDF", weekPicker()) +
  `<div class="kpis"><div class="kpi"><span>Patients seen this week</span><b>${rows.length}</b></div><div class="kpi"><span>Not started</span><b>${rows.filter(r => r.rs === "none").length}</b></div><div class="kpi"><span>Drafts</span><b>${rows.filter(r => r.rs === "draft").length}</b></div><div class="kpi"><span>Finalised / reviewed</span><b>${rows.filter(r => ["submitted", "reviewed"].includes(r.rs)).length}</b></div></div>
  <div class="handoff"><div><b>Weekly PDF → WhatsApp</b><div class="note">Final reports only · One clinic per packet · Check regional-language text in preview</div></div><button id="pack" class="btn red">Prepare for admin</button></div>${coverRepCard(ui.week)}  <div class="card"><div class="list" id="rList">${rows.length ? rows.map(({ p, st, rs }) => `<div class="it">${avatar(p)}<div class="who"><b>${esc(pname(p))}</b><small>${esc(FIELDS[p.field].name)} · ${st.att.length}/${st.planned} sessions · ${esc(p.therapist || "")}</small></div>${overallPill(st.overall)}${statusPill(rs)}<button class="btn ${rs === "none" || rs === "draft" ? "red" : "ghost"} sm" data-r="${esc(p.id)}">${rs === "none" ? "Write report" : rs === "draft" ? "Continue" : "View"}</button></div>`).join("") : `<div class="empty">${ready ? "No sessions recorded in this week yet." : "Loading…"}</div>`}</div></div>`;
  bindWeek();handoff(rows,ui.week);bindCoverRep(ui.week);
  $("rList").onclick = e => { const b = e.target.closest("[data-r]"); if (b) openReport(b.dataset.r, ui.week); };
}
function openReport(pid, mon, from) {
  const w = S.weeks[pid + "_" + mon] || {};
  wdraft = { overall: w.overall || "", functional: w.functional || "", barriers: w.barriers || "", next: w.next || "", comments: w.comments || "", hep: (w.hep || []).map(x => ({ ...x })), adminNote: w.adminNote || "", gp: { ...(w.gp || {}) }, use: w.use || "", fam: w.fam || "", plan: { ...(w.plan || {}) } };
  go("report", { pid, week: mon, from: from || "reports" });
}
function vReport() {
  const p = S.patients[ui.pid]; if (!p || !canSee(p)) return go("reports");
  const mon = ui.week, st = weekStats(p, mon), w = S.weeks[p.id + "_" + mon] || {}, rs = wkStatus(p.id, mon), t = topicFor(p), adminMode = ui.from === "admin";
  wdraft ||= { overall: "", functional: "", barriers: "", next: "", comments: "", hep: [], adminNote: "", gp: {}, use: "", fam: "", plan: {} };
  wdraft.gp ||= {}; wdraft.plan ||= {};
  const tr = weekTrend(p, mon, 6), P = MPR.prof(p), prevWk = DAYS.map((_, i) => S.sessions[sessKey(p.id, addDays(mon, i - 7))]).filter(Boolean), RW = MPR.week(p, st.rec, prevWk), exw = MPR.exWeek(st.rec);
  $("main").innerHTML = header(`${avatar(p)} ${esc(pname(p))}`, `Weekly report · ${esc(FIELDS[p.field].name)} · ${esc(short(mon))} – ${esc(nice(addDays(mon, 5)))}`, `<button class="btn ghost" id="back">← Back</button>${statusPill(rs)}<button class="btn" id="pdfB">Download PDF</button>`) +
  `<div class="two"><div>
   <div class="card"><div class="ch"><h2>Week at a glance</h2>${overallPill(st.overall)}</div>
     <div class="kpis" style="margin-bottom:6px"><div class="kpi"><span>Sessions</span><b>${st.att.length}/${st.planned || "—"}</b></div><div class="kpi"><span>Therapy minutes</span><b>${st.minutes}</b></div><div class="kpi"><span>Exercises used</span><b>${st.exAgg.length}</b></div><div class="kpi"><span>Goal progress</span><b>${st.goals.length && avg(st.goals.map(g => g.last)) !== null ? Math.round(avg(st.goals.map(g => g.last))) + "%" : "—"}</b></div></div>
     <div class="dots" style="margin:6px 0 4px">${st.dates.map((d, i) => { const s = st.ss[i]; return `<span class="${s ? (s.attendance === "Present" ? "p" : s.attendance === "Absent" ? "x" : "c") : ""}" title="${esc(DAYS[i])} ${esc(short(d))}">${DAYS[i].slice(0, 2)}</span>`; }).join("")}</div>
     <div class="sec">Outcome change this week</div>${dumbbells(st.meas)}
     <div class="sec">Daily progress</div>${lineChart([{ name: "Average score", c: "#39d0ff", v: st.dailyAvg }, ...(FIELDS[p.field].pain ? [{ name: "Pain ×10", c: "#ff3b47", dash: 1, v: st.pain.map(x => x === null ? null : x * 10) }] : [])], DAYS, { label: "Daily average", h: 160 })}
     <div class="sec">Six-week trend</div>${lineChart([{ name: "Weekly average", c: "#ff3b47", v: tr.map(x => x.v) }], tr.map(x => short(x.mon)), { label: "Six-week trend", h: 150 })}
     ${st.acts.length ? `<div class="sec">Treatment delivered</div>${st.acts.sort((a, b) => b[1] - a[1]).map(([a, n]) => `<div class="row" style="gap:10px;margin:5px 0;font-size:13.5px"><span style="flex:0 0 190px">${esc(a)}</span><div class="bar" style="flex:1"><i style="width:${n / Math.max(1, st.att.length) * 100}%;background:var(--cy)"></i></div><b>${n}</b></div>`).join("")}` : ""}
   </div>
   <div class="card"><div class="ch"><h2>${P.icon} Rehab this week</h2><span class="note">${esc(P.name)}</span></div>${RW.sessions ? MPR.weekHTML(p, RW) : '<p class="note">No sessions this week yet.</p>'}</div>
   <div class="card" id="wForm"><div class="ch"><h2>Saturday check-in</h2><span class="note">a few taps · 2 minutes</span></div>
     ${MPR.weeklyHTML(p, wdraft, adminMode)}
     <div class="sec">This week's exercises → next week's plan</div>${MPR.planHTML(exw, wdraft, adminMode)}
     ${adminMode || !exw.length ? "" : '<div class="row" style="margin-top:10px"><button type="button" class="btn ghost" id="planHep">Make the home programme from this plan</button></div>'}
     <div class="ch" style="margin-top:22px"><h2>Therapist's weekly notes</h2>${adminMode ? "" : aiBtn("aiWeek", "Draft with Claude")}</div>
     <div class="note" style="background:var(--soft);padding:10px 12px;border-radius:10px;margin-bottom:12px"><b>Auto-summary:</b> ${esc(autoSummary(p, st))}</div>
     <div class="grid">${[["overall", "Overall progression"], ["functional", "Functional improvements"], ["barriers", "Barriers"], ["next", "Plan for next week"]].map(([k, l]) => `<div class="f"><div class="row" style="justify-content:space-between"><label for="w_${k}" class="lbl">${l}</label>${adminMode ? "" : micBtn("w_" + k)}</div><textarea id="w_${k}" data-w="${k}"${adminMode ? " readonly" : ""}>${esc(wdraft[k])}</textarea></div>`).join("")}</div>
     <div class="f" style="margin-top:12px"><label for="w_comments">Message for parents / patient</label><textarea id="w_comments" data-w="comments"${adminMode ? " readonly" : ""}>${esc(wdraft.comments)}</textarea></div>
     ${aiOK() && !adminMode ? `<div class="sec">Message for WhatsApp</div><div class="row"><select id="aiLang" style="max-width:200px">${["English", "Kannada", "Telugu", "Hindi", "Tamil", "Urdu", "Malayalam"].map(l => `<option>${l}</option>`).join("")}</select><button type="button" class="btn sm cy" id="aiParent">✨ Write parent / patient message</button></div><div id="aiParentOut" hidden style="margin-top:10px;padding:14px;border-radius:14px;background:rgba(57,208,255,.08);border:1px solid rgba(57,208,255,.3)"><p style="margin:0 0 10px;white-space:pre-wrap"></p><button type="button" class="btn sm" id="aiCopy">Copy for WhatsApp</button></div>` : ""}
     <div class="sec">Home exercise programme</div>
     ${adminMode ? "" : `<div class="row"><div class="picker" style="flex:1 1 260px"><input id="hepQ" placeholder="Add from exercise library…" autocomplete="off"><div class="drop" id="hepDrop" hidden></div></div><button class="btn ghost" id="hepWeek">Add this week's exercises</button><button class="btn ghost" id="hepAdd">+ Custom</button></div>`}
     <div class="scroll" tabindex="0" style="margin-top:10px"><table class="ex"><thead><tr><th style="min-width:180px">Exercise</th><th>Sets</th><th>Reps</th><th>Hold s</th><th>Frequency</th><th style="min-width:170px">Instructions / precautions</th><th></th></tr></thead><tbody>${wdraft.hep.length ? wdraft.hep.map((x, i) => `<tr>${["name", "sets", "reps", "hold", "freq", "instr"].map(k => `<td><input data-h="${i}" data-k="${k}" value="${esc(x[k])}" aria-label="${k}"${["sets", "reps", "hold"].includes(k) ? ' style="width:60px"' : k === "freq" ? ' style="width:100px"' : ""}${adminMode ? " readonly" : ""}></td>`).join("")}<td>${adminMode ? "" : `<button class="btn ghost sm" data-rmh="${i}" aria-label="Remove">×</button>`}</td></tr>`).join("") : '<tr><td colspan="7" class="note">No home exercises yet.</td></tr>'}</tbody></table></div>
     ${adminMode ? "" : `<div class="row" style="margin-top:16px;justify-content:flex-end"><button class="btn ghost" id="wDraft"${db ? "" : " disabled"}>Save draft</button><button class="btn red" id="wSubmit"${db ? "" : " disabled"}>${rs === "submitted" || rs === "reviewed" ? "Update final report" : "Finalise for PDF"}</button></div>`}
   </div>
   ${adminMode || w.adminNote ? `<div class="card" style="border-left:4px solid var(--navy)"><div class="ch"><h2>Admin review</h2>${w.reviewedBy ? `<span class="note">Reviewed by ${esc(w.reviewedBy)} · ${esc(short((w.reviewedAt || "").slice(0, 10)))}</span>` : ""}</div>${adminMode ? `<div class="f"><label for="aNote">Admin comments for the therapist</label><textarea id="aNote">${esc(wdraft.adminNote)}</textarea></div><div class="row" style="margin-top:12px;justify-content:flex-end"><button class="btn red" id="aRev"${db ? "" : " disabled"}>Mark reviewed</button></div>` : `<p style="margin:0">${esc(w.adminNote)}</p>`}</div>` : ""}
  </div><div>${guideCard(p, t, st)}
   ${w.submittedBy ? `<div class="card"><h3>Submission</h3><p class="note" style="margin:6px 0 0">Submitted by ${esc(w.submittedBy)} on ${esc(nice((w.submittedAt || "").slice(0, 10)))}</p></div>` : ""}
  </div></div>`;
  $("back").onclick = () => go(ui.from || "reports");
  $("pdfB").onclick = () => window.MPPDF?.download([p.id], mon);
  bindGuide();
  const f = $("wForm");
  f.oninput = e => { const t = e.target; if (t.dataset.w) wdraft[t.dataset.w] = t.value; if (t.dataset.h !== undefined) wdraft.hep[+t.dataset.h][t.dataset.k] = t.value; if (t.id === "hepQ") exSearch(t.value, FIELDS[p.field].c, "hepDrop"); snap(); };
  f.onclick = async e => {
    const t = e.target, pick = t.closest("#hepDrop button");
    const wk = t.closest("[data-wk]");
    if (wk && !wk.disabled) {
      const k = wk.dataset.wk, v = wk.dataset.wv;
      if (k === "plan") { const n = wk.dataset.wn; wdraft.plan[n] = wdraft.plan[n] === v ? "" : v; }
      else if (k.startsWith("gp")) { const g = "g" + k.slice(2); wdraft.gp[g] = wdraft.gp[g] === v ? "" : v; }
      else if (k === "fam") wdraft.fam = Number(wdraft.fam) === Number(v) ? "" : Number(v);
      else wdraft[k] = wdraft[k] === v ? "" : v;
      const on = k === "plan" ? wdraft.plan[wk.dataset.wn] : k.startsWith("gp") ? wdraft.gp["g" + k.slice(2)] : wdraft[k];
      wk.parentElement.querySelectorAll("[data-wk]").forEach(b => b.setAttribute("aria-pressed", String(String(on) === b.dataset.wv)));
      buzz(8); snap(); return;
    }
    if (t.id === "planHep") {
      let n = 0;
      exw.forEach(x => { const v = wdraft.plan[x.name], i = wdraft.hep.findIndex(h => h.name === x.name);
        if (v === "stop") { if (i >= 0) { wdraft.hep.splice(i, 1); n++; } return; }
        if (!v) return;
        const row = { name: x.name, sets: x.last.sets || "", reps: x.last.reps || "", hold: x.last.hold || "", freq: x.last.freq || "1×/day", instr: v === "progress" ? "Progress: a little harder this week" : v === "change" ? "Change: new version shown in the session" : (x.last.lvl ? "Level: " + x.last.lvl : "") };
        if (i >= 0) wdraft.hep[i] = { ...wdraft.hep[i], ...row, instr: row.instr || wdraft.hep[i].instr }; else wdraft.hep.push(row); n++; });
      toast(n ? `Home programme updated from the plan (${n})` : "Tap Keep, Progress, Change or Stop first"); buzz(15); return vReport();
    }
    if (pick) { const x = EX[+pick.dataset.i]; wdraft.hep.push({ name: x.n, sets: x.s, reps: x.r, hold: x.h === "0" ? "" : x.h, freq: x.q, instr: x.cue || "" }); return vReport(); }
    if (t.id === "hepAdd") { wdraft.hep.push({}); return vReport(); }
    if (t.id === "aiWeek") return aiWeek(p, mon);
    if (t.id === "aiParent") return aiParent(p, mon);
    if (t.id === "aiCopy") return copyText($("aiParentOut").querySelector("p").textContent);
    if (t.id === "hepWeek") { const names = new Set(wdraft.hep.map(x => x.name)); st.exAgg.forEach(e2 => { if (!names.has(e2.name)) wdraft.hep.push({ name: e2.name, sets: e2.last.sets, reps: e2.last.reps, hold: e2.last.hold, freq: e2.last.freq || "1×/day", instr: "" }); }); return vReport(); }
    if (t.dataset.rmh !== undefined) { wdraft.hep.splice(+t.dataset.rmh, 1); return vReport(); }
    if (t.id === "wDraft" || t.id === "wSubmit") {
      const sub = t.id === "wSubmit";
      const doc = { ...(S.weeks[p.id + "_" + mon] || {}), patientId: p.id, week: mon, clinic: p.clinic, field: p.field, therapist: me() || p.therapist || "", ...wdraft, hep: wdraft.hep.filter(x => (x.name || "").trim()) };
      if (sub) { doc.status = "submitted"; doc.submittedBy = me() || p.therapist || ""; doc.submittedAt = new Date().toISOString(); } else {doc.status="draft";delete doc.submittedAt;delete doc.submittedBy;}
      try { await db.doc("weeks/" + p.id + "_" + mon).set(doc); S.weeks[p.id + "_" + mon] = doc; toast(sub ? "Finalised · Use Weekly reports to share your PDF" : "Draft saved"); if (sub) { window.VIBE?.confetti(120); buzz([30, 40, 30]); } render(); }
      catch (err) { toast("Could not save: " + (err.message || err)); }
    }
  };
  if ($("aRev")) $("aRev").onclick = async () => {
    const doc = { ...(S.weeks[p.id + "_" + mon] || { patientId: p.id, week: mon, clinic: p.clinic, field: p.field }), adminNote: $("aNote").value.trim(), status: "reviewed", reviewedBy: me() || "Admin", reviewedAt: new Date().toISOString() };
    try { await db.doc("weeks/" + p.id + "_" + mon).set(doc); S.weeks[p.id + "_" + mon] = doc; toast("Marked reviewed"); go("admin"); } catch (err) { toast("Could not save: " + (err.message || err)); }
  };
  if ($("aNote")) $("aNote").oninput = e => { wdraft.adminNote = e.target.value; };
}

/* ---------- LIBRARY: MotionPlus Handbook ---------- */
const SHELVES = [
  ["neuro", "Neurology", "🧠", "#9b7bff", t => /Neurology/.test(t.s)],
  ["msk", "Musculoskeletal", "🦴", "#ff8a3d", t => /Musculoskeletal|Manual/.test(t.s)],
  ["sports", "Sports", "🏃", "#2fe39a", t => /Sports/.test(t.s)],
  ["paeds", "Paediatrics", "👶", "#ff5fa2", t => /Paediatrics/.test(t.s)],
  ["ei", "Early intervention", "🌱", "#7ed957", t => /Early Intervention/.test(t.s)],
  ["cardio", "Cardio-respiratory", "🫁", "#39d0ff", t => /Cardio/.test(t.s)],
  ["exth", "Exercise therapy", "💪", "#ffd400", t => /Exercise therapy/.test(t.s)],
  ["rehab", "Rehab & more", "✨", "#ff3b47", t => /Rehabilitation|Geriatrics|Pain|Women/.test(t.s)]
];
const shelfOf = t => SHELVES.find(s => s[4](t)) || SHELVES[7];
const BM = () => store.get("mp.bm", []), RECENT = () => store.get("mp.recent", []);
const snip = (s, n = 140) => { s = String(s || ""); return s.length > n ? s.slice(0, s.lastIndexOf(" ", n)) + "…" : s; };
function topicCard(t) {
  const sh = shelfOf(t);
  return `<button class="tcard" data-id="${esc(t.id)}" style="--c:${sh[3]}"><span class="tc-top"><span class="tc-emo">${sh[2]}</span><span class="pill" style="background:color-mix(in srgb,${sh[3]} 18%,transparent);color:${sh[3]}">${esc(sh[1])}</span>${BM().includes(t.id) ? "<span>⭐</span>" : ""}</span><b>${esc(t.t)}</b><span class="note">${esc(snip(t.simple))}</span></button>`;
}
function vLibrary() {
  $("main").innerHTML = header("Library", `MotionPlus Handbook · ${LIB.length} clinical guides · ${EX.length} exercises`) +
  `<div class="tabs" role="tablist"><button role="tab" data-t="guide" aria-selected="${ui.libTab !== "ex"}">📖 Handbook</button><button role="tab" data-t="ex" aria-selected="${ui.libTab === "ex"}">🏋️ Exercise library</button></div><div id="libB"></div>`;
  document.querySelector(".tabs").onclick = e => { const b = e.target.closest("button"); if (b) { ui.libTab = b.dataset.t; ui.topic = null; vLibrary(); } };
  ui.libTab === "ex" ? libEx() : libGuide();
}
function libEx() {
  const fc = { "": "All fields", o: "Sports & Ortho", n: "Neuro", p: "Pediatric", s: "Sensory", t: "Speech" };
  $("libB").innerHTML = `<div class="card"><div class="ch"><input id="lq" placeholder="🔎 Search exercises" value="${esc(ui.libQ)}" style="max-width:320px"><div class="chips" id="lf">${Object.entries(fc).map(([k, l]) => `<button class="chip" data-f="${k}" aria-pressed="${ui.libField === k}">${l}</button>`).join("")}</div></div><div id="lres"></div></div>`;
  const draw = () => {
    const q = ui.libQ.toLowerCase(), f = ui.libField;
    const r = EX.filter(x => (!f || x.f.includes(f)) && (!q || (x.n + " " + x.c).toLowerCase().includes(q)));
    const g = {}; r.forEach(x => (g[x.c] ||= []).push(x));
    $("lres").innerHTML = Object.keys(g).length ? Object.entries(g).map(([c, xs]) => `<div class="sec">${esc(c)} <span class="note">${xs.length}</span></div><div class="exgrid">${xs.map(x => `<div class="exc"><b>${esc(x.n)}</b><span class="row" style="gap:6px"><span class="pill n">${esc(x.s)} × ${esc(x.r)}</span>${x.h !== "0" ? `<span class="pill a">hold ${esc(x.h)} s</span>` : ""}<span class="pill">${esc(x.q)}</span></span>${x.cue ? `<small class="note">💡 ${esc(x.cue)}</small>` : ""}</div>`).join("")}</div>`).join("") : '<div class="empty">No exercises match.</div>';
  };
  draw();
  $("lq").oninput = e => { ui.libQ = e.target.value; draw(); };
  $("lf").onclick = e => { const b = e.target.closest("[data-f]"); if (!b) return; ui.libField = b.dataset.f; $("lf").querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b)); draw(); };
}
function libGuide() {
  const t = ui.topic && LIB.find(x => x.id === ui.topic);
  if (t) return libRead(t);
  const q = (ui.gq || "").toLowerCase(), shelf = ui.shelf || "";
  const mine = [...new Map(myClinicPatients().map(p => topicFor(p)).filter(Boolean).map(x => [x.id, x])).values()];
  const recent = RECENT().map(id => LIB.find(x => x.id === id)).filter(Boolean).slice(0, 4), bms = BM().map(id => LIB.find(x => x.id === id)).filter(Boolean);
  const list = LIB.filter(x => (!shelf || SHELVES.find(s => s[0] === shelf)[4](x)) && (!q || (x.t + "|" + x.k + "|" + x.s + "|" + x.simple).toLowerCase().includes(q)));
  const fact = factOfDay();
  $("libB").innerHTML = `
  <div class="hb-hero"><div><span class="pill a">📖 MotionPlus Handbook</span><h2>Every condition you treat,<br><span class="grad">explained and ready to use.</span></h2><p class="note" style="font-size:15px">Plain explanations, step-by-step treatment flows, outcome measures, red flags and evidence — from the Learn Anywhere library.</p>
    <input id="gq" placeholder="🔎 Search — cerebral palsy, ACL, stroke, autism, frozen shoulder…" value="${esc(ui.gq || "")}" style="min-height:54px;font-size:17px;margin-top:8px"></div>
    ${fact ? `<button class="hb-fact" data-id="${esc(fact.id)}"><span class="note">🧠 Today's pick</span><b>${esc(fact.t)}</b><span class="note">${esc(snip(fact.simple, 110))}</span><span class="pill n" style="width:fit-content">Read →</span></button>` : ""}</div>
  <div class="shelves">${SHELVES.map(([k, n, e, c, f]) => `<button class="shelf" data-shelf="${k}" aria-pressed="${shelf === k}" style="--c:${c}"><span style="font-size:26px">${e}</span><b>${n}</b><small>${LIB.filter(f).length} guides</small></button>`).join("")}</div>
  ${!q && !shelf ? `${mine.length ? `<div class="sec">For your patients <span class="note">matched from their diagnoses</span></div><div class="tgrid">${mine.slice(0, 6).map(topicCard).join("")}</div>` : ""}
  ${recent.length ? `<div class="sec">Continue reading</div><div class="tgrid">${recent.map(topicCard).join("")}</div>` : ""}
  ${bms.length ? `<div class="sec">⭐ Saved</div><div class="tgrid">${bms.map(topicCard).join("")}</div>` : ""}` : ""}
  <div class="sec">${shelf ? esc(SHELVES.find(s => s[0] === shelf)[1]) : q ? "Results" : "All guides"} <span class="note">${list.length}</span>${shelf ? '<button class="btn sm ghost" id="shX" style="margin-left:8px">Clear ✕</button>' : ""}</div>
  <div class="tgrid">${list.slice(0, ui.gAll ? 400 : 24).map(topicCard).join("") || '<div class="empty">No guide matches.</div>'}</div>
  ${list.length > 24 && !ui.gAll ? `<div style="text-align:center;margin-top:14px"><button class="btn" id="gMore">Show all ${list.length}</button></div>` : ""}`;
  $("gq").oninput = e => { ui.gq = e.target.value; ui.gAll = false; libGuide(); const g = $("gq"); g.focus(); g.setSelectionRange(g.value.length, g.value.length); };
  $("libB").onclick = e => {
    const c = e.target.closest("[data-id]"), s = e.target.closest("[data-shelf]");
    if (c) { ui.topic = c.dataset.id; libGuide(); window.scrollTo(0, 0); return; }
    if (s) { ui.shelf = ui.shelf === s.dataset.shelf ? "" : s.dataset.shelf; ui.gAll = false; buzz(8); libGuide(); return; }
    if (e.target.id === "shX") { ui.shelf = ""; libGuide(); }
    if (e.target.id === "gMore") { ui.gAll = true; libGuide(); }
  };
}
let QZ = null;
function libRead(t) {
  store.set("mp.recent", [t.id, ...RECENT().filter(x => x !== t.id)].slice(0, 8));
  const sh = shelfOf(t), bm = BM().includes(t.id), rel = LIB.filter(x => x.id !== t.id && x.s === t.s).slice(0, 4);
  const secs = [["ov", "Overview"], ["flow", "Treatment flow"], ...(t.mg.length ? [["mg", "Management"]] : []), ...(t.out?.length ? [["out", "Outcome measures"]] : []), ...(t.fl?.length ? [["rf", "Red flags"]] : []), ...(t.ev?.length ? [["ev", "Evidence"]] : []), ...(t.q?.length ? [["qz", "Quick quiz"]] : []), ...(t.refs?.length ? [["refs", "Further reading"]] : [])];
  $("libB").innerHTML = `<div id="rprog" style="position:sticky;top:0;height:3px;background:var(--grad);width:0;z-index:4;border-radius:2px"></div>
  <div class="hb-read" style="--c:${sh[3]}">
   <div class="hb-toc"><button class="btn sm ghost" id="lback">← Handbook</button><div class="lbl" style="margin-top:14px">On this page</div>${secs.map(([k, l]) => `<a href="#" data-go="hb-${k}">${l}</a>`).join("")}</div>
   <article>
    <div class="hb-head"><span class="pill" style="background:color-mix(in srgb,${sh[3]} 20%,transparent);color:${sh[3]}">${sh[2]} ${esc(t.s)}${t.r ? " · " + esc(t.r) : ""}</span><h1>${esc(t.t)}</h1>
     <div class="row"><button class="btn sm ${bm ? "red" : ""}" id="bmB">${bm ? "⭐ Saved" : "☆ Save"}</button>${AI ? '<button class="btn sm cy" id="hbAsk">✨ Ask Claude</button>' : ""}${aiOut("hb")}</div></div>
    <section id="hb-ov" class="hb-sec"><p class="hb-lead">${esc(t.simple)}</p></section>
    <section id="hb-flow" class="hb-sec"><h3>Treatment flow</h3><ol class="stepper">${t.flow.map(x => `<li>${esc(x)}</li>`).join("")}</ol></section>
    ${t.mg.map((m, i) => `<section ${i ? "" : 'id="hb-mg"'} class="hb-sec"><h3>${esc(m.h)}</h3><ul class="hb-list">${m.p.map(x => `<li>${esc(x)}</li>`).join("")}</ul></section>`).join("")}
    ${t.out?.length ? `<section id="hb-out" class="hb-sec"><h3>Outcome measures to use</h3><div class="exgrid">${t.out.map(o => `<div class="exc"><b>${esc(o[0])}</b><small class="note">${esc(o[1])}</small></div>`).join("")}</div></section>` : ""}
    ${t.fl?.length ? `<section id="hb-rf" class="hb-sec"><h3>🚩 Red flags — refer or stop</h3>${t.fl.map(x => `<div class="flag">${esc(x)}</div>`).join("")}</section>` : ""}
    ${t.ev?.length ? `<section id="hb-ev" class="hb-sec"><h3>Evidence</h3>${t.ev.map(e => `<div class="row" style="justify-content:space-between;padding:10px 0;border-top:1px solid var(--line);flex-wrap:nowrap"><span><b>${esc(e[0])}</b><br><small class="note">${esc(e[1])}</small></span><span class="pill ${/high|strong/i.test(e[2]) ? "g" : /moderate/i.test(e[2]) ? "a" : ""}">${esc(e[2])}</span></div>`).join("")}</section>` : ""}
    ${t.q?.length ? `<section id="hb-qz" class="hb-sec"><h3>🧠 Quick quiz</h3><div id="qzBox"></div></section>` : ""}
    ${t.refs?.length ? `<section id="hb-refs" class="hb-sec"><h3>Further reading</h3><ul class="hb-list note">${t.refs.map(r => `<li>${esc(r)}</li>`).join("")}</ul></section>` : ""}
    ${rel.length ? `<section class="hb-sec"><h3>Related guides</h3><div class="tgrid">${rel.map(topicCard).join("")}</div></section>` : ""}
    <p class="note" style="margin-top:20px">Content: Learn Anywhere physiotherapy library (CC BY-NC-SA 4.0).</p>
   </article></div>`;
  $("lback").onclick = () => { ui.topic = null; libGuide(); };
  $("bmB").onclick = () => { const b = BM(); store.set("mp.bm", b.includes(t.id) ? b.filter(x => x !== t.id) : [t.id, ...b]); buzz(15); libRead(t); };
  document.querySelectorAll("[data-go]").forEach(a => a.onclick = e => { e.preventDefault(); $(a.dataset.go)?.scrollIntoView({ behavior: "smooth" }); });
  document.querySelectorAll(".hb-read [data-id]").forEach(c => c.onclick = () => { ui.topic = c.dataset.id; libGuide(); window.scrollTo(0, 0); });
  if ($("hbAsk")) $("hbAsk").onclick = () => hbAsk(t);
  bindAiOut("hb", () => `I'm a physiotherapist. Explain "${t.t}" for clinical practice: key assessment points, treatment progression and patient education tips.\n\nSummary: ${t.simple}\nTreatment flow: ${t.flow.join("; ")}`);
  QZ = { qs: t.q || [], i: 0, pick: null, sc: 0 }; drawQZ();
  onscroll = () => { const h = document.documentElement, p = h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight); const r = $("rprog"); if (r) r.style.width = (p * 100) + "%"; else onscroll = null; };
}
function drawQZ() {
  const b = $("qzBox"); if (!b || !QZ.qs.length) return; const q = QZ.qs[QZ.i];
  if (!q) { b.innerHTML = `<p style="font:700 18px Sora,sans-serif">${QZ.sc} / ${QZ.qs.length} correct ${QZ.sc === QZ.qs.length ? "🏆" : "💪"}</p><button class="btn sm" id="qzR">Try again</button>`; $("qzR").onclick = () => { QZ = { ...QZ, i: 0, pick: null, sc: 0 }; drawQZ(); }; return; }
  b.innerHTML = `<p style="font-weight:600;margin-top:0">${QZ.i + 1}. ${esc(q[0])}</p>${q[1].map((o, i) => `<button class="qopt${QZ.pick !== null ? (i === q[2] ? " ok" : i === QZ.pick ? " no" : "") : ""}" data-o="${i}"${QZ.pick !== null ? " disabled" : ""}>${esc(o)}</button>`).join("")}${QZ.pick !== null ? `<p class="note">${QZ.pick === q[2] ? "✅" : "❌"} ${esc(q[3] || "")}</p><button class="btn sm red" id="qzN">Next →</button>` : ""}`;
  b.onclick = e => { const o = e.target.closest("[data-o]"); if (o && QZ.pick === null) { QZ.pick = +o.dataset.o; if (QZ.pick === q[2]) { QZ.sc++; buzz(20); } else buzz([40, 30, 40]); drawQZ(); } if (e.target.id === "qzN") { QZ.i++; QZ.pick = null; drawQZ(); } };
}
async function hbAsk(t) {
  const box = $("hbAns") || (() => { const d = document.createElement("div"); d.id = "hbAns"; d.className = "card"; d.style.marginTop = "12px"; d.style.borderColor = "rgba(57,208,255,.35)"; d.innerHTML = '<div class="row" style="flex-wrap:nowrap"><input id="hbQ" placeholder="Ask about this condition — e.g. how to progress gait training"><button class="btn sm red" id="hbGo">Ask</button></div><p id="hbA" style="white-space:pre-wrap;margin:10px 0 0"></p>'; $("hb-ov").before(d); return d; })();
  $("hbQ").focus();
  $("hbGo").onclick = async () => {
    const qq = $("hbQ").value.trim(); if (!qq) return; $("hbA").textContent = "✨ Thinking…";
    try { const r = await AI(`${RULES}\nAnswer a physiotherapist's question about "${t.t}" in under 200 words, practical and specific. Topic summary: ${t.simple} Treatment flow: ${t.flow.join("; ")}.\n\nQuestion: ${qq}`, { modelTier: "default", onText: ({ text }) => { $("hbA").textContent = text; } }); $("hbA").textContent = r.text; } catch (e) { $("hbA").textContent = ""; AIERR(e); }
  };
}

/* ---------- other AI assistants: one-tap handoff, no API ---------- */
const OTHER_AI = [["chatgpt", "ChatGPT", "https://chatgpt.com/"], ["copilot", "Copilot", "https://copilot.microsoft.com/"], ["gemini", "Gemini", "https://gemini.google.com/app"]];
const aiOut = key => NOAI ? "" : `<span class="row" style="gap:6px">${OTHER_AI.map(([k, n, u]) => `<a class="btn sm ghost" href="${u}" target="_blank" rel="noopener" data-ai2="${key}" data-n="${n}">↗ ${n}</a>`).join("")}</span>`;
const AI2 = {};
function bindAiOut(key, makePrompt) { AI2[key] = makePrompt; }
document.addEventListener("click", async e => {
  const a = e.target.closest("[data-ai2]"); if (!a) return;
  const mk = AI2[a.dataset.ai2]; if (!mk) return;
  try { await navigator.clipboard.writeText(mk()); toast(`Case copied (no names) — paste it into ${a.dataset.n}`); } catch { toast(`Opening ${a.dataset.n} — copy was blocked, type your question there`); }
}, true);
function casePrompt(p) {
  const st = weekStats(p, monday(today()));
  return scrub(p, `I'm a physiotherapist. Help me plan effective treatment for this de-identified case. Suggest progressions, outcome measures to track and home-programme ideas. Do not ask for identifying details.\n\n${patientFacts(p).replace(/Clinical guide[\s\S]*$/, "")}\n\nThis week:\n${weekFacts(p, monday(today()))}\nOverall trend: ${st.overall}.`);
}

/* ---------- team, attendance, energy, games ---------- */
const buzz = p => { try { navigator.vibrate?.(p); } catch {} };
const BOOSTS = [
  "Every rep you guide today is someone's tomorrow getting lighter. Go make it count! 💪",
  "You're not just treating bodies, you're rewriting stories. Own it today.",
  "Small wins, recorded daily, become big breakthroughs. Log it, live it, level up.",
  "The future of physiotherapy isn't coming. It's you, today, in this clinic. 🚀",
  "Smile first, assess second. Energy is the first treatment we give.",
  "One child taking one more step is worth the whole day. Celebrate every step.",
  "Data + heart = MotionPlus magic. Your notes today build tomorrow's science.",
  "Be the therapist you'd want for your own family. That's the standard. Always.",
  "Progress over perfection. Move better, recover stronger, live better. Let's go!",
  "Your hands heal, your words motivate, your records prove it. Triple threat. 🔥",
  "Every patient walks in with hope. Make sure they walk out with more of it.",
  "Consistency beats intensity. Show up, record, repeat. That's how legends are built.",
  "Today, teach one parent one thing they can do at home. That's therapy times ten.",
  "We're a small team doing a mighty change. Proud of every single one of you. 🙌",
  "Tough case today? That's where great therapists are made. Lean in.",
  "Recovery isn't a straight line. Your job: keep the line moving up. You've got this.",
  "Clean records, clear goals, calm mind. That's the MotionPlus way.",
  "Future you will thank present you for recording that session properly. 😉",
  "Make someone laugh in a session today. Happy patients heal faster.",
  "You are the reason MotionPlus means Movement Optimization. Keep moving the world. ⚡",
  "Rest is part of the program. Hydrate, stretch, and keep the vibe high."
];
const THANKS = ["Today you made a real difference. Go home proud. 🙏", "Another day of changing lives. Thank you for your energy.", "You showed up and lifted people up. That's everything. ❤️", "Rest well, champion. Tomorrow we go again. ⚡"];
const dayIdx = () => Math.floor(new Date(today()).getTime() / 864e5);
const team = () => Object.values(S.team).sort((a, b) => (a.name || "").localeCompare(b.name || ""));
const isAdmin = () => false; /* admin tools live in the separate admin app */
const attKey = (d, n) => d + "_" + String(n || "").toLowerCase().replace(/[^a-z0-9]+/g, "-");
const myAtt = (d = today()) => S.att[attKey(d, me())];
/* ---------- leave & compensation ----------
   Leave: attendance/<date>_<me> with leave "full" | "half" (+ coverBy, note). A full-day leave has no check-in.
   Compensating: seeing a colleague's patients while they are away. Each such patient carries
   covers [{ for, by, from, to }]; sessions recorded then carry cover: "<colleague>", and at the weekend
   they go out as a compensated report (pdf.js coverPacket) that REPORTS Admin reads. */
const nameKey = n => String(n || "").toLowerCase().replace(/^\s*dr\.?\s*/, "").replace(/[^a-z0-9]+/g, " ").trim();
const sameName = (a, b) => { const x = nameKey(a).split(" ").filter(Boolean), y = nameKey(b).split(" ").filter(Boolean); if (!x.length || !y.length) return false; const [s, l] = x.length <= y.length ? [x, y] : [y, x]; return s.every(w => l.includes(w)); };
const workedOn = a => !!a && a.leave !== "full";
const leaveOf = (d = today()) => { const a = myAtt(d); return a?.leave ? a : null; };
const COVER_MAX = 31;
const rangeDays = (from, to) => { const out = []; for (let d = from; d && to && d <= to && out.length <= COVER_MAX; d = addDays(d, 1)) if (parse(d).getDay() !== 0) out.push(d); return out; };
const dayLabel = d => parse(d).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
const spanLabel = (a, b) => a === b ? dayLabel(a) : `${short(a)} – ${short(b)}`;
/* the compensation this phone is doing now or next (kept on this phone) */
const coverPlan = () => { const c = store.get("mp.cover", null); return c && c.for && c.to >= today() && (!c.by || sameName(c.by, me())) ? c : null; };
const coverActive = () => { const c = coverPlan(); return c && c.from <= today() ? c : null; };
const myCovers = p => (p?.covers || []).filter(c => !c.by || sameName(c.by, me()));
const coverOn = (p, d = today()) => myCovers(p).filter(c => c.from <= d && d <= c.to).pop() || null;
const coverToday = p => !!coverOn(p);
const coverName = p => (myCovers(p).slice(-1)[0] || (p?.covers || []).slice(-1)[0])?.for || p?.therapist || "";
const coverFor = (p, d) => coverOn(p, d)?.for || (p?.coverOnly ? coverName(p) : "");
const coverNames = () => [...new Set([...store.get("mp.coverNames", []), ...team().map(t => t.name)].filter(n => n && !sameName(n, me())))].slice(0, 30);
const rememberName = n => { if (nameKey(n)) store.set("mp.coverNames", [n, ...store.get("mp.coverNames", []).filter(x => !sameName(x, n))].slice(0, 12)); };
function coverGroups(mon) {
  const end = addDays(mon, 6), g = {};
  Object.values(S.sessions).forEach(s => {
    if (!s.cover || s.date < mon || s.date > end || (s.therapist && me() && !sameName(s.therapist, me())) || !S.patients[s.patientId]) return;
    const k = nameKey(s.cover), o = g[k] ||= { key: k, for: s.cover, pids: new Set(), ss: [], from: s.date, to: s.date };
    o.pids.add(s.patientId); o.ss.push(s); if (s.date < o.from) o.from = s.date; if (s.date > o.to) o.to = s.date;
  });
  return Object.values(g).map(o => ({ ...o, pids: [...o.pids].sort((a, b) => (S.patients[a].name || "").localeCompare(S.patients[b].name || "")), present: o.ss.filter(s => s.attendance === "Present").length })).sort((a, b) => a.for.localeCompare(b.for));
}
const coverSentKey = (k, mon) => k + "|" + mon;
const coverSent = (k, mon) => !!store.get("mp.coverSent", {})[coverSentKey(k, mon)];
const markCoverSent = (k, mon) => store.set("mp.coverSent", { ...store.get("mp.coverSent", {}), [coverSentKey(k, mon)]: new Date().toISOString() });
const coverDue = mon => coverGroups(mon).filter(o => !coverSent(o.key, mon)).length;

/* leave */
function openLeave() {
  if (!ID || ID.owner) return toast("Set up your account first 🔒");
  try { $("account").hidePopover(); } catch {}
  const td = today(), cur = myAtt(td);
  const L = { from: td, to: td, kind: "full", by: "", note: "", picked: false };
  const autoKind = () => { if (L.picked) return; L.kind = L.from === td && cur?.inAt && !cur?.leave ? "half" : "full"; d.querySelectorAll("[data-lv]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.lv === L.kind))); };
  const d = document.createElement("dialog"); d.className = "cvdlg"; d.setAttribute("aria-labelledby", "lvT");
  const lo = monday(td), mine = () => Object.values(S.att).filter(a => a.leave && sameName(a.name, me()) && a.date >= lo).sort((a, b) => a.date.localeCompare(b.date));
  const draw = () => {
    const up = mine();
    d.innerHTML = `<div class="ch"><h2 id="lvT">🌴 Leave</h2><button class="btn" id="lvX">Close</button></div>
    <p class="note" style="margin:0 0 12px">Mark the days you are away. In an emergency you can add or change it later, any day until this week ends on Sunday. You are not checked in on leave days and your streak keeps going.</p>
    <div class="grid2"><div class="f"><label for="lvFrom">From</label><input type="date" id="lvFrom" min="${lo}" value="${esc(L.from)}"></div><div class="f"><label for="lvTo">To</label><input type="date" id="lvTo" min="${lo}" value="${esc(L.to)}"></div></div>
    <div class="chips" role="group" aria-label="Leave type" style="margin-top:12px">${[["full", "Full day"], ["half", "Half day"]].map(([k, l]) => `<button type="button" class="chip y" data-lv="${k}" aria-pressed="${L.kind === k}">${l}</button>`).join("")}</div>
    <div class="f" style="margin-top:12px"><label for="lvBy">Who is compensating? <span class="note">optional</span></label><input id="lvBy" list="cvNames" value="${esc(L.by)}" placeholder="Colleague's name" autocomplete="off"></div>
    <div class="f" style="margin-top:12px"><label for="lvNote">Note for admin <span class="note">optional</span></label><input id="lvNote" value="${esc(L.note)}" placeholder="e.g. Family function"></div>
    <datalist id="cvNames">${coverNames().map(n => `<option value="${esc(n)}">`).join("")}</datalist>
    <button class="btn red" id="lvGo" style="width:100%;margin-top:16px">Mark leave</button>
    ${up.length ? `<div class="sec">Your leave</div><div class="cvlist">${up.map(a => `<div class="it"><div class="who"><b>${esc(dayLabel(a.date))}</b><small>${a.leave === "half" ? "Half day" : "Full day"}${a.coverBy ? " · " + esc(a.coverBy) + " compensating" : ""}</small></div><button type="button" class="btn ghost sm" data-unlv="${esc(a.date)}">Remove</button></div>`).join("")}</div>` : ""}`;
  };
  draw(); autoKind(); document.body.append(d); d.showModal(); d.onclose = () => d.remove();
  d.oninput = e => { const t = e.target; if (t.id === "lvFrom") { L.from = t.value; if (L.to < L.from) { L.to = L.from; $("lvTo").value = L.to; } autoKind(); } if (t.id === "lvTo") L.to = t.value; if (t.id === "lvBy") L.by = t.value; if (t.id === "lvNote") L.note = t.value; };
  d.onclick = async e => {
    const t = e.target;
    if (t.id === "lvX") return d.close();
    const k = t.closest("[data-lv]"); if (k) { L.kind = k.dataset.lv; L.picked = true; d.querySelectorAll("[data-lv]").forEach(b => b.setAttribute("aria-pressed", String(b === k))); return buzz(10); }
    const un = t.closest("[data-unlv]"); if (un) { await removeLeave(un.dataset.unlv); return draw(); }
    if (t.id === "lvGo" && await saveLeave(L)) d.close();
  };
}
async function saveLeave(L) {
  if (!db || !ID) return false;
  if (!L.from || !L.to || L.to < L.from) { toast("Check the dates"); return false; }
  const td = today(), lo = monday(td);
  if (L.from < lo) { toast(`Earlier weeks are closed. You can mark leave from Monday ${short(lo)}.`); return false; }
  const days = rangeDays(L.from, L.to);
  if (!days.length) { toast("Pick a working day (Monday to Saturday)"); return false; }
  if (days.length > COVER_MAX) { toast(`Up to ${COVER_MAX} days at a time`); return false; }
  const by = L.by.trim(), note = L.note.trim(); let n = 0, kept = 0;
  for (const day of days) {
    const k = attKey(day, ID.name), old = S.att[k];
    /* a day with your own session records stays a working day (use Half day for it) */
    if (L.kind === "full" && Object.values(S.sessions).some(x => x.date === day && x.attendance === "Present" && (!x.therapist || sameName(x.therapist, me())))) { kept++; continue; }
    const doc = { ...(old || {}), date: day, name: ID.name, tid: ID.tid, uid: UID, clinic: old?.clinic || ID.clinic || ID.clinics?.[0] || "", leave: L.kind, coverBy: by, note, leaveAt: new Date().toISOString() };
    if (L.kind === "full") { delete doc.in; delete doc.inAt; delete doc.out; delete doc.outAt; }
    try { await db.doc("attendance/" + k).set(doc); S.att[k] = doc; n++; } catch (e) { toast("Leave not saved: " + (e.message || e)); return false; }
  }
  rememberName(by);
  toast(n ? `🌴 Leave marked · ${n} day${n === 1 ? "" : "s"}${kept ? ` · ${kept} day${kept === 1 ? "" : "s"} with your session records kept as working (use Half day)` : ""}` : "You recorded sessions on those days, so they stay working days. Use Half day.");
  buzz(20); render(); return !!n;
}
async function removeLeave(day) {
  const k = attKey(day, me()), a = S.att[k]; if (!a?.leave || !db) return;
  try {
    if (a.inAt) { const doc = { ...a }; ["leave", "coverBy", "note", "leaveAt"].forEach(x => delete doc[x]); await db.doc("attendance/" + k).set(doc); S.att[k] = doc; }
    else { await db.doc("attendance/" + k).delete(); delete S.att[k]; }
  } catch (e) { return toast("Could not remove: " + (e.message || e)); }
  toast("Leave removed"); render();
  if (day === today()) setTimeout(autoCheckIn, 400);
}

/* compensating for a colleague */
function coverCandidates(name) {
  if (!nameKey(name)) return [];
  return Object.values(S.patients).filter(p => canSee(p) && p.active !== false && ((p.covers || []).some(c => sameName(c.for, name)) || (!p.coverOnly && p.therapist && sameName(p.therapist, name) && !sameName(p.therapist, me()))))
    .sort((a, b) => (a.name || "").localeCompare(b.name || ""));
}
function openCover() {
  if (!ID || ID.owner) return toast("Set up your account first 🔒");
  try { $("account").hidePopover(); } catch {}
  const td = today(), cur = coverPlan(), lo = monday(td), fromMin = cur && cur.from < lo ? cur.from : lo;
  const C = cur ? { ...cur } : { for: "", from: td, to: td, clinic: ID.clinic || myClinics()[0] || "" };
  let picked = null, touched = false;
  const d = document.createElement("dialog"); d.className = "cvdlg"; d.setAttribute("aria-labelledby", "cvT");
  const list = () => {
    if (!nameKey(C.for)) return '<p class="note" style="margin:0">Type your colleague\'s name first.</p>';
    const cs = coverCandidates(C.for), others = coverOthers(C, cs);
    const seenIn = p => Object.values(S.sessions).some(x => x.patientId === p.id && x.date >= C.from && x.date <= C.to && (!x.therapist || sameName(x.therapist, me())));
    if (!picked) picked = new Set(cs.filter(p => seenIn(p) || myCovers(p).some(c => sameName(c.for, C.for) && c.to >= C.from && c.from <= C.to) || (C.from >= today() && (p.covers || []).some(c => sameName(c.for, C.for)))).map(p => p.id));
    const row = p => `<label><input type="checkbox" data-cvp="${esc(p.id)}"${picked.has(p.id) ? " checked" : ""}><span><b>${esc(pname(p))}</b><small class="note">${esc(FIELDS[p.field]?.name || "")}${seenIn(p) ? " · seen on these dates" : ""}</small></span></label>`;
    return (cs.length ? cs.map(row).join("") : `<p class="note" style="margin:0">No patients of ${esc(C.for)} on this phone yet. Tap <b>${cur ? "Save" : "Start"}</b>, then <b>+ Patient</b> to add the ones you are seeing.</p>`)
      + (others.length ? `<p class="note" style="margin:12px 0 2px">Already recorded them as your own? Tick only your colleague's patients:</p>${others.map(row).join("")}` : "");
  };
  d.innerHTML = `<div class="ch"><h2 id="cvT">🤝 I'm compensating</h2><button class="btn" id="cvX">Close</button></div>
    <p class="note" style="margin:0 0 12px">Seeing a colleague's patients while they are on leave? Record their sessions as usual. At the weekend they go out as a <b>compensated report</b>, separate from your own weekly reports. In an emergency you can add this later, any day until this week ends on Sunday; sessions you already recorded on those dates move into the compensated report.</p>
    <div class="f"><label for="cvFor">Compensating for</label><input id="cvFor" list="cvNames" value="${esc(C.for)}" placeholder="Colleague's name" autocomplete="off"></div>
    <datalist id="cvNames">${coverNames().map(n => `<option value="${esc(n)}">`).join("")}</datalist>
    <div class="grid2" style="margin-top:12px"><div class="f"><label for="cvFrom">From</label><input type="date" id="cvFrom" min="${fromMin}" value="${esc(C.from)}"></div><div class="f"><label for="cvTo">To</label><input type="date" id="cvTo" min="${lo}" value="${esc(C.to)}"></div></div>
    ${myClinics().length > 1 ? `<div class="f" style="margin-top:12px"><label for="cvClinic">Clinic</label><select id="cvClinic">${opt(myClinics().map(c => [c, c.split(",")[0]]), C.clinic)}</select></div>` : ""}
    <div class="sec">Their patients you are seeing</div><div id="cvList" class="cvlist">${list()}</div>
    <div class="row" style="margin-top:16px;justify-content:space-between">${cur ? '<button type="button" class="btn ghost" id="cvStop">Stop compensating</button>' : "<span></span>"}<button type="button" class="btn red" id="cvGo">${cur ? "Save" : "Start"}</button></div>`;
  document.body.append(d); d.showModal(); d.onclose = () => d.remove();
  d.oninput = e => { const t = e.target; if (t.id === "cvFor") { C.for = t.value; picked = null; touched = false; $("cvList").innerHTML = list(); } if (t.id === "cvFrom") { C.from = t.value; if (C.to < C.from) { C.to = C.from; $("cvTo").value = C.to; } } if (t.id === "cvTo") C.to = t.value; if ((t.id === "cvFrom" || t.id === "cvTo") && nameKey(C.for)) { if (!touched) picked = null; $("cvList").innerHTML = list(); } };
  d.onchange = e => { const t = e.target; if (t.dataset.cvp && picked) { touched = true; t.checked ? picked.add(t.dataset.cvp) : picked.delete(t.dataset.cvp); } if (t.id === "cvClinic") C.clinic = t.value; };
  d.onclick = async e => {
    const t = e.target;
    if (t.id === "cvX") return d.close();
    if (t.id === "cvStop") { await stopCover(); return d.close(); }
    if (t.id !== "cvGo") return;
    const who = C.for.trim();
    if (!nameKey(who)) { toast("Type your colleague's name"); return $("cvFor").focus(); }
    if (sameName(who, me())) return toast("That's you 🙂 Type the colleague you are compensating for");
    if (!C.from || !C.to || C.to < C.from) return toast("Check the dates");
    if (C.from < fromMin || C.to < lo) return toast(`Earlier weeks are closed. You can mark compensating from Monday ${short(lo)}.`);
    if (rangeDays(C.from, C.to).length > COVER_MAX) return toast(`Up to ${COVER_MAX} days at a time`);
    const pids = [...(picked || [])];
    if (!await startCover({ ...C, for: who }, pids)) return;
    d.close();
    if (!pids.length && C.from <= today()) setTimeout(() => openPatient(null, { cover: coverPlan() }), 250);
  };
}
/* your own patients with sessions on these dates (an emergency compensation recorded the usual way) */
const coverOthers = (C, cs) => { const ids = new Set(cs.map(p => p.id)); return Object.values(S.patients).filter(p => canSee(p) && !ids.has(p.id) && !p.coverOnly && Object.values(S.sessions).some(x => x.patientId === p.id && x.date >= C.from && x.date <= C.to && (!x.therapist || sameName(x.therapist, me())))).sort((a, b) => (a.name || "").localeCompare(b.name || "")); };
async function startCover(C, pids) {
  if (!db) return false;
  store.set("mp.cover", { for: C.for, by: me(), from: C.from, to: C.to, clinic: C.clinic || "", at: new Date().toISOString() });
  rememberName(C.for);
  const sel = new Set(pids), cands = coverCandidates(C.for), known = new Set(cands.map(p => p.id));
  const extra = pids.map(id => S.patients[id]).filter(p => p && !known.has(p.id));
  const lo = monday(today()), edFrom = C.from > lo ? C.from : lo; let moved = 0;
  for (const p of [...cands, ...extra]) {
    const on = sel.has(p.id);
    const keep = (p.covers || []).filter(c => !(sameName(c.for, C.for) && (!c.by || sameName(c.by, me())) && c.to >= C.from && c.from <= C.to));
    const np = { ...p, covers: on ? [...keep, { for: C.for, by: me(), from: C.from, to: C.to }] : keep };
    if (on && !known.has(p.id)) { np.coverOnly = true; np.therapist = C.for; }   /* a colleague's patient first recorded as one of mine */
    if (JSON.stringify(np) !== JSON.stringify(p)) { try { await db.doc("patients/" + p.id).set(np); S.patients[p.id] = np; } catch (e) { toast("Could not save: " + (e.message || e)); return false; } }
    /* sessions already recorded on these dates (this week only) move into, or out of, the compensated report */
    for (const x of Object.values(S.sessions)) {
      if (x.patientId !== p.id || x.date < edFrom || x.date > C.to || (x.therapist && !sameName(x.therapist, me()))) continue;
      const want = on ? C.for : (!np.coverOnly && x.cover && sameName(x.cover, C.for)) ? "" : (x.cover || "");
      if ((x.cover || "") === want) continue;
      const ns = { ...x }; if (want) ns.cover = want; else delete ns.cover;
      try { await db.doc("sessions/" + sessKey(x.patientId, x.date)).set(ns); S.sessions[sessKey(x.patientId, x.date)] = ns; moved++; } catch {}
    }
  }
  toast(`🤝 Compensating for ${C.for}${sel.size ? ` · ${sel.size} patient${sel.size === 1 ? "" : "s"}` : ""}${moved ? ` · ${moved} recorded session${moved === 1 ? "" : "s"} moved to the compensated report` : ""}`); buzz(20); render(); return true;
}
async function stopCover() {
  const c = coverPlan(); if (!c) return;
  const td = today(), yd = addDays(td, -1);
  for (const p of Object.values(S.patients)) {
    if (!myCovers(p).some(x => sameName(x.for, c.for) && x.to >= td)) continue;
    const seen = !!S.sessions[sessKey(p.id, td)];
    const next = (p.covers || []).map(x => sameName(x.for, c.for) && (!x.by || sameName(x.by, me())) && x.to >= td ? { ...x, to: seen ? td : yd } : x).filter(x => x.to >= x.from);
    const np = { ...p, covers: next };
    try { await db.doc("patients/" + p.id).set(np); S.patients[p.id] = np; } catch {}
  }
  store.set("mp.cover", null); toast("Compensation ended · Your compensated report is under Weekly reports"); render();
}
function coverBar() {
  const c = coverPlan(); if (!c) return "";
  const n = Object.values(S.patients).filter(p => canSee(p) && myCovers(p).some(x => sameName(x.for, c.for) && x.from <= c.to && x.to >= c.from)).length;
  const now = c.from <= today();
  return `<div class="cvbar"><span aria-hidden="true">🤝</span><div><b>Compensating for ${esc(c.for)}</b><small>${now ? (c.to === today() ? "Today" : "Until " + esc(dayLabel(c.to))) : "From " + esc(dayLabel(c.from))} · ${n} patient${n === 1 ? "" : "s"}</small></div>${now ? '<button type="button" class="btn sm red" id="cvAdd">+ Patient</button>' : ""}<button type="button" class="btn sm ghost" id="cvEdit">Edit</button></div>`;
}
function leaveBar() {
  const a = leaveOf(); if (!a) return "";
  return a.leave === "full" ? `<div class="cvbar lv"><span aria-hidden="true">🌴</span><div><b>You're on leave today</b><small>${a.coverBy ? esc(a.coverBy) + " is compensating" : "Rest well, see you soon"}</small></div><button type="button" class="btn sm" id="lvWork">I'm working today</button></div>`
    : `<div class="cvbar lv"><span aria-hidden="true">🌴</span><div><b>Half-day leave today</b><small>${a.coverBy ? esc(a.coverBy) + " is compensating" : "Records for the rest of the day still count"}</small></div><button type="button" class="btn sm ghost" id="lvEdit">Leave</button></div>`;
}
function bindBars() {
  if ($("cvAdd")) $("cvAdd").onclick = () => openPatient(null, { cover: coverPlan() });
  if ($("cvEdit")) $("cvEdit").onclick = openCover;
  if ($("lvWork")) $("lvWork").onclick = () => removeLeave(today());
  if ($("lvEdit")) $("lvEdit").onclick = openLeave;
}
async function moveToMine(p) {
  const np = { ...p, coverOnly: false, therapist: me() };
  try { await db.doc("patients/" + p.id).set(np); S.patients[p.id] = np; toast("Moved to your patients ✅"); render(); } catch (e) { toast("Could not save: " + (e.message || e)); }
}
function coverHandoff(o, mon) {
  if (!o) return;
  const pts = o.pids.map(id => S.patients[id]).filter(Boolean), d = document.createElement("dialog");
  d.className = "cvdlg"; d.setAttribute("aria-labelledby", "cxT");
  d.innerHTML = `<div class="ch"><h2 id="cxT">🤝 Compensated report</h2><button class="btn" id="cxX">Close</button></div>
  <p style="margin:0 0 4px">For <b>${esc(o.for)}</b> · ${esc(spanLabel(o.from, o.to))} · by ${esc(me())}</p>
  <p class="note" style="margin:0 0 6px">${pts.length} patient${pts.length === 1 ? "" : "s"} · ${o.present} session${o.present === 1 ? "" : "s"}. Add a short handover note if you like, then share the PDF with the admin and with ${esc(o.for)}.</p>
  ${pts.map(p => `<div class="f" style="margin-top:12px"><label for="ho_${esc(p.id)}">${esc(pname(p))} · handover note <span class="note">optional</span></label><textarea id="ho_${esc(p.id)}" data-ho="${esc(p.id)}" rows="2" placeholder="What you did and what to continue">${esc(S.weeks[p.id + "_" + mon]?.handover || "")}</textarea></div>`).join("")}
  <button type="button" class="btn red" id="cxMake" style="width:100%;margin-top:16px">Prepare PDF</button><div id="cxRes" role="status"></div>`;
  document.body.append(d); d.showModal();
  let url = null; d.onclose = () => { if (url) URL.revokeObjectURL(url); d.remove(); };
  d.oninput = () => { if (url) { URL.revokeObjectURL(url); url = null; $("cxRes").innerHTML = ""; $("cxMake").disabled = false; } };
  d.onclick = async e => {
    const t = e.target;
    if (t.id === "cxX") return d.close();
    if (t.id !== "cxMake") return;
    const res = $("cxRes"); $("cxMake").disabled = true; res.textContent = "Creating your compensated report…";
    try {
      for (const p of pts) {
        const v = (d.querySelector(`[data-ho="${CSS.escape(p.id)}"]`)?.value || "").trim(), k = p.id + "_" + mon, w = S.weeks[k];
        if ((w?.handover || "") === v) continue;
        const doc = { ...(w || { patientId: p.id, week: mon, clinic: p.clinic, field: p.field }), handover: v, handoverFor: o.for, handoverBy: me(), handoverAt: new Date().toISOString() };
        await db.doc("weeks/" + k).set(doc); S.weeks[k] = doc;
      }
      const blob = await window.MPPDF.coverPacket(o.pids, mon, o.for);
      const name = ("REPORTS Compensated " + me() + " for " + o.for + " " + mon).replace(/[^\p{L}\p{N} ._-]/gu, "").replace(/\s+/g, " ").trim() + ".pdf", file = new File([blob], name, { type: "application/pdf" });
      url = URL.createObjectURL(blob);
      res.innerHTML = `<p>${pts.length} patient${pts.length === 1 ? "" : "s"} · ${Math.ceil(blob.size / 1024)} KB</p>
       <div class="row"><a class="btn" target="_blank" rel="noopener" href="${url}">Preview PDF</a><button type="button" class="btn" id="cxSave">Download PDF</button></div>
       <label class="cxok"><input type="checkbox" id="cxOk"> I checked the PDF. It goes to the admin and to ${esc(o.for)} only.</label>
       <button type="button" class="btn red" id="cxSend" disabled>Share via WhatsApp</button><p class="note" id="cxHelp">Choose WhatsApp, then the admin group or ${esc(o.for)}. If sharing is not available, download and attach the PDF in WhatsApp.</p>`;
      const native = navigator.share && navigator.canShare?.({ files: [file] });
      if (!native) $("cxSend").textContent = "Open WhatsApp · attach manually";
      $("cxOk").onchange = ev => { $("cxSend").disabled = !ev.target.checked; };
      $("cxSave").onclick = async () => { try { if (window.MP.dl) await window.MP.dl.save({ filename: name, data: blob }); else { const a = document.createElement("a"); a.href = url; a.download = name; a.click(); } markCoverSent(o.key, mon); } catch { $("cxHelp").textContent = "Download cancelled or unavailable. Try Preview PDF."; } };
      $("cxSend").onclick = async () => {
        if (!native) { markCoverSent(o.key, mon); window.open("https://web.whatsapp.com/", "_blank", "noopener,noreferrer"); return; }
        try { await navigator.share({ files: [file] }); markCoverSent(o.key, mon); toast("Compensated report shared ✅"); } catch (er) { if (d.open) $("cxHelp").textContent = er.name === "AbortError" ? "Sharing cancelled." : "Download the PDF and attach it in WhatsApp."; }
      };
    } catch (er) { res.textContent = "Could not prepare the PDF. " + (er.message || er); $("cxMake").disabled = false; }
  };
}
function coverNote(p) {
  const cs = myCovers(p); if (!p.coverOnly && !cs.length) return "";
  return `<div class="card cvnote"><div class="ch"><h3>🤝 Compensation</h3>${p.coverOnly ? '<button type="button" class="btn sm ghost" id="mvP">Move to my patients</button>' : ""}</div><p class="note" style="margin:0">${p.coverOnly ? `You are seeing ${esc(pname(p))} for <b>${esc(coverName(p))}</b>.` : `You also saw ${esc(pname(p))} while compensating.`}${cs.length ? " Dates: " + cs.map(c => esc(spanLabel(c.from, c.to)) + (p.coverOnly && sameName(c.for, coverName(p)) ? "" : " for " + esc(c.for))).join(", ") + "." : ""} These sessions go into your compensated report, not your weekly reports.${p.coverOnly ? " If this patient now stays with you, tap Move to my patients." : ""}</p></div>`;
}
function coverRepCard(mon) {
  const cg = coverGroups(mon); if (!cg.length) return "";
  return `<div class="card cvrep"><div class="ch"><h2>🤝 Compensated reports</h2><span class="note">Patients you saw for colleagues this week</span></div><div class="list">${cg.map(o => `<div class="it"><span class="av cvav" aria-hidden="true">🤝</span><div class="who"><b>For ${esc(o.for)}</b><small>${esc(spanLabel(o.from, o.to))} · ${o.pids.length} patient${o.pids.length === 1 ? "" : "s"} · ${o.present} session${o.present === 1 ? "" : "s"}</small></div>${coverSent(o.key, mon) ? '<span class="pill g">Shared</span>' : '<span class="pill a">To send</span>'}<button type="button" class="btn red sm" data-cv="${esc(o.key)}">${coverSent(o.key, mon) ? "Open" : "Prepare"}</button></div>`).join("")}</div><p class="note" style="margin:10px 0 0">Send each one to the admin and to the colleague you compensated for. No weekly notes needed.</p></div>`;
}
function bindCoverRep(mon) { const cg = coverGroups(mon); document.querySelectorAll("#main [data-cv]").forEach(b => b.onclick = () => coverHandoff(cg.find(o => o.key === b.dataset.cv), mon)); }
function streak(end=today()) { let n = 0, d = end; if (!myAtt(d)) d = addDays(d, -1); for (let i = 0; i < 90; i++) { if (parse(d).getDay() === 0) { d = addDays(d, -1); continue; } const a = S.att[attKey(d, me())]; if (a?.leave === "full") { d = addDays(d, -1); continue; } if (a) { n++; d = addDays(d, -1); } else break; } return n; }
/* MotionPlus Score — weekly points from five pillars, not patient count */
const SHIFT = { default: "09:30" }; /* clinic start times; Jose can set per clinic */
const shiftOf = c => SHIFT[c] || SHIFT.default;
const mins = hhmm => { const [h, m] = String(hhmm).split(":").map(Number); return h * 60 + (m || 0); };
const clockMins = iso => { const d = new Date(iso); return d.getHours() * 60 + d.getMinutes(); };
function scoreOf(name, mon = monday(today())) {
  const n = (name || "").toLowerCase(), days = DAYS.map((_, i) => addDays(mon, i)).filter(d => d <= today());
  const mine = Object.values(S.sessions).filter(s => s.date >= mon && s.date <= addDays(mon, 5) && (s.therapist || "").toLowerCase() === n);
  const seen = mine.filter(s => s.attendance === "Present");
  /* 1 · patient improvement (largest share) */
  let improve = 0; const pids = [...new Set(seen.map(s => s.patientId))]; const imp = [];
  pids.forEach(pid => {
    const p = S.patients[pid]; if (!p) return; const st = weekStats(p, mon); let pts = 0;
    st.meas.filter(m => m.sc !== "mas" && m.delta > 0).forEach(m => { pts += Math.min(10, Math.round(m.delta / 5)); });
    st.meas.filter(m => m.sc === "mas" && m.delta > 0).forEach(() => { pts += 5; });
    if (st.painChange !== null && st.painChange < 0) pts += Math.min(10, -st.painChange * 3);
    pts += 2 * seen.filter(s => s.patientId === pid && s.status === "Improvement").length;
    if (st.overall === "Improving") pts += 10;
    /* rehab wins that scores alone miss: first-time moments and a step up the condition's ladder */
    const rw = MPR.week(p, st.rec, DAYS.map((_, i) => S.sessions[sessKey(p.id, addDays(mon, i - 7))]).filter(Boolean));
    pts += Math.min(15, 5 * rw.firsts.length);
    if (rw.lad && rw.lad.best !== null && rw.lad.prev !== null) { const up = rw.lad.inv ? rw.lad.prev - rw.lad.best : rw.lad.best - rw.lad.prev; if (up > 0) pts += Math.min(10, 4 * up); }
    pts = Math.min(40, pts); improve += pts; if (pts) imp.push([p.name, pts]);
  });
  /* 2 · punctuality: on-time check-ins */
  let punctual = 0, onTime = 0, late = 0;
  days.forEach(d => { const a = S.att[attKey(d, name)]; if (!a?.inAt) return; const diff = clockMins(a.inAt) - mins(shiftOf(a.clinic)); if (diff <= 0) { punctual += 10; onTime++; } else if (diff <= 15) { punctual += 5; late++; } else late++; });
  /* 3 · regularity: days present, same-day records, reports on time */
  const present = days.filter(d => workedOn(S.att[attKey(d, name)])).length;
  const sameDay = mine.filter(s => (s.updatedAt || "").slice(0, 10) === s.date || !s.updatedAt).length;
  const repOnTime = Object.values(S.weeks).filter(w => w.week === mon && (w.submittedBy || "").toLowerCase() === n && w.submittedAt && w.submittedAt.slice(0, 10) <= addDays(mon, 6)).length;
  const complete = seen.filter(s => MPR.complete(S.patients[s.patientId], s).ok).length;
  const regular = present * 8 + Math.min(30, sameDay * 2) + Math.min(30, complete * 2) + repOnTime * 10 + (streak(mon===monday(today())?today():addDays(mon,5)) >= 6 ? 15 : 0);
  /* 4 · hands-on therapy time (session minutes, not hours in the building) */
  const therapyMin = seen.reduce((a, s) => a + (Number(s.duration) || 0), 0);
  const hoursIn = days.reduce((a, d) => { const x = S.att[attKey(d, name)]; return a + (x?.inAt && x?.outAt ? (new Date(x.outAt) - new Date(x.inAt)) / 6e4 : 0); }, 0);
  const extraMin = Math.max(0, therapyMin - present * 300);
  const therapy = Math.round(therapyMin / 15) + Math.round(extraMin / 10);
  /* 5 · learning: Break zone games, capped so play never outweighs patient care */
  const learn = Math.min(40, growPts(name, mon)) + Math.min(10, Math.round(Object.values(S.scores).filter(x => x.week === mon && (x.name || "").toLowerCase() === n).reduce((a, x) => a + (x.xp || 0), 0) / 5));
  /* 6 · patients treated: 2 points per session delivered this week, capped so volume never outweighs outcomes */
  const patients = Math.min(40, 2 * seen.length);
  const pillars = { improve, punctual, regular, therapy, patients, learn };
  return { total: improve + punctual + regular + therapy + patients + learn, sessions: seen.length, pillars, imp, onTime, late, present, therapyMin, hoursIn: Math.round(hoursIn), sameDay, repOnTime, complete };
}
const PILLARS = [["improve", "Patient improvement", "Outcome gains, goals, pain down, first-time moments, a step up the ladder", "var(--grn)"], ["punctual", "Punctuality", "On-time check-ins", "var(--cy)"], ["regular", "Regularity", "Days present, same-day records, complete wrap-ups, reports on time", "var(--yel)"], ["therapy", "Hands-on therapy time", "Session minutes delivered, not hours in clinic", "var(--red)"], ["patients", "Patients treated", "2 points per session delivered (max 40)", "var(--amb)"], ["learn", "Learning", "Stories, quizzes, challenges & sharing (max 40) + games (max 10)", "var(--vi)"]];
function scoreCard(sc) {
  const max = Math.max(40, ...Object.values(sc.pillars));
  return `<div class="card rise"><div class="ch"><h3>⚡ My MotionPlus score</h3><button class="btn sm ghost" data-ach title="Make a shareable photo">📸 Share</button><b style="font:800 26px Sora,sans-serif" class="grad">${sc.total} pts</b></div>
  ${PILLARS.map(([k, l, d, c]) => `<div style="margin:10px 0"><div class="row" style="justify-content:space-between;font-size:14px;flex-wrap:nowrap"><b>${l}</b><b>${sc.pillars[k]}</b></div><div class="note" style="font-size:12px">${d}</div><div class="bar" style="margin-top:5px"><i style="width:${sc.pillars[k] / max * 100}%;background:${c}"></i></div></div>`).join("")}
  <p class="note" style="margin:10px 0 0">${sc.therapyMin} min of therapy · ${sc.present} day${sc.present === 1 ? "" : "s"} present · ${sc.onTime} on time${sc.late ? ` · ${sc.late} late` : ""}${sc.imp.length ? ` · biggest gains: ${esc(sc.imp.sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]).join(", "))}` : ""}</p></div>`;
}
const LEVELS = ["Rookie", "Rising Pro", "Clinic Hero", "Rehab Legend", "Future Maker", "MotionPlus Icon"];
function drawSide() {
  const x = { xp: scoreOf(me()).total }, lv = Math.min(LEVELS.length - 1, Math.floor(x.xp / 150));
  $("lvl").innerHTML = `<div class="r"><span>Level ${lv + 1}</span><span>🔥 ${streak()}</span></div><b>${LEVELS[lv]}</b><div class="xpbar"><i style="width:${(x.xp % 150) / 150 * 100}%"></i></div><div class="r" style="margin-top:6px"><span>${x.xp} pts this week</span><span>${150 - x.xp % 150} to next</span></div>`;
  const a = myAtt();
  $("meCard").innerHTML = me() ? `<div class="mecard"><span class="av" style="background:var(--grad);color:#1a0708">${esc(initials(me()))}</span><div><b>${esc(me())} ${ID?.owner ? "" : "🔒"}</b><small>${a?.leave === "full" ? "On leave today 🌴" : a?.in ? (a.out ? `Out ${esc(a.out)}` : `In since ${esc(a.in)}`) + (a.leave ? " · half-day leave" : "") : a?.leave ? "Half-day leave · not checked in" : "Not checked in"}</small></div></div>
   ${ID?.owner ? "" : a?.leave === "full" ? '<button class="btn sm" id="lvWork2" style="width:100%;margin-top:8px">I\'m working today</button>' : a?.inAt && !a.out ? '<button class="btn sm red" id="coB" style="width:100%;margin-top:8px">Check out for today 👋</button>' : !a?.inAt ? '<button class="btn sm red" id="ciB" style="width:100%;margin-top:8px">Check in ⚡</button>' : ""}
   ${ID && !ID.owner ? '<div class="row" style="margin-top:6px"><button class="btn sm ghost" id="lvB" style="flex:1">🌴 Leave</button><button class="btn sm ghost" id="cvB2" style="flex:1">🤝 Compensating</button></div>' : ""}<div class="row" style="margin-top:6px"><button class="btn sm ghost" id="swB" style="flex:1">${ID?.owner ? "Team logins" : "My clinics"}</button>${ID?.owner ? "" : '<button class="btn sm ghost" id="pinB" title="Change my passcode" aria-label="Change my passcode">🔑</button>'}${OWNER && !ID?.owner ? '<button class="btn sm ghost" id="lgB" title="Team logins" aria-label="Team logins">👥</button>' : ""}<button class="btn sm ghost" id="hideB" title="${HIDE ? "Show patient names" : "Hide patient names"}" aria-label="Toggle patient names">${HIDE ? "🙈" : "👁️"}</button><button class="btn sm ghost" id="inB" title="Replay welcome" aria-label="Replay welcome intro">✨</button></div>` : '<button class="btn sm red" id="ciB">Set up my account 🔒</button>';
  if ($("coB")) $("coB").onclick = checkOut;
  if ($("lvWork2")) $("lvWork2").onclick = () => { try { $("account").hidePopover(); } catch {} removeLeave(today()); };
  if ($("lvB")) $("lvB").onclick = openLeave; if ($("cvB2")) $("cvB2").onclick = openCover;
  if ($("ciB")) $("ciB").onclick = () => ID ? openGate() : openSetup();
  if ($("swB")) $("swB").onclick = () => ID?.owner ? openLogins() : openSetup(true);
  if ($("pinB")) $("pinB").onclick = () => openPin("change");
  if ($("lgB")) $("lgB").onclick = openLogins;
  if ($("hideB")) $("hideB").onclick = () => { HIDE = !HIDE; store.set("mp.hide", HIDE); toast(HIDE ? "Patient names hidden 🙈" : "Patient names shown"); render(); };
  if ($("inB")) $("inB").onclick = () => window.VIBE?.intro(() => {});
  const subm = Object.values(S.weeks).filter(w => w.status === "submitted").length;
  $("admCnt").hidden = !subm; $("admCnt").textContent = subm;
}

/* boosts & feed */
function todaysBoost() {
  const posts = Object.values(S.feed).filter(f => f.kind === "boost").sort((a, b) => (b.at || "").localeCompare(a.at || ""));
  if (posts[0] && (posts[0].at || "").slice(0, 10) >= addDays(today(), -1)) return { text: posts[0].text, own: 1 };
  const g = gToday(); if (g) return { text: g.boost, zen: g.zen, sid: g.d, fri: g.d === g.rel, drop: gDrop(g.rel) };
  return { text: BOOSTS[dayIdx() % BOOSTS.length] };
}
function showBoost(force) {
  if (!force && store.get("mp.boost", "") === today()) return;
  store.set("mp.boost", today());
  const b = todaysBoost(), em = ["⚡", "🚀", "🔥", "💪", "🌟", "🙌"][dayIdx() % 6];
  const dlg = $("boost");
  dlg.innerHTML = `<div class="bx"><div class="em">${b.sid ? "🌱" : em}</div><h2>${b.fri ? `New issue · ${esc(b.drop.name)} drop is live` : "Jose's boost for today"}</h2><blockquote>${esc(b.text)}</blockquote><div class="sig">— Dr. Syson Jose · Founder, MotionPlus Physio</div>${b.zen ? `<p class="bx-zen">☯ “${esc(b.zen.q)}”<small>— ${esc(b.zen.by)}</small></p>` : ""}${b.sid ? `<button class="btn red" id="bxRead" style="margin-top:18px;width:100%;min-height:52px;font-size:16px">Read today's story 🌱</button><button class="btn ghost" id="bxGo" style="margin-top:8px;width:100%">Later</button>` : `<button class="btn red" id="bxGo" style="margin-top:20px;width:100%;min-height:52px;font-size:16px">Let's crush it ⚡</button>`}</div>`;
  dlg.showModal(); buzz(20); window.VIBE?.confetti(40);
  $("bxGo").onclick = () => dlg.close();
  if ($("bxRead")) $("bxRead").onclick = () => { dlg.close(); go("growth", { sid: b.sid, gtab: "feed" }); };
}
const KIND = { boost: ["⚡", "Boost"], news: ["📣", "News"], tip: ["💡", "Tip"] };
function feedHTML() {
  const items = Object.values(S.feed).map(f => ({ at: f.at || "", h: postHTML(f) }));
  if (MOT) {
    const t = today();
    [...new Set(gPosts().map(x => x.rel))].filter(r => r <= t).forEach(r => { const w = gDrop(r), first = gInDrop(r)[0]; items.push({ at: r + "T06:00:00", h: `<div class="post gpost" style="--c:${w.c};--c2:${w.c2}"><div class="row" style="justify-content:space-between"><span class="pill a">🌱 New issue</span><span class="note">${esc(short(r))}</span></div><p><b>${w.em} ${esc(w.name)}${w.theme ? " — " + esc(w.theme) : ""}</b><br>${esc(w.about)}</p><button class="btn sm cy" data-gs="${first.d}" style="margin-top:6px">Open this Friday's drop →</button></div>` }); });
    const g = gToday(); if (g) items.push({ at: g.d + "T06:30:00", h: `<div class="post gpost" style="--c:${g.c};--c2:${g.c2}"><div class="row" style="justify-content:space-between"><span class="pill n">${g.em} Today's story</span><span class="note">${esc(g.pillar)}</span></div><p><b>${esc(g.title)}</b><br><i>“${esc(g.zen.q)}”</i></p><button class="btn sm red" data-gs="${g.d}" style="margin-top:6px">Read &amp; learn →</button></div>` });
    teamNotes(null).slice(0, 6).forEach(z => { const d = gPost(z.id); items.push({ at: z.at || "", h: `<div class="post"><div class="row" style="justify-content:space-between"><span class="pill g">💡 Learning shared</span><span class="note">${esc(short((z.at || "").slice(0, 10)))}</span></div><p>${esc(z.text)}</p><span class="note">${esc(z.name || "A teammate")}${d ? ` · on <button class="lnk" data-gs="${d.d}">${esc(d.title)}</button>` : ""}</span></div>` }); });

  }
  const list = items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 10);
  return list.length ? list.map(x => x.h).join("") : `<p class="note">Updates from Jose will show up here.</p>`;
}
function postHTML(f) {
  return `<div class="post"><div class="row" style="justify-content:space-between"><span class="pill ${f.kind === "boost" ? "a" : f.kind === "tip" ? "n" : ""}">${KIND[f.kind]?.[0] || "📣"} ${KIND[f.kind]?.[1] || "Post"}</span><span class="note">${esc(short((f.at || "").slice(0, 10)))}${isAdmin() ? ` <button class="btn sm ghost" data-del="${esc(f.id)}" aria-label="Delete post" style="min-height:28px;padding:0 8px">×</button>` : ""}</span></div><p>${esc(f.text)}</p><span class="note">${esc(f.by || "Dr. Jose")}</span></div>`;
}
function bindFeed() {
  if ($("postB")) $("postB").onclick = () => { $("composer").hidden = false; $("fText").focus(); };
  if ($("fCancel")) $("fCancel").onclick = () => { $("composer").hidden = true; };
  if ($("fSend")) $("fSend").onclick = async () => {
    const t = $("fText").value.trim(); if (!t || !db) return;
    const id = "f" + Date.now().toString(36), doc = { id, text: t, kind: $("fKind").value, by: me() || "Dr. Jose", at: new Date().toISOString() };
    try { await db.doc("feed/" + id).set(doc); S.feed[id] = doc; toast("Shared with the team 📣"); window.VIBE?.confetti(50); render(); } catch (e) { toast("Could not post: " + (e.message || e)); }
  };
  $("feedL")?.addEventListener("click", async e => { const b = e.target.closest("[data-del]"); if (!b || !db) return; try { await db.doc("feed/" + b.dataset.del).delete(); delete S.feed[b.dataset.del]; render(); } catch (er) { toast("Could not delete"); } });
}
function factOfDay() {
  const pool = LIB.filter(t => t.simple && /Neurology|Musculoskeletal|Paediatrics|Early Intervention|Sports|Rehabilitation|Pain|Geriatrics/.test(t.s));
  return pool.length ? pool[(dayIdx() * 7) % pool.length] : null;
}

/* intro → check-in → boost */
/* one-time account lock + daily check-in */
let UID = null, OWNER = false, UREADY = false;
let flowed = false;
const claimsFor = tid => Object.entries(S.claims).filter(([, c]) => c.tid === tid).sort((a, b) => (a[1].at || "").localeCompare(b[1].at || ""));
const takenBy = tid => claimsFor(tid)[0]?.[0] || null;
function myClaim() { const c = UID && S.claims[UID]; if (!c) return null; return takenBy(c.tid) === UID ? c : { ...c, conflict: 1 }; }
function syncID() {
  setTimeout(() => clinicOpts(), 0);
  const c = myClaim();
  if (c && !c.conflict) { const prev = ID || {}; ID = { uid: UID, tid: c.tid, name: c.name, clinics: c.clinics || [], clinic: c.clinics?.includes(prev.clinic) ? prev.clinic : (c.clinics || [])[0] || "" }; store.set("mp.id", ID); $("me").value = ID.name; }
  else if (OWNER && !c) { ID = { uid: UID, name: ID?.owner ? ID.name : "Dr. Jose", clinics: CLINICS, clinic: ID?.clinic || CLINICS[0], owner: 1 }; }
  else ID = null;
}
let idle = 0, locked = false;
["pointerdown", "keydown", "scroll", "touchstart"].forEach(ev => addEventListener(ev, () => { idle = 0; }, { passive: true }));
setInterval(() => { if (++idle >= 18 && !locked && ID && $("gate").hidden && $("intro").hidden) { locked = true; const o = document.createElement("div"); o.id = "plock"; o.style.cssText = "position:fixed;inset:0;z-index:98;backdrop-filter:blur(22px);background:rgba(5,7,14,.82);display:grid;place-items:center;text-align:center;padding:20px"; const withPin = !ID.owner && !!VAULT;
    o.innerHTML = '<div><div style="font-size:54px">🔒</div><h2 style="margin:12px 0 6px">Patient details hidden</h2><p class="note">Hidden after 3 minutes without activity, to protect patient privacy.</p>' + (withPin ? '<form id="lockF" autocomplete="off" style="max-width:300px;margin:14px auto 0"><input id="lockPin" type="password" inputmode="numeric" maxlength="8" placeholder="Your passcode" class="pinbox"><p id="lockMsg" class="note" style="min-height:20px;margin:8px 0 0;color:#ff7a82;font-weight:600"></p><button class="btn red" style="margin-top:6px;min-height:50px;padding:0 28px;width:100%">Unlock 🔓</button><button type="button" class="btn sm ghost" id="lockForgot" style="margin-top:10px">Forgot? Use my backup key</button></form>' : '<button class="btn red" style="margin-top:12px;min-height:50px;padding:0 28px">Tap to continue</button>') + '</div>';
    const open = () => { o.remove(); locked = false; idle = 0; };
    if (withPin) { setTimeout(() => o.querySelector("#lockPin")?.focus(), 60); o.querySelector("#lockForgot").onclick = () => { open(); openPin("enter"); setTimeout(() => $("pinForgot")?.click(), 30); }; o.querySelector("#lockF").onsubmit = async e => { e.preventDefault(); const v = o.querySelector("#lockPin").value.trim(); if (Date.now() < pinWait) { o.querySelector("#lockMsg").textContent = "Too many tries — wait 30 seconds."; return; } if (await checkPin(v)) { pinTries = 0; open(); } else { if (++pinTries >= 5) { pinTries = 0; pinWait = Date.now() + 30000; } o.querySelector("#lockMsg").textContent = "Wrong passcode."; o.querySelector("#lockPin").value = ""; buzz([30, 40, 30]); } }; }
    else o.onclick = open;
    document.body.append(o); } }, 10000);
function flow() {
  if (flowed || !UREADY || !ready) return; flowed = true;
  const next = async () => {
    syncID(); if (!db) return; if (!myClaim() && !store.get("mp.ownerView", false)) return openSetup(); if (myClaim()?.conflict) return openSetup();
    if (ID && !ID.owner) { await loadVault(); if (!VAULT) return openPin("set", afterLogin); if (!store.get("mp.pin." + UID, false)) return openPin("enter", afterLogin); }
    afterLogin();
  };
  if (!store.get("mp.intro", false) && window.VIBE) window.VIBE.intro(() => { store.set("mp.intro", true); next(); });
  else next();
}
/* ---------- email login + app passcode ----------
   team docs hold only a hash of each therapist's email; the passcode is stored as a salted PBKDF2 hash
   in vault/<their id>, which only they (and Jose) can read */
let EMAIL = null, VAULT;
const enc8 = new TextEncoder();
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))), unb64 = x => Uint8Array.from(atob(x), c => c.charCodeAt(0));
async function sha(x) { return [...new Uint8Array(await crypto.subtle.digest("SHA-256", enc8.encode(x)))].map(b => b.toString(16).padStart(2, "0")).join(""); }
const emailKey = e => sha("motionplus:" + String(e || "").trim().toLowerCase());
const okPin = x => /^\d{4,8}$/.test(x || "");
async function pinHash(pin, salt, iter) { const k = await crypto.subtle.importKey("raw", enc8.encode(pin), "PBKDF2", false, ["deriveBits"]); return b64(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, k, 256)); }
async function loadVault() { if (!db || !UID) return (VAULT = null); try { const sn = await db.doc("vault/" + UID).get(); VAULT = sn.exists ? sn.data() : null; } catch { VAULT = null; } return VAULT; }
/* backup key: made once per phone, kept with the passcode, sent to Dr. Jose inside each weekly PDF; lets a therapist who forgets the passcode choose a new one */
const REC_ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const newRec = () => { const s = [...crypto.getRandomValues(new Uint8Array(8))].map(x => REC_ABC[x % REC_ABC.length]).join(""); return s.slice(0, 4) + "-" + s.slice(4); };
const recNorm = x => String(x || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
async function ensureRec() {
  if (!db || !UID || !ID || ID.owner) return; if (!VAULT) await loadVault(); if (!VAULT) return;
  if (!VAULT.rec) { const doc = { ...VAULT, rec: newRec() }; try { await db.doc("vault/" + UID).set(doc); VAULT = doc; } catch { return; } }
}
function showRec() {
  if (!VAULT?.rec) return; try { $("account").hidePopover(); } catch {}
  const d = document.createElement("dialog"); d.className = "cvdlg"; d.setAttribute("aria-labelledby", "rkT");
  d.innerHTML = `<div class="ch"><h2 id="rkT">🔑 Your backup key</h2></div>
  <p class="reckey">${esc(VAULT.rec)}</p>
  <p class="note" style="margin:0 0 8px">If you ever forget your passcode, tap <b>Use my backup key</b> on the passcode screen and type this key. Then you choose a new passcode and keep all your records.</p>
  <p class="note" style="margin:0 0 14px">Dr. Jose gets a copy automatically with your weekly PDF, so he can read it to you. Don't share it with anyone else.</p>
  <button type="button" class="btn red" id="rkOk" style="width:100%">Got it</button>`;
  document.body.append(d); d.showModal(); d.onclose = () => d.remove();
  d.querySelector("#rkOk").onclick = () => { store.set("mp.recShown." + UID, true); d.close(); };
}
async function savePin(pin) { const salt = crypto.getRandomValues(new Uint8Array(16)), iter = 150000; const doc = { salt: b64(salt), hash: await pinHash(pin, salt, iter), iter, at: new Date().toISOString(), rec: VAULT?.rec || newRec() }; await db.doc("vault/" + UID).set(doc); VAULT = doc; store.set("mp.pin." + UID, true); }
async function checkPin(pin) { if (!VAULT) await loadVault(); if (!VAULT) return false; return (await pinHash(pin, unb64(VAULT.salt), VAULT.iter || 150000)) === VAULT.hash; }
let pinTries = 0, pinWait = 0;
const pinHint = "Pick 4–8 digits you will never forget — for example the last 6 digits of your mobile number, or your date of birth as DDMMYY. Don't share it with anyone.";
const pinFields = (two) => `<input id="pin1" type="password" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="${two ? "New passcode" : "Passcode"}" class="pinbox">${two ? '<input id="pin2" type="password" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="Type it again" class="pinbox">' : ""}`;
function openPin(mode, after) {
  const g = $("gate"); g.hidden = false; g.onclick = null;
  const set = mode === "set" || mode === "change";
  g.innerHTML = `<div class="g-box rise" style="max-width:520px;text-align:center"><img src="logo.jpg" alt="MotionPlus Physio" style="width:64px;border-radius:14px;background:#fff;padding:3px;box-shadow:0 0 30px rgba(255,59,71,.6)">
    <h1>${set ? "Your app <span class=grad>passcode</span>" : "Welcome back, <span class=grad>" + esc((me() || "").replace(/^Dr\.?\s*/, "")) + "</span>"}</h1>
    <p class="note" style="font-size:15px">${set ? pinHint : "Enter your app passcode to open your patients."}</p>
    <form id="pinF" autocomplete="off">${pinFields(set)}<p id="pinMsg" class="note" style="min-height:22px;font-weight:600;margin:10px 0 0"></p>
    <button class="checkin" id="pinGo">${set ? "Save my passcode 🔑" : "Unlock 🔓"}</button></form>
    ${mode === "change" ? '<p style="margin-top:12px"><button class="btn sm ghost" id="pinX" type="button">Cancel</button></p>' : ""}
    ${set ? "" : '<p class="note" style="margin-top:14px">Forgot it? <button type="button" class="btn sm ghost" id="pinForgot">Use my backup key</button></p><form id="recF" hidden autocomplete="off"><input id="recIn" class="pinbox" autocapitalize="characters" spellcheck="false" placeholder="Backup key, e.g. K7QM-4TRA" aria-label="Backup key"><p id="recMsg" class="note" style="min-height:22px;font-weight:600;margin:8px 0 0">Ask Dr. Jose for your backup key.</p><button class="checkin" id="recGo">Check key</button></form>'}</div>`;
  setTimeout(() => $("pin1")?.focus(), 60);
  if ($("pinX")) $("pinX").onclick = () => { g.hidden = true; };
  if ($("pinForgot")) $("pinForgot").onclick = () => { $("pinF").hidden = true; $("pinForgot").parentElement.hidden = true; $("recF").hidden = false; setTimeout(() => $("recIn").focus(), 30); };
  if ($("recF")) $("recF").onsubmit = async e => {
    e.preventDefault(); const msg = $("recMsg"), bad = t => { msg.textContent = t; msg.style.color = "#ff7a82"; buzz([30, 40, 30]); };
    if (Date.now() < pinWait) return bad("Too many tries — wait 30 seconds.");
    if (!VAULT) await loadVault();
    if (!VAULT?.rec) return bad("This phone has no backup key yet. Ask Dr. Jose for help.");
    if (recNorm($("recIn").value) !== recNorm(VAULT.rec)) { if (++pinTries >= 5) { pinTries = 0; pinWait = Date.now() + 30000; } return bad("That key doesn't match. Check it with Dr. Jose."); }
    pinTries = 0; toast("Key accepted 🔑 Choose a new passcode"); openPin("set", after);
  };
  $("pinF").onsubmit = async e => {
    e.preventDefault(); const a = $("pin1").value.trim(), b = $("pin2")?.value.trim(), msg = $("pinMsg");
    const bad = t => { msg.textContent = t; msg.style.color = "#ff7a82"; buzz([30, 40, 30]); $("pinF").classList.remove("shake"); void $("pinF").offsetWidth; $("pinF").classList.add("shake"); };
    if (set) {
      if (!okPin(a)) return bad("Use 4 to 8 digits.");
      if (a !== b) return bad("The two passcodes don't match.");
      try { await savePin(a); } catch (er) { return bad("Could not save: " + (er.message || er)); }
      g.hidden = true; buzz([20, 30, 20]); toast(mode === "change" ? "Passcode changed 🔑" : "Passcode saved 🔑 Keep it to yourself"); return after?.();
    }
    if (Date.now() < pinWait) return bad("Too many tries — wait 30 seconds.");
    if (!(await checkPin(a))) { if (++pinTries >= 5) { pinTries = 0; pinWait = Date.now() + 30000; } return bad("Wrong passcode."); }
    pinTries = 0; store.set("mp.pin." + UID, true); g.hidden = true; buzz(20); after?.();
  };
}
/* owner: who has an email on file, who has logged in, passcode resets */
async function openLogins() {
  if (!OWNER || !db) return toast("Only Dr. Jose can manage logins");
  const g = $("gate"); g.hidden = false; g.innerHTML = '<div class="g-box" style="max-width:820px"><p class="note">Loading team logins…</p></div>';
  let vaults = {}; try { const sn = await db.collection("vault").get(); sn.docs.forEach(d => { vaults[d.id] = 1; }); } catch {}
  const draw = () => {
    const rows = team().map(t => { const uid = takenBy(t.id); return `<div class="lg-row"><div><b>${esc(t.name)}</b><small>${esc((t.clinics || [t.clinic]).map(c => c.split(",")[0]).join(" · "))}</small></div>
      <span class="pill ${t.emailHash ? "g" : "a"}">${t.emailHash ? "✓ Email on file" : "No email yet"}</span><span class="pill ${uid ? "g" : "n"}">${uid ? "✓ Logged in" : "Not yet"}</span><span class="pill ${uid && vaults[uid] ? "g" : "n"}">${uid && vaults[uid] ? "✓ Passcode" : "No passcode"}</span>
      <div class="row"><button class="btn sm ghost" data-em="${esc(t.id)}">${t.emailHash ? "Change email" : "Add email"}</button>${uid && vaults[uid] ? `<button class="btn sm ghost" data-rp="${esc(uid)}">Reset passcode</button>` : ""}${uid ? `<button class="btn sm ghost" data-rl="${esc(t.id)}">Reset login</button>` : ""}</div></div>`; }).join("");
    g.innerHTML = `<div class="g-box rise" style="max-width:860px"><div class="row" style="justify-content:space-between"><h1 style="font-size:34px">Team <span class="grad">logins</span></h1><button class="btn sm ghost" id="lgX">Close</button></div>
      <p class="note">Each therapist logs in once with the email you registered, then keeps a 4–8 digit passcode. Emails are stored only as a fingerprint, so nobody can read them back. Reset a passcode if someone forgets it; reset a login if they change phones or claude.ai accounts.</p>
      <div class="lg-list">${rows}</div>
      <p style="margin-top:14px"><button class="btn sm ghost" id="lgView">Back to the app</button></p></div>`;
  };
  draw();
  g.onclick = async e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.id === "lgX" || b.id === "lgView") { g.hidden = true; return; }
    try {
      if (b.dataset.em) { const t = S.team[b.dataset.em]; const v = prompt(`Email address for ${t.name}`, ""); if (v === null) return; const em = v.trim(); if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(em)) return toast("That doesn't look like an email address"); const h = await emailKey(em); const other = team().find(x => x.emailHash === h && x.id !== t.id); if (other) return toast(`That email is already on file for ${other.name}`); const nt = { ...t, emailHash: h }; await db.doc("team/" + t.id).set(nt); S.team[t.id] = nt; toast(`Email saved for ${t.name} ✅`); }
      if (b.dataset.rp) { if (!confirm("Reset this therapist's passcode? They will set a new one next time they open the app.")) return; await db.doc("vault/" + b.dataset.rp).delete(); delete vaults[b.dataset.rp]; toast("Passcode reset ✅"); }
      if (b.dataset.rl) { const t = S.team[b.dataset.rl]; if (!confirm(`Reset ${t.name}'s login? They will log in again with their email and set a new passcode.`)) return; for (const [uid] of claimsFor(t.id)) { await db.doc("claims/" + uid).delete(); delete S.claims[uid]; try { await db.doc("vault/" + uid).delete(); delete vaults[uid]; } catch {} } toast("Login reset ✅"); }
      draw();
    } catch (er) { toast("Could not save: " + (er.message || er)); }
  };
}
function afterLogin() { if (!myAtt() && !ID?.owner) autoCheckIn(); else showBoost(); setTimeout(ensureRec, 1500); }
let su = { tid: "", clinics: [] };
function openSetup(edit) {
  const c = myClaim();
  su = edit && c ? { tid: c.tid, clinics: [...(c.clinics || [])], edit: 1 } : { tid: "", clinics: [], typed: "", hit: null };
  if (APP && !edit) { const t = S.team[window.MP_APP?.joined?.()] || null; if (t) { su.hit = t; su.tid = t.id; su.clinics = [...(t.clinics || [t.clinic])]; } }
  $("gate").hidden = false; drawSetup();
  if (!edit && EMAIL && !su.typed) { su.typed = EMAIL; suMatch().then(drawSetup); }
}
/* phone app: the therapist types their own name — it only lives on this phone */
const drName = x => { const t = String(x || "").replace(/\s+/g, " ").trim().replace(/^dr\.?\s*/i, ""); return t ? "Dr. " + t.replace(/\b\w/g, c => c.toUpperCase()) : ""; };
const nameId = x => "t-" + String(x || "").toLowerCase().replace(/^\s*dr\.?\s*/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
const appStep1 = () => su.hit
  ? `<div class="g-step"><div class="lbl">1 · You</div><p style="font-size:17px;margin:8px 0 0;font-weight:700;color:var(--hot,#67efd2)">✓ This app is for ${esc(su.hit.name)}</p></div>`
  : `<div class="g-step"><div class="lbl">1 · Your name</div><input id="suNew" type="text" placeholder="e.g. Dr. Yaseen" value="${esc(su.newName || "")}" autocomplete="name" autocapitalize="words" spellcheck="false" style="min-height:56px;font-size:18px;margin-top:8px"><p id="suMsg" class="note" style="margin:8px 0 0;font-size:14px;font-weight:600;color:${su.tid ? "var(--hot,#67efd2)" : "var(--mute)"}">${su.tid ? "✓ Reports will show your name as " + esc(drName(su.newName)) : "Type your name as you want it on your reports."}</p></div>`;
/* match what the therapist typed: their registered email, or (only for people without an email on file yet) their name */
async function suMatch() {
  const typed = (su.typed || "").trim(), prev = su.tid; su.hit = null; su.byName = null;
  if (typed.includes("@")) { const h = await emailKey(typed); if ((su.typed || "").trim() !== typed) return; su.hit = team().find(t => t.emailHash && t.emailHash === h) || null; }
  else { const t = matchName(typed); if (t && t.emailHash) su.byName = t; else su.hit = t; }
  const t = su.hit, tb = t && takenBy(t.id);
  su.tid = t && (!tb || tb === UID) ? t.id : "";
  if (su.tid && su.tid !== prev) { su.clinics = [...(t.clinics || [t.clinic])]; buzz(15); }
}
const normName = x => String(x || "").toLowerCase().replace(/^\s*dr\.?\s*/, "").replace(/[^a-z]/g, "");
const matchName = x => { const n = normName(x); return n.length >= 3 ? team().find(t => normName(t.name) === n) : null; };
function suMsg() {
  const typed = (su.typed || "").trim(); if (!typed) return "Type the email address Dr. Jose registered for you.";
  if (su.byName) return "🔒 Use the email address Dr. Jose registered for you, not your name.";
  const t = su.hit; if (!t) return typed.length < 3 ? "Keep typing…" : typed.includes("@") ? (/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(typed) ? "No match — check the spelling, or ask Dr. Jose which email he registered." : "Keep typing…") : "No match on the MotionPlus team list — type your email address.";
  const tb = takenBy(t.id); if (tb && tb !== UID) return (APP ? "🔒 Someone else already set up this account on this phone." : "🔒 This account is already linked to another claude.ai login. Ask Dr. Jose to reset it.");
  return tb === UID ? `✓ This is already your account, ${t.name}.` : `✓ Found you, ${t.name}. Tick your clinics and set your passcode.`;
}
function drawSetup() {
  const c = myClaim(), tm = team();
  $("gate").innerHTML = `<div class="g-box${su.drawn ? "" : " rise"}">
    <div class="row" style="justify-content:space-between"><img src="logo.jpg" alt="MotionPlus Physio" style="width:64px;border-radius:14px;background:#fff;padding:3px;box-shadow:0 0 30px rgba(255,59,71,.6)">${su.edit ? '<button class="btn sm ghost" id="gX">Close</button>' : ""}</div>
    <h1>${su.edit ? "Your <span class=grad>clinics</span>" : "One-time <span class=grad>setup</span>"}</h1>
    <p class="note" style="font-size:16px">${su.edit ? "Tick every clinic you work at." : (APP ? "Set up once with your name. " : "Log in once with your email. ") + (APP ? "It stays on this phone, and your passcode keeps it yours." : "It gets locked to the claude.ai account you're signed in with, and your passcode keeps it yours.") + " Every week your patients' reports go to admin from here."}</p>
    ${c?.conflict ? `<div class="flag">This name was already linked to another account first. Ask Dr. Jose to reset it, or pick your own name below.</div>` : ""}
    ${su.edit ? "" : APP ? appStep1() : `<div class="g-step"><div class="lbl">1 · Your email</div><input id="suName" type="text" inputmode="email" placeholder="e.g. yourname@gmail.com" value="${esc(su.typed || "")}" autocomplete="email" autocapitalize="off" spellcheck="false" style="min-height:56px;font-size:18px;margin-top:8px"><p id="suMsg" class="note" style="margin:8px 0 0;font-size:14px;font-weight:600;color:${/^✓/.test(suMsg()) ? "var(--grn)" : /^🔒|No match/.test(suMsg()) ? "#ff7a82" : "var(--mute)"}">${esc(suMsg())}</p></div>`}
    <div class="g-step"><div class="lbl">${su.edit ? "" : "2 · "}Where do you work? <span class="note">Tick all that apply</span></div><div class="g-grid">${CLINICS.map(cl => `<button class="g-tile" data-c="${esc(cl)}" aria-pressed="${su.clinics.includes(cl)}" style="flex-direction:column;align-items:flex-start"><span style="display:flex;align-items:center;justify-content:center;width:100%;height:60px;background:#fff;border-radius:12px;padding:6px"><img src="${CLINIC_LOGO[cl]}" alt="" style="max-height:48px;max-width:100%"></span><span>${esc(cl.split(",")[0])}<small>${su.clinics.includes(cl) ? "✓ I work here" : esc(cl.split(",")[1] || "")}</small></span></button>`).join("")}</div></div>
    ${su.edit ? "" : `<div class="g-step"><div class="lbl">3 · Set your app passcode</div><p class="note" style="margin:6px 0 0;font-size:14px">${esc(pinHint)}</p><div class="pinrow">${pinFields(true)}</div><p id="suPinMsg" class="note" style="margin:6px 0 0;font-size:14px;font-weight:600;color:#ff7a82"></p></div>`}
    <button class="checkin" id="suGo" ${su.tid && su.clinics.length ? "" : "disabled"}>${su.edit ? "Save my clinics ✅" : "This is me — lock it 🔒"}</button>
    ${OWNER && !su.edit ? '<p style="text-align:center;margin-top:14px"><button class="btn sm ghost" id="suOwner">I\'m Dr. Jose — just looking</button></p>' : ""}
    <p class="note" style="text-align:center;margin-top:12px">${UID ? (APP ? "Your records are saved only on this phone." : "Linked to the claude.ai account on this device.") : "Sign in to claude.ai to set up your account."}</p></div>`;
  su.drawn = 1;
  if ($("suNew")) $("suNew").oninput = e => {
    su.newName = e.target.value; const ok = normName(su.newName).length >= 3, prev = su.tid; su.tid = ok ? nameId(su.newName) : "";
    const m = $("suMsg"); if (m) { m.textContent = ok ? "✓ Reports will show your name as " + drName(su.newName) : "Type your name as you want it on your reports."; m.style.color = ok ? "var(--hot,#67efd2)" : "var(--mute)"; }
    const go = $("suGo"); if (go) go.disabled = !(su.tid && su.clinics.length);
    if (ok !== !!prev) buzz(10);
  };
  if ($("suName")) $("suName").oninput = async e => {
    su.typed = e.target.value; await suMatch(); if (su.typed !== $("suName")?.value) return;
    const p1 = $("pin1")?.value || "", p2 = $("pin2")?.value || "";
    const pos = e.target.selectionStart; drawSetup(); if ($("pin1")) { $("pin1").value = p1; $("pin2").value = p2; } const i = $("suName"); i.focus(); try { i.setSelectionRange(pos, pos); } catch {}
  };
  $("gate").onclick = e => {
    const t = e.target.closest("[data-t]"), cl = e.target.closest("[data-c]");
    if (t && !t.disabled) { su.tid = t.dataset.t; const tt = S.team[su.tid]; if (!su.clinics.length) su.clinics = [...(tt.clinics || [tt.clinic])]; buzz(10); return drawSetup(); }
    if (cl) { const v = cl.dataset.c, p1 = $("pin1")?.value || "", p2 = $("pin2")?.value || ""; su.clinics = su.clinics.includes(v) ? su.clinics.filter(x => x !== v) : [...su.clinics, v]; buzz(10); drawSetup(); if ($("pin1")) { $("pin1").value = p1; $("pin2").value = p2; } return; }
    if (e.target.id === "gX") $("gate").hidden = true;
    if (e.target.id === "suOwner") { store.set("mp.ownerView", true); $("gate").hidden = true; syncID(); render(); }
    if (e.target.id === "suGo") saveClaim();
  };
}
async function saveClaim() {
  if (!db || !UID) return toast("Sign in to claude.ai first");
  if (APP && !su.edit && !su.hit && su.tid && !S.team[su.tid]) {
    const nm = drName(su.newName); if (!nm) return;
    const nt = { id: su.tid, name: nm, clinic: su.clinics[0], clinics: [...su.clinics], role: "physio" };
    try { await db.doc("team/" + nt.id).set(nt); S.team[nt.id] = nt; } catch (e) { return toast("Could not save: " + (e.message || e)); }
  }
  const t = S.team[su.tid] || (su.hit?.id === su.tid ? su.hit : null); if (!t) return;
  const tb = takenBy(t.id); if (tb && tb !== UID) return toast("That account is already linked to another login");
  if (!su.edit) {
    const a = $("pin1")?.value.trim() || "", b = $("pin2")?.value.trim() || "", m = $("suPinMsg");
    const bad = x => { if (m) m.textContent = x; buzz([30, 40, 30]); $("pin1")?.focus(); };
    if (!okPin(a)) return bad("Set a passcode of 4 to 8 digits.");
    if (a !== b) return bad("The two passcodes don't match.");
    try { await savePin(a); } catch (e) { return bad("Could not save the passcode: " + (e.message || e)); }
  }
  const prev = S.claims[UID];
  const doc = { tid: t.id, name: t.name, clinics: su.clinics, at: prev?.tid === t.id ? prev.at : new Date().toISOString() };
  try { await db.doc("claims/" + UID).set(doc); S.claims[UID] = doc; } catch (e) { return toast("Could not save: " + (e.message || e)); }
  syncID(); $("gate").hidden = true; buzz([20, 30, 20]); window.VIBE?.confetti(120);
  toast(su.edit ? "Clinics updated ✅" : `Welcome, ${t.name}! Your account and passcode are set 🔒`);
  render(); if (!su.edit && !myAtt()) setTimeout(autoCheckIn, 600);
  if (!su.edit) setTimeout(ensureRec, 2500);
}
let gsel = { clinic: "" };
/* attendance is recorded automatically the first time the app opens each day — no daily login */
function autoCheckIn() { const a0 = myAtt(); if (!ID || ID.owner || a0?.inAt || a0?.leave === "full") return; gsel = { clinic: ID.clinic || ID.clinics[0] || "" }; if (gsel.clinic) checkIn(); }
function openGate() {
  if (!ID || ID.owner) return;
  gsel = { clinic: ID.clinics.length === 1 ? ID.clinics[0] : (ID.clinic || "") };
  $("gate").hidden = false; drawGate();
}
function drawGate() {
  $("gate").innerHTML = `<div class="g-box rise">
    <div class="row" style="justify-content:space-between"><img src="logo.jpg" alt="MotionPlus Physio" style="width:64px;border-radius:14px;background:#fff;padding:3px;box-shadow:0 0 30px rgba(255,59,71,.6)"><button class="btn sm ghost" id="gX">Later</button></div>
    <h1>Hey <span class="grad">${esc(ID.name.replace(/^dr\.?\s+/i, ""))}</span>, ready to change some lives today?</h1>
    <p class="note" style="font-size:16px">Check in to start your day. Your attendance is recorded the moment you tap.</p>
    ${ID.clinics.length > 1 ? `<div class="g-step"><div class="lbl">Where are you starting today?</div><div class="g-grid">${ID.clinics.map(c => `<button class="g-tile" data-c="${esc(c)}" aria-pressed="${gsel.clinic === c}" style="flex-direction:column;align-items:flex-start"><span style="display:flex;align-items:center;justify-content:center;width:100%;height:60px;background:#fff;border-radius:12px;padding:6px"><img src="${CLINIC_LOGO[c]}" alt="" style="max-height:48px;max-width:100%"></span><span>${esc(c.split(",")[0])}<small>You can treat patients at all your clinics</small></span></button>`).join("")}</div></div>` : `<div class="g-step" style="display:flex;align-items:center;gap:12px">${clinicLogo(ID.clinics[0], 44)}<b>${esc((ID.clinics[0] || "").split(",")[0])}</b></div>`}
    <button class="checkin" id="gGo" ${gsel.clinic ? "" : "disabled"}>Check in ⚡ ${esc(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }))}</button></div>`;
  $("gate").onclick = e => {
    const c = e.target.closest("[data-c]");
    if (c) { gsel.clinic = c.dataset.c; buzz(10); return drawGate(); }
    if (e.target.id === "gX") $("gate").hidden = true;
    if (e.target.id === "gGo") checkIn();
  };
}
async function checkIn() {
  ID.clinic = gsel.clinic; store.set("mp.id", ID);
  $("clinic").value = "mine"; store.set("mp.clinic", "mine");
  const k = attKey(today(), ID.name), now = new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }), old = S.att[k];
  const doc = old?.inAt ? old : { ...(old || {}), date: today(), name: ID.name, tid: ID.tid, uid: UID, clinic: ID.clinic, in: now, inAt: new Date().toISOString() };
  if (doc.leave === "full") ["leave", "coverBy", "note", "leaveAt"].forEach(x => delete doc[x]);
  try { if (db && !old?.inAt) { await db.doc("attendance/" + k).set(doc); S.att[k] = doc; } } catch (e) { toast("Attendance not saved: " + (e.message || e)); }
  $("gate").hidden = true; buzz([20, 30, 20]); window.VIBE?.confetti(140);
  toast(`Checked in at ${doc.in} ✅`); render(); setTimeout(() => showBoost(), 700);
}
async function checkOut() {
  const k = attKey(today(), me()), a = S.att[k]; if (!a?.inAt) return;
  const now = new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }); const doc = { ...a, out: now, outAt: new Date().toISOString() };
  try { if (db) await db.doc("attendance/" + k).set(doc); S.att[k] = doc; } catch (e) { return toast("Could not check out: " + (e.message || e)); }
  const td = today(), n = me().toLowerCase();
  const mine = Object.values(S.sessions).filter(s => s.date === td && (s.therapist || "").toLowerCase() === n);
  const hrs = a.inAt ? ((new Date() - new Date(a.inAt)) / 36e5).toFixed(1) : "—";
  $("thanks").hidden = false;
  $("thanks").innerHTML = `<div class="th-box pop"><div style="font-size:64px">🙏</div><h1>Thank you, <span class="grad">${esc(me().replace(/^dr\.?\s+/i, ""))}</span></h1><p style="font:600 19px/1.4 Sora,sans-serif;margin:0">${esc(THANKS[dayIdx() % THANKS.length])}</p>
  <div class="th-stats"><div><b>${mine.filter(s => s.attendance === "Present").length}</b><span class="note">sessions recorded</span></div><div><b>${hrs}</b><span class="note">hours today</span></div><div><b>🔥${streak()}</b><span class="note">day streak</span></div></div>
  <p class="note">Checked out at ${esc(now)} · See you tomorrow — Jose & the MotionPlus family</p><button class="btn red" id="thX" style="margin-top:14px;min-height:52px;padding:0 30px">See you tomorrow 👋</button></div>`;
  window.VIBE?.confetti(200); buzz([40, 60, 40]);
  $("thX").onclick = () => { $("thanks").hidden = true; render(); };
}

/* break zone */
let GAME = null;
function vPlay() {
  const pr = todayProgress(), locked = pr.total && pr.done < pr.total && !myAtt()?.out;
  const mon = monday(today());
  const names = [...new Set([...team().map(t => t.name), ...Object.values(S.att).filter(x => x.date >= mon).map(x => x.name)])];
  const top = names.map(n => [n, scoreOf(n).total]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 8);
  if (GAME) return drawGame();
  $("main").innerHTML = header("Break zone 🎮", "Quick brain games on the conditions you treat. Records first, then play.") + (locked ? `<div class="card lock pop"><div class="ring" style="--p:${pr.total?pr.pct:0}"><b>🔒</b></div><h2 style="margin-top:16px">Unlocks when today's records are done</h2><p class="note">${pr.total - pr.done} session${pr.total - pr.done === 1 ? "" : "s"} still to record. Reports first, games second. 😉</p><button class="btn red" id="goRec">Go record sessions</button></div>` :
  `<div class="grid" style="margin-bottom:16px">
    <button class="game" data-g="quiz"><span class="gi">🧠</span><h3>Condition Quiz</h3><span class="note">5 questions from Learn Anywhere, picked from your patients' conditions.</span></button>
    <button class="game" data-g="flag"><span class="gi">🚩</span><h3>Red Flag Radar</h3><span class="note">Red flag or routine? 8 fast calls. Train your clinical instinct.</span></button>
    <button class="game" data-g="sort"><span class="gi">🏋️</span><h3>Exercise Sort</h3><span class="note">Match each exercise to its category. 8 rounds. Know your library.</span></button>
  </div>`) + `<div class="card"><div class="ch"><h2>🏆 This week's top physios</h2><span class="note">MotionPlus score</span></div>${top.length ? top.map(([n, x], i) => `<div class="row" style="justify-content:space-between;padding:8px 0;border-top:1px solid var(--line)"><span><b style="display:inline-block;width:28px">${["🥇", "🥈", "🥉"][i] || i + 1}</b>${esc(n)}</span><b>${x} pts</b></div>`).join("") : '<p class="note">No scores yet this week. Be the first!</p>'}</div>`;
  if ($("goRec")) $("goRec").onclick = () => go("today");
  document.querySelectorAll("[data-g]").forEach(b => b.onclick = () => startGame(b.dataset.g));
}
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function startGame(kind) {
  let rounds = [];
  if (kind === "quiz") {
    const mine = myClinicPatients().map(p => topicFor(p)).filter(Boolean);
    const subj = new Set(mine.map(t => t.s));
    const pool = [...mine, ...shuffle(LIB.filter(t => subj.has(t.s))), ...shuffle(LIB)].filter(t => t.q?.length);
    const seen = new Set();
    for (const t of pool) { for (const q of shuffle(t.q)) { if (rounds.length >= 5) break; if (seen.has(q[0])) continue; seen.add(q[0]); rounds.push({ q: q[0], o: q[1], a: q[2], w: q[3], src: t.t }); break; } if (rounds.length >= 5) break; }
  } else if (kind === "flag") {
    const ts = shuffle(LIB.filter(t => t.fl?.length && t.flow?.length)).slice(0, 8);
    rounds = ts.map(t => { const red = Math.random() < .5; return { q: red ? t.fl[0] : t.flow[Math.floor(Math.random() * t.flow.length)], o: ["🚩 Red flag", "✅ Routine care"], a: red ? 0 : 1, w: red ? "This is a red flag listed for " + t.t + "." : "This is a routine step in managing " + t.t + ".", src: t.t }; });
  } else {
    const cats = [...new Set(EX.map(x => x.c))];
    rounds = shuffle(EX).slice(0, 8).map(x => { const o = shuffle([x.c, ...shuffle(cats.filter(c => c !== x.c)).slice(0, 3)]); return { q: x.n, o, a: o.indexOf(x.c), w: `${x.n} sits in ${x.c}: ${x.s} × ${x.r}${x.h !== "0" ? ", hold " + x.h + " s" : ""}, ${x.q}.`, src: "Exercise library" }; });
  }
  if (!rounds.length) return toast("Library still loading — try again in a moment");
  GAME = { kind, rounds, i: 0, score: 0, picked: null, title: { quiz: "🧠 Condition Quiz", flag: "🚩 Red Flag Radar", sort: "🏋️ Exercise Sort" }[kind] };
  drawGame();
}
function drawGame() {
  const g = GAME, r = g.rounds[g.i];
  if (!r) {
    const xp = g.score * 10;
    $("main").innerHTML = header(g.title, "Round complete") + `<div class="card lock pop"><div style="font-size:64px">${g.score >= g.rounds.length * .8 ? "🏆" : g.score >= g.rounds.length / 2 ? "🔥" : "💪"}</div><h1 style="font-size:40px;margin:10px 0">${g.score} / ${g.rounds.length}</h1><p style="font:700 18px Sora,sans-serif">+${Math.round(xp / 5)} learning pts</p><p class="note">${g.score >= g.rounds.length * .8 ? "Absolute legend. Jose would be proud." : "Every round sharpens your clinical eye."}</p><div class="row" style="justify-content:center;margin-top:14px"><button class="btn red" id="gAgain">Play again</button><button class="btn" id="gBack">Back to Break zone</button></div></div>`;
    if (!g.saved) { g.saved = 1; if (g.score > 0.6 * g.rounds.length) window.VIBE?.confetti(160); saveScore(xp); }
    $("gAgain").onclick = () => startGame(g.kind); $("gBack").onclick = () => { GAME = null; render(); };
    return;
  }
  $("main").innerHTML = header(g.title, `Question ${g.i + 1} of ${g.rounds.length} · ${g.score} correct`, '<button class="btn sm ghost" id="gQuit">Quit</button>') +
  `<div class="card pop" style="max-width:760px"><div class="xpbar" style="margin:0 0 18px"><i style="width:${g.i / g.rounds.length * 100}%"></i></div><p class="note" style="margin:0 0 6px">${esc(r.src)}</p><h2 style="font-size:clamp(19px,2.6vw,24px);line-height:1.3">${esc(r.q)}</h2><div style="margin-top:14px" id="gOpts">${r.o.map((o, i) => `<button class="qopt${g.picked !== null ? (i === r.a ? " ok" : i === g.picked ? " no" : "") : ""}" data-i="${i}"${g.picked !== null ? " disabled" : ""}>${esc(o)}</button>`).join("")}</div>${g.picked !== null ? `<div class="flag" style="background:${g.picked === r.a ? "var(--grn2)" : "var(--red2)"};color:var(--ink);border-color:var(--line)">${g.picked === r.a ? "✅ Nailed it!" : "❌ Not quite."} ${esc(r.w || "")}</div><button class="btn red" id="gNext" style="margin-top:14px">${g.i + 1 < g.rounds.length ? "Next →" : "See score"}</button>` : ""}</div>`;
  $("gQuit").onclick = () => { GAME = null; render(); };
  $("gOpts").onclick = e => { const b = e.target.closest("[data-i]"); if (!b || g.picked !== null) return; g.picked = +b.dataset.i; if (g.picked === r.a) { g.score++; buzz(25); window.VIBE?.confetti(25); } else { buzz([60, 40, 60]); } drawGame(); if (g.picked !== r.a) document.querySelector(".qopt.no")?.classList.add("shake"); };
  if ($("gNext")) $("gNext").onclick = () => { g.i++; g.picked = null; drawGame(); };
}
async function saveScore(xp) {
  if (!db || !me() || !xp) return;
  const mon = monday(today()), id = mon + "_" + attKey("", me()).slice(1) + "_" + Date.now().toString(36);
  const doc = { week: mon, name: me(), clinic: ID?.clinic || "", xp, game: GAME?.kind || "", at: new Date().toISOString() };
  try { await db.doc("scores/" + id).set(doc); S.scores[id] = doc; drawSide(); } catch {}
}
/* ---------- Claude copilot (runs on each physio's own Claude) ---------- */
let AI = null;
const AIERR = e => toast(e?.code === "not_granted" ? "Claude AI wasn't allowed — you can keep working without it" : e?.code === "rate_limited" ? "Claude is busy — try again in a minute" : "Claude couldn't answer: " + (e?.message || e));
const aiOK = () => AI && (!ui.pid || S.patients[ui.pid]?.consent);
const aiBtn = (id, label) => aiOK() ? `<button type="button" class="btn sm cy" id="${id}">✨ ${label}</button>` : "";
const scrub = (p, t) => { let x = String(t || ""); const parts = [p.name, ...(p.name || "").split(/\s+/)].filter(w => w && w.length > 2); parts.forEach(w => { x = x.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), "the patient"); }); return x; };
function patientFacts(p) {
  const t = topicFor(p);
  const as = window.MP.assessFor(p.id).slice(-8).map(a => `${a.title} ${a.big} on ${a.date}`).join("; ");
  return `Assessments: ${as || "none saved"}.\nTherapy field: ${FIELDS[p.field].name}. Age: ${p.age || "not given"}. Sex: ${p.sex || "not given"}. Diagnosis: ${p.diagnosis || "not given"}. ${p.injuryDate ? "Injury/surgery date: " + p.injuryDate + ". " : ""}Goals: ${[p.goal1, p.goal2, p.goal3].filter(Boolean).map((g, i) => `${i + 1}) ${g}`).join("; ") || "none set"}.${t ? `\nClinical guide (Learn Anywhere, ${t.t}): ${t.simple} Treatment flow: ${t.flow.join("; ")}. Red flags: ${(t.fl || []).join("; ")}.` : ""}`;
}
function sessionFacts(p, d) {
  const meas = measuresFor(p).filter(m => has(d.scores?.[m.k])).map(m => `${m.n}: ${d.scores[m.k]} (${scoreLabel(m.sc, d.scores[m.k])}, ${SC[m.sc].name})`);
  const prev = prevSession(p.id, d.date);
  return `Session date ${d.date}. Attendance: ${d.attendance}. Duration: ${d.duration || "?"} min.
Treatment delivered: ${Object.keys(d.acts || {}).join(", ") || "none ticked"}${d.actNotes ? "; other: " + d.actNotes : ""}.
Outcome scores today: ${meas.join("; ") || "none"}.
Exercises: ${(d.exercises || []).filter(x => x.name).map(x => `${x.name} ${x.sets || "?"}x${x.reps || "?"}${x.hold ? " hold " + x.hold + "s" : ""}${x.remarks ? " (" + x.remarks + ")" : ""}`).join("; ") || "none"}.
Pain (0-10): ${has(d.pain) ? d.pain : "not recorded"}. Therapist's rating: ${d.status || "not set"}. Therapist's own notes so far: ${scrub(p, d.remarks) || "none"}.
Previous session: ${prev ? `${prev.date}, rated ${prev.status || "?"}, notes: ${scrub(p, prev.remarks) || "none"}` : "none"}.`;
}
function weekFacts(p, mon) {
  const st = weekStats(p, mon);
  return `Week of ${mon}. Sessions attended ${st.att.length} of ${st.planned} planned, ${st.minutes} therapy minutes. Overall trend: ${st.overall}.
Score changes (first -> latest this week): ${st.meas.filter(m => m.lastRaw !== "").map(m => `${m.n}: ${m.firstRaw} -> ${m.lastRaw} (${SC[m.sc].name})`).join("; ") || "none"}.
Pain by day: ${st.pain.map((x, i) => x === null ? "" : DAYS[i] + " " + x).filter(Boolean).join(", ") || "not recorded"}.
Treatment delivered (days): ${st.acts.map(([a, n]) => `${a} ${n}`).join(", ") || "none"}.
Exercises: ${st.exAgg.map(e => `${e.name} (${e.days} days, latest ${e.last.sets || "?"}x${e.last.reps || "?"})`).join("; ") || "none"}.
Daily notes: ${st.ss.map((s, i) => s?.remarks ? DAYS[i] + ": " + scrub(p, s.remarks) : "").filter(Boolean).join(" | ") || "none"}.`;
}
const RULES = "You are a clinical documentation assistant for MotionPlus Physio physiotherapists in India. Use only the facts given; never invent measurements, diagnoses or results. Be concise, professional and kind. Plain text, no markdown headings.";
async function aiNote(p) {
  if (!AI || !draft) return; const ta = $("sRem"), b = $("aiNote"); if (b) { b.disabled = true; b.textContent = "✨ Writing…"; }
  try {
    const r = await AI(`${RULES}\nWrite a daily session note in SOAP form: four short lines starting "S:", "O:", "A:", "P:". Keep the therapist's own notes' meaning. Refer to the patient as "the patient" (or "the child" for paediatrics).\n\nPATIENT\n${patientFacts(p)}\n\nTODAY\n${sessionFacts(p, draft)}`, { modelTier: "default", onText: ({ text }) => { draft.remarks = text; if (ta) ta.value = text; } });
    draft.remarks = r.text; if (ta) ta.value = r.text; snap(); buzz(20); toast("Note drafted ✨ — check it before saving");
  } catch (e) { AIERR(e); }
  if (b) { b.disabled = false; b.textContent = "✨ Write note with Claude"; }
}
async function aiExercises(p) {
  if (!AI || !draft) return; const box = $("aiExBox"), fc = FIELDS[p.field].c;
  box.innerHTML = '<p class="note">✨ Claude is choosing exercises from your library…</p>';
  const cand = EX.filter(x => x.f.includes(fc)).map(x => x.n);
  try {
    const out = await AI.json(`${RULES}\nSuggest up to 5 exercises for this patient's next sessions, chosen ONLY from the library list below (use the exact names). Prefer ones that target the goals and the weakest scores, and progress what is already being done. Return JSON: {"items":[{"name":"exact library name","why":"one short reason"}]}.\n\nPATIENT\n${patientFacts(p)}\n\nTODAY\n${sessionFacts(p, draft)}\n\nLIBRARY\n${cand.join("\n")}`, { modelTier: "default" });
    const items = (out?.items || []).map(i => ({ ...i, x: EX.find(e => e.n.toLowerCase() === String(i.name).toLowerCase()) })).filter(i => i.x).slice(0, 5);
    box.innerHTML = items.length ? items.map(i => `<div class="row" style="justify-content:space-between;padding:8px 0;border-top:1px solid var(--line)"><span><b>${esc(i.x.n)}</b><br><small class="note">${esc(i.why || "")} · ${esc(i.x.s)}×${esc(i.x.r)}${i.x.h !== "0" ? " hold " + esc(i.x.h) + "s" : ""}</small></span><button type="button" class="btn sm" data-aiex="${EX.indexOf(i.x)}">+ Add</button></div>`).join("") : '<p class="note">No suggestions this time.</p>';
  } catch (e) { box.innerHTML = ""; AIERR(e); }
}
async function aiWeek(p, mon) {
  if (!AI) return; const b = $("aiWeek"); if (b) { b.disabled = true; b.textContent = "✨ Drafting…"; }
  try {
    const out = await AI.json(`${RULES}\nDraft this patient's weekly physiotherapy notes. Return JSON with keys "overall" (2-3 sentences), "functional" (functional improvements seen), "barriers" (what held progress back, or "None noted"), "next" (plan for next week, 2-3 concrete points), "comments" (a warm 2-3 sentence message for the parent or patient in plain English with one home tip). Base everything on the data.\n\nPATIENT\n${patientFacts(p)}\n\nTHIS WEEK\n${weekFacts(p, mon)}`, { modelTier: "default" });
    ["overall", "functional", "barriers", "next", "comments"].forEach(k => { if (out?.[k]) wdraft[k] = String(out[k]); });
    toast("Weekly notes drafted ✨ — edit anything, then save"); buzz(20); vReport();
  } catch (e) { AIERR(e); if (b) { b.disabled = false; b.textContent = "✨ Draft with Claude"; } }
}
async function aiParent(p, mon) {
  if (!AI) return; const lang = $("aiLang").value, out = $("aiParentOut");
  out.hidden = false; out.querySelector("p").textContent = "✨ Writing…";
  try {
    const first = (p.name || "").split(" ")[0];
    const r = await AI(`${RULES}\nWrite a short, warm WhatsApp update for ${/ped|si|st/.test(p.field) ? "the parents of " + first : first} in ${lang} (use the ${lang} script). 5-7 short lines: what we worked on, the progress, one or two home exercises from the list, and encouragement. Sign off "— ${me() || "Your physio"}, MotionPlus Physio".\n\nPATIENT\n${patientFacts(p)}\n\nTHIS WEEK\n${weekFacts(p, mon)}\nHome exercises: ${(wdraft?.hep || []).map(x => x.name).filter(Boolean).join(", ") || "none listed"}.\nTherapist's message: ${scrub(p, wdraft?.comments) || "none"}.`, { modelTier: "default", onText: ({ text }) => { out.querySelector("p").textContent = text; } });
    out.querySelector("p").textContent = r.text;
  } catch (e) { out.hidden = true; AIERR(e); }
}
const CHATS = {};
function chatCard(p) {
  if (NOAI) return "";
  bindAiOut("case", () => casePrompt(p));
  const other = `<div class="row" style="margin-top:10px;justify-content:space-between"><span class="note">Also ask with your own account:</span>${aiOut("case")}</div>`;
  if (!AI) return `<div class="card"><div class="ch"><h3>🤖 Ask an AI about this case</h3></div><p class="note" style="margin:0">Copies a de-identified case summary and opens the assistant in your own account.</p>${other}</div>`;
  if (!p.consent) return `<div class="card"><h3>✨ Claude copilot is off for this patient</h3><p class="note" style="margin:6px 0 0">Record patient / guardian consent in “Edit details” to use AI drafting.</p></div>`;
  const msgs = CHATS[p.id] || [];
  return `<div class="card" style="border-color:rgba(57,208,255,.35)"><div class="ch"><h3>✨ Ask Claude about this patient</h3><span class="pill n">Your Claude</span></div>
  <div id="chatLog" style="display:grid;gap:8px;max-height:360px;overflow:auto">${msgs.length ? msgs.map(m => `<div style="justify-self:${m.role === "user" ? "end" : "start"};max-width:90%;padding:9px 12px;border-radius:14px;background:${m.role === "user" ? "rgba(255,59,71,.16)" : "rgba(57,208,255,.10)"};white-space:pre-wrap;font-size:14px">${esc(m.content)}</div>`).join("") : '<p class="note" style="margin:0">Try: “What should I progress next week?”, “Explain GMFCS for the parents”, “Which outcome measure fits this goal?”</p>'}</div>
  <div class="row" style="margin-top:10px;flex-wrap:nowrap"><input id="chatQ" placeholder="Ask anything about this case…"><button class="btn red sm" id="chatGo">Ask</button></div>
  <p class="note" style="margin:6px 0 0">Uses this patient's records. Check suggestions with your clinical judgement.</p>${other}</div>`;
}
async function chatAsk(p) {
  const q = scrub(p, $("chatQ").value.trim()); if (!q || !AI || !p.consent) return;
  const msgs = CHATS[p.id] ||= []; msgs.push({ role: "user", content: q }, { role: "assistant", content: "…" });
  vPatient();
  const recent = Object.values(S.sessions).filter(s => s.patientId === p.id && s.attendance === "Present").sort((a, b) => a.date.localeCompare(b.date)).slice(-8);
  const ctx = `${RULES} You are helping a physiotherapist think about one patient. Answer in under 180 words, practical and specific.\n\nPATIENT\n${patientFacts(p)}\n\nRECENT SESSIONS\n${recent.map(s => sessionFacts(p, s)).join("\n---\n") || "none"}`;
  const convo = [{ role: "user", content: ctx + "\n\nFirst question: " + msgs[0].content }, ...msgs.slice(1, -1)];
  try {
    const r = await AI(convo, { modelTier: "default", cache: false, onText: ({ text }) => { msgs[msgs.length - 1].content = text; const l = $("chatLog"); if (l) l.lastElementChild.textContent = text; } });
    msgs[msgs.length - 1].content = r.text;
  } catch (e) { msgs.splice(-2); AIERR(e); }
  if (ui.view === "patient") { vPatient(); $("chatLog")?.scrollTo(0, 1e6); }
}

/* ---------- voice notes ---------- */
let DICT = null, REC = null;
const micAvail = () => !!DICT || !!(window.SpeechRecognition || window.webkitSpeechRecognition);
const micBtn = target => micAvail() ? `<button type="button" class="btn sm ghost" data-mic="${target}" aria-label="Dictate">🎙️ Voice</button>` : "";
function startMic(btn) {
  const ta = $(btn.dataset.mic); if (!ta) return;
  const put = t => { ta.value = (ta.value ? ta.value.replace(/\s*$/, " ") : "") + t.trim(); ta.dispatchEvent(new Event("input", { bubbles: true })); };
  if (btn.dataset.on) { DICT?.stop?.(); REC?.stop?.(); return; }
  const on = v => { btn.dataset.on = v ? "1" : ""; btn.textContent = v ? "⏹ Stop" : "🎙️ Voice"; btn.style.borderColor = v ? "var(--red)" : ""; };
  if (DICT) {
    DICT.onFinal?.(({ text }) => put(text)); DICT.onState?.(({ state }) => on(state === "listening"));
    DICT.start().catch(e => { on(false); toast(e?.code === "not_granted" ? "Microphone not allowed" : "Voice unavailable here"); });
    return;
  }
  const R = window.SpeechRecognition || window.webkitSpeechRecognition; REC = new R(); REC.lang = "en-IN"; REC.interimResults = false; REC.continuous = true;
  REC.onresult = e => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) put(e.results[i][0].transcript); };
  REC.onend = () => on(false); REC.onerror = e => { on(false); if (/not-allowed|audio-capture/.test(e.error)) toast("Voice input is unavailable here — keep typing"); };
  try { REC.start(); on(true); } catch { on(false); }
}
document.addEventListener("click", e => { const b = e.target.closest("[data-mic]"); if (b) startMic(b); });

/* ---------- badges & wins ---------- */
function badges(name) {
  const n = (name || "").toLowerCase(), m30 = addDays(today(), -30), mon = monday(today()), sc = scoreOf(name);
  const att = Object.values(S.att).filter(a => (a.name || "").toLowerCase() === n && a.date >= m30);
  const early = att.filter(a => a.inAt && clockMins(a.inAt) <= mins(shiftOf(a.clinic))).length;
  const mine = Object.values(S.sessions).filter(s => (s.therapist || "").toLowerCase() === n && s.date >= m30 && s.attendance === "Present");
  const goalWins = mine.filter(s => ["g1", "g2", "g3"].some(k => Number(s.scores?.[k]) === 5)).length;
  const quiz = Object.values(S.scores).filter(x => (x.name || "").toLowerCase() === n && x.xp >= 40).length;
  return [
    ["🌅", "Early Bird", "5 on-time check-ins in 30 days", early >= 5, `${Math.min(early, 5)}/5`],
    ["🔥", "Iron Streak", "10-day check-in streak", streak() >= 10, `${Math.min(streak(), 10)}/10`],
    ["📈", "Progress Maker", "A patient reached “Excellent” on a goal", goalWins > 0, goalWins ? "Done" : "0/1"],
    ["⏱️", "Therapy Marathon", "600 min of hands-on therapy this week", sc.therapyMin >= 600, `${Math.min(sc.therapyMin, 600)}/600`],
    ["🚀", "Report Rocket", "3 weekly reports submitted on time", sc.repOnTime >= 3, `${Math.min(sc.repOnTime, 3)}/3`],
    ["🧠", "Quiz Whiz", "4+ correct in a Break zone round", quiz > 0, quiz ? "Done" : "0/1"]
  ];
}
function badgeCard(name) {
  const bs = badges(name);
  return `<div class="card rise"><div class="ch"><h3>🏅 Badges</h3><span class="note">${bs.filter(b => b[3]).length}/${bs.length} unlocked</span></div><div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">${bs.map(([e, t, d, ok, pr]) => `<div title="${esc(d)}" style="text-align:center;padding:10px 6px;border-radius:14px;border:1px solid ${ok ? "rgba(255,212,0,.5)" : "var(--line)"};background:${ok ? "rgba(255,212,0,.08)" : "transparent"};opacity:${ok ? 1 : .55}"><div style="font-size:26px;filter:${ok ? "none" : "grayscale(1)"}">${e}</div><b style="font-size:12px;display:block">${t}</b><small class="note">${ok ? "Unlocked" : pr}</small></div>`).join("")}</div></div>`;
}
function winsCard() {
  const mon = monday(today()), wins = [];
  Object.values(S.patients).forEach(p => {
    if (p.active === false) return; const st = weekStats(p, mon);
    st.goals.filter(g => g.delta > 0).forEach(g => wins.push([p, `Goal “${g.goal}” moved up (${g.firstRaw} → ${g.lastRaw})`]));
    st.meas.filter(m => m.k[0] !== "g" && m.sc !== "mas" && m.delta >= 25).forEach(m => wins.push([p, `${m.n} jumped ${m.firstRaw} → ${m.lastRaw}`]));
    if (st.painChange !== null && st.painChange <= -3) wins.push([p, `Pain down ${-st.painChange} points this week`]);
  });
  const by = s => [...new Set(Object.values(S.sessions).filter(x => x.patientId === s.id && x.date >= mon).map(x => x.therapist).filter(Boolean))].join(", ");
  return `<div class="card rise"><div class="ch"><h3>🎉 Team wins this week</h3><span class="note">${wins.length}</span></div>${wins.length ? wins.slice(0, 6).map(([p, w]) => `<div class="row" style="padding:8px 0;border-top:1px solid var(--line);flex-wrap:nowrap">${clinicLogo(p.clinic, 20)}<span style="font-size:14px"><b>${esc(initials(p.name))}</b> · ${esc(w)}<br><small class="note">${esc(by(p) || "")}</small></span></div>`).join("") : '<p class="note" style="margin:0">Patient breakthroughs from every clinic show up here. Record scores to make them count!</p>'}</div>`;
}

/* ---------- clinical toolkit (tools.js) ---------- */
function vTools() { if (window.MPT) window.MPT.render($("main"), (title,sub,right)=>header(title==="Toolkit 🧰"?"Tools":title,sub,right)); else $("main").innerHTML = header("Toolkit 🧰", "Loading…"); }
function stopTimer() { window.MPT?.stop(); }
async function copyText(t) { try { await navigator.clipboard.writeText(t); toast("Copied ✅"); } catch { toast("Copy was blocked by the browser"); } }

/* ---------- speed: quick log, save & next, command palette ---------- */
function nextUnrecorded(exceptId) { const td = today(); return myClinicPatients().find(p => p.id !== exceptId && !S.sessions[sessKey(p.id, td)]); }
function copyLast(p) {
  const pv = prevSession(p.id, draft.date); if (!pv) return false;
  draft.acts = { ...(pv.acts || {}) }; draft.actNotes = pv.actNotes || ""; draft.duration = pv.duration || draft.duration;
  draft.exercises = (pv.exercises || []).map(x => ({ ...x, remarks: "", how: "", vs: "" })); draft.w = MPR.carry(pv.w); snap(); return true;
}
function quickLog(pid) {
  const p = S.patients[pid]; openSession(pid, today());
  if (draft && !draft._saved && ui.view === "session" && copyLast(p)) { drawSessionForm(p, sessTitle()); toast("⚡ Last session's plan copied — rate today's scores, then save"); buzz(20); }
}
let PAL = null, PALI = 0;
function palItems(q) {
  q = q.toLowerCase().trim(); const has2 = s => !q || s.toLowerCase().includes(q), out = [];
  const nav = [["🏠", "Daily Records", () => go("today")], ["📊", "Monthly Points", () => go("points")], ["👥", "Patients", () => go("patients")], ["📝", "Weekly reports", () => go("reports")], ["🧰", "Toolkit", () => { window.MPT?.reset(); go("tools"); }], ["📖", "Handbook", () => go("library", { libTab: "guide", topic: null })], ["🏋️", "Exercise library", () => go("library", { libTab: "ex" })], ["🎮", "Break zone", () => go("play")], ["➕", "New patient", () => openPatient(null)], ["🙈", HIDE ? "Show patient names" : "Hide patient names", () => { HIDE = !HIDE; store.set("mp.hide", HIDE); render(); }]];
  nav.splice(2, 0, ["📸", "My achievement photo", () => openAch()], ["🌱", "Jose’s Field Notes — today's story", () => go("growth", { sid: (gToday() || gLatest())?.d || null, gtab: "feed" })], ["📰", "Jose’s Field Notes feed", () => go("growth", { sid: null, gtab: "feed" })], ["🗺️", "Knowledge map — future of physio", () => go("growth", { sid: null, gtab: "map" })]);
  const n = nextUnrecorded(); if (n) nav.unshift(["⚡", `Record next: ${pname(n)}`, () => quickLog(n.id)]);
  const a = myAtt(); if (a && !a.out) nav.push(["👋", "Check out for today", checkOut]); else if (!a && ID && !ID.owner) nav.push(["✅", "Check in", () => openGate()]);
  nav.filter(x => has2(x[1])).forEach(x => out.push({ g: "Go", e: x[0], t: x[1], run: x[2] }));
  plist().filter(p => p.active !== false && has2(p.name + " " + (p.caseId || "") + " " + (p.diagnosis || ""))).slice(0, q ? 8 : 5).forEach(p => {
    const done = S.sessions[sessKey(p.id, today())];
    out.push({ g: "Patients", e: "🧑‍⚕️", t: pname(p), sub: `${FIELDS[p.field].name}${p.diagnosis ? " · " + p.diagnosis : ""}`, tag: done ? "✓ today" : "", run: () => go("patient", { pid: p.id }), alt: [["Record", () => done ? openSession(p.id, today()) : quickLog(p.id)], ["Report", () => openReport(p.id, monday(today()))]] });
  });
  if (q.length > 1) {
    (window.MPT?.list?.() || []).filter(([, t]) => has2(t)).slice(0, 5).forEach(([k, t, e]) => out.push({ g: "Tools", e: e || "🧰", t, run: () => { window.MPT.open(k); go("tools"); } }));
    LIB.filter(t => has2(t.t + "|" + t.k)).slice(0, 5).forEach(t => out.push({ g: "Handbook", e: "📖", t: t.t, sub: t.s, run: () => go("library", { libTab: "guide", topic: t.id }) }));
    EX.filter(x => has2(x.n)).slice(0, 3).forEach(x => out.push({ g: "Exercises", e: "🏋️", t: x.n, sub: `${x.c} · ${x.s}×${x.r}`, run: () => go("library", { libTab: "ex", libQ: x.n }) }));
  }
  return out;
}
function openPal() {
  if (!PAL) {
    PAL = document.createElement("div"); PAL.id = "pal"; PAL.hidden = true;
    PAL.innerHTML = `<div class="pal-box" role="dialog" aria-label="Quick search"><div class="pal-in"><span>⚡</span><input id="palQ" placeholder="Search patients, tools, guides, actions…" autocomplete="off"><kbd>Esc</kbd></div><div id="palL" class="pal-l"></div><div class="pal-f note"><span>↑↓ move</span><span>↵ open</span><span>⌘K / Ctrl K anywhere</span></div></div>`;
    document.body.append(PAL);
    PAL.onclick = e => { if (e.target === PAL) closePal(); const it = e.target.closest("[data-pi]"); if (!it) return; const item = PAL._items[+it.dataset.pi]; const alt = e.target.closest("[data-alt]"); closePal(); (alt ? item.alt[+alt.dataset.alt][1] : item.run)(); };
    $("palQ").oninput = () => { PALI = 0; drawPal(); };
    $("palQ").onkeydown = e => { const n = PAL._items.length; if (e.key === "ArrowDown") { PALI = (PALI + 1) % n; drawPal(); e.preventDefault(); } else if (e.key === "ArrowUp") { PALI = (PALI - 1 + n) % n; drawPal(); e.preventDefault(); } else if (e.key === "Enter" && n) { const it = PAL._items[PALI]; closePal(); (e.shiftKey && it.alt ? it.alt[0][1] : it.run)(); } else if (e.key === "Escape") closePal(); };
  }
  PAL.hidden = false; $("palQ").value = ""; PALI = 0; drawPal(); setTimeout(() => $("palQ").focus(), 20); buzz(10);
}
function closePal() { if (PAL) PAL.hidden = true; }
function drawPal() {
  const items = palItems($("palQ").value); PAL._items = items; let g = "";
  $("palL").innerHTML = items.length ? items.map((it, i) => { const head = it.g !== g ? `<div class="pal-g">${esc(it.g)}</div>` : ""; g = it.g; return `${head}<div class="pal-it${i === PALI ? " on" : ""}" data-pi="${i}"><span class="pal-e">${it.e}</span><span class="pal-t"><b>${esc(it.t)}</b>${it.sub ? `<small>${esc(it.sub)}</small>` : ""}</span>${it.tag ? `<span class="pill g">${esc(it.tag)}</span>` : ""}${(it.alt || []).map((a, j) => `<button class="btn sm ghost" data-alt="${j}">${a[0]}</button>`).join("")}</div>`; }).join("") : '<div class="empty">Nothing found. Try a patient name, a test like “Berg”, or a condition.</div>';
  $("palL").querySelector(".on")?.scrollIntoView({ block: "nearest" });
}
addEventListener("keydown", e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); PAL && !PAL.hidden ? closePal() : openPal(); } });
const fab = document.createElement("button"); fab.id = "fab"; fab.setAttribute("aria-label", "Quick search and actions"); fab.innerHTML = "<span>⚡</span>"; fab.onclick = openPal; document.body.append(fab);

/* ---------- Jose’s Field Notes feed: daily stories, a fresh drop every Friday, updated monthly ----------
   Content: learn-feed.json → { drops: {fridayDate: theme}, posts: [{ d: "YYYY-MM-DD", ... }], vision }.
   A post unlocks on the Friday on or before its date. Add next month's posts to the file; nothing else changes. */
const premiere = {
 d:"2026-12-24",rel:"2026-12-24",c:"#ffb932",c2:"#64e9ce",em:"☕",pillar:"Listening",kicker:"A fictional clinic story",
 stat:{n:"7",l:"steps"},title:"Seven steps to the kettle",boost:"Ask what waits at the other end of the walk.",
 zen:{q:"Seven steps. That’s how far it is to the kettle.",by:"Meera · a fictional character"},
 story:[
 "At 8:10 on Thursday morning, Meera handed her physio a scrap of paper. It said 7. He turned it over. Nothing on the back. “Is that your pain score?” She laughed. “That’s the trouble with you people. Every number has to hurt.”",
 "“Seven steps from my chair to the kettle,” she said. “My husband’s made the tea for three months. He puts the milk in first.” She lowered her voice. “I love that man. I cannot drink another cup.”",
 "The physio looked down at yesterday’s report. Walking distance had a number. Assistance had a tick. Somewhere between those tidy little boxes, he’d lost the whole kitchen.",
 "He drew a tiny kettle in the margin of his notebook. “What would you like me to write?” Meera thought for a moment. “I’d like to make him a cup. He’s tired too.”"
 ],
 learn:"One question changed the goal twice. First it was walking. Then it was making tea. Finally it was caring for someone she loved.",
 clinic:"Ask what the person hopes to do with a new skill. Record their words alongside the measurements.",
 future:"When another therapist opens the report, will they know what the seven steps mean?",
 src:[],quiz:{q:"What mattered most to Meera by the last page?",o:["Getting a better score","Making tea for her husband","Finishing seven repetitions"],a:1,why:"Her last line revealed who the cup was for."},
 dare:"Ask one person what they want to get back to doing. Capture the answer in their own words in the clinical record."
};
function learningMeter(){
 const pts = Math.min(40,growPts(me(),monday(today())));
 return `<div class="study"><div><strong>Learning this week · ${pts}/40</strong><progress value="${pts}" max="40"></progress></div><small>Finish +2 · Correct quiz +5 · Challenge +3 · Share a takeaway +5<br>${pts===40?"Weekly goal reached 🎉":(40-pts)+" points to goal"} · Games add up to 10 more</small></div>`;
}
function comic(x){
 const key = learningKey()+".page."+x.d;
 const frames=[...x.story,x.learn], last=frames.length-1;
 let page=Math.min(last,Math.max(0,Number(store.get(key,0))||0));
 const book=$("book");
 function draw(){
  const done=gMine().finished.some(a=>a.id===x.d);
  book.innerHTML=`<div class="scene" style="background-position:${page===0?0:page===last?100:50}% center"><b>${page===last?"The takeaway":"Scene "+(page+1)}</b></div>
   <div class="paper"><small>JOSE’S FIELD NOTES　 /　 ${page+1} OF ${frames.length}</small>
   <p>${esc(frames[page])}</p><progress value="${page+1}" max="${frames.length}"></progress>
   <div class="row"><button class="btn" id="backPage" ${page?"":"disabled"}>← Back</button>
   <button class="btn red" id="turnPage">${page<last?"Turn page →":done?"Quiz ↓":"Finish & quiz →"}</button></div></div>`;
  $("backPage").onclick=()=>turn(-1);
  $("turnPage").onclick=()=>{
   if(page<last)return turn(1);
   if(!done && gReleased(x)){
    gSave(m=>{m.finished.push({id:x.d,at:new Date().toISOString()});if(!m.read.includes(x.d))m.read.push(x.d)}).then(drawSide);
    $("meter").innerHTML=learningMeter();draw();
   }
   $("gQuiz").scrollIntoView({block:"center"});
  };
 }
 function turn(delta){page+=delta;store.set(key,page);draw();book.scrollIntoView({block:"nearest"});$("turnPage").focus({preventScroll:true});}
 draw();
}
let MOT = null;
const gFri = s => { const d = parse(s); d.setDate(d.getDate() - (d.getDay() + 2) % 7); return ymd(d); };
const motReady = fetch("learn-feed.json").then(r => r.json()).then(j => { if(!j.posts.some(p=>p.d===premiere.d)){j.posts.unshift(premiere); j.drops[premiere.d]={name:"Opening issue",em:"☕",theme:"The human story"}} (j.posts || []).forEach(p => { p.rel = p.rel || gFri(p.d); }); j.posts = (j.posts || []).sort((a, b) => a.d.localeCompare(b.d)); MOT = j; }).catch(() => {});
const gPosts = () => MOT?.posts || [];
const gPost = id => gPosts().find(x => x.d === id);
const gReleased = x => !!x && today() >= x.rel;
const gOwner = () => !!(OWNER || ID?.owner);
const gOpen = x => !!x && (gReleased(x) || gOwner());
const gToday = () => gPosts().find(x => x.d === today() && gReleased(x));
const gLatest = () => [...gPosts()].reverse().find(x => x.d <= today() && gReleased(x)) || null;
const gNextDrop = () => gPosts().map(x => x.rel).filter(r => r > today()).sort()[0] || null;
const gDrop = rel => ({ rel, name: "Friday drop", theme: "", about: "", c: "#39d0ff", c2: "#9b7bff", em: "🌱", ...(MOT?.drops?.[rel] || {}) });
const gInDrop = rel => gPosts().filter(x => x.rel === rel);
const wdS = s => parse(s).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
const wdName = s => parse(s).toLocaleDateString("en-IN", { weekday: "short" });
const gSrcLink = ([t, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>`;
const gExcerpt = x => { const t = x.story[0] || ""; const m = t.match(/^.{60,190}?[.!?](\s|$)/); return m ? m[0].trim() : t.slice(0, 180) + "…"; };
const learningKey=()=>"mp.learn."+(UID||"preview");
const gLocal = () => { const l = store.get(learningKey(), {}); return { finished:l.finished||[],quiz: l.quiz || {}, dares: l.dares || [], notes: l.notes || [], read: l.read || [] }; };
function gMine() {
  const l = gLocal(), d = UID && S.learn[UID]; if (!d) return l;
  const dares = [...(d.dares || []), ...l.dares].filter((x, i, a) => a.findIndex(y => y.id === x.id) === i);
  const notes = [...(d.notes || []), ...l.notes].filter((x, i, a) => a.findIndex(y => y.at === x.at) === i).sort((a, b) => (a.at || "").localeCompare(b.at || ""));
  return { finished:[...(d.finished||[]),...l.finished].filter((z,i,arr)=>arr.findIndex(t=>t.id===z.id)===i),quiz: { ...l.quiz, ...(d.quiz || {}) }, dares, notes, read: l.read };
}
async function gSave(mut) {
  const m = gMine(); mut(m); store.set(learningKey(), m);
  if (!db || !UID || !me()) return;
  const doc = { uid: UID, name: me(), clinic: ID?.clinic || "", finished:m.finished,quiz: m.quiz, dares: m.dares.slice(-120), notes: m.notes.slice(-80), at: new Date().toISOString() };
  try { await db.doc("learn/" + UID).set(doc); S.learn[UID] = doc; } catch { /* kept on this device */ }
}
const inWeek = (at, mon) => { if(!at)return false; const d = ymd(new Date(at)); return d >= mon && d <= addDays(mon, 6); };
function growPts(name, mon) {
  const n = (name || "").toLowerCase();
  let docs = Object.values(S.learn).filter(x => (x.name || "").toLowerCase() === n);
  if(n===(me()||"").toLowerCase()) docs=[gMine()];
  const count=xs=>new Set((xs||[]).filter(z=>inWeek(z.at,mon)).map(z=>z.id)).size;
  return docs.reduce((sum,v)=>sum+2*count(v.finished)+3*count(v.dares)+5*count(v.notes)+5*Object.values(v.quiz||{}).filter(q=>q.ok&&inWeek(q.at,mon)).length,0);
}
function teamNotes(id) {
  const all = Object.values(S.learn).flatMap(d => (d.notes || []).map(z => ({ ...z, name: d.name, uid: d.uid })));
  if (!all.some(z => z.uid === UID)) gLocal().notes.forEach(z => all.push({ ...z, name: me() || "You", uid: UID }));
  return all.filter(z => id == null || z.id === id).sort((a, b) => (b.at || "").localeCompare(a.at || ""));
}





const gTicks = (m, id) => `${m.read.includes(id) ? "📖" : ""}${m.quiz[id]?.ok ? "✅" : m.quiz[id] ? "☑️" : ""}${m.dares.some(z => z.id === id) ? "🎯" : ""}`;

function growthCard() {
  if (!MOT || !gPosts().length) return "";
  const t = today(), first = gPosts()[0], x = gToday() || gLatest(), m = gMine(), nd = gNextDrop();
  if (!x) {
    const n = Math.round((parse(first.rel) - parse(t)) / 864e5);
    return `<div class="card gcard rise" style="--c:#ff3b47;--c2:#39d0ff"><div class="g-tease"><img src="growth-map.jpg" alt="The physiotherapist growth map: treatment, innovation, teaching, research, content creation, business, leadership, networking and global impact" loading="lazy" data-zoom="growth-map.jpg"><div><span class="pill a">Jose’s Field Notes · starts ${n === 1 ? "tomorrow" : esc(wdS(first.rel))}</span><h2 style="font-size:clamp(20px,2.6vw,26px);margin:10px 0 6px">Knowledge to gain and share, every day</h2><p class="note" style="margin:0 0 12px">A real story from around the world each day, a Zen teaching, a lesson to try in your next session and a quick quiz. A fresh drop of stories lands every Friday.</p><div class="row"><button class="btn red" data-gv="map">Explore the knowledge map →</button>${gOwner() ? '<button class="btn ghost" data-gv="feed">Preview what\'s coming</button>' : ""}</div></div></div></div>`;
  }
  const isToday = x.d === t, drop = gDrop(x.rel), wk = gInDrop(x.rel), friday = isToday && x.d === x.rel;
  const qd = m.quiz[x.d], dd = m.dares.some(z => z.id === x.d);
  return `<div class="card gcard rise" style="--c:${x.c};--c2:${x.c2}">
    <div class="ch"><h3>Jose’s Field Notes · ${isToday ? "Today" : "Latest"}</h3><span class="pill ${friday ? "a" : "n"}">${friday ? "✨ New issue · " : ""}${drop.em} ${esc(drop.name)}${drop.theme ? " · " + esc(drop.theme) : ""}</span></div>
    <button class="g-hero" data-gs="${x.d}"><span class="g-txt"><small>FIELD NOTES　 /　 BY JOSE</small><small>${esc(x.pillar)} · ${esc(x.kicker)}</small><b>${esc(x.title)}</b><i>“${esc(x.zen.q)}” — ${esc(x.zen.by)}</i></span></button>${learningMeter()}
    <div class="g-strip" aria-label="This Friday's drop">${wk.map(d => `<button class="g-chip${d.d === x.d ? " on" : ""}${m.read.includes(d.d) ? " done" : ""}" data-gs="${d.d}" style="--c:${d.c}" title="${esc(d.title)}"><span>${d.em}</span><b>${esc(wdName(d.d))}</b><small>${esc(short(d.d))}</small></button>`).join("")}</div>
    <div class="row" style="margin-top:8px"><span class="pill ${m.read.includes(x.d) ? "g" : ""}">${m.read.includes(x.d) ? "✓ Read" : "📖 Read"}</span><span class="pill ${qd ? (qd.ok ? "g" : "a") : ""}">${qd ? (qd.ok ? "✓ Quiz +5" : "Quiz done") : "❔ Quiz"}</span><span class="pill ${dd ? "g" : ""}">${dd ? "✓ Challenge +3" : "🎯 Challenge"}</span>${!isToday ? `<span class="pill a">${nd ? "🔒 Next drop " + esc(wdS(nd)) : "✨ New stories coming soon"}</span>` : ""}<button class="btn sm ghost" data-gv="feed" style="margin-left:auto">📰 Open the feed</button></div></div>`;
}
function bindGrowth(root = $("main")) {
  root.querySelectorAll("[data-gs]").forEach(b => b.onclick = () => go("growth", { sid: b.dataset.gs, gtab: "feed" }));
  root.querySelectorAll("[data-gv]").forEach(b => b.onclick = () => go("growth", { sid: null, gtab: b.dataset.gv }));
  root.querySelectorAll("[data-zoom]").forEach(im => im.onclick = () => zoomImg(im.dataset.zoom, im.alt));
}
function zoomImg(src, alt) {
  let z = $("gZoom"); if (!z) { z = document.createElement("div"); z.id = "gZoom"; z.setAttribute("role", "dialog"); z.setAttribute("aria-label", "Image"); document.body.append(z); z.onclick = () => { z.hidden = true; }; }
  z.innerHTML = `<img src="${esc(src)}" alt="${esc(alt || "")}"><button class="btn sm" aria-label="Close">✕ Close</button>`; z.hidden = false;
}

function vGrowth() {
  if (!MOT) { $("main").innerHTML = header("Jose’s Field Notes", "Loading…"); return; }
  if (ui.sid) return gRead(gPost(ui.sid));
  const tab = ui.gtab === "map" ? "map" : "feed", m = gMine();
  const fact=factOfDay();
  $("main").innerHTML = `<section class="learnPage"><div class="titlebar"><h1>Learning</h1><button class="btn" id="reBoost">Daily boost</button></div>
  <div class="pair"><button data-open="library">📖 Handbook</button><button data-open="play">🎮 Break zone</button></div>
  <div class="gtabs" role="tablist"><button role="tab" aria-selected="${tab==="feed"}" data-gt="feed">Field Notes</button><button role="tab" aria-selected="${tab==="map"}" data-gt="map">Knowledge map</button></div>
  ${tab==="map"?gMapHTML():growthCard()+gFeedHTML()}
      ${fact ? `<div class="card fact rise" style="animation-delay:.16s"><div class="ch"><h3>🧠 Fact of the day</h3><span class="pill n">Learn Anywhere</span></div><b>${esc(fact.t)}</b><p style="margin:8px 0 10px;font-size:14.5px">${esc(fact.simple.split(/(?<=\.)\s/).slice(0, 2).join(" "))}</p><button class="btn sm cy" data-topic="${esc(fact.id)}">Read the guide →</button></div>` : ""}
    <div class="card feed rise" style="animation-delay:.2s"><div class="ch"><h3>📣 Jose's feed</h3></div>
      <div id="composer" hidden><select id="fKind" style="margin-bottom:8px"><option value="boost">⚡ Daily boost (pops up for the team)</option><option value="news">📣 Clinic news</option><option value="tip">💡 Clinical tip</option></select><textarea id="fText" placeholder="Say something to the team…"></textarea><div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn sm" id="fCancel">Cancel</button><button class="btn sm red" id="fSend">Share with team</button></div></div>
      <div id="feedL">${feedHTML()}</div></div>
</section>`;
  $("reBoost").onclick=()=>showBoost(true);
  bindGuide();bindFeed();
  document.querySelectorAll("[data-gt]").forEach(b => b.onclick = () => go("growth", { gtab: b.dataset.gt, sid: null }));
  bindGrowth();
}
function gItem(x, m) {
  const isT = x.d === today();
  return `<button class="g-item${isT ? " now" : ""}" data-gs="${x.d}" style="--c:${x.c};--c2:${x.c2}"><span class="g-ic">${x.em}</span><span class="g-body"><small class="note">${isT ? '<b class="g-now">TODAY</b> · ' : ""}${esc(wdS(x.d))} · ${esc(x.pillar)}${!gReleased(x) ? " · preview" : ""}</small><b>${esc(x.title)}</b><i>“${esc(x.zen.q)}”</i><span class="g-ex">${esc(gExcerpt(x))}</span></span><span class="g-side"><span class="g-ticks">${gTicks(m, x.d)}</span><span class="g-go">Read →</span></span></button>`;
}
function gFeedHTML() {
  const t = today(), m = gMine(), rels = [...new Set(gPosts().map(x => x.rel))].sort().reverse();
  const nd = gNextDrop(), out = [];
  if (nd) {
    const dr = gDrop(nd);
    if (gOwner()) rels.filter(r => r > t).sort().forEach(r => { const d2 = gDrop(r); out.push(`<section class="g-week" style="--c:${d2.c};--c2:${d2.c2}"><div class="ch" style="margin:0"><div><h2>${d2.em} ${esc(d2.name)}${d2.theme ? " · " + esc(d2.theme) : ""}</h2><p class="note" style="margin:4px 0 0">${esc(d2.about)}</p></div><span class="pill">👀 Preview · drops ${esc(wdS(r))}</span></div><div class="g-items">${gInDrop(r).map(x => gItem(x, m)).join("")}</div></section>`); });
    else out.push(`<div class="g-next" style="--c:${dr.c};--c2:${dr.c2}"><span>🔒</span><div><b>Next drop · ${esc(wdS(nd))}</b><small>${esc(dr.name)}${dr.theme ? " — " + esc(dr.theme) : ""}</small></div></div>`);
  } else if (gPosts().length && t >= gPosts()[0].rel) out.push(`<div class="g-next" style="--c:#2fe39a;--c2:#39d0ff"><span>✨</span><div><b>You're all caught up</b><small>New stories are added every month and drop on Fridays.</small></div></div>`);
  rels.filter(r => r <= t).forEach(r => {
    const d2 = gDrop(r);
    out.push(`<section class="g-week" style="--c:${d2.c};--c2:${d2.c2}"><div class="ch" style="margin:0"><div><h2>${d2.em} ${esc(d2.name)}${d2.theme ? " · " + esc(d2.theme) : ""}</h2><p class="note" style="margin:4px 0 0">${esc(d2.about)}</p></div><span class="pill g">Dropped ${esc(wdS(r))}</span></div><div class="g-items">${gInDrop(r).map(x => gItem(x, m)).join("")}</div></section>`);
  });
  if (!rels.some(r => r <= t) && !gOwner()) out.push(`<div class="card"><p style="margin:0">The first stories drop on ${esc(wdS(gPosts()[0]?.rel || t))}. Meanwhile, explore the knowledge map.</p><button class="btn red" data-gv="map" style="margin-top:10px">🗺️ Knowledge map →</button></div>`);
  return out.join("");
}
function gMapHTML() {
  const V = MOT.vision, src = k => MOT.sources[k];
  return `<div class="gm-hero card"><div><img src="growth-map.jpg" alt="The physiotherapist growth map" data-zoom="growth-map.jpg" loading="lazy"><p class="note" style="margin:6px 0 0">Tap to enlarge</p></div><div>
      <span class="pill a">Our core idea</span><h2 style="font-size:clamp(20px,2.6vw,26px);margin:10px 0 4px">The physiotherapist at the centre</h2>
      <div class="motion">${V.motion.letters.map(([l, w]) => `<span><b>${esc(l)}</b><small>${esc(w)}</small></span>`).join("")}</div>
      <p style="margin:0 0 10px">${esc(V.motion.line)}</p>
      <div class="gm-path">${V.levels.map(([e, t, d], i) => `<div><span>${e}</span><b>${esc(t)}</b><small>${esc(d)}</small>${i < 3 ? '<i aria-hidden="true">→</i>' : ""}</div>`).join("")}</div></div></div>
    <h2 class="gm-h">🔮 Seven signals for physiotherapy's next decade</h2><p class="note" style="margin:-4px 0 10px">Our reading of published data — trends to prepare for, not certainties.</p>
    <div class="gm-grid">${V.signals.map(([e, t, fact, mean, k], i) => `<div class="gm-c" style="--c:${["#ff3b47", "#ff8a3d", "#ffd400", "#2fe39a", "#39d0ff", "#9b7bff", "#ff4fd8"][i % 7]}"><span class="gm-n">${i + 1}</span><span style="font-size:28px">${e}</span><b>${esc(t)}</b><p>${esc(fact)}</p><p class="gm-m">➜ ${esc(mean)}</p><small>${src(k) ? gSrcLink(src(k)) : ""}</small></div>`).join("")}</div>
    <h2 class="gm-h">🧭 Skills that will make a physio stand out</h2>
    <div class="gm-grid sk">${V.skills.map(([e, t, d]) => `<div class="gm-c"><span style="font-size:26px">${e}</span><b>${esc(t)}</b><p>${esc(d)}</p></div>`).join("")}</div>
    <h2 class="gm-h">🌱 Grow in every pillar — learn it, do it, share it</h2>
    <div class="gm-grid">${V.pillars.map(([k, e, t, tag, learn, doIt, share]) => `<div class="gm-c pl"><span style="font-size:26px">${e}</span><b>${esc(t)}</b><small class="note">${esc(tag)}</small><p><b class="k">Learn</b> ${esc(learn)}</p><p><b class="k">Do</b> ${esc(doIt)}</p><p><b class="k">Share</b> ${esc(share)}</p></div>`).join("")}</div>
    <div class="row" style="margin-top:16px"><button class="btn red" data-gv="feed">📰 Open the feed →</button></div>`;
}

let gSpeak = null;
function gRead(x) {
  if (!x) { ui.sid = null; return vGrowth(); }
  if (!gOpen(x)) {
    $("main").innerHTML = header("🔒 Coming soon", `This story drops on ${esc(wdS(x.rel))}`) + `<div class="card"><p style="margin:0 0 12px">A fresh drop of stories lands every Friday. Come back then!</p><button class="btn red" data-gv="feed">← Back to the feed</button></div>`;
    return bindGrowth();
  }

  const m = gMine(), drop = gDrop(x.rel), q = m.quiz[x.d], dn = m.dares.some(z => z.id === x.d), notes = teamNotes(x.d);
  const open = gPosts().filter(gOpen), i = open.findIndex(y => y.d === x.d), prev = open[i - 1], next = open[i + 1], nd = gNextDrop();
  $("main").innerHTML = `<div class="g-read" style="--c:${x.c};--c2:${x.c2}">
    <div class="row" style="justify-content:space-between"><button class="btn sm ghost" data-gv="feed">← Feed</button><div class="row"><span class="note">${x.d === today() ? "Today · " : ""}${esc(wdS(x.d))}</span>${!gReleased(x) ? '<span class="pill">Preview</span>' : ""}<button class="btn sm ghost" id="gListen" ${"speechSynthesis" in window ? "" : "hidden"}>🔊 Listen</button><button class="btn sm ghost" id="gCopy">📋 Copy as post</button></div></div>
    <header class="g-head"><span class="g-em big">${x.em}</span><div><div class="row"><span class="pill">${drop.em} ${esc(drop.name)}</span><span class="pill n">${esc(x.pillar)}</span></div><h1>${esc(x.title)}</h1><p class="note" style="margin:0;font-size:15px">${esc(x.kicker)}</p></div><div class="g-stat"><b>${esc(x.stat.n)}</b><small>${esc(x.stat.l)}</small></div></header>
    <div id="meter">${learningMeter()}</div>
    <div class="g-grid"><div>
      <article id="book" aria-live="polite"></article>

      <section class="g-box t"><h3>🩺 Try it in your next session</h3><p>${esc(x.clinic)}</p></section>
      ${x.future ? `<section class="g-box f"><h3>🔮 Where physio is heading</h3><p>${esc(x.future)}</p></section>` : ""}
      ${x.share ? `<section class="g-box s"><h3>📣 Share it today</h3><p>${esc(x.share)}</p></section>` : ""}
      <section class="g-box src"><h3>${x.src.length?"🔗 Sources":"Original fiction · No patient data"}</h3><ul>${x.src.map(s => `<li>${gSrcLink(s)}</li>`).join("")}</ul><p ${x.src.length?"":"hidden"} class="note" style="margin:6px 0 0">Stories are summarised in our own words from these sources. Zen lines are traditional teachings.</p></section>
    </div><div>
      <div class="g-box q" id="gQuiz"><h3>❔ Quick check</h3><p style="font-weight:700">${esc(x.quiz.q)}</p>${x.quiz.o.map((o, k) => `<button class="qopt${q ? (k === x.quiz.a ? " ok" : k === q.pick ? " no" : "") : ""}" data-qo="${k}"${q ? " disabled" : ""}>${esc(o)}</button>`).join("")}${q ? `<div class="flag" style="background:${q.ok ? "var(--grn2)" : "var(--amb2)"};color:var(--ink);border-color:var(--line)">${q.ok ? "✅ Correct! +5 learning points." : "Good try — now you know."} ${esc(x.quiz.why)}</div>` : '<p class="note" style="margin:8px 0 0">One try. A right answer adds 5 learning points.</p>'}</div>
      <div class="g-box d"><h3>🎯 Today's challenge</h3><p>${esc(x.dare)}</p><button class="btn ${dn ? "" : "red"}" id="gDare" ${dn ? "disabled" : ""} style="width:100%">${dn ? "✓ Done — +3 learning points" : "I did it ✓"}</button></div>
      <div class="g-box n"><h3>💡 Share your takeaway</h3><label class="note" for="gNote">What did you learn or try? Keep it general — no patient names or details.</label><textarea id="gNote" maxlength="280" placeholder="e.g. Teach-back showed me my patient had the wrong idea about her home exercise…"></textarea><button class="btn cy" id="gNoteB" style="width:100%;margin-top:8px">Share with the team · +5</button></div>
      <div class="g-box"><h3>👥 What the team learned</h3>${notes.length ? notes.slice(0, 12).map(z => `<div class="g-note"><p>${esc(z.text)}</p><small class="note">${esc(z.name || "A teammate")} · ${esc(short((z.at || "").slice(0, 10)))}</small></div>`).join("") : '<p class="note" style="margin:0">No takeaways yet — be the first to share one.</p>'}</div>
      <div class="g-box ach"><h3>📸 Show your growth</h3><p>Make a photo of your learning achievements, with your clinic logo, ready for Instagram, WhatsApp status or LinkedIn.</p><button class="btn red" data-ach style="width:100%">Create my achievement photo</button></div>
    </div></div>
    <div class="g-nav">${prev ? `<button class="btn ghost" data-gs="${prev.d}">← ${esc(prev.title)}</button>` : "<span></span>"}${next ? `<button class="btn red" data-gs="${next.d}">${esc(next.title)} →</button>` : nd ? `<span class="pill a">🔒 Next drop ${esc(wdS(nd))}</span>` : `<button class="btn red" data-gv="map">✨ All caught up · Knowledge map →</button>`}</div></div>`;
  bindGrowth();
  comic(x); if(!gReleased(x))document.querySelectorAll("#gQuiz button,#gDare,#gNoteB").forEach(b=>b.disabled=true);
  $("gQuiz").onclick = e => {
    const b = e.target.closest("[data-qo]"); if (!b || gMine().quiz[x.d]) return;
    const pick = +b.dataset.qo, ok = pick === x.quiz.a;
    gSave(m2 => { m2.quiz[x.d] = { pick, ok, at: new Date().toISOString() }; }).then(() => drawSide());
    if (ok) { buzz(25); window.VIBE?.confetti(40); } else buzz([60, 40, 60]);
    setTimeout(() => { if(ui.view==="growth" && ui.sid===x.d) {gRead(x);$("gQuiz").scrollIntoView({block:"nearest"})} }, 0);
  };
  $("gDare").onclick = () => { if(gMine().dares.some(z=>z.id===x.d))return;gSave(m2 => { m2.dares.push({ id: x.d, at: new Date().toISOString() }); }).then(() => drawSide()); buzz(25); window.VIBE?.confetti(60); toast("Challenge done 🎯 +3 learning points"); setTimeout(() => gRead(x), 0); };
  $("gNoteB").onclick = () => {
    const t = $("gNote").value.trim(); if (t.length < 8) return toast("Write a little more — one clear sentence is perfect");
    gSave(m2 => { m2.notes.push({ id: x.d, text: t, at: new Date().toISOString() }); }).then(() => { drawSide(); if (ui.view === "growth" && ui.sid === x.d) gRead(x); });
    toast("Shared with the team 💡 +5 learning points"); window.VIBE?.confetti(40);
  };
  $("gCopy").onclick = async () => {
    const src0 = x.src?.[0];
    const txt = `🌱 ${x.title}\n\n“${x.zen.q}” — ${x.zen.by}\n\n${x.story[0]}\n\n🧠 ${x.learn}\n\n🩺 Try it: ${x.clinic}${src0 ? `\n\nSource: ${src0[0]} — ${src0[1]}` : ""}\n#LearnAndShare #Physiotherapy`;
    try { await navigator.clipboard.writeText(txt); toast("Copied — ready to share 📋"); } catch { toast("Copy was blocked on this device"); }
  };









  if ($("gListen")) $("gListen").onclick = () => {
    try {
      if (speechSynthesis.speaking) { speechSynthesis.cancel(); $("gListen").textContent = "🔊 Listen"; return; }
      gSpeak = new SpeechSynthesisUtterance([x.title, x.zen.q + ". " + x.zen.by, ...x.story, "The lesson. " + x.learn, "Try it. " + x.clinic].join(". \n"));
      gSpeak.lang = "en-IN"; gSpeak.onend = () => { if ($("gListen")) $("gListen").textContent = "🔊 Listen"; };
      speechSynthesis.speak(gSpeak); $("gListen").textContent = "⏹ Stop";
    } catch { toast("Listening isn't available on this device"); }
  };
}

/* ---------- achievement photo: a shareable image of my learning, with the clinic logo (no patient data) ---------- */
const loadImg = src => new Promise(r => { if (!src) return r(null); const im = new Image(); im.onload = () => r(im); im.onerror = () => r(null); im.src = src; });
function achStats() {
  const mon = monday(today()), m = gMine(), wk = z => inWeek(z?.at, mon), fin = m.finished || [];
  const sc = scoreOf(me()), lv = Math.min(LEVELS.length - 1, Math.floor(sc.total / 150));
  return {
    name: me() || "MotionPlus physio", clinic: ID?.clinic || ID?.clinics?.[0] || "", mon,
    pts: Math.min(40, growPts(me(), mon)), stories: fin.filter(wk).length, storiesAll: fin.length,
    quiz: Object.values(m.quiz || {}).filter(q => q.ok && wk(q)).length, dares: (m.dares || []).filter(wk).length,
    notes: (m.notes || []).filter(wk).length, streak: streak(), level: LEVELS[lv],
    post: gPosts().filter(x => fin.some(f => f.id === x.d)).pop() || gToday() || gLatest()
  };
}
function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function fitFont(c, text, maxW, size, weight, fam) { let s = size; do { c.font = `${weight} ${s}px ${fam}`; s -= 2; } while (c.measureText(text).width > maxW && s > 18); return s + 2; }
function wrapText(c, text, x, y, maxW, lh, maxLines) {
  const words = String(text || "").split(/\s+/); let line = "", n = 0;
  for (let i = 0; i < words.length; i++) {
    const t = line ? line + " " + words[i] : words[i];
    if (c.measureText(t).width > maxW && line) { if (++n >= maxLines) { c.fillText(line.replace(/[,.;:]?$/, "…"), x, y); return y + lh; } c.fillText(line, x, y); y += lh; line = words[i]; } else line = t;
  }
  if (line) { c.fillText(line, x, y); y += lh; } return y;
}
async function drawAch(fmt) {
  const S2 = achStats(), story = fmt === "story", W = 1080, H = story ? 1920 : 1350, F = "Sora, Inter, 'Segoe UI', system-ui, sans-serif", F2 = "Inter, 'Segoe UI', system-ui, sans-serif";
  try { await Promise.race([Promise.all([document.fonts?.load?.(`800 60px Sora`), document.fonts?.load?.(`600 30px Inter`)]), new Promise(r => setTimeout(r, 1200))]); } catch {}
  const [logo, clogo] = await Promise.all([loadImg("logo.jpg"), loadImg(CLINIC_LOGO[S2.clinic])]);
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const c = cv.getContext("2d");
  const POP = "#b29afe", HOT = "#c6fa69", SUN = "#ffab82", PINK = "#ff8fc8", TEAL = "#7ef6dc", YEL = "#ffda68", INK = "#ffffff", MUTE = "#c9c3df", DARK = "#19132b";
  /* background: deep night with colour blooms and confetti */
  c.fillStyle = "#100f1a"; c.fillRect(0, 0, W, H);
  [[W * .85, H * .12, 560, POP, .55], [W * .1, H * .78, 560, HOT, .28], [W * .95, H * .85, 480, PINK, .32], [W * .15, H * .22, 420, SUN, .22]].forEach(([x, y, r, col, a]) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col + Math.round(a * 255).toString(16).padStart(2, "0")); g.addColorStop(1, col + "00"); c.fillStyle = g; c.fillRect(0, 0, W, H);
  });
  let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  for (let i = 0; i < 26; i++) { c.save(); c.translate(rnd() * W, rnd() * H); c.rotate(rnd() * Math.PI); c.globalAlpha = .55; c.fillStyle = [POP, HOT, SUN, PINK, TEAL, YEL][i % 6]; rr(c, -9, -4, 18 + rnd() * 16, 8, 4); c.fill(); c.restore(); }
  const g = story ? 1.32 : 1, M = 60; let y = story ? 110 : 60;
  /* logo band */
  c.fillStyle = "#ffffff"; rr(c, M, y, W - 2 * M, 150, 36); c.fill();
  let lx = M + 32; const drawLogo = (im, h) => { if (!im) return; const w = im.width / im.height * h; c.drawImage(im, lx, y + (150 - h) / 2, w, h); lx += w + 22; };
  drawLogo(logo, 112);
  if (clogo) { c.fillStyle = "#d9d4e8"; c.fillRect(lx - 6, y + 30, 3, 90); lx += 18; drawLogo(clogo, 96); }
  c.fillStyle = DARK; c.textAlign = "right"; c.font = `800 30px ${F}`; c.fillText("WEEKLY GROWTH", W - M - 34, y + 66);
  c.font = `500 24px ${F2}`; c.fillStyle = "#5b5375"; c.fillText("Week of " + parse(S2.mon).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }), W - M - 34, y + 104);
  c.textAlign = "left"; y += 150 + 46 * g;
  /* chip + name */
  c.font = `800 24px ${F2}`; const chip = "JOSE'S FIELD NOTES  ·  LEARN & SHARE"; const cw = c.measureText(chip).width + 44;
  c.fillStyle = HOT; rr(c, M, y, cw, 50, 25); c.fill(); c.fillStyle = DARK; c.fillText(chip, M + 22, y + 34); y += 50 + (story ? 120 : 104);
  c.fillStyle = INK; fitFont(c, S2.name, W - 2 * M, 96, 800, F); c.fillText(S2.name, M, y); y += 26 + 20 * g;
  c.font = `500 32px ${F2}`; c.fillStyle = MUTE; y = wrapText(c, S2.clinic || "MotionPlus Physio", M, y + 20, W - 2 * M, 40, 2); y += 22 * g;
  /* points panel with ring */
  const ph = story ? 330 : 260; c.fillStyle = "#1e1c30"; rr(c, M, y, W - 2 * M, ph, 40); c.fill(); c.strokeStyle = "#3c3758"; c.lineWidth = 2; c.stroke();
  const cx = M + 40 + 115, cy = y + ph / 2, R = 108; c.lineWidth = 26; c.lineCap = "round";
  c.strokeStyle = "#332f4d"; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.stroke();
  const gr = c.createLinearGradient(cx - R, cy - R, cx + R, cy + R); gr.addColorStop(0, POP); gr.addColorStop(.5, PINK); gr.addColorStop(1, HOT);
  c.strokeStyle = gr; c.beginPath(); c.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(.02, S2.pts / 40)); c.stroke();
  c.textAlign = "center"; c.fillStyle = INK; c.font = `800 76px ${F}`; c.fillText(String(S2.pts), cx, cy + 16); c.font = `600 24px ${F2}`; c.fillStyle = MUTE; c.fillText("of 40", cx, cy + 52); c.textAlign = "left";
  const tx = cx + R + 60; c.fillStyle = INK; c.font = `800 40px ${F}`; c.fillText("learning points", tx, cy - 52); c.fillText("this week", tx, cy - 6);
  c.font = `600 28px ${F2}`; c.fillStyle = YEL; c.fillText(`Level: ${S2.level}`, tx, cy + 44); c.fillStyle = SUN; c.fillText(`${S2.streak}-day streak  ·  ${S2.storiesAll} ${S2.storiesAll === 1 ? "story" : "stories"} so far`, tx, cy + 86);
  y += ph + 30 * g;
  /* stat tiles */
  const tiles = [[S2.stories, S2.stories === 1 ? "story finished" : "stories finished", POP], [S2.quiz, S2.quiz === 1 ? "quiz right" : "quizzes right", HOT], [S2.dares, S2.dares === 1 ? "challenge done" : "challenges done", SUN], [S2.notes, S2.notes === 1 ? "learning shared" : "learnings shared", TEAL]];
  const tw = (W - 2 * M - 24) / 2, th = story ? 190 : 130;
  tiles.forEach(([n, l, col], i) => {
    const x = M + (i % 2) * (tw + 24), yy = y + Math.floor(i / 2) * (th + 24);
    c.fillStyle = col + "26"; rr(c, x, yy, tw, th, 32); c.fill(); c.strokeStyle = col + "88"; c.lineWidth = 2; c.stroke();
    c.fillStyle = col; c.font = `800 ${story ? 84 : 70}px ${F}`; c.fillText(String(n), x + 32, yy + th / 2 + 10); c.fillStyle = INK; c.font = `600 28px ${F2}`; c.fillText(l, x + 32, yy + th / 2 + (story ? 62 : 50));
  });
  y += th * 2 + 24 + 34 * g;
  /* lesson card */
  const p = S2.post; const lh = story ? 300 : H - y - 96;
  if (p && lh > 90) {
    c.fillStyle = "#ffffff12"; rr(c, M, y, W - 2 * M, lh, 32); c.fill();
    c.fillStyle = YEL; c.font = `800 22px ${F2}`; c.fillText("THIS WEEK'S LESSON", M + 32, y + 46);
    c.fillStyle = INK; c.font = `700 ${story ? 40 : 34}px ${F}`; let yy = wrapText(c, p.title, M + 32, y + (story ? 102 : 92), W - 2 * M - 64, story ? 50 : 42, story ? 2 : 1);
    if (story && p.zen?.q) { c.fillStyle = MUTE; c.font = `italic 500 30px ${F2}`; wrapText(c, "“" + p.zen.q + "”", M + 32, yy + 18, W - 2 * M - 64, 42, 3); }
  }
  /* footer */
  c.textAlign = "center"; c.fillStyle = MUTE; c.font = `600 24px ${F2}`; c.fillText("#LearnAndShare  #Physiotherapy  #MotionPlusPhysio", W / 2, H - (story ? 70 : 40));
  return cv;
}
const achCaption = () => { const s = achStats(); return `This week on Learn & Share: ${s.stories} ${s.stories === 1 ? "story" : "stories"} finished, ${s.quiz} ${s.quiz === 1 ? "quiz" : "quizzes"} right and ${s.notes} ${s.notes === 1 ? "learning" : "learnings"} shared with my team 🌱 ${s.clinic ? "@ " + s.clinic.split(",")[0] + " " : ""}#LearnAndShare #Physiotherapy #MotionPlusPhysio`; };
function openAch() {
  let d = $("achDlg"); if (!d) { d = document.createElement("dialog"); d.id = "achDlg"; document.body.append(d); }
  d.innerHTML = `<div class="ach-b"><div class="ch"><h2>📸 Share your growth</h2><button class="btn ghost sm" id="achX" aria-label="Close">✕</button></div>
    <div class="gtabs" role="tablist"><button role="tab" aria-selected="true" data-af="post">Post · 4:5</button><button role="tab" aria-selected="false" data-af="story">Story · 9:16</button></div>
    <div class="ach-prev"><img id="achImg" alt="Preview of your achievement photo"><span id="achWait" class="note">Designing your photo…</span></div>
    <p class="note" style="margin:8px 0 10px">Shows only your learning achievements and your clinic logo — no patient details.</p>
    <div class="row"><button class="btn red" id="achSave">⬇ Download photo</button><button class="btn cy" id="achShare" ${navigator.share ? "" : "hidden"}>Share…</button><button class="btn ghost" id="achCap">📋 Copy caption</button></div></div>`;
  d.showModal(); buzz(15);
  let fmt = "post", blob = null;
  const draw = async () => { $("achWait").hidden = false; const cv = await drawAch(fmt); $("achImg").src = cv.toDataURL("image/png"); blob = await new Promise(r => cv.toBlob(r, "image/png")); $("achWait").hidden = true; };
  const fname = () => `MotionPlus-growth-${fmt}-${today()}.png`;
  d.querySelectorAll("[data-af]").forEach(b => b.onclick = () => { fmt = b.dataset.af; d.querySelectorAll("[data-af]").forEach(x => x.setAttribute("aria-selected", x === b)); draw(); });
  $("achX").onclick = () => d.close();
  $("achSave").onclick = async () => { if (!blob) return; try { if (dl) await dl.save({ filename: fname(), data: blob }); else { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = fname(); a.click(); } toast("Photo saved 📸"); window.VIBE?.confetti(50); } catch (e) { toast(e?.code === "declined" ? "Download cancelled" : "Couldn't save the photo"); } };
  $("achShare").onclick = async () => { if (!blob) return; const file = new File([blob], fname(), { type: "image/png" }); try { if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text: achCaption() }); else toast("Sharing isn't available here — download the photo, then post it"); } catch (e) { if (e?.name !== "AbortError") toast("Sharing didn't work — download the photo instead"); } };
  $("achCap").onclick = async () => { try { await navigator.clipboard.writeText(achCaption()); toast("Caption copied 📋"); } catch { toast("Copy was blocked on this device"); } };
  draw();
}
document.addEventListener("click", e => { if (e.target.closest?.("[data-ach]")) { e.preventDefault(); openAch(); } });

/* ---------- keep unsaved work across a reload ---------- */
function snap() { hot?.snapshot?.(() => ({ ui, draft, wdraft })); }
function boot(d) { clinicOpts(); if (d?.ui) { ui = { ...ui, ...d.ui }; draft = d.draft || null; wdraft = d.wdraft || null; } else { const h = location.hash.slice(1); if (TOP.includes(h)) ui.view = h; } render(); }
hot?.ready ? hot.ready(boot) : boot(hot?.data ?? {});

/* ---------- data ---------- */
const editingNow = () => (ui.view === "session" || ui.view === "report") && document.activeElement && document.activeElement.closest("#main") && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
let rt = null;
function rerender() { clearTimeout(rt); rt = setTimeout(() => { if (ui.view === "session" || ui.view === "report") { const sy = $("sync"); if (sy) { sy.className = ready ? "ok" : ""; sy.lastChild.textContent = ready ? (db ? SAVED : "Offline") : "Connecting…"; } if (editingNow()) return; if (ui.view === "session") return; } if (ui.view === "play" && GAME) return drawSide(); render(); }, 60); }
libReady.then(() => render());
motReady.then(() => rerender());
(async () => {
  const timer = setTimeout(() => { if (!ready) { const sy = $("sync"); if (sy) sy.lastChild.textContent = "Still connecting…"; } }, 10000);
  try { db = await window.claude?.use?.("db"); dl = await window.claude?.use?.("downloads"); } catch {}
  window.MP.dl = dl;
  try { AI = await window.claude?.use?.("sample"); } catch {} try { DICT = await window.claude?.use?.("dictation"); } catch {}
  render();
  if (!db) { clearTimeout(timer); ready = true; UREADY = true; render(); return; }
  let got = 0; const done = () => { if (++got === 9) { ready = true; clearTimeout(timer); flow(); } };
  (async () => { try { const u = await window.claude?.use?.("user"); if (u) { UID = await u.id(); OWNER = !!(await u.isOwner()); try { EMAIL = (await u.me())?.email || null; } catch {} } } catch {} UREADY = true; syncID(); flow(); render(); })();
  const cut = addDays(today(), -180), map = snap => { const o = {}; snap.docs.forEach(d => { o[d.id] = d.data(); }); return o; };
  const err = e => { const sy = $("sync"); if (sy) sy.lastChild.textContent = "Sync problem: " + (e?.message || e); };
  db.collection("patients").onSnapshot(s => { S.patients = map(s); done(); rerender(); }, err);
  db.collection("sessions").where("date", ">=", cut).onSnapshot(s => { S.sessions = map(s); done(); rerender(); }, err);
  db.collection("weeks").where("week", ">=", cut).onSnapshot(s => { S.weeks = map(s); done(); rerender(); }, err);
  db.collection("team").onSnapshot(s => { S.team = map(s); done(); rerender(); }, err);
  db.collection("attendance").where("date", ">=", addDays(today(), -60)).onSnapshot(s => { S.att = map(s); done(); rerender(); }, err);
  db.collection("assessments").onSnapshot(s => { S.assess = map(s); done(); rerender(); }, err);
  db.collection("claims").onSnapshot(s => { S.claims = map(s); done(); syncID(); rerender(); }, err);
  db.collection("feed").onSnapshot(s => { S.feed = map(s); done(); rerender(); }, err);
  db.collection("scores").where("week", ">=", addDays(today(), -60)).onSnapshot(s => { S.scores = map(s); done(); rerender(); }, err);
  db.collection("learn").onSnapshot(s => { S.learn = map(s); rerender(); }, () => {});
})();
window.MP.myPatients = () => plist().filter(p => p.active !== false).map(p => ({ id: p.id, label: pname(p) + " · " + FIELDS[p.field].name }));
window.MP.saveAssessment = async (pid, tool, title, big, value, summary, items) => {
  const p = S.patients[pid]; if (!p || !db) return toast("Sign in to save");
  const id = pid + "_" + tool + "_" + Date.now().toString(36), doc = { id, pid, tool, title, big, value, summary, items: items ? [...items] : null, date: today(), at: new Date().toISOString(), by: me(), clinic: p.clinic };
  try { await db.doc("assessments/" + id).set(doc); S.assess[id] = doc; audit("assessment", p); toast(`Saved to ${pname(p)} ✅`); buzz(20); window.VIBE?.confetti(30); } catch (e) { toast("Could not save: " + (e.message || e)); }
};
window.MP.assessFor = pid => Object.values(S.assess).filter(a => a.pid === pid).sort((a, b) => (a.at || "").localeCompare(b.at || ""));
window.MP.toast = toast; window.MP.esc = esc; window.MP.norm = norm; window.MP.avg = avg;
/* used by pdf.js to pack each weekly PDF's records for REPORTS Admin */
window.MP.who = () => ({ name: me(), clinics: ID?.clinics || [] }); window.MP.sameName = sameName; window.MP.recKey = async () => { if (!VAULT) await loadVault(); return VAULT?.rec || ""; }; window.MP.dayLabel = dayLabel;
window.MP.leaveDays = mon => Object.values(S.att).filter(a => a.leave && sameName(a.name, me()) && a.date >= mon && a.date <= addDays(mon, 5)).sort((a, b) => a.date.localeCompare(b.date)); window.MP.measuresFor = measuresFor; window.MP.scoreOf = scoreOf;
})();