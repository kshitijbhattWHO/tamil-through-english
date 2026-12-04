#!/usr/bin/env python3
"""Tamil practice: local web server + practice database (Python 3.9+, standard library only).

    python3 serve.py              # serves http://127.0.0.1:8770 and opens the browser; Ctrl+C stops it
    python3 serve.py --start      # same, but in the background: the terminal can be closed
    python3 serve.py --stop       # stops it (the home page also has a "Stop the practice server" button)
    python3 serve.py --status     # says whether it is running, and where
    python3 serve.py --port 8771 --no-open

Serves the engine pages and the learner's course, and stores every graded attempt in learner/practice.sqlite3.
Nothing leaves this computer: it listens on 127.0.0.1 only.

Security (the pages and the database share one origin, so no key file is needed):
  - Host must be 127.0.0.1:<port> or localhost:<port> (blocks DNS rebinding);
  - writes (POST) need Content-Type: application/json and, if an Origin is sent, it must be this server's own
    origin, so other websites can't write. No CORS headers are sent, so other websites can't read either;
  - only these paths are served: index.html, engine/, practice/, course/ (not course/private/), learner/lessons/.
    Never book/, the database, dotfiles or anything outside the repo (checked with realpath).
  - request bodies max 64 KB.

API
  GET  /api/health                         -> {ok, attempts, course, app, pid}
  POST /api/stop      {}                   -> stops this server (same checks as other writes)
  POST /api/attempts  {uid, ts, date, page, item, attempt, score, target, heard, mode, prompt}
                                           -> stores one attempt; the same uid twice is stored once
  GET  /api/attempts?page=daily.html&attempt=1   -> rows in time order (filters optional)
  GET  /api/data                           -> course + learner data for the pages (see docs/DATA.md); missing
                                              files come back empty, so a fresh clone works.
Dates come from the browser (the learner's local date).
"""
import argparse, json, mimetypes, os, re, signal, sqlite3, subprocess, sys, threading, time, webbrowser
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse, unquote

ROOT = os.path.dirname(os.path.realpath(__file__))
DB_PATH = os.path.join(ROOT, 'learner', 'practice.sqlite3')
RUN_PATH = os.path.join(ROOT, 'learner', 'server.json')   # {pid, port} of the running server
LOG_PATH = os.path.join(ROOT, 'learner', 'server.log')    # output of a background (--start) server
APP = 'tamil-practice'
MAX_BODY = 64 * 1024
FIELDS = ['uid', 'ts', 'date', 'page', 'item', 'attempt', 'score', 'target', 'heard', 'mode', 'prompt']
SERVED = ('index.html', 'engine/', 'practice/', 'course/', 'learner/lessons/')
NOT_SERVED = ('course/private/',)
DATE_RE = re.compile(r'^\d{4}-\d{2}-\d{2}$')
lock = threading.Lock()
mimetypes.add_type('text/javascript', '.js')
mimetypes.add_type('application/json', '.json')
mimetypes.add_type('audio/wav', '.wav')
mimetypes.add_type('audio/mpeg', '.mp3')


def connect():
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    return con


def init_db():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    with connect() as con:
        con.executescript('''
          CREATE TABLE IF NOT EXISTS attempts (
            id      INTEGER PRIMARY KEY,
            uid     TEXT UNIQUE NOT NULL,   -- made by the browser, so a retried send isn't stored twice
            ts      TEXT NOT NULL,          -- browser time, ISO
            date    TEXT NOT NULL,          -- browser local date YYYY-MM-DD
            page    TEXT NOT NULL,          -- daily.html, script.html, 0001-....html
            item    TEXT NOT NULL,          -- drill id
            attempt INTEGER,
            score   INTEGER,                -- NULL for open answers
            target  TEXT, heard TEXT, mode TEXT, prompt TEXT
          );
          CREATE INDEX IF NOT EXISTS attempts_page ON attempts(page, attempt, ts);
        ''')


def read_json(rel, default):
    path = os.path.join(ROOT, rel)
    try:
        with open(path, encoding='utf-8') as f:
            return json.load(f)
    except FileNotFoundError:
        return default
    except (OSError, ValueError) as e:
        print(f'warning: could not read {rel}: {e}', file=sys.stderr)
        return {'_error': f'{rel}: {e}'} if isinstance(default, dict) else default


