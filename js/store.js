// Saved progress: loading, checking, upgrading, exporting, importing and erasing. One JSON record in this browser.
// Loaded in <head> so the colour theme is set before the first paint.
(function () {
  'use strict';
  const KEY = 'opening-lab-p3' /* the old name stays: a new key would lose everyone's progress */, DAMAGED = KEY + '-damaged', BEFORE = KEY + '-before-upgrade', VERSION = 2, BOXES = 7, OWNER = 'rookery-owner';
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x), num = Number.isFinite;
  // Things the learner keeps, by id: { t: 'game' | 'pos' | 'note' | 'card' | 'mark', at: time of the last change, ... } or, once deleted, { t, at, gone: 1 }
  const TEXT = { game: ['pgn'], pos: ['fen'], note: ['text'], card: ['fen', 'kind'], mark: ['key'] }, MOST = 40000; // characters in one text
  const kept = (x) => isObj(x) && Object.hasOwn(TEXT, x.t) && num(x.at) && (x.gone === 1 || (TEXT[x.t].every((k) => typeof x[k] === 'string' && x[k].length <= MOST)
    && ['name', 'note', 'folder', 'href', 'why', 'you', 'text', 'q', 'ans', 'by'].every((k) => x[k] === undefined || typeof x[k] === 'string') && (!x.fen || (/^[\w\/\- ]+$/.test(x.fen) && !Chess.pgn.fen(x.fen).error)) && (!x.href || /^#[\w\-/.%]*$/.test(x.href))
    && (x.review === undefined || (isObj(x.review) && typeof x.review.of === 'string' && ['at', 'w', 'b'].every((k) => num(x.review[k]))))
    && (x.t !== 'card' || (Array.isArray(x.want) && (x.want.length > 0 || typeof x.q === 'string') && x.want.every((u) => /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(u)) && Number.isInteger(x.box) && x.box >= 0 && x.box < BOXES && num(x.due) && num(x.n)))));
  const safe = (k) => !/[<>"'&\s]/.test(k); // keys become part of addresses and of the page
  // the settings a file may bring along; anything else is dropped without a word
  const PREFS = { board: 'string', pieces: 'string', theme: 'string', sound: 'boolean', ann: 'boolean', guided: 'boolean', coords: 'boolean', dots: 'boolean', last: 'boolean', anim: 'boolean', white: 'boolean', side: 'string', level: 'string', pzl: 'string', ends: 'string', hints: 'string', daily: 'number', bot: 'object', vis: 'object' };
  const blank = () => check({}).data;

  // Any value -> a record every page can rely on. `lost` counts what had to be left out.
  function check(raw) {
    let lost = 0;
    const obj = (x) => { if (isObj(x)) return x; if (x !== undefined) lost++; return {}; };
    const pick = (o, ok) => Object.fromEntries(Object.entries(obj(o)).filter(([k, v]) => ok(v, k) || (lost++, false)));
    // the user's own lines are replayed, so a bad move or position can never reach a board
    const study = (st) => {
      const lines = st.lines.map((ln) => {
        const moves = []; let fen = START;
        for (const m of Array.isArray(ln?.moves) ? ln.moves : (lost++, [])) {
          const r = typeof m?.s === 'string' && Chess.resolveSan(fen, m.s);
          if (!r) { lost++; break; }
          fen = Chess.play(fen, Chess.name(r.from), Chess.name(r.to), r.promo);
          moves.push({ s: m.s, f: fen, c: typeof m.c === 'string' ? m.c : '' });
        }
        return { intro: typeof ln?.intro === 'string' ? ln.intro : '', moves };
      });
      const out = { name: String(st.name || 'My study').slice(0, 80), color: st.color === 'b' ? 'b' : 'w', lines: lines.length ? lines : [{ intro: '', moves: [] }] };
      for (const k of ['at', 'cut', 'less']) if (num(st[k])) out[k] = st[k];
      return out;
    };
    const r = obj(raw), my = obj(r.my), items = {};
    for (const [id, st] of Object.entries(obj(my.items))) if (/^\d+$/.test(id) && isObj(st) && Array.isArray(st.lines)) items[id] = study(st); else lost++;
    const last = isObj(r.last) && typeof r.last.hash === 'string' && r.last.hash.startsWith('#') && typeof r.last.title === 'string' ? r.last : null;
    if (r.last && !last) lost++;
    const data = {
      v: VERSION, erased: num(r.erased) ? r.erased : 0, last, prefs: Object.fromEntries(Object.entries(obj(r.prefs)).filter(([k, v]) => Object.hasOwn(PREFS, k) && typeof v === PREFS[k] && v !== null)),
      lines: pick(r.lines, (x, k) => safe(k) && isObj(x) && Number.isInteger(x.box) && x.box >= 0 && x.box < BOXES && num(x.due)),
      quiz: pick(r.quiz, (x, k) => safe(k) && isObj(x) && num(x.best) && num(x.total) && (x.hist === undefined || (Array.isArray(x.hist) && x.hist.every((h) => Array.isArray(h) && num(h[0]) && num(h[1]))))),
      seen: pick(r.seen, (x, k) => safe(k) && !!x), puz: pick(r.puz, (x, k) => safe(k) && num(x)), course: pick(r.course, (x, k) => safe(k) && isObj(x) && ['from', 'at', 're'].every((f) => x[f] === undefined || num(x[f])) && (x.done === undefined || (isObj(x.done) && Object.entries(x.done).every(([k, t]) => /^\d+$/.test(k) && num(t))))), keep: pick(r.keep, (x, k) => safe(k) && num(x)), box: pick(r.box, (x, k) => /^[a-z0-9]+$/i.test(k) && kept(x)), // the id becomes part of an address and of the page
      my: { items, gone: pick(my.gone, Boolean) },
    };
    return { data, lost };
  }

  // Version 1 stored progress by position ("italian-game.0.2.1"). Version 2 uses permanent ids ("italian-game/giuoco-piano/1a2b3c4").
  // data/legacy.js is the frozen table between them. Entries for courses that no longer exist are dropped.
  const OLD_HASH = /^#[clsq]-/, isOld = (k) => !k.includes('/');
  const needsUpgrade = (p) => ['lines', 'seen', 'quiz'].some((f) => Object.keys(p[f]).some(isOld)) || OLD_HASH.test(p.last?.hash);
  function convert(p, table) {
    const to = (key) => {
      if (!isOld(key)) return key;
      const [course, h, s, l] = key.split('.');
      if (/^my\d+$/.test(course)) return `${course}/0/${l}`;
      const st = table[course]?.[h]?.[s];
      return !st ? null : l === undefined ? `${course}/${st[0]}` : st[1][l] ? `${course}/${st[0]}/${st[1][l]}` : null;
    };
    const move = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [to(k), v]).filter(([k]) => k !== 'null' && k));
    return { ...p, lines: move(p.lines), seen: move(p.seen), quiz: move(p.quiz), last: OLD_HASH.test(p.last?.hash) ? null : p.last };
  }
  let table = null;
  const legacy = () => (table ||= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'data/legacy.js'; s.onload = () => res(window.__legacy); s.onerror = () => { table = null; rej(new Error('Could not load the upgrade table.')); };
    document.head.appendChild(s);
  }));
  const upgrade = async (p) => (needsUpgrade(p) ? convert(p, await legacy()) : p);

  const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const owner = get(OWNER) || '';
  const put = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };
  const drop = (k) => { try { localStorage.removeItem(k); } catch (e) {} };

  // -> { data, damaged }. Whatever cannot be read is set aside untouched, never overwritten.
  function load() {
    const text = get(KEY);
    if (!text) return { data: blank(), damaged: false };
    let raw, bad = false;
    try { raw = JSON.parse(text); } catch (e) { bad = true; }
    const { data, lost } = check(raw);
    const damaged = bad || lost > 0 || raw.v > VERSION;
    if (damaged && !get(DAMAGED)) put(DAMAGED, text);
    if (needsUpgrade(data) && !get(BEFORE)) put(BEFORE, text);
    return { data, damaged };
  }
  async function readFile(text) {
    let raw;
    try { raw = JSON.parse(text); } catch (e) { throw new Error('That file is not a progress file, or it is incomplete.'); }
    if (!isObj(raw) || !isObj(raw.lines) || !isObj(raw.my)) throw new Error('That file does not contain Rookery progress.');
    if (raw.v > VERSION) throw new Error('That file was saved by a newer version of the site.');
    const { data, lost } = check(raw);
    return { data: await upgrade(data), lost };
  }

  const light = window.matchMedia?.('(prefers-color-scheme: light)');
  function applyTheme(t) {
    const on = t === 'light' || (t === 'auto' && light?.matches);
    document.documentElement.dataset.theme = on ? 'light' : 'dark';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', on ? '#e2e9e4' : '#101a16');
  }

  window.Store = {
    KEY, OWNER, BOXES, LONGEST: MOST, check, convert, needsUpgrade, upgrade, load, blank, readFile, applyTheme, light,
    save: (p) => (get(OWNER) || '') === owner && put(KEY, JSON.stringify(p)), // another tab changed accounts: this one's copy is no longer the one in use
    works: () => put(KEY + '-test', '1') && (drop(KEY + '-test'), true),
    damagedCopy: () => get(DAMAGED), forgetDamaged: () => drop(DAMAGED),
    eraseCopies: () => { drop(DAMAGED); drop(BEFORE); },
  };
  let theme; try { theme = JSON.parse(get(KEY)).prefs.theme; } catch (e) {}
  applyTheme(theme);
})();
