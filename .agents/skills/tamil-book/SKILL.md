---
name: tamil-book
description: Read the source book (phone photos or scans of the Auroville Language Lab spoken-Tamil book, or another book) into book/pages/ transcriptions, then build the shared course from it - course/RESOURCES.md, the romanisation scheme, script notes, drills, glossary, benchmark and the first lesson. Use when the learner has put photos in book/photos/ or says the book scans are ready. Can be re-run when more pages are added.
argument-hint: "[optional: page range, or notes about the photos]"
---

# Tamil book → course

Read `AGENTS.md` first. **Copyright rule:** the book and everything transcribed or derived from it stays in `book/`
and `course/` (both gitignored). Never put book text, examples or tables into `engine/`, `practice/`, `docs/`,
`README.md` or any other versioned file. Check `git status` at the end: nothing from `book/` or `course/` may show up.

## 0. Inventory
- Photos go in `book/photos/` (any names; JPG/PNG/HEIC, or a PDF). List them, sort into page order (by file name or
  EXIF time; ask if unclear), and write `book/pages/index.md`: one line per page: photo file → page number → topic.
- Missing pages, double shots, blurry shots: list them and ask the learner to retake; carry on with the rest.
- HEIC on macOS: `sips -s format jpeg in.heic --out out.jpg`. Large photos: resize to about 1600 px on the long side
  before reading. Never run a script from inside `book/`.
- **PDFs are a normal input.** Learners often bring a PDF of their own book (e.g. in `book/photos/` or its own folder
  under `book/`). For PDFs, `index.md` lists page ranges and what each covers instead of photo files.
- **Never trust a PDF's text layer until you've checked it.** A PDF can look like text yet copy out scrambled: older
  documents often set the target language in a custom (non-Unicode) font, so copied letters come out shifted and
  accents or long-vowel marks are silently dropped. This happens even when the language is written in Latin
  letters. For each PDF:
  1. `pdffonts file.pdf`: a font with `Custom` encoding and `uni` = `no` is a warning sign.
  2. Extract one page (`pdftotext -f N -l N -layout file.pdf -`), render the same page
     (`pdftoppm -f N -l N -r 110 -png file.pdf /tmp/page`), and compare the two word by word, especially the
     Tamil and its diacritics.
  3. If they differ, transcribe the Tamil from the rendered images. Don't write a decoder for the scrambled text:
     a letter shift can't bring back dropped marks (a vs ā). English that copies out correctly may be taken from
     the text layer, checked against the image. Record the result of the check in `index.md`.
  4. No text layer at all (scanned pages): render to images and read them like photos.

## 1. Read the book: notes, not a copy (`book/notes/`)
**Do not make a full verbatim copy of a copyrighted book**, even in a private folder. Transcribe **one** page in
full (`book/pages/pNNN.md`, rules below) so the learner can check how accurately you read the print. After their
OK, write **study notes in your own words**, one file per lesson or section (`book/notes/L01.md` …): what is on
which page, what the section teaches, which words and short phrases the course will quote (each with its page),
and print oddities. The course then quotes only the short everyday phrases it drills, each cited to its page; the
learner reads the full text in their own copy. Before a line goes into the drills, re-read it from the page at
150 dpi or more. Queries work the same way as below.

