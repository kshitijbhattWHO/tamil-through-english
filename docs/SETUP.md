# Setup (each learner, on their own computer)

You need: **Python 3.9+**, a browser (Chrome, Edge or Safari; Firefox often has no system voices), **git**, and an AI
coding assistant that can work in a folder (Claude Code, Codex, or similar). Small local models (e.g. through Ollama) can
run the pages' feedback loop, but reading book photos and writing lessons needs a strong model; that combination is untested. Nothing else is required.
Speech-to-text and a Tamil voice are optional extras.

## 1. Get it
```sh
git clone <this repo> tamil
cd tamil
```
macOS already has Python 3 (`python3 --version`; if missing, `xcode-select --install`). On Windows, use the
Python installer from python.org, or WSL.

**Windows without WSL:** turn on symlinks before cloning (`git config --global core.symlinks true`, with Developer
Mode on), or Claude Code won't see the skills in `.claude/skills/`. Other tools read `.agents/skills/` directly.

## 2. Start the practice server
```sh
python3 serve.py
```
It opens http://127.0.0.1:8770 (on WSL it only prints the address: open it in your Windows browser, which has the Windows voices). Your attempts are saved in
`learner/practice.sqlite3` on this computer only.

**Starting and stopping.** Run these in the `tamil` folder:

| You want to | Do this |
|---|---|
| Start it and keep the terminal | `python3 serve.py` (stop with Ctrl+C in that terminal) |
| Start it in the background, so the terminal can be closed | `python3 serve.py --start` |
| Stop it | `python3 serve.py --stop`, or the **Stop the practice server** button at the bottom of the home page |
| See whether it is running | `python3 serve.py --status` |

On WSL keep one WSL window open after `--start`: Windows may shut WSL down, and the server with it, when the
last one closes. Closing the browser tab does not stop the server; it is small and can stay on, but it stops when the computer
restarts. If the page says it cannot reach the server, start it again. On Windows without WSL, type `python`
instead of `python3` if that is how Python is installed.

## 3. Start your AI teacher in this folder
- **Claude Code:** `claude` in the `tamil` folder. It reads `CLAUDE.md` → `AGENTS.md`.
- **Codex / others:** start it in the folder. It reads `AGENTS.md`.

Then say **`/tamil-setup`** (or "run the tamil-setup skill"). It makes your personal `learner/` folder, asks what you
want Tamil for, and walks you through **Setup check** (`/practice/setup-check.html`): Tamil font, Tamil voice,
speech-to-text.

## 4. The book
The course is built from a spoken-Tamil book you own (we use the Auroville Language Lab book). Photograph each
page and put the photos in `book/photos/`, or put a PDF of the book in `book/`, then ask your teacher:
**`/tamil-book`**. Text copied out of a PDF can come out scrambled (shifted letters, missing vowel marks); the
skill checks for this and reads the Tamil from page images when it does. Nothing from the book is ever
published: `book/` and `course/` are ignored by git.

If two people learn from the same book, one of you can build `course/` and share the folder privately (a private
repo or a shared drive). Then both of you practise the same drills, and your monthly checks can be compared.
Keep `learner/` separate.

## 5. Every day
1. `python3 serve.py`, then **Daily practice** (about 10 minutes).
2. Use one of the day's phrases for real.
3. Next day: **`/tamil-day`**, paste "Copy results", and say what you said or heard.

## Optional extras
- **A Tamil voice** for the listen buttons. macOS: System Settings → Accessibility → Spoken Content → System voice →
  Manage Voices → Tamil. Windows: Settings → Time & language → Speech → Add voices → Tamil. Then
  `python3 -I scripts/make-audio.py --backend mac` (or `windows`) records every course sentence, so the buttons
  work in any browser. `--backend edge` uses Microsoft's online voices. That **sends the sentences to an online
  service**, and needs `pip install edge-tts`; use it only if you're OK with that.
- **Speech-to-text** for automatic marking: [Handy](https://handy.computer) (free, offline). Pick a Whisper model,
  set the language to Tamil, and turn post-processing off. Then try the speech-to-text part of Setup check.
  Recognisers are weak on colloquial Tamil, so self-marking stays the default; switch only if the check scores 80%+.
  Which Whisper size runs well on which computer is not tested yet: start with the largest Handy offers, and step down if it's slow.

## Keeping private things private (do this once per clone)
This repository is public; your book, course, notes and any keys are not. Turn the leak guard on:
```sh
git config core.hooksPath scripts/hooks
```
From then on every commit and push is checked (`scripts/check-leaks.py`): nothing from `book/`, `course/` or
`learner/`, no keys, tokens or passwords, no home-folder paths or e-mail addresses, no sentences from your book, no
PDFs, photos, audio, models or databases. To have it also catch your own name, employer or a licence number, list
them one per line in `.git/info/leak-words`; that file lives only on your computer and is never committed.

- Log in to services with their own tools (`hf auth login`, `gh auth login`). Never paste a key into a file here.
- Check everything already tracked: `python3 scripts/check-leaks.py --tree`; the whole history: `--history`.
- If a secret is ever pushed, deleting it in a later commit is not enough: revoke the key at the service first.

