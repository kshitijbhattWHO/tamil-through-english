# Data formats

All course and learner data is plain JSON or Markdown, written by the AI teacher and read by `serve.py`
(`GET /api/data`). A missing file is treated as empty, so a fresh clone works.

## `course/drills.json`: sentences for the daily page
```json
{ "drills": [
  { "id": "B1-01", "targets": ["<Tamil as printed>", "<another accepted form>"], "en": "Hello", "source": "book p. 3" },
  { "id": "B1-02", "q": "<Tamil question>", "en": "hint: answer about yourself", "targets": ["<Tamil answer>"], "source": "book p. 4" },
  { "id": "B1-R1", "mode": "read", "targets": ["<Tamil>"], "source": "book p. 3" },
  { "id": "B1-O1", "mode": "open", "en": "Ask the price of three things at the market." },
  { "id": "X-01", "targets": ["<Tamil>"], "en": "…", "unverified": true, "priority": true }
] }
```
- `id` is the schedule key: never reuse or renumber one.
- No `mode` = recall (English shown, Tamil hidden). `read` = read aloud. `open` = free answer, not graded.
- `unverified`: not from the book or a native speaker. The page shows a warning.
  `"unverified": "script"`: the book prints the sentence in Latin letters only, and the Tamil letters in `targets`
  were added so that audio and speech recognition can work. The page says that only the letters are unconfirmed.
- `lesson` (any mode): file name of the lesson that teaches this sentence, e.g. `"0002-this-and-that.html"`. The daily page
  first offers the sentence only after the learner has answered something on that lesson page (teach before
  testing). Until then it says which lesson comes next, or that the lesson is not written yet. Leave it out and
  the sentence is offered straight away.
- `priority`: new item jumps the queue (e.g. a phrase needed in real life this week).
- `names`: words that count as right whatever is heard (people's or place names), e.g. `["Auroville"]`.
- `audio`: a URL to a real recording, e.g. `/course/audio/book-track-03.mp3`.

## `course/gloss.json`: English meanings
```json
{ "<Tamil sentence or word, exactly as in drills/lessons>": { "en": "Hello", "parts": [["<Tamil word>", "meaning"]] } }
```
Every Tamil target and question needs an entry. The pages warn in the console when one is missing.

Optional `"roman"`: the sentence or word **in Latin letters exactly as the book prints it**. Books that romanise
by sound can't be reproduced from a letter table, so when `roman` is given the pages show it instead of the
automatic romanisation (whole sentences first, then word by word). A part can carry it as a third element:
`["<Tamil word>", "meaning", "<as printed>"]`. Optional `"source"`: `"book p. N"`.

## `course/romanisation.json`: the book's spelling (optional)
`{ "name": "Language Lab scheme", "units": { "ḻ": "zh", "ā": "aa" } }`. Keys are ISO 15919 units from
`engine/tamil.js`. Only the differences.

Optional sound key, shown folded on every page as "How to say these spellings" (open on the first visit):
`"key": [["u", "as in good"], …]`, `"keyNote": "…"`, `"keySource": "book p. N"`. Only what the book says.

## `course/script.json`: sound notes for the letters page (optional)
`{ "notes": { "ழ": "short note (book p. 2)" } }`

## `course/audio/manifest.json`
`{ "<Tamil text>": "<file in course/audio/>" }`. Made by `scripts/make-audio.py`. Real recordings can be added by hand.

## `learner/today.json`: today's real-life phrases (written by `/tamil-day`)
```json
{ "date": "2026-12-05", "note": "…", "phrases": [ { "ta": "<Tamil>", "en": "…", "where": "at the shop", "source": "book p. 12", "unverified": false, "roman": "<optional: as printed>" } ] }
```

## `learner/server.json`, `learner/server.log`
Written by `serve.py` while it runs: `{pid, port}` of the running server (removed when it stops), so that
`python3 serve.py --stop` and `--status` can find it; the log holds the output of a background (`--start`) server.
Safe to delete.

## `learner/practice.sqlite3`: every attempt
Table `attempts`: `uid, ts, date, page, item, attempt, score, target, heard, mode, prompt`.
`mode` is `self`, `auto`, `auto+self` (self-mark after the recogniser missed), `open`, `choice`, `typed`, `letter-roman`, `letter-ta`.
The schedule is rebuilt from first tries (`attempt = 1`) on every page load (`engine/srs.js`).
Ask the database directly: `sqlite3 learner/practice.sqlite3 "select date, item, score, heard from attempts order by ts desc limit 20"`.
