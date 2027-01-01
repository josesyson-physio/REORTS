# REPORTS: design guide for Astra

Astra designs how REPORTS and REPORTS Admin look. Claude builds the features and keeps the logic, the saved data and the privacy rules. This guide says what Astra may change, so nothing breaks.

## The two apps

- **REPORTS** (the top folder) is the therapists' phone app. It installs from GitHub Pages, works offline and keeps records only on each phone. It has a dark theme only.
- **REPORTS Admin** (`admin/`) is the clinic's laptop app. It works offline and keeps records and patient names only on that laptop. Its light and dark themes follow the laptop's setting.

## How a design round works

1. Work on the branch `design-astra`, never on `main`. `main` is the live app that every therapist uses.
2. Change only how things look, within the table and rules below.
3. List every file you changed and what changed in each.
4. Claude tests the branch, sends preview files to Dr. Jose, then puts it live on a quiet evening. Claude also updates the offline-copy versions in `sw.js` and `admin/sw.js`, so leave those two files alone.

Rounds, starting with the screens used most:

1. The phone's session record (the four cards and the save bar), Today and the patient page.
2. The rest of the phone app.
3. REPORTS Admin and the printed reports.

## Files

| File | What Astra may change |
| --- | --- |
| `index.html` (phone) | The CSS in its `<style>` blocks, freely; the page markup, carefully |
| `app.js`, `tools.js` | Wording and inline `style` values only |
| `vibe.js` | Colours, timing and wording of the welcome intro and confetti |
| `pdf.js` | Colours (`NAVY`, `RED`, `YEL` and the rest) and font sizes only |
| `admin/admin.css` | Anything |
| `admin/index.html`, `admin/admin.js` | Markup carefully; in `admin.js`, wording and inline styles only |
| `rehab.js`, `local.js`, `inbox.js`, `outbox.js`, `admin/qrcode.js`, `sw.js`, `admin/sw.js`, every `.json` file | Nothing. Their words are saved inside records, or they run storage, sending and the offline copy |
| `logo.jpg`, `logos/` | Nothing. The MotionPlus Physio logo stays as it is |

## Rules

- Never rename or remove an `id`, a `data-` or `aria-` attribute, or a class the code uses, such as `seg`, `chip`, `wstep`, `act` or `hidden`. Adding classes is fine.
- Keep the `<script>` tags in both `index.html` files in the same order.
- Add no new internet addresses. Fonts come only from Google Fonts or cdnjs, the only outside hosts the offline copy keeps. No pictures or icons from other websites, and no analytics.
- Keep the privacy wording: the Patient code box and its hint, the consent text, the "only on this laptop" labels, and the token warnings on the Brain and Inbox pages.
- Accessibility: text contrast at least 4.5:1, phone buttons at least 48 px tall, visible focus rings, the `prefers-reduced-motion` rule, and never colour as the only signal.
- Keep the phone's dark theme, and both of the admin's themes.
- Keep what every sentence means. New or reworded text goes to Dr. Jose for approval first.
- Check the design at 360 and 390 px on a phone, and at 1366 and 1920 px on a laptop.

## Where the styles live

**Phone, `index.html`.** The colour tokens are in `:root` at the top: `--red #ff3b47`, `--yel #ffd400`, `--grn #2fe39a`, `--amb #ffb547`, `--cy #39d0ff`, `--vi #9b7bff`, `--navy #16233a`, `--bg #070a12`, plus `--ink`, `--mute`, `--line` and `--grad` (red to orange to yellow). Change the look there first. Named blocks:

- `login`: the passcode box and sign-in
- `phoneapp`: the installed app's opening screen and phone layout
- `wrapcss`: the four after-session cards, the save bar's record check, the end-of-day strip, closing a case, the Saturday check-in and Automatic sending
- `pro`: polish, such as the background, screen transitions and the sticky save bar
- `growth`: Learn & Share
- `instruments`: the Motion symbol font and the instrument dial
- `ach`: the achievement card

**Admin, `admin/admin.css`.** The tokens are in `:root` at the top, with a dark set under `prefers-color-scheme: dark`. Printed reports use the `.doc` rules and the `@media print` rules.

## Design direction

- **Phone:** a short game after each session. Brand red for the one main button on each screen; yellow for points and streaks; green for complete; amber for "still to tap"; cyan and violet only in the learning areas. Main actions sit at the bottom, in thumb reach. Cards slide in 150 to 250 ms, and a tick pops when a card is complete. Confetti is kept for real moments, such as all wrap-ups done or a first-time moment.
- **Admin:** a calm clinical desk. Navy and white; red only for the main button and urgent flags; amber for "look soon", blue for "due", green for good news. Today's jobs is the heart of the app, and every job opens its page in one click.
- **Both:** each of the 9 condition profiles gets its own small icon and tint, always with its name beside it.
- **Printed reports:** A4, a premium hospital look that still prints well in black and white. Logo top left, clinic details top right, the one-sentence headline first, signed as Dr. Jose by default, with a page number and "Confidential patient record" in each footer.

## Learn & Share feed

- Styles live in `<style id="growth">` in `index.html` (series cards, article reader, knowledge map). Safe to restyle.
- Content lives in `learn-feed.json`: leave it to Claude.
- Keep these ids and data attributes: `gQuiz`, `gDare`, `gNote`, `gNoteB`, `gCopy`, `gListen`, `data-gs`, `data-gv`, `data-gt`, `data-qo`, `data-zoom`.
- `growth-map.jpg` is the growth map image used on Home and the Knowledge map.
