# MotionPlus Records

The physiotherapist's app for MotionPlus Physio clinics. Therapists record daily sessions across five therapy fields and send weekly patient reports to admin as PDFs. They also get clinical tools, a handbook and the Jose’s Field Notes feed.

REPORTS runs two ways from the same files:

- **Phone app (GitHub Pages):** https://josesyson-physio.github.io/REORTS/ — installs on the home screen with the REPORTS icon, works offline, **no AI**. Each therapist's records are saved **only on their own phone**; weekly reports go to admin as the WhatsApp PDF.
- **Claude artifact:** the same app inside Claude, with a shared database and AI help.

No patient data is ever stored in this repository. This repo holds the app's code and content only.

## Phone app

1. **Turn it on once:** repo **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main`, folder `/ (root)` → Save.** After a minute the app is at the link above.
2. **Install on a phone:** open the link → Android Chrome: tap **Install** (or ⋮ → *Install app*); iPhone Safari: **Share → Add to Home Screen**. It opens with the REPORTS logo, full screen.
3. **Log in:** everyone opens the same link, types their name, ticks their clinics and sets a 4–8 digit passcode. The passcode is asked again only after 3 minutes without use.
4. **Backups:** records live only on that phone. 👤 → *This phone* → **Back up** saves a file; **Restore** brings it back on a new phone. The file holds patient records, so keep it private.
5. **Who's who:** no staff names or emails are in this repo. Each therapist types their own name on their phone the first time; it stays on that phone. (Older personal links ending in `#join=…` still work.)
6. **Updates:** push to `main`; phones pick up the new version the next time the app is opened online. When files change, bump `VERSION` in `sw.js`.

Phone-app files: `local.js` (on-phone storage, install, backup — does nothing inside Claude), `sw.js` (offline), `manifest.webmanifest`, `icons/`.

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

## Leave and compensating (phone app)

- **🌴 Leave** (account menu 👤): mark full or half days and, if you like, who is compensating. In an emergency it can be added later, any day from Monday until the week ends on Sunday; earlier weeks are closed. A day with your own session records stays a working day. No check-in on a full-day leave, and the streak keeps going.
- **🤝 Compensating** (Daily Records): when you see a colleague's patients, set who you are compensating for and the dates, then add their patients with **+ Patient** (or tick the ones already on your phone). Sessions on those dates go into a compensated report, including ones recorded before you marked it in the same week.
- **At the weekend**, Weekly reports shows a **Compensated reports** card for each colleague: Prepare → PDF for the admin and for that colleague. These patients need no weekly notes.
- **Points:** compensated sessions count for the therapist who gave them. A full-day leave is not counted as a day present.
- **REPORTS Admin** adds compensated reports like weekly PDFs. Their sessions join the colleague's own record of the patient (same name and clinic), and leave and compensation show on Home, Therapists, Activity logs (Leave & compensation tab) and the therapist monthly report.

## After-therapy wrap-up and condition profiles (phone app)