### The sample page (`book/pages/pNNN.md`)
For each page, read the image (photo or rendered PDF page) and write a faithful transcription: headings, tables
(as Markdown tables), Tamil script exactly as printed, the book's own romanisation exactly as printed, and the English. Mark anything you
can't read with certainty as `[?…?]`. **Never guess Tamil.** A wrong letter here becomes a wrong lesson. Collect the
unclear spots in `book/pages/QUERIES.md` (page, line, what's unclear) for the learner to check against the paper book.
Work in batches of about 5 pages and show the learner one finished page early, so they can check the quality.

### Books with no Tamil script
Some books print Tamil in Latin letters only. Keep the printed spelling as the thing the learner sees: put it in
`roman` in `course/gloss.json` (`docs/DATA.md`). Audio and speech recognition need Tamil letters, so add them as
`targets`, mark every such drill `"unverified": "script"`, and check your letters against the printed spelling
sound by sound (a small script that maps both to sound classes; keep dental and retroflex apart). Where your
letters and the printed spelling disagree, hold the item back for a Tamil speaker instead of drilling it. In the
benchmark, "read" then means reading the printed spelling aloud with the right sounds; leave your own Tamil
letters out of the benchmark altogether, because it must not change when a speaker corrects them. Use the
book's spoken forms, not written-language ones. If one word is spelt several ways, use the spelling of the
lesson's own vocabulary list or table and record the rule in `course/RESOURCES.md`.

## 2. What kind of book is it?
Write `course/RESOURCES.md` (format: `.agents/skills/teach/RESOURCES-FORMAT.md`). The book is the primary source:
its title, authors (Auroville Language Lab or whoever is printed), edition and year as printed, and what each
section covers, with page numbers. Add other sources only if you have checked them (e.g. Wikipedia *Tamil script*
for letters, already used by `engine/tamil.js`).

## 3. Romanisation (`course/romanisation.json`)
Work out the book's own romanisation from its tables and examples. Compare it with ISO 15919 in `engine/tamil.js`.
Write only the differences as `{"name": "...", "units": {"ḻ": "zh", ...}}`. If the book is inconsistent, choose its
most frequent spelling and record the choice in `course/RESOURCES.md`. Check it: open `/practice/script.html` and
compare a few letters with the book.

## 4. Sounds (`course/script.json`)
If the book has a pronunciation section: `{"notes": {"ழ": "short note in the book's words (p. N)", ...}}`. Notes
appear under the letters on the script page. Only what the book says, with the page.

## 5. Course spine
- `course/syllabus.md`: the book's sections in a sensible order for **spoken** use (greetings, numbers and money,
  shop and market, directions, people and family, work, time), each with page refs, and what the learner will be
  able to *do* after it.
- `course/drills.json` (format: `docs/DATA.md`): start with 15–25 sentences from the first sections. Every drill
  has `targets` (Tamil script as printed), `en`, and `source` (`"book p. N"`). Read-aloud (`"mode": "read"`) and
  one or two `"mode": "open"` prompts too. Ids: `B<section>-<nn>` (e.g. `B1-03`); never reuse or renumber an id
  (the schedule is keyed on it). Give every drill `"lesson"`: the file name of the lesson that teaches it,
  even if that lesson is not written yet. The daily page then holds the sentence back until the lesson has been
  done, so nothing is tested before it is taught; list the planned lesson files in `course/syllabus.md`.
- `course/gloss.json`: an English meaning for **every** Tamil target and question, with `parts` (word by word) where the
  book gives them.
- `course/benchmark.md` (write it only once the whole book has been read): the fixed monthly check, 40 items from across the **whole** book (not only the first
  sections): 10 read (Tamil script → say it), 10 understand (hear → meaning), 10 say (English → Tamil), 10 numbers
  and prices. Say how each is scored. It must never change once a learner has used it; if it must, version it
  (`benchmark-v2.md`) and say so in `learner/PROGRESS.md`.

## 6. First lesson
Run `/teach` for lesson `course/lessons/0001-…html` on the first section the learner needs for real life (usually
greetings + "how much is it?"). Lessons link `/engine/style.css`, `/engine/tamil.js`, `/engine/db.js`,
`/engine/voice.js`, then `/engine/quiz.js` and `/engine/speak.js` at the end of the body. Teach before testing; every
Tamil word with romanisation and meaning; cite book pages.

## 7. Audio, then check
- If the learner has a Tamil voice: `python3 -I scripts/make-audio.py --backend mac|windows` (ask first; never
  `edge` without their explicit OK).
- Start `serve.py` and open the home page, daily page, script page and the lesson. No console errors (headless
  Chrome if you have it). Drills appear, meanings show, the listen buttons work or say "no Tamil voice".
- `git status`: nothing from `book/` or `course/`.

Tell the learner what was built, what's in `book/pages/QUERIES.md` for them to check, and suggest they run
`/tamil-setup` (if not done), then the day-1 baseline.
