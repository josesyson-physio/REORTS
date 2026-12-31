/* MotionPlus Records — weekly report PDF (drawn with jsPDF, A4 portrait). */
(() => {
const JSPDF = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";
let libP = null, logoP = null;
const loadLib = () => libP ||= new Promise((res, rej) => { if (window.jspdf) return res(); const s = document.createElement("script"); s.src = JSPDF; s.onload = res; s.onerror = () => { libP = null; rej(new Error("PDF library did not load")); }; document.head.append(s); });
const toData = url => fetch(url).then(r => r.blob()).then(b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); }));
const ratio = d => new Promise(r => { const i = new Image(); i.onload = () => r(i.naturalWidth / i.naturalHeight); i.onerror = () => r(2); i.src = d; });
const CL = { "MotionPlus Rehab, Shimoga": "logos/motionrehab.jpg", "UniQuorn Pediatric Ability Center, Hyderabad": "logos/uniquorn.jpg", "UniQuorn EduPlay, Hyderabad": "logos/uniquorn.jpg", "Smart Rehab, Hyderabad": "logos/smart.jpg", "Rewire Rehab Centre, Bijapur": "logos/rewire.jpg" };
let clP = null;
const loadClinicLogos = () => clP ||= Promise.all(Object.entries(CL).map(async ([c, u]) => { try { const d = await toData(u); return [c, { d, r: await ratio(d) }]; } catch { return [c, null]; } })).then(Object.fromEntries);
const loadLogo = () => logoP ||= fetch("logo.jpg").then(r => r.blob()).then(b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); })).catch(() => null);
const NAVY = [27, 42, 58], RED = [227, 30, 36], YEL = [255, 207, 0], GRN = [18, 128, 92], AMB = [196, 120, 0], MUTE = [96, 110, 124], LINE = [214, 221, 229], SOFT = [242, 245, 248], INK = [22, 32, 42];
const T = s => String(s ?? "").replace(/↔/g, "<->").replace(/→/g, "->").replace(/[✓✔]/g, "Yes").replace(/×/g, "x").replace(/[–—]/g, "-").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/…/g, "...").replace(/[^\x00-\xFF]/g, "");

