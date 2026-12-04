# book/ (never committed)

Your own photos or scans of the source book, and their page-by-page transcription. Copyrighted: git ignores
everything here except this file.

- `photos/`: put the page photos here (any names; JPG, PNG, HEIC or PDF).
- A PDF of your own book is fine too (here or in its own folder under `book/`). Text copied out of a PDF can come out
  scrambled (shifted letters, missing accents and long-vowel marks), so `/tamil-book` checks each PDF's text against
  the rendered page and reads the Tamil from the page images when they differ.
- `pages/`: written by `/tamil-book`: `pNNN.md` per page, `index.md`, `QUERIES.md` (spots to check against the paper book).
