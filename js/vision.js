// Board vision: short rounds, from single squares to positions held in the head. The questions with positions come from vision-make.js.
(function () {
  'use strict';
  const { P, $, $$, app, esc, title, save, shuffle, oneOf, sound, practiceTabs, crumbs, plain } = App;
  const { Board, FILES, name, idx, vision: V } = Chess, { EMPTY } = V;
  const rnd = () => name(Math.floor(Math.random() * 64)), isLight = (sq) => (FILES.indexOf(sq[0]) + +sq[1]) % 2 === 0;
  const DRILLS = {
    find: ['Find the square', 'A name is given. Click that square.', () => { const sq = rnd(); return { ask: `Click ${sq}.`, squares: [sq] }; }],
    name: ['Name the square', 'A square lights up. Pick its name.', () => {
      const sq = rnd(), near = new Set([sq]); // wrong answers share a letter or a number, so both must be read
      while (near.size < 4) near.add(Math.random() < 0.5 ? sq[0] + (1 + Math.floor(Math.random() * 8)) : oneOf([...FILES]) + sq[1]);
      return { ask: 'What is this square called?', mark: sq, options: shuffle([...near]), answer: sq };
    }],
    colour: ['Light or dark', 'Picture the square, without a board to help.', () => { const sq = rnd(); return { ask: `Is ${sq} a light or a dark square?`, hide: true, word: sq, mark: sq, options: ['Light', 'Dark'], answer: isLight(sq) ? 'Light' : 'Dark' }; }],
    moves: ['Where can it go?', 'Click every square a piece can move to.', V.moves, { levels: ['A piece among a few others', 'Positions from games', 'Read the pieces, see an empty board'], piece: true }],
    pawns: ['Pawn attacks', 'Click every square the pawns attack.', V.pawns, { levels: ['Two pawns', 'Pawns of both colours', 'Positions from games'], pool: true }],
    attackers: ['Who attacks it?', 'Click every piece that attacks or protects a square.', V.attackers, { levels: ['Few pieces', 'Middling positions', 'Full boards'], pool: true }],
    loose: ['Unprotected pieces', 'Click every piece that nothing protects.', V.loose, { levels: ['Few pieces', 'Middling positions', 'Full boards, pawns too'], pool: true }],
    track: ['Follow the moves', 'Play a few moves in your head, then answer about the new position.', V.track, { levels: ['Two moves', 'Four moves', 'Six moves'], pool: true, aid: 'Arrows' }],
    captures: ['Count the captures', 'Follow every capture on one square and add up the points.', V.captures, { levels: ['Two captures', 'Three captures', 'Four or more'], pool: true, aid: 'Arrows' }],
    remember: ['Remember the position', 'Look at a position, then set it up from memory.', V.remember, { levels: ['Up to 6 pieces', '7 to 9 pieces', '10 to 13 pieces'], pool: true, aid: 'List of pieces', round: 5 }],
    blind: ['Blindfold', 'Opening moves without a board. Keep the position in your head.', V.blind, { levels: ['Two moves each', 'Four moves each', 'Six moves each'], lines: true, aid: 'Empty board' }],
    rebuild: ['Rebuild a game', 'Read a short master game and play every move on the board.'],
  };
  const GROUPS = { 'Know the board': ['find', 'name', 'colour'], 'See what pieces do': ['moves', 'pawns', 'attackers', 'loose'], 'Hold it in your head': ['track', 'captures', 'remember', 'blind', 'rebuild'] };
  const PIECES = { '': 'Any piece', N: 'Knight', B: 'Bishop', R: 'Rook', Q: 'Queen', K: 'King' };
  const level = (k) => (DRILLS[k][3] ? Math.min(2, Math.max(0, P.prefs.vis?.[k] | 0)) : 0);
  // Each level has its own record, and so have rounds with the help on (+). The first level keeps the plain key.
  const keyOf = (k, l, aid) => `vision/${k}${l ? '/' + (l + 1) : ''}${aid ? '+' : ''}`;
  const mean = (a) => Math.round(a.reduce((x, y) => x + y, 0) / a.length);
  function standing(k) {
    const l = level(k), r = P.quiz[keyOf(k, l)] || P.quiz[keyOf(k, l, true)], lv = DRILLS[k][3] ? `Level ${l + 1}` : '';
    return [lv, r && (r.hist?.length ? `${mean(r.hist.slice(-3).map((x) => x[1]))}% right` : `Best ${r.best}/${r.total}`)].filter(Boolean).join('<br>');
  }

  // Positions from the site's own puzzles, and opening lines for the blindfold drill; other ones each visit
  async function material(o) {
    if (o.lines) {
      const names = await App.loadNames(), chapters = await Promise.all(shuffle([...new Map(names.filter((x) => App.mayRead(x[2])).map((x) => [x[2] + '/' + x[3], [x[2], x[3]]])).values()]).slice(0, 4).map(([c, h]) => App.loadChapter(c, h)));
      return chapters.flatMap((ch) => ch.studies.flatMap((s) => s.lines.map((_, li) => App.resolveLine(s, li)).filter((x) => x.start === App.START).map((x) => x.moves.map((m) => m.s))));
    }
    const ends = ['pawnEnding', 'rookEnding', 'queenEnding', 'zugzwang'], packs = [...ends, ...shuffle(Object.keys(PUZZLES).filter((t) => !ends.includes(t))).slice(0, 3)];
    return (await Promise.all(packs.map(App.loadPack))).flat().map(([, f, m]) => { const u = m.split(' '); return [Chess.play(f, u[0].slice(0, 2), u[0].slice(2, 4), u[0][4]), u.slice(1)]; });
  }

  async function viewVision([drill], tk) {
    if (drill && !Object.hasOwn(DRILLS, drill)) return App.missing();
    if (!drill) {
      title('Board vision');
      app.innerHTML = `<h1>Board vision</h1>${practiceTabs('#vision')}<p class="lead">Short rounds, from single squares to whole positions from memory.</p>
        ${Object.entries(GROUPS).map(([g, ks]) => `<div class="section-h"><h2>${g}</h2></div><div class="themegrid">${ks.map((k) => `<a class="themecard" href="#vision/${k}"><div><b>${DRILLS[k][0]}</b><div class="muted small">${DRILLS[k][1]}</div></div><span class="muted small" style="text-align:right;white-space:nowrap">${standing(k)}</span></a>`).join('')}</div>`).join('')}`;
      return;
    }
    if (drill === 'rebuild') return viewRebuild(tk);
    const [label, , make, o = {}] = DRILLS[drill], ROUND = o.round || 10;
    let pool = null, piece = '', aid = false, l = level(drill);
    if (o.pool || o.lines || drill === 'moves') { App.loading(); pool = await material(o); if (tk !== App.token) return; }
    let n = 0, right = 0, marks = [], q = null, answered = false, side = 'w', onKey = null, wait = null, redraw = null, done = null, byKey = false, labels = P.prefs.coords, setting = labels;
    title(label);
    const listen = (e) => { if (onKey && plain(e) && !e.target.closest('.pop,select')) onKey(e); };
    const input = (e) => { byKey = e.type === 'keydown'; };
    // The label button belongs to this drill; the switch in the settings wins when it is used.
    const showLabels = () => { Chess.show.coords = labels; if (redraw) redraw(); if ($('#lab')) $('#lab').textContent = `${labels ? 'Hide' : 'Show'} the labels`; };
    const onPrefs = () => { if (P.prefs.coords !== setting) labels = setting = P.prefs.coords; showLabels(); };
    document.addEventListener('keydown', listen); document.addEventListener('keydown', input, true); document.addEventListener('pointerdown', input, true); addEventListener('prefs', onPrefs);
    App.cleanup = () => { document.removeEventListener('keydown', listen); document.removeEventListener('keydown', input, true); document.removeEventListener('pointerdown', input, true); removeEventListener('prefs', onPrefs); clearTimeout(wait); Chess.show.coords = P.prefs.coords; };
    const top = `${crumbs([{ t: 'Board vision', h: '#vision' }, { t: label }])}<h1 class="sr">${label}</h1>`;
    const restart = () => { clearTimeout(wait); n = right = 0; ask(); };
    // The page is rebuilt for each question: keep a keyboard user on the board, and let a screen reader read the question.
    const next = () => { const board = byKey && document.activeElement === $('#bd'); ask(); (board && $('#bd') || $('#ask'))?.focus({ preventScroll: true }); };

    function ask() {
      if (n >= ROUND) return finish();
      q = make(l, pool, piece); if (!q) return App.missing('No question could be made here. Try another level.');
      marks = []; answered = false; Chess.show.coords = labels;
      const settings = [
        o.levels ? `<label class="sr" for="lv">Level</label><select class="field sm" id="lv">${o.levels.map((t, i) => `<option value="${i}"${i === l ? ' selected' : ''}>${i + 1}. ${t}</option>`).join('')}</select>` : '',
        o.piece ? `<label class="sr" for="pc">Piece</label><select class="field sm" id="pc">${Object.entries(PIECES).map(([k, t]) => `<option value="${k}"${k === piece ? ' selected' : ''}>${t}</option>`).join('')}</select>` : '',
        o.aid ? `<button class="btn sm${aid ? ' on' : ''}" id="aid" aria-pressed="${aid}">Help: ${o.aid.toLowerCase()}</button>` : '',
        drill === 'find' || drill === 'name' ? `<button class="btn sm" id="side">Play as ${side === 'w' ? 'Black' : 'White'}</button>` : '',
        drill !== 'colour' && !(q.hide && !aid) ? `<button class="btn sm" id="lab">${Chess.show.coords ? 'Hide' : 'Show'} the labels</button>` : ''].filter(Boolean).join('');
      const covered = q.hide && !aid;
      app.innerHTML = `${top}<div class="qlayout"><div><div class="boardwrap"><div id="bd"${covered ? ' style="visibility:hidden"' : ''}></div>${covered ? `<div class="facedown" id="cover">${esc((q.line || q.word).replace(/ (?=\d+\. )/g, '\n'))}</div>` : ''}</div></div><div>
        <div style="display:flex;gap:12px;align-items:center;font-size:.8rem;color:var(--muted)"><div class="bar" style="flex:1"><i style="width:${(100 * n) / ROUND}%"></i></div><span>${n + 1}/${ROUND}</span></div>
        <div class="prompt" id="ask" tabindex="-1">${q.line && !covered ? `<span class="readline">${esc(q.line)}</span> ` : ''}${esc(q.ask)}</div>${q.note ? `<p class="muted small">${esc(q.note)}</p>` : ''}
        ${q.options ? `<div class="opts two">${q.options.map((x) => `<button class="opt" data-o="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : ''}
        ${q.many ? '<div class="controls"><button class="btn primary" id="chk">Check</button></div>' : ''}${q.place ? '<div id="put"><div class="controls"><button class="btn primary" id="ready">Hide the pieces</button></div></div>' : ''}<div id="res" aria-live="polite"></div>
        ${settings ? `<div class="controls" style="margin-top:22px">${settings}</div>` : ''}</div></div>`;
      const bd = Board($('#bd'), { orientation: side, interactive: !!(q.squares || q.place) });
      $('#bd').classList.toggle('interactive', !!(q.squares || q.place));
      $('#bd').setAttribute('aria-label', q.ask);
      const draw = (extra) => (redraw = () => bd.render((!answered && q.shown) || q.fen || EMPTY, { marks, selected: q.mark, fixed: true, arrows: aid && !answered ? q.arrows : null, ...extra }))();
      draw();
      // part: how much of the question was right, from 0 to 1
      const result = (ok, text, extra, part = +ok) => {
        answered = true; right += part; n++;
        if (n === ROUND) record();
        sound(ok ? 'good' : 'wrong'); $('#bd').style.visibility = ''; $('#cover')?.remove();
        if (q.after) q.fen = q.after;
        draw({ last: q.last, ...extra });
        const stay = !ok || q.slow; // time to compare the board with the picture in your head
        $('#res').innerHTML = `<div class="msg ${ok ? 'good' : 'bad'}" style="margin-top:12px">${ok ? 'Right.' : esc(text)}${stay && q.after ? ' The board shows the position after the moves.' : ''}</div>${stay ? `<div class="controls" style="margin-top:12px"><button class="btn primary" id="nx">${n < ROUND ? 'Next' : 'See your score'}</button></div>` : ''}`;
        if (!stay) wait = setTimeout(next, 650); else { $('#nx').onclick = next; $('#nx').focus(); }
      };
      if (q.place) setUp(bd, result);
      else if (q.options) $$('.opt').forEach((b) => (b.onclick = () => { if (!answered) { b.classList.add(b.dataset.o === q.answer ? 'right' : 'wrong'); $$('.opt').forEach((x) => { if (x.dataset.o === q.answer) x.classList.add('right'); }); result(b.dataset.o === q.answer, drill === 'colour' || drill === 'name' ? `It is ${q.answer.toLowerCase()}.` : `The answer is: ${q.answer}.`); } }));
      else bd.onSquare = (sq, how) => {
        if (answered || how === 'click') return;
        if (!q.many) return result(sq === q.squares[0], `That is ${sq}. ${q.squares[0]} is marked.`, { marks: q.squares });
        if (sq !== q.mark) { marks = marks.includes(sq) ? marks.filter((x) => x !== sq) : [...marks, sq]; draw(); App.say(`${sq} ${marks.includes(sq) ? 'marked' : 'no longer marked'}.`); }
      };
      if (q.many) $('#chk').onclick = () => {
        if (answered) return;
        const missed = q.squares.filter((s) => !marks.includes(s)), extra = marks.filter((s) => !q.squares.includes(s));
        result(!missed.length && !extra.length, [missed.length && `You missed ${missed.join(', ')}.`, extra.length && `${extra.join(', ')} ${extra.length > 1 ? 'do' : 'does'} not belong.`].filter(Boolean).join(' '), { marks: q.squares });
      };
      onKey = (e) => { const b = q.options && $$('.opt')['1234'.indexOf(e.key)]; if (b) b.click(); };
      const on = (id, ev, fn) => { if ($(id)) $(id)[ev] = fn; }, back = (id) => $(id)?.focus({ preventScroll: true });
      on('#side', 'onclick', () => { side = side === 'w' ? 'b' : 'w'; clearTimeout(wait); ask(); back('#side'); });
      on('#lab', 'onclick', () => { labels = !labels; showLabels(); });
      on('#lv', 'onchange', (e) => { l = +e.target.value; P.prefs.vis = { ...P.prefs.vis, [drill]: l }; save(); restart(); back('#lv'); });
      on('#pc', 'onchange', (e) => { piece = e.target.value; restart(); back('#pc'); });
      on('#aid', 'onclick', () => { aid = !aid; restart(); back('#aid'); });
    }
    // Set a position up from memory: choose a piece, then its squares. The same piece again on a square takes it off.
    function setUp(bd, result) {
      const goal = Chess.parseFen(q.fen).b;
      $('#ready').onclick = () => {
        const b = Array(64).fill(null); let pick = 'K';
        const show = () => (redraw = () => bd.render(V.toFen(b), { fixed: true }))();
        $('#ask').textContent = 'Set it up again: choose a piece, then click its squares.'; $('#bd').setAttribute('aria-label', $('#ask').textContent);
        $('#put').innerHTML = `${aid ? `<p class="muted">${esc(q.list.replace(/([KQRBN]?)[a-h][1-8]/g, (_, p) => ({ K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight' })[p] || 'pawn'))}</p>` : ''}<div class="palette" role="group" aria-label="Pieces">${[...'KQRBNPkqrbnp'].map((p) => `<button class="btn ${p < 'a' ? 'w' : 'b'}" data-p="${p}" aria-pressed="${p === pick}" aria-label="${p < 'a' ? 'White' : 'Black'} ${{ ...PIECES, P: 'Pawn' }[p.toUpperCase()].toLowerCase()}">${App.mini(p)}</button>`).join('')}</div><div class="controls"><button class="btn primary" id="done">Check</button></div>`;
        $('.palette').onclick = (e) => { const x = e.target.closest('[data-p]'); if (!x || answered) return; pick = x.dataset.p; $$('[data-p]').forEach((y) => y.setAttribute('aria-pressed', y === x)); };
        bd.onSquare = (sq, how) => { if (answered || how === 'click') return; const i = idx(sq); b[i] = b[i] === pick ? null : pick; show(); App.say(b[i] ? `${$(`[data-p="${pick}"]`).getAttribute('aria-label')} on ${sq}.` : `${sq} is empty.`); };
        $('#done').onclick = () => {
          if (answered) return;
          const all = [...goal.keys()], total = goal.filter(Boolean).length, good = all.filter((i) => goal[i] && b[i] === goal[i]).length, off = all.filter((i) => b[i] !== goal[i]), stray = all.filter((i) => b[i] && !goal[i]).length;
          $('.palette').remove(); $('#done').remove();
          result(!off.length, `${good} of ${total} pieces right. The marked squares were different on your board.`, { marks: off.map(name) }, Math.max(0, good - stray) / total);
        };
        show(); $('[data-p="K"]').focus({ preventScroll: true });
      };
    }
    // Kept as soon as the last answer is in. hist: [time, percent] of the last ten rounds
    function record() {
      const key = keyOf(drill, l, aid), prev = P.quiz[key], pc = Math.round((100 * right) / ROUND), now = Date.now(), hist = [...(prev?.hist || []), [now, pc]].slice(-10);
      P.quiz[key] = { best: Math.max(prev?.best || 0, Math.floor(right + 1e-9)), total: ROUND, last: now, hist }; save();
      App.mark(['find', 'name'].includes(drill) ? 'notation' : 'vision', right / ROUND);
      done = { prev, pc, all: hist.map((x) => x[1]) };
    }
    function finish() {
      const { prev, pc, all } = done, before = all.slice(0, -1), usual = before.length && mean(before); onKey = redraw = null;
      const up = o.levels && l < 2 && !aid && pc >= 90;
      app.innerHTML = `${top}<div class="card" style="max-width:520px;margin:20px auto;text-align:center;padding:30px"><div class="qtype">${label}${o.levels ? `, level ${l + 1}` : ''}${aid ? ', with help' : ''}</div><div class="score">${pc}%</div>
        <p class="muted">${before.length ? `${pc > usual ? 'Better than' : pc === usual ? 'The same as' : 'Below'} your average of ${usual}% over the last ${App.plural(before.length, 'round')}. Last rounds: ${all.join(', ')}.` : prev ? `Your best so far is ${P.quiz[keyOf(drill, l, aid)].best}/${ROUND}. From now on each round is compared with your average.` : 'This is your first recorded round here. The next ones are compared with it.'}</p>${up ? `<p>You are ready for level ${l + 2}.</p>` : ''}
        <div class="controls" style="justify-content:center">${up ? `<button class="btn primary" id="up">Level ${l + 2}</button>` : ''}<button class="btn${up ? '' : ' primary'}" id="more">Another round</button><a class="btn" href="#vision">All drills</a></div></div>`;
      const go = () => { restart(); $('#ask')?.focus({ preventScroll: true }); };
      $('#more').onclick = go;
      if (up) $('#up').onclick = () => { l++; P.prefs.vis = { ...P.prefs.vis, [drill]: l }; save(); go(); };
      $(up ? '#up' : '#more').focus(); App.say(`${pc} percent right.`);
    }
    ask();
  }
  // The record of a whole short game is shown, and the student plays both sides from it.
  async function viewRebuild(tk) {
    App.loading();
    const c = App.byId('master-games'), all = (await Promise.all(COURSES[c].chapters.map((_, h) => App.loadChapter(c, h)))).flatMap((ch, h) => ch.studies.map((s, si) => ({ s, h, si, n: s.lines[0].moves.length }))).filter((x) => x.n <= 64);
    if (tk !== App.token) return;
    title('Rebuild a game');
    const { s, h, si, n } = oneOf(all), sans = s.lines[0].moves.map((m) => m.s), pairs = [], fens = [App.START];
    for (let i = 0; i < n; i += 2) pairs.push(`${i / 2 + 1}.&nbsp;${esc(sans[i])}${sans[i + 1] ? '&nbsp;' + esc(sans[i + 1]) : ''}`);
    let last = null, missed = 0, slip = false;
    const at = () => fens.length - 1, no = (i) => `${Math.floor(i / 2) + 1}${i % 2 ? '…' : '.'} ${sans[i]}`;
    app.innerHTML = `${crumbs([{ t: 'Board vision', h: '#vision' }, { t: 'Rebuild a game' }])}<h1 class="sr">Rebuild a game</h1><div class="qlayout"><div><div class="boardwrap"><div id="bd" class="interactive"></div></div></div><div>
      <div style="display:flex;gap:12px;align-items:center;font-size:.8rem;color:var(--muted)"><div class="bar" style="flex:1"><i id="rb"></i></div><span id="rc"></span></div>
      <div class="prompt">Play this game on the board, for both sides.</div><p class="record">${pairs.join(' ')} <b>${esc(s.game.r)}</b></p>
      <div class="controls"><button class="btn sm" id="back">Take back</button><button class="btn sm" id="show">Show this move</button></div><div id="res" aria-live="polite"></div></div></div>`;
    const bd = Board($('#bd'), { orientation: 'w', interactive: true });
    const draw = (extra) => {
      bd.render(fens.at(-1), { last, selected: hand.sel, dots: hand.dots, ...extra });
      $('#rb').style.width = `${(100 * at()) / n}%`; $('#rc').textContent = `${at()}/${n}`; $('#back').disabled = !at() || at() === n; $('#show').disabled = at() === n;
      $('#bd').setAttribute('aria-label', `Move ${Math.floor(at() / 2) + 1}. ${at() % 2 ? 'Black' : 'White'} to move.`);
    };
    const tell = (cls, html) => { $('#res').innerHTML = `<div class="msg ${cls}" style="margin-top:12px">${html}</div>`; };
    const step = () => {
      const r = Chess.resolveSan(fens.at(-1), sans[at()]);
      last = [name(r.from), name(r.to)]; App.moveSound(sans[at()]); fens.push(Chess.play(fens.at(-1), ...last, r.promo)); slip = false; hand.clear(); $('#res').innerHTML = ''; draw({ anim: true });
      if (at() < n) return;
      const prev = P.quiz['vision/rebuild'], right = n - missed;
      if (!prev || right / n > prev.best / prev.total) P.quiz['vision/rebuild'] = { best: right, total: n, last: Date.now() };
      save();
      tell('good', `<b>${esc(App.gameLine(s.game))}</b><br>${right} of ${n} moves right at the first try. This is the final position.<div class="controls" style="margin-top:12px"><button class="btn primary" id="more">Another game</button><a class="btn" href="${App.to('s', c, h, si)}">See it explained</a></div>`);
      $('#more').onclick = () => viewRebuild(App.token);
    };
    const wrong = () => { if (!slip) { slip = true; missed++; } };
    const hand = App.mover(bd, { fen: () => fens.at(-1), turn: () => (at() < n ? 'wb'[at() % 2] : null), draw: () => draw(), move: (a, b, promo) => {
      const r = Chess.resolveSan(fens.at(-1), sans[at()]);
      if (name(r.from) === a && name(r.to) === b && (r.promo || '').toLowerCase() === promo) return step();
      wrong(); hand.clear(); sound('wrong'); draw(); tell('bad', `That is not move ${Math.floor(at() / 2) + 1} for ${at() % 2 ? 'Black' : 'White'}. Read the record again.`);
    } });
    $('#back').onclick = () => { fens.pop(); last = null; hand.clear(); draw(); };
    $('#show').onclick = () => { wrong(); const m = no(at()); step(); if (at() < n) tell('info', `The move was ${esc(m)}`); };
    draw();
  }
  App.view('vision', viewVision);
})();