function build(doc, p, mon, logo, clogos) {
  const M = window.MP, F = M.FIELDS[p.field], st = M.weekStats(p, mon), w = M.S.weeks[p.id + "_" + mon] || {}, t = M.topicFor(p), tr = M.weekTrend(p, mon, 6);
  const W = 210, H = 297, L = 14, R = W - 14, CW = R - L;
  let y = 0;
  const font = (sz, st2 = "normal", col = INK) => { doc.setFont("helvetica", st2); doc.setFontSize(sz); doc.setTextColor(...col); };
  const head = () => {
    doc.setFillColor(...NAVY); doc.rect(0, 0, W, 30, "F");
    doc.setFillColor(...RED); doc.rect(0, 30, W * .45, 1.6, "F"); doc.setFillColor(...YEL); doc.rect(W * .45, 30, W * .3, 1.6, "F"); doc.setFillColor(57, 208, 255); doc.rect(W * .75, 30, W * .25, 1.6, "F");
    doc.setFillColor(255, 255, 255); doc.roundedRect(L, 4, 24.5, 22.4, 2.5, 2.5, "F");
    if (logo) try { doc.addImage(logo, "JPEG", L + 2.75, 5.3, 19, 20.6); } catch {}
    const cl = clogos[p.clinic];
    if (cl) try { const cw = Math.min(50, 18 * cl.r), ch = cw / cl.r, x = R - cw - 3; doc.setFillColor(255, 255, 255); doc.roundedRect(x - 3, 4, cw + 6, 22.4, 2.5, 2.5, "F"); doc.addImage(cl.d, "JPEG", x, 4 + (22.4 - ch) / 2, cw, ch); } catch {}
    font(15, "bold", [255, 255, 255]); doc.text("WEEKLY PROGRESS REPORT", L + 30, 13);
    font(10, "normal", [205, 216, 226]); doc.text(T(F.name + "  |  " + M.short(mon) + " - " + M.nice(M.addDays(mon, 5))), L + 30, 19.5);
    font(8.5, "normal", [170, 186, 200]); doc.text("Move Better. Recover Stronger. Live Better.", L + 30, 25);
    y = 38;
  };
  const ensure = h => { if (y + h > H - 18) { doc.addPage(); head(); } };
  const section = (title, sub) => { ensure(14); doc.setFillColor(...RED); doc.rect(L, y - 3.6, 1.6, 5, "F"); font(11, "bold", NAVY); doc.text(T(title), L + 4, y); if (sub) { font(8, "normal", MUTE); doc.text(T(sub), R, y, { align: "right" }); } y += 5; };
  const para = (s, sz = 9.5, col = INK, indent = 0, lh = 4.4) => { font(sz, "normal", col); const lines = doc.splitTextToSize(T(s), CW - indent); lines.forEach(l => { ensure(lh); doc.text(l, L + indent, y); y += lh; }); };
  const box = (x, yy, w2, h2, fill = SOFT) => { doc.setFillColor(...fill); doc.setDrawColor(...LINE); doc.roundedRect(x, yy, w2, h2, 2, 2, "FD"); };

  head();
  // patient info
  const info = [["Patient", p.name], ["Therapist", [...new Set(st.rec.map(s => s.therapist).filter(Boolean))].join(", ") || p.therapist], ["Age / Sex", [p.age, p.sex].filter(Boolean).join(" / ")], ["Case #", p.caseId], ["Diagnosis", p.diagnosis], ["Clinic", (p.clinic || "").split(",")[0]], ["Started", M.nice(p.startDate)], [p.injuryDate ? "Injury / surgery" : "Report status", p.injuryDate ? M.nice(p.injuryDate) : ({ submitted: "Submitted", reviewed: "Reviewed", draft: "Draft" }[w.status] || "Not submitted")]];
  box(L, y - 4, CW, 27);
  info.forEach(([k, v], i) => { const x = L + 4 + (i % 2) * (CW / 2), yy = y + 1 + Math.floor(i / 2) * 5.6; font(8, "bold", MUTE); doc.text(T(k), x, yy); font(9, "normal", INK); doc.text(doc.splitTextToSize(T(v || "-"), CW / 2 - 32)[0] || "-", x + 26, yy); });
  y += 27;
  const goals = [p.goal1, p.goal2, p.goal3].filter(Boolean);
  if (goals.length) { font(8, "bold", MUTE); doc.text("GOALS", L, y); y += 4; goals.forEach((g, i) => para(`${i + 1}. ${g}`, 9, INK, 2, 4.2)); y += 1; }

  // status banner
  const oc = st.overall === "Improving" ? GRN : st.overall === "Needs attention" ? RED : st.overall === "Stable" ? AMB : MUTE;
  const sum = doc.splitTextToSize(T(w.overall || M.autoSummary(p, st)), CW - 44);
  ensure(sum.length * 4.3 + 10);
  box(L, y, CW, sum.length * 4.3 + 7, [255, 255, 255]); doc.setFillColor(...oc); doc.roundedRect(L + 3, y + 3, 34, 7, 3.5, 3.5, "F");
  font(8.5, "bold", [255, 255, 255]); doc.text(T(st.overall.toUpperCase()), L + 20, y + 7.8, { align: "center" });
  font(9.3, "normal", INK); sum.forEach((l, i) => doc.text(l, L + 41, y + 7.8 + i * 4.3));
  y += sum.length * 4.3 + 12;

  // KPI tiles
  const gp = M.avg(st.goals.map(g => g.last));
  const kp = [["Sessions attended", `${st.att.length} / ${st.planned || "-"}`, NAVY], ["Therapy minutes", String(st.minutes || "-"), RED], ["Outcome change", st.change === null ? "-" : (st.change >= 0 ? "+" : "") + Math.round(st.change) + " pts", YEL], ["Goal progress", gp === null ? "-" : Math.round(gp) + "%", GRN]];
  ensure(24); const kw = (CW - 9) / 4;
  kp.forEach(([k, v, c], i) => { const x = L + i * (kw + 3); box(x, y, kw, 19, [255, 255, 255]); doc.setFillColor(...c); doc.rect(x, y, kw, 1.6, "F"); font(7.8, "bold", MUTE); doc.text(T(k.toUpperCase()), x + 3, y + 6.5); font(16, "bold", INK); doc.text(T(v), x + 3, y + 15); });
  y += 24;
  // attendance strip
  font(8, "bold", MUTE); doc.text("ATTENDANCE", L, y + 4);
  M.DAYS.forEach((d, i) => { const s = st.ss[i], x = L + 26 + i * 17; const c = s ? (s.attendance === "Present" ? GRN : s.attendance === "Absent" ? RED : AMB) : SOFT; doc.setFillColor(...c); doc.roundedRect(x, y, 15, 7, 1.5, 1.5, "F"); font(7.5, "bold", s ? [255, 255, 255] : MUTE); doc.text(d, x + 7.5, y + 4.7, { align: "center" }); });
  font(7.5, "normal", MUTE); doc.text("Green present  Red absent  Amber cancelled", R, y + 4.7, { align: "right" });
  y += 13;
  const lv = M.leaveDays ? M.leaveDays(mon) : [];
  if (lv.length) { const by = [...new Set(lv.map(a => a.coverBy).filter(Boolean))]; para(`Therapist on leave: ${lv.map(a => M.dayLabel(a.date) + (a.leave === "half" ? " (half day)" : "")).join(", ")}${by.length ? ". Compensated by " + by.join(", ") : ""}.`, 8.5, MUTE); y += 2; }

  // outcome change dumbbells
  const rows = st.meas.filter(m => m.sc !== "mas" && m.last !== null);
  if (rows.length) {
    section("Outcome change this week", "first score -> latest score, as % of each scale");
    const bx = L + 62, bw = CW - 62 - 22;
    rows.forEach(m => {
      ensure(7);
      font(8.8, "normal", INK); doc.text(doc.splitTextToSize(T(m.n), 58)[0], L, y + 1.5);
      doc.setFillColor(...SOFT); doc.roundedRect(bx, y - 1.2, bw, 4, 2, 2, "F");
      const c = m.last > m.first ? GRN : m.last < m.first ? RED : MUTE, xa = bx + bw * m.first / 100, xb = bx + bw * m.last / 100;
      doc.setDrawColor(...c); doc.setLineWidth(1.2); doc.line(xa, y + .8, xb, y + .8); doc.setLineWidth(.2);
      doc.setFillColor(255, 255, 255); doc.setDrawColor(...c); doc.setLineWidth(.6); doc.circle(xa, y + .8, 1.6, "FD"); doc.setFillColor(...c); doc.circle(xb, y + .8, 1.6, "F"); doc.setLineWidth(.2);
      font(8.5, "bold", c); doc.text(T(`${m.firstRaw} -> ${m.lastRaw}`), R, y + 1.8, { align: "right" });
      y += 6.4;
    });
    const tone = st.meas.find(m => m.sc === "mas" && m.lastRaw !== "");
    if (tone) para(`Muscle tone (Modified Ashworth): ${tone.firstRaw} -> ${tone.lastRaw} (lower is better).`, 8.5, MUTE);
    y += 2;
  }

  // charts row: daily line + 6 week bars
  ensure(58); section("Progress charts");
  const cw2 = (CW - 6) / 2, ch = 42, cy = y;
  const chart = (x0, title, labels, series, bars) => {
    box(x0, cy, cw2, ch + 8, [255, 255, 255]); font(8.5, "bold", NAVY); doc.text(T(title), x0 + 3, cy + 5);
    const gx = x0 + 10, gy = cy + 9, gw = cw2 - 14, gh = ch - 12;
    for (let i = 0; i <= 4; i++) { const yy = gy + gh - gh * i / 4; doc.setDrawColor(...LINE); doc.line(gx, yy, gx + gw, yy); font(6.5, "normal", MUTE); doc.text(String(i * 25), gx - 1.5, yy + 1, { align: "right" }); }
    const n = labels.length, step = gw / n;
    labels.forEach((l, i) => { font(6.8, "normal", MUTE); doc.text(T(l), gx + step * i + step / 2, gy + gh + 4.5, { align: "center" }); });
    if (bars) bars.forEach((v, i) => { if (v === null) return; const bh = gh * v / 100; doc.setFillColor(...(i === n - 1 ? RED : NAVY)); doc.rect(gx + step * i + step * .2, gy + gh - bh, step * .6, bh, "F"); font(6.5, "bold", INK); doc.text(String(Math.round(v)), gx + step * i + step / 2, gy + gh - bh - 1.2, { align: "center" }); });
    (series || []).forEach(s => {
      let prev = null; doc.setDrawColor(...s.c); doc.setLineWidth(.8);
      if (s.dash) doc.setLineDashPattern([1.2, 1], 0);
      s.v.forEach((v, i) => { if (v === null) return; const pt = [gx + step * i + step / 2, gy + gh - gh * Math.max(0, Math.min(100, v)) / 100]; if (prev) doc.line(prev[0], prev[1], pt[0], pt[1]); prev = pt; });
      doc.setLineDashPattern([], 0); doc.setLineWidth(.2);
      s.v.forEach((v, i) => { if (v === null) return; doc.setFillColor(...s.c); doc.circle(gx + step * i + step / 2, gy + gh - gh * Math.max(0, Math.min(100, v)) / 100, 1, "F"); });
    });
  };
  chart(L, F.pain ? "Daily average score (navy) & pain x10 (red)" : "Daily average outcome score (%)", M.DAYS, [{ c: NAVY, v: st.dailyAvg }, ...(F.pain ? [{ c: RED, dash: 1, v: st.pain.map(x => x === null ? null : x * 10) }] : [])]);
  chart(L + cw2 + 6, "Six-week trend: weekly average score (%)", tr.map(x => M.short(x.mon)), null, tr.map(x => x.v));
  y = cy + ch + 14;

  // scores table
  const allm = st.meas.filter(m => m.vals.some(v => v !== "" && v !== undefined && v !== null));
  if (allm.length || F.pain) {
    section("Daily scores");
    const cols = [62, ...M.DAYS.map(() => (CW - 62 - 16) / 6), 16];
    const rowsT = [["Measure", ...M.DAYS, "Trend"], ...allm.map(m => [m.n, ...m.vals.map(v => v === undefined || v === null ? "" : String(v)), m.delta === null ? "" : m.delta > 0 ? "Up" : m.delta < 0 ? "Down" : "Same"]), ...(F.pain ? [["Pain (0-10)", ...st.pain.map(v => v === null ? "" : String(v)), ""]] : []), ["Response", ...st.ss.map(s => ({ Improvement: "Better", "No change": "Same", Regression: "Worse" })[s?.status] || ""), ""]];
    table(rowsT, cols, (r, c) => c === 7 && r[7] === "Up" ? GRN : c === 7 && r[7] === "Down" ? RED : null);
  }
  function table(rowsT, cols, colorFn, wrapCol) {
    rowsT.forEach((r, ri) => {
      const cells = r.map((v, ci) => doc.splitTextToSize(T(v), cols[ci] - 3));
      const h = Math.max(6, ...cells.map(c => c.length * 3.8 + 2.4));
      ensure(h); let x = L;
      if (ri === 0) { doc.setFillColor(...NAVY); doc.rect(L, y, CW, h, "F"); } else if (ri % 2 === 0) { doc.setFillColor(...SOFT); doc.rect(L, y, CW, h, "F"); }
      cells.forEach((c, ci) => { const col = ri === 0 ? [255, 255, 255] : (colorFn?.(r, ci) || INK); font(ri === 0 ? 7.8 : 8.2, ri === 0 || ci === 0 ? "bold" : "normal", col); c.forEach((l, li) => doc.text(l, ci === 0 ? x + 2 : x + cols[ci] / 2, y + 4.2 + li * 3.8, { align: ci === 0 ? "left" : "center" })); x += cols[ci]; });
      doc.setDrawColor(...LINE); doc.line(L, y + h, R, y + h); y += h;
    });
    y += 5;
  }

  // treatment delivered
  if (st.acts.length) {
    section("Treatment delivered", `days used out of ${st.att.length} sessions`);
    st.acts.slice().sort((a, b) => b[1] - a[1]).forEach(([a, n]) => { ensure(6); font(8.6, "normal", INK); doc.text(T(a), L, y + 1.5); doc.setFillColor(...SOFT); doc.roundedRect(L + 62, y - 1.3, CW - 74, 3.8, 1.9, 1.9, "F"); doc.setFillColor(...NAVY); doc.roundedRect(L + 62, y - 1.3, Math.max(2, (CW - 74) * n / Math.max(1, st.att.length)), 3.8, 1.9, 1.9, "F"); font(8.5, "bold", INK); doc.text(String(n), R, y + 1.6, { align: "right" }); y += 5.8; });
    y += 3;
  }
  // rehab this week: the after-therapy wrap-ups, by condition profile
  const RX = window.MPR;
  if (RX) {
    const P = RX.prof(p), prevWk = M.DAYS.map((_, i) => M.S.sessions[p.id + "_" + M.addDays(mon, i - 7)]).filter(Boolean), RW = RX.week(p, st.rec, prevWk), rows = [];
    if (RW.lad && RW.lad.best !== null) { const ch = RW.lad.prev === null ? null : RW.lad.inv ? RW.lad.prev - RW.lad.best : RW.lad.best - RW.lad.prev; rows.push([RW.lad.name, RW.lad.label(RW.lad.best) + (ch === null ? "" : ch > 0 ? ` (up ${ch} from last week)` : ch < 0 ? ` (down ${-ch} from last week)` : " (same as last week)")]); }
    if (RW.states && RW.states.n) rows.push(["Left the session 'just right'", `${RW.states.right} of ${RW.states.n} sessions`]);
    if (RW.firsts.length) rows.push(["First-time moments", RW.firsts.map(f => `${f.f} (${M.short(f.date)})`).join(", ")]);
    if (Object.keys(RW.tests).length) rows.push(["Tests", Object.entries(RW.tests).map(([k, a]) => a.length > 1 ? `${k} ${a[0][1]} -> ${a[a.length - 1][1]}` : `${k} ${a[0][1]}`).join("; ")]);
    if (Object.keys(RW.reps).length) rows.push(["Repetitions (about)", Object.entries(RW.reps).map(([k, v]) => `${k} ${Math.round(v)}`).join("; ")]);
    if (RW.homeRate !== null) rows.push(["Home practice done daily", RW.homeRate + "% of visits"]);
    if (RW.wrapped) rows.push(["Safety", RW.events.length ? RW.events.map(e => `${e.e} (${M.short(e.date)})`).join(", ") : "No problems recorded"]);
    if (RW.notToday) rows.push(["Not cleared to exercise", `${RW.notToday} session${RW.notToday === 1 ? "" : "s"}`]);
    [1, 2, 3].forEach(i => { if (p["goal" + i] && w.gp?.["g" + i]) rows.push([`Goal ${i}: ${p["goal" + i]}`, w.gp["g" + i]]); });
    if (w.use) rows.push(["Skill used at home or school", w.use]);
    if (w.fam) rows.push(["Family's or patient's view", (RX.FACES.find(f => f[0] === Number(w.fam)) || [])[2] || ""]);
    if (rows.length) { section("Rehab this week", P.name + (RW.wrapped ? ` · ${RW.complete} of ${RW.sessions} records complete` : "")); table([["", "This week"], ...rows], [62, CW - 62]); }
  }
  // exercises
  if (st.exAgg.length) {
    section("Exercises this week");
    table([["Exercise / activity", "Days", "Sets", "Reps", "Hold s", "Level", "How it went / progression"], ...st.exAgg.map(e => [e.name, String(e.days), e.last.sets, e.last.reps, e.last.hold, e.last.lvl || e.last.freq, [e.last.how, e.last.vs && "vs last time: " + e.last.vs, e.last.remarks].filter(Boolean).join(" · ")])], [50, 12, 12, 12, 14, 30, CW - 130]);
  }
  // HEP
  if ((w.hep || []).length) { section("Home exercise programme"); table([["Exercise", "Sets", "Reps", "Hold s", "Frequency", "Instructions / precautions"], ...w.hep.map(x => [x.name, x.sets, x.reps, x.hold, x.freq, x.instr])], [58, 13, 13, 14, 26, CW - 124]); }
  // daily therapist remarks
  const rem = st.ss.map((s, i) => s && (s.remarks || s.actNotes) ? [M.DAYS[i] + " " + M.short(st.dates[i]), [s.actNotes, s.remarks].filter(Boolean).join(" - ") + (s.therapist ? ` (${s.therapist})` : "")] : null).filter(Boolean);
  if (rem.length) { section("Daily therapist notes"); table([["Day", "Notes"], ...rem], [30, CW - 30]); }
  // therapist summary boxes
  const notes = [["Functional improvements", w.functional], ["Barriers", w.barriers], ["Plan for next week", w.next], ["Message for parents / patient", w.comments]].filter(x => x[1]);
  if (notes.length) { section("Therapist's weekly summary"); notes.forEach(([h, v]) => { const ls = doc.splitTextToSize(T(v), CW - 8); ensure(ls.length * 4.2 + 10); box(L, y - 1, CW, ls.length * 4.2 + 8, [255, 255, 255]); font(8, "bold", NAVY); doc.text(T(h.toUpperCase()), L + 4, y + 3.5); font(9.2, "normal", INK); ls.forEach((l, i) => doc.text(l, L + 4, y + 8 + i * 4.2)); y += ls.length * 4.2 + 11; }); }

  // assessments
  const as = M.assessFor ? M.assessFor(p.id) : [];
  if (as.length) {
    section("Standardised assessments", "first and latest saved results");
    const by = {}; as.forEach(x => (by[x.tool] ||= []).push(x));
    table([["Test", "First", "Latest", "Change", "Date of latest"], ...Object.values(by).map(xs => { const f = xs[0], l = xs[xs.length - 1], d = f.value !== null && l.value !== null && xs.length > 1 ? l.value - f.value : null; return [l.title, f.big, l.big, d === null ? "-" : (d > 0 ? "+" : "") + Math.round(d * 10) / 10, M.nice(l.date)]; })], [70, 28, 28, 22, CW - 148]);
  }
  // focus
  section("Where to focus next week", "from this week's records");
  M.focusPoints(p, st).forEach((f, i) => { const ls = doc.splitTextToSize(T(f), CW - 10); ensure(ls.length * 4.3 + 2); doc.setFillColor(...YEL); doc.circle(L + 2.6, y - 1.1, 2.4, "F"); font(7.5, "bold", NAVY); doc.text(String(i + 1), L + 2.6, y + .2, { align: "center" }); font(9.2, "normal", INK); ls.forEach((l, j) => doc.text(l, L + 8, y + j * 4.3)); y += ls.length * 4.3 + 2; });
  y += 3;
  // how treatment works
  if (t) {
    section("How treatment works", "clinical guide: Learn Anywhere");
    font(9.5, "bold", INK); ensure(6); doc.text(doc.splitTextToSize(T(t.t), CW)[0], L, y); y += 5;
    para(t.simple, 9.2, INK); y += 1.5;
    t.flow.forEach((s, i) => para(`${i + 1}. ${s}`, 8.8, INK, 3, 4.1));
    if (t.out?.length) { y += 2; font(8, "bold", MUTE); ensure(5); doc.text("RECOMMENDED OUTCOME MEASURES", L, y); y += 4.2; t.out.slice(0, 4).forEach(o => para(`- ${o[0]}: ${o[1]}`, 8.6, INK, 2, 4)); }
    if (t.fl?.length) { y += 2; font(8, "bold", RED); ensure(5); doc.text("WATCH FOR", L, y); y += 4.2; t.fl.slice(0, 3).forEach(f => para(`- ${f}`, 8.6, INK, 2, 4)); }
    y += 3;
  }
  // review & sign
  ensure(30); section("Review");
  const rv = w.status === "reviewed" ? `Reviewed by ${w.reviewedBy || "admin"} on ${M.nice((w.reviewedAt || "").slice(0, 10))}` : w.status === "submitted" ? `Submitted by ${w.submittedBy || "therapist"} on ${M.nice((w.submittedAt || "").slice(0, 10))} - awaiting admin review` : "Not yet submitted to admin";
  para(rv, 9, MUTE); if (w.adminNote) para("Admin comments: " + w.adminNote, 9.2, INK);
  y += 12; doc.setDrawColor(...MUTE); doc.line(L, y, L + 60, y); doc.line(R - 60, y, R, y); font(8, "normal", MUTE); doc.text("Therapist signature", L, y + 4); doc.text("Clinical lead / admin signature", R - 60, y + 4);
}
function footers(doc) {
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setDrawColor(...LINE); doc.line(14, 284, 196, 284); doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(...MUTE); doc.text("MotionPlus Physio  |  Confidential patient record", 14, 289); doc.text(`Page ${i} of ${n}`, 196, 289, { align: "right" }); }
}
/* ---------- data for REPORTS Admin: the same records, packed into the PDF's keywords (gzip + base64) ---------- */
const b64 = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
async function packData(obj) {
  try { if (obj?.by && window.MP?.recKey) obj = { ...obj, by: { ...obj.by, rec: await window.MP.recKey() } }; } catch {}
  const json = new TextEncoder().encode(JSON.stringify(obj));
  try { if (window.CompressionStream) return "MPDATA1Z:" + b64(new Uint8Array(await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer())); } catch {}
  return "MPDATA1:" + b64(json);
}
function dataFor(pids, mon) {
  const M = window.MP, S = M.S, end = M.addDays(mon, 6), from = M.addDays(mon, -21);
  const who = M.who ? M.who() : { name: "" }, n = (who.name || "").toLowerCase();
  const patients = pids.map(id => {
    const p = S.patients[id], all = Object.values(S.sessions).filter(s => s.patientId === id).sort((a, b) => a.date.localeCompare(b.date));
    const present = all.filter(s => s.attendance === "Present"), weeks = {};
    for (let k = 0; k < 4; k++) { const m = M.addDays(mon, -7 * k), w = S.weeks[id + "_" + m]; if (w) weeks[m] = w; }
    const first = all.find(s => s.scores && Object.keys(s.scores).length) || all[0] || null;
    return {
      p, meas: M.measuresFor ? M.measuresFor(p) : [], weeks,
      sessions: all.filter(s => s.date >= from && s.date <= end),
      first: first ? { date: first.date, scores: first.scores || {}, pain: first.pain ?? "" } : null,
      totals: { sessions: all.length, present: present.length, minutes: present.reduce((t, s) => t + (Number(s.duration) || 0), 0), firstDate: all[0]?.date || "", lastDate: all.length ? all[all.length - 1].date : "" },
      assess: M.assessFor ? M.assessFor(id) : []
    };
  });
  const att = Object.values(S.att || {}).filter(a => (a.name || "").toLowerCase() === n && a.date >= from && a.date <= end);
  let score = null; try { const sc = M.scoreOf?.(who.name, mon); if (sc) score = { total: sc.total, pillars: sc.pillars, sessions: sc.sessions }; } catch {}
  return { f: "mp-weekly/1", at: new Date().toISOString(), week: mon, by: who, clinic: S.patients[pids[0]]?.clinic || "", sc: M.SC, fields: Object.fromEntries(Object.entries(M.FIELDS).map(([k, v]) => [k, v.name])), patients, log: { att, score } };
}
/* ---------- compensated report: sessions a therapist gave a colleague's patients while the colleague was away ---------- */
function coverSessions(id, mon, forName, back = 0) {
  const M = window.MP, end = M.addDays(mon, 6), from = M.addDays(mon, -back);
  return Object.values(M.S.sessions).filter(s => s.patientId === id && s.cover && M.sameName(s.cover, forName) && s.date >= from && s.date <= end).sort((a, b) => a.date.localeCompare(b.date));
}
function buildCover(doc, pids, mon, forName, logo, clogos) {
  const M = window.MP, S = M.S, who = M.who ? M.who().name : "";
  const W = 210, H = 297, L = 14, R = W - 14, CW = R - L;
  const groups = pids.map(id => ({ p: S.patients[id], ss: coverSessions(id, mon, forName) })).filter(g => g.p);
  const all = groups.flatMap(g => g.ss), present = all.filter(s => s.attendance === "Present"), dates = all.map(s => s.date).sort();
  const span = dates.length ? (dates[0] === dates[dates.length - 1] ? M.nice(dates[0]) : M.short(dates[0]) + " - " + M.nice(dates[dates.length - 1])) : M.short(mon) + " - " + M.nice(M.addDays(mon, 5));
  const clinics = [...new Set(groups.map(g => g.p.clinic).filter(Boolean))];
  let y = 0;
  const font = (sz, st2 = "normal", col = INK) => { doc.setFont("helvetica", st2); doc.setFontSize(sz); doc.setTextColor(...col); };
  const head = () => {
    doc.setFillColor(...NAVY); doc.rect(0, 0, W, 30, "F");
    doc.setFillColor(...YEL); doc.rect(0, 30, W * .45, 1.6, "F"); doc.setFillColor(...RED); doc.rect(W * .45, 30, W * .3, 1.6, "F"); doc.setFillColor(57, 208, 255); doc.rect(W * .75, 30, W * .25, 1.6, "F");
    doc.setFillColor(255, 255, 255); doc.roundedRect(L, 4, 24.5, 22.4, 2.5, 2.5, "F");
    if (logo) try { doc.addImage(logo, "JPEG", L + 2.75, 5.3, 19, 20.6); } catch {}
    const cl = clinics.length === 1 ? clogos[clinics[0]] : null;
    if (cl) try { const cw = Math.min(50, 18 * cl.r), ch = cw / cl.r, x = R - cw - 3; doc.setFillColor(255, 255, 255); doc.roundedRect(x - 3, 4, cw + 6, 22.4, 2.5, 2.5, "F"); doc.addImage(cl.d, "JPEG", x, 4 + (22.4 - ch) / 2, cw, ch); } catch {}
    font(15, "bold", [255, 255, 255]); doc.text("COMPENSATED REPORT", L + 30, 13);
    font(10, "normal", [205, 216, 226]); doc.text(T(`For ${forName}  |  by ${who}  |  ${span}`), L + 30, 19.5);
    font(8.5, "normal", [170, 186, 200]); doc.text("Sessions given while a colleague was on leave", L + 30, 25);
    y = 38;
  };
  const ensure = h => { if (y + h > H - 18) { doc.addPage(); head(); } };
  const section = (title, sub) => { ensure(14); doc.setFillColor(...YEL); doc.rect(L, y - 3.6, 1.6, 5, "F"); font(11, "bold", NAVY); doc.text(T(title), L + 4, y); if (sub) { font(8, "normal", MUTE); doc.text(T(sub), R, y, { align: "right" }); } y += 5; };
  const para = (s2, sz = 9.5, col = INK, indent = 0, lh = 4.4) => { font(sz, "normal", col); doc.splitTextToSize(T(s2), CW - indent).forEach(l => { ensure(lh); doc.text(l, L + indent, y); y += lh; }); };
  const box = (x, yy, w2, h2, fill = SOFT) => { doc.setFillColor(...fill); doc.setDrawColor(...LINE); doc.roundedRect(x, yy, w2, h2, 2, 2, "FD"); };
  const table = (rowsT, cols) => {
    rowsT.forEach((r, ri) => {
      const cells = r.map((v, ci) => doc.splitTextToSize(T(v), cols[ci] - 3));
      const h = Math.max(6, ...cells.map(c => c.length * 3.8 + 2.4));
      ensure(h); let x = L;
      if (ri === 0) { doc.setFillColor(...NAVY); doc.rect(L, y, CW, h, "F"); } else if (ri % 2 === 0) { doc.setFillColor(...SOFT); doc.rect(L, y, CW, h, "F"); }
      cells.forEach((c, ci) => { font(ri === 0 ? 7.8 : 8.2, ri === 0 || ci === 0 ? "bold" : "normal", ri === 0 ? [255, 255, 255] : INK); c.forEach((l, li) => doc.text(l, x + 2, y + 4.2 + li * 3.8)); x += cols[ci]; });
      doc.setDrawColor(...LINE); doc.line(L, y + h, R, y + h); y += h;
    });
    y += 4;
  };
  head();
  const info = [["Compensating therapist", who], ["Compensated for", forName], ["Dates", span], ["Clinic", clinics.map(c => c.split(",")[0]).join(", ")], ["Patients seen", String(groups.length)], ["Sessions attended", `${present.length} of ${all.length}`], ["Therapy minutes", String(present.reduce((t, s) => t + (Number(s.duration) || 0), 0))], ["Week", `${M.short(mon)} - ${M.nice(M.addDays(mon, 5))}`]];
  box(L, y - 4, CW, 27);
  info.forEach(([k, v], i) => { const x = L + 4 + (i % 2) * (CW / 2), yy = y + 1 + Math.floor(i / 2) * 5.6; font(8, "bold", MUTE); doc.text(T(k), x, yy); font(9, "normal", INK); doc.text(doc.splitTextToSize(T(v || "-"), CW / 2 - 44)[0] || "-", x + 40, yy); });
  y += 28;
  para(`${who} saw ${forName}'s patients while ${forName} was away. Every session below was recorded by ${who} in REPORTS. Please continue the plan from here.`, 9.2, INK); y += 3;
  groups.forEach(({ p, ss }) => {
    const F = M.FIELDS[p.field] || { name: "" };
    ensure(30); section(p.name || "Patient", F.name);
    para([p.caseId && "Case " + p.caseId, [p.age, p.sex].filter(Boolean).join(" / "), p.diagnosis, (p.clinic || "").split(",")[0]].filter(Boolean).join("  |  "), 8.6, MUTE); y += 1.5;
    table([["Date", "Attendance", "Min", "Treatment given", "Response", "Notes"], ...ss.map(s => [M.short(s.date), s.attendance || "", s.attendance === "Present" ? String(s.duration || "") : "", Object.keys(s.acts || {}).filter(k => s.acts[k]).concat(s.actNotes ? [s.actNotes] : []).join(", "), s.status || "", s.remarks || ""])], [18, 21, 11, 50, 22, CW - 122]);
    const meas = (M.measuresFor ? M.measuresFor(p) : []).map(m => ({ ...m, v: ss.filter(s => s.attendance === "Present" && s.scores && s.scores[m.k] !== undefined && s.scores[m.k] !== "") })).filter(m => m.v.length);
    const lab = (m, v) => { const l = M.scoreLabel(m.sc, v); return l ? `${v} ${l}` : String(v); };
    if (meas.length) table([["Outcome measure", "Scores this time (first -> latest)"], ...meas.map(m => [m.n, m.v.length > 1 ? `${lab(m, m.v[0].scores[m.k])} -> ${lab(m, m.v[m.v.length - 1].scores[m.k])}` : `${lab(m, m.v[0].scores[m.k])} (${M.short(m.v[0].date)})`])], [70, CW - 70]);
    const pains = ss.filter(s => s.pain !== "" && s.pain !== undefined && s.pain !== null);
    if (pains.length) para(`Pain (0-10): ${pains.map(s => M.short(s.date) + " " + s.pain).join(", ")}`, 8.6, INK);
    const exS = [...ss].reverse().find(s => (s.exercises || []).some(x => x.name));
    if (exS) table([["Exercises given (latest)", "Sets", "Reps", "Hold s", "Frequency", "Remarks"], ...exS.exercises.filter(x => x.name).map(x => [x.name, x.sets, x.reps, x.hold, x.freq, x.remarks])], [56, 14, 14, 15, 26, CW - 125]);
    const ho = S.weeks[p.id + "_" + mon]?.handover;
    if (ho) { const ls = doc.splitTextToSize(T(ho), CW - 8); ensure(ls.length * 4.2 + 10); box(L, y - 1, CW, ls.length * 4.2 + 8, [255, 255, 255]); font(8, "bold", NAVY); doc.text(T(`HANDOVER NOTE FOR ${forName.toUpperCase()}`), L + 4, y + 3.5); font(9.2, "normal", INK); ls.forEach((l, i) => doc.text(l, L + 4, y + 8 + i * 4.2)); y += ls.length * 4.2 + 11; }
    y += 2;
  });
  ensure(26); y += 12; doc.setDrawColor(...MUTE); doc.line(L, y, L + 60, y); doc.line(R - 60, y, R, y); font(8, "normal", MUTE); doc.text("Compensating therapist signature", L, y + 4); doc.text("Clinical lead / admin signature", R - 60, y + 4);
}
function dataForCover(pids, mon, forName) {
  const M = window.MP, S = M.S, who = M.who ? M.who() : { name: "" };
  const patients = pids.map(id => {
    const p = S.patients[id], all = Object.values(S.sessions).filter(s => s.patientId === id).sort((a, b) => a.date.localeCompare(b.date)), w = S.weeks[id + "_" + mon];
    const first = all.find(s => s.scores && Object.keys(s.scores).length) || all[0] || null, present = all.filter(s => s.attendance === "Present");
    return { p, meas: M.measuresFor ? M.measuresFor(p) : [], weeks: w ? { [mon]: w } : {}, sessions: coverSessions(id, mon, forName, 21),
      first: first ? { date: first.date, scores: first.scores || {}, pain: first.pain ?? "" } : null,
      totals: { sessions: all.length, present: present.length, minutes: present.reduce((t, s) => t + (Number(s.duration) || 0), 0), firstDate: all[0]?.date || "", lastDate: all.length ? all[all.length - 1].date : "" },
      assess: M.assessFor ? M.assessFor(id) : [] };
  });
  const dates = pids.flatMap(id => coverSessions(id, mon, forName)).map(s => s.date).sort();
  return { f: "mp-weekly/1", kind: "cover", at: new Date().toISOString(), week: mon, by: who, clinic: S.patients[pids[0]]?.clinic || "", cover: { for: forName, by: who.name, from: dates[0] || mon, to: dates[dates.length - 1] || mon }, sc: M.SC, fields: Object.fromEntries(Object.entries(M.FIELDS).map(([k, v]) => [k, v.name])), patients, log: { att: [], score: null } };
}
async function coverPacket(pids, mon, forName) {
  const M = window.MP;
  if (!pids.length) throw new Error("No patients to report");
  await loadLib(); const logo = await loadLogo(), clogos = await loadClinicLogos();
  const doc = new window.jspdf.jsPDF({ unit: "mm", format: "a4" });
  buildCover(doc, pids, mon, forName, logo, clogos); footers(doc);
  try { const who = M.who ? M.who().name : ""; doc.setProperties({ title: `MotionPlus compensated report ${mon}`, subject: `Compensated report for ${forName}`, author: who, creator: "REPORTS by MotionPlus Physio", keywords: await packData(dataForCover(pids, mon, forName)) }); } catch {}
  const blob = doc.output("blob"); pids.forEach(id => M.audit?.("export-cover-pdf", id));
  return blob;
}
async function packet(pids,mon){
    const M=window.MP;
    if(!pids.length)throw new Error("No final reports selected");
    await loadLib(); const logo = await loadLogo(), clogos = await loadClinicLogos();
    const doc = new window.jspdf.jsPDF({ unit: "mm", format: "a4" });
    pids.forEach((id, i) => { if (i) doc.addPage(); build(doc, M.S.patients[id], mon, logo, clogos); });
    footers(doc);
    try { const who = M.who ? M.who().name : ""; doc.setProperties({ title: "MotionPlus weekly reports " + mon, subject: "Weekly patient reports", author: who, creator: "REPORTS by MotionPlus Physio", keywords: await packData(dataFor(pids, mon)) }); } catch {}
    const blob = doc.output("blob");  pids.forEach(id => M.audit?.("export-pdf", id));
    return blob;
}
async function download(pids, mon) {
  const M = window.MP;
  if (!pids.length) return M.toast("Nothing to export");
  try {
    M.toast("Preparing PDF…");
    const blob=await packet(pids,mon);
    const p = M.S.patients[pids[0]];
    const name = (pids.length > 1 ? `MotionPlus weekly reports ${mon}` : `MotionPlus report ${p.caseId ? "Case " + p.caseId : (p.name || "").split(/\s+/).map(w => w[0]).join("")} ${mon}`).replace(/[^\p{L}\p{N} ._-]/gu, "").trim() + ".pdf";
    if (!M.dl) return M.toast("Downloads aren't available in this view — open the app on claude.ai");
    await M.dl.save({ filename: name, data: blob }); M.toast("PDF downloaded");
  } catch (e) { M.toast(e?.code === "declined" ? "Download cancelled" : "PDF failed: " + (e?.message || e)); }
}
/* the same data as inside the PDFs, for the automatic inbox (outbox.js) */
async function withRec(obj) { try { if (obj?.by && window.MP?.recKey) obj = { ...obj, by: { ...obj.by, rec: await window.MP.recKey() } }; } catch {} return obj; }
window.MPPDF = { download, packet, coverPacket, data: (pids, mon) => withRec(dataFor(pids, mon)), coverData: (pids, mon, forName) => withRec(dataForCover(pids, mon, forName)) };
})();
