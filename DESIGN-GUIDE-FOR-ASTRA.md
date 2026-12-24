# MotionPlus Records — design guide for Astra

This is the source of the MotionPlus Records app (by MotionPlus Physio). Astra handles the **visual design** (UI and UX look and feel). The logic, data and security stay as they are.

## Where the app runs
The live app runs as a **Claude artifact**. Its saved data, one-time login, Claude AI copilot, voice notes and PDF downloads only work inside Claude. Opened from GitHub Pages or a local file, the screens will show but nothing will save.

**Workflow:** Astra edits the design → send the changed files back to Claude → Claude checks them and updates the live app.

## Files
| File | What it is | Astra may edit? |
|---|---|---|
| `index.html` | Page shell and **all CSS** (6 `<style>` blocks), sidebar, patient form, overlays | ✅ CSS freely; HTML carefully (see rules) |
| `app.js` | All screens and logic (HTML for each screen is built here as text) | ⚠️ Only wording and inline `style="…"` values; never logic |
| `tools.js` | The 47 clinical tools | ⚠️ Wording and inline styles only |
| `vibe.js` | Welcome intro animation and confetti | ✅ Colours, timing, wording of the intro lines |
| `pdf.js` | Weekly PDF report layout (jsPDF, millimetres) | ⚠️ Colours (`NAVY`, `RED`, `YEL`…) and font sizes only |
| `library.json`, `exercises.json` | Clinical content | ❌ Do not edit |
| `logo.jpg`, `logos/*.jpg` | Brand logos | ❌ Keep unchanged (MotionPlus logo must stay as is) |

## The CSS, block by block (`index.html`)
1. **Design tokens** (`:root`, top of file): every colour lives here. `--red #ff3b47`, `--yel #ffd400`, `--cy #39d0ff`, `--vi #9b7bff`, `--grn #2fe39a`, `--bg #070a12`, `--card` (glass), `--ink` (text), `--mute` (secondary text), `--line` (borders), `--grad` (the red → orange → yellow brand gradient). **Change the look here first.**
2. **Shell**: sidebar (`aside`, `.brand`, `.lvl` level card, `.nav`), top header (`.top`), mobile bottom bar (inside `@media (max-width:900px)`).
3. **Components**: `.btn` (`.red` primary, `.ghost`, `.cy`, `.sm`), `.card`, `.kpi`, `.pill` (`.g` green, `.r` red, `.a` amber, `.n` blue), `.chip` (protocol tags), `.seg` (score buttons), `.meas` (score rows), tables, `.drop` (search dropdowns), `.focus` (Where to focus card), `.flag` (red flags), `.tabs`, `.dots` (attendance days), animations `.pop` and `.rise`.
4. **Overlays**: `#intro` (welcome film), `#gate` (one-time setup screen: `.g-tile`, `.checkin`), `#boost` (daily boost pop-up), `#thanks` (check-out screen), `.ring` (progress ring), `.game` / `.qopt` (Break zone), `.feed`, `.fact`, `.hero`.
5. **Handbook**: `.hb-hero`, `.shelf` (8 coloured shelves), `.tcard` (guide cards), `.exgrid` / `.exc` (exercise cards), `.hb-read` reading view, `.stepper` (treatment-flow steps).
6. **Production polish** (`<style id="pro">`): aurora background (`body::before`), grain (`body::after`), glowing card edges (`.card::after`), screen transitions (`main.enter`), shortcut tiles (`.qa`), copy-last banner (`.quick`), sticky save bar (`.savebar`), command bar (`#pal`), floating ⚡ button (`#fab`).

## Rules (so nothing breaks)
- **Never rename or remove an `id`** (for example `main`, `nav`, `meCard`, `clinic`, `sForm`, `pDlg`, `gate`, `toast`). The code finds elements by id.
- **Never remove a class that the code uses for behaviour**: `chip`, `seg`, `act`, `y`, `qopt`, `ok`, `no`, `drop`, `picker`, `[data-…]` attributes, `hidden`. Adding extra classes is fine.
- Keep the 5 `<script>` tags at the end of `index.html`, in the same order.
- Keep fonts loading from Google Fonts or cdnjs only (other hosts are blocked inside Claude).
- Keep it accessible: text contrast at least 4.5:1, buttons at least 44 px tall, visible focus ring, and keep the `prefers-reduced-motion` rule.
- Keep it dark-mode and mobile-first: test at 390 px wide and 1366 px wide.
- Brand: MotionPlus red, yellow and navy family. The MotionPlus Physio logo stays unchanged.

## Screens to review
Home (Today's mission, shortcut tiles, patient list, score, badges, team wins, feed) · Session record · Patient profile · Weekly report · Toolkit · Handbook (home and reading view) · Break zone · One-time setup · Daily boost · Check-out thank-you · Command bar (⌘K).

## Sending changes back
Return the **whole changed files** (usually just `index.html`, sometimes `vibe.js`), not snippets. Claude will check them against these rules and update the live app.


## Learn & Share feed (added 24 Dec)
- Styles live in `<style id="growth">` in index.html (series cards, article reader, knowledge map). Safe to restyle.
- Content lives in `learn-feed.json` (daily posts, Friday drop themes, sources, knowledge-map text). Edit text there, keep the field names.
- Keep these ids and data attributes: `gQuiz`, `gDare`, `gNote`, `gNoteB`, `gCopy`, `gListen`, `data-gs`, `data-gv`, `data-gt`, `data-qo`, `data-zoom`.
- `growth-map.jpg` is the growth map image used on Home and the Knowledge map.
