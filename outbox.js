/* REPORTS phone app — automatic sending. Once the clinic's QR is scanned, every saved session, weekly report,
   patient change and leave goes, locked, to the private inbox that REPORTS Admin reads. Nothing is sent before
   that. Records stay on this phone as before, and the weekly PDF on WhatsApp still works as a backup. */
(() => {
  if (!window.MP_STANDALONE || !window.MPI || !window.MP_APP?.onWrite) return;
  const I = window.MPI, CFG = "app/inbox", Q = "app/outbox";
  let db = null, cfg = null, q = { items: [], last: null }, busy = false, timer = 0;
  const pad = n => String(n).padStart(2, "0"), ymd = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const today = () => ymd(new Date());
  const mon = d => { const x = new Date(d + "T12:00:00"); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return ymd(x); };
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toast = m => { const t = document.getElementById("toast"); if (!t) return; t.textContent = m; t.classList.add("on"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), 3200); };
  const P = id => window.MP?.S?.patients?.[id];
  const letter = p => I.CLC[p?.clinic] || "";
  const coverOf = p => p?.coverOnly ? (p.covers || []).slice(-1)[0]?.for || "" : "";
  const save = () => db.doc(Q).set(q);

  /* ---------- what to send ---------- */
  function add(k) { if (!cfg || q.items.includes(k)) return; q.items.push(k); save(); schedule(); }
  window.MP_APP.onWrite((path, val) => {
    if (!cfg || val === undefined) return;
    const [c, id] = [path.slice(0, path.indexOf("/")), path.slice(path.indexOf("/") + 1)];
    if (c === "sessions") { const pid = val.patientId, m = mon(val.date); add(val.cover ? `c|${val.cover}|${pid}|${m}` : coverOf(P(pid)) ? `c|${coverOf(P(pid))}|${pid}|${m}` : `w|${pid}|${m}`); }
    else if (c === "weeks") { const pid = val.patientId, m = val.week || id.split("_").pop(); add(coverOf(P(pid)) ? `c|${coverOf(P(pid))}|${pid}|${m}` : `w|${pid}|${m}`); }
    else if (c === "patients") { const m = mon(today()); add(coverOf(val) ? `c|${coverOf(val)}|${val.id}|${m}` : `w|${val.id}|${m}`); }
    else if (c === "att") { const me = (window.MP?.who?.().name || "").toLowerCase(); if (me && String(val.name || "").toLowerCase() === me) add(`l||${mon(val.date)}`); }
  });
  function schedule(ms = 4000) { clearTimeout(timer); timer = setTimeout(flush, ms); }

  /* ---------- sending ---------- */
  async function flush() {
    if (busy || !cfg || !q.items.length) return; if (!navigator.onLine) { setLast({ wait: 1 }); return; }
    busy = true; draw();
    const sent = [], keep = [], groups = new Map(), cutoff = mon(ymd(new Date(Date.now() - 56 * 864e5)));
    try {
      const myL = I.CLC[(window.MP?.who?.().clinics || [])[0]] || Object.keys(cfg.cl || {})[0] || "";
      for (const k of q.items) {
        const [t, a, b, c] = k.split("|"), m = t === "w" ? b : t === "c" ? c : b, pid = t === "w" ? a : t === "c" ? b : "", L = pid ? letter(P(pid)) : myL;
        if (!m || m < cutoff || (pid && !P(pid))) { sent.push(k); continue; }
        if (!cfg.cl?.[L]) { keep.push(k); continue; }
        const g = `${t}|${L}|${m}|${t === "c" ? a : ""}`; if (!groups.has(g)) groups.set(g, { t, L, m, f: t === "c" ? a : "", pids: [], keys: [] });
        const G = groups.get(g); if (pid && !G.pids.includes(pid)) G.pids.push(pid); G.keys.push(k);
      }
      for (const G of groups.values()) {
        const data = G.t === "c" ? await window.MPPDF.coverData(G.pids, G.m, G.f) : await window.MPPDF.data(G.pids, G.m);
        const env = await I.seal(data, cfg.cl[G.L].k);
        const name = new Date().toISOString().replace(/[-:.]/g, "").replace("T", "-") + "-" + I.b64u(crypto.getRandomValues(new Uint8Array(4)));
        const r = await I.gh(cfg.r, cfg.t, "PUT", `/contents/inbox/${G.L}/${G.m}/${name}.json`, { message: "REPORTS record", content: I.b64(new TextEncoder().encode(JSON.stringify(env))) });
        if (!r.ok) throw Object.assign(new Error(I.words(r)), { r });
        sent.push(...G.keys);
      }
      q.items = q.items.filter(k => !sent.includes(k)); setLast({ ok: 1, n: groups.size, waiting: keep.length });
    } catch (e) {
      q.items = q.items.filter(k => !sent.includes(k)); setLast({ err: e.message || String(e) }); schedule(5 * 60e3);
    } finally { busy = false; await save(); draw(); }
  }
  function setLast(o) { q.last = { at: new Date().toISOString(), ...o }; }

  /* ---------- connecting: the clinic QR from REPORTS Admin ---------- */
  async function connect(text) {
    const c = I.uncode("MPI1.", text);
    if (!c || !c.r || !c.t || !c.c || !Array.isArray(c.k) || !c.k.length || !I.CLN[c.c]) { alert("This is not a REPORTS setup code. Ask your admin to show the clinic QR again."); return false; }
    if (!confirm(`Send your records for ${I.CLN[c.c].split(",")[0]} automatically to REPORTS Admin?\n\nThey are locked on this phone, so only your admin's laptop can open them. They also stay on this phone.`)) return false;
    const r = await I.gh(c.r, c.t, "GET", "");
    if (!r.ok) { alert("Could not connect: " + I.words(r)); return false; }
    if (r.j && r.j.private === false) { alert("The inbox repository is public, so nothing will be sent. Ask your admin to make it private."); return false; }
    cfg = { r: c.r, t: c.t, cl: { ...(cfg?.r === c.r ? cfg.cl : {}), [c.c]: { k: c.k.map(x => ({ kid: x.kid, pub: x.pub, n: String(x.n || "").slice(0, 60) })), at: new Date().toISOString() } }, at: new Date().toISOString() };
    await db.doc(CFG).set(cfg);
    /* first time: send the last four weeks of this clinic's records */
    const S = window.MP?.S || { patients: {}, sessions: {} }, m0 = mon(ymd(new Date(Date.now() - 21 * 864e5)));
    Object.values(S.sessions).forEach(s => { const p = S.patients[s.patientId]; if (p && letter(p) === c.c && s.date >= m0) { const k = s.cover || coverOf(p) ? `c|${s.cover || coverOf(p)}|${p.id}|${mon(s.date)}` : `w|${p.id}|${mon(s.date)}`; if (!q.items.includes(k)) q.items.push(k); } });
    q.items.push(`l||${mon(today())}`); await save();
    toast(`✅ Automatic sending is on for ${I.CLN[c.c].split(",")[0]}`); window.VIBE?.confetti?.(90); draw(); schedule(800);
    return true;
  }
  async function off() {
    if (!confirm("Stop sending automatically? Your records stay on this phone, and you can share the weekly PDF on WhatsApp instead.")) return;
    cfg = null; q = { items: [], last: null }; await db.doc(CFG).delete(); await save(); draw(); toast("Automatic sending is off");
  }
  async function scan() {
    if (!("BarcodeDetector" in window) || !navigator.mediaDevices?.getUserMedia) { const t = prompt("This phone can't scan inside the app. Scan the QR with the phone's camera instead, or paste the setup code here:"); if (t) connect(t); return; }
    const d = document.createElement("dialog"); d.className = "cvdlg"; d.setAttribute("aria-labelledby", "obT");
    d.innerHTML = `<div class="ch"><h2 id="obT">Scan your clinic's QR</h2><button class="btn" id="obX" type="button">Close</button></div><video id="obV" playsinline muted style="width:100%;border-radius:14px;background:#000;aspect-ratio:1;object-fit:cover"></video><p class="note" aria-live="polite" id="obM">Point the camera at the QR on the admin laptop.</p>`;
    document.body.append(d); d.showModal();
    let stream = null, stop = false; const end = () => { stop = true; stream?.getTracks().forEach(t => t.stop()); d.close(); d.remove(); };
    d.querySelector("#obX").onclick = end; d.addEventListener("cancel", end);
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } }); const v = d.querySelector("#obV"); v.srcObject = stream; await v.play();
      const det = new BarcodeDetector({ formats: ["qr_code"] });
      const loop = async () => { if (stop) return; try { const r = await det.detect(v); const hit = r.find(x => /MPI1\./.test(x.rawValue || "")); if (hit) { end(); return connect(hit.rawValue); } } catch {} setTimeout(loop, 280); };
      loop();
    } catch { d.querySelector("#obM").textContent = "The camera could not be opened. Allow the camera for this app, or paste the setup code instead."; }
  }

  /* ---------- the box in My account ---------- */
  function ago(iso) { const m = Math.round((Date.now() - new Date(iso)) / 6e4); return m < 1 ? "just now" : m < 60 ? m + " min ago" : m < 1440 ? Math.round(m / 60) + " h ago" : new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" }); }
  function draw() {
    const acc = document.getElementById("account"); if (!acc) return;
    let box = document.getElementById("obBox"); if (!box) { box = document.createElement("div"); box.id = "obBox"; box.className = "appbox"; acc.append(box); box.onclick = e => { const a = e.target.closest("[data-ob]")?.dataset.ob; if (a === "scan") scan(); if (a === "paste") { const t = prompt("Paste the setup code from REPORTS Admin:"); if (t) connect(t); } if (a === "now") { flush(); toast("Sending…"); } if (a === "off") off(); }; }
    const L = q.last, n = q.items.length, cls = cfg ? Object.keys(cfg.cl || {}).map(k => I.CLN[k]?.split(",")[0]).filter(Boolean).join(", ") : "";
    box.innerHTML = cfg ? `<h3>📡 Automatic sending · on</h3><p class="note">${esc(cls)}: records go to REPORTS Admin by themselves, locked so only the admin laptop can open them.</p>
      <p class="note" aria-live="polite">${busy ? "Sending now…" : L?.err ? `⚠️ Last try ${ago(L.at)}: ${esc(L.err)}` : L?.wait ? "Waiting for internet…" : L?.at ? `Last sent ${ago(L.at)}` : "Nothing sent yet"}${n ? ` · ${n} waiting` : ""}</p>
      <div class="row"><button class="btn" data-ob="now" type="button">Send now</button><button class="btn ghost" data-ob="scan" type="button">Add a clinic</button><button class="btn ghost" data-ob="off" type="button">Turn off</button></div>`
      : `<h3>📡 Automatic sending · off</h3><p class="note">Scan your clinic's QR from REPORTS Admin once. After that, records go to the admin by themselves and you don't need to send PDFs.</p>
      <div class="row"><button class="btn red" data-ob="scan" type="button">📷 Scan clinic QR</button><button class="btn ghost" data-ob="paste" type="button">Paste setup code</button></div>`;
  }

  (async () => {
    db = await window.claude.use("db");
    try { const a = await db.doc(CFG).get(); cfg = a.exists ? a.data() : null; const b = await db.doc(Q).get(); if (b.exists) q = { items: [], last: null, ...b.data() }; } catch {}
    if (document.readyState === "loading") await new Promise(r => addEventListener("DOMContentLoaded", r));
    draw();
    const fromLink = delay => { const h = (location.hash + "&").match(/inbox=(MPI1\.[A-Za-z0-9_-]+)/); if (!h) return; try { history.replaceState(null, "", location.pathname + location.search); } catch {} setTimeout(() => connect(h[1]), delay); };
    fromLink(1200); addEventListener("hashchange", () => fromLink(300));
    addEventListener("online", () => schedule(1500));
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") schedule(2500); });
    if (cfg && q.items.length) schedule(5000);
  })();
  window.MPO = { flush, connect, status: () => ({ cfg: !!cfg, waiting: q.items.length, last: q.last }) };
})();
