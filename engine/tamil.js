/* Tamil script engine: letters, romanisation, comparison keys. No course content.
 *
 * Source for the letter inventory and the default romanisation (ISO 15919):
 *   Wikipedia, "Tamil script" (vowel, consonant, Grantha and vowel-sign tables), checked 4 Dec 2026.
 *   The glyphs themselves come from Unicode (Tamil block U+0B80–U+0BFF), so combined letters (கு, கூ, ...) render
 *   correctly in any font that has Tamil.
 *
 * The book may use its own romanisation. Put the differences in course/romanisation.json:
 *   { "name": "Book scheme", "units": { "ḻ": "zh", "ṟ": "R", "ā": "aa" } }
 * Each key is an ISO 15919 unit from the tables below (a vowel or a consonant), the value is the book's spelling.
 * Call TamilScript.setScheme(json) once (engine/db.js does it from /api/data) and every page uses it.
 *
 * Printed spellings. A book that writes Tamil in Latin letters spells by sound, which no letter-by-letter table can
 * reproduce (one Tamil letter, several sounds). So a course can also give the printed spelling of a whole word or
 * sentence ("roman" in course/gloss.json). setSpellings({ "<Tamil text>": "<spelling as printed>" }) registers them;
 * romanise() then returns the printed spelling for a known sentence, or word by word for known words, and only
 * falls back to the letter table for the rest.
 *
 * API: window.TamilScript = {
 *   VOWELS, CONSONANTS, GRANTHA, AYTAM, SIGNS, PULLI,
 *   isTamil(text), romanise(text, {iso}), key(word), fold(key), groups(), setScheme(json), setSpellings(map), schemeName()
 * }
 */