- **One frame, nine profiles.** Every session ends with the same 4 cards: *What was done → Performance today → How it went → Firsts and home*. What is inside each card follows the patient's condition profile, chosen from the **Condition** list when the patient is added: Stroke & adult neuro, Spinal cord injury, CP & child development, Autism & sensory, Speech & language, Sports & ortho, Cancer rehab, ICU, Coma & low response. Shared definitions live in `rehab.js` (phone app, REPORTS Admin and the Brain all read the same file).
- **Taps, not typing, after the session.** Goal worked on, hands-on help on a body map (light → moderate → full), cues, equipment and settings, aid, the profile's ladder (FAC, transfers, milestones, prompt level, return-to-activity stage, ECOG, ICU Mobility Scale, best response), repetitions as ranges, tests done today, tolerance, engagement, movement patterns, safety (*No problems* by default), first-time moments 🎉 and home carry-over. Profile extras: *Cleared to exercise today?* (cancer), ventilation, RASS and vitals start → end (ICU), stimulation and response (coma), arrival → leaving state (autism). An **Other** box is always there.
- **One line per exercise:** amount, level, how it went (Easy · OK · Hard · Couldn't) and how it compared with last time.
- **Patient setup:** the first field is the **patient code** (no names on phones), plus side, stage, severity (GMFCS, ASIA, ECOG or mild/moderate/severe), goal type (Restore · Maintain · Comfort) and who gave consent (patient, family or legal guardian).
- **Saturday:** the weekly report adds a rehab summary (ladder change, firsts, safety, home practice), goal progress, *used at home or school?*, the family's view, and next week's plan per exercise (Keep · Progress · Change · Stop), which fills the home programme.
- **Reminders and points:** a re-test reminder (every 4 weeks; ICU weekly, coma every 2 weeks), **Close case** with reason, result and the family's view, an end-of-day check for unfinished wrap-ups, a streak of complete-record days, and points for complete records, first-time moments and a step up the ladder.

## Automatic inbox (phones → REPORTS Admin, no PDFs)

- **Optional, free and locked.** After a therapist scans the clinic's QR once (My account → *Scan clinic QR*, or the phone camera), every saved record is locked on the phone (ECDH P-256 + AES-GCM, `inbox.js`) for the admin laptops of that clinic and dropped in a **private** GitHub repository (for example `therapy_inbox`). GitHub only holds locked files. The weekly PDF still works as a backup.
- **REPORTS Admin → Inbox:** the main laptop (Dr. Jose) connects with its token plus a second token for phones (that repository only, Contents: Read and write), shows each clinic's QR, makes setup files for clinic admin laptops and approves them. A clinic admin laptop reads only its own clinic. Checks by itself every 5 minutes while unlocked; records already read are tidied after 5 weeks.
- **Brain start date:** Brain → *Only send records from* (default 4 January 2027) keeps trial weeks out of the brain.

## Backup key (forgotten passcode)

Each phone quietly makes one backup key (like `K7QM-4TRA`) when the passcode is set; the app does not show it. It travels inside every weekly PDF, so REPORTS Admin shows it on the therapist's page (hidden until **Show backup key**) and prints all keys on one sheet (**Therapists → Backup keys PDF**). If a therapist forgets the passcode, they tap **Use my backup key** on the passcode or lock screen, type the key Dr. Jose gives them, and choose a new passcode; their records stay on the phone.

## Admin app (laptop)

**REPORTS Admin** is a separate app for Dr. Jose and clinic admins: https://josesyson-physio.github.io/REORTS/admin/

- **Install:** open the link in Chrome or Edge on the laptop → **Install on this laptop** (or the install icon in the address bar). It has its own icon and passcode.
- **Collect reports:** every weekly PDF a therapist shares on WhatsApp also carries that week's records (patients, sessions, weekly notes, check-ins and points), packed invisibly inside the PDF. Download the PDFs from WhatsApp on the laptop and drop them into **Import PDFs**. The same file is never added twice.
- **Read a folder by itself (optional, Chrome or Edge):** Import PDFs → *Choose the PDF folder*. Save the WhatsApp PDFs into that folder and new ones are added when the app opens and every few minutes. Nothing goes online; after a restart Chrome may ask once (**Allow and check**).
- **Patient codes:** the phones can send a code (for example `UQ-101`) instead of a name. On the patient page, *Name and referral (only on this laptop)* holds the real name, the referring doctor, a paper-consent tick and the treating doctor's review dates. Reports print the name on top and the code below; with no name stored they print a line to write it by hand. New PDFs never overwrite these laptop-only details.
- **Overview:** *Today's jobs* (PDFs still to come, patients to look at, leave checks, doctor's reviews due, discharge summaries, monthly reports, backup) and *How clinical care is going*: sessions and attendance each week, patients by progress and sessions by therapy (hover or tab to a bar for its value; *Show as table* for the numbers).
- **Clinical review:** simple rules on the records flag patients whose scores dropped, pain went up, regression was marked, who have not come for 10+ days, low attendance, no change for 3 weeks, no scores this month, or who look ready for a discharge review (*Mark reviewed* hides them for 2 weeks). The *Records check* follows the Clinical Establishments Act standard for physiotherapy centres and NABH: consent, diagnosis, referring doctor, first assessment, goals, care plan, scores this month, weekly reports, the doctor's review every 3 weeks of continued care, and the discharge summary. Plus caseload by therapist and outcomes by therapy.
- **Leave & cover:** the week board (leave, compensating, check-ins), **Note a leave** when someone calls in, and checks so no session is missed: regular patients with no session on a leave day, compensation on a day with no leave recorded, leave noted here while the phone shows a check-in, and compensated records that need joining to the right patient.
- **Report builder:** monthly progress reports, discharge summaries, progress reports for any dates, attendance summaries, therapist monthly reports and clinic monthly summaries, with the clinic letterhead. Patient reports show the outcome score now and since the start, a bar per outcome measure, weekly trend charts, an attendance calendar, goals, therapy given, home exercises, notes, signatures and a report ID. Edit any highlighted text, then **Print or save as PDF**. Saved copies stay in the *Report builder*.
- **Activity logs:** attendance (check-in/out), sessions, weekly PDFs received and admin activity, each downloadable as a spreadsheet (CSV).
- **Therapist list by branch:** Settings → *Therapist list by branch* (type names or load a list file). Only listed therapists appear; a PDF from another name keeps its records but waits on the Therapists page until you add it. The list stays on the laptop, not in this repo.
- **Brain (optional):** sends the records **without names** to your own **private** GitHub repository (free), so in six months they become a second brain beside Learn Anywhere. Patients and therapists get random IDs (the key stays on the laptop); names, patient codes, case numbers, dates of birth, exact dates, phone numbers, emails, admin notes, therapists' and doctors' names and the PDFs never leave the laptop. Notes are cleaned of the names the laptop knows, "Dr. …", names after mother/father/Mr/Mrs, phone numbers, emails and dates. By default only patients with consent recorded are included. Set up: make a private repository, make a fine-grained token for that repository only (Contents: Read and write), paste both on the **Brain** page. The token is locked with the admin passcode. Updates by itself after new PDFs; only changed files are sent; a public repository is refused. **Download the brain (ZIP)** keeps a copy without GitHub. The repository holds readable case files (`cases/`), data lines for analysis (`data/`), plain summaries (`insights/`) and a README with the data dictionary.
- **Privacy:** records stay only on that laptop (browser storage), behind a passcode with an automatic lock. Nothing is uploaded unless you connect the Brain (then only de-identified records go to your private repository), and there is no AI; the clinical review is plain rules. Use **Settings → Download backup** every week and keep backups for at least 5 years.

Admin files: `admin/index.html`, `admin/admin.css`, `admin/admin.js`, `admin/sw.js`, `admin/manifest.webmanifest`, `admin/icons/`. The PDF data is written by `pdf.js` (`MPDATA` in the PDF keywords).
