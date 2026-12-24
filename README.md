# MotionPlus Records

The physiotherapist's app for MotionPlus Physio clinics. Therapists record daily sessions across five therapy fields and send weekly patient reports to admin as PDFs. They also get clinical tools, a handbook and the Jose’s Field Notes feed.

REPORTS runs two ways from the same files:

- **Phone app (GitHub Pages):** https://josesyson-physio.github.io/REORTS/ — installs on the home screen with the REPORTS icon, works offline, **no AI**. Each therapist's records are saved **only on their own phone**; weekly reports go to admin as the WhatsApp PDF.
- **Claude artifact:** the same app inside Claude, with a shared database and AI help.

No patient data is ever stored in this repository. This repo holds the app's code and content only.

## Phone app

1. **Turn it on once:** repo **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main`, folder `/ (root)` → Save.** After a minute the app is at the link above.
2. **Install on a phone:** open the link → Android Chrome: tap **Install** (or ⋮ → *Install app*); iPhone Safari: **Share → Add to Home Screen**. It opens with the REPORTS logo, full screen.
3. **Log in:** each therapist opens their personal setup link and sets a 4–8 digit passcode. The passcode is asked again only after 3 minutes without use.
4. **Backups:** records live only on that phone. 👤 → *This phone* → **Back up** saves a file; **Restore** brings it back on a new phone. The file holds patient records, so keep it private.
5. **Who's who:** no staff names or emails are in this repo. Dr. Jose sends each therapist a personal setup link on WhatsApp (`…/REORTS/#join=CODE`); they open it once, or paste it on the setup screen, and set their passcode. Claude can make new links. On iPhone, a home-screen app keeps its own storage, so paste the link inside the installed app.
6. **Updates:** push to `main`; phones pick up the new version the next time the app is opened online. When files change, bump `VERSION` in `sw.js`.

Phone-app files: `local.js` (on-phone storage, setup links, install, backup — does nothing inside Claude), `sw.js` (offline), `manifest.webmanifest`, `icons/`.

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
- Physios can share a takeaway on each story; the team sees it under the story and on the Home feed. A **📸 achievement photo** (post or story size, with the clinic logo and no patient details) can be downloaded or shared to social media.
- Learning points per week: finishing a story +2, a correct quiz +5, a challenge +3, a shared takeaway +5 — capped at **40**, plus up to **10** from Break zone games.
- The weekly score also counts **patients treated** (2 points per session delivered, max 40) alongside patient improvement, punctuality, regularity and therapy time.
- The **Knowledge map** tab shows the growth map, the MOTION+ meaning, seven signals for physio's future and the skills that make a physio stand out.
- Dr. Jose can preview upcoming posts. The team sees them only when they drop.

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
