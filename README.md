# Tamil, through English

A self-study system for **spoken Tamil as used around Pondicherry and Auroville**, for people who learn through English.
You practise ~10 minutes a day in the browser, use a phrase or two for real, and talk it over the next day with an
AI teacher (Claude Code, Codex, or similar) that keeps your records and builds the next step.

**Status:** pilot. Two learners are testing it for a year before it's offered more widely. Things will change.

## How it works
- **The book is the source.** The course is built from a spoken-Tamil book you own (photos or PDF → transcription →
  lessons and drills). The AI teacher is told never to teach Tamil from memory, and to mark anything it can't source
  as *unverified*. The book and everything made from it stay on your computer (`book/`, `course/` are gitignored).
- **Daily loop:** `practice/daily.html` (spaced review, about 10 sentences a day) → real life → `/tamil-day`.
- **Script:** `practice/script.html` teaches the letters in small groups, table first, then spaced review. It works
  before the book is in.
- **Marking:** mark yourself (listen and compare), or, if your speech-to-text handles Tamil well enough, automatic
  marking from its transcript. Self-marking is the default.
- **Your data stays local:** `serve.py` runs on 127.0.0.1 only; attempts go into `learner/practice.sqlite3`.
- **A year in numbers:** a fixed monthly check (read, understand, say, numbers), the same items every month.

## Start
See **[docs/SETUP.md](docs/SETUP.md)**. In short: `python3 serve.py`, start your AI assistant in this folder, say `/tamil-setup`.

## Layout
| Path | |
|---|---|
| `AGENTS.md` | The teacher's rules (every AI tool reads this; `CLAUDE.md` points to it) |
| `.agents/skills/` | `tamil-setup`, `tamil-book`, `tamil-day`, `teach` (symlinked into `.claude/skills/`) |
| `engine/` | Shared components: script + romanisation, grader, quiz, scheduler, voice, database client, styles |
| `practice/` | Daily practice, letters, setup check |
| `serve.py` | Local server + practice database (Python standard library only) |
| `scripts/make-audio.py` | Record course sentences with a Tamil system voice |
| `templates/` | Starting files for a new learner |
| `docs/` | Setup, data formats |
| `book/`, `course/`, `learner/` | **Yours, never committed**: book photos or PDFs, the course made from them, your records |

## Credits
- The `teach` skill is adapted from [mattpocock/skills](https://github.com/mattpocock/skills) (MIT; see
  `.agents/skills/teach/LICENSE`). The layout note at its top is our change.
- Tamil letters and the default romanisation (ISO 15919): Unicode and Wikipedia, *Tamil script*.
- The engine grew out of a personal Catalan-learning workspace built with the same skill.

## Licence
[MIT](LICENSE): anyone may use, copy, change and share this template, for any purpose, keeping the licence notice.
It covers what is in this repo only. A book you build a course from keeps its own copyright, which is why `book/` and
`course/` are never committed.
