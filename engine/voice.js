/* Tamil practice: listen buttons.
 *
 * Order: (1) a pre-recorded file from course/audio/ (manifest made by scripts/make-audio.py: text -> file),
 *        (2) a Tamil voice in the browser (speechSynthesis, lang ta / ta-IN), if the system has one,
 *        (3) otherwise the button says "no Tamil voice" (see practice/setup-check.html).
 *
 *   <button class="say" data-say="வணக்கம்">listen</button>
 *   Any element with data-say-auto gets a listen button appended (text = its own text, or the attribute's value).
 * Load after db.js. API: window.TamilVoice = { speak(text, btn), ready (Promise), tamilVoices(), hasRecording(text) }
 */
(function () {
  let AUDIO = {}, voice = null, player = null;
  const key = t => String(t || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  function pickVoice() {
    if (!('speechSynthesis' in window)) return;
    const vs = speechSynthesis.getVoices().filter(v => /^ta([-_]|$)/i.test(v.lang));
    voice = vs.find(v => /natural|online|enhanced|premium/i.test(v.name)) || vs[0] || null;
  }
  const tamilVoices = () => ('speechSynthesis' in window) ? speechSynthesis.getVoices().filter(v => /^ta([-_]|$)/i.test(v.lang)) : [];

  function speak(text, btn) {
    const file = AUDIO[key(text)];
    if (file) {
      if (player) player.pause();
      player = new Audio('/course/audio/' + encodeURIComponent(file)); player.play().catch(() => {});
      return true;
    }
    if (voice) {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice; u.lang = voice.lang; u.rate = 0.85;
      speechSynthesis.speak(u);
      return true;
    }
    if (btn) { btn.textContent = 'no Tamil voice'; btn.disabled = true; btn.title = 'See practice/setup-check.html'; }
    return false;
  }

  const ready = (async () => {
    const d = window.TamilDB ? await window.TamilDB.data : {};
    AUDIO = {}; Object.entries(d.audio || {}).forEach(([t, f]) => { AUDIO[key(t)] = f; });
    if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
  })();

  function addAutoButtons(root) {
    (root || document).querySelectorAll('[data-say-auto]:not([data-say-done])').forEach(el => {
      el.dataset.sayDone = '1';
      const b = document.createElement('button'); b.className = 'say'; b.type = 'button';
      b.dataset.say = el.dataset.sayAuto || el.textContent.trim(); b.textContent = 'listen';
      el.appendChild(b);
    });
  }
  document.addEventListener('click', e => { const b = e.target.closest('.say'); if (b) speak(b.dataset.say, b); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => addAutoButtons()); else addAutoButtons();

  window.TamilVoice = { speak, ready, tamilVoices, addAutoButtons, hasRecording: t => !!AUDIO[key(t)] };
})();
