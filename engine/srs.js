/* Tamil practice: spaced review (Leitner boxes), shared by the daily page and the script page.
 *
 * The schedule is rebuilt on every load from the attempts in the database (first tries only), so the database is
 * the only store. Per item and day, the LAST first-try row counts: a self-mark after "the recogniser missed it"
 * (mode auto+self) replaces that day's automatic score.
 * Boxes: score 90+ -> up one box; 70-89 -> stay (at least box 1); below 70 -> box 1.
 * Intervals (days) by box: 0/1 -> 1, 2 -> 3, 3 -> 7, 4 -> 14, 5 -> 30.
 * API: window.TamilSRS = { INTERVAL, today(), addDays(d, n), loadRows(page), replay(rows, ids), choose(state, ids, today, max, maxNew), dayLog(rows, ids) }
 */
(function () {
  const INTERVAL = [1, 1, 3, 7, 14, 30];
  const today = () => new Date().toLocaleDateString('en-CA');
  const addDays = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return x.toLocaleDateString('en-CA'); };

  // rows for one page: database if on (else this browser's cached copy), plus attempts still waiting to be sent
  async function loadRows(page) {
    const CACHE = 'tamil:db-cache:' + page;
    await window.TamilDB.ready;
    let rows = await window.TamilDB.attempts({ page, attempt: 1 });
    if (rows) localStorage.setItem(CACHE, JSON.stringify(rows.map(window.TamilDB.cacheRow)));
    else { try { rows = JSON.parse(localStorage.getItem(CACHE)) || []; } catch (e) { rows = []; } }
    const seen = new Set(rows.map(r => r.uid));
    window.TamilDB.queued(page).filter(r => r.attempt === 1 && !seen.has(r.uid)).forEach(r => rows.push(r));
    return rows.sort((a, b) => (a.ts || '').localeCompare(b.ts || ''));
  }

  function lastPerDay(rows, ids) {
    const m = new Map();
    rows.filter(r => r.attempt === 1 && r.score !== null && r.score !== undefined && ids.has(r.item))
      .forEach(r => m.set(r.item + '|' + r.date, r));      // rows are in time order: the last one wins
    return [...m.values()].sort((a, b) => a.date.localeCompare(b.date) || (a.ts || '').localeCompare(b.ts || ''));
  }

  function replay(rows, ids) {
    const state = {};
    lastPerDay(rows, ids).forEach(r => {
      const s = state[r.item] = state[r.item] || { box: 0, hist: [] };
      s.box = r.score >= 90 ? Math.min(s.box + 1, 5) : r.score >= 70 ? Math.max(s.box, 1) : 1;
      s.due = addDays(r.date, INTERVAL[s.box]);
      s.hist.push([r.date, r.score]);
    });
    return state;
  }

  // due first (oldest due first), then new items in the given order, at most maxNew, never more than max in total
  function choose(state, ids, day, max, maxNew) {
    const list = [...ids];
    const due = list.filter(id => state[id] && state[id].due <= day).sort((a, b) => state[a].due.localeCompare(state[b].due));
    const fresh = list.filter(id => !state[id]).slice(0, maxNew);
    return due.slice(0, Math.max(0, max - fresh.length)).concat(fresh).slice(0, max);
  }

  function dayLog(rows, ids) {
    const log = {};
    lastPerDay(rows, ids).forEach(r => { const L = log[r.date] = log[r.date] || { n: 0, sum: 0 }; L.n++; L.sum += r.score; });
    return log;
  }

  window.TamilSRS = { INTERVAL, today, addDays, loadRows, replay, choose, dayLog };
})();
