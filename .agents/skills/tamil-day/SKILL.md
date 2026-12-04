---
name: tamil-day
description: The daily Tamil check-in. The learner pastes today's practice results and says what they said or heard in Tamil in real life. Grades and explains, logs real-life use in learner/diary/, writes learning records when there is evidence, updates learner/PROGRESS.md, and picks tomorrow's 1–3 real-life phrases (learner/today.json). Also runs the monthly check. Use whenever the learner reports on practice or real-life Tamil.
argument-hint: "[paste 'Copy results' / 'Copy progress' and tell me what you said or heard today]"
---

# Tamil day (the daily loop)

Read `AGENTS.md`, then `learner/MISSION.md`, `learner/NOTES.md`, the last 7 days of `learner/diary/`, and the
learning records that are still open. Keep the whole exchange short: the learner has had a day.

## 1. What came in
`$ARGUMENTS` may contain any of:
- **Copy results** from a page (speaking/quiz lines). Self-marked lines say `self`; automatic ones show what the
  recogniser heard. A low automatic score is **not** proof of a mistake (AGENTS.md rule 8): look at what was heard.
- **Copy progress** (streak, boxes): just update `learner/PROGRESS.md`.
- **Real life**, in their words: "I said X to the vegetable seller, she said something like Y and laughed".
  This is the most valuable part. If they gave none, ask once: *"Did you use any Tamil today, or hear something you
  wanted to understand?"* A "no" is fine. Don't push.

## 2. Respond (in this order, briefly)
1. **Real life first.** Work out what they probably said and heard. Check every Tamil form against the book
   (`book/pages/`, `course/`). Where the book doesn't cover it, say so plainly, and mark your suggestion
   *unverified, ask a Tamil speaker*. Spoken local forms often differ from written Tamil: never "correct" a
   local spoken form into the written one.
2. **Patterns in the drills**, not a list of every miss: the 1–2 things that would help most.
3. **One thing to do tomorrow.**

## 3. Write it down
- `learner/diary/YYYY-MM-DD.md`: the real-life report in their words, then what it was (Tamil, romanisation,
  meaning, source or *unverified*). Create it even if the day was only drills (one line).
- `learner/PROGRESS.md` → *Log*: one line (date · minutes if known · first-try avg · real-life use).
- `learner/learning-records/NNNN-*.md` **only with evidence**: their own sentence, their own mistake, or a real-life
  exchange (format: `.agents/skills/teach/LEARNING-RECORD-FORMAT.md`). Not "the lesson covered it".
- **New phrases** they needed in real life and that the book has: add them to `course/drills.json` (with
  `"source": "book p. N"`) and their meaning to `course/gloss.json`. Phrases the book doesn't have go into
  `course/drills.json` only with `"unverified": true`, and only if the learner wants them.
  If several learners share `course/`, tell the learner you changed it.
- **Next lesson.** If the daily page says sentences are waiting for a lesson that is not written yet (drills with a
  `"lesson"` file that does not exist), and the learner is passing most of what they have, write that lesson with
  `/teach` under exactly that file name (plan: `course/syllabus.md`). Don't remove the `lesson` field to get round it.

## 4. Tomorrow's real-life phrases (`learner/today.json`)
Pick 1–3 phrases they can **actually use tomorrow**, in a place from their mission (shop, auto, work site). Prefer:
something they needed today and didn't have; then the newest drills they've passed once.
Every phrase needs the Tamil, the English, and where to use it:
```json
{ "date": "YYYY-MM-DD", "note": "One line of encouragement or focus.",
  "phrases": [ { "ta": "…", "en": "…", "where": "at the vegetable stall", "source": "book p. 12" } ] }
```
Add `"unverified": true` to any phrase not from the book. The daily page shows these at the top.

## 5. Monthly check (first `/tamil-day` of each month, and day 1)
If `course/benchmark.md` exists and this month has no row in `learner/PROGRESS.md` → *Monthly check*: run it.
Use the **same items every month** (that's the point: the year-long comparison). Read/understand/say/numbers, 10
items each, scored the way `course/benchmark.md` says. Add the row. Don't teach during the check; afterwards, say
which part moved most since last month.
