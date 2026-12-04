/* Tamil practice: quiz components for lessons. Load after tamil.js, db.js, voice.js.
 *
 * Multiple choice (data-answer is 1-based; keep options the same length, vary the right position):
 *   <div class="q mcq" data-answer="2" data-why="shown after answering">
 *     <p class="q-prompt">…</p><div class="opts"><button>…</button><button>…</button></div>
 *   </div>
 * Typed answer: Tamil script OR Latin letters (ISO, the course scheme, or plain ASCII without marks) are accepted:
 *   <div class="q typed-q" data-answers="வணக்கம்|..." data-why="…"><p class="q-prompt">…</p></div>
 *   right = same word(s), or plain ASCII that matches once marks are ignored (vanakkam); "almost" (75) = Tamil script or
 *   marked Latin that only differs in long vowels or dotted letters (ā/a, ḷ/l, ṟ/r, ṉ/n).
 * Score line: <div class="score" id="score"></div>. Every answer is saved (db.js) and added to "Copy results".
 */
(function () {
  const TS = window.TamilScript;
  const PAGE = location.pathname.split('/').pop();
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const total = () => document.querySelectorAll('.mcq, .typed-q').length;
  let firstTry = 0, answered = 0;
  const updateScore = () => { const el = document.getElementById('score'); if (el) el.textContent = `Right first time: ${firstTry} / ${answered} answered (of ${total()})`; };
  const qlog = [];
  const promptText = q => { const p = q.querySelector('.q-prompt') || q; return (p.innerText || p.textContent).replace(/\s+/g, ' ').trim(); };
  function logAnswer(id, mode, attempt, score, heard, target, prompt) {
    qlog.push({ id, mode, attempt, score, heard, target, prompt });
    document.dispatchEvent(new CustomEvent('speak-graded', { detail: { id, score, attempt, heard, target, page: PAGE, mode, prompt } }));
  }
  const prev = window.tamilExtraResults;
  window.tamilExtraResults = () => (prev ? prev() : []).concat(qlog.map(r => `[${r.mode} · ${r.score}% · try ${r.attempt}] ${r.prompt}\n  answer: ${r.target}\n  mine:   ${r.heard}`));
  const say = t => window.TamilVoice && TS.isTamil(t) && window.TamilVoice.speak(t);

  document.querySelectorAll('.mcq').forEach((q, qi) => {
    const btns = [...q.querySelectorAll('.opts button')], right = btns[parseInt(q.dataset.answer, 10) - 1];
    const fb = document.createElement('p'); fb.className = 'fb'; q.appendChild(fb);
    let tries = 0, done = false;
    btns.forEach(b => b.addEventListener('click', () => {
      if (done) return; tries++;
      logAnswer(`mcq${qi + 1}`, 'choice', tries, b === right ? 100 : 0, b.textContent, right.textContent, promptText(q));
      if (b === right) {
        done = true; b.classList.add('right'); btns.forEach(x => x.disabled = true);
        answered++; if (tries === 1) firstTry++; updateScore();
        fb.className = 'fb right'; fb.innerHTML = (tries === 1 ? 'Right.' : 'Right now.') + (q.dataset.why ? `<span class="why">${q.dataset.why}</span>` : '');
        if (q.dataset.sayAfter) say(q.dataset.sayAfter);
      } else { b.classList.add('wrong'); b.disabled = true; fb.className = 'fb wrong'; fb.textContent = 'Not that one. Try again.'; }
    }));
  });

  // Typed answers: Tamil script, or Latin letters. Latin can be the ISO spelling (vaṇakkam), the course scheme's spelling
  // (whatever the pages show), or plain ASCII with no marks (vanakkam), because most keyboards can't type ṇ or ā.
  // Plain ASCII that matches after folding counts as right; Latin WITH marks must match exactly, else "almost".
  const words = s => String(s || '').normalize('NFC').toLowerCase().split(/[\s.,!?;:]+/).filter(Boolean);
  const keys = s => words(s).map(TS.key).filter(Boolean);
  const shown = a => words(TS.romanise(a)).map(w => w.replace(/[^\p{L}\p{M}]/gu, '')).filter(Boolean);   // course scheme
  const same = (a, b, f) => a.length === b.length && a.every((k, i) => (f ? TS.fold(k) === TS.fold(b[i]) : k === b[i]));
  const plainAscii = s => /^[\x00-\x7f]*$/.test(s) && !TS.isTamil(s);
  function judge(raw, a) {         // 'right' | 'almost' | null
    const v = keys(raw), vl = words(raw).map(w => w.replace(/[^\p{L}\p{M}]/gu, '')).filter(Boolean);
    const forms = [keys(a), shown(a)];
    if (forms.some(f => same(v, f, false) || same(vl, f, false))) return 'right';
    if (plainAscii(raw) && forms.some(f => same(v, f, true) || same(vl, f, true))) return 'right';
    if (forms.some(f => same(v, f, true) || same(vl, f, true))) return 'almost';
    return null;
  }
  document.querySelectorAll('.typed-q').forEach((q, qi) => {
    const answers = q.dataset.answers.split('|').map(s => s.trim()).filter(Boolean);
    const wrap = document.createElement('div'); wrap.className = 'typed';
    wrap.innerHTML = '<input type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Tamil script or Latin letters…"><button type="button">Check</button><button type="button" class="show">Show answer</button>';
    q.appendChild(wrap);
    const fb = document.createElement('p'); fb.className = 'fb'; q.appendChild(fb);
    const input = wrap.querySelector('input'), [check, show] = wrap.querySelectorAll('button');
    const id = `typed${qi + 1}`, prompt = promptText(q);
    let tries = 0, done = false;
    const why = () => q.dataset.why ? `<span class="why">${q.dataset.why}</span>` : '';
    const ans = a => `<span class="ta">${esc(a)}</span> <span class="roman">${esc(TS.romanise(a))}</span>`;
    check.addEventListener('click', () => {
      if (done) return;
      const raw = input.value.trim(); if (!raw) return;
      tries++; input.classList.remove('right', 'almost', 'wrong');
      const hit = answers.find(a => judge(raw, a) === 'right');
      if (hit) {
        logAnswer(id, 'typed', tries, 100, raw, hit, prompt); done = true; answered++; if (tries === 1) firstTry++; updateScore();
        input.classList.add('right'); fb.className = 'fb right'; fb.innerHTML = 'Right: ' + ans(hit) + why(); say(hit);
      } else if (answers.some(a => judge(raw, a) === 'almost')) {
        logAnswer(id, 'typed', tries, 75, raw, answers[0], prompt);
        input.classList.add('almost'); fb.className = 'fb almost';
        fb.textContent = 'Almost: check the long vowels (a/ā, e/ē, o/ō) and the dotted letters (l/ḷ/ḻ, r/ṟ, n/ṇ/ṉ).';
      } else {
        logAnswer(id, 'typed', tries, 0, raw, answers[0], prompt);
        input.classList.add('wrong'); fb.className = 'fb wrong'; fb.textContent = tries < 2 ? 'Not yet. Try once more.' : 'Not yet. Try again, or press "Show answer".';
      }
    });
    input.addEventListener('keydown', e => { if (e.key === 'Enter') check.click(); });
    show.addEventListener('click', () => {
      if (!done && !tries) logAnswer(id, 'typed', 1, 0, '(shown)', answers[0], prompt);
      if (!done) { done = true; answered++; updateScore(); }
      fb.className = 'fb almost'; fb.innerHTML = 'Answer: ' + ans(answers[0]) + why(); say(answers[0]);
    });
  });
  updateScore();
})();