def list_lessons(rel):
    d = os.path.join(ROOT, rel)
    try:
        names = sorted(n for n in os.listdir(d) if n.endswith('.html') and not n.startswith('.'))
    except FileNotFoundError:
        return []
    out = []
    for n in names:
        title = n
        try:
            with open(os.path.join(d, n), encoding='utf-8') as f:
                m = re.search(r'<title>(.*?)</title>', f.read(4096), re.S | re.I)
                if m:
                    title = re.sub(r'\s+', ' ', m.group(1)).strip()
        except OSError:
            pass
        out.append({'href': f'/{rel}/{n}', 'file': n, 'title': title})
    return out


def site_data():
    errors = []
    def get(rel, default):
        v = read_json(rel, default)
        if isinstance(v, dict) and '_error' in v:
            errors.append(v.pop('_error'))
        return v
    drills = get('course/drills.json', {'drills': []})
    return {
        'course': os.path.exists(os.path.join(ROOT, 'course', 'drills.json')),
        'drills': drills.get('drills', []) if isinstance(drills, dict) else [],
        'gloss': get('course/gloss.json', {}),
        'audio': get('course/audio/manifest.json', {}),
        'romanisation': get('course/romanisation.json', {}),
        'script': get('course/script.json', {}),
        'today': get('learner/today.json', {}),
        'lessons': list_lessons('course/lessons'),
        'myLessons': list_lessons('learner/lessons'),
        'errors': errors,
    }


class Handler(BaseHTTPRequestHandler):
    server_version = 'tamil-practice'
    sys_version = ''

    def log_message(self, fmt, *args):
        if not self.path.startswith('/api/'):
            return
        sys.stderr.write('%s %s\n' % (self.command, self.path.split('?')[0]))

    def send(self, code, body, ctype='application/json; charset=utf-8'):
        if not isinstance(body, (bytes, bytearray)):
            body = json.dumps(body, ensure_ascii=False).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(body)

    def host_ok(self):
        port = self.server.server_address[1]
        return self.headers.get('Host', '') in {f'127.0.0.1:{port}', f'localhost:{port}'}

    def origin_ok(self):
        o = self.headers.get('Origin')
        if o is None:
            return True
        port = self.server.server_address[1]
        return o in {f'http://127.0.0.1:{port}', f'http://localhost:{port}'}

    # ---------- GET ----------
    def do_GET(self):
        if not self.host_ok():
            return self.send(403, {'error': 'forbidden'})
        u = urlparse(self.path)
        if u.path == '/api/health':
            with lock, connect() as con:
                n = con.execute('SELECT COUNT(*) FROM attempts').fetchone()[0]
            return self.send(200, {'ok': True, 'attempts': n, 'app': APP, 'pid': os.getpid(),
                                   'course': os.path.exists(os.path.join(ROOT, 'course', 'drills.json'))})
        if u.path == '/api/attempts':
            q = parse_qs(u.query)
            where, args = [], []
            for k in ('page', 'item', 'date'):
                if k in q:
                    where.append(f'{k} = ?'); args.append(q[k][0])
            if 'attempt' in q:
                try:
                    args.append(int(q['attempt'][0])); where.append('attempt = ?')
                except ValueError:
                    return self.send(400, {'error': 'bad attempt'})
            sql = 'SELECT ' + ', '.join(FIELDS) + ' FROM attempts' + (' WHERE ' + ' AND '.join(where) if where else '') + ' ORDER BY ts, id'
            with lock, connect() as con:
                rows = [dict(r) for r in con.execute(sql, args)]
            return self.send(200, rows)
        if u.path == '/api/data':
            return self.send(200, site_data())
        return self.static(u.path)

    do_HEAD = do_GET

    def static(self, path):
        rel = unquote(path).lstrip('/') or 'index.html'
        if rel == 'favicon.ico':                 # browsers always ask; an empty answer keeps the console clean
            self.send_response(204); self.end_headers(); return
        if rel.endswith('/'):
            rel += 'index.html'
        if (not any(rel == s or (s.endswith('/') and rel.startswith(s)) for s in SERVED)
                or any(rel.startswith(s) for s in NOT_SERVED)
                or any(part.startswith('.') for part in rel.split('/'))):
            return self.send(404, b'not found', 'text/plain')
        full = os.path.realpath(os.path.join(ROOT, rel))
        real_rel = os.path.relpath(full, ROOT).replace(os.sep, '/')
        if (not full.startswith(ROOT + os.sep) or not os.path.isfile(full)      # symlinks: check where it really points
                or not any(real_rel == s or (s.endswith('/') and real_rel.startswith(s)) for s in SERVED)
                or any(real_rel.startswith(s) for s in NOT_SERVED)):
            return self.send(404, b'not found', 'text/plain')
        ctype = mimetypes.guess_type(full)[0] or 'application/octet-stream'
        if ctype.startswith('text/') or ctype in ('application/json', 'text/javascript'):
            ctype += '; charset=utf-8'
        with open(full, 'rb') as f:
            return self.send(200, f.read(), ctype)

    # ---------- POST ----------
    def do_POST(self):
        if not self.host_ok() or not self.origin_ok():
            return self.send(403, {'error': 'forbidden'})
        path = urlparse(self.path).path
        if path not in ('/api/attempts', '/api/stop'):
            return self.send(404, {'error': 'not found'})
        if not self.headers.get('Content-Type', '').startswith('application/json'):
            return self.send(415, {'error': 'json only'})
        if path == '/api/stop':
            self.send(200, {'ok': True, 'stopped': True})
            threading.Thread(target=self.server.shutdown, daemon=True).start()   # shutdown() must not run in this thread
            return
        try:
            n = int(self.headers.get('Content-Length', '0'))
        except ValueError:
            return self.send(400, {'error': 'bad length'})
        if n <= 0 or n > MAX_BODY:
            return self.send(413, {'error': 'too large'})
        try:
            row = json.loads(self.rfile.read(n).decode('utf-8'))
            assert isinstance(row, dict)
            vals = {k: row.get(k) for k in FIELDS}
            assert isinstance(vals['uid'], str) and 0 < len(vals['uid']) <= 80
            assert isinstance(vals['ts'], str) and len(vals['ts']) <= 40
            assert isinstance(vals['date'], str) and DATE_RE.match(vals['date'])
            assert isinstance(vals['page'], str) and 0 < len(vals['page']) <= 120
            assert isinstance(vals['item'], str) and 0 < len(vals['item']) <= 120
            assert vals['attempt'] is None or isinstance(vals['attempt'], int)
            assert vals['score'] is None or (isinstance(vals['score'], (int, float)) and 0 <= vals['score'] <= 100)
            for k in ('target', 'heard', 'mode', 'prompt'):
                vals[k] = '' if vals[k] is None else str(vals[k])[:2000]
        except (ValueError, AssertionError, UnicodeDecodeError):
            return self.send(400, {'error': 'bad row'})
        with lock, connect() as con:
            con.execute('INSERT OR IGNORE INTO attempts (' + ', '.join(FIELDS) + ') VALUES (' + ', '.join('?' * len(FIELDS)) + ')',
                        [vals[k] for k in FIELDS])
        return self.send(200, {'ok': True})


