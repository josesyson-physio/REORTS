# MotionPlus Records

The physiotherapist's app for MotionPlus Physio clinics. Therapists record daily sessions across five therapy fields and send weekly patient reports to admin as PDFs. They also get clinical tools, a handbook and the Learn & Share feed.

The live app runs as a Claude artifact. Patient data is stored in the artifact's own database, **not in this repository**. This repo holds the app's code and content only.

## What's inside

| File | What it does |
|---|---|
| `index.html` | Page layout and all styles (design tokens, components, Learn & Share styles in `<style id="growth">`) |
| `app.js` | App logic: login, attendance, patients, daily records, weekly reports, score, handbook, Break zone, Learn & Share |
| `tools.js` | The 47 clinical tools (scales, calculators, references, checklists, timers) |
| `pdf.js` | Weekly report PDF (jsPDF) |
| `vibe.js` | Welcome intro and confetti |
| `library.json` | Handbook topics from Learn Anywhere |
| `exercises.json` | Exercise library |
| `learn-feed.json` | Learn & Share feed: daily posts, Friday drop themes, sources, knowledge map |
| `content/build_learn_feed.py` | Source that builds `learn-feed.json` (edit this, then run it) |
| `growth-map.jpg`, `logo.jpg`, `logos/` | Images |
| `DESIGN-GUIDE-FOR-ASTRA.md` | What a designer may change safely |
| `docs/MONTHLY-UPDATE.md` | How to add next month's Learn & Share posts |

## Learn & Share feed

- A new story every day: a real story with sources, a Zen teaching, the lesson, "try it in your next session", where physio is heading, a share action, a quiz and a challenge.
- Posts unlock in a **drop every Friday** (each post opens on the Friday on or before its date).
- Physios can share a takeaway on each post. Quiz answers, challenges and takeaways add learning points (capped).
- The **Knowledge map** tab shows the growth map, the MOTION+ meaning, seven signals for physio's future and the skills that make a physio stand out.
- The owner (Jose) can preview upcoming posts. The team sees them only when they drop.

To add next month's posts, follow [`docs/MONTHLY-UPDATE.md`](docs/MONTHLY-UPDATE.md).

## Running it locally (for testing)

```bash
python3 -m http.server 8765
# open http://localhost:8765/index.html
```

Outside Claude the database and AI features are unavailable, so the app runs in offline mode. Use the artifact for real work.

## Updating the live app

After changing files here, ask Claude to update the MotionPlus Records artifact with them.
