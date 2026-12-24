# Adding next month's Learn & Share posts

The feed never "ends". Each month you add more posts, and they drop every Friday. Old posts stay in the feed.

## Easiest way

Ask Claude: *"Add next month's Learn & Share posts (from DATE to DATE) to the REORTS repo and update the app."* Mention the themes or stories you want.

## By hand

Edit `content/build_learn_feed.py`, then run:

```bash
python3 content/build_learn_feed.py
```

This rewrites `learn-feed.json` and checks for mistakes (one post per date, valid quiz answers, sources present).

### 1. Add a theme for each new Friday (`WEEKS`)

```python
{"wk": 6, "rel": "2027-01-29", "name": "MOVE", "theme": "Prevention · Ergonomics", "c": "#2fe39a", "c2": "#ffd400", "em": "🏃",
 "about": "One line describing what this Friday's drop is about."},
```

`rel` must be a **Friday**. `c` and `c2` are the two colours of the drop.

### 2. Add sources (`S`)

```python
"my_key": ["Publisher — Title of the page", "https://real-source-url"],
```

### 3. Add one post per day (`DAYS`)

```python
dict(d="2027-01-29", pillar="Treatment", em="🦵", c="#2fe39a", c2="#39d0ff",
 title="Short, clear title",
 kicker="One-line subtitle",
 zen=dict(q="A genuine Zen line (keep it short).", by="Who said it, source"),
 stat=dict(n="7,000", l="what the number means"),
 story=["Paragraph 1 — the real story, in your own words.", "Paragraph 2."],
 learn="The lesson for a physio.",
 clinic="One practical thing to try in the next session.",
 future="Where physio is heading (or None).",
 share="One thing to share with a colleague, patient or family today.",
 quiz=dict(q="Question?", o=["Option A", "Option B", "Option C", "Option D"], a=1,
           why="Why the right answer is right."),
 dare="Today's small challenge.",
 boost="One energetic line for the daily pop-up.",
 src=src("my_key")),
```

`a` is the position of the correct option, counting from 0.

## House rules for posts

- **Knowledge, not self-praise:** each post teaches something and asks people to share it.
- **Real and sourced:** facts come from sources you can link. Write stories in your own words, and never copy paragraphs from an article.
- **Zen lines:** use traditional teachings and name the teacher or text.
- **No patient details:** never name or describe a real patient.