# ---------- start / stop / status ----------
def health(port, timeout=1.0):
    """The running server's /api/health answer, or None if nothing of ours answers on that port."""
    try:
        with urllib.request.urlopen(f'http://127.0.0.1:{port}/api/health', timeout=timeout) as r:
            d = json.loads(r.read().decode('utf-8'))
        return d if d.get('app') == APP else None
    except Exception:
        return None


def running(port=None):
    """(port, health) of a running practice server, looking at the given port and the one recorded in learner/server.json."""
    ports = [port] if port else []
    try:
        with open(RUN_PATH, encoding='utf-8') as f:
            ports.append(int(json.load(f)['port']))
    except Exception:
        pass
    if 8770 not in ports:
        ports.append(8770)
    for p in dict.fromkeys(ports):
        h = health(p)
        if h:
            return p, h
    return None, None


def forget_run_file():
    try:
        os.remove(RUN_PATH)
    except OSError:
        pass


def stop(port=None):
    p, h = running(port)
    if not p:
        forget_run_file()
        print('The practice server is not running.')
        return 0
    req = urllib.request.Request(f'http://127.0.0.1:{p}/api/stop', data=b'{}', method='POST',
                                 headers={'Content-Type': 'application/json'})
    try:
        urllib.request.urlopen(req, timeout=3).read()
    except Exception:
        pass
    for _ in range(30):
        if not health(p, 0.3):
            break
        time.sleep(0.1)
    else:   # it did not stop by itself: end the process the server named as its own
        try:
            os.kill(int(h['pid']), signal.SIGTERM)
        except (OSError, KeyError, ValueError) as e:
            print(f'Could not stop the practice server on port {p}: {e}', file=sys.stderr)
            return 1
    forget_run_file()
    print(f'Stopped the practice server (it was on http://127.0.0.1:{p}/). Your attempts are saved.')
    return 0


