#!/usr/bin/env python3
"""Leak guard for this public repository (Python 3.9+, standard library only).

    python3 scripts/check-leaks.py            # what is staged for the next commit (the pre-commit hook runs this)
    python3 scripts/check-leaks.py --tree     # every tracked file
    python3 scripts/check-leaks.py --history  # every line ever added, in all commits (slow on big repos)

Stops a commit that would publish:
  1. anything from book/, course/ or learner/ (only their README.md is public);
  2. keys, tokens, passwords, private keys, .env and credential files;
  3. personal details: home-folder paths, e-mail addresses, and the words in the optional private file
     .git/info/leak-words (one per line: your name, employer, licence numbers, anything that must never go out);
  4. sentences from the book: any multi-word line of your local course/gloss.json or course/drills.json;
  5. files that don't belong in the engine: PDFs, photos, audio, model weights, databases, anything over 500 KB.

A line that is a deliberate example can end with the marker  leak-ok  to be let through. Read before you add it.
Exit code 0 = clean, 1 = something found. It prints where, never the secret itself.
"""
import json, os, re, subprocess, sys

ROOT = subprocess.run(['git', 'rev-parse', '--show-toplevel'], capture_output=True, text=True).stdout.strip() or '.'
PRIVATE_DIRS = ('book/', 'course/', 'learner/')
PUBLIC_IN_PRIVATE = {'book/README.md', 'course/README.md', 'learner/README.md'}
BAD_NAMES = re.compile(r'(^|/)(\.env(\..*)?|\.npmrc|\.pypirc|\.netrc|id_(rsa|dsa|ecdsa|ed25519)|credentials(\.json)?|'
                       r'secrets?(\.(json|ya?ml|toml))?|settings\.local\.json|token(\.txt)?|.*\.(pem|key|p12|pfx|keystore|jks|kdbx))$', re.I)
BAD_TYPES = re.compile(r'\.(pdf|png|jpe?g|heic|gif|webp|tiff?|wav|mp3|m4a|ogg|flac|mp4|mov|sqlite3?|db|onnx|safetensors|'
                       r'pt|pth|bin|gguf|ckpt|zip|tar|gz|7z|lic|license-key)$', re.I)
MAX_BYTES = 500 * 1024
SECRETS = [
    ('private key', re.compile(r'-----BEGIN [A-Z ]*PRIVATE KEY-----')),
    ('Hugging Face token', re.compile(r'\bhf_[A-Za-z0-9]{30,}\b')),
    ('GitHub token', re.compile(r'\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})\b')),
    ('Anthropic / OpenAI style key', re.compile(r'\bsk-[A-Za-z0-9_-]{20,}\b')),
    ('AWS access key', re.compile(r'\b(AKIA|ASIA)[0-9A-Z]{16}\b')),
    ('Google API key', re.compile(r'\bAIza[0-9A-Za-z_-]{35}\b')),
    ('Slack token', re.compile(r'\bxox[abprs]-[A-Za-z0-9-]{10,}\b')),
    ('JSON web token', re.compile(r'\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b')),
    ('password in a URL', re.compile(r'[a-z][a-z0-9+.-]*://[^/\s:@]+:[^/\s:@]{3,}@')),
    ('assigned secret', re.compile(r'''(?i)\b(api[_-]?key|secret|token|passw(or)?d|auth|licen[cs]e[_-]?key)\b["']?\s*[:=]\s*["']([^"'\s]{12,})["']''')),
    ('home folder path', re.compile(r'(/home/(?!user\b|you\b|me\b|runner\b)[a-z_][a-z0-9_-]+/|/Users/(?!you\b|me\b|Shared\b|user\b|<)[A-Za-z0-9._-]+/|[A-Z]:\\Users\\(?!you\b|<)[A-Za-z0-9._-]+\\|/mnt/[a-z]/Users/(?!<)[A-Za-z0-9._-]+/)')),
    ('e-mail address', re.compile(r'\b[A-Za-z0-9._%+-]+@(?!example\.(com|org|net)\b|users\.noreply\.github\.com\b)[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}\b')),
]
OK_MARK = 'leak-ok'


def git(*args, binary=False):
    r = subprocess.run(['git', '-C', ROOT] + list(args), capture_output=True)
    return r.stdout if binary else r.stdout.decode('utf-8', 'replace')


def private_words():
    words = []
    try:
        with open(os.path.join(git('rev-parse', '--git-dir').strip() if os.path.isabs(git('rev-parse', '--git-dir').strip())
                               else os.path.join(ROOT, git('rev-parse', '--git-dir').strip()), 'info', 'leak-words'), encoding='utf-8') as f:
            words = [w.strip() for w in f if w.strip() and not w.startswith('#')]
    except OSError:
        pass
    return [(w, re.compile(re.escape(w), re.I)) for w in words]


