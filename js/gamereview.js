// Game review: the engine looks at every position of a game, and this says where it turned and what to practise.
// A panel of the analysis board (site/js/analysis.js). The numbers are the engine's; the sentences only state what the rules can prove.
(function () {
  'use strict';
  const { P, $, esc, plural, ic } = App, { explain } = Chess;
  const DEPTH = 14, MS = 700, SURE = [18, 1500], // every suspicion is searched again, deeper, before it is reported
    VALUE = { queen: 9, rook: 5, bishop: 3, knight: 3, pawn: 1 };
  // Expected score in percent for the side the number belongs to (the curve Lichess publishes), so +9 to +6 is no mistake but +1 to -2 is
  const chance = (cp) => 100 / (1 + Math.exp(-0.00368208 * cp));
  const GRADES = [['blunder', 15, '??', 'Blunder'], ['mistake', 10, '?', 'Mistake'], ['inaccuracy', 5, '?!', 'Inaccuracy']];
  const grade = (lost) => GRADES.find((g) => lost >= g[1]) || null;
  const san = (f, u) => Chess.toSan(f, u.slice(0, 2), u.slice(2, 4), u[4] || '');
  const men = (f) => (f.split(' ')[0].match(/[nbrq]/gi) || []).length;
  const mainLine = (root) => { const out = []; for (let n = root; n.k.length; n = n.k[0]) out.push({ f: n.f, n: n.k[0] }); return out; };

  // What the side to move gains in material along the engine's line, counted where the captures stop
  function gain(fen, pv) {
    const me = fen.split(' ')[1]; let f = fen, best = 0, last = null;
    for (let i = 0; i <= Math.min(pv.length, 8); i++) {
      const u = pv[i], takes = u && /x/.test(san(f, u));
      if (!takes && !Chess.inCheck(f)) { const t = explain.tally(fen, pv.slice(0, i)), sum = (a) => a.reduce((n, x) => n + VALUE[x], 0); best = sum(t[me]) - sum(t[me === 'w' ? 'b' : 'w']); last = t; }
      if (!u) break; f = Chess.play(f, u.slice(0, 2), u.slice(2, 4), u[4]);
    }
    return { points: best, mine: last?.[me] || [], theirs: last?.[me === 'w' ? 'b' : 'w'] || [] };
  }
  // The puzzle theme that fits the engine's answer, judged by what the move does
  function motif(fen, u) {
    const t = explain.move(fen, u), f = Chess.play(fen, u.slice(0, 2), u.slice(2, 4), u[4]);
    return /checkmate/.test(t) ? 'mateIn1' : /threatens .* mate/.test(t) ? 'mateIn2' : /two pieces at once/.test(t) ? 'doubleCheck' : /opens the line/.test(t) ? 'discovered' : /pins /.test(t) ? 'pin' : /behind the king/.test(t) ? 'skewer' : /attacks [^.]* and the /.test(t) ? 'fork' : /takes /.test(t) && !Chess.inCheck(f) ? 'hanging' : null;
  }
  // evals: one entry a position, [{ cp (for the side to move), uci, pv }, second choice]. -> the moves worth talking about
  // book: how many moves from the start the courses play too; those are not judged
  function moments(line, evals, book = 0) {
    return line.flatMap(({ f, n }, i) => {
      if (i < book) return [];
      const [a, second] = evals[i], b = evals[i + 1][0], after = -b.cp, lost = a.uci === n.u ? 0 : Math.max(0, chance(a.cp) - chance(after)), g = grade(lost);
      if (!g || chance(a.cp) < 10 || chance(after) > 90) return []; // lost before, or still won: nothing turned here
      const reply = b.uci ? gain(n.f, b.pv) : { points: 0 }, could = gain(f, a.pv), no = +f.split(' ')[5], mated = b.cp > 9000, had = a.cp > 9000;
      const kind = men(f) <= 4 ? 'endgame' : mated || had || reply.points >= 2 || could.points >= 2 ? 'tactic' : no <= 10 ? 'opening' : 'position';
      const theme = kind === 'tactic' ? (reply.points >= 2 || mated ? motif(n.f, b.uci) : motif(f, a.uci)) : null;
      return [{ i, f, n, side: f.split(' ')[1], g, lost, was: a.cp, now: after, best: a, second: second && chance(a.cp) - chance(second.cp) < 5 ? second : null, answer: b, reply, could, mated, had, kind, theme }];
    });
  }
  const no = (f) => { const x = f.split(' '); return `${x[5]}.${x[1] === 'b' ? '..' : ''}`; };
  const things = (a) => explain.pieces(a);
  // The sentences for one moment
  function story(m) {
    const out = [`<b>What happened.</b> ${esc(explain.move(m.f, m.n.u))} Before it your position ${App.verdict(cap(m.was), 1)}; after it, it ${App.verdict(cap(m.now), 1)}.`];
    if (m.answer.uci) {
      const r = esc(explain.move(m.n.f, m.answer.uci));
      out.push(`<b>Why it costs something.</b> The engine answers: ${r}${m.mated ? ' That leads to a forced mate.' : m.reply.points >= 1 && m.reply.mine.length ? ` In its line the other side takes ${things(m.reply.mine)}${m.reply.theirs.length ? ` for ${things(m.reply.theirs)}` : ''}.` : ''}`);
      const s = san(m.n.f, m.answer.uci);
      out.push(`<b>What to look at next time.</b> ${/[+#]$/.test(s) ? 'The answer is a check. Go through the other side’s checks before you move.' : /x/.test(s) ? 'The answer is a capture. Go through what the other side can take before you move.' : /threatens|attacks/.test(r) ? 'The answer makes a threat. Ask what each reply would attack.' : 'The answer is a quiet move, so checks and captures alone do not show it. Compare what each side wants to do next.'}`);
    }
    out.push(`<b>What to consider instead.</b> ${esc(explain.move(m.f, m.best.uci))}${m.had ? ' It leads to a forced mate.' : m.could.points >= 2 && m.could.mine.length ? ` Its line wins ${things(m.could.mine)}${m.could.theirs.length ? ` for ${things(m.could.theirs)}` : ''}.` : ''}${m.second ? ` ${esc(san(m.f, m.second.uci))} is about as good.` : ''}`);
    return out;
  }
  const cap = (cp) => (Math.abs(cp) > 9000 ? Math.sign(cp) * 1e5 : cp);
  Object.assign(App, { reviewMoments: moments, reviewStory: story }); // tools/smoke.js checks them

  let ctx = null, R = null; const done = new Map(); // done: reviews of this visit, by the moves of the game
  const keyOf = (root) => mainLine(root).map((x) => x.n.u).join(' ') + root.f, key = () => keyOf(ctx.tree().root), WHO = { w: 'White', b: 'Black', both: 'both sides' };
  let who = null;
  // Where the game leaves the opening lines of the courses
  async function leaves(line) {
    if (!line.length || line[0].f !== App.START) return null;
    try {
      const x = await App.loadExplorer(), way = []; let at = 0;
      for (const { f, n } of line) {
        const edges = (x.nodes[at]?.[1] || []).filter((y) => y[2]), e = edges.find((y) => y[0] === n.s);
        if (!e) return way.length ? { ply: way.length, f, played: n.s, ours: edges.slice(0, 3).map((y) => y[0]), way: way.join('.') } : null;
        way.push(n.u); at = e[1]; if (!at) return null;
      }
    } catch (e) { /* the review does without it */ }
    return null;
  }
  // The outcome stays with the saved game, for as long as its moves are the ones that were reviewed
  const weak = (run, side) => run.found.filter((m) => m.side === side).length;
  const summary = (k, was) => { const run = done.get(k); return run ? { review: { at: Date.now(), of: k, w: weak(run, 'w'), b: weak(run, 'b') } } : was?.review?.of === k ? { review: was.review } : {}; };
  function note(k) {
    const x = P.box[ctx.id()], g = x?.pgn && Chess.pgn.read(x.pgn, 1).games[0]; if (!g || keyOf(g.root) !== k) return;
    Object.assign(x, summary(k), { at: Date.now() }); App.save();
  }
  async function start() {
    const line = mainLine(ctx.tree().root), run = R = { key: key(), at: 0, of: line.length + 1, evals: [], line, engine: App.makeEngine(), open: -1 };
    ctx.pause(true); ctx.redraw();
    try {
      await run.engine.go(line[0].f, 10, 3000, 1); // the first search is slow to start and would be shallow
      run.left = await leaves(line);
      for (const f of [line[0].f, ...line.map((x) => x.n.f)]) {
        const l = Chess.hasMoves(f) ? await run.engine.go(f, DEPTH, MS, 2) : [{ cp: Chess.inCheck(f) ? -10000 : 0, uci: '', pv: [] }];
        if (R !== run) return;
        if (!l.length) throw Error('engine');
        run.evals.push(l); run.at++; ctx.redraw();
      }
      const book = run.left?.ply || 0, twice = new Set(moments(line, run.evals, book).flatMap((m) => [m.i, m.i + 1])); run.again = twice.size;
      for (const i of twice) { const f = i ? line[i - 1].n.f : line[0].f; if (Chess.hasMoves(f)) { ctx.redraw(); const l = await run.engine.go(f, ...SURE, 2); if (R !== run) return; if (l.length) run.evals[i] = l; } run.again--; }
      run.found = moments(line, run.evals, book).filter((m) => twice.has(m.i)); done.set(run.key, run); note(run.key);
    } catch (e) { if (R === run) run.failed = true; }
    run.engine.quit(); if (R === run) { ctx.pause(false); ctx.redraw(); }
  }
  function graph(r) {
    const W = 300, H = 56, xs = r.evals.map(([e], i) => { const f = i ? r.line[i - 1].n.f : r.line[0].f, c = chance(e.cp); return [Math.round((i / (r.evals.length - 1)) * W * 10) / 10, Math.round((H - (H * (f.split(' ')[1] === 'w' ? c : 100 - c)) / 100) * 10) / 10]; });
    return `<svg class="rvgraph" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Winning chances through the game, White at the bottom"><rect width="${W}" height="${H}" class="dark"/><path class="light" d="M0 ${H}L${xs.map((p) => p.join(' ')).join('L')}L${W} ${H}Z"/><path class="mid" d="M0 ${H / 2}H${W}"/>${(r.found || []).filter(mine).map((m) => `<circle cx="${xs[m.i + 1][0]}" cy="${xs[m.i + 1][1]}" r="3"/>`).join('')}</svg>`;
  }
  const mine = (m) => who === 'both' || m.side === who;
  function links(m) {
    const out = []; if (m.theme && PUZZLES[m.theme]) out.push(['#puzzles/' + m.theme, `Puzzles: ${App.PUZZLE_THEMES[m.theme][0].toLowerCase()}`]);
    out.push(...App.lessonFor(m.kind)); return out.map(([h, t]) => `<a class="btn sm" href="${h}">${esc(t)}</a>`).join('');
  }
  function html() {
    const line = mainLine(ctx.tree().root); who ||= ctx.side();
    if (line.length < 2) return '<p class="muted small">Open a game or play its moves on the board first. Then the engine can look for the moments where it turned.</p>';
    const k = key(); if (R?.key !== k && (R?.found || R?.failed || !R)) R = done.get(k) || null;
    if (R?.found) R.found.forEach((m) => { m.n = line[m.i].n; }); // the game may have been opened anew since the review
    const sel = `<label class="notelabel" for="rvWho">Look at the moves of</label><select class="field sm" id="rvWho">${Object.entries(WHO).map(([v, t]) => `<option value="${v}"${v === who ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
    if (!R) return `${sel}<p class="muted small">Stockfish looks at every position for up to ${MS / 1000} seconds: about ${Math.ceil(((line.length + 1) * MS) / 1000 / 5) * 5} seconds for this game.</p><div class="opts-row"><button class="btn sm primary" data-a="rvStart">Review this game</button></div>`;
    if (R.failed) return '<p>The engine didn’t load, so there is no review. Check your connection.</p><div class="opts-row"><button class="btn sm primary" data-a="rvStart">Try again</button></div>';
    if (!R.found) return `<p role="status">${R.again ? `Checking what it found: ${plural(R.again, 'position')} to go.` : `Looking at position ${Math.min(R.at + 1, R.of)} of ${R.of}.`}</p><div class="bar"><i style="width:${Math.round((100 * R.at) / R.of)}%"></i></div><div class="opts-row"><button class="btn sm" data-a="rvStop">Stop</button></div>`;
    const shown = R.found.filter(mine), n = (g) => shown.filter((m) => m.g[0] === g).length;
    return `${graph(R)}${sel}<p>${shown.length ? GRADES.map((g) => plural(n(g[0]), g[3].toLowerCase()).replace('inaccuracys', 'inaccuracies')).join(', ') + '.' : 'The engine found no move that cost much.'}</p>
      ${R.left?.ours.length ? `<p class="small">Opening: the courses go up to move ${no(R.left.f)} Here ${esc(R.left.played)} was played; they look at ${R.left.ours.map(esc).join(', ')}. <a href="#explorer/${R.left.way}">See it in the explorer</a></p>` : ''}
      <div class="pick">${shown.map((m) => { const i = R.found.indexOf(m), open = R.open === i; return `<button class="engline" data-a="rvOpen" data-i="${i}" aria-expanded="${open}"><b>${no(m.f)} ${esc(m.n.s)}${m.g[2]}</b><span>${m.g[3]}${m.had || (m.could.points >= 2 && m.reply.points < 2 && !m.mated) ? ', a missed chance' : ''}. ${App.KINDS[m.kind]}</span></button>${open ? `<div class="rvone">${story(m).map((p) => `<p>${p}</p>`).join('')}<div class="opts-row"><button class="btn sm primary" data-a="rvCard" data-i="${i}">Practise this position</button>${links(m)}</div></div>` : ''}`; }).join('')}</div>
      ${shown.length ? '<div class="opts-row"><button class="btn sm" data-a="rvAll">Add all to my mistakes</button><button class="btn sm" data-a="rvWrite">Write into the game</button></div>' : ''}
      <p class="muted small">Evaluations by Stockfish ${App.engineNo}, depth ${DEPTH} for each position and up to ${SURE[0]} for the moments listed. The sentences describe its moves; they are not a coach’s notes. A blunder costs 15 or more percent of the winning chances, a mistake 10, an inaccuracy 5.</p>`;
  }
  const card = (m) => App.slip({ fen: m.f, want: [m.best.uci, ...(m.second ? [m.second.uci] : [])], you: m.n.u, kind: m.kind, name: (App.gameName(ctx.tree().tags) || 'Your game') + `, move ${m.f.split(' ')[5]}`, why: story(m).slice(1).join(' ').replace(/<[^>]+>/g, ''), ...(m.theme && PUZZLES[m.theme] && { href: '#puzzles/' + m.theme }) });
  App.reviewPanel = {
    attach(c) { ctx = c; who = null; if (R && !R.found) R = null; },
    html, summary: (was) => summary(key(), was), stop() { if (R && !R.found) { R.engine?.quit(); R = null; } },
    act(k, b) {
      const m = R?.found?.[b?.dataset.i];
      if (k === 'rvStart') start();
      else if (k === 'rvStop') { App.reviewPanel.stop(); ctx.pause(false); ctx.redraw(); }
      else if (k === 'rvOpen') { const i = +b.dataset.i; R.open = R.open === i ? -1 : i; ctx.show(m.n); $(`[data-a="rvOpen"][data-i="${i}"]`)?.focus({ preventScroll: true }); $('.rvone')?.scrollIntoView({ block: 'nearest' }); }
      else if (k === 'rvCard') { card(m); b.textContent = 'Added'; b.disabled = true; App.say('Added to your mistakes.'); }
      else if (k === 'rvAll') { const l = R.found.filter(mine); l.forEach(card); b.textContent = `${plural(l.length, 'position')} added`; b.disabled = true; App.say(b.textContent); }
      else if (k === 'rvWrite') { const l = R.found.filter(mine); ctx.change(() => l.forEach((x) => { const t = `Engine: ${x.g[3].toLowerCase()}. ${san(x.f, x.best.uci)} was better.`; x.n.g = x.g[2]; if (!x.n.c.includes(t)) x.n.c = [x.n.c, t].filter(Boolean).join(' '); })); ctx.redraw(); b = $('[data-a="rvWrite"]'); b.textContent = 'Written'; b.disabled = true; }
      else return false;
      return true;
    },
    pick(v) { who = v; if (R) R.open = -1; ctx.redraw(); },
  };
})();
