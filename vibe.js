/* MotionPlus Records — welcome intro + confetti (visual only). */
(() => {
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = i => document.getElementById(i);
/* confetti */
const cv = $("confetti"), cx = cv.getContext("2d");
let parts = [], raf = 0;
const COLS = ["#ff3b47", "#ffd400", "#39d0ff", "#2fe39a", "#ff8a3d", "#ffffff"];
function size() { cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio; }
addEventListener("resize", size); size();
function confetti(n = 80) {
  if (reduce) return;
  for (let i = 0; i < n; i++) parts.push({ x: innerWidth / 2 + (Math.random() - .5) * innerWidth * .4, y: innerHeight * .35, vx: (Math.random() - .5) * 14, vy: -Math.random() * 13 - 4, r: Math.random() * 6 + 3, c: COLS[i % COLS.length], a: Math.random() * 6, va: (Math.random() - .5) * .3, life: 140 + Math.random() * 60 });
  if (!raf) raf = requestAnimationFrame(tick);
}
function tick() {
  const d = devicePixelRatio; cx.clearRect(0, 0, cv.width, cv.height);
  parts = parts.filter(p => p.life-- > 0 && p.y < innerHeight + 40);
  for (const p of parts) { p.vy += .32; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.a += p.va; cx.save(); cx.translate(p.x * d, p.y * d); cx.rotate(p.a); cx.fillStyle = p.c; cx.globalAlpha = Math.min(1, p.life / 40); cx.fillRect(-p.r * d, -p.r * .45 * d, p.r * 2 * d, p.r * .9 * d); cx.restore(); }
  raf = parts.length ? requestAnimationFrame(tick) : (cx.clearRect(0, 0, cv.width, cv.height), 0);
}
/* intro */
const LINES = [
  ["Hey team 👋", ""],
  ["Welcome to the <span class=grad>future of physiotherapy</span>", "MotionPlus Records — built for you."],
  ["Every session you record", "becomes tomorrow's breakthrough."],
  ["Be proud. You're part of this <span class=grad>mighty change.</span>", ""],
  ["Move better. Recover stronger. <span class=grad>Live better.</span>", "— Dr. Syson Jose, Founder"]
];
function intro(done) {
  const box = $("intro"), fx = $("introFx"), g = fx.getContext("2d"); box.hidden = false;
  let W, H, stars = [], t0 = performance.now(), run = true, timers = [];
  const rs = () => { W = fx.width = innerWidth * devicePixelRatio; H = fx.height = innerHeight * devicePixelRatio; stars = Array.from({ length: 160 }, () => ({ x: Math.random() - .5, y: Math.random() - .5, z: Math.random() })); };
  rs(); addEventListener("resize", rs);
  const draw = now => {
    if (!run) return; const t = (now - t0) / 1000;
    g.fillStyle = "rgba(3,5,11,.35)"; g.fillRect(0, 0, W, H);
    const gr = g.createRadialGradient(W * .5, H * .45, 0, W * .5, H * .45, Math.max(W, H) * .6); gr.addColorStop(0, `rgba(255,59,71,${.10 + .05 * Math.sin(t * 1.3)})`); gr.addColorStop(1, "rgba(3,5,11,0)"); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (const s of stars) { s.z -= reduce ? 0 : .004; if (s.z <= .02) { s.z = 1; s.x = Math.random() - .5; s.y = Math.random() - .5; } const k = .5 / s.z, x = W / 2 + s.x * W * k, y = H / 2 + s.y * H * k, r = (1 - s.z) * 2.6 * devicePixelRatio; g.fillStyle = s.x > 0 ? (s.y > 0 ? "#ffd400" : "#ff3b47") : "#39d0ff"; g.globalAlpha = 1 - s.z; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    g.globalAlpha = 1; requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
  const lines = $("inLines"), start = $("inStart"), goB = $("inGo");
  const finish = () => { run = false; timers.forEach(clearTimeout); box.hidden = true; removeEventListener("resize", rs); done?.(); };
  const play = () => {
    start.hidden = true; try { navigator.vibrate?.(30); } catch {}
    LINES.forEach(([a, b], i) => timers.push(setTimeout(() => { lines.innerHTML = `<div class="in-line">${a}${b ? `<small>${b}</small>` : ""}</div>`; if (i === 1) confetti(90); }, i * 2600)));
    timers.push(setTimeout(() => { goB.hidden = false; confetti(160); try { navigator.vibrate?.([30, 50, 30]); } catch {} }, LINES.length * 2600));
  };
  start.onclick = play; goB.onclick = finish; $("inSkip").onclick = finish;
  lines.innerHTML = '<div class="in-line" style="font-size:clamp(20px,3vw,28px)">MotionPlus Physio presents</div>';
}
window.VIBE = { confetti, intro };
})();