def book_lines():
    """Multi-word sentences of the local course (never committed): a commit must not contain them."""
    out = set()
    def add(s):
        s = re.sub(r'\s+', ' ', str(s or '')).strip(' .?!,').lower()
        if len(s.split()) >= 3 and len(s) >= 14:
            out.add(s)
    try:
        g = json.load(open(os.path.join(ROOT, 'course', 'gloss.json'), encoding='utf-8'))
        for k, v in (g.items() if isinstance(g, dict) else []):
            add(k)
            if isinstance(v, dict):
                add(v.get('roman'))
    except (OSError, ValueError):
        pass
    try:
        d = json.load(open(os.path.join(ROOT, 'course', 'drills.json'), encoding='utf-8'))
        for it in d.get('drills', []):
            for t in it.get('targets') or []:
                add(t)
    except (OSError, ValueError, AttributeError):
        pass
    return out


def check_path(path, size, found):
    if path.startswith(PRIVATE_DIRS) and path not in PUBLIC_IN_PRIVATE:
        found.append((path, 0, 'file inside book/, course/ or learner/ (never public)'))
    if BAD_NAMES.search(path):
        found.append((path, 0, 'file name looks like a key, credential or local-settings file'))
    if BAD_TYPES.search(path):
        found.append((path, 0, 'file type does not belong in the public engine (document, photo, audio, model, database, archive)'))
    if size is not None and size > MAX_BYTES:
        found.append((path, 0, f'file is {size // 1024} KB (limit {MAX_BYTES // 1024} KB)'))


def check_line(path, no, line, found, words, book):
    if OK_MARK in line:
        return
    for name, rx in SECRETS:
        if rx.search(line):
            found.append((path, no, name))
    for w, rx in words:
        if rx.search(line):
            found.append((path, no, 'a word from your private list (.git/info/leak-words)'))
    if book:
        low = re.sub(r'\s+', ' ', line).lower()
        if any(b in low for b in book):
            found.append((path, no, 'a sentence from the book / course'))


def staged(found, words, book):
    for path in git('diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z').split('\0'):
        if not path:
            continue
        size = len(git('show', ':' + path, binary=True))
        check_path(path, size, found)
    cur, no = None, 0
    for line in git('diff', '--cached', '--unified=0', '--no-color', '--diff-filter=ACMR').splitlines():
        if line.startswith('+++ '):
            cur = line[6:] if line.startswith('+++ b/') else None
        elif line.startswith('@@'):
            m = re.search(r'\+(\d+)', line); no = int(m.group(1)) - 1 if m else 0
        elif line.startswith('+') and cur:
            no += 1
            check_line(cur, no, line[1:], found, words, book)


def tree(found, words, book):
    for path in git('ls-files', '-z').split('\0'):
        if not path:
            continue
        full = os.path.join(ROOT, path)
        if os.path.islink(full) or not os.path.isfile(full):
            continue
        check_path(path, os.path.getsize(full), found)
        try:
            with open(full, encoding='utf-8') as f:
                for no, line in enumerate(f, 1):
                    check_line(path, no, line, found, words, book)
        except (UnicodeDecodeError, OSError):
            found.append((path, 0, 'not a text file'))


def history(found, words, book):
    for path in sorted(set(git('log', '--all', '--name-only', '--format=').split())):
        check_path(path, None, found)
    commit, cur = '', None
    for line in git('log', '--all', '-p', '--unified=0', '--no-color', '--format=commit %h').splitlines():
        if line.startswith('commit '):
            commit = line[7:]
        elif line.startswith('+++ '):
            cur = line[6:] if line.startswith('+++ b/') else None
        elif line.startswith('+') and cur:
            check_line(f'{commit}:{cur}', 0, line[1:], found, words, book)


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else '--staged'
    if mode not in ('--staged', '--tree', '--history'):
        print(__doc__); return 2
    found, words, book = [], private_words(), book_lines()
    {'--staged': staged, '--tree': tree, '--history': history}[mode](found, words, book)
    seen, out = set(), []
    for f in found:
        if f not in seen:
            seen.add(f); out.append(f)
    if not out:
        print(f'leak check ({mode[2:]}): clean')
        return 0
    print(f'leak check ({mode[2:]}): {len(out)} problem(s). Nothing was committed.\n', file=sys.stderr)
    for path, no, what in out:
        print(f'  {path}{":" + str(no) if no else ""}  ->  {what}', file=sys.stderr)
    print('\nFix or unstage these (git restore --staged <file>). If a line is a deliberate example, end it with the\n'
          f'marker "{OK_MARK}". Do not skip this check with --no-verify.', file=sys.stderr)
    return 1


if __name__ == '__main__':
    sys.exit(main())
