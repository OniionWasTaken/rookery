// Keeps progress in step between tabs, and on the hosted page between devices: there it lives in the signed-in
// viewer's private corner of the page's database. Opened as a local file, the site uses this browser alone.
(function () {
  'use strict';

  // ---------- merging two copies ----------
  // Must give the same answer whichever side runs it, or two devices keep overwriting each other.
  const stable = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((n) => [n, x[n]])) : x));
  const newer = (p, q, ...stamps) => {
    if (!p || !q) return p || q;
    for (const t of stamps) if ((p[t] || 0) !== (q[t] || 0)) return (p[t] || 0) > (q[t] || 0) ? p : q;
    return stable(p) >= stable(q) ? p : q;
  };
  const union = (a, b) => [...new Set([...Object.keys(a || {}), ...Object.keys(b || {})])];
  const studyOf = (key) => /^my(\d+)\//.exec(key)?.[1]; // progress on the user's own studies is keyed my<id>/0/<line>

  // The answers of one topic, by time: at most 30. The newest 20 stay; of the older ones the busiest day gives up its first,
  // because what was still known on another day says more than many answers in a row.
  function trimHist(hist) {
    const out = [...hist];
    while (out.length > 30) {
      const days = new Map(); out.slice(0, -20).forEach((x, i) => { const d = Math.floor(x[0] / 864e5); if (!days.has(d)) days.set(d, []); days.get(d).push(i); });
      const most = Math.max(...[...days.values()].map((l) => l.length)); out.splice([...days.values()].find((l) => l.length === most)[0], 1);
    }
    return out;
  }
  // Two copies of a study: `win` counts, and gains the lines and moves that only the other has, unless `win` deleted something after the other was last changed
  function addLines(win, lose) {
    if (!win || !lose || win === lose || (lose.at || 0) <= Math.max(win.cut || 0, win.less || 0)) return win;
    const way = (l) => l.moves.map((m) => m.s + ' ').join(''), lines = [...win.lines];
    for (const l of lose.lines) {
      const w = way(l); if (lines.some((x) => way(x).startsWith(w))) continue;
      const i = lines.findIndex((x) => x.moves.length && w.startsWith(way(x)));
      if (i < 0) lines.push(l); else lines[i] = { ...lines[i], moves: [...lines[i].moves, ...l.moves.slice(lines[i].moves.length)] };
    }
    return { ...win, lines };
  }

  function merge(a, b) {
    const A = a.my?.items || {}, B = b.my?.items || {};
    const gone = { ...a.my?.gone, ...b.my?.gone }; // deleted studies stay deleted
    const items = {};
    // a copy that has deleted lines beats a later note edit: its line numbers are the current ones
    for (const id of union(A, B)) if (!gone[id]) { const win = newer(A[id], B[id], 'cut', 'at'); items[id] = addLines(win, win === A[id] ? B[id] : A[id]); }
    const byKey = (field, pick) => {
      const out = {}, x = a[field] || {}, y = b[field] || {};
      for (const k of union(x, y)) {
        const id = studyOf(k);
        if (id && gone[id]) continue;
        const ca = (id && A[id]?.cut) || 0, cb = (id && B[id]?.cut) || 0;
        if (ca !== cb) { const w = ca > cb ? x : y; if (k in w) out[k] = w[k]; continue; }
        out[k] = !(k in y) ? x[k] : !(k in x) ? y[k] : pick(x[k], y[k]);
      }
      return out;
    };
    const later = (p, q) => (Math.abs(p) !== Math.abs(q) ? (Math.abs(p) > Math.abs(q) ? p : q) : Math.max(p, q)); // times with a sign: the last change wins
    return {
      lines: byKey('lines', (p, q) => newer(p, q, 'last')), // the most recent drill
      seen: byKey('seen', (p, q) => Math.max(+p || 1, +q || 1)), // the time a line was last read to the end; 1 in old records
      course: byKey('course', (p, q) => { // first and latest study, last restart, every completion
        const from = Math.min(p.from || Infinity, q.from || Infinity), at = Math.max(p.at || 0, q.at || 0), re = Math.max(p.re || 0, q.re || 0), done = { ...p.done }; for (const [k, t] of Object.entries(q.done || {})) done[k] = Math.min(done[k] || Infinity, t); // one completion a round, the first
        return { ...(from < Infinity && { from }), ...(at && { at }), ...(re && { re }), ...(Object.keys(done).length && { done }) };
      }),
      quiz: byKey('quiz', (p, q) => { // the better score with its own total; the rounds of both, by time
        const gap = p.best * (q.total || 1) - q.best * (p.total || 1), { best, total } = (gap || p.total - q.total) >= 0 ? p : q, // equal scores: the longer one, so both devices agree
           hist = trimHist([...new Map([...(p.hist || []), ...(q.hist || [])].map((h) => [h[0], h]))].map(([, h]) => h).sort((x, y) => x[0] - y[0]));
        return { ...newer(p, q, 'last'), best, total, ...(hist.length && { hist }) };
      }),
      puz: byKey('puz', later), // + solved, - missed
      keep: byKey('keep', later), // + saved, - removed again
      box: byKey('box', (p, q) => newer(p, q, 'at')), // games, positions, notes, mistakes: the last change wins, a deletion too
      last: newer(a.last, b.last, 'at') || null,
      my: { ...a.my, items, gone },
    };
  }

  // ---------- one record for the courses, one per study (so a study and its drill history travel together) ----------
  function split(p) {
    const main = { lines: {}, seen: {}, course: p.course || {}, quiz: p.quiz || {}, keep: p.keep || {}, last: p.last || null, gone: p.my?.gone || {} };
    const docs = {};
    for (const [id, study] of Object.entries(p.my?.items || {})) docs[id] = { study, lines: {}, seen: {} };
    for (const field of ['lines', 'seen']) for (const [k, v] of Object.entries(p[field] || {})) {
      const id = studyOf(k);
      if (!id) main[field][k] = v; else if (docs[id]) docs[id][field][k] = v;
    }
    // a game is long, so each has a record of its own; the rest, and the marks of deleted games, share one
    const games = {}, book = {};
    for (const [id, x] of Object.entries(p.box || {})) (x.t === 'game' && !x.gone ? games : book)[id] = x;
    return { main, docs, puz: p.puz || {}, games, book };
  }
  function join(main, docs, puz, games, book) {
    const p = { lines: { ...main.lines }, seen: { ...main.seen }, course: main.course || {}, quiz: main.quiz || {}, puz: puz || {}, keep: main.keep || {}, box: { ...games, ...book }, last: main.last || null, my: { items: {}, gone: main.gone || {} } };
    for (const [id, d] of Object.entries(docs)) { p.my.items[id] = d.study; Object.assign(p.lines, d.lines); Object.assign(p.seen, d.seen); }
    return p;
  }
  if (typeof module !== 'undefined') { module.exports = { merge, split, join, stable, trimHist }; return; } // test-sync.mjs

  // ---------- other tabs: each holds its own copy in memory, so take in what the others save ----------
  const App = window.App, Store = window.Store;
  Object.assign(App, { merge, trimHist, addLines }); // merge: also used to import a progress file
  window.addEventListener('storage', (e) => {
    if (e.key === Store.OWNER) return location.reload(); // signed in or out in another tab
    if (e.key !== Store.KEY || !e.newValue) return;
    try {
      const theirs = Store.check(JSON.parse(e.newValue)).data;
      App.apply(theirs.erased > App.P.erased ? theirs : merge(App.P, theirs)); // erased there means erased here
    } catch (err) { console.warn(err); }
  });
  if (!window.claude?.use) return;

  // ---------- the database ----------
  const line = document.createElement('p');
  line.className = 'small muted';
  line.setAttribute('role', 'status');
  document.getElementById('pop').appendChild(line);
  const say = (t) => { if (line.textContent !== t) line.textContent = t; };
  const fail = (e) => { console.warn(e); say('Couldn’t sync just now. Your progress is safe on this device.'); };
  const copy = (v) => JSON.parse(JSON.stringify(v)); // snapshots are frozen; the app edits what it's given

  (async () => {
    say('Connecting…');
    await App.ready;
    const db = await window.claude.use('db'), who = await window.claude.use('user');
    const uid = who && (await who.id());
    if (!db || !uid) return say('Sign in to claude.ai to sync progress across devices.');
    const mine = db.collection('data/users/' + uid), root = mine.doc('progress'), studies = root.collection('studies'), puzzles = mine.doc('puzzles'), notebook = mine.doc('notebook'), saved = notebook.collection('games');
    let main, docs, puz, games, book, timer = null, chain = Promise.resolve(); // main/docs stay undefined until the server has really answered

    async function push() {
      if (!main || !docs || !puz || !games || !book) return;
      App.apply(merge(App.P, await Store.upgrade(Store.check(join(main, docs, puz, games, book)).data))); // another device may still hold the old format
      const want = split(copy(App.P));
      const nothing = !Object.keys(main).length && !want.main.last && !Object.keys({ ...want.main.lines, ...want.main.seen, ...want.main.course, ...want.main.quiz, ...want.main.keep, ...want.main.gone }).length;
      for (const [id, body] of Object.entries(want.docs)) if (stable(body) !== stable(docs[id])) await studies.doc(id).set(body);
      for (const id of Object.keys(docs)) if (want.main.gone[id]) await studies.doc(id).delete();
      if (!nothing && stable(want.main) !== stable(main)) await root.set(want.main);
      if (Object.keys(want.puz).length && stable(want.puz) !== stable(puz)) await puzzles.set({ done: want.puz });
      for (const [id, g] of Object.entries(want.games)) if (stable(g) !== stable(games[id])) await saved.doc(id).set(g);
      for (const id of Object.keys(games)) if (want.book[id]?.gone) await saved.doc(id).delete();
      if (Object.keys(want.book).length && stable(want.book) !== stable(book)) await notebook.set({ items: want.book });
      say('Progress synced to your account.');
    }
    const schedule = () => { clearTimeout(timer); timer = setTimeout(() => { chain = chain.then(push).catch(fail); }, 1500); };

    root.onSnapshot((s) => { if (s.metadata.fromCache) return; main = s.exists ? copy(s.data()) : {}; schedule(); }, fail);
    puzzles.onSnapshot((s) => { if (s.metadata.fromCache) return; puz = s.exists ? copy(s.data().done) : {}; schedule(); }, fail);
    notebook.onSnapshot((s) => { if (s.metadata.fromCache) return; book = s.exists ? copy(s.data().items) : {}; schedule(); }, fail);
    saved.onSnapshot((q) => { if (q.metadata.fromCache) return; games = Object.fromEntries(q.docs.map((d) => [d.id, copy(d.data())])); schedule(); }, fail);
    studies.onSnapshot((q) => { if (q.metadata.fromCache) return; docs = Object.fromEntries(q.docs.map((d) => [d.id, copy(d.data())])); schedule(); }, fail);
    window.addEventListener('saved', schedule);
  })().catch(fail);
})();
