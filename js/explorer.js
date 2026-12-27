// The opening explorer (#explorer/<moves>) and the repertoire (#repertoire).
// Positions come from data/explorer.js (build.mjs): nodes[i] = [name, [[move, node, lines, course, chapter, lesson, line, half-move, other courses], ...]]
(function () {
  'use strict';
  const { P, $, $$, app, esc, say, plain, ic, plural, START, title, save, to, byId, crumbs, moveSound, toast, shuffle } = App;
  const { Board } = Chess, COLOUR = { w: 'White', b: 'Black' };
  const epd = (f) => f.split(' ').slice(0, 3).join(' '), uciOf = (f, san) => { const r = Chess.resolveSan(f, san); return Chess.name(r.from) + Chess.name(r.to) + (r.promo || '').toLowerCase(); };
  const step = (f, u) => Chess.play(f, u.slice(0, 2), u.slice(2, 4), u[4]);
  const coursesOf = (e) => (e.length > 2 ? [e[3], ...(e[8] || [])] : []);
  App.openingTabs = (on) => App.tabs('Openings', [['#openings', 'All openings'], ['#explorer', 'Explorer'], ['#repertoire', 'My repertoire']], on);

  // The first way found to every position, shortest first; and every move that leads to it
  let map = null;
  function index({ nodes }) {
    if (map) return map;
    const fens = [START], from = [null], into = nodes.map(() => []), at = new Map([[epd(START), 0]]), queue = [0];
    for (const i of queue) for (const e of nodes[i][1]) { into[e[1]].push([i, e[0]]); if (fens[e[1]] === undefined) { fens[e[1]] = step(fens[i], uciOf(fens[i], e[0])); from[e[1]] = [i, e[0]]; at.set(epd(fens[e[1]]), e[1]); queue.push(e[1]); } }
    const way = (i) => { const out = []; for (let x = from[i]; x; x = from[x[0]]) out.unshift(x[1]); return out; };
    return (map = { fens, into, at, way });
  }
  const shorter = (name, above = '') => { const f = above.split(':')[0] + ': '; return name.startsWith(f) ? name.slice(f.length) : name; }; // the family already stands above the list
  const numbered = (sans, max = 99) => App.fmtTokens(sans, max);
  const link = (sans) => { let f = START; return '#explorer/' + sans.map((s) => { const u = uciOf(f, s); f = step(f, u); return u; }).join('.'); };

  // ------------------------------------------------------------ repertoire: chosen courses and own studies
  // P.keep['rep/<course>'] = time, negative when taken out again: it is stored and synced like a saved puzzle
  const chosen = (color) => COURSES.map((c, i) => i).filter((i) => COURSES[i].kind === 'opening' && COURSES[i].color === color && P.keep['rep/' + COURSES[i].id] > 0);
  const choose = (id, on) => { const k = 'rep/' + id; P.keep[k] = (on ? 1 : -1) * Math.max(Math.floor(Date.now() / 1000), Math.abs(P.keep[k] || 0) + 1); save(); };
  const own = (color) => Object.entries(P.my.items).filter(([, st]) => st.color === color && st.lines.some((l) => l.moves.length));
  function ownMoves(color) { // position -> moves in the user's own lines
    const m = new Map();
    for (const [, st] of own(color)) for (const l of st.lines) { let f = START; for (const x of l.moves) { const k = epd(f); m.set(k, (m.get(k) || new Set()).add(x.s)); f = x.f; } }
    return m;
  }

  // ------------------------------------------------------------ explorer
  async function viewExplorer([ucis = ''], tk) {
    title('Opening explorer'); App.loading();
    const [data, profiles] = await Promise.all([App.loadExplorer(), App.loadProfiles()]);
    if (tk !== App.token) return;
    const { nodes, names } = data; let path = [{ fen: START, node: 0 }], at = 0, side = 'w';
    const nodeAt = (f) => index(data).at.get(epd(f)); // a move the site does not know can still lead back to a position it knows
    function push(from, to2, promo) {
      const p = path[at], san = Chess.toSan(p.fen, from, to2, promo), e = p.node !== undefined && nodes[p.node][1].find((x) => x[0] === san), fen = Chess.play(p.fen, from, to2, promo);
      path = [...path.slice(0, at + 1), { fen, san, uci: from + to2 + (promo || ''), last: [from, to2], edge: e || null, node: e ? e[1] : nodeAt(fen) }]; at++;
    }
    for (const u of ucis.split('.').filter(Boolean)) { if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(u) || !Chess.legalTargets(path[at].fen, u.slice(0, 2)).includes(u.slice(2, 4)) || App.isPromo(path[at].fen, u.slice(0, 2), u.slice(2, 4)) !== !!u[4]) return App.missing('Those moves cannot be played.'); push(u.slice(0, 2), u.slice(2, 4), u[4]); }
    if (location.hash.split('/')[2] === 'b') side = 'b';

    app.classList.add('wide');
    app.innerHTML = `<div class="lesson">
      ${App.frame()}
      <aside class="coach explorer">
        <div class="coach-h">${crumbs([{ t: 'Openings', h: '#openings' }, { t: 'Explorer' }])}<h1 id="xName"></h1></div>
        <div class="strip" id="strip"></div>
        <div class="feed" id="feed"></div>
        <div class="coach-f"><div class="ctl">${[['first', 'first', 'Go to start'], ['prev', 'left', 'Previous move'], ['next', 'right', 'Next move'], ['last', 'last', 'Go to end']].map(([a, i, t]) => `<button class="btn ibtn" data-a="${a}" aria-label="${t}">${ic(i)}</button>`).join('')}</div>
          <div class="opts-row"><button class="btn sm" data-a="keep"></button><a class="btn sm" id="xAn">Analyse</a></div></div>
      </aside></div>`;
    const bd = Board($('#bd'), { orientation: side, interactive: true }); $('#bd').classList.add('interactive');
    App.board = { flip() { side = side === 'w' ? 'b' : 'w'; update(); }, keys: [['← →', 'step through the moves'], ['Home End', 'first and last']] };
    const cur = () => path[at], turn = () => cur().fen.split(' ')[1], sans = () => path.slice(1, at + 1).map((x) => x.san);
    const draw = () => { bd.orientation = side; bd.render(cur().fen, { last: cur().last, selected: hand.sel, dots: hand.dots }); App.bars({ fens: path.slice(0, at + 1).map((x) => x.fen), name: (c) => COLOUR[c], sub: (c) => (c === turn() ? 'to move' : '') }); $('#bd').setAttribute('aria-label', `Explorer board. ${COLOUR[turn()]} to move.`); };
    const hand = App.mover(bd, { fen: () => cur().fen, turn, draw, move: (a, b, p) => { push(a, b, p); moveSound(cur().san); update(); }, wrongSide: () => toast(`It’s ${COLOUR[turn()]} to move`) });
    const nameOf = (i) => { const n = i !== undefined && nodes[i][0]; return n ? names[n - 1] : null; };

    let paint = 0;
    async function update() {
      const me = ++paint, p = cur(), node = p.node !== undefined ? nodes[p.node] : null; hand.clear(); draw();
      let k = at; while (k && !nameOf(path[k].node)) k--;
      const named = nameOf(path[k].node), mine = { ids: new Set([...chosen('w'), ...chosen('b')]), w: ownMoves('w'), b: ownMoves('b') };
      $('#xName').innerHTML = at && named ? `${esc(named[1])} <span class="muted small">${named[0]}</span>` : at ? 'Unnamed opening' : 'Opening explorer';
      $('#strip').innerHTML = at || path.length > 1 ? `<ol class="movelist" aria-label="Moves">${path.slice(1).map((x, i) => `${i % 2 ? '' : `<li class="pair"><span class="no">${i / 2 + 1}.</span>`}<button class="mv${i + 1 === at ? ' cur' : ''}" data-p="${i + 1}"${i + 1 === at ? ' aria-current="step"' : ''}>${esc(x.san)}</button>${i % 2 ? '</li>' : ''}`).join('')}</ol>` : '<span class="muted small">Play a move, or choose one from the list.</span>';
      $('#strip .cur')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const has = (e) => coursesOf(e).some((c) => mine.ids.has(c)) || mine.w.get(epd(p.fen))?.has(e[0]) || mine.b.get(epd(p.fen))?.has(e[0]);
      const moves = (node?.[1] || []).map((e) => { const n = nameOf(e[1]); return `<li><button class="xmove" data-san="${esc(e[0])}"><b>${esc(e[0])}</b><span>${n && n[1] !== named?.[1] ? esc(shorter(n[1], named?.[1])) : ''}${has(e) ? ' <i class="pill solid">yours</i>' : ''}</span><span class="muted small">${e[2] ? plural(e[2], 'line') : 'name only'}</span></button></li>`; });
      // the openings this position belongs to: those of the last move, or of the moves that follow
      const here = [...new Set(p.edge ? coursesOf(p.edge) : at ? (node?.[1] || []).flatMap(coursesOf) : [])], prof = here.length && here.length <= 3 ? here.map((c) => COURSES[c]).find((c) => profiles[c.id]) : null;
      let ways = [];
      if (at && node) { const m = index(data), before = epd(path[at - 1].fen), seen = new Set([sans().join(' ')]); ways = m.into[p.node].filter(([i]) => epd(m.fens[i]) !== before).map(([i, s]) => [...m.way(i), s]).filter((w) => w.length <= at + 4 && !seen.has(w.join(' ')) && seen.add(w.join(' '))).slice(0, 3); }
      $('#feed').innerHTML = `<div id="xNote"></div>${moves.length ? `<ul class="xmoves" aria-label="Moves from here">${moves.join('')}</ul>` : `<p class="muted">${!node ? 'This site has no line with this position. Go back a move, or analyse it with the engine.' : 'The lines of this site end here.'}</p>`}
        ${ways.length ? `<p class="small">Also reached by ${ways.map((w) => `<a href="${link(w)}">${esc(numbered(w))}</a>`).join(' or ')}.</p>` : ''}
        ${at && here.length ? `<p class="small">${here.length > 6 ? `Part of ${here.length} opening courses.` : `Taught in ${here.map((c) => `<a href="${to('c', c)}">${esc(COURSES[c].name)}</a>`).join(', ')}.`}</p>` : ''}
        ${prof ? `<details class="profile"><summary>Plans: ${esc(prof.name)}</summary>${App.profileHtml(profiles[prof.id])}</details>` : ''}`;
      $('#xAn').href = '#analysis' + (at ? '/moves/' + path.slice(1, at + 1).map((x) => x.uci).join('.') : '');
      const kb = $('[data-a="keep"]'); kb.textContent = `Save line for ${COLOUR[side]}`; kb.disabled = at < (side === 'w' ? 1 : 2);
      $('[data-a="first"]').disabled = $('[data-a="prev"]').disabled = !at; $('[data-a="next"]').disabled = $('[data-a="last"]').disabled = at === path.length - 1;
      history.replaceState(null, '', '#explorer' + (path.length > 1 ? '/' + path.slice(1, at + 1).map((x) => x.uci).join('.') : '') + (side === 'b' && at ? '/b' : ''));
      if (at) say(`${p.san}. ${named ? named[1] : ''}`);
      if (p.edge?.length > 2) { // the sentence that explains this move in its lesson
        const [, , , c, h, s, l, ply] = p.edge, ch = await App.loadChapter(c, h).catch(() => null);
        if (tk !== App.token || me !== paint || !ch) return;
        const m = App.resolveLine(ch.studies[s], l).moves[ply - 1];
        $('#xNote').innerHTML = `${m?.c && m.s === p.san ? `<p>${App.rich(m.c)}</p>` : ''}<p class="small"><a href="${to('l', c, h, s, l, 'study')}">Learn a line with ${esc(p.san)}</a></p>`;
      }
    }
    function keep() {
      const name = `My ${COLOUR[side]} repertoire`, line = path.slice(1, at + 1).map((x) => ({ s: x.san, f: x.fen, c: '' })), text = (l) => l.moves.map((m) => m.s).join(' ') + ' ', want = text({ moves: line });
      let [id, st] = Object.entries(P.my.items).find(([, x]) => x.name === name && x.color === side) || [];
      if (!st) { id = Date.now(); st = P.my.items[id] = { name, color: side, lines: [] }; }
      if (st.lines.some((l) => text(l).startsWith(want))) return toast('You already have this line');
      const i = st.lines.findIndex((l) => want.startsWith(text(l)) || !l.moves.length); // a longer version replaces the shorter one and keeps its notes
      if (i >= 0) st.lines[i].moves.push(...line.slice(st.lines[i].moves.length)); else st.lines.push({ intro: '', moves: line });
      st.at = Date.now(); if (!save()) return toast('Couldn’t save: this browser is blocking storage');
      toast(`Saved in ${name}`); update();
    }
    const act = (k) => { if (k === 'first') at = 0; else if (k === 'prev') at = Math.max(0, at - 1); else if (k === 'next') at = Math.min(path.length - 1, at + 1); else if (k === 'last') at = path.length - 1; else if (k === 'keep') return keep(); update(); };
    $('.coach.explorer').onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.san) { const u = uciOf(cur().fen, b.dataset.san); push(u.slice(0, 2), u.slice(2, 4), u[4] || ''); moveSound(b.dataset.san); update().then(() => {}); $('#feed .xmove')?.focus({ preventScroll: true }); $('#feed').scrollTop = 0; }
      else if (b.dataset.p) { at = +b.dataset.p; update(); } else if (b.dataset.a) act(b.dataset.a);
    };
    const onKey = (e) => { if (!plain(e) || e.target.closest('input,textarea,select,.pop')) return; const k = { ArrowLeft: 'prev', ArrowRight: 'next', Home: 'first', End: 'last' }[e.key]; if (k) { e.preventDefault(); act(k); } };
    document.addEventListener('keydown', onKey); App.cleanup = () => document.removeEventListener('keydown', onKey);
    update();
  }

  const ROWS = [['start', 'The first moves'], ['white', 'White wants'], ['black', 'Black wants'], ['develop', 'Development'], ['pawns', 'Pawn structure'], ['tactics', 'Tactics to know'], ['middle', 'The middlegame'], ['endgame', 'Endgames'], ['good', 'In its favour'], ['bad', 'Against it'], ['suits', 'Who it suits']];
  App.profileHtml = (p) => `<dl class="prof">${ROWS.filter(([k]) => p[k]).map(([k, t]) => `<div><dt>${t}</dt><dd>${App.rich(p[k])}</dd></div>`).join('')}${p.mistakes ? `<div><dt>Common mistakes</dt><dd>${p.mistakes.map(([a, b]) => `<b>${App.rich(a)}.</b> ${App.rich(b)}`).join('<br>')}</dd></div>` : ''}</dl>`;

  // ------------------------------------------------------------ the repertoire page
  // Replies the site knows and the repertoire does not answer: walk the repertoire, and look at every move of the opponent
  function gaps(color, { nodes }) {
    const ids = new Set(chosen(color)), extra = ownMoves(color), out = [], seen = new Set();
    if (!ids.size && !extra.size) return out;
    const walk = (i, f, sans) => {
      if (sans.length > 7 || seen.has(i)) return; seen.add(i);
      const mineToMove = f.split(' ')[1] === color, know = extra.get(epd(f)) || new Set(), has = (e) => know.has(e[0]) || coursesOf(e).some((c) => ids.has(c)), edges = nodes[i][1];
      const go = edges.filter(has);
      if (!mineToMove && (go.length || !sans.length)) for (const e of edges) if (!has(e) && e[2]) out.push([[...sans, e[0]], e[2]]);
      for (const e of go) walk(e[1], step(f, uciOf(f, e[0])), [...sans, e[0]]);
    };
    walk(0, START, []);
    return out.sort((a, b) => a[0].length - b[0].length || b[1] - a[1]);
  }
  const linesOf = (color) => { const ids = new Set(chosen(color)), mine = new Set(own(color).map(([id]) => +id)); return App.allLines().filter((x) => (x.c >= App.MY0 ? mine.has(x.c - App.MY0) : ids.has(x.c) && !App.lessonOf(x.c, x.h, x.s).game)); };

  async function viewRepertoire([sub], tk) {
    title('My repertoire'); App.loading();
    const data = await App.loadExplorer(); if (tk !== App.token) return;
    if (sub === 'recall') return recall(data, tk);
    const part = (color) => {
      const list = linesOf(color), due = App.dueLines(list).length, missed = list.filter((x) => P.lines[x.key]?.mist > 0).length, left = COURSES.filter((c) => c.kind === 'opening' && c.color === color && !(P.keep['rep/' + c.id] > 0)), open = gaps(color, data);
      const row = (name, href, xs, id) => { const shut = id && !App.mayRead(byId(id)), done = xs.filter((x) => P.lines[x.key]).length, next = xs.find((x) => !P.lines[x.key]); return `<li class="reprow"><a href="${href}"><b>${esc(name)}</b></a>${shut ? '<span class="pill plus">Premium</span>' : `<span class="muted small">${done} of ${plural(xs.length, 'line')} practised</span>`}${next ? `<a class="btn sm" href="${to('l', next.c, next.h, next.s, next.l, 'study')}">${done ? 'Next new line' : 'Start'}</a>` : ''}${id ? `<button class="btn sm" data-out="${id}" aria-label="Take ${esc(name)} out">Remove</button>` : ''}</li>`; };
      return `<section class="rep" data-color="${color}"><div class="section-h"><h2>You play ${COLOUR[color]}</h2></div>
        <ul class="replist">${chosen(color).map((c) => row(COURSES[c].name, to('c', c), list.filter((x) => x.c === c), COURSES[c].id)).join('')}${own(color).map(([id, st]) => row(st.name, '#my/' + id, list.filter((x) => x.c === App.MY0 + +id))).join('')}</ul>
        <p class="controls"><label class="sr" for="add-${color}">Add an opening for ${COLOUR[color]}</label><select class="field sm" id="add-${color}" data-add><option value="">Add an opening</option>${left.map((c) => `<option value="${c.id}">${esc(c.name)} (${esc(c.level)}${App.mayRead(byId(c.id)) ? '' : ', Premium'})</option>`).join('')}</select>${due ? `<button class="btn sm primary" data-go="due">Review ${plural(due, 'due line')}</button>` : ''}${missed ? `<button class="btn sm" data-go="missed">Practise ${plural(missed, 'line')} with mistakes</button>` : ''}</p>
        ${open.length ? `<p class="small">Not covered yet: ${open.slice(0, 8).map(([s]) => `<a href="${link(s)}">${esc(numbered(s))}</a>`).join(', ')}${open.length > 8 ? ` and ${open.length - 8} more` : ''}. Open one to see what the site suggests.</p>` : ''}</section>`;
    };
    const any = ['w', 'b'].some((c) => linesOf(c).length);
    app.innerHTML = `<h1>Openings</h1>${App.openingTabs('#repertoire')}<p class="lead">One opening for White, and one each against 1.e4 and 1.d4.</p>
      ${any ? '<p class="controls"><a class="btn primary" href="#repertoire/recall">Recall test</a><a class="btn" href="#explorer">Compare moves in the explorer</a></p>' : ''}${part('w')}${part('b')}`;
    $$('[data-add]').forEach((s) => (s.onchange = () => { if (s.value) { const id = s.id; choose(s.value, true); App.route().then(() => $('#' + id)?.focus({ preventScroll: true })); } }));
    $$('[data-out]').forEach((b) => (b.onclick = () => { choose(b.dataset.out, false); App.route().then(() => say('Taken out. Your progress in the course is kept.')); }));
    $$('[data-go]').forEach((b) => (b.onclick = () => { const c = b.closest('.rep').dataset.color, list = linesOf(c); App.startSession(b.dataset.go === 'due' ? App.dueLines(list) : list.filter((x) => P.lines[x.key]?.mist > 0), `${COLOUR[c]} repertoire`, '#repertoire'); }));
  }

  // Ten positions from the repertoire: play the move you have learned
  async function recall({ nodes }, tk) {
    const all = [...linesOf('w'), ...linesOf('b')].filter((x) => App.mayRead(x.c)), known = all.filter((x) => P.lines[x.key] || P.seen[x.key]), pool = known.length >= 5 ? known : all;
    if (!pool.length) return App.missing('Add an opening to your repertoire first.');
    const make = async () => {
      const out = [], used = new Set();
      for (const x of shuffle(pool)) {
        if (out.length === 10) break;
        const st = (await App.loadChapter(x.c, x.h)).studies[x.s], L = App.resolveLine(st, x.l), side = x.c >= App.MY0 ? P.my.items[x.c - App.MY0].color : COURSES[x.c].color;
        const spots = L.moves.map((m, i) => i).filter((i) => i >= 3 && (i ? L.moves[i - 1].f : L.start).split(' ')[1] === side && !used.has(epd(L.moves[i - 1].f))); if (!spots.length) continue;
        const i = spots[Math.floor(Math.random() * spots.length)], fen = L.moves[i - 1].f, sans = L.moves.slice(0, i).map((m) => m.s); used.add(epd(fen));
        let n = 0; if (L.start !== START) n = undefined; for (const s of sans) n = n === undefined ? n : nodes[n][1].find((e) => e[0] === s)?.[1];
        const alt = (n === undefined ? [] : nodes[n][1]).filter((e) => e[0] !== L.moves[i].s && coursesOf(e).some((c) => COURSES[c].color === side)).map((e) => uciOf(fen, e[0]));
        out.push({ side, area: 'opening', at: x.c < App.MY0 ? [x.c, x.h, x.s] : undefined, q: { type: 'MOVE_QUIZ', fen, prompt: `${numbered(sans)}. What do you play?`, answerText: L.moves[i].s, expl: { '*': L.moves[i].c || '' }, alt }, from: { topic: x.c >= App.MY0 ? st.name || 'My lines' : COURSES[x.c].name, name: st.name || x.name, href: to('l', x.c, x.h, x.s, x.l, 'study') } });
      }
      return out;
    };
    const items = await make(); if (tk !== App.token) return;
    if (!items.length) return App.missing('Your lines are too short for a test. Add a few more moves.');
    App.runTest({ heading: 'Recall test', path: [{ t: 'My repertoire', h: '#repertoire' }, { t: 'Recall test' }], items, back: '#repertoire', backLabel: 'My repertoire', key: 'test/recall', test: true, again: make });
  }
  App.view('explorer', viewExplorer); App.view('repertoire', viewRepertoire);
})();
