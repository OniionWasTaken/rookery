// Puzzles by theme, mixed, and one for today (Lichess puzzle database, CC0).
(function () {
  'use strict';
  const { P, $, app, esc, say, ic, VS, DAY, title, save, oneOf, shuffle, byId, to, crumbs, sound, moveSound, plural } = App;
  const { Board } = Chess;

  // ------------------------------------------------------------ puzzles (Lichess puzzle database, CC0)
  // theme -> [label, group, lesson course that teaches it]
  const PZ = {
    mateIn1: ['Mate in 1', 'Checkmate', 'checkmate-patterns'], mateIn2: ['Mate in 2', 'Checkmate', 'checkmate-patterns'], mateIn3: ['Mate in 3', 'Checkmate', 'checkmate-patterns'], backRank: ['Back-rank mate', 'Checkmate', 'checkmate-patterns'], smothered: ['Smothered mate', 'Checkmate', 'checkmate-patterns'], mates: ['Named mating patterns', 'Checkmate', 'checkmate-patterns'],
    hanging: ['Hanging pieces', 'Core tactics', 'tactics-core'], fork: ['Forks', 'Core tactics', 'tactics-core'], pawnFork: ['Pawn forks', 'Core tactics', 'tactics-core'], pin: ['Pins', 'Core tactics', 'tactics-core'], skewer: ['Skewers', 'Core tactics', 'tactics-core'], discovered: ['Discovered attacks', 'Core tactics', 'tactics-core'], doubleCheck: ['Double check', 'Core tactics', 'tactics-core'], trapped: ['Trapped pieces', 'Core tactics', 'tactics-core'], f2f7: ['Attacking f2 and f7', 'Core tactics', 'checkmate-patterns'],
    defender: ['Removing the defender', 'Combinations', 'tactics-advanced'], deflection: ['Deflection', 'Combinations', 'tactics-advanced'], overloading: ['Overloading', 'Combinations', 'tactics-advanced'], attraction: ['Decoy', 'Combinations', 'tactics-advanced'], intermezzo: ['Zwischenzug', 'Combinations', 'tactics-advanced'], clearance: ['Clearance', 'Combinations', 'tactics-advanced'], interference: ['Interference', 'Combinations', 'tactics-advanced'], xray: ['X-ray attacks', 'Combinations', 'tactics-advanced'], sacrifice: ['Sacrifices', 'Combinations', 'tactics-advanced'], quiet: ['Quiet moves', 'Combinations', 'tactics-advanced'], desperado: ['Desperado', 'Combinations', 'tactics-core'],
    exposedKing: ['Exposed king', 'Attack and defence', 'checkmate-patterns'], defence: ['Defensive moves', 'Attack and defence', 'tactics-core'], equality: ['Saving a lost game', 'Attack and defence', 'tactics-core'], opening: ['Tactics from the opening', 'Attack and defence', 'tactics-core'],
    pawnEnding: ['Pawn endings', 'Endgames', 'endgames-essential'], promotion: ['Promotion', 'Endgames', 'endgames-essential'], underpromotion: ['Underpromotion', 'Endgames', 'endgames-essential'], zugzwang: ['Zugzwang', 'Endgames', 'endgames-essential'], rookEnding: ['Rook endings', 'Endgames', 'endgames-pieces'], bishopEnding: ['Bishop endings', 'Endgames', 'endgames-pieces'], knightEnding: ['Knight endings', 'Endgames', 'endgames-pieces'], queenEnding: ['Queen endings', 'Endgames', 'endgames-pieces'],
  };
  // The first hint: what to look for, without naming a square
  const HINT = {
    mateIn1: 'Look at every check. One of them leaves the king no square, no block and no capture.', mateIn2: 'Look at the checks first. After each one, count the squares the king has left.', mateIn3: 'Keep the king busy. Look for a check that takes squares away, even if it costs a piece.', backRank: 'The king is shut in by its own pawns. Who guards the back rank?', smothered: 'The king is surrounded by its own pieces. Which piece can check over them?', mates: 'Two of your pieces work together. Which squares around the king does each one cover?',
    hanging: 'Count attackers and defenders. Something is protected too few times.', fork: 'Find a square from which one piece attacks two targets.', pin: 'Look along the lines. A piece that shields something bigger cannot move freely.', skewer: 'Look for two pieces on one line, the more valuable one in front.', discovered: 'One of your pieces stands in the way of another. Where can it go with a threat of its own?', doubleCheck: 'Aim for a check from two pieces at once. You may need a preparing move first.', trapped: 'One of their pieces has few squares left. Which one?', f2f7: 'Look at f2 or f7, the square beside the king’s starting place. Which of your pieces can reach it?',
    pawnFork: 'Look at your pawns. Which pawn move attacks two pieces at once?', overloading: 'Find a piece that guards two things. What happens when it has to do one of the jobs?', desperado: 'One of your pieces is about to be taken. What can it take first?',
    defender: 'Which piece holds their position together? Take it or trade it.', deflection: 'One defender has an important job. Force it to leave.', attraction: 'Where would you like their king or queen to stand? Force it to go there.', intermezzo: 'Do not take back at once. Is there a stronger threat to play first?', clearance: 'One of your own pieces is in the way of your idea. Move it with a threat.', interference: 'Put a piece between their defender and what it defends.', xray: 'Look through a piece: what stands behind it on the same line?', sacrifice: 'Look at captures and checks that give something up. What opens afterwards?', quiet: 'Somewhere in this line the strongest move is neither a check nor a capture. What would you threaten if you could move twice?',
    exposedKing: 'Their king has little cover. Which checks bring another piece in?', defence: 'First ask what they threaten. Then look for a move that stops it and keeps your pieces.', equality: 'You are in trouble. Look for perpetual check, stalemate or a way to trade the last pawns.', opening: 'Pieces are still at home. Look for one that is loose, and for the king in the centre.',
    pawnEnding: 'Count moves to promotion for both sides, then look at the kings.', promotion: 'Which pawn can reach the end, and what stops it?', underpromotion: 'A queen is not always best. What would another piece do on that square?', zugzwang: 'Find a waiting move. Every move they have left makes things worse.', rookEnding: 'Active rook or passed pawn: which counts more here? Look at checks from the side and from behind.', bishopEnding: 'Which squares can the bishop cover, and which can it never reach?', knightEnding: 'The knight is slow. Look for a fork, or a pawn it cannot catch.', queenEnding: 'Look at checks first, then at a trade of queens.',
  };
  const PZL = { '': ['Follows your results', 0, 9999], any: ['Any difficulty', 0, 9999], easy: ['Easier, up to 1300', 0, 1300], mid: ['Medium, 1300 to 1800', 1300, 1800], hard: ['Harder, over 1800', 1800, 9999] };
  // One theme a day: 11 shares no factor with the 38 themes, so all of them come round before any repeats. tools/smoke.js checks it.
  async function dailyPuzzle(d = Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / DAY)) {
    const themes = Object.keys(PZ).filter((t) => PUZZLES[t]), t = themes[(d * 11) % themes.length], l = await App.loadPack(t);
    return [l[Math.floor(d / themes.length) % l.length], t];
  }
  // What the learner has done with the puzzles the site has now: of all themes, or of one
  function puzzleState(only) {
    const n = { every: 0, ever: 0, all: 0, solved: 0, missed: 0, kept: 0 };
    for (const [t, ids] of Object.entries(PUZZLE_IDS)) if (!only || t === only) for (let i = 0; i < ids.length; i += 5) {
      n.every++; if (P.puz[ids.slice(i, i + 5)] > 0) n.ever++; if (i >= 5 * App.puzzleCount(t)) continue; // the harder ones come last and need Premium
      const id = ids.slice(i, i + 5), v = P.puz[id];
      n.all++; if (v > 0) n.solved++; else if (v < 0) n.missed++;
      if (P.keep[id] > 0) n.kept++;
    }
    return n;
  }
  Object.assign(App, { PUZZLE_LEVELS: PZL, PUZZLE_THEMES: PZ, dailyPuzzle, puzzleState });
  // P.puz[id] = time in seconds, negative when the last try failed
  function viewPuzzles() {
    title('Puzzles');
    const groups = [...new Set(Object.values(PZ).map((x) => x[1]))];
    const { all, solved, missed, kept } = App.puzzleState(), each = Object.keys(PZ).filter((t) => PUZZLES[t]).map((t) => [t, App.puzzleState(t)]), by = Object.fromEntries(each);
    const weak = App.weak().filter((x) => PZ[x.k]).slice(0, 3);
    app.innerHTML = `${App.practiceTabs('#puzzles')}<h1>Puzzles</h1>
      <p class="lead">Positions from real games, sorted by idea. ${solved || missed ? `You have solved ${solved} of ${all}${missed ? `, and ${missed} you missed will come back first` : ''}.` : 'Any you miss come back first.'}</p>
      <p class="controls"><a class="btn primary" href="#puzzles/mixed">Mixed puzzles</a><a class="btn" href="#puzzles/daily">Today’s puzzle</a>${missed ? `<a class="btn" href="#puzzles/missed">Missed: ${missed}</a>` : ''}${kept ? `<a class="btn" href="#puzzles/saved">Saved: ${kept}</a>` : ''}
        <label class="sr" for="pzl">Difficulty</label><select class="field sm" id="pzl" style="flex:none">${Object.entries(PZL).map(([k, [l]]) => `<option value="${k}"${k === (P.prefs.pzl || '') ? ' selected' : ''}${k === 'hard' && !App.premium() ? ' disabled' : ''}>${l}${k === 'hard' && !App.premium() ? ' (Premium)' : ''}</option>`).join('')}</select></p>${weak.length ? `
      <p>Needs work: ${weak.map((x) => `<a href="${x.go}">${x.label}</a>`).join(', ')}. <a href="#my/progress">See why</a></p>` : ''}
      ${App.trainingList()}
      ${groups.map((g) => `<div class="section-h"><h2>${g}</h2></div><div class="themegrid">${Object.entries(PZ).filter(([t, x]) => x[1] === g && PUZZLES[t]).map(([t, x]) => `<a class="themecard" href="#puzzles/${t}"><b>${x[0]}</b><span class="muted small">${by[t].solved ? `${by[t].solved} of ` : ''}${App.puzzleCount(t)}</span></a>`).join('')}</div>`).join('')}
      <p class="muted small" style="margin-top:24px">Puzzles from the <a href="https://database.lichess.org/#puzzles">Lichess puzzle database</a>, released under CC0. Every answer was checked with Stockfish; puzzles it did not agree with are left out.</p>`;
    $('#pzl').onchange = (e) => { P.prefs.pzl = e.target.value; save(); };
  }

  // What an evaluation means for the solver: about a move, or (pos) about a position. win, draw and loss are exact, from the tablebase.
  const SAYS = { win: ['wins with best play', 'is won with best play'], draw: ['leads to a draw with best play', 'is a draw with best play'], loss: ['loses with best play', 'is lost with best play'] };
  // The engine's reply to a move just made. cp: how the mover stands after it, in centipawns
  App.answer = async (engine, after) => {
    if (!Chess.hasMoves(after)) return Chess.inCheck(after) ? { cp: 1e4, text: 'It is checkmate.' } : { cp: 0, text: 'It is stalemate, so the game is drawn.' };
    const [best] = await engine.go(after, 13, 1500, 1), u = best.uci, cp = -best.cp, got = Chess.explain.tally(after, [u]), lost = [...got.w, ...got.b][0];
    return { cp, text: `They answer <b>${esc(Chess.toSan(after, u.slice(0, 2), u.slice(2, 4), u[4]))}</b>${lost ? ` and take your ${lost}` : ''}. Your move ${verdict(Math.abs(cp) > 9000 ? Math.sign(cp) * 1e5 : cp)}.` };
  };
  function verdict(cp, pos = 0) {
    if (SAYS[cp]) return SAYS[cp][pos];
    if (Math.abs(cp) >= 9e4) return cp > 0 ? 'wins: there is a forced mate' : 'loses to a forced mate';
    const word = cp >= 300 ? ['wins', 'is winning'] : cp >= 100 ? ['is better for you', 'is better for you'] : cp > -100 ? ['keeps things about level', 'is about level'] : cp > -300 ? ['leaves you worse', 'is worse for you'] : ['loses', 'is lost'];
    return `${word[pos]} (${cp > 0 ? '+' : cp < 0 ? '−' : ''}${Math.abs(cp / 100).toFixed(1)})`;
  }
  const sets = { mixed: 'Mixed puzzles', daily: 'Today’s puzzle', missed: 'Missed puzzles', saved: 'Saved puzzles' };

  // `stage` (site/js/train.js) turns the same page into a round of training: { key, name, round, hide: the theme is not told, hints, pick, intro, help, ask }.
  // Its items may carry extra: { still: no opening move is shown, free: not a puzzle to remember, quiet: [[move, cp]...] when nothing wins, line: a line to judge }
  async function viewPuzzle(which, tk, stage, only) { // only: one saved puzzle, or a collection of them
    const themes = Object.keys(PZ).filter((t) => PUZZLES[t]), open = stage ? stage.hide : Object.hasOwn(sets, which), setName = stage?.name || sets[which];
    if (!stage && !open && !themes.includes(which)) return App.missing('There is no such set of puzzles.');
    App.loading();
    const [, lo, hi] = PZL[Object.hasOwn(PZL, P.prefs.pzl || '') && (P.prefs.pzl !== 'hard' || App.premium()) ? P.prefs.pzl || '' : ''], skip = new Set(), past = [], ahead = [], won = new Set(), marked = new Set(), aided = new Set(), lost = new Set(); // past: shown, this one last; ahead: stepped back from; won: counted in the row; marked: judged; aided: a hint was used; lost: missed on this visit, so solving it again now does not count
    let inRow = 0, timer = null, engine = null, shown = 0, count = 0, score = 0;
    App.cleanup = () => { clearTimeout(timer); engine?.quit(); engine = null; };
    let list = null; // missed or saved: [puzzle, theme]
    if (which === 'missed' || which === 'saved') {
      const on = which === 'missed' ? (id) => P.puz[id] < 0 : (id) => P.keep[id] > 0 && (!only || id === only || App.folderOf(id) === only);
      list = (await Promise.all(themes.map(async (t) => (await App.loadPack(t)).filter((p) => on(p[0])).map((p) => [p, t])))).flat();
      if (tk !== App.token) return;
    }
    async function pick() {
      if (stage) return stage.pick(skip);
      if (list) return list.find(([p]) => !skip.has(p[0]));
      if (which === 'daily') return dailyPuzzle();
      for (const t of which === 'mixed' ? shuffle(themes) : [which]) {
        const all = (await App.loadPack(t)).filter((p) => p[3] >= lo && p[3] < hi && !skip.has(p[0]));
        const missed = all.filter((p) => P.puz[p[0]] < 0), fresh = all.filter((p) => !P.puz[p[0]]), rested = missed.find((p) => -P.puz[p[0]] * 1000 < Date.now() - DAY / 6); // not again within four hours
        // a little below the learner's level, so that about two in three can be solved
        const goal = App.puzzleLevel(t) - 100, near = (l) => oneOf([...l].sort((a, b) => Math.abs(a[3] - goal) - Math.abs(b[3] - goal)).slice(0, 4));
        const p = rested || (!P.prefs.pzl ? near(fresh) : which === 'mixed' ? oneOf(fresh) : fresh[0]) || missed[0] || oneOf(all);
        if (p) return [p, t];
      }
      return null;
    }
    let busy = false; // a second click while the next one loads would skip it
    async function next() { if (busy) return; busy = true; try { await advance(); } finally { busy = false; } }
    async function advance() {
      clearTimeout(timer);
      if (stage && count === stage.round) return stage.result(score);
      const got = ahead.pop() || (await pick());
      if (tk !== App.token) return;
      if (!got) { app.classList.remove('wide'); app.innerHTML = `<div class="card" style="max-width:520px;margin:30px auto"><h2>${past.length ? 'That’s all of them' : 'Nothing here'}</h2><p class="muted">${list ? (past.length ? 'You have been through the whole list.' : which === 'missed' ? 'You have no missed puzzles.' : 'You have not saved a puzzle yet. Use Save under any puzzle.') : past.length ? 'You have been through every puzzle here at this difficulty.' : 'This theme has no puzzles at this difficulty. Choose another difficulty or theme.'}</p><a class="btn primary" href="#puzzles">Choose another theme</a></div>`; return; }
      past.push(got); count++; show(...got);
    }
    // The page was replaced under the reader: put the focus on the new puzzle and say so
    const land = () => { const h = $('#pzTitle'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); say(`Puzzle. ${h.textContent}.`); } };
    function show(row, theme, extra = {}) {
      const [id, fen0, moves, rating, end, other, otherCp, good = []] = row;
      skip.add(id);
      const turn = ++shown;
      const { still, free, quiet, line } = extra, bare = quiet || line; // bare: the position is already the solver's, with no move before it
      const uci = bare ? ['', ...moves.split(' ').filter(Boolean)] : moves.split(' '), start = bare ? fen0 : Chess.play(fen0, uci[0].slice(0, 2), uci[0].slice(2, 4), uci[0][4]);
      const white = start.split(' ')[1] === 'w', me = white ? 'w' : 'b', ask = stage?.ask?.(row, theme, extra), minutes = Math.ceil((uci.length / 4) * (rating > 1800 ? 2 : rating > 1300 ? 1.5 : 1));
      let fen = still ? start : fen0, at = still ? 1 : 0, asked = !ask, last = null, over = false, failed = false, helped = aided.has(id), hint = 0, note = '', wrong = null, seq = 0, mated = false, playing = false; // playing: the solution is being shown
      const [label, , lesson] = PZ[theme] || [''], place = stage || open ? setName : label;
      title(place);
      app.classList.add('wide');
      app.innerHTML = `<div class="lesson">${App.frame()}
        <aside class="coach puzzle"><div class="coach-h">${crumbs([{ t: 'Puzzles', h: '#puzzles' }, { t: place }])}<div class="row"><h1 id="pzTitle"></h1>${stage ? `<span class="tag">${count} of ${stage.round}</span>` : inRow > 1 ? `<span class="tag">${inRow} in a row</span>` : ''}</div></div>
        <div class="feed" id="feed" role="status"></div><div class="coach-f"><div class="ctl" id="ctl"></div>
        <div class="opts-row" id="more">${stage ? '' : `<button class="btn sm" data-a="prev"${past.length > 1 ? '' : ' disabled'}>Previous</button><button class="btn sm" data-a="again">Start over</button>`}<button class="btn sm" data-a="keep"${free || ask ? ' hidden' : ''}></button>${App.reportButton('btn sm')}</div></div></aside></div>`;
      const bd = Board($('#bd'), { orientation: App.bottom(me), interactive: true });
      $('#bd').classList.add('interactive');
      const myTurn = () => !over && asked && !playing && at > 0 && fen.split(' ')[1] === me;
      const trail = [fen]; // every position so far, for the captured pieces
      const keepLabel = () => { const on = P.keep[id] > 0, b = $('[data-a="keep"]'); b.textContent = on ? 'Saved' : 'Save'; b.setAttribute('aria-pressed', on); b.classList.toggle('on', on); };
      keepLabel();
      function draw(anim) {
        const u = uci[at] || '';
        bd.render(fen, { last, selected: hand.sel, dots: hand.dots, wrong, anim, hint: hint > 1 && myTurn() ? u.slice(0, 2) : null, arrows: hint > 2 && myTurn() ? [[u.slice(0, 2), u.slice(2, 4), 'hint']] : null });
        App.bars({ fens: trail, name: (c) => (c === me ? 'You' : 'Opponent') });
        $('#bd').setAttribute('aria-label', `Puzzle. ${white ? 'White' : 'Black'} to play.`);
      }
      // The solution move by move, then what it comes to
      function solution() {
        const { move, reply, tally, pieces } = Chess.explain, out = [];
        let f = start;
        const name = (u) => esc(Chess.toSan(start, u.slice(0, 2), u.slice(2, 4), u[4]));
        const calm = quiet && !Chess.explain.scan(start).threats.length && !quiet.some(([u]) => /[x+]/.test(name(u)));
        if (quiet) return `<p>No move wins here. ${quiet.map(([u]) => `<b>${name(u)}</b>`).join(', ')} are about equally good, and the best of them ${verdict(quiet[0][1])}.</p>${calm ? '<p class="muted">In a position like this, improve a piece instead of forcing matters.</p>' : ''}`;
        for (let i = 1; i < uci.length; i++) { const u = uci[i]; out.push(i % 2 ? `<p>${App.rich(move(f, u))}</p>` : `<p class="muted">${esc(reply(f, u))}</p>`); f = Chess.play(f, u.slice(0, 2), u.slice(2, 4), u[4]); }
        if (Math.abs(end) !== 1e5) {
          const got = tally(start, uci.slice(1)), [mine, theirs] = white ? [got.w, got.b] : [got.b, got.w];
          out.push(`<p>${mine.length || theirs.length ? `In these moves you take ${mine.length ? pieces(mine) : 'nothing'}${theirs.length ? ` and they take ${pieces(theirs)}` : ''}. ` : ''}The final position ${verdict(end, 1)}.</p>`);
        }
        if (other) out.push(`<p class="muted">The next best first move, ${name(other)}, ${verdict(otherCp)}.</p>`);
        return out.join('');
      }
      function side() {
        $('#pzTitle').textContent = over ? (failed ? 'Solution' : 'Solved') : `${white ? 'White' : 'Black'} to move`;
        const lessons = free ? [] : (window.THEME_LESSONS[theme] || []).slice().sort((x, y) => y.startsWith(lesson + '/') - x.startsWith(lesson + '/')).slice(0, 2).map((x) => { const [c, s] = x.split('/'); return `<a class="btn sm" href="#s/${x}">${esc(COURSES[byId(c)].chapters.flatMap((h) => h.studies).find((y) => y.id === s).name)}</a>`; });
        $('#feed').innerHTML = (note ? `<div class="note ${over && !failed ? 'good' : failed ? 'bad' : 'info'}">${note}</div>` : `<p>${stage?.intro ? stage.intro(uci.length >> 1) : open ? 'Find the best move.' : `Find the best move. The idea: ${label.toLowerCase()}.`} ${ask ? '' : `Give yourself up to ${plural(minutes, 'minute')}.`}</p>`)
          + (!asked && at ? `<p>${ask.text}</p><div class="opts two">${ask.options.map(([k, t]) => `<button class="opt" data-o="${k}">${esc(t)}</button>`).join('')}</div>` : '')
          + (stage?.help && myTurn() ? stage.help(fen) : '')
          + (over && free ? solution() : over ? `${mated ? '' : solution()}<p class="muted small">${label}, rated ${rating}.${id[0] === '-' ? '' : ` <a href="https://lichess.org/training/${id}" target="_blank" rel="noopener">See it on Lichess</a>`}</p><p class="controls">${lessons.join('') || `<a class="btn sm" href="${to('c', byId(lesson))}">Learn this pattern</a>`}</p>` : '');
        const had = $('#ctl').contains(document.activeElement) && document.activeElement.dataset.a;
        $('#ctl').innerHTML = over ? (which === 'daily' ? '<a class="btn primary lg" style="flex:1" href="#puzzles/mixed">More puzzles</a>' : `<button class="btn primary lg" style="flex:1" data-a="next">${stage ? (count === stage.round ? 'See your score' : 'Next') : 'Next puzzle'}</button>`)
          : !asked || line ? '' : `${(stage && !stage.hints) || P.prefs.hints === 'off' ? '' : `<button class="btn" data-a="hint"${hint > 2 || playing ? ' disabled' : ''}>${ic('hint')} Hint</button>`}<button class="btn" data-a="show"${playing ? ' disabled' : ''}>Show solution</button>`;
        if (had) ($(`#ctl [data-a="${had}"]:enabled`) || $('#ctl button:enabled'))?.focus(); // the buttons were just rebuilt
      }
      function play(u) { const a = u.slice(0, 2), b = u.slice(2, 4), san = Chess.toSan(fen, a, b, u[4]); fen = Chess.play(fen, a, b, u[4]); trail.push(fen); last = [a, b]; at++; seq++; hand.clear(); hint = 0; moveSound(san); draw(true); return san; }
      const mark = (score) => { if (marked.has(id)) return; marked.add(id); App.mark(theme, score, rating); if (stage) App.mark('calc', score); };
      function fail(u) { if (failed) return; failed = true; inRow = 0; if (free) return; mark(0); lost.add(id); P.puz[id] = -Math.floor(Date.now() / 1000); save(); log(u); }
      const log = (u) => { const w = uci[at]; if (w) App.slip({ fen, want: [w, ...good.filter((g) => g.startsWith(at + ':')).map((g) => g.split(':')[1])], you: u, kind: PZ[theme]?.[1] === 'Endgames' ? 'endgame' : 'tactic', name: `${label || 'Puzzle'}, puzzle ${id}`, why: Chess.explain.move(fen, w), href: '#puzzles/' + theme, by: 'puzzle' }); };
      function finish() {
        over = true;
        if (!failed) { score++; if (!free) mark(helped ? 0.5 : 1); if (!free && !lost.has(id)) { P.puz[id] = Math.floor(Date.now() / 1000); App.puzzleSolved(id); } if (!won.has(id)) { won.add(id); inRow++; } save(); sound('good'); note = ask ? `Correct. ${ask.after || ''}` : 'Correct.'; } else note = free ? ask.wrong : 'This is how it goes. The puzzle will come back later.';
        say(failed ? 'Solution shown.' : 'Solved.'); side(); const b = $('#ctl .btn'); if (b) b.focus();
      }
      function reply() { timer = setTimeout(() => { say(`They answer ${play(uci[at])}.`); if (at >= uci.length) finish(); else if (stage?.help) side(); }, 450); }
      // Why a move fails. Mate and stalemate come from the rules; the rest is the engine's answer to it, or nothing if it cannot be loaded.
      async function why(after, san) {
        const mine = ++seq, tell = (t) => { if (mine !== seq || turn !== shown || over || tk !== App.token || !$('#feed')) return; note = `<b>${esc(san)}</b> is not the answer. ${t}`; side(); };
        if (!Chess.hasMoves(after)) return tell('It is stalemate, so the game is drawn.');
        const mate = Chess.explain.mateInOne(after);
        if (mate) return tell(`It allows <b>${esc(mate)}</b>, which is mate.`);
        tell('Checking why…');
        try {
          engine ||= App.makeEngine();
          const got = await App.answer(engine, after);
          tell(`${got.text}${got.cp >= 100 ? ' There is something stronger.' : ''}`);
        } catch (e) { engine?.quit(); engine = null; tell('Look for a more forcing move and try again.'); }
      }
      function attempt(a, b, promo) {
        const u = a + b + promo, after = Chess.play(fen, a, b, promo || null);
        const mate = Chess.inCheck(after) && !Chess.hasMoves(after); // any mate is a right answer
        if (u === uci[at] || mate) {
          mated = mate && u !== uci[at];
          const san = play(u);
          note = `<b>${esc(san)}</b> is right.`;
          if (mate || at >= uci.length) return finish();
          note += ' Keep going.'; side(); reply();
          return;
        }
        const san = Chess.toSan(fen, a, b, promo);
        hand.clear();
        if (good.includes(`${at}:${u}`)) { seq++; note = `<b>${esc(san)}</b> is about as good, but the puzzle goes on with another move. This does not count as a mistake. Try once more.`; say(note.replace(/<[^>]+>/g, '')); draw(); side(); return; }
        fail(u); wrong = b; sound('wrong'); say('Not that one.'); why(after, san);
        const el = $('#bd'); el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
        draw(); timer = setTimeout(() => { wrong = null; draw(); }, 600);
      }
      // The question a stage puts before the board is free
      function answer(k) {
        if (asked || over) return;
        const ok = k === ask.right; asked = true; seq++; $('[data-a="keep"]').hidden = !!free; // shown before the answer, it would tell real puzzles from the rest
        if (!ok) { fail(); sound('wrong'); }
        if (quiet) return finish();
        note = ok ? `Correct. ${ask.next || ask.after || ''}` : ask.wrong; say(note);
        if (line) { playing = true; side(); timer = setTimeout(solve, 700); } else { side(); land(); }
      }
      function solve() { if (at >= uci.length) return finish(); play(uci[at]); timer = setTimeout(solve, 700); }
      $('#feed').onclick = (e) => { const o = e.target.closest('[data-o]'); if (o) answer(o.dataset.o); };
      const hand = App.mover(bd, { fen: () => fen, turn: () => (myTurn() ? me : null), move: attempt, draw: () => draw() });
      $('.coach-f').onclick = (e) => {
        const k = e.target.closest('[data-a]')?.dataset.a;
        if (k === 'next') next().then(() => { if (tk === App.token) land(); }, (err) => { if (tk !== App.token) return; note = esc(err.message); side(); });
        else if (k === 'prev' && !busy) { clearTimeout(timer); ahead.push(past.pop()); show(...past.at(-1)); land(); }
        else if (k === 'again' && !busy) { clearTimeout(timer); show(row, theme); land(); }
        else if (k === 'keep') { App.toggleKeep(id); keepLabel(); say(P.keep[id] > 0 ? 'Puzzle saved.' : 'Puzzle removed from your saved ones.'); }
        else if (k === 'hint' && myTurn()) {
          hint = Math.min(3, hint + 1); helped = true; aided.add(id); seq++;
          if (hint === 3) fail(); // the arrow is the answer
          note = [`${open ? `The idea: ${label.toLowerCase()}. ` : ''}${HINT[theme]}`, 'Move the marked piece.', 'The arrow shows the move. This puzzle will come back later.'][hint - 1];
          say(note); draw(); side();
        }
        else if (k === 'show' && myTurn()) { fail(); seq++; playing = true; hint = 0; hand.clear(); note = 'Watch how it goes.'; draw(); side(); solve(); }
      };
      draw(); side();
      if (!still) timer = setTimeout(() => { play(uci[0]); side(); }, 700); // the opponent's move that sets it up
    }
    return next();
  }


  App.trainRun = (stage, tk) => viewPuzzle('', tk, stage);
  Object.assign(App, { verdict });
  App.view('puzzles', ([which, only], tk) => { try { only = only && decodeURIComponent(only); } catch (e) { only = ''; } return which ? viewPuzzle(which, tk, null, only) : viewPuzzles(); });
})();
