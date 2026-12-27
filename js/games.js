// The game library (#learn/games) and guess the move (#guess/<course>/<lesson>).
// data/games.js, from tools/games.mjs: games['course/lesson'] = [period, opening, tactics, plans, structures, ending, level, goal, [[half-move, what changed]]]
(function () {
  'use strict';
  const { P, $, $$, app, esc, say, ic, plural, title, to, save, crumbs, rich, moveSound, sound, surname } = App, { Board, explain } = Chess;
  const LEVEL = ['Elementary', 'Intermediate', 'Advanced'], cap = (s) => s[0].toUpperCase() + s.slice(1);
  const all = () => COURSES.flatMap((c, ci) => c.chapters.flatMap((ch, h) => ch.studies.flatMap((s, si) => (s.game ? [{ key: `${c.id}/${s.id}`, name: s.name, g: s.game, href: to('s', ci, h, si) }] : []))));
  const who = (lib, n) => lib.alias[n] || n, family = (x) => x.split(':')[0];
  // filter name -> [label, the values of one game]
  const BY = { period: ['Period', (x, l) => [l.periods[x.t[0]]]], opening: ['Opening', (x) => [family(x.t[1])]], player: ['Player', (x, l) => [who(l, x.g.w), who(l, x.g.b)]], tactic: ['Tactics', (x) => x.t[2].map(cap)], plan: ['Plans', (x) => x.t[3].map(cap)], structure: ['Pawn structure', (x) => x.t[4].map(cap)], ending: ['Ending', (x) => (x.t[5] ? [cap(x.t[5])] : [])], level: ['Level', (x) => [LEVEL[x.t[6]]]] };
  const link = (kind, v) => `<a class="tag" href="#learn/games/${kind}/${encodeURIComponent(v)}">${esc(v)}</a>`;

  App.viewLibrary = async (head, [kind, value], tk) => {
    title('Master games'); App.loading();
    const lib = await App.loadGames(); if (tk !== App.token) return;
    const list = all().filter((x) => lib.games[x.key]).map((x) => ({ ...x, t: lib.games[x.key] })).sort((a, b) => a.g.y - b.g.y), on = {}; let words = '';
    try { value = decodeURIComponent(value || ''); } catch (e) { value = ''; }
    if (Object.hasOwn(BY, kind || '')) on[kind] = value;
    const values = Object.fromEntries(Object.entries(BY).map(([k, [, get]]) => { const n = {}; for (const x of list) for (const v of new Set(get(x, lib))) n[v] = (n[v] || 0) + 1; return [k, Object.entries(n).sort((a, b) => (k === 'period' ? lib.periods.indexOf(a[0]) - lib.periods.indexOf(b[0]) : k === 'level' ? LEVEL.indexOf(a[0]) - LEVEL.indexOf(b[0]) : a[0].localeCompare(b[0])))]; }));
    app.innerHTML = `${head}<p class="lead">${list.length} game lessons with notes. Filter by idea, opening, player or period.</p>
      <div class="gfilter"><div><label for="gq">Search</label><input class="field sm" id="gq" type="search" autocomplete="off" placeholder="Player, place, year or idea"></div>${Object.entries(BY).map(([k, [l]]) => `<div><label for="g-${k}">${l}</label><select class="field sm" id="g-${k}" data-k="${k}"><option value="">Any</option>${values[k].map(([v, n]) => `<option value="${esc(v)}"${on[k] === v ? ' selected' : ''}>${esc(v)} (${n})</option>`).join('')}</select></div>`).join('')}</div>
      <p class="muted small" id="gn" role="status"></p><div id="gnote"></div><ul class="replist" id="glist"></ul>
      <div class="section-h"><h2>As a course</h2></div><div class="index">${COURSES.filter((c) => c.kind === 'games').map(App.courseRow).join('')}</div>`;
    App.drawCovers();
    const show = () => {
      const w = words.toLowerCase().split(/\s+/).filter(Boolean), l = list.filter((x) => Object.entries(on).every(([k, v]) => !v || BY[k][1](x, lib).includes(v)) && w.every((y) => `${x.name} ${x.g.w} ${x.g.b} ${who(lib, x.g.w)} ${who(lib, x.g.b)} ${x.g.at} ${x.g.y} ${x.t[1]} ${x.t[7]}`.toLowerCase().includes(y)));
      $('#gn').textContent = l.length ? plural(l.length, 'game') : 'No game fits all of that. Set one of the filters to Any.';
      const p = lib.players[on.player]; $('#gnote').innerHTML = p ? `<p class="playernote"><b>${esc(on.player)}</b> (${esc(p[0].replace(/-$/, 'born ').replace(/^(\d+)born $/, 'born $1').replace('-', '–'))}), ${esc(p[1])}. ${esc(p[2])}</p>` : '';
      $('#glist').innerHTML = l.map((x) => { const r = P.quiz['guess/' + x.key]; return `<li class="reprow"><a href="${x.href}"><b>${esc(x.name)}</b></a><span class="muted small">${esc(surname(x.g.w))} – ${esc(surname(x.g.b))}, ${esc(x.g.y)}${r ? `, guessed ${r.best} of ${r.total}` : ''}</span><p class="small">${esc(x.t[7])}</p></li>`; }).join('');
    };
    $('.gfilter').onchange = (e) => { const k = e.target.dataset.k; if (!k) return; on[k] = e.target.value; show(); }; $('#gq').oninput = (e) => { words = e.target.value; show(); };
    show();
  };

  // On the page of a game: what it teaches, where it turned, who played
  App.gameInfo = async (key, line, ref) => {
    const lib = await App.loadGames(), t = lib.games[key], g = App.lessonOf(...ref).game; if (!t) return '';
    const names = [...new Set([who(lib, g.w), who(lib, g.b)])].filter((n) => lib.players[n]), tags = Object.entries(BY).filter(([k]) => !['player', 'period'].includes(k)).flatMap(([k, [, get]]) => get({ t, g }, lib).map((v) => link(k, v)));
    return `<section class="about two"><div>${t[7] ? `<h2>What to learn from it</h2><p>${rich(t[7])}</p>` : ''}${t[8].length ? `<h2>Where it turned</h2><ul class="turns">${t[8].map(([n, text]) => `<li><a href="${to('analysis', ...ref, 0, n)}">${App.mvNo(n - 1)} ${esc(line.moves[n - 1].s)}</a> ${rich(text)}</li>`).join('')}</ul>` : ''}</div>
      <div><p class="tags">${tags.join(' ')}</p>${names.map((n) => { const p = lib.players[n]; return `<p class="small"><b>${esc(n.split(', ').reverse().join(' '))}</b> (${esc(p[0].endsWith('-') ? 'born ' + p[0].slice(0, -1) : p[0].replace('-', '–'))}), ${esc(p[1])}. ${esc(p[2])}</p>`; }).join('')}</div></section>`;
  };

  // ------------------------------------------------------------ guess the move
  const keyOf = (f) => f.split(' ').slice(0, 4).join(' ');
  // What a careful look at the position shows, in the order of the scan taught in the lessons
  function look(f) {
    const s = explain.scan(f), l = [], few = (a, n = 5) => a.slice(0, n).map(esc).join(', ') + (a.length > n ? ' and more' : '');
    if (s.check) l.push('You are in check.');
    l.push(s.threats.length ? `They threaten ${few(s.threats)}.` : s.check ? '' : 'They have no direct threat to win material or mate.', s.checks.length ? `Checks: ${few(s.checks)}.` : 'You have no checks.', s.captures.length ? `Captures: ${few(s.captures)}.` : 'You have no captures.', s.loose.length ? `Unprotected on their side: ${few(s.loose)}.` : '');
    return l.filter(Boolean).map((x) => `<li>${x}</li>`).join('');
  }
  async function viewGuess({ c, h, s: si }, tk) {
    App.loading(); const ch = await App.loadChapter(c, h); if (tk !== App.token) return;
    const study = ch.studies[si], L = App.resolveLine(study, 0), course = COURSES[c], back = to('s', c, h, si); if (!study.game) return App.missing('That lesson is not a game.');
    const fens = [L.start, ...L.moves.map((m) => m.f)], stops = study.quizzes.filter((q) => q.type === 'MOVE_QUIZ').map((q) => [fens.findIndex((f) => keyOf(f) === keyOf(q.fen)), q]).filter(([n]) => n >= 0 && n < L.moves.length).sort((a, b) => a[0] - b[0]);
    if (!stops.length) return App.missing('That game has no moves to guess.');
    const side = L.side || fens[stops[0][0]].split(' ')[1], total = stops.length * 2, uciAt = (n) => { const r = Chess.resolveSan(fens[n], L.moves[n].s); return Chess.name(r.from) + Chess.name(r.to) + (r.promo || '').toLowerCase(); };
    let ply = 0, at = 0, got = 0, timer = 0, turn = null, next = null, engine = null, view = 0, gen = 0;
    title(study.name); app.classList.add('wide');
    app.innerHTML = `<div class="lesson">${App.frame()}
      <aside class="coach plan"><div class="coach-h">${crumbs([{ t: study.name, h: back }, { t: 'Guess the move' }])}<div class="row"><h1 id="gmName" tabindex="-1">Guess the move</h1><span class="tag" id="gmTag">${plural(stops.length, 'stop')}</span></div></div><div class="strip" id="strip"></div><div class="feed" id="feed"></div><div class="coach-f"><div class="ctl" id="ctl"></div></div></aside></div>`;
    const bd = Board($('#bd'), { orientation: side, interactive: true }); $('#bd').classList.add('interactive');
    const lastOf = (n) => { const m = L.moves[n - 1]; return m?.ft ? [Chess.name(m.ft.from), Chess.name(m.ft.to)] : null; };
    const show = (n, x = {}) => { view = n; bd.render(fens[n], { last: lastOf(n), selected: hand.sel, dots: hand.dots, ...x }); App.bars({ fens: fens.slice(0, n + 1), name: (c) => esc(study.game[c]) }); $('#bd').setAttribute('aria-label', `Guess the move. ${fens[n].split(' ')[1] === 'w' ? 'White' : 'Black'} to move.`); };
    const strip = () => { $('#strip').innerHTML = ply ? `<ol class="movelist" aria-label="Moves">${L.moves.slice(0, ply).map((m, i) => `${i % 2 ? '' : `<li class="pair"><span class="no">${i / 2 + 1}.</span>`}<button class="mv${i + 1 === view ? ' cur' : ''}" data-p="${i + 1}">${esc(m.s)}</button>${i % 2 || i === ply - 1 ? '</li>' : ''}`).join('')}</ol>` : `<span class="muted small">${esc(App.gameLine(study.game))}</span>`; $('#strip .cur')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); };
    const button = (t, fn, cls = 'primary lg') => { next = fn; $('#ctl').innerHTML = `<button class="btn ${cls}" id="nx">${t}</button>`; $('#nx').onclick = fn; };
    const hand = App.mover(bd, { fen: () => fens[view], turn: () => (turn && view === ply ? turn : null), draw: () => show(view), move: (a, b, p) => judge(a + b + (p || '')) });
    function play(upto, then) {
      const go = () => { if (tk !== App.token) return; if (ply >= upto) return then(); ply++; show(ply, { anim: true }); strip(); moveSound(L.moves[ply - 1].s); timer = setTimeout(go, 650); }, skip = () => { clearTimeout(timer); ply = upto; then(); };
      button('Skip ahead', skip, ''); if (matchMedia('(prefers-reduced-motion: reduce)').matches) skip(); else go();
    }
    function stop() {
      const q = stops[at][1]; hand.clear(); turn = fens[ply].split(' ')[1]; show(ply); strip(); $('#gmTag').textContent = `${at + 1} of ${stops.length}`;
      $('#feed').innerHTML = `<p><b>Move ${(ply >> 1) + 1}, ${turn === 'w' ? 'White' : 'Black'} to play.</b> ${rich(q.prompt)}</p><details class="look"><summary>Look at the position first</summary><ul>${look(fens[ply])}</ul></details>`;
      next = null; $('#ctl').innerHTML = '<button class="btn" id="give">Show the move</button>'; $('#give').onclick = () => judge(''); say(`Your move. ${q.prompt}`);
    }
    async function judge(u) {
      const n = ply, q = stops[at][1], f = fens[n], m = L.moves[n], real = uciAt(n), mine = ++gen; let unjudged = false; const name = (x) => Chess.toSan(f, x.slice(0, 2), x.slice(2, 4), x[4] || ''); turn = null; hand.clear();
      let points = u === real ? 2 : 0, line = u ? (u === real ? `<b>${esc(m.s)}</b> is the move of the game.` : `You chose <b>${esc(name(u))}</b>. The game went on with <b>${esc(m.s)}</b>.`) : `The game went on with <b>${esc(m.s)}</b>.`;
      show(n, { arrows: [[real.slice(0, 2), real.slice(2, 4), 'good'], ...(u && u !== real ? [[u.slice(0, 2), u.slice(2, 4), 'hint']] : [])] });
      const why = q.expl[q.answer] || q.expl['*'] || '', note = m.c && m.c !== why ? m.c : '', then = L.moves.slice(n + 1, n + 4);
      const body = (you, others) => { $('#feed').innerHTML = `<div class="msg ${points === 2 ? 'good' : points ? 'info' : 'bad'}" tabindex="-1">${line}${you}</div><dl class="prof"><div><dt>Why ${esc(m.s)}</dt><dd>${rich(why)}${note ? ` ${rich(note)}` : ''}</dd></div>${others}<div><dt>What the position offered</dt><dd><ul class="see">${look(f)}</ul></dd></div>${then.length ? `<div><dt>What happened next</dt><dd>${then.map((x, i) => `<b>${i && !((n + 1 + i) % 2) || !i ? App.mvNo(n + 1 + i) + ' ' : ''}${esc(x.s)}</b>${x.c ? ` ${rich(x.c)}` : ''}`).join(' ')}</dd></div>` : ''}</dl>`; };
      const ready = () => { got += points; if (!unjudged) App.mark('strategy', points / 2); if (!points && !unjudged) App.slip({ fen: f, want: [real, ...(q.alt || [])], you: u, kind: 'position', name: study.name, why, href: '#' + ['guess', course.id, study.id].join('/') }); at++; button(at < stops.length ? 'Play on' : 'See the end', () => { ply = n + 1; show(ply); strip(); play(at < stops.length ? stops[at][0] : L.moves.length, at < stops.length ? stop : finish); }); $('#feed .msg').focus({ preventScroll: true }); };
      if (q.alt?.some((x) => x === u)) points = 2;
      body(u && u !== real ? ' Comparing them…' : '', ''); $('#ctl').innerHTML = ''; sound(points ? 'good' : 'move');
      let you = points === 2 && u !== real ? ' Yours is just as good.' : '', others = '';
      try { // the alternatives, and the learner's move, by the engine
        engine ||= App.makeEngine(); const top = await engine.go(f, 14, 1500, 3), cpOf = async (x) => { const g = Chess.play(f, x.slice(0, 2), x.slice(2, 4), x[4]); if (!Chess.hasMoves(g)) return Chess.inCheck(g) ? 10000 : 0; return -(await engine.go(g, 13, 900, 1))[0].cp; };
        const say2 = (cp) => App.verdict(Math.abs(cp) > 9000 ? Math.sign(cp) * 1e5 : cp);
        if (u && u !== real && points < 2) { const cp = await cpOf(u), best = Math.max(top[0].cp, cp); if (cp >= best - 35) points = 2; else if (cp >= best - 90 || (cp >= 300 && best < 9000)) points = 1; you = ` Your move ${say2(cp)}.${points === 2 ? ' That is as good as anything here.' : points ? ' A sound choice, though not the strongest.' : ''}`; }
        const rest = top.filter((x) => x.uci !== real && x.uci !== u);
        if (rest.length) others = `<div><dt>Other moves, judged by the engine</dt><dd>${rest.map((x) => `<b>${esc(name(x.uci))}</b> ${say2(x.cp)}.`).join(' ')}</dd></div>`;
      } catch (e) { engine?.quit(); engine = null; if (u && u !== real && points < 2) { unjudged = true; you = ' The engine did not load, so your move could not be compared.'; } }
      if (mine !== gen || tk !== App.token) return; body(you, others); ready(); say(`${$('#feed .msg').textContent}`);
    }
    function finish() {
      const k = `guess/${course.id}/${study.id}`, prev = P.quiz[k]; P.quiz[k] = { best: Math.max(prev?.total === total ? prev.best : 0, got), total, last: Date.now() }; save(); turn = null; show(ply); strip();
      const last = [...L.moves].reverse().find((m) => m.c)?.c || ''; $('#gmTag').textContent = `${got} of ${total} points`;
      $('#feed').innerHTML = `<h2 id="gmEnd" tabindex="-1">${esc(study.game.r === '1-0' ? 'White won' : study.game.r === '0-1' ? 'Black won' : 'Draw')}</h2><p>${rich(last)}</p><p>${got} of ${total} points: two for the move of the game or one as good, one for another sound move.</p><p class="controls"><a class="btn" href="${to('l', c, h, si, 0, 'study')}">Read the notes</a><a class="btn" href="#learn/games">More games</a></p>`;
      button('Back to the game', () => { location.hash = back; }); $('#gmEnd').focus({ preventScroll: true });
    }
    $('#strip').onclick = (e) => { const b = e.target.closest('[data-p]'); if (b && +b.dataset.p <= ply) { clearTimeout(timer); hand.clear(); show(+b.dataset.p); strip(); if (turn && view !== ply && !$('#now')) { $('#ctl').insertAdjacentHTML('afterbegin', '<button class="btn" id="now">Back to your move</button>'); $('#now').onclick = () => { show(ply); strip(); $('#now').remove(); }; } } };
    const onKey = (e) => { if (e.key === 'Enter' && next && App.plain(e) && !e.target.closest('a,button,input,textarea,summary,.pop,.board')) { e.preventDefault(); next(); } }; document.addEventListener('keydown', onKey);
    App.cleanup = () => { gen++; clearTimeout(timer); engine?.quit(); document.removeEventListener('keydown', onKey); };
    show(0); strip(); $('#feed').innerHTML = `${App.paras(L.intro)}<p class="muted">The game stops at ${plural(stops.length, 'important moment')}. You play ${side === 'w' ? 'White' : 'Black'}: choose a move on the board, then compare.</p>`;
    button('Begin', () => play(stops[0][0], stop));
  }
  App.view('guess', viewGuess);
})();
