/* Tamil practice: speaking drills. Load after tamil.js, db.js and voice.js, and after the drills exist in the page.
 *
 * Drill markup (one div per drill; ids must be unique on the page):
 *   Recall (English shown, Tamil hidden until you've spoken):
 *     <div class="speak-q" id="d1" data-targets="வணக்கம்|..." data-prompt-en="Hello"></div>
 *   Read aloud (Tamil shown):            data-mode="read"
 *   Answer a question (Tamil question shown with a listen button, answer hidden):
 *     data-question="..." data-prompt-en="hint" data-targets="..."
 *   Open answer (no grade; copy it to your AI teacher):  data-mode="open" data-prompt-en="..."
 *   Optional: data-audio="/course/audio/x.mp3" (a native recording), data-unverified="1" (not yet confirmed by the
 *   book or a native speaker: shown with a warning; "script" = the book prints Latin letters only and the Tamil
 *   letters were added, so only those are unconfirmed), data-names="Name1|Name2" (any word counts in a name's slot).
 *
 * Two ways to grade, chosen per browser with the switch above the first drill (localStorage 'tamil:grading'):
 *   self (default)  Say it aloud, press "Show", listen to the model, mark yourself: right 100 · nearly 75 · not yet 40.
 *                   Works with no speech-to-text at all. Honest self-marks are good data.
 *   auto            Dictate with a speech-to-text app (e.g. Handy) into the box; the transcript is compared with the
 *                   target word by word, through the romanisation (engine/tamil.js key/fold). Recognisers are weak on
 *                   colloquial Tamil, so after a low score you can press "The recogniser missed it": it records your
 *                   self-mark instead (mode 'auto+self'), and the page doesn't argue.
 * Only the first attempt is used for scheduling. A drill locks after a pass (90+) or 3 graded tries.
 * Every attempt fires document event 'speak-graded' {id, score, attempt, heard, target, page, mode, prompt};
 * engine/db.js stores it, practice/daily.html schedules from it.
 * <div id="speak-summary"></div> shows the results panel + "Copy results for your AI teacher".
 */
