/* REPORTS rehab profiles — shared by the phone app, REPORTS Admin and the Brain.
   One frame for every patient (the after-therapy wrap-up), with what is inside each card set by the
   patient's condition profile. Plain data and HTML strings: no names, no network, no AI. */
(() => {
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const has = v => v !== "" && v !== undefined && v !== null;
const STAGE = ["Acute (under 6 weeks)", "Subacute (6 weeks to 6 months)", "Chronic (over 6 months)"];
const SEV3 = ["Mild", "Moderate", "Severe"];

/* ---------- the 9 condition profiles ---------- */
const PROFILES = {
  stroke: { name: "Stroke & adult neuro", icon: "🧠", pain: 1, help: 1,
    lad: { name: "Walking level (FAC)", short: "FAC", o: [[0, "Can't walk, or needs 2 people"], [1, "Walks with continuous help"], [2, "Walks with light help"], [3, "Walks with supervision"], [4, "Walks alone on level ground"], [5, "Walks alone everywhere, stairs too"]] },
    reps: ["Steps", "Sit-to-stands", "Reaches with the weak arm"],
    tests: [["10 m walk", "s"], ["TUG", "s"], ["Standing time", "min"]],
    aid: ["None", "Walker", "Quad stick", "Stick", "AFO / orthosis", "Wheelchair", "Arm sling"],
    pat: ["Knee hyperextension", "Hip hiking", "Circumduction", "Trunk lean", "Arm held bent", "Ignores the weak side", "Foot drop", "Short steps"],
    safe: ["Fall or near fall", "BP high or low", "Dizzy", "Shoulder pain", "Seizure"],
    first: ["Sat alone", "Stood alone", "First steps", "Walked with a stick", "Walked without help", "Climbed a stair", "Held a cup with the weak hand", "Walked outside"],
    cues: ["Verbal", "Demonstration", "Touch / tapping", "Mirror", "Music / rhythm", "Game / target"],
    equip: ["Parallel bars", "Treadmill", "Body-weight support", "Tilt table", "Electrical stimulation", "Mirror therapy", "Balance board"],
    lvl: ["Independent", "Light help", "Moderate help", "Full help", "With walker", "With stick", "In parallel bars", "Body-weight support 30%"],
    retest: ["Berg balance, 10 m walk and FAC", 28], sev: ["Severity", SEV3] },
  sci: { name: "Spinal cord injury", icon: "🦽", pain: 1, help: 1,
    lad: { name: "Transfers", short: "Transfers", o: [[0, "Fully dependent"], [1, "2 people help"], [2, "1 person, a lot of help"], [3, "1 person, light help"], [4, "Supervision only"], [5, "Alone, with a board or aid"], [6, "Alone, no aid"]] },
    reps: ["Transfers", "Pressure-relief lifts", "Steps with orthosis"],
    tests: [["Sitting balance time", "s"], ["Standing time", "min"], ["Transfer time", "s"]],
    aid: ["None", "Wheelchair", "Transfer board", "KAFO / orthosis", "Walker", "Standing frame", "Hoist"],
    pat: ["Trunk collapse", "Knee buckling", "Spasms", "Poor sitting balance", "Shoulder overuse"],
    safe: ["Skin or pressure area", "BP spike with headache", "Spasms", "Fall or near fall", "Dizzy on sitting up", "Bladder or bowel accident"],
    first: ["Sat unsupported", "Transferred alone", "First stand", "First steps with orthosis", "Pushed the wheelchair alone", "Dressed alone"],
    cues: ["Verbal", "Demonstration", "Touch", "Mirror", "Game / target"],
    equip: ["Tilt table", "Standing frame", "Parallel bars", "Body-weight support", "Electrical stimulation", "Mat"],
    lvl: ["Independent", "Light help", "Moderate help", "Full help", "With board", "With orthosis", "In standing frame"],
    retest: ["ASIA check, sitting balance and transfers", 28],
    sev: ["ASIA grade", ["A · complete", "B · sensory incomplete", "C · motor incomplete", "D · motor incomplete, stronger", "E · normal"]] },
  cp: { name: "CP & child development", icon: "🧒", help: 1,
    lad: { name: "Milestone ladder", short: "Milestone", o: [[0, "Head control"], [1, "Rolling"], [2, "Sitting with support"], [3, "Sitting alone"], [4, "Crawling"], [5, "Pulls to stand"], [6, "Standing alone"], [7, "Cruising"], [8, "Walking with help"], [9, "Walking alone"], [10, "Stairs"], [11, "Running and jumping"]] },
    reps: ["Steps", "Squats / sit-to-stands", "Rolls", "Reaches"],
    tests: [["Sitting time", "s"], ["Standing time", "s"], ["10 m walk", "s"]],
    aid: ["None", "AFO", "Walker", "Gait trainer", "Standing frame", "Special seating", "Wheelchair / buggy"],
    pat: ["Toe walking", "Scissoring", "Crouch", "W-sitting", "Head lag", "Fisted hands", "Arching back"],
    safe: ["Seizure", "Fall", "Crying, very upset", "Breathing difficulty"],
    first: ["Held head up", "Rolled over", "Sat alone", "Crawled", "Stood alone", "First steps", "Walked alone", "Climbed stairs", "Jumped"],
    cues: ["Verbal", "Demonstration", "Touch / handling", "Toy / game", "Music / song", "Parent helping"],
    equip: ["Therapy ball", "Bench / roll", "Standing frame", "Treadmill", "Suit therapy", "Swing"],
    fam: ["Parent present", "Parent practised in the session"],
    lvl: ["Independent", "Light help", "Moderate help", "Full help", "With walker", "With AFO", "On the ball"],
    retest: ["GMFM / milestone check and GMFCS", 28], sev: ["GMFCS level", ["I", "II", "III", "IV", "V"]] },
  asd: { name: "Autism & sensory", icon: "🧩",
    states: { name: "Regulation", o: ["Over-excited", "Just right", "Low / flat"] },
    reps: ["Tasks finished", "Calm transitions"],
    tests: [["Attention at a table task", "min"]],
    patName: "Triggers and sensory signs",
    pat: ["Seeks movement", "Avoids touch", "Covers ears (noise)", "Upset by crowd", "Hard to change activity", "Hard to wait"],
    safe: ["Meltdown", "Hit or hurt self", "Hit or hurt others", "Ran off / unsafe", "Fall"],
    first: ["Tolerated a new texture", "Waited for a turn", "Followed a 2-step instruction", "Sat through a task", "Played with another child", "Calm transition"],
    cues: ["Visual schedule", "Timer", "First–then", "Music", "Deep pressure", "Quiet space", "Demonstration"],
    equip: ["Swing", "Trampoline", "Ball pit", "Weighted vest / blanket", "Tactile bins", "Obstacle course"],
    fam: ["Parent present", "Parent practised in the session"],
    lvl: ["Independent", "With prompts", "With help", "Short version"],
    retest: ["Sensory profile and goals check", 28], sev: ["Support level", SEV3] },
  speech: { name: "Speech & language", icon: "💬",
    lad: { name: "Prompt level", short: "Prompts", o: [[0, "Physical help"], [1, "Verbal prompt"], [2, "Gesture prompt"], [3, "Independent"]] },
    mode: ["Speech", "Sign", "Pictures / AAC", "Gestures"],
    reps: ["Words or phrases said", "Conversation turns"],
    tests: [["Attention", "min"], ["New words this week", "words"]],
    patName: "Speech signs seen",
    pat: ["Sound swaps", "Unclear speech", "Echoing words", "Stammering", "Drooling", "Very quiet"],
    safe: ["Meltdown", "Choking or coughing on food"],
    first: ["First word", "First 2-word phrase", "Said own name", "Asked for something", "Used AAC to request", "Answered a question"],
    cues: ["Modelling", "Pictures", "Gesture", "Choices", "Song", "Mirror"],
    equip: ["AAC device / app", "Picture cards", "Mirror", "Oral motor tools", "Books and toys"],
    fam: ["Parent present", "Parent practised in the session"],
    lvl: ["Independent", "With a model", "With a gesture", "With physical help"],
    retest: ["Language screen and goals check", 28], sev: ["Severity", SEV3] },
  ortho: { name: "Sports & ortho", icon: "🏃", pain: 1, help: 1, rpe: 1,
    lad: { name: "Return-to-activity stage", short: "Stage", o: [[1, "Protect and rest"], [2, "Walking and daily activities"], [3, "Strength and light jogging"], [4, "Agility and sport drills"], [5, "Full training"], [6, "Back to sport or full activity"]] },
    reps: ["Reps of the main exercise", "Steps"],
    tests: [["Knee bend", "°"], ["Single-leg hop", "cm"], ["TUG", "s"]],
    aid: ["None", "Crutches", "Walker", "Stick", "Brace", "Taping"],
    pat: ["Knee falls inward", "Limping", "Hip drop", "Quad lag", "Guarding / stiffness", "Avoids loading"],
    safe: ["Swelling", "Pain flare", "Fall", "Wound problem"],
    first: ["Full knee bend", "Walked without crutches", "Stairs normally", "First jog", "First jump", "Back to sport"],
    cues: ["Verbal", "Demonstration", "Mirror", "Video", "Touch"],
    equip: ["Cycle", "Treadmill", "Weights", "Resistance band", "Balance board", "TENS / IFT", "Ultrasound"],
    lvl: ["Body weight", "1 kg", "2 kg", "5 kg", "Red band", "Green band", "Blue band", "Assisted"],
    retest: ["Range, strength and function score", 28], sev: ["Severity", SEV3] },
  onc: { name: "Cancer rehab", icon: "🎗️", pain: 1, fat: 1,
    lad: { name: "Daily activity (ECOG)", short: "ECOG", inv: 1, o: [[0, "Fully active"], [1, "Light activity, light work"], [2, "Up and about, can't work"], [3, "In bed or chair over half the day"], [4, "In bed or chair all day"]] },
    clear: ["Yes", "Modified", "Not today"], why: ["Low blood counts", "Fever", "Unwell", "Just after chemo", "Doctor said rest"],
    txw: ["Chemo", "Radiation", "Surgery recovery", "Hormone / targeted", "None"],
    prec: ["Bone metastasis: no heavy load", "Lymphoedema", "Port or line in place", "Clot risk"],
    reps: ["Sit-to-stands", "Steps"],
    tests: [["6-minute walk", "m"], ["30 s sit-to-stand", "reps"], ["Shoulder raise", "°"], ["Arm swelling (tape)", "cm"]],
    aid: ["None", "Stick", "Walker", "Wheelchair", "Compression sleeve"],
    pat: ["Shoulder stiffness", "Arm swelling", "Breathless on effort", "Poor balance", "Muscle wasting"],
    safe: ["Fever", "Bleeding or bruising", "Breathless", "Dizzy", "Bone pain", "Fall"],
    first: ["Raised the arm fully", "Walked to the toilet alone", "Walked outside", "Back to work", "A full day without rest"],
    cues: ["Verbal", "Demonstration", "Pacing plan", "Breathing control", "Music"],
    equip: ["Cycle", "Treadmill", "Weights", "Resistance band", "Compression", "Pulley"],
    lvl: ["Light", "Moderate", "Body weight", "1 kg", "2 kg", "Red band", "Seated"],
    retest: ["6-minute walk and ECOG", 28], stage: ["Treatment phase", ["Before surgery", "During chemo or radiation", "After surgery", "Survivor", "Palliative"]],
    sev: ["ECOG at the start", ["0", "1", "2", "3", "4"]], end: 1 },
  icu: { name: "ICU", icon: "🏥", help: 1, noHome: 1,
    lad: { name: "ICU Mobility Scale", short: "IMS", o: [[0, "Lying in bed, passive"], [1, "Exercises in bed"], [2, "Hoisted or moved to a chair"], [3, "Sitting on the edge of the bed"], [4, "Standing"], [5, "Bed to chair"], [6, "Marching on the spot"], [7, "Walking, 2+ people helping"], [8, "Walking, 1 person helping"], [9, "Walking with an aid"], [10, "Walking without help"]] },
    vent: ["Ventilator", "NIV / BiPAP", "Oxygen", "Room air"],
    rass: [[-5, "−5 Unrousable"], [-4, "−4 Deep sedation"], [-3, "−3 Moderate sedation"], [-2, "−2 Light sedation"], [-1, "−1 Drowsy"], [0, "0 Alert and calm"], [1, "+1 Restless"], [2, "+2 Agitated"], [3, "+3 Very agitated"], [4, "+4 Combative"]],
    vit: [["spo2", "SpO₂", "%"], ["hr", "Heart rate", "/min"], ["rr", "Breathing rate", "/min"]],
    sec: ["None", "Small", "Moderate", "Copious"],
    reps: ["Steps", "Sit-to-stands", "Minutes upright"],
    tests: [["MRC strength sum", "/60"], ["Sitting time", "min"]],
    aid: ["None", "Walker", "Hoist", "Tilt table", "Wheelchair"],
    pat: ["Weak legs", "Poor trunk control", "Breathless on effort", "Confused / delirium"],
    safeName: "Anything unusual, or stopped because",
    safe: ["Desaturation", "BP or heart rhythm change", "Line or tube problem", "Patient distress", "Fall"],
    first: ["Sat on the edge of the bed", "First stand", "First steps", "Off the ventilator", "Moved out of ICU", "Walked to the door"],
    cues: ["Verbal", "Demonstration", "Touch"],
    equip: ["Bed cycle", "Tilt table", "Incentive spirometer", "Hoist", "Walker"],
    lvl: ["In bed", "Edge of bed", "With 2 people", "With 1 person", "With walker", "Independent"],
    fam: ["Family present", "Family taught today"],
    retest: ["MRC strength sum score", 7], sev: ["Severity", SEV3], end: 1 },
  coma: { name: "Coma & low response", icon: "🌙", noEng: 1, noHome: 1,
    lad: { name: "Best response today", short: "Response", o: [[0, "No response"], [1, "Eyes open"], [2, "Looks towards sound"], [3, "Tracks with the eyes"], [4, "Follows a simple command"], [5, "Yes/no response"]] },
    stim: [["voice", "Family voice"], ["music", "Music"], ["touch", "Touch"], ["visual", "Visual"], ["move", "Movement"]],
    tests: [["Eyes open", "min"], ["Tilt table angle", "°"], ["Tilt table time", "min"]],
    reps: [],
    patName: "Body signs seen",
    pat: ["Stiff joints", "Increased tone", "Contracture risk", "Pressure area risk"],
    safe: ["Sudden storm (HR, BP, sweating)", "Seizure", "Desaturation", "Aspiration risk", "Skin or pressure area"],
    first: ["Opened eyes to voice", "Tracked with the eyes", "Followed a command", "First yes or no", "Sat with support 30 min"],
    cues: [], equip: ["Tilt table", "Splints", "Positioning wedges", "Air mattress"],
    fam: ["Family present", "Family did the stimulation programme"],
    lvl: ["Passive", "Assisted", "With support"],
    retest: ["CRS-R", 14], sev: ["Severity", SEV3], end: 1 }
};
const STIMR = [["N", "None"], ["R", "Reflex"], ["P", "Purposeful"]];
const DX = {
  ped: [["Cerebral palsy", "cp"], ["Developmental delay", "cp"], ["Down syndrome", "cp"], ["Muscular dystrophy", "cp"], ["Spina bifida", "cp"], ["Erb's palsy / brachial plexus", "cp"], ["Torticollis", "cp"], ["Toe walking", "cp"], ["Autism (motor and sensory)", "asd"], ["Other child condition", "cp"]],
  si: [["Autism", "asd"], ["ADHD", "asd"], ["Sensory processing difficulty", "asd"], ["Developmental delay", "asd"], ["Learning difficulty", "asd"], ["Other", "asd"]],
  st: [["Speech and language delay", "speech"], ["Autism (communication)", "speech"], ["Articulation difficulty", "speech"], ["Stammering", "speech"], ["Hearing loss", "speech"], ["Cleft lip and palate", "speech"], ["Aphasia after stroke", "speech"], ["Other", "speech"]],
  neuro: [["Stroke", "stroke"], ["Brain injury", "stroke"], ["Parkinson's disease", "stroke"], ["Multiple sclerosis", "stroke"], ["GBS / neuropathy", "stroke"], ["Spinal cord injury", "sci"], ["Other neuro condition", "stroke"]],
  sports: [["ACL / ligament injury", "ortho"], ["Meniscus injury", "ortho"], ["Knee replacement", "ortho"], ["Hip replacement", "ortho"], ["Fracture", "ortho"], ["Ankle sprain", "ortho"], ["Low back pain", "ortho"], ["Neck pain", "ortho"], ["Frozen shoulder", "ortho"], ["Rotator cuff / shoulder", "ortho"], ["Tendinopathy / tennis elbow", "ortho"], ["Other", "ortho"]],
  onc: [["Breast cancer", "onc"], ["Head and neck cancer", "onc"], ["Blood cancer", "onc"], ["Bone cancer / sarcoma", "onc"], ["Lung cancer", "onc"], ["Bowel or abdominal cancer", "onc"], ["Brain tumour", "onc"], ["Other cancer", "onc"]],
  icu: [["On a ventilator", "icu"], ["After major surgery", "icu"], ["Sepsis / critical illness", "icu"], ["Breathing failure", "icu"], ["Heart ICU", "icu"], ["Coma", "coma"], ["Unresponsive wakefulness (vegetative)", "coma"], ["Minimally conscious", "coma"], ["Other", "icu"]]
};
/* therapy fields added for the new profiles (the phone app merges these into its own list) */
const FIELDS = {
  onc: { name: "Oncology Rehab", c: "o", col: "#d6458b", acts: ["Aerobic exercise", "Strengthening", "Shoulder mobility", "Lymphoedema care", "Breathing exercises", "Balance training", "Energy conservation advice", "Scar and tissue care", "Relaxation", "Home program given", "Education"], meas: [["Participation", "part"]], ex: 1, pain: 1 },
  icu: { name: "Critical Care (ICU & coma)", c: "n", col: "#7d8aa3", acts: ["Positioning", "Chest physiotherapy", "Airway clearance / suction", "Breathing exercises", "Incentive spirometry", "Passive ROM, all joints", "Active exercises in bed", "Sitting at the edge of the bed", "Standing", "Walking", "Tilt table", "Splints on", "Skin check", "Sensory stimulation", "Family education"], meas: [], ex: 1 }
};
const FIELD_PROFILE = { ped: "cp", si: "asd", st: "speech", neuro: "stroke", sports: "ortho", onc: "onc", icu: "icu" };
const GOALT = [["restore", "Restore", "Get better"], ["maintain", "Maintain", "Prevent decline"], ["comfort", "Comfort", "Ease symptoms, keep dignity"]];
const CONSENT_BY = ["Patient", "Family", "Legal guardian"];
const TOL = ["Full plan done", "Needed rest breaks", "Tired, stopped early", "Unwell"];
const ENG = ["Keen", "Cooperative", "Needed coaxing", "Refused"];
const HOME = ["Done daily", "Sometimes", "Not done", "Not given"];
const HOW = ["Easy", "OK", "Hard", "Couldn't"];
const VS = [["Harder", "↑ Harder"], ["Same", "= Same"], ["Easier", "↓ Easier"]];
const RANGES = ["1–10", "10–30", "30–60", "60–100", "100+"];
const REGIONS = [["head", "Head and neck"], ["trunk", "Trunk"], ["rarm", "Right arm"], ["larm", "Left arm"], ["rhip", "Right hip"], ["lhip", "Left hip"], ["rknee", "Right knee"], ["lknee", "Left knee"], ["rank", "Right ankle"], ["lank", "Left ankle"]];
const HELP = { L: "light", M: "moderate", F: "full" };
const GP = ["Worse", "Same", "Partly", "Met", "Beyond"];
const USE = ["No", "Sometimes", "Yes"];
const FACES = [[1, "😞", "Much worse"], [2, "🙁", "A bit worse"], [3, "😐", "Same"], [4, "🙂", "A bit better"], [5, "😄", "Much better"]];
const PLAN = [["keep", "Keep"], ["progress", "Progress"], ["change", "Change"], ["stop", "Stop"]];
const CLOSE = ["Goals met", "Plateau", "Moved away", "Cost", "Stopped coming", "Referred elsewhere", "Passed away"];
const RESULT = ["Much better", "Better", "Same", "Worse"];
const NOP = "No problems";

/* ---------- which profile ---------- */
function profileOf(p) {
  if (!p) return "stroke";
  if (PROFILES[p.pf]) return p.pf;
  const d = String(p.diagnosis || "") + " " + String(p.dxk || "");
  if (/\bcoma\b|vegetat|unrespons|minimally consc/i.test(d)) return "coma";
  if (p.field === "icu") return "icu";
  if (/cancer|onco|tumou?r|carcinoma|sarcoma|leuk|lymphoma|mastectom/i.test(d) || p.field === "onc") return "onc";
  if (p.field === "neuro" && /spinal|\bsci\b|parapleg|tetrapleg|quadripleg|cauda/i.test(d)) return "sci";
  if (p.field === "ped" && /autis|\basd\b/i.test(d)) return "asd";
  return FIELD_PROFILE[p.field] || "stroke";
}
const prof = p => PROFILES[profileOf(p)];
const dxList = field => DX[field] || [];

/* ---------- the wrap-up record (stored on the session as s.w) ---------- */
const blank = () => ({ goal: [], help: {}, cues: [], equip: [], set: "", aid: [], lad: "", st0: "", st1: "", reps: {}, tests: {}, tol: "", eng: "", pat: [], safe: [NOP], first: [], home: "", pain0: "", fat0: "", fat1: "", clear: "", why: [], txw: [], prec: [], vent: "", rass: "", vit: {}, sec: "", stim: {}, fam: [], mode: [], rpe: "", retest: false, oth: {} });
const fill = w => { const b = blank(); w = w && typeof w === "object" ? w : {}; for (const k of Object.keys(b)) if (w[k] === undefined) w[k] = b[k]; return w; };
/* last session's steady choices carry over; scores, levels, safety and firsts are always fresh */
const carry = pw => { const w = blank(); if (!pw) return w; ["goal", "cues", "equip", "aid", "txw", "prec", "mode"].forEach(k => { if (Array.isArray(pw[k])) w[k] = [...pw[k]]; }); w.help = { ...(pw.help || {}) }; w.set = pw.set || ""; w.vent = pw.vent || ""; return w; };
const MULTI = ["goal", "cues", "equip", "aid", "pat", "safe", "first", "why", "txw", "prec", "fam", "mode"];
const SINGLE = ["tol", "eng", "home", "clear", "vent", "rass", "sec", "rpe", "lad", "st0", "st1", "pain0", "fat0", "fat1"];
function tap(d, g, v) {
  const w = d.w = fill(d.w); let first = false;
  if (g === "help") { const c = w.help[v] || ""; const n = { "": "L", L: "M", M: "F", F: "" }[c]; if (n) w.help[v] = n; else delete w.help[v]; return { first }; }
  if (g === "stim") { const [k, r] = v.split(":"); if (w.stim[k] === r) delete w.stim[k]; else w.stim[k] = r; return { first }; }
  if (g === "reps") { const i = v.indexOf("|"), k = v.slice(0, i), r = v.slice(i + 1); if (w.reps[k] === r) delete w.reps[k]; else w.reps[k] = r; return { first }; }
  if (g === "retest") { w.retest = !w.retest; return { first }; }
  if (g === "other") { if (Object.prototype.hasOwnProperty.call(w.oth, v)) delete w.oth[v]; else w.oth[v] = ""; return { first }; }
  if (MULTI.includes(g)) {
    const a = w[g] || (w[g] = []), i = a.indexOf(v);
    if (i >= 0) a.splice(i, 1); else { a.push(v); if (g === "first") first = true; }
    if (g === "safe") { if (v === NOP && a.includes(NOP)) w.safe = [NOP]; else if (v !== NOP) w.safe = w.safe.filter(x => x !== NOP); }
    return { first };
  }
  if (SINGLE.includes(g)) { const cur = String(w[g] ?? ""); w[g] = cur === String(v) ? "" : (/^(lad|rass|rpe|pain0|fat0|fat1)$/.test(g) ? Number(v) : v); if (g === "clear" && w.clear !== "Not today" && w.clear !== "Modified") w.why = []; return { first }; }
  return { first };
}
function input(d, g, k, v) {
  const w = d.w = fill(d.w); v = String(v ?? "").slice(0, 200);
  if (g === "reps") { if (v.trim()) w.reps[k] = v.trim(); else delete w.reps[k]; }
  else if (g === "tests") { if (v.trim()) w.tests[k] = v.trim(); else delete w.tests[k]; }
  else if (g === "vit") { if (v.trim()) w.vit[k] = v.trim(); else delete w.vit[k]; }
  else if (g === "oth") w.oth[k] = v;
  else if (g === "set") w.set = v;
}
/* clean up before saving: drop empty "Other" boxes */
function tidy(w) { w = fill(JSON.parse(JSON.stringify(w || {}))); Object.keys(w.oth).forEach(k => { if (!String(w.oth[k] || "").trim()) delete w.oth[k]; else w.oth[k] = String(w.oth[k]).trim(); }); return w; }

/* ---------- completeness: what makes a full record ---------- */
function needs(p) {
  const P = prof(p), n = [];
  n.push(["done", "Treatment or exercise", 0]);
  if (P.lad) n.push(["lad", P.lad.short === "Response" ? "Best response" : "Best level", 1]);
  if (P.states) n.push(["st1", "State on leaving", 1]);
  n.push(["tol", "Tolerance", 2]);
  if (!P.noEng) n.push(["eng", "Engagement", 2]);
  n.push(["safe", "Safety", 2]);
  if (!P.noHome) n.push(["home", "Home carry-over", 3]);
  return n;
}
function complete(p, s) {
  if (!s || s.attendance !== "Present") return { ok: true, miss: [], pct: 100, n: 0, of: 0 };
  const w = fill(s.w ? JSON.parse(JSON.stringify(s.w)) : null), N = needs(p);
  const okOf = k => k === "done" ? !!(Object.values(s.acts || {}).some(Boolean) || (s.exercises || []).some(x => (x.name || "").trim())) : k === "safe" ? !!(w.safe && w.safe.length) && !!s.w : has(w[k]);
  const miss = N.filter(([k]) => !okOf(k)).map(([k, l, step]) => [l, step, k]);
  return { ok: !miss.length, miss, pct: Math.round((N.length - miss.length) * 100 / N.length), n: N.length - miss.length, of: N.length };
}
const stepDone = (p, d, step) => { const c = complete(p, d); return !c.miss.some(m => m[1] === step); };

/* ---------- re-test every 4 weeks (ICU weekly, coma every 2 weeks) ---------- */
const daysBetween = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5);
function retestDue(p, sessions, td) {
  const P = prof(p); if (!P.retest || p.active === false) return null;
  const own = (sessions || []).filter(s => s.patientId === p.id && s.attendance === "Present").sort((a, b) => a.date.localeCompare(b.date));
  if (!own.length) return null;
  /* counted from the last re-test, or from the first wrap-up recorded with these cards */
  const lastRe = [...own].reverse().find(s => s.w?.retest && s.date < td) || null, fw = own.find(s => s.w);
  if (!lastRe && !fw) return { what: P.retest[0], every: P.retest[1], days: 0, due: false, last: "" };
  const base = lastRe ? lastRe.date : fw.date;
  const days = daysBetween(base, td), every = P.retest[1];
  return { what: P.retest[0], every, days, due: days >= every, last: lastRe?.date || "" };
}

/* ---------- small HTML builders ---------- */
const sec = (t, note = "") => `<div class="sec">${esc(t)}${note ? ` <span class="note">${note}</span>` : ""}</div>`;
const chipsH = (g, opts, sel, multi, cls = "") => `<div class="chips">${opts.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; const on = multi ? (sel || []).map(String).includes(String(v)) : String(sel ?? "") === String(v); return `<button type="button" class="chip ${multi ? "act" : "y"} ${cls}" data-wg="${esc(g)}" data-wv="${esc(v)}" aria-pressed="${on}">${esc(l)}</button>`; }).join("")}</div>`;
const otherH = (w, g, label = "Other") => { const open = !!w.oth && Object.prototype.hasOwnProperty.call(w.oth, g); return `<div class="wother"><button type="button" class="chip ${open ? "on" : ""}" data-wg="other" data-wv="${esc(g)}" aria-pressed="${open}" aria-expanded="${open}">＋ ${esc(label)}</button>${open ? `<input data-wi="oth:${esc(g)}" value="${esc(w.oth[g])}" placeholder="Type it in a few words" aria-label="${esc(label)}: type it" maxlength="80">` : ""}</div>`; };
const lastNote = t => t ? `<small class="wlast">Last time: ${esc(t)}</small>` : "";
const ladLabel = (P, v) => { if (!P.lad || !has(v)) return ""; const o = P.lad.o.find(x => String(x[0]) === String(v)); return o ? `${o[0]} · ${o[1]}` : String(v); };

function bodyMap(w) {
  const shapes = {
    head: '<circle cx="80" cy="22" r="15"/>', trunk: '<rect x="58" y="42" width="44" height="70" rx="11"/>',
    rarm: '<rect x="35" y="44" width="18" height="72" rx="9"/>', larm: '<rect x="107" y="44" width="18" height="72" rx="9"/>',
    rhip: '<rect x="58" y="114" width="21" height="26" rx="8"/>', lhip: '<rect x="81" y="114" width="21" height="26" rx="8"/>',
    rknee: '<circle cx="68" cy="160" r="11"/>', lknee: '<circle cx="92" cy="160" r="11"/>',
    rank: '<rect x="57" y="198" width="22" height="16" rx="6"/>', lank: '<rect x="81" y="198" width="22" height="16" rx="6"/>'
  };
  const lvl = k => w.help?.[k] || "";
  const regs = REGIONS.map(([k, l]) => `<g class="hr ${lvl(k)}" data-wg="help" data-wv="${k}" role="button" tabindex="0" aria-label="${esc(l)}: ${lvl(k) ? HELP[lvl(k)] + " help" : "no help"}. Tap to change"><title>${esc(l)}</title>${shapes[k]}</g>`).join("");
  return `<div class="hwrap"><svg viewBox="0 0 160 222" class="hmap" role="group" aria-label="Body diagram: tap where you helped. Each tap goes light, moderate, full, then off">
    <rect x="63" y="140" width="10" height="10" class="hb"/><rect x="87" y="140" width="10" height="10" class="hb"/><rect x="63" y="171" width="10" height="27" class="hb"/><rect x="87" y="171" width="10" height="27" class="hb"/>
    ${regs}<text x="18" y="60" class="hl">R</text><text x="136" y="60" class="hl">L</text></svg>
    <div class="hside"><p class="note" style="margin:0 0 8px">Tap a body part: <b class="hk L">light</b> → <b class="hk M">moderate</b> → <b class="hk F">full</b> → off</p>
    ${Object.keys(w.help || {}).length ? `<div class="chips">${REGIONS.filter(([k]) => w.help[k]).map(([k, l]) => `<span class="pill hk ${w.help[k]}">${esc(l)} · ${HELP[w.help[k]]}</span>`).join("")}</div>` : '<p class="note" style="margin:0">No hands-on help marked.</p>'}</div></div>`;
}

/* every new part of the wrap-up, by name; d is the session draft, pv the last session */
function part(name, p, d, pv) {
  const P = prof(p), w = d.w = fill(d.w), lw = pv?.w || null;
  switch (name) {
    case "before":
      if (P.clear) return sec("Cleared to exercise today?", "check first") + chipsH("clear", P.clear, w.clear) + (w.clear && w.clear !== "Yes" ? `<p class="note" style="margin:10px 0 6px">Why?</p>` + chipsH("why", P.why, w.why, 1) : "") +
        sec("Treatment this week") + chipsH("txw", P.txw, w.txw, 1) + sec("Precautions today") + chipsH("prec", P.prec, w.prec, 1);
      if (P.vent) return sec("Status before the session") + chipsH("vent", P.vent, w.vent) + `<p class="note" style="margin:12px 0 6px">Sedation (RASS)</p>` + `<div class="seg wseg" data-g="rass">${P.rass.map(([v, l]) => `<button type="button" data-wg="rass" data-wv="${v}" aria-pressed="${String(w.rass) === String(v) && has(w.rass)}" title="${esc(l)}">${esc(l.split(" ")[0])}</button>`).join("")}</div>${has(w.rass) ? `<small class="wlast">${esc(P.rass.find(x => String(x[0]) === String(w.rass))?.[1] || "")}</small>` : ""}`;
      return "";
    case "goal": {
      const g = [1, 2, 3].filter(i => p["goal" + i]);
      return g.length ? sec("Goal worked on today", "tap all that apply") + chipsH("goal", g.map(i => [String(i), `Goal ${i}: ${String(p["goal" + i]).slice(0, 40)}`]), w.goal, 1) : "";
    }
    case "help": return P.help ? sec("Hands-on help", "where, and how much") + bodyMap(w) : "";
    case "stim": return P.stim ? sec("Stimulation given, and the response", "tap one per row") + `<div class="stim">${P.stim.map(([k, l]) => `<div class="srow"><b>${esc(l)}</b><div class="seg">${STIMR.map(([r, rl]) => `<button type="button" data-wg="stim" data-wv="${k}:${r}" aria-pressed="${w.stim[k] === r}">${esc(rl)}</button>`).join("")}</div></div>`).join("")}</div>` : "";
    case "cues": return P.cues?.length ? sec("Cues that worked") + chipsH("cues", P.cues, w.cues, 1) : "";
    case "equip": return P.equip?.length ? sec("Equipment and settings") + chipsH("equip", P.equip, w.equip, 1) + `<div class="f" style="margin-top:10px"><label for="wSet" class="sr">Settings</label><input id="wSet" data-wi="set:" value="${esc(w.set)}" placeholder="Settings, e.g. treadmill 1.2 km/h, body-weight support 30%, tilt 60°" maxlength="120"></div>` : "";
    case "aid": return P.aid?.length ? sec("Aid or support used") + chipsH("aid", P.aid, w.aid, 1) : "";
    case "retest": {
      const r = d._re; if (!r) return "";
      return w.retest ? `<div class="quick ok"><span>🔁 Re-test recorded today: <b>${esc(r.what)}</b>. Enter the results below or in Assessments.</span><button type="button" class="btn sm ghost" data-wg="retest" data-wv="1">Undo</button></div>`
        : r.due ? `<div class="quick due"><span>🔁 Re-test due: <b>${esc(r.what)}</b> · ${r.last ? `last done ${r.days} days ago` : `${r.days} days since the start`}</span><button type="button" class="btn sm red" data-wg="retest" data-wv="1">Done today</button></div>` : "";
    }
    case "ladder": {
      if (P.states) {
        const row = (k, t, lv) => `<div class="srow"><b>${t}</b><div class="seg">${P.states.o.map(o => `<button type="button" data-wg="${k}" data-wv="${esc(o)}" aria-pressed="${w[k] === o}">${esc(o)}</button>`).join("")}</div>${lastNote(lv)}</div>`;
        return sec("Regulation", "arrival and leaving") + `<div class="stim">${row("st0", "On arrival", lw?.st0)}${row("st1", "On leaving", lw?.st1)}</div>`;
      }
      if (!P.lad) return "";
      return sec(P.lad.short === "Response" ? P.lad.name : `Best level today · ${P.lad.name}`, P.lad.inv ? "lower is better" : "") + `<div class="lad" role="group" aria-label="${esc(P.lad.name)}">${P.lad.o.map(([v, l]) => `<button type="button" data-wg="lad" data-wv="${v}" aria-pressed="${has(w.lad) && String(w.lad) === String(v)}"><b>${v}</b><span>${esc(l)}</span>${lw && String(lw.lad) === String(v) ? '<i class="wl">last time</i>' : ""}</button>`).join("")}</div>`;
    }
    case "mode": return P.mode ? sec("How they communicated") + chipsH("mode", P.mode, w.mode, 1) : "";
    case "reps": return P.reps?.length ? sec("Repetitions today", "a range is enough") + P.reps.map(k => { const cur = w.reps[k] || "", exact = cur && !RANGES.includes(cur); return `<div class="wrow"><b>${esc(k)}</b><div class="seg">${RANGES.map(r => `<button type="button" data-wg="reps" data-wv="${esc(k)}|${r}" aria-pressed="${cur === r}">${r}</button>`).join("")}</div><input class="wnum" inputmode="numeric" data-wi="reps:${esc(k)}" value="${exact ? esc(cur) : ""}" placeholder="exact" aria-label="${esc(k)}: exact number">${lastNote(lw?.reps?.[k])}</div>`; }).join("") : "";
    case "tests": return P.tests?.length ? sec("Tests done today", "only if you did one") + `<div class="wtests">${P.tests.map(([k, u]) => `<label class="wt"><span>${esc(k)}</span><span class="wtin"><input inputmode="decimal" data-wi="tests:${esc(k)}" value="${esc(w.tests[k] || "")}" aria-label="${esc(k)} in ${esc(u)}"><i>${esc(u)}</i></span>${lastNote(lw?.tests?.[k] ? lw.tests[k] + " " + u : "")}</label>`).join("")}</div>` : "";
    case "tol": return sec("How the body took it") + chipsH("tol", TOL, w.tol);
    case "eng": return P.noEng ? "" : sec("Engagement") + chipsH("eng", ENG, w.eng);
    case "pain0": return P.pain ? sec("Pain at the start (0–10)") + `<div class="seg wseg">${Array.from({ length: 11 }, (_, i) => `<button type="button" data-wg="pain0" data-wv="${i}" aria-pressed="${has(w.pain0) && Number(w.pain0) === i}">${i}</button>`).join("")}</div>` : "";
    case "fat": return P.fat ? sec("Fatigue (0–10)", "0 = no tiredness") + ["fat0", "fat1"].map((k, j) => `<div class="wrow"><b>${j ? "At the end" : "At the start"}</b><div class="seg wseg">${Array.from({ length: 11 }, (_, i) => `<button type="button" data-wg="${k}" data-wv="${i}" aria-pressed="${has(w[k]) && Number(w[k]) === i}">${i}</button>`).join("")}</div></div>`).join("") : "";
    case "rpe": return P.rpe ? sec("Effort felt (RPE 0–10)") + `<div class="seg wseg">${Array.from({ length: 11 }, (_, i) => `<button type="button" data-wg="rpe" data-wv="${i}" aria-pressed="${has(w.rpe) && Number(w.rpe) === i}">${i}</button>`).join("")}</div>` : "";
    case "vit": return P.vit ? sec("Before and after", "from the monitor") + `<div class="vit"><span></span><b>Start</b><b>End</b>${P.vit.map(([k, l, u]) => `<span>${esc(l)} <i>${esc(u)}</i></span><input inputmode="numeric" data-wi="vit:${k}_0" value="${esc(w.vit[k + "_0"] || "")}" aria-label="${esc(l)} at the start"><input inputmode="numeric" data-wi="vit:${k}_1" value="${esc(w.vit[k + "_1"] || "")}" aria-label="${esc(l)} at the end">`).join("")}</div>` + sec("Secretions") + chipsH("sec", P.sec, w.sec) : "";
    case "pat": return P.pat?.length ? sec(P.patName || "Movement patterns seen") + chipsH("pat", P.pat, w.pat, 1) + otherH(w, "pat") : "";
    case "safe": return sec(P.safeName || "Anything unusual?") + chipsH("safe", [NOP, ...P.safe], w.safe, 1, "safe") + otherH(w, "safe");
    case "first": return sec("🎉 First time today?", "optional") + chipsH("first", P.first, w.first, 1, "first") + otherH(w, "first", "Another first");
    case "home": return P.noHome ? "" : sec("Home carry-over since the last visit") + chipsH("home", HOME, w.home);
    case "fam": return P.fam ? sec(P.fam[0].startsWith("Family") ? "Family" : "Parents") + chipsH("fam", P.fam, w.fam, 1) : "";
  }
  return "";
}
const CARDS = [
  ["What was done", ["before", "acts", "goal", "help", "stim", "cues", "equip", "aid", "exercises"]],
  ["Performance today", ["retest", "ladder", "mode", "reps", "tests", "measures"]],
  ["How it went", ["status", "tol", "eng", "pain0", "pain", "fat", "rpe", "vit", "pat", "safe"]],
  ["Firsts and home", ["first", "home", "fam", "notes"]]
];

/* ---------- readable summaries (REPORTS Admin, reports and the Brain) ---------- */
function describe(p, s) {
  const P = prof(p), w = s?.w; if (!w) return [];
  const out = [], add = (k, v) => { if (has(v) && !(Array.isArray(v) && !v.length) && String(v).trim()) out.push([k, Array.isArray(v) ? v.join(", ") : String(v)]); };
  const withOther = (a, g) => [...(a || []), ...(w.oth?.[g] ? [`Other: ${w.oth[g]}`] : [])];
  if (P.clear) { add("Cleared to exercise", w.clear + (w.why?.length ? ` (${w.why.join(", ")})` : "")); add("Treatment this week", w.txw); add("Precautions", w.prec); }
  if (P.vent) { add("Breathing support", w.vent); add("Sedation (RASS)", has(w.rass) ? P.rass.find(x => String(x[0]) === String(w.rass))?.[1] : ""); }
  add("Goal worked on", (w.goal || []).map(g => "Goal " + g));
  add("Hands-on help", REGIONS.filter(([k]) => w.help?.[k]).map(([k, l]) => `${l} ${HELP[w.help[k]]}`));
  if (P.stim) add("Stimulation", P.stim.filter(([k]) => w.stim?.[k]).map(([k, l]) => `${l}: ${STIMR.find(r => r[0] === w.stim[k])?.[1] || ""}`));
  add("Cues that worked", w.cues); add("Equipment", w.equip); add("Settings", w.set); add("Aid used", w.aid);
  if (P.lad) add(P.lad.name, ladLabel(P, w.lad));
  if (P.states) { add("State on arrival", w.st0); add("State on leaving", w.st1); }
  add("Communication", w.mode);
  add("Repetitions", Object.entries(w.reps || {}).map(([k, v]) => `${k} ${v}`));
  add("Tests", Object.entries(w.tests || {}).map(([k, v]) => `${k} ${v} ${(P.tests || []).find(t => t[0] === k)?.[1] || ""}`.trim()));
  if (w.retest) add("Re-test", P.retest?.[0] || "done");
  add("Tolerance", w.tol); add("Engagement", w.eng);
  if (has(w.pain0)) add("Pain at the start", w.pain0 + "/10");
  if (has(w.fat0) || has(w.fat1)) add("Fatigue", `${has(w.fat0) ? w.fat0 : "–"} → ${has(w.fat1) ? w.fat1 : "–"} /10`);
  if (has(w.rpe)) add("Effort (RPE)", w.rpe + "/10");
  if (P.vit) add("Vitals start → end", P.vit.filter(([k]) => w.vit?.[k + "_0"] || w.vit?.[k + "_1"]).map(([k, l, u]) => `${l} ${w.vit[k + "_0"] || "–"} → ${w.vit[k + "_1"] || "–"}${u.startsWith("/") ? "" : " " + u}`));
  add("Secretions", w.sec);
  add(P.patName || "Patterns seen", withOther(w.pat, "pat"));
  add("Safety", withOther(w.safe, "safe"));
  add("First time today", withOther(w.first, "first"));
  add("Home carry-over", w.home); add(P.fam?.[0]?.startsWith("Family") ? "Family" : "Parents", w.fam);
  return out;
}
const events = s => (s?.w?.safe || []).filter(x => x !== NOP).concat(s?.w?.oth?.safe ? ["Other: " + s.w.oth.safe] : []);
const firsts = s => (s?.w?.first || []).concat(s?.w?.oth?.first ? [s.w.oth.first] : []);
const midOf = v => { if (!has(v)) return null; const m = String(v).match(/^(\d+)\s*[–-]\s*(\d+)$/); if (m) return (Number(m[1]) + Number(m[2])) / 2; if (/^\d+\+$/.test(v)) return Number(String(v).replace("+", "")); const n = Number(String(v).replace(/[^\d.]/g, "")); return isNaN(n) ? null : n; };

/* one week of wrap-ups: used by the weekly report on the phone, the PDF and REPORTS Admin */
function week(p, ss, prev) {
  const P = prof(p), at = (ss || []).filter(s => s && s.attendance === "Present"), wr = at.filter(s => s.w);
  const best = list => { const v = list.filter(s => has(s.w?.lad)).map(s => Number(s.w.lad)); return v.length ? (P.lad?.inv ? Math.min(...v) : Math.max(...v)) : null; };
  const cnt = (k, opts) => Object.fromEntries(opts.map(o => [o, wr.filter(s => s.w[k] === o).length]).filter(x => x[1]));
  const home = cnt("home", HOME), homeN = Object.values(home).reduce((a, b) => a + b, 0) - (home["Not given"] || 0);
  const reps = {}; wr.forEach(s => Object.entries(s.w.reps || {}).forEach(([k, v]) => { const m = midOf(v); if (m !== null) reps[k] = (reps[k] || 0) + m; }));
  const tests = {}; wr.forEach(s => Object.entries(s.w.tests || {}).forEach(([k, v]) => { const n = Number(String(v).replace(",", ".")); if (!isNaN(n)) (tests[k] ||= []).push([s.date, n]); }));
  const st = P.states ? { right: wr.filter(s => s.w.st1 === "Just right").length, n: wr.filter(s => s.w.st1).length, better: wr.filter(s => s.w.st0 && s.w.st0 !== "Just right" && s.w.st1 === "Just right").length } : null;
  return { profile: profileOf(p), name: P.name, sessions: at.length, wrapped: wr.length, complete: at.filter(s => complete(p, s).ok).length,
    lad: P.lad ? { name: P.lad.name, short: P.lad.short, inv: !!P.lad.inv, best: best(wr), prev: best((prev || []).filter(s => s?.attendance === "Present")), label: v => ladLabel(P, v) } : null,
    firsts: wr.flatMap(s => firsts(s).map(f => ({ date: s.date, f }))), events: wr.flatMap(s => events(s).map(e => ({ date: s.date, e }))),
    home, homeRate: homeN > 0 ? Math.round((home["Done daily"] || 0) * 100 / homeN) : null, tol: cnt("tol", TOL), eng: cnt("eng", ENG), reps, tests, states: st,
    notToday: wr.filter(s => s.w.clear === "Not today").length, retest: wr.some(s => s.w.retest) };
}
function weekHTML(p, W) {
  if (!W || !W.sessions) return "";
  const L = W.lad, chg = L && L.best !== null && L.prev !== null ? (L.inv ? L.prev - L.best : L.best - L.prev) : null;
  const rows = [];
  if (L && L.best !== null) rows.push(`<div class="wk"><span>${esc(L.name)}</span><b>${esc(L.label(L.best))}</b><small>${chg === null ? "first week recorded" : chg > 0 ? `▲ up ${chg} from last week` : chg < 0 ? `▼ down ${-chg} from last week` : "same as last week"}</small></div>`);
  if (W.states && W.states.n) rows.push(`<div class="wk"><span>Left "just right"</span><b>${W.states.right} of ${W.states.n}</b><small>${W.states.better ? `${W.states.better} settled during the session` : "sessions this week"}</small></div>`);
  rows.push(`<div class="wk"><span>Complete records</span><b>${W.complete} of ${W.sessions}</b><small>${W.complete === W.sessions ? "all wrap-ups done ✓" : "finish the rest for full points"}</small></div>`);
  if (W.homeRate !== null) rows.push(`<div class="wk"><span>Home practice done daily</span><b>${W.homeRate}%</b><small>of visits with a home plan</small></div>`);
  rows.push(`<div class="wk ${W.events.length ? "warn" : ""}"><span>Safety</span><b>${W.events.length ? plural(W.events.length, "event") : "No problems"}</b><small>${W.events.length ? esc(W.events.map(e => e.e).slice(0, 3).join(", ")) : "this week"}</small></div>`);
  return `<div class="wks">${rows.join("")}</div>${W.firsts.length ? `<div class="sec">🎉 First-time moments</div><div class="chips">${W.firsts.map(f => `<span class="pill g">${esc(f.f)} · ${esc(f.date.slice(8))}/${esc(f.date.slice(5, 7))}</span>`).join("")}</div>` : ""}
  ${Object.keys(W.reps).length ? `<p class="note" style="margin:12px 0 0">Repetitions this week (about): ${esc(Object.entries(W.reps).map(([k, v]) => `${k} ${Math.round(v)}`).join(" · "))}</p>` : ""}
  ${Object.keys(W.tests).length ? `<p class="note" style="margin:6px 0 0">Tests: ${esc(Object.entries(W.tests).map(([k, a]) => a.length > 1 ? `${k} ${a[0][1]} → ${a[a.length - 1][1]}` : `${k} ${a[0][1]}`).join(" · "))}</p>` : ""}`;
}
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

/* weekly taps: goal progress, use at home or school, the family's view */
function weeklyHTML(p, wd, ro) {
  const g = [1, 2, 3].filter(i => p["goal" + i]), dis = ro ? " disabled" : "";
  const seg = (k, opts, v) => `<div class="seg">${opts.map(o => `<button type="button" data-wk="${k}" data-wv="${esc(o)}" aria-pressed="${v === o}"${dis}>${esc(o)}</button>`).join("")}</div>`;
  return `${g.length ? `<div class="sec">Goal progress this week</div>${g.map(i => `<div class="wrow"><b>Goal ${i}<small>${esc(String(p["goal" + i]).slice(0, 60))}</small></b>${seg("gp" + i, GP, wd.gp?.["g" + i])}</div>`).join("")}` : ""}
  <div class="sec">Is the skill used at home or school?</div>${seg("use", USE, wd.use)}
  <div class="sec">${profileOf(p) === "coma" || profileOf(p) === "icu" ? "Family's view" : "The family's or patient's view"} <span class="note">compared with when we started</span></div>
  <div class="faces">${FACES.map(([v, e, l]) => `<button type="button" data-wk="fam" data-wv="${v}" aria-pressed="${Number(wd.fam) === v}" aria-label="${esc(l)}"${dis}><span>${e}</span><small>${esc(l)}</small></button>`).join("")}</div>`;
}
/* the week's exercises, and the plan for next week */
function exWeek(ss) {
  const m = {};
  (ss || []).filter(s => s?.attendance === "Present").sort((a, b) => a.date.localeCompare(b.date)).forEach(s => (s.exercises || []).forEach(x => {
    const n = (x.name || "").trim(); if (!n) return; const e = m[n] ||= { name: n, days: 0, first: x, last: x, how: [], up: 0, down: 0 };
    e.days++; e.last = x; if (x.how) e.how.push(x.how); if (x.vs === "Harder") e.up++; if (x.vs === "Easier") e.down++;
  }));
  return Object.values(m).sort((a, b) => b.days - a.days || a.name.localeCompare(b.name));
}
const amt = x => [x.sets && x.reps ? `${x.sets}×${x.reps}` : x.sets ? `${x.sets} sets` : x.reps ? `${x.reps} reps` : "", x.hold ? `hold ${x.hold}s` : "", x.lvl || ""].filter(Boolean).join(", ");
function planHTML(ex, wd, ro) {
  if (!ex.length) return '<p class="note">No exercises recorded this week yet. Add them in each session\'s wrap-up.</p>';
  const dis = ro ? " disabled" : "";
  return `<div class="plan">${ex.map(e => `<div class="prow"><div><b>${esc(e.name)}</b><small>${e.days} day${e.days === 1 ? "" : "s"} · ${esc(amt(e.first) || "–")}${amt(e.last) !== amt(e.first) ? ` → ${esc(amt(e.last))}` : ""}${e.how.length ? ` · last: ${esc(e.how[e.how.length - 1])}` : ""}${e.up ? ` · ↑${e.up}` : ""}${e.down ? ` · ↓${e.down}` : ""}</small></div><div class="seg">${PLAN.map(([v, l]) => `<button type="button" data-wk="plan" data-wn="${esc(e.name)}" data-wv="${v}" aria-pressed="${wd.plan?.[e.name] === v}"${dis}>${l}</button>`).join("")}</div></div>`).join("")}</div>`;
}

/* ---------- closing a case ---------- */
function closeHTML(p, c) {
  const P = profileOf(p), reasons = CLOSE.filter(r => r !== "Passed away" || ["onc", "icu", "coma"].includes(P));
  const ch = (k, opts, v) => `<div class="chips">${opts.map(o => `<button type="button" class="chip y" data-cg="${k}" data-cv="${esc(o)}" aria-pressed="${v === o}">${esc(o)}</button>`).join("")}</div>`;
  return `<div class="sec">Why is the case closing?</div>${ch("reason", reasons, c.reason)}
  <div class="sec">Overall result</div>${ch("result", RESULT, c.result)}
  <div class="sec">The family's or patient's view</div><div class="faces">${FACES.map(([v, e, l]) => `<button type="button" data-cg="fam" data-cv="${v}" aria-pressed="${Number(c.fam) === v}" aria-label="${esc(l)}"><span>${e}</span><small>${esc(l)}</small></button>`).join("")}</div>
  <div class="f" style="margin-top:14px"><label for="clNote">Note (optional)</label><input id="clNote" value="${esc(c.note || "")}" maxlength="200" placeholder="e.g. walking alone at home, continue home programme"></div>`;
}

/* the Brain: one tidy object per session, labels spelled out */
function brainRow(p, s, clean = x => x) {
  const P = prof(p), w = s?.w; if (!w) return null;
  const arr = (a, g) => [...(a || []), ...(w.oth?.[g] ? ["Other: " + clean(w.oth[g])] : [])];
  const o = { profile: profileOf(p), tolerance: w.tol || null, engagement: w.eng || null, safety: arr(w.safe, "safe"), first_time: arr(w.first, "first"), patterns: arr(w.pat, "pat"), home_carry_over: w.home || null,
    goals_worked_on: (w.goal || []).map(Number), hands_on_help: Object.fromEntries(Object.entries(w.help || {}).map(([k, v]) => [k, HELP[v]])), cues: w.cues || [], equipment: w.equip || [], aids: w.aid || [], repetitions: w.reps || {}, tests: w.tests || {}, retest: !!w.retest };
  if (P.lad && has(w.lad)) o.ladder = { scale: P.lad.name, value: Number(w.lad), label: P.lad.o.find(x => String(x[0]) === String(w.lad))?.[1] || "", better: P.lad.inv ? "lower" : "higher" };
  if (P.states) { o.state_arrival = w.st0 || null; o.state_leaving = w.st1 || null; }
  if (has(w.pain0)) o.pain_start = Number(w.pain0);
  if (has(w.fat0)) o.fatigue_start = Number(w.fat0); if (has(w.fat1)) o.fatigue_end = Number(w.fat1);
  if (has(w.rpe)) o.rpe = Number(w.rpe);
  if (P.clear) { o.cleared = w.clear || null; o.not_cleared_because = w.why || []; o.treatment_this_week = w.txw || []; o.precautions = w.prec || []; }
  if (P.vent) { o.breathing_support = w.vent || null; o.rass = has(w.rass) ? Number(w.rass) : null; o.vitals = w.vit || {}; o.secretions = w.sec || null; }
  if (P.stim) o.stimulation = w.stim || {};
  if (P.mode) o.communication = w.mode || [];
  if (P.fam) o.family = w.fam || [];
  if (w.set) o.settings = clean(w.set);
  return o;
}
const dictionary = () => Object.fromEntries(Object.entries(PROFILES).map(([k, P]) => [k, { name: P.name, ladder: P.lad ? { scale: P.lad.name, better: P.lad.inv ? "lower" : "higher", levels: Object.fromEntries(P.lad.o.map(([v, l]) => [v, l])) } : null, states: P.states?.o || null, repetitions: P.reps || [], tests: Object.fromEntries((P.tests || []).map(([t, u]) => [t, u])), patterns: P.pat || [], safety: P.safe || [], first_time: P.first || [], retest: P.retest ? { what: P.retest[0], every_days: P.retest[1] } : null }]));

window.MPR = { PROFILES, DX, FIELDS, FIELD_PROFILE, STAGE, GOALT, CONSENT_BY, TOL, ENG, HOME, HOW, VS, RANGES, REGIONS, HELP, GP, USE, FACES, PLAN, CLOSE, RESULT, NOP,
  profileOf, prof, dxList, blank, fill, carry, tap, input, tidy, needs, complete, stepDone, retestDue, part, CARDS, describe, events, firsts, week, weekHTML, weeklyHTML, exWeek, planHTML, amt, closeHTML, brainRow, dictionary, ladLabel, midOf };
})();