(function () {
  // [letter, ISO 15919]
  const VOWELS = [['அ', 'a'], ['ஆ', 'ā'], ['இ', 'i'], ['ஈ', 'ī'], ['உ', 'u'], ['ஊ', 'ū'],
    ['எ', 'e'], ['ஏ', 'ē'], ['ஐ', 'ai'], ['ஒ', 'o'], ['ஓ', 'ō'], ['ஔ', 'au']];
  const CONSONANTS = [['க', 'k'], ['ங', 'ṅ'], ['ச', 'c'], ['ஞ', 'ñ'], ['ட', 'ṭ'], ['ண', 'ṇ'],
    ['த', 't'], ['ந', 'n'], ['ப', 'p'], ['ம', 'm'], ['ய', 'y'], ['ர', 'r'],
    ['ல', 'l'], ['வ', 'v'], ['ழ', 'ḻ'], ['ள', 'ḷ'], ['ற', 'ṟ'], ['ன', 'ṉ']];
  const GRANTHA = [['ஜ', 'j'], ['ஶ', 'ś'], ['ஷ', 'ṣ'], ['ஸ', 's'], ['ஹ', 'h']];   // க்ஷ = க + ் + ஷ (kṣ) comes out of romanise()
  const AYTAM = ['ஃ', 'ḵ'];
  const PULLI = '்';                                                       // ் : consonant with no vowel
  // vowel sign (after a consonant) -> ISO vowel. அ has no sign: a bare consonant carries "a".
  const SIGNS = [['ா', 'ā'], ['ி', 'i'], ['ீ', 'ī'], ['ு', 'u'], ['ூ', 'ū'], ['ெ', 'e'], ['ே', 'ē'],
    ['ை', 'ai'], ['ொ', 'o'], ['ோ', 'ō'], ['ௌ', 'au']];
  const AU_LENGTH = 'ௗ';                                                   // ௗ: second half of ௌ in some encodings

  const V = new Map(VOWELS), C = new Map(CONSONANTS.concat(GRANTHA)), S = new Map(SIGNS);
  let units = {}, name = 'ISO 15919';
  const u = x => (units[x] !== undefined ? units[x] : x);

  function setScheme(json) {
    units = (json && typeof json.units === 'object' && json.units) || {};
    name = (json && json.name) || (Object.keys(units).length ? 'course scheme' : 'ISO 15919');
  }

  // printed spellings: whole texts and single words, keyed by NFC text with single spaces and no edge punctuation
  let spell = new Map();
  const EDGE = /^[\s.,!?;:"'()\[\]…–—-]+|[\s.,!?;:"'()\[\]…–—-]+$/g;
  const sk = t => String(t || '').normalize('NFC').replace(/\s+/g, ' ').replace(EDGE, '');
  function setSpellings(map) {
    spell = new Map();
    Object.entries(map || {}).forEach(([t, r]) => { if (t && typeof r === 'string' && r) spell.set(sk(t), r); });
  }

  const isTamil = s => /[஀-௿]/.test(String(s || ''));

  // Tamil script -> Latin. Non-Tamil characters pass through unchanged. {iso: true} ignores the course scheme.
  function romanise(text, opts) {
    if (!(opts && opts.iso) && spell.size && !(opts && opts.letters)) {
      const whole = spell.get(sk(text));
      if (whole !== undefined) return whole;
      const parts = String(text || '').split(/(\s+)/);
      if (parts.some(w => spell.has(sk(w)))) return parts.map(w => {
        const k = sk(w), hit = k && spell.get(k);
        if (!hit) return romanise(w, { letters: true });
        const at = w.normalize('NFC').indexOf(k);            // keep the punctuation around the word
        return w.normalize('NFC').slice(0, at) + hit + w.normalize('NFC').slice(at + k.length);
      }).join('');
    }
    const map = opts && opts.iso ? (x => x) : u;
    const s = String(text || '').normalize('NFC').replace(/ௌ/g, 'ௌ').replace(/ௌ/g, 'ௌ');
    let out = '';
    for (let i = 0; i < s.length; i++) {
      const ch = s[i], nx = s[i + 1];
      if (C.has(ch)) {
        const cons = map(C.get(ch));
        if (nx === PULLI) { out += cons; i++; }
        else if (S.has(nx)) { out += cons + map(S.get(nx)); i++; }
        else out += cons + map('a');
      } else if (V.has(ch)) out += map(V.get(ch));
      else if (ch === AYTAM[0]) out += map(AYTAM[1]);
      else if (S.has(ch) || ch === PULLI || ch === AU_LENGTH) { /* stray sign: skip */ }
      else out += ch;
    }
    return out;
  }

  // Comparison key for one word: ISO romanisation, lower case, letters only (keeps ā ḻ ṟ ... as distinct).
  // Latin input (someone typing "vanakkam") passes through, so it can be compared too.
  function key(word) {
    return romanise(String(word || ''), { iso: true }).toLowerCase().normalize('NFC').replace(/[^\p{L}\p{M}]/gu, '');
  }
  // Folded key: no length marks or dots (ā→a, ḷ→l, ṟ→r). Used for "close, check the long vowel / the l or r".
  const fold = k => String(k || '').normalize('NFD').replace(/\p{M}/gu, '').replace(/aa/g, 'a').replace(/ii/g, 'i').replace(/uu/g, 'u')
    .replace(/ee/g, 'e').replace(/oo/g, 'o');

  // Letter groups for the script page, in the order the Wikipedia tables give them.
  // Each card: {id, ta, iso, kind}. A group: {id, title, cards}.
  function groups() {
    const card = (ta, iso, kind) => ({ id: 'L-' + [...ta].map(c => c.codePointAt(0).toString(16)).join('-'), ta, iso, kind });
    const g = [];
    g.push({ id: 'vowels', title: 'Vowels (uyir)', cards: VOWELS.map(([t, r]) => card(t, r, 'vowel')).concat([card(AYTAM[0], AYTAM[1], 'aytam')]) });
    for (let i = 0; i < 3; i++) {
      const part = CONSONANTS.slice(i * 6, i * 6 + 6);
      g.push({ id: 'cons-' + (i + 1), title: `Consonants ${i * 6 + 1}–${i * 6 + 6} (with the built-in "a")`,
        cards: part.map(([t, r]) => card(t, r + 'a', 'consonant')) });
    }
    g.push({ id: 'pulli', title: 'Consonants with the dot (pulli ்): no vowel',
      cards: CONSONANTS.map(([t, r]) => card(t + PULLI, r, 'pure')) });
    SIGNS.forEach(([sign, v]) => g.push({ id: 'sign-' + v, title: `Consonant + ${v} (sign ◌${sign})`,
      cards: CONSONANTS.map(([t, r]) => card(t + sign, r + v, 'combined')) }));
    g.push({ id: 'grantha', title: 'Grantha letters (for loanwords)',
      cards: GRANTHA.map(([t, r]) => card(t, r + 'a', 'grantha')).concat([card('க்ஷ', 'kṣa', 'grantha')]) });
    return g;
  }

  window.TamilScript = { VOWELS, CONSONANTS, GRANTHA, AYTAM, SIGNS, PULLI, isTamil, romanise, key, fold, groups, setScheme, setSpellings,
    schemeName: () => name };
})();