(function () {
  const TS = window.TamilScript;
  const PAGE = location.pathname.split('/').pop();
  const results = [];
  const PASS = 90, MAX_TRIES = 3;
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const GKEY = 'tamil:grading';
  const gradingMode = () => localStorage.getItem(GKEY) === 'auto' ? 'auto' : 'self';
  const isMac = /Mac/i.test(navigator.platform || navigator.userAgent);
  const shortcut = localStorage.getItem('tamil:stt-shortcut') || (isMac ? 'your Handy shortcut' : 'Ctrl+Space');

  // ---------- comparison ----------
  function tokens(s, names) {
    return String(s || '').normalize('NFC').replace(/[’`´]/g, "'").split(/[\s.,!?;:"'()\[\]{}…\-–—/]+/)
      .map(raw => raw.replace(/^[^\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, ''))
      .filter(Boolean)
      .map(d => { const k = TS.key(d) || d.toLowerCase(); return { d, k, f: TS.fold(k), name: names.has(k) }; });
  }
  function charSim(a, b) {
    const m = a.length, n = b.length; if (!m || !n) return 0;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return 1 - prev[n] / Math.max(m, n);
  }
  // 0 = same word, 0.4 = close (same after folding long vowels/dots, or 75%+ similar: often a different ending), 1 = different
  const cost = (t, h) => t.name || t.k === h.k ? 0 : (t.f === h.f || charSim(t.f, h.f) >= 0.75) ? 0.4 : 1;
  function align(T, H) {
    const m = T.length, n = H.length;
    const D = Array.from({ length: m + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => i === 0 ? j : j === 0 ? i : 0));
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++)
      D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + cost(T[i - 1], H[j - 1]));
    const ops = []; let i = m, j = n;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && D[i][j] === D[i - 1][j - 1] + cost(T[i - 1], H[j - 1])) {
        const c = cost(T[i - 1], H[j - 1]);
        ops.unshift({ op: c === 0 ? 'ok' : c < 1 ? 'close' : 'sub', t: T[i - 1].d, h: H[j - 1].d }); i--; j--;
      } else if (i > 0 && D[i][j] === D[i - 1][j] + 1) { ops.unshift({ op: 'miss', t: T[i - 1].d }); i--; }
      else { ops.unshift({ op: 'extra', h: H[j - 1].d }); j--; }
    }
    return ops;
  }
  function grade(target, heard, nameList) {
    const names = new Set((nameList || []).map(n => TS.key(n)));
    const T = tokens(target, names), ops = align(T, tokens(heard, new Set()));
    let pts = 0, extra = 0;
    ops.forEach(o => { if (o.op === 'ok') pts += 1; else if (o.op === 'close') pts += 0.5; else if (o.op === 'extra') extra++; });
    let score = Math.max(0, Math.round(100 * (pts - 0.5 * extra) / Math.max(T.length, 1)));
    // Recognisers often join or split words (and spoken Tamil runs them together). If the two are the same once
    // the spaces are taken out, the words were all there: full marks, or 90 when only long vowels / dots differ.
    const joinT = T.filter(t => !t.name).map(t => t.k).join('');
    if (score < 100 && joinT && !T.some(t => t.name)) {
      const hk = tokens(heard, new Set()).map(h => h.k).join('');
      const nH = tokens(heard, new Set()).length;
      if (hk === joinT) score = 100; else if (nH !== T.length && TS.fold(hk) === TS.fold(joinT)) score = Math.max(score, 90);
      const joined = hk === joinT || (nH !== T.length && TS.fold(hk) === TS.fold(joinT));
      if (joined) return { score, ops: T.map(t => ({ op: 'ok', t: t.d })), joined: true };
    }
    return { score, ops };
  }
  const renderDiff = ops => ops.map(o =>
    o.op === 'ok' ? `<span class="w ok">${esc(o.t)}</span>`
    : o.op === 'close' ? `<span class="w close" title="heard: ${esc(o.h)}">${esc(o.t)}</span>`
    : o.op === 'sub' ? `<span class="w sub" title="heard: ${esc(o.h)}">${esc(o.t)}<small>${esc(o.h)}</small></span>`
    : o.op === 'miss' ? `<span class="w miss" title="not heard">${esc(o.t)}</span>`
    : `<span class="w extra" title="extra word">+${esc(o.h)}</span>`).join(' ');
  const ENGLISH = new Set(['the', 'is', 'are', 'was', 'we', 'you', 'they', 'he', 'she', 'it', 'and', 'of', 'to', 'my', 'your', 'have',
    'has', 'this', 'that', 'with', 'what', 'in', 'be', 'do', 'not', 'for', 'on', 'at', 'who', 'hello', 'yes', 'very', 'name', 'please', 'thank']);
  function looksEnglish(heard) {
    if (TS.isTamil(heard)) return false;
    const w = heard.toLowerCase().split(/[^a-z]+/).filter(Boolean);
    const n = w.filter(x => ENGLISH.has(x)).length;
    return n >= 2 && n / w.length >= 0.25;
  }

  // ---------- meanings (course/gloss.json) ----------
  let GLOSS = {};
  const gk = s => String(s || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  function tamilBlock(ta) {           // Tamil + romanisation + meaning
    const g = GLOSS[gk(ta)];
    if (!g && ta) console.warn('[gloss] no English meaning for:', ta);
    return `<div class="ta-block"><p class="ta">${esc(ta)}</p><p class="roman">${esc(TS.romanise(ta))}</p>` +
      (g ? `<p class="gloss-en">${esc(g.en)}</p>` + (g.parts ? `<p class="gloss-parts">${g.parts.map(([t, e]) =>
        `<span class="gp"><span class="ta">${esc(t)}</span><small>${esc(TS.romanise(t))} · ${esc(e)}</small></span>`).join('')}</p>` : '')
        : '<p class="gloss-en missing">(meaning missing: ask your AI teacher to add it to course/gloss.json)</p>') + '</div>';
  }

  // ---------- grading switch ----------
  function mountSwitch(first) {
    let box = document.getElementById('grading-switch');
    if (!box) { box = document.createElement('div'); box.id = 'grading-switch'; first.parentNode.insertBefore(box, first); }
    box.className = 'grading-switch';
    const m = gradingMode();
    box.innerHTML = `<strong>How do you want to be marked?</strong>
      <label><input type="radio" name="grading" value="self" ${m === 'self' ? 'checked' : ''}> I'll mark myself (listen and compare)</label>
      <label><input type="radio" name="grading" value="auto" ${m === 'auto' ? 'checked' : ''}> Speech-to-text (Handy or similar, set to <strong>Tamil</strong>)</label>
      <span class="legend">Only switch to speech-to-text after it passed <a href="/practice/setup-check.html">the setup check</a>. The page reloads.</span>`;
    box.addEventListener('change', e => { if (e.target.name === 'grading') { localStorage.setItem(GKEY, e.target.value); location.reload(); } });
  }

  // ---------- one drill ----------
  function build(q, idx) {
    const mode = q.dataset.mode || 'recall';
    const targets = (q.dataset.targets || '').split('|').map(s => s.trim()).filter(Boolean);
    const id = q.id || `s${idx + 1}`;
    const promptEn = q.dataset.promptEn || '', question = q.dataset.question || '';
    const names = (q.dataset.names || '').split('|').filter(Boolean);
    const logPrompt = question ? `Q: ${question}${promptEn ? ' (' + promptEn + ')' : ''}` : (promptEn || targets[0] || '');
    const gm = gradingMode();
    q.classList.add('q'); q.dataset.speakId = id;
    const warn = q.dataset.unverified === 'script'
      ? `<p class="unverified">The Latin spelling and the meaning are from the book. The Tamil letters (and any audio made from them) were added by the AI teacher and are not yet checked by a Tamil speaker.</p>`
      : q.dataset.unverified ? `<p class="unverified">Not yet confirmed by the book or a Tamil speaker. Check it before you rely on it.</p>` : '';
    const promptHtml = mode === 'read' ? `<span class="lead">Read aloud:</span>${tamilBlock(targets[0])}`
      : question ? `<span class="lead">Answer in Tamil:</span>${tamilBlock(question)}<button type="button" class="say" data-say="${esc(question)}">listen to the question</button>${promptEn ? ` <span class="hint">(${esc(promptEn)})</span>` : ''}`
      : mode === 'open' ? `<span class="lead">Say it, then write what you said:</span> <strong>${esc(promptEn)}</strong>`
      : `<span class="lead">Say in Tamil:</span> <strong>${esc(promptEn)}</strong>`;
    const model = targets[0] ? `<button type="button" class="say" data-say="${esc(targets[0])}">model</button>` : '';
    let attempt = 0, locked = false;
    const fb = () => q.querySelector('.speak-fb');
    const record = (score, heard, target, how) => {
      attempt++;
      results.push({ id, prompt: logPrompt, target, heard, score, attempt, how });
      document.dispatchEvent(new CustomEvent('speak-graded', { detail: { id, score, attempt, heard, target, page: PAGE, mode: how, prompt: logPrompt } }));
      updateSummary();
    };
    const lock = why => {
      locked = true; q.querySelectorAll('button.grade, button.clear, button.mark, button.show, button.missed').forEach(b => b.disabled = true);
      const ta = q.querySelector('textarea'); if (ta) ta.readOnly = true;
      fb().insertAdjacentHTML('beforeend', `<p class="fb locked">${why}</p>`);
    };

    // open answer: same in both modes
    if (mode === 'open') {
      q.innerHTML = `<p class="q-prompt">${promptHtml}</p>${warn}
        <div class="speak-row"><textarea rows="2" spellcheck="false" placeholder="Type or dictate what you said (Tamil script or Latin letters)…"></textarea>
        <div class="speak-btns"><button type="button" class="grade">Done</button></div></div><div class="speak-fb"></div>`;
      q.querySelector('.grade').addEventListener('click', () => {
        const heard = q.querySelector('textarea').value.trim(); if (!heard || locked) return;
        record(null, heard, '', 'open');
        fb().innerHTML = `<p class="fb almost">Saved. Use "Copy results" below to get feedback from your AI teacher.</p>`;
      });
      return;
    }

    const answerHtml = t => (mode === 'read' ? '' : `<p class="target">Target:</p>${tamilBlock(t)}`) + (targets.length > 1 && mode !== 'read'
      ? `<p class="legend">Also accepted: ${targets.filter(x => x !== t).map(x => `<span class="ta">${esc(x)}</span> (${esc(TS.romanise(x))})`).join(' · ')}</p>` : '');
    const markButtons = `<div class="marks"><button type="button" class="mark" data-s="100">I said it right</button>
      <button type="button" class="mark" data-s="75">Nearly</button><button type="button" class="mark" data-s="40">Not yet</button></div>`;

    if (gm === 'self') {
      q.innerHTML = `<p class="q-prompt">${promptHtml}</p>${warn}
        <p class="legend">${mode === 'read' ? 'Listen to the model if you need it, read it aloud, then mark yourself.' : 'Say it aloud first, then press Show and compare.'}</p>
        <div class="speak-btns">${mode === 'read' ? model : '<button type="button" class="show">Show</button>'}</div>
        <div class="reveal"${mode === 'read' ? '' : ' hidden'}>${mode === 'read' ? '' : answerHtml(targets[0]) + model}${markButtons}</div>
        <div class="speak-fb"></div>`;
      const show = q.querySelector('.show');
      if (show) show.addEventListener('click', () => { q.querySelector('.reveal').hidden = false; show.disabled = true; window.TamilVoice && window.TamilVoice.speak(targets[0]); });
      q.querySelectorAll('.mark').forEach(b => b.addEventListener('click', () => {
        if (locked) return;
        const s = parseInt(b.dataset.s, 10);
        record(s, '(self-marked)', targets[0], 'self');
        b.classList.add('chosen');
        lock(s >= PASS ? 'Marked. Next one.' : 'Marked. It comes back sooner.');
      }));
      return;
    }

    // auto: speech-to-text transcript
    q.innerHTML = `<p class="q-prompt">${promptHtml}</p>${warn}
      <div class="speak-row">
        <textarea rows="2" lang="ta" spellcheck="false" placeholder="Click here, hold ${esc(shortcut)}, speak, release…"></textarea>
        <div class="speak-btns"><button type="button" class="grade">Grade</button><button type="button" class="clear">Again</button>${model}</div>
      </div>${q.dataset.audio ? `<audio controls preload="none" src="${esc(q.dataset.audio)}"></audio>` : ''}
      <div class="speak-fb"></div>`;
    const ta = q.querySelector('textarea');
    let timer = null;
    const run = () => {
      const heard = ta.value.trim(); if (!heard || locked) return;
      if (looksEnglish(heard)) {
        ta.value = ''; fb().dataset.skip = '1';
        fb().innerHTML = `<p class="fb almost"><strong>That looks like English</strong> (heard: <em>${esc(heard)}</em>). Set your speech-to-text language to <strong>Tamil</strong> and try again. This try doesn't count.</p>`;
        return;
      }
      delete fb().dataset.skip;
      const best = targets.map(t => ({ t, ...grade(t, heard, names) })).sort((a, b) => b.score - a.score)[0];
      record(best.score, heard, best.t, 'auto');
      const cls = best.score >= PASS ? 'great' : best.score >= 70 ? 'ok' : 'low';
      const msg = best.score >= PASS ? 'Clear.' : best.score >= 70 ? 'Close. Say the coloured words again, slowly.' : 'Press model, listen, and try again.';
      fb().innerHTML = `<p class="score-line ${cls}"><span class="pct">${best.score}%</span> ${msg} <span class="att">try ${attempt}</span></p>
        <p class="heard">Heard: <span class="ta">${esc(heard)}</span> <span class="roman">${esc(TS.romanise(heard))}</span></p>
        <p class="diff">${renderDiff(best.ops)}</p>${answerHtml(best.t)}
        ${best.score < PASS ? `<p><button type="button" class="missed">The recogniser missed it: let me mark myself</button></p>` : ''}`;
      const missed = fb().querySelector('.missed');
      if (missed) missed.addEventListener('click', () => {
        missed.remove();
        fb().insertAdjacentHTML('beforeend', markButtons);
        fb().querySelectorAll('.mark').forEach(b => b.addEventListener('click', () => {
          if (locked) return; const s = parseInt(b.dataset.s, 10);
          // stored as a separate row (mode auto+self, same attempt number), so the automatic score stays on record
          results.push({ id, prompt: logPrompt, target: best.t, heard, score: s, attempt, how: 'auto+self' });
          document.dispatchEvent(new CustomEvent('speak-graded', { detail: { id, score: s, attempt, heard, target: best.t, page: PAGE, mode: 'auto+self', prompt: logPrompt } }));
          updateSummary(); lock('Self-marked. Next one.');
        }));
      });
      if (best.score >= PASS) lock('Passed. Next one.');
      else if (attempt >= MAX_TRIES) lock(`${MAX_TRIES} tries: move on. It comes back in a later session.`);
    };
    q.querySelector('.grade').addEventListener('click', run);
    q.querySelector('.clear').addEventListener('click', () => { ta.value = ''; fb().innerHTML = ''; ta.focus(); });
    ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); run(); } });
    ta.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { if (ta.value.trim() && (!fb().innerHTML || fb().dataset.skip)) run(); }, 1200); });
  }

  // ---------- summary ----------
  function updateSummary() {
    const el = document.getElementById('speak-summary'); if (!el) return;
    const firsts = results.filter(r => r.score !== null && r.attempt === 1 && r.how !== 'auto+self');
    const avg = firsts.length ? Math.round(firsts.reduce((s, r) => s + r.score, 0) / firsts.length) : 0;
    el.innerHTML = `<p><strong>Speaking:</strong> ${firsts.length} drills · first-try average <strong>${avg}%</strong></p>
      <button type="button" class="btn copy">Copy results for your AI teacher</button> <span class="copied legend"></span>`;
    el.querySelector('.copy').addEventListener('click', () => {
      const lines = [`Tamil speaking results: ${document.title} (${new Date().toLocaleString()}), marking: ${gradingMode()}`, ''];
      results.forEach(r => lines.push(r.score === null ? `[open] ${r.prompt}\n  I said: ${r.heard}`
        : `[${r.score}% · try ${r.attempt} · ${r.how}] ${r.prompt}\n  target: ${r.target} (${TS.romanise(r.target)})\n  heard:  ${r.heard}`));
      const extra = typeof window.tamilExtraResults === 'function' ? window.tamilExtraResults() : [];
      if (extra.length) lines.push('', ...extra);
      lines.push('', 'Please run /tamil-day with these results: point out patterns, and log anything worth a learning record.');
      navigator.clipboard.writeText(lines.join('\n')).then(() => el.querySelector('.copied').textContent = 'Copied. Paste it to your AI teacher.');
    });
  }

  (async function () {
    const d = window.TamilDB ? await window.TamilDB.data : {};
    GLOSS = {}; Object.entries(d.gloss || {}).forEach(([k, v]) => { GLOSS[gk(k)] = v; });
    const all = [...document.querySelectorAll('.speak-q')];
    if (all.length) mountSwitch(all[0]);
    all.forEach(build);
    updateSummary();
    document.dispatchEvent(new CustomEvent('speak-ready'));
  })();
  window.tamilSpeakGrade = grade;   // for tests
})();
