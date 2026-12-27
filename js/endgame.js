// Endgame practice (#endgames): play a checked position out against the engine. Data: data/endgames.js { id: [group, goal, fen, lesson, title, plan, slip, key, good first moves, stage 1 to 4] }
(function () {
  'use strict';
  const { P, $, app, esc, say, ic, crumbs, title, save, moveSound, shuffle, plural, byId } = App, { Board } = Chess;
  const SIDE = { w: 'White', b: 'Black' }, ROUND = 6, HOLD = 20; // a draw counts as held after 20 moves
  // Has the result slipped? `was` and `now` are the engine's scores for the learner before and after the move, in centipawns.
  // Limits measured with tools/endgame-slips.js against the tablebase: Stockfish 19 mostly gives won positions here +1.9 or more and spoiled ones at most +1.2 (one won position scores +1.3 after a good move). The older engine scored some won rook endings as low as +0.6.
  const slip = App.endgameSlip = (goal, was, now) => was - now >= 40 && now < (goal === 'win' ? (App.engineNo > 10 ? 125 : 56) : App.engineNo > 10 ? -150 : -280);
  const goalText = ([, goal, fen]) => `${SIDE[fen.split(' ')[1]]} to play and ${goal}`;
  const hrefOf = (lesson) => { const [c, s] = lesson.split('/'), ch = COURSES[byId(c)]?.chapters.findIndex((x) => x.studies.some((y) => y.id === s)); return ch >= 0 ? App.to('s', byId(c), ch, COURSES[byId(c)].chapters[ch].studies.findIndex((y) => y.id === s)) : null; };

  const STAGE = ['', 'First: below 1000', 'Next: 1000 to 1300', 'Then: 1300 to 1700', 'Later: 1700 and above'];
  async function viewList() {
    const all = await App.loadEndgames(), byStage = P.prefs.ends !== 'pieces', of = byStage ? (x) => STAGE[x[9]] : (x) => x[0], groups = byStage ? STAGE.slice(1) : [...new Set(Object.values(all).map((x) => x[0]))], test = P.quiz['end/test'], state = (id) => { const r = P.quiz['end/' + id]; return !r ? '' : r.best === 3 ? '<span class="pill solid">clean</span>' : '<span class="pill due">done with help</span>'; };
    title('Endgame practice');
    app.innerHTML = `${App.practiceTabs('#endgames')}<h1>Endgame practice</h1>
      <p class="lead">Win the won positions and hold the drawn ones against the engine.</p>
      <p class="controls"><a class="btn primary" href="#endgames/test">Technique test</a><span class="muted small">Six positions, one try each, no help.${test ? ` Your best: ${test.best} of ${test.total}.` : ''}</span></p>
      <div class="seg" role="group" aria-label="Order">${[['', 'By rating'], ['pieces', 'By pieces']].map(([k, l]) => `<button data-order="${k}" class="${(k !== 'pieces') === byStage ? 'on' : ''}" aria-pressed="${(k !== 'pieces') === byStage}">${l}</button>`).join('')}</div>
      ${groups.map((g) => `<div class="section-h"><h2>${g}</h2></div><div class="themegrid">${Object.entries(all).filter(([, x]) => of(x) === g).map(([id, x]) => `<a class="themecard" href="#endgames/${id}"><b>${esc(x[4])}</b><span class="muted small">${state(id) || (byStage ? `${x[0]}, ${x[1]}` : x[1])}</span></a>`).join('')}</div>`).join('')}`;
    app.querySelectorAll('[data-order]').forEach((b) => (b.onclick = () => { P.prefs.ends = b.dataset.order; save(); viewList().then(() => $(`[data-order="${b.dataset.order}"]`).focus()); }));
  }

  // One position. `test`: { n, done(ok) } gives one try without help.
  function play(id, x, tk, test) {
    const [group, goal, start, lesson, name, plan, slipText, key, good] = x, me = start.split(' ')[1], engine = App.makeEngine(), href = hrefOf(lesson);
    let hist = [{ fen: start }], gen = 0, end = null, wait = null, broken = false, hint = null, side = me, hints = 0, backs = 0, slips = [], busy = false, told = '';
    const fen = () => hist[hist.length - 1].fen, myTurn = () => !end && !wait && !broken && !busy && fen().split(' ')[1] === me;
    app.classList.add('wide');
    app.innerHTML = `<div class="lesson">${App.frame()}
      <aside class="coach endgame"><div class="coach-h">${crumbs([{ t: 'Endgame practice', h: '#endgames' }, { t: test ? 'Technique test' : group }])}<div class="row"><h1 id="egName" tabindex="-1">${esc(test ? goalText(x) : name)}</h1><span class="tag">${test ? `${test.n} of ${ROUND}` : goalText(x)}</span></div></div>
      <div class="strip" id="strip"></div><div class="feed" id="feed" aria-live="polite"></div><div class="coach-f"><div class="ctl" id="ctl"></div></div></aside></div>`;
    const bd = Board($('#bd'), { orientation: side, interactive: true }); $('#bd').classList.add('interactive');
    const draw = (anim) => { const h = hist[hist.length - 1]; bd.orientation = side; bd.render(h.fen, { last: h.last, selected: hand.sel, dots: hand.dots, anim, arrows: hint ? [[hint.slice(0, 2), hint.slice(2, 4), 'hint']] : null }); App.bars({ fens: hist.map((m) => m.fen), name: (c) => (c === me ? 'You' : 'Engine') }); $('#bd').setAttribute('aria-label', `${name}. ${goalText(x)}.`); };
    const hand = App.mover(bd, { fen, turn: () => (myTurn() ? me : null), draw, move });
    App.board = { flip() { side = side === 'w' ? 'b' : 'w'; draw(); } };
    const sanOf = (f, u) => Chess.toSan(f, u.slice(0, 2), u.slice(2, 4), u[4] || '');

    function panel(anim) {
      const mv = hist.slice(1), first = me === 'w' ? 0 : 1; draw(anim);
      $('#strip').innerHTML = mv.length ? `<ol class="movelist" aria-label="Moves">${mv.map((m, i) => { const j = i + first; return `${j % 2 === 0 || !i ? `<li class="pair"><span class="no">${(j >> 1) + 1}.${j % 2 ? '..' : ''}</span>` : ''}<span class="mv${i === mv.length - 1 ? ' cur' : ''}">${esc(m.san)}</span>${j % 2 || i === mv.length - 1 ? '</li>' : ''}`; }).join('')}</ol>` : '<span class="muted small">Make the first move on the board.</span>';
      $('#strip .cur')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const learn = href ? `<p><a href="${href}">Open the lesson</a></p>` : '';
      $('#feed').innerHTML = broken ? '<p>The engine didn’t load, so nobody can play against you. Check your connection and start again.</p>'
        : wait ? `<p><b>${wait.lost ? 'That loses the draw' : goal === 'win' ? 'That lets the win go' : 'That loses'}</b>${wait.exact ? `. This position is solved exactly. Moves that keep the ${goal}: ${esc(good.slice(0, 4).join(', '))}.` : `, as far as the engine can see. It prefers ${esc(wait.best)}.`}</p><p>${App.rich(slipText)}</p>`
        : end ? `<p><b>${end.text}</b></p>${test && !end.ok && slips.length ? `<p>Move ${slips.at(-1).no}, ${esc(slips.at(-1).san)}, changed the result. The engine prefers ${esc(slips.at(-1).best)}.</p>` : !test && slips.length ? `<p>${slips.map((s) => `Move ${s.no}: ${esc(s.san)} changed the result, ${esc(s.best)} was the engine’s choice.`).join('<br>')}</p>` : ''}<p>${App.rich(key)}</p>${test ? '' : `<p class="muted small">${end.ok ? (slips.length && !backs ? 'You got there, but the result slipped on the way. Try again for a clean one.' : hints || backs ? `Done with ${[hints && plural(hints, 'hint'), backs && plural(backs, 'move') + ' taken back'].filter(Boolean).join(' and ')}. Try it again without help.` : 'No help and no moves taken back: clean.') : ''}</p>`}${learn}`
        : `${test ? '' : `<p>${App.rich(plan)}</p>`}${told ? `<p>${told}</p>` : ''}${goal === 'draw' ? `<p class="muted small">Hold for ${HOLD} moves, or reach a draw by the rules.</p>` : ''}${busy ? '<p class="muted small">The engine is thinking.</p>' : ''}`;
      const btn = (a, t, on = true, cls = '') => `<button class="btn ${cls}" data-a="${a}"${on ? '' : ' disabled'}>${t}</button>`;
      $('#ctl').innerHTML = test ? (end ? btn('next', test.n === ROUND ? 'See the result' : 'Next position', true, 'primary lg') : btn('giveup', 'Give up'))
        : wait ? btn('back', 'Take it back', true, 'primary') + btn('on', 'Play on')
        : end || broken ? btn('restart', 'Play it again', true, 'primary') + '<a class="btn" href="#endgames">All positions</a>'
        : btn('back', 'Take back', hist.length > 1) + btn('hint', `${ic('hint')} Hint`, myTurn()) + btn('restart', 'Restart', hist.length > 1);
    }
    function finish(ok, text) {
      App.mark('endgame', ok ? (test ? 1 : (3 - !!hints - !!(backs || slips.length)) / 3) : 0);
      end = { ok, text }; wait = null; busy = false; say(text);
      if (!test) { const k = 'end/' + id, prev = P.quiz[k]; if (ok || prev) P.quiz[k] = { best: Math.max(prev?.best || 0, ok ? 3 - !!hints - !!(backs || slips.length) : 0), total: 3, last: Date.now() }; save(); }
      panel(); $(test ? '[data-a="next"]' : '[data-a="restart"]').focus({ preventScroll: true });
    }
    // Over by the rules, held long enough, or down to a win that needs no more proof
    function over(score) {
      const o = Chess.outcome(hist.map((h) => h.fen));
      if (o) return finish(goal === 'win' ? o.win === me : !o.win || o.win === me, o.win === me ? 'Checkmate. You won.' : o.win ? 'Checkmate. You lost.' : `${o.why}.${goal === 'win' ? ' This position could be won.' : ' You held it.'}`), true;
      if (goal === 'draw' && score !== undefined && hist.length > HOLD * 2) return finish(true, `You held for ${HOLD} moves.`), true;
      const men = fen().split(' ')[0].replace(/[^a-z]/gi, ''), mine = me === 'w' ? /[QR]/ : /[qr]/, theirs = (men.match(me === 'w' ? /[a-z]/g : /[A-Z]/g) || []).length;
      if (goal === 'win' && group !== 'Basic mates' && fen().split(' ')[1] === me && score >= 500 && (score > 9000 || (theirs === 1 && mine.test(men)))) return finish(true, theirs === 1 ? 'Won. Only the basic mate is left.' : 'Won. The engine sees a forced mate.'), true;
      return false;
    }
    async function move(a, b, p) {
      const before = fen(), u = a + b + (p || ''), g = ++gen; hint = null; told = ''; busy = true; hand.clear();
      const san = sanOf(before, u); hist.push({ fen: Chess.play(before, a, b, p), san, last: [a, b], by: 'you' }); moveSound(san); panel();
      if (over()) return;
      try {
        const [was, now] = [await best(before), (await engine.go(fen(), 16, 900, 1))[0]];
        if (g !== gen || tk !== App.token) return;
        const score = now ? -now.cp : 0, no = (hist.length >> 1);
        const exact = good && no === 1, bare = (m) => m.replace(/[+#]/, ''), bad = exact ? !good.some((m) => bare(m) === bare(san)) : was.uci !== u && slip(goal, was.cp, score);
        if (bad && !hist.slipped) {
          slips.push({ no, san, best: sanOf(before, was.uci) }); hist.slipped = hist.length - 1; // which move it was: taken back, it can be tried again
          App.slip({ fen: before, want: [was.uci], you: u, kind: 'endgame', name, why: Chess.explain.move(before, was.uci), href: '#endgames/' + id });
          if (test) return finish(false, goal === 'win' ? 'The win is gone.' : 'The draw is gone.');
          wait = { exact, best: slips.at(-1).best, lost: goal === 'draw', reply: now.uci, score }; busy = false; say('That move changes the result.'); return panel();
        }
        reply(now.uci, score);
      } catch (e) { if (g === gen) { broken = true; busy = false; panel(); } }
    }
    const cache = new Map(), best = async (f) => { if (!cache.has(f)) cache.set(f, (await engine.go(f, 16, 900, 1))[0]); return cache.get(f); };
    function reply(u, score) {
      const f = fen(), san = sanOf(f, u); wait = null; busy = false;
      hist.push({ fen: Chess.play(f, u.slice(0, 2), u.slice(2, 4), u[4]), san, last: [u.slice(0, 2), u.slice(2, 4)] }); moveSound(san); say(`${SIDE[me === 'w' ? 'b' : 'w']} plays ${san}`);
      if (!over(score)) { panel(true); best(fen()).catch(() => {}); } // looks ahead while the learner thinks
    }
    const act = async (k) => {
      if (k === 'next') return test.done(end.ok);
      if (k === 'giveup') { gen++; return finish(false, 'You gave this one up.'); }
      if (k === 'on') return reply(wait.reply, wait.score);
      if (k === 'restart') { gen++; hist = [{ fen: start }]; end = wait = hint = null; hints = backs = 0; slips = []; broken = busy = false; told = ''; hand.clear(); return panel(); }
      if (k === 'back') { gen++; let i = hist.length - 1; while (i > 0 && hist[i].by !== 'you') i--; if (!i) return; hist = Object.assign(hist.slice(0, i), { slipped: hist.slipped < i ? hist.slipped : 0 }); backs++; wait = hint = null; busy = false; told = ''; hand.clear(); return panel(); }
      if (k === 'hint' && myTurn()) { const f = fen(), g = gen, m = await best(f).catch(() => null); if (g !== gen || !m || f !== fen()) return; hints++; hint = m.uci; told = `The engine would play ${esc(sanOf(f, m.uci))}.`; panel(); }
    };
    $('.coach.endgame').onclick = (e) => { const b = e.target.closest('button[data-a]'); if (b && !b.disabled) act(b.dataset.a); };
    App.cleanup = () => { gen++; engine.quit(); };
    panel(); best(start).catch(() => { broken = true; if (tk === App.token) panel(); });
  }

  async function viewTest(tk) {
    title('Technique test');
    const all = await App.loadEndgames(); if (tk !== App.token) return;
    // half won, half drawn, so the task itself gives nothing away; no basic mates, which only cost time
    const pick = (goal) => shuffle(Object.keys(all).filter((id) => all[id][1] === goal && all[id][0] !== 'Basic mates')).slice(0, ROUND / 2), ids = shuffle([...pick('win'), ...pick('draw')]), got = [];
    const step = () => {
      App.cleanup?.(); App.cleanup = null;
      if (got.length < ROUND) { play(ids[got.length], all[ids[got.length]], tk, { n: got.length + 1, done: (ok) => { got.push(ok); step(); } }); $('#egName').focus({ preventScroll: true }); return; }
      const n = got.filter(Boolean).length, prev = P.quiz['end/test']; P.quiz['end/test'] = { best: Math.max(prev?.best || 0, n), total: ROUND, last: Date.now() }; save(); app.classList.remove('wide');
      app.innerHTML = `${crumbs([{ t: 'Endgame practice', h: '#endgames' }, { t: 'Technique test' }])}<div class="card" style="max-width:560px;margin:20px auto;padding:30px"><h1 class="qtype" id="done" tabindex="-1">Technique test</h1><div class="score">${n} / ${ROUND}</div><ul class="replist">${ids.map((id, i) => `<li class="reprow"><a href="#endgames/${id}">${esc(all[id][4])}</a><span class="${got[i] ? 'pill solid' : 'muted small'}">${got[i] ? (all[id][1] === 'win' ? 'won' : 'held') : `missed the ${all[id][1]}`}</span></li>`).join('')}</ul><p class="controls"><button class="btn primary" id="again">New test</button><a class="btn" href="#endgames">All positions</a></p></div>`;
      $('#again').onclick = () => App.route(); $('#done').focus({ preventScroll: true }); say(`Technique test: ${n} of ${ROUND}`);
    };
    step();
  }
  App.view('endgames', async ([id], tk) => {
    App.loading(); if (id === 'test') return viewTest(tk);
    const all = await App.loadEndgames(); if (tk !== App.token) return;
    if (!id) return viewList();
    if (!Object.hasOwn(all, id)) return App.missing('There is no such position.');
    title(all[id][4]); play(id, all[id], tk);
  });
})();
