---
name: tamil-setup
description: First run for a new Tamil learner on this computer. Creates the personal learner/ folder from templates/, asks about their mission, and walks them through the setup check (server, Tamil font, Tamil voice, speech-to-text). Use when learner/MISSION.md does not exist yet, or the learner says they are new or on a new computer.
---

# Tamil setup (first run)

Read `AGENTS.md` first. Everything you create here goes in `learner/` (gitignored, personal).

## 1. Personal folder
First, if this is a git clone, turn the leak guard on: `git config core.hooksPath scripts/hooks` (see `docs/SETUP.md`,
last section). Offer to add the learner's name and employer to `.git/info/leak-words` so they can never be committed.
If `learner/MISSION.md` already exists, **stop and ask** whether this is a new computer for the same learner (then skip to
step 3) or a different learner (each learner needs their own clone of the repo; don't overwrite someone's records).
Otherwise copy `templates/MISSION.md`, `templates/NOTES.md` and `templates/PROGRESS.md` into `learner/`, and create
`learner/learning-records/`, `learner/lessons/` and `learner/diary/`.

## 2. Mission (a short conversation, not a form)
Ask, one or two questions at a time:
- Why Tamil? Who do they want to speak with, and where (shop, work site, neighbours, drivers, offices)?
- What would "it's working" look like in 3 months, and in a year? Make it concrete and checkable.
- Which languages do they already speak? (Bridges: e.g. Hindi or French speakers can lean on what they know. Don't
  assume; ask.)
- How much time per day, realistically?
Fill `learner/MISSION.md` in their words. Note preferences in `learner/NOTES.md`.

## 3. Setup check
1. Start the server: `python3 serve.py --start` runs it in the background (run it yourself if your tool can; otherwise ask the learner
   to run it in a terminal). It opens http://127.0.0.1:8770.
   **Tell the learner, and write in `learner/NOTES.md` → *Setup*, how to start and stop it:** start with
   `python3 serve.py --start`; stop with `python3 serve.py --stop` or the **Stop the practice server** button on the
   home page; `python3 serve.py --status` says whether it is running. Don't assume they know what Ctrl+C or a
   background process is. Have them stop it and start it once themselves before moving on.
2. Ask them to open **Setup check** (`/practice/setup-check.html`), go through the four checks, and paste the
   "Copy the result" text back to you.
3. Record the result in `learner/NOTES.md` → *Setup*. Then help with what failed:
   - **No Tamil font:** suggest Noto Sans Tamil.
   - **No Tamil voice:** give the steps on the page for their OS. If they want recordings, `scripts/make-audio.py`
     (`--backend mac` / `windows`). Mention `--backend edge` only as an option that sends text online, and let them decide.
   - **Speech-to-text:** optional. If the average was 80%+ over 3 tries, tell them they can switch the drills to
     speech-to-text. Otherwise self-marking is the default and is fine.
4. If `course/` is empty, explain that the course is made from the book (`/tamil-book`). Until then: the letters
   page (`/practice/script.html`) works.

## 4. Baseline
If `course/benchmark.md` exists, run the day-1 check now (see `/tamil-day`, *Monthly check*) and record it in
`learner/PROGRESS.md`. If it doesn't exist yet, note in `learner/NOTES.md` that the baseline is pending; `/tamil-book`
creates the benchmark.

End by telling them the daily loop in three lines: practise (`/practice/daily.html`), use one phrase for real, run
`/tamil-day` tomorrow with the results.
