# MotionPlus Records

The physiotherapist's app for MotionPlus Physio clinics. Therapists record daily sessions across five therapy fields and send weekly patient reports to admin as PDFs. They also get clinical tools, a handbook and the Jose’s Field Notes feed.

The live app runs as a Claude artifact. Patient data is stored in the artifact's own database, **not in this repository**. This repo holds the app's code and content only.

## What's inside

| File | What it does |
|---|---|
| `index.html` | Page layout and all styles (design tokens, components, Jose’s Field Notes styles in `<style id="growth">`) |
| `app.js` | App logic: login, attendance, patients, daily records, weekly reports, score, handbook, Break zone, Jose’s Field Notes |
| `tools.js` | The 47 clinical tools (scales, calculators, references, checklists, timers) |
| `pdf.js` | Weekly report PDF (jsPDF) |
| `vibe.js` | Welcome intro and confetti |
| `library.json` | Handbook topics from Learn Anywhere |
| `exercises.json` | Exercise library |
| `learn-feed.json` | Jose’s Field Notes feed: daily posts, Friday drop themes, sources, knowledge map |
| `content/build_learn_feed.py` | Source that builds `learn-feed.json` (edit this, then run it) |
| `growth-map.jpg`, `logo.jpg`, `logos/` | Images |
| `DESIGN-GUIDE-FOR-ASTRA.md` | What a designer may change safely |
| `docs/MONTHLY-UPDATE.md` | How to add next month's Jose’s Field Notes posts |

## Jose’s Field Notes feed

- A new story every day: a real story with sources, a Zen teaching, the lesson, "try it in your next session", where physio is heading, a quiz and a challenge.
- Posts unlock in a **drop every Friday** (each post opens on the Friday on or before its date).
- One-way feed. Completing a story earns 2 points, a correct quiz earns 5 and a self-reported challenge earns 3. Up to 70 learning points per week plus 30 game points. Legacy notes stay in storage and are hidden. Browser progress is scoped by user. Cloud progress uses the existing learn document with an additional finished array.
- The **Knowledge map** tab shows the growth map, the MOTION+ meaning, seven signals for physio's future and the skills that make a physio stand out.
- The owner (Jose) can preview upcoming posts. The team sees them only when they drop.

To add next month's posts, follow [`docs/MONTHLY-UPDATE.md`](docs/MONTHLY-UPDATE.md).

## REPORTS workflow

The opening fictional story is defined in app.js. Later issues use learn-feed.json. The comic strip is recurring editorial art. Select Learn, open an issue and turn pages. The reader remembers your place on this browser.

Finalise each weekly report, then select Reports → Prepare for admin. Choose a single clinic, check the intended cases and prepare one PDF. Drafts are excluded. Preview for completeness, including names and any non-Latin text which the existing PDF renderer may omit. File sharing requires a compatible secure browser. Otherwise download and attach manually in WhatsApp. Verify the admin contact before sending. The existing submitted status records finalisation only. Delivery is never inferred. No automatic messages.

## Running it locally (for testing)

```bash
python3 -m http.server 8765
# open http://localhost:8765/index.html
```

Outside Claude the database and AI features are unavailable, so the app runs in offline mode. Use the artifact for real work.

## Updating the live app

After changing files here, ask Claude to update the MotionPlus Records artifact with them.
