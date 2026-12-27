// Shared by every page: data loading, progress, sound, settings, addresses and the router.
// Page files add themselves with App.view(name, fn); index.html lists them.
(function () {
  'use strict';
  const { parseFen, idx } = Chess;
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', SITE = 'Rookery';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const app = $('#app'), live = $('#live');
  const say = (t) => { live.textContent = ''; setTimeout(() => (live.textContent = t), 40); }; // clear first so a repeated message is announced again
  document.addEventListener('boardsay', (e) => say(e.detail));
  const plain = (e) => !(e.ctrlKey || e.metaKey || e.altKey); // leave browser shortcuts (Alt+←, Ctrl+F…) alone
  const isW = (p) => p && p === p.toUpperCase();
  const VS = '︎';
  const ICONS = {
    home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', learn: 'M4 19V6a2 2 0 0 1 2-2h13v13H6a2 2 0 0 0 0 4h13', practice: 'M4 8h4a2 2 0 1 1 4 0h4v4a2 2 0 1 1 0 4v4H4z', my: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', openings: 'M8 21h8M9 21l1-9h4l1 9M8 12h8M12 3a3 3 0 0 1 3 3c0 2-1 3-1 6h-4c0-3-1-4-1-6a3 3 0 0 1 3-3', analysis: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
    review: 'M4 12a8 8 0 1 0 2.600-5.900M4 4v4h4M12 8v4l3 2', account: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6', more: 'M4 7h16M4 12h16M4 17h16', close: 'M6 6l12 12M18 6L6 18',
    gear: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4', right: 'M9 5l7 7-7 7', left: 'M15 5l-7 7 7 7', first: 'M18 5l-7 7 7 7M6 5v14', last: 'M6 5l7 7-7 7M18 5v14',
    hint: 'M9 18h6M10 21h4M8.5 15C7 14 6 12.200 6 10a6 6 0 1 1 12 0c0 2.200-1 4-2.500 5z', flip: 'M7 4v16M7 4L4 7M7 4l3 3M17 20V4M17 20l3-3M17 20l-3-3', auto: 'M7 5l11 7-11 7z', pause: 'M8 5v14M16 5v14', hand: 'M5 3l14 8-6 2-3 6z', again: 'M4 12a8 8 0 1 0 2.600-5.900M4 4v4h4',
  };
  const ic = (n) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n]}"/></svg>`;
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const oneOf = (a) => a[Math.floor(Math.random() * a.length)];
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // ------------------------------------------------------------ progress and preferences
  const { data: P, damaged } = Store.load();
  P.prefs = Object.assign({ board: 'green', pieces: 'classic', theme: 'dark', sound: true, ann: true, guided: true, coords: true, dots: true, last: true, anim: true, white: false }, P.prefs);
  const save = () => { const ok = Store.save(P); window.dispatchEvent(new Event('saved')); return ok; };

  // ------------------------------------------------------------ data loading
  const chapters = {}, packs = {}, scripts = {};
  window.__course = (id, list) => { chapters[id] = list; };
  window.__puzzles = (theme, list) => { packs[theme] = list; };
  const script = (src) => (scripts[src] ||= (async () => { // a failed load is forgotten, so trying again works
    const url = App.user ? await App.fetchData(src) : `data/${src}.js`;
    await new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = url; s.onload = res;
      s.onerror = () => { s.remove(); rej(new Error('This part of the site could not be loaded. Check your connection and try again.')); };
      document.head.appendChild(s);
    });
  })().catch((e) => { delete scripts[src]; throw e; }));
  const loadPack = async (t) => { const more = App.premium() && MEMBERSHIP.more[t]; await Promise.all([script('pz-' + t), more && script(`pz-${t}-plus`)]); return more ? packs[t].concat(packs[t + '-plus']) : packs[t]; }; // the harder ones are files of their own
  const termLink = (t) => '#glossary/' + encodeURIComponent(t);
  const loadGlossary = async () => { await script('glossary'); return window.__glossary; };
  const loadTraining = async () => { await script('training'); return window.__training; };
  const loadExplorer = async () => { await script('explorer'); return window.__explorer; }, loadProfiles = async () => { await script('profiles'); return window.__profiles; }, loadEndgames = async () => { await script('endgames'); return window.__endgames; }, loadGames = async () => { await script('games'); return window.__games; }, loadPlans = async () => { await script('plans'); return window.__plans; };
  const loadNames = async () => { await script('names'); return window.__names; };

  // The user's own studies pose as courses numbered from MY0, so Learn, Drill and Review work on them unchanged.
  const MY0 = 1000;
  const byId = (id) => COURSES.findIndex((x) => x.id === id);
  function courseOf(c) {
    if (c < MY0) return COURSES[c];
    const st = P.my.items[c - MY0];
    return st && { id: 'my' + (c - MY0), name: st.name, color: st.color, chapters: [{ title: 'My study', studies: [{ id: '0', name: st.name, ids: st.lines.map((_, i) => String(i)), quizzes: 0 }] }] };
  }
  async function loadChapter(c, h) {
    if (c < MY0) { const { id } = COURSES[c]; if (!App.mayRead(c)) throw Object.assign(new Error('This course needs Premium.'), { plus: c }); await script('course-' + id); return chapters[id][h]; }
    const st = P.my.items[c - MY0]; // rebuilt on every load, so edits show up (and resolveLine's cached fields never get saved)
    if (!st) throw new Error('That study no longer exists.');
    return { studies: [{ name: st.name, quizzes: [], lines: st.lines.map((ln) => ({ par: -1, k: 0, intro: ln.intro, moves: ln.moves.map((m) => ({ ...m })), tokens: ln.moves.map((m) => m.s) })) }] };
  }

  // Rebuild a line's full move list (own moves + the prefix inherited from its parent line).
  function resolveLine(study, li) {
    const ln = study.lines[li];
    if (ln._full) return ln._full;
    let pre = [], intro = ln.intro;
    if (ln.par >= 0) {
      const p = resolveLine(study, ln.par);
      pre = p.moves.slice(0, ln.k);
      intro = intro || p.intro;
    }
    const moves = pre.concat(ln.moves);
    let fen = ln.start || START;
    for (const m of moves) {
      if (m.ft === undefined) m.ft = Chess.resolveSan(fen, m.s);
      fen = m.f;
    }
    return (ln._full = { moves, intro: intro || '', start: ln.start || START, k: ln.k, par: ln.par, tokens: ln.tokens, side: ln.side, name: ln.n, eco: ln.e });
  }

  // ------------------------------------------------------------ addresses: #l/<course>/<lesson>/<line>/<mode>
  // Addresses and saved progress use permanent ids; pages work with positions. to() turns positions into an address, locate() back.
  const lessonOf = (c, h, s) => courseOf(c).chapters[h].studies[s];
  const sk = (c, h, s) => `${courseOf(c).id}/${lessonOf(c, h, s).id}`; // key of a lesson
  const lk = (c, h, s, l) => `${sk(c, h, s)}/${lessonOf(c, h, s).ids[l]}`; // key of a line
  const to = (kind, c, h, s, l, ...rest) => '#' + [kind, h === undefined ? courseOf(c).id : l === undefined ? sk(c, h, s) : lk(c, h, s, l), ...rest].join('/');
  function locate(courseId, lessonId, lineId) {
    const my = /^my(\d+)$/.exec(courseId), c = my ? MY0 + +my[1] : byId(courseId), course = courseOf(c);
    if (!course) return null;
    if (lessonId === undefined) return { c };
    for (const [h, ch] of course.chapters.entries()) {
      const s = ch.studies.findIndex((x) => x.id === lessonId), l = lineId === undefined ? 0 : ch.studies[s]?.ids.indexOf(lineId);
      if (s >= 0) return l >= 0 ? { c, h, s, l } : null;
    }
    return null;
  }

  // ------------------------------------------------------------ progress on lines
  const DAY = 864e5, BOX_DAYS = [1, 2, 4, 8, 16, 32, 64];
  function recordLine(key, mistakes, helped) {
    const r = P.lines[key] || { box: -1, n: 0 }, now = Date.now(), again = r.box >= 0 && now - r.last < Math.max(0.5, BOX_DAYS[r.box] / 2) * DAY, long = r.box >= 0 && r.due < now && now - r.last > 2 * BOX_DAYS[r.box] * DAY;
    r.n++; r.mist = mistakes; if (mistakes) r.bad = (r.bad || 0) + 1;
    // before half the wait is over it proves little, so the step stays; still known after twice the wait, it moves up two; missed three times, it comes back sooner
    // a line that needed a hint stays where it was
    r.box = mistakes ? 0 : Math.max(0, Math.min(r.box + (again || helped ? 0 : long ? 2 : 1), BOX_DAYS.length - 1));
    r.due = now + (mistakes ? 0.2 : BOX_DAYS[r.box] * (r.bad >= 3 ? 0.7 : 1)) * DAY;
    studied(key, (t) => { r.last = t; P.lines[key] = r; }); save(); updateBadge();
  }
  function lineStatus(key) {
    const r = P.lines[key];
    if (!r) return 'new';
    if (r.due <= Date.now()) return 'due';
    return r.box >= 2 ? 'solid' : 'learning';
  }
  const setLast = (hash, title) => { P.last = { hash, title, at: Date.now() }; save(); };
  const studiesOf = (course) => course.chapters.flatMap((ch) => ch.studies);
  const lineCount = (studies) => studies.reduce((a, s) => a + (s.game ? 0 : s.ids.length), 0);
  // P.course[id] = { from, at: first and latest study, re: last restart, done: { start of the round (a restart, or 0): when it was finished } }
  // Restarting deletes nothing: what was done before `re` no longer counts towards the course, and the review schedule goes on.
  const practised = (course, key) => { const r = P.lines[key], re = P.course[course.id]?.re || 0; return !!r && (!re || (r.last || 0) > re); };
  const read = (course, key) => { const re = P.course[course.id]?.re || 0; return !!P.seen[key] && (!re || +P.seen[key] > re); };
  const keysOf = (course) => studiesOf(course).flatMap((s) => s.ids.map((id) => `${course.id}/${s.id}/${id}`));
  const latest = (course) => Math.max(0, ...keysOf(course).map((k) => Math.max(P.lines[k]?.last || 0, +P.seen[k] || 0)));
  const doneIn = (course, studies) => studies.reduce((a, s) => a + (s.game ? 0 : s.ids.filter((id) => practised(course, `${course.id}/${s.id}/${id}`)).length), 0);
  // How far a course is. A line counts once it was drilled, a model game once it was played through.
  function courseState(course) {
    const h = P.course[course.id] || {}, c = byId(course.id), times = [...new Set(Object.values(h.done || {}))].sort((a, b) => a - b), done = times.find((t) => t > (h.re || 0)); let units = 0, have = 0, lessons = 0, all = 0, touched = 0, at = h.at || 0, next = null, again = null;
    course.chapters.forEach((ch, i) => ch.studies.forEach((s, si) => {
      let left = 0; all++;
      s.ids.forEach((id, l) => {
        const key = `${course.id}/${s.id}/${id}`, seen = read(course, key), ok = s.game ? seen : practised(course, key); units++; if (ok || seen) touched++; if (!h.at && ok) at = Math.max(at, P.lines[key]?.last || 0);
        if (ok) have++; else { left++; if (!seen) next ||= to('l', c, i, si, l, 'study'); else again ||= to('l', c, i, si, l, 'drill'); }
      });
      if (!left) lessons++;
    }));
    const all100 = have === units, complete = all100 || !!done, last = all100 && !done ? latest(course) : 0; // finished before completions were kept: the lines know when
    return { units, have, lessons, all, at, from: h.from, touched, complete, begun: touched > 0 || !!h.re, when: done || (last > 1 ? last : undefined), before: times.filter((t) => t <= (h.re || 0)), pct: Math.floor((100 * have) / units), next: next || again };
  }
  // write(time) saves the line itself. The state before and after it tells whether this very line finished the course.
  function studied(key, write) {
    const course = COURSES[byId(key.split('/')[0])], now = Date.now(); if (!course) return write(now); // the user's own studies have no history
    const h = (P.course[course.id] ||= {}), was = courseState(course), t = Math.max(now, (h.re || 0) + 1); // a restart may come from a device whose clock is ahead
    if (!h.from && !h.re && !was.touched) h.from = now; h.at = t; write(t); // older progress has no known start
    if (!was.complete && courseState(course).complete) { (h.done ||= {})[h.re || 0] = t; toast(`Course completed: ${course.name}`); }
  }
  const markSeen = (key) => { studied(key, (t) => { P.seen[key] = t; }); save(); };
  function restart(id) {
    const course = COURSES[byId(id)], h = (P.course[id] ||= {}), was = courseState(course), now = Date.now();
    if (was.complete && !Object.values(h.done || {}).some((t) => t > (h.re || 0))) (h.done ||= {})[h.re || 0] = was.when || now;
    h.re = h.at = Math.max(now, (h.re || 0) + 1, latest(course)); save();
  }
  const day = (t) => { const d = new Date(t), now = new Date(); return d.toDateString() === now.toDateString() ? 'today' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(d.getFullYear() !== now.getFullYear() && { year: 'numeric' }) }); };
  const totalLines = (course) => lineCount(studiesOf(course));
  const gamesIn = (course) => studiesOf(course).filter((s) => s.game).length;
  // drillable lines of one of the user's studies: those with at least one move for the user to find
  const myLines = (id, st) => st.lines.flatMap((ln, l) => (ln.moves.length > (st.color === 'w' ? 0 : 1) ? [{ c: MY0 + id, h: 0, s: 0, l, key: `my${id}/0/${l}`, name: st.name }] : []));
  function allLines() {
    const all = [];
    COURSES.forEach((co, c) => App.mayRead(c) && co.chapters.forEach((ch, h) => ch.studies.forEach((st, s) => { if (!st.game) st.ids.forEach((id, l) => all.push({ c, h, s, l, key: `${co.id}/${st.id}/${id}`, name: st.name })); })));
    for (const [id, st] of Object.entries(P.my.items)) all.push(...myLines(+id, st));
    return all;
  }
  const dueLines = (all = allLines()) => all.filter((x) => P.lines[x.key]?.due <= Date.now()).sort((a, b) => P.lines[a.key].due - P.lines[b.key].due);
  function updateBadge() { const n = dueLines().length + App.dueCards().length, b = $('#dueBadge'); b.hidden = !n; b.textContent = n; }
  function startSession(items, title, back) {
    if (!items.length) return;
    App.session = { title, queue: items.map(({ c, h, s, l }) => ({ c, h, s, l })), pos: 0, back };
    const f = items[0];
    location.hash = to('l', f.c, f.h, f.s, f.l, 'drill');
  }

  // ------------------------------------------------------------ sound (tiny synth, no audio files)
  let actx = null;
  function sound(kind) {
    if (!P.prefs.sound) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
      o.connect(g); g.connect(actx.destination);
      const env = (peak, dur) => { g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.start(t); o.stop(t + dur + 0.02); };
      if (kind === 'move') { o.type = 'triangle'; o.frequency.setValueAtTime(270, t); o.frequency.exponentialRampToValueAtTime(110, t + 0.07); env(0.2, 0.09); }
      else if (kind === 'capture') { o.type = 'square'; o.frequency.setValueAtTime(200, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.1); env(0.12, 0.13); }
      else if (kind === 'wrong') { o.type = 'sawtooth'; o.frequency.setValueAtTime(130, t); o.frequency.linearRampToValueAtTime(85, t + 0.16); env(0.09, 0.2); }
      else { o.type = 'sine'; o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(820, t + 0.12); env(0.14, 0.16); }
    } catch (e) {}
  }
  const bottom = (side) => (P.prefs.white ? 'w' : side); // which side a lesson, puzzle or question is seen from
  const moveSound = (san) => sound(/x/.test(san) ? 'capture' : 'move');

  // ------------------------------------------------------------ board helpers
  const isPromo = (fen, a, b) => /[18]/.test(b[1]) && /p/i.test(parseFen(fen).b[idx(a)] || '');
  // Resolves to 'q' | 'r' | 'b' | 'n', or null if the player backs out.
  function askPromo(white) {
    return new Promise((res) => {
      const wrap = $('#bd').parentElement, o = document.createElement('div'), before = document.activeElement;
      $$('.promo', wrap).forEach((x) => x.remove());
      o.className = 'promo'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Choose a piece to promote to');
      o.innerHTML = `<div class="promo-box">${Object.entries({ Q: 'Queen', R: 'Rook', B: 'Bishop', N: 'Knight' }).map(([k, label]) => `<button class="promo-pc" data-k="${k.toLowerCase()}" aria-label="${label}" title="${label}"><span class="board" aria-hidden="true"><svg viewBox="0 0 100 100">${Chess.pieceSvg(white ? k : k.toLowerCase(), 50, 50)}</svg></span></button>`).join('')}<button class="btn sm" data-k="">Cancel</button></div>`;
      const done = (v) => { o.remove(); if (before?.isConnected) before.focus(); res(v || null); };
      o.onclick = (e) => { const b = e.target.closest('button'); if (b) done(b.dataset.k); else if (e.target === o) done(null); };
      o.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') done(null); }; // keep board shortcuts out while choosing
      wrap.appendChild(o);
      $('button', o).focus();
    });
  }
  // Picking pieces up and putting them down, by click, drag or keyboard, with the promotion choice.
  // Shared by the analysis, game, puzzle, quiz and own-study boards. turn() is the side that may move now, or null.
  function mover(bd, { fen, turn, move, draw, wrongSide }) {
    const hand = { sel: null, dots: [], clear() { hand.sel = null; hand.dots = []; } };
    let prev = null;
    const mine = (sq) => { const p = turn() && parseFen(fen()).b[idx(sq)]; return !!p && isW(p) === (turn() === 'w'); };
    async function go(a, b) {
      const f0 = fen();
      if (!Chess.legalTargets(f0, a).includes(b)) return;
      let promo = '';
      if (isPromo(f0, a, b)) {
        hand.clear(); draw();
        promo = await askPromo(turn() === 'w');
        if (!promo || !$('#bd') || fen() !== f0 || !turn()) return;
      }
      move(a, b, promo);
    }
    bd.canDrag = mine;
    bd.onSquare = (sq, kind) => {
      if (!turn()) return;
      if (kind === 'click') { if (prev === sq) { hand.clear(); draw(); } return; } // the selected piece again: put it back
      prev = hand.sel;
      if (mine(sq)) { hand.sel = sq; hand.dots = Chess.legalTargets(fen(), sq); }
      else if (hand.sel && hand.dots.includes(sq)) return go(hand.sel, sq);
      else { if (!hand.sel && parseFen(fen()).b[idx(sq)]) wrongSide?.(); hand.clear(); }
      draw();
    };
    bd.onDrop = (a, b) => { if (mine(a)) go(a, b); };
    return hand;
  }
  function toast(text) {
    const wrap = $('#bd')?.parentElement || app;
    $$('.toast', wrap).forEach((x) => x.remove());
    const t = document.createElement('div');
    t.className = 'toast'; t.textContent = text;
    wrap.appendChild(t); say(text);
    setTimeout(() => t.remove(), 1800);
  }

  // ------------------------------------------------------------ settings popover
  const BOARDS = { green: ['#ebecd0', '#739552'], brown: ['#f0d9b5', '#b58863'], blue: ['#dee3e6', '#8ca2ad'], walnut: ['#e5cfa8', '#9a6b43'], slate: ['#c8ccd4', '#6f7d96'], purple: ['#e9e2f3', '#8b6fb0'], rose: ['#f3dfe0', '#b86f78'], teal: ['#dcebe6', '#4f8f8a'], olive: ['#eee8c9', '#8a8a3c'], grey: ['#e4e4e4', '#8a8a8a'] };
  const PIECES = { classic: 'Classic', book: 'Book', wood: 'Wood', ice: 'Ice', neon: 'Neon', letters: 'Letters' };
  const LOOKS = { dark: 'Dark', light: 'Light', auto: 'Match device' };
  const SWITCHES = { sound: 'Move sounds', ann: 'Idea and threat arrows', dots: 'Show legal moves', last: 'Highlight the last move', coords: 'Board coordinates', white: 'White always at the bottom', anim: 'Animation' };
  const group = (key, label, inner, cls) => `<p class="pop-h" id="h-${key}">${label}</p><div class="${cls}" role="group" aria-labelledby="h-${key}">${inner}</div>`;
  $('#pop').innerHTML = group('theme', 'Appearance', Object.entries(LOOKS).map(([k, l]) => `<button data-set="theme" data-v="${k}">${l}</button>`).join(''), 'seg')
    + group('board', 'Board colours', Object.entries(BOARDS).map(([k, [l, d]]) => `<button class="theme" data-set="board" data-v="${k}" title="${k}" aria-label="${k} board"><i style="background:${l}"></i><i style="background:${d}"></i><i style="background:${d}"></i><i style="background:${l}"></i></button>`).join(''), 'themes')
    + group('pieces', 'Pieces', Object.entries(PIECES).map(([k, l]) => `<button class="pset" data-set="pieces" data-v="${k}"><span class="board" data-pieces="${k}" aria-hidden="true"><svg viewBox="0 0 200 100"><rect width="100" height="100" class="sq d"/><rect x="100" width="100" height="100" class="sq l"/>${Chess.pieceSvg('N', 50, 50)}${Chess.pieceSvg('n', 150, 50)}</svg></span>${l}</button>`).join(''), 'pieces')
    + Object.entries(SWITCHES).map(([k, l]) => `<div class="switch"><span id="l-${k}">${l}</span><button class="toggle" data-switch="${k}" role="switch" aria-labelledby="l-${k}"></button></div>`).join('')
    + '<p class="pop-more"><a href="#prefs">Learning preferences</a></p><p class="pop-more"><a href="#data">Save, load or erase your progress</a></p>';
  function applyPrefs() {
    const root = document.documentElement;
    root.dataset.board = P.prefs.board; root.dataset.pieces = P.prefs.pieces;
    root.toggleAttribute('data-still', !P.prefs.anim);
    Store.applyTheme(P.prefs.theme);
    for (const k of Object.keys(Chess.show)) Chess.show[k] = P.prefs[k];
    $$('#pop [data-set]').forEach((b) => { const on = P.prefs[b.dataset.set] === b.dataset.v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    $$('#pop [data-switch]').forEach((b) => { const on = !!P.prefs[b.dataset.switch]; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
  }
  const setPop = (open) => { $('#pop').hidden = !open; $('#setBtn').setAttribute('aria-expanded', open); };
  $('#pop').onclick = (e) => {
    if (e.target.closest('a')) return setPop(false);
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.set) P.prefs[b.dataset.set] = b.dataset.v; else P.prefs[b.dataset.switch] = !P.prefs[b.dataset.switch];
    save(); applyPrefs();
    if (b.dataset.switch === 'sound') sound('move');
    window.dispatchEvent(new Event('prefs')); // boards on the page redraw
  };
  // A button that redraws its part of the page takes the keyboard focus with it: give it to the same button, or else to the question or the heading
  for (const kind of ['click', 'change']) document.addEventListener(kind, (e) => {
    const b = e.target.closest?.('button,select,input'), tk = App.token; if (!b || !app.contains(b)) return;
    const same = b.id ? '#' + CSS.escape(b.id) : [...b.attributes].filter((a) => a.name.startsWith('data-')).map((a) => `[${a.name}="${CSS.escape(a.value)}"]`).join('');
    setTimeout(() => {
      if (tk !== App.token || document.activeElement !== document.body || (b.isConnected && !b.disabled)) return;
      const again = same && $$(same, app).find((x) => !x.disabled), at = again || $('.prompt,.score,#feed h2', app) || $('h1', app) || app;
      if (!again) at.tabIndex = -1;
      at.focus({ preventScroll: true });
    });
  }, true);
  Store.light?.addEventListener('change', applyPrefs);
  $('#setBtn').onclick = (e) => { e.stopPropagation(); setPop($('#pop').hidden); };
  document.addEventListener('click', (e) => { if (!e.target.closest('.settings')) setPop(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#pop').hidden) { setPop(false); ($('#setBtn').offsetParent ? $('#setBtn') : $('#bset') || $('#setBtn')).focus(); } }); // on a phone the board's button leads here
  $('#skip').onclick = (e) => { e.preventDefault(); app.focus(); }; // a real #app link would trigger the hash router
  applyPrefs();
  $$('.top nav a[data-nav]').forEach((a) => a.insertAdjacentHTML('afterbegin', ic(a.dataset.nav))); $('#moreBtn').insertAdjacentHTML('afterbegin', ic('more')); $('#setBtn').innerHTML = ic('gear');
  const menu = $('#pages'), popovers = 'popover' in HTMLElement.prototype, closeMenus = () => { setPop(false); if (popovers) menu.hidePopover(); else menu.classList.remove('open'); };
  menu.onclick = (e) => { if (e.target.closest('a')) closeMenus(); };
  if (!popovers) $('#moreBtn').onclick = () => menu.classList.toggle('open'); // Safari before 17

  // ------------------------------------------------------------ text and shared page parts
  // escape, then bold move references like "5.Nf3", "4...Nc6" or "...d6" in the instructor text
  const SAN = '(?:O-O-O|O-O|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?)';
  const SAN_RE = new RegExp(`(\\b\\d{1,2}\\.{1,3}${SAN}|(?<![\\w.])\\.\\.\\.${SAN})`, 'g');
  const rich = (s) => esc(s).replace(SAN_RE, '<b class="san">$1</b>');
  const LABEL = /^(Key idea|Why it works|Watch out|Modern view|Practical lesson): */; // tools/AUTHORING.md
  const paras = (t) => (t || '').split(/\n{2,}/).filter(Boolean).map((p) => `<p>${rich(p).replace(/\n/g, '<br>').replace(LABEL, (_, l) => `<b class="lbl${l === 'Watch out' ? ' warn' : ''}">${l}</b>`).replace(/(<b class="lbl[^>]*>[^<]*<\/b>)([a-z])/, (_, b, x) => b + x.toUpperCase())}</p>`).join('');
  const mvNo = (i) => `${(i >> 1) + 1}.${i % 2 ? '..' : ''}`;
  const plyOf = (fen) => { const x = fen.split(' '); return ((+x[5] || 1) - 1) * 2 + (x[1] === 'b' ? 1 : 0); }; // half-moves already played in a FEN
  const fmtTokens = (tokens, max = 99) => tokens.slice(0, max).map((t, i) => (i % 2 ? t : `${mvNo(i)} ${t}`)).join(' ') + (tokens.length > max ? ' …' : '');
  const crumbs = (items) => `<nav class="crumbs" aria-label="Breadcrumb">${items.map((x, i) => (x.h ? `<a href="${x.h}">${esc(x.t)}</a>` : `<span>${esc(x.t)}</span>`) + (i < items.length - 1 ? '<span class="sep" aria-hidden="true">›</span>' : '')).join('')}</nav>`;
  const tabs = (label, items, on) => `<nav class="lib-tabs" aria-label="${label}">${items.map(([h, t]) => `<a class="libtab${h === on ? ' on' : ''}" href="${h}"${h === on ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav>`;
  const practiceTabs = (on) => tabs('Practice', [['#puzzles', 'Puzzles'], ['#endgames', 'Endgames'], ['#plans', 'Planning'], ['#vision', 'Board vision'], ['#play', 'Play the bot']], on);
  const SHELVES = { path: ['Learning path'], basics: ['Basics', ['basics']], tactics: ['Tactics', ['tactics', 'mates']], strategy: ['Strategy', ['strategy']], endgames: ['Endgames', ['endgames']], games: ['Master games', ['games']] };
  const shelfOf = (course) => Object.keys(SHELVES).find((k) => SHELVES[k][1]?.includes(course.kind));
  const section = (course) => (course.kind === 'opening' ? { t: 'Openings', h: '#openings' } : { t: SHELVES[shelfOf(course)][0], h: '#learn/' + shelfOf(course) });
  const sideTag = (c) => `<span class="side ${c}">${c === 'w' ? 'White' : 'Black'}</span>`;
  const surname = (n) => n.split(',')[0].trim();
  const gameLine = (g) => `${surname(g.w)} – ${surname(g.b)}, ${[g.at, g.y].filter(Boolean).join(' ')}, ${g.r.replace('-', '–')}`;
  function courseRow(c) {
    const i = byId(c.id), tl = totalLines(c), done = doneIn(c, studiesOf(c)), games = gamesIn(c), st = courseState(c);
    return `<a class="courserow" href="${to('c', i)}"><div class="board" data-cover="${i}"></div>
      <div><h3>${esc(c.name)}</h3>${c.first ? `<div class="first">${esc(c.first)}</div>` : ''}<p class="muted small">${esc(c.blurb || '')}</p>
      <div class="facts">${c.kind === 'opening' ? sideTag(c.color) : ''}<span>${esc(c.level || '')}</span>${App.planTag(c)}${tl ? `<span>${done ? `${done} of ${tl}` : tl} lines</span>` : ''}${games ? `<span>${plural(games, c.kind === 'games' ? 'game' : 'model game')}</span>` : ''}${st.complete ? '<span class="pill solid">Completed</span>' : ''}</div>
      ${st.have ? `<div class="bar"><i style="width:${st.pct}%"></i></div>` : ''}</div></a>`;
  }
  // Small boards are drawn when they come near the screen: a page can hold fifty of them.
  const nearby = 'IntersectionObserver' in window ? new IntersectionObserver((seen) => seen.forEach((x) => { if (x.isIntersecting) { nearby.unobserve(x.target); cover(x.target); } }), { rootMargin: '400px' }) : null;
  const cover = (el) => { const c = COURSES[el.dataset.cover]; Chess.Board(el, { orientation: c.coverSide || c.color }).render(c.cover); };
  const drawCovers = () => $$('[data-cover]', app).forEach((el) => (nearby ? nearby.observe(el) : cover(el)));
  // Deleting asks by changing the button's label: confirm() is blocked on the hosted page.
  function armed(b) {
    if (b.dataset.armed) return true;
    const label = b.textContent;
    b.dataset.armed = 1; b.textContent = 'Click again to delete'; say('Click again to delete.');
    setTimeout(() => { delete b.dataset.armed; b.textContent = label; }, 3000);
    return false;
  }

  // The learning path: every course of the levels (content/levels.json), in order
  const PATH = LEVELS.flatMap((l) => l.courses);
  const PASS = 0.8; // share of a test's questions to get right
  const passed = (key) => { const r = P.quiz['test/' + key]; return !!r && r.best >= PASS * r.total; };

  // ------------------------------------------------------------ router
  const views = {}; // name -> (rest of the address, turn). `turn` is compared with App.token after waiting: the user may have left
  // pages about a course, lesson or line get its position instead of its id: [fewest address parts needed, build arguments]
  const NEEDS = { c: 1, s: 2, q: 2, sheet: 2, guess: 2, l: 3 };
  let prevLine = null, booted = false;
  const missing = (text = 'It may have been renamed or removed.') => {
    document.title = 'Page not found · ' + SITE;
    app.innerHTML = `<div class="card notice"><h1>There is no page here</h1><p class="muted">${esc(text)} Your progress is not affected.</p><p class="controls"><a class="btn primary" href="#home">Home</a><a class="btn" href="#learn">All lessons</a><a class="btn" href="#openings">All openings</a></p></div>`;
  };
  function navFor([page, id]) {
    if (['c', 's', 'q', 'l', 'sheet', 'test', 'guess'].includes(page)) return /^my\d+$/.test(id) ? 'my' : COURSES[byId(id)]?.kind === 'opening' ? 'openings' : 'learn';
    return { '': 'home', home: 'home', search: 'home', learn: 'learn', glossary: 'learn', openings: 'openings', explorer: 'openings', repertoire: 'openings', endgames: 'practice', plans: 'practice', puzzles: 'practice', train: 'practice', review: 'review', account: 'account', prefs: 'account', premium: 'account', data: 'account', rating: 'account', play: 'practice', vision: 'practice', analysis: 'analysis', my: 'my' }[page || ''] || '';
  }
  const pageOf = () => location.hash.slice(1).split('/').filter(Boolean)[0] || (App.user ? 'home' : 'welcome');
  async function route() {
    if (App.cleanup) { try { App.cleanup(); } catch (e) {} App.cleanup = null; }
    App.board = null; // js/board.js
    const tk = ++App.token, parts = location.hash.slice(1).split('/').filter(Boolean), page = pageOf();
    app.classList.remove('wide');
    if (!App.mayOpen(page)) { App.wanted = location.hash; return location.replace('#signin'); } // js/public.js
    const on = navFor([page, parts[1]]), open = App.isPublic(page);
    if (page !== 'signin' && page !== 'join') App.wanted = null;
    document.body.classList.toggle('public', open && !App.user); $('.brand').href = open && !App.user ? '#welcome' : '#home';
    closeMenus();
    $$('#pages a').forEach((a) => { if (a.hash === location.hash) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    $$('.top nav a[data-nav]').forEach((a) => { const is = a.dataset.nav === on; a.classList.toggle('on', is); if (is) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    const here = $('.links a.on'); // a place folded into More: say so on the button
    if (here?.matches('.l2,.l3') && !here.offsetParent) $('#moreBtn').setAttribute('aria-current', 'true'); else $('#moreBtn').removeAttribute('aria-current');
    window.scrollTo({ top: 0, behavior: 'instant' });
    // Learn <-> Drill on the same line only slides the side panel in; any other route fades the page in.
    const lineKey = page === 'l' ? parts.slice(0, 4).join('/') : null, soft = lineKey && lineKey === prevLine;
    prevLine = lineKey;
    app.classList.remove('enter', 'soft'); void app.offsetWidth; app.classList.add(soft ? 'soft' : 'enter');
    try {
      const view = Object.hasOwn(views, page) && views[page];
      if (!view) missing();
      else if (NEEDS[page]) {
        const at = parts.length > NEEDS[page] && locate(...parts.slice(1, 1 + NEEDS[page]));
        if (at) await view(at, tk, parts.slice(1 + NEEDS[page])); else missing();
      } else await view(parts.slice(1), tk);
    } catch (e) {
      if (e.plus !== undefined && tk === App.token) { app.classList.remove('wide'); return App.upgrade(e.plus); } // js/membership.js
      console.error(e);
      if (tk === App.token) {
        app.classList.remove('wide');
        app.innerHTML = `<div class="card notice"><h1>This page did not load</h1><p class="muted">${esc(e.message)}</p><p class="controls"><button class="btn primary" id="again">Try again</button><a class="btn" href="#home">Home</a></p></div>`;
        $('#again').onclick = route;
      }
    } finally {
      if (tk === App.token) $('.libtab.on')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'instant' });
      // later navigations: move focus into the new page and announce its title (the first load keeps the natural start so the skip link works)
      if (tk === App.token) { if (booted) { app.focus({ preventScroll: true }); say(document.title); } booted = true; }
    }
  }
  // Draws the page again after a change, then says what changed and puts the focus on its heading
  const redraw = (text) => route().then(() => { const h = $('h1', app); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } say(text); });
  const loading = () => { app.innerHTML = '<p class="muted pad loading">Loading…</p>'; };
  const title = (t) => { document.title = t ? `${t} · ${SITE}` : SITE; };

  const App = window.App = {
    P, damaged, token: 0, user: null, wanted: null, board: null, cleanup: null, session: null, // session: the lines being drilled one after another
    START, SITE, MY0, VS, DAY, PATH, PASS, passed, SHELVES, $, $$, app, esc, say, plain, isW, ic, plural, oneOf, shuffle,
    save, loadPack, loadGlossary, loadTraining, termLink, lessonOf, loadNames, loadExplorer, loadProfiles, loadEndgames, loadPlans, loadGames, loadChapter, resolveLine, byId, courseOf, sk, lk, to, locate,
    recordLine, lineStatus, courseState, markSeen, keysOf, restart, redraw, day, setLast, studiesOf, lineCount, doneIn, totalLines, gamesIn, myLines, allLines, dueLines, updateBadge, startSession,
    sound, moveSound, bottom, isPromo, askPromo, mover, toast, applyPrefs, armed,
    rich, paras, mvNo, plyOf, fmtTokens, crumbs, tabs, practiceTabs, section, sideTag, surname, gameLine, courseRow, drawCovers, loading, title, missing, route,
    BOX_DAYS, toggleKeep(k) { P.keep[k] = (P.keep[k] > 0 ? -1 : 1) * Math.max(Math.floor(Date.now() / 1000), Math.abs(P.keep[k] || 0) + 1); save(); return P.keep[k] > 0; }, // always later than the last change, or syncing could undo it
    folders: () => [...new Set(Object.values(P.box).filter((x) => x.t !== 'mark' || P.keep[x.key] > 0).map((x) => x.folder).filter(Boolean))].sort(),
    view(name, fn) { views[name] = fn; },
    // sync.js and the data page hand over merged progress here
    apply({ prefs, ...next }) {
      const shown = () => JSON.stringify([P.lines, P.quiz, P.seen, P.course, P.puz, P.keep, P.my.items, P.box]), last = JSON.stringify(P.last), before = shown(), at = pageOf();
      Object.assign(P, next);
      const same = shown() === before;
      if (same && JSON.stringify(P.last) === last) return; // nothing new: writing again would only wake the other tabs
      Store.save(P); updateBadge();
      if (same && at !== 'home') return; // only Home shows the page visited last; every page visited changes it, so two tabs would redraw each other for ever
      // redraw if another device changed something, but never interrupt a lesson, game, quiz or analysis
      if (['home', 'learn', 'openings', 'review', 'my', 'prefs', 'c', 's'].includes(at) && !location.hash.startsWith('#my/practise') && !document.activeElement?.matches('textarea,input')) route();
    },
  };

  // Runs once every page file has registered.
  async function start() {
    if (Store.needsUpgrade(P)) {
      try { Object.assign(P, await Store.upgrade(P)); save(); } catch (e) { console.error(e); } // keeps the old records; tried again next time
    }
    await App.boot?.(); // js/account.js
    updateBadge();
    window.addEventListener('hashchange', route);
    await route();
  }
  App.ready = new Promise((res) => document.addEventListener('DOMContentLoaded', () => start().then(res)));
})();