def status(port=None):
    p, h = running(port)
    if p:
        print(f'Running on http://127.0.0.1:{p}/  ({h.get("attempts", 0)} attempts saved).  Stop it: python3 serve.py --stop')
    else:
        print('Not running.  Start it: python3 serve.py   (or in the background: python3 serve.py --start)')
    return 0


def start_background(port, no_open):
    p, _ = running(port)
    url = f'http://127.0.0.1:{p or port}/'
    if p:
        print(f'Already running on {url}  Stop it: python3 serve.py --stop')
    else:
        os.makedirs(os.path.dirname(LOG_PATH), exist_ok=True)
        log = open(LOG_PATH, 'ab')
        kw = ({'creationflags': subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP}
              if os.name == 'nt' else {'start_new_session': True})
        subprocess.Popen([sys.executable, os.path.realpath(__file__), '--port', str(port), '--no-open'],
                         cwd=ROOT, stdin=subprocess.DEVNULL, stdout=log, stderr=log, **kw)
        for _ in range(50):
            if health(port, 0.3):
                break
            time.sleep(0.1)
        else:
            print(f'The practice server did not start. See {LOG_PATH}', file=sys.stderr)
            return 1
        print(f'Tamil practice is running in the background on {url}')
        if is_wsl():
            print('WSL: keep one WSL window open. Windows may shut WSL down, and this server with it, when the last one closes.')
        else:
            print('You can close this terminal.')
        print('Stop it: python3 serve.py --stop  (or the Stop button on the home page)')
    if not no_open and not is_wsl():
        webbrowser.open(url)
    elif not no_open:
        print('WSL: open that address in your Windows browser (Edge or Chrome).')
    return 0


def is_wsl():
    try:
        return 'microsoft' in open('/proc/version').read().lower()
    except OSError:
        return False


def main():
    ap = argparse.ArgumentParser(description='Tamil practice server')
    ap.add_argument('--port', type=int, default=None, help='default 8770')
    ap.add_argument('--no-open', action='store_true', help="don't open the browser")
    g = ap.add_mutually_exclusive_group()
    g.add_argument('--start', action='store_true', help='run in the background (the terminal can be closed)')
    g.add_argument('--stop', action='store_true', help='stop the running practice server')
    g.add_argument('--status', action='store_true', help='say whether it is running')
    a = ap.parse_args()
    if a.stop:
        sys.exit(stop(a.port))
    if a.status:
        sys.exit(status(a.port))
    port = a.port or 8770
    if a.start:
        sys.exit(start_background(port, a.no_open))
    init_db()
    try:
        srv = ThreadingHTTPServer(('127.0.0.1', port), Handler)
    except OSError as e:
        if health(port):
            print(f'Tamil practice is already running on http://127.0.0.1:{port}/  Stop it: python3 serve.py --stop')
            sys.exit(0)
        print(f'Port {port} is in use by another program ({e}). Try: python3 serve.py --port {port + 1}', file=sys.stderr)
        sys.exit(1)
    url = f'http://127.0.0.1:{port}/'
    try:
        with open(RUN_PATH, 'w', encoding='utf-8') as f:
            json.dump({'pid': os.getpid(), 'port': port}, f)
    except OSError:
        pass
    print(f'Tamil practice on {url}\n'
          f'To stop: press Ctrl+C here, or run  python3 serve.py --stop  in another terminal, or use the Stop button\n'
          f'on the home page. Attempts are saved in learner/practice.sqlite3.', flush=True)
    if is_wsl() and not a.no_open:   # webbrowser would open a Linux browser, which has no Windows voices: use the Windows one
        print('WSL: open that address in your Windows browser (Edge or Chrome).', flush=True)
    elif not a.no_open:
        threading.Timer(0.5, lambda: webbrowser.open(url)).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        srv.server_close()
        forget_run_file()
        print('\nstopped', flush=True)


if __name__ == '__main__':
    main()
