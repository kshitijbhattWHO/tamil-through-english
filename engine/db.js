/* Tamil practice: database + course-data client (talks to serve.py on the same origin).
 *
 * Load after tamil.js and before speak.js / quiz.js. It:
 *  - loads course and learner data once (GET /api/data) and applies the course romanisation scheme and printed spellings;
 *  - saves every graded attempt (document event 'speak-graded', fired by speak.js, quiz.js, script.js);
 *  - if the server is off (or the page was opened as a file), keeps attempts in this browser
 *    (localStorage 'tamil:db-queue') and sends them the next time a page loads with the server on.
 * API: window.TamilDB = { ready (Promise -> health or null), data (Promise -> /api/data or empty defaults),
 *                         attempts(params), pending(), isOn(), cacheRow }
 */
(function () {
  const QKEY = 'tamil:db-queue';
  const PAGE = location.pathname.split('/').pop() || 'index.html';
  const http = location.protocol === 'http:' || location.protocol === 'https:';
  const localDate = () => new Date().toLocaleDateString('en-CA');
  const uid = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);
  const queue = () => { try { return JSON.parse(localStorage.getItem(QKEY)) || []; } catch (e) { return []; } };
  const setQueue = q => localStorage.setItem(QKEY, JSON.stringify(q));
  const cacheRow = r => ({ uid: r.uid, ts: r.ts, date: r.date, page: r.page, item: r.item, attempt: r.attempt, score: r.score });
  const EMPTY = { course: false, drills: [], gloss: {}, audio: {}, romanisation: {}, script: {}, today: {}, lessons: [], myLessons: [], errors: [] };

  async function call(path, opts = {}, ms = 2500) {
    if (!http) throw new Error('opened as a file: start serve.py');
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
    try {
      const headers = opts.body ? { 'Content-Type': 'application/json' } : {};
      const r = await fetch(path, { ...opts, signal: ctl.signal, headers });
      const j = await r.json(); if (!r.ok) throw Object.assign(new Error(j.error || r.status), { status: r.status }); return j;
    } finally { clearTimeout(t); }
  }

  let on = false, sending = null, health = null, box = null, data = null;
  async function flush() {
    if (sending) return sending;
    sending = (async () => {
      let q = queue();
      while (q.length) {
        try { await call('/api/attempts', { method: 'POST', body: JSON.stringify(q[0]) }); on = true; }
        catch (e) { if (e.status === 400 || e.status === 413) console.warn('[db] dropped a bad row', q[0]); else { on = false; break; } }
        q = queue(); q.shift(); setQueue(q);
      }
      render(); sending = null;
    })();
    return sending;
  }

  function render() {
    if (!box) return;
    const n = queue().length;
    box.hidden = on && !n;
    box.className = 'db-status ' + (on ? 'on' : 'off');
    box.innerHTML = on ? `Saved: ${health ? health.attempts : '?'} attempts${n ? ` · sending ${n}…` : ''}`
      : `<strong>The practice server is off.</strong> In a terminal, in the Tamil folder: <code>python3 serve.py</code>, then open ` +
        `<a href="http://127.0.0.1:8770/">127.0.0.1:8770</a>. You can still practise: ${n ? n + ' attempt(s) are' : 'attempts are'} kept in this browser until then.`;
  }
  // "How to say these spellings": the course's own sound key (romanisation.json "key"), on every page, folded away
  async function mountKey() {
    const r = (await data).romanisation || {};
    if (!Array.isArray(r.key) || !r.key.length || document.getElementById('sound-key')) return;
    const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const el = document.createElement('details'); el.id = 'sound-key'; el.className = 'sound-key';
    if (!localStorage.getItem('tamil:key-seen')) { el.open = true; localStorage.setItem('tamil:key-seen', '1'); }
    el.innerHTML = `<summary>How to say these spellings</summary>${r.keyNote ? `<p>${esc(r.keyNote)}</p>` : ''}
      <div class="key-grid">${r.key.map(([a, b]) => `<span><b class="roman">${esc(a)}</b> ${esc(b)}</span>`).join('')}</div>
      ${r.keySource ? `<p class="legend">Source: ${esc(r.keySource)}</p>` : ''}`;
    const at = document.getElementById('db-status') || document.querySelector('main > h1');
    if (at) at.after(el);
  }
  function mount() {
    mountKey();
    box = document.getElementById('db-status');
    if (!box) { const first = document.querySelector('main > h1'); if (first) { box = document.createElement('div'); box.id = 'db-status'; first.after(box); } }
    render();
  }

  const ready = (async () => {
    try { health = await call('/api/health', {}, 1500); on = true; } catch (e) { on = false; }
    if (on && queue().length) { await flush(); try { health = await call('/api/health', {}, 1500); } catch (e) {} }
    render(); return on ? health : null;
  })();

  data = (async () => {
    let d = EMPTY;
    try { d = Object.assign({}, EMPTY, await call('/api/data', {}, 4000)); } catch (e) {}
    if (window.TamilScript) {
      window.TamilScript.setScheme(d.romanisation);
      // printed spellings: "roman" on a gloss entry, a third element in its parts, "roman" on today's phrases
      const sp = {};
      Object.entries(d.gloss || {}).forEach(([t, g]) => {
        if (g && g.roman) sp[t] = g.roman;
        (g && g.parts || []).forEach(p => { if (p[2] && !sp[p[0]]) sp[p[0]] = p[2]; });
      });
      ((d.today || {}).phrases || []).forEach(p => { if (p.ta && p.roman) sp[p.ta] = p.roman; });
      window.TamilScript.setSpellings(sp);
    }
    (d.errors || []).forEach(e => console.warn('[data] ' + e));
    return d;
  })();

  document.addEventListener('speak-graded', e => {
    const d = e.detail || {};
    const q = queue();
    q.push({ uid: uid(), ts: new Date().toISOString(), date: localDate(), page: d.page || PAGE, item: d.id, attempt: d.attempt,
      score: d.score, target: d.target || '', heard: d.heard || '', mode: d.mode || '', prompt: d.prompt || '' });
    setQueue(q); render();
    flush().then(async () => { if (on) { try { health = await call('/api/health', {}, 1500); } catch (e) {} render(); } });
  });

  window.TamilDB = {
    ready, data, pending: () => queue().length, isOn: () => on, cacheRow,
    attempts: async params => { try { return await call('/api/attempts?' + new URLSearchParams(params || {}), {}, 4000); } catch (e) { return null; } },
    queued: page => queue().filter(r => !page || r.page === page),
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
