// Planning (#plans): choose a plan, see how every answer is judged, and whole games led by one plan. Data: data/plans.js, from content/plans-*.txt
// tasks { id: [type, fen, lesson, title, source, ask, see, opts, then] }, games { id: [lesson, side, title, intro, end, [[at, ask, see, opts, then]...]] }, opts [[grade, text, move, why]...]
(function () {
  'use strict';
  const { P, $, $$, app, esc, say, ic, crumbs, title, save, shuffle, plural, byId } = App, { Board } = Chess;
  const POINTS = { best: 2, ok: 1, no: 0 }, SAYS = { best: 'Best', ok: 'Also reasonable', no: 'Not here' }, SIDE = { w: 'White', b: 'Black' };
  const STEPS = ['What stands out? Fixed pawns, open lines, loose pieces.', 'Is there a threat you must answer?', 'What is strong and what is weak, on both sides?', 'What can each side do next?', 'Which one aim can you really reach?', 'Which two plans lead there?', 'Do they work tactically?', 'Choose the first move.', 'After the reply, look again.'];
  const lessonAt = (ref) => { const [c, id] = ref.split('/'), ci = byId(c), h = COURSES[ci]?.chapters.findIndex((x) => x.studies.some((y) => y.id === id)); return h >= 0 ? [ci, h, COURSES[ci].chapters[h].studies.findIndex((y) => y.id === id)] : null; };
  const keep = (key, got, total) => { const prev = P.quiz[key]; P.quiz[key] = { best: Math.max(prev?.best || 0, got), total, last: Date.now() }; save(); };
  const uciOf = (fen, san) => { const r = Chess.resolveSan(fen, san); return [Chess.name(r.from), Chess.name(r.to)]; };

  function viewList({ tasks, games }) {
    title('Planning');
    const types = [...new Set(Object.values(tasks).map((t) => t[0]))], got = (id) => P.quiz['plan/' + id], open = Object.keys(tasks).filter((id) => !got(id));
    app.innerHTML = `${App.practiceTabs('#plans')}<h1>Planning</h1>
      <p class="lead">Quiet positions: decide what to aim for. Several answers can be sound.</p>
      <p class="controls"><a class="btn primary" href="#plans/${open.length ? open[0] : 'mixed'}">${open.length === Object.keys(tasks).length ? 'Start' : open.length ? 'Next exercise' : 'Mixed exercises'}</a></p>
      <details class="chapter"><summary>${ic('right')}<h2>How to find a plan</h2></summary><ol class="steps">${STEPS.map((s) => `<li>${s}</li>`).join('')}</ol></details>
      <div class="section-h"><h2>Whole games, one plan</h2></div><div class="themegrid">${Object.entries(games).map(([id, g]) => { const r = P.quiz['plan/game/' + id]; return `<a class="themecard" href="#plans/game/${id}"><b>${esc(g[2])}</b><span class="muted small">${r ? `${r.best} of ${r.total} points` : plural(g[5].length, 'decision')}</span></a>`; }).join('')}</div>
      ${types.map((y) => `<div class="section-h"><h2>${y}</h2></div><div class="themegrid">${Object.entries(tasks).filter(([, t]) => t[0] === y).map(([id, t]) => `<a class="themecard" href="#plans/${id}"><b>${esc(t[3])}</b><span class="muted small">${got(id) ? SAYS[['no', 'ok', 'best'][got(id).best]] : ''}</span></a>`).join('')}</div>`).join('')}`;
  }

  // The question, its answers in random order, and after the choice a word on each of them. done(points) when it is answered.
  function ask(el, fen, [question, see, opts, then], bd, side, done) {
    const list = shuffle(opts);
    el.innerHTML = `<p class="prompt"><b>${App.rich(question)}</b></p><div class="opts">${list.map((o, i) => `<button class="opt" data-i="${i}"><span class="k">${i + 1}</span><span>${o[2] ? `<b>${esc(o[2])}</b> ` : ''}${App.rich(o[1])}</span></button>`).join('')}</div><div class="planres"></div>`;
    let over = false;
    const arrows = (hot) => list.filter((o) => o[2] && (hot ? o === hot : o[0] !== 'no')).map((o) => [...uciOf(fen, o[2]), o[0] === 'no' ? 'threat' : o[0] === 'ok' ? 'hint' : 'good']);
    const pick = (o) => {
      if (over) return; over = true;
      const mine = POINTS[o[0]];
      $$('.opt', el).forEach((b, i) => { const x = list[i]; b.disabled = true; if (x[0] === 'best') b.classList.add('right'); else if (x === o) b.classList.add(x[0] === 'ok' ? 'half' : 'wrong'); });
      bd.render(fen, { arrows: arrows() });
      const order = [o, ...list.filter((x) => x !== o).sort((a, b) => POINTS[b[0]] - POINTS[a[0]])];
      $('.planres', el).innerHTML = `<div class="msg ${mine === 2 ? 'ok' : mine ? 'info' : 'bad'}" tabindex="-1"><b>${mine === 2 ? 'That is the best answer.' : mine ? 'A reasonable answer. There is one a little better.' : 'Not in this position.'}</b></div>
        <dl class="prof">${order.map((x) => `<div><dt>${SAYS[x[0]]}: ${x[2] ? `${esc(x[2])} ` : ''}${App.rich(x[1])}</dt><dd>${App.rich(x[3])}</dd></div>`).join('')}<div><dt>What the position tells you</dt><dd><ul class="see">${see.map((s) => `<li>${App.rich(s)}</li>`).join('')}</ul></dd></div><div><dt>And then</dt><dd>${App.rich(then)}</dd></div></dl>`;
      say(`${SAYS[o[0]]}. ${o[3]}`); done(mine);
    };
    $$('.opt', el).forEach((b, i) => { b.onclick = () => pick(list[i]); b.onmouseenter = b.onfocus = () => { if (!over && list[i][2]) bd.render(fen, { arrows: [[...uciOf(fen, list[i][2]), 'hint']] }); }; b.onmouseleave = b.onblur = () => { if (!over) bd.render(fen, {}); }; });
    return (n) => list[n] && pick(list[n]);
  }
  function frame(path, head, side, tag) {
    app.classList.add('wide');
    app.innerHTML = `<div class="lesson">${App.frame()}
      <aside class="coach plan"><div class="coach-h">${crumbs([{ t: 'Planning', h: '#plans' }, { t: path }])}<div class="row"><h1 id="plName" tabindex="-1">${esc(head)}</h1><span class="tag" id="plTag">${tag}</span></div></div><div class="strip" id="strip" hidden></div><div class="feed" id="feed"></div><div class="coach-f"><div class="ctl" id="ctl"></div></div></aside></div>`;
    const bd = Board($('#bd'), { orientation: side }), render = bd.render; bd.render = (f, s) => { render(f, s); const t = bd.trail; App.bars({ fens: t?.at(-1) === bd.fen ? t : [bd.fen], name: (c) => (c === side ? 'You' : 'Opponent') }); }; $('#bd').setAttribute('aria-label', `${head}. You play ${SIDE[side]}.`); return bd;
  }
  // 1 to 5 choose an answer, Enter goes on
  function keys(get) {
    const on = (e) => { if (!App.plain(e) || e.target.closest('input,select,textarea,.pop')) return; const { choose, next } = get(); if (/^[1-5]$/.test(e.key) && choose) choose(+e.key - 1); else if (e.key === 'Enter' && next && !e.target.closest('a,button,summary')) { e.preventDefault(); next(); } };
    document.addEventListener('keydown', on); App.cleanup = () => document.removeEventListener('keydown', on);
  }

  function viewTask(id, tasks) {
    const [type, fen, lesson, name, source, question, see, opts, then] = tasks[id], side = fen.split(' ')[1], all = Object.keys(tasks), at = lessonAt(lesson);
    title(name); const bd = frame(type, name, side, `${SIDE[side]} to move`); bd.render(fen, {});
    const open = all.filter((x) => x !== id && !P.quiz['plan/' + x]), later = all.slice(all.indexOf(id) + 1).find((x) => open.includes(x)) || open[0], next = later || shuffle(all.filter((x) => x !== id))[0], go = () => { location.hash = '#plans/' + next; };
    let choose = null, on = null;
    $('#feed').innerHTML = '<div id="q"></div>'; keys(() => ({ choose, next: on }));
    $('#ctl').innerHTML = '';
    choose = ask($('#q'), fen, [question, see, opts, then], bd, side, (mine) => {
      keep('plan/' + id, mine, 2); App.mark('strategy', mine / 2); choose = null; on = go;
      const best = opts.filter((o) => o[0] === 'best'), sans = best.filter((o) => o[2]);
      if (!mine) App.slip({ fen, q: question, ans: best.map((o) => [o[2], o[1]].filter(Boolean).join(' ')).join(' / '), why: best[0][3], kind: 'position', name, href: '#plans/' + id });
      $('#q').insertAdjacentHTML('beforeend', `<p class="small muted">${source ? `Position from ${esc(source)}. ` : ''}${at ? `<a href="${App.to('s', ...at)}">Open the lesson</a>` : ''}</p>`);
      $('#ctl').innerHTML = '<button class="btn primary lg" id="nx">Next exercise</button>'; $('#nx').onclick = go; $('.planres .msg').focus({ preventScroll: true }); $('.planres').scrollIntoView({ block: 'nearest' });
    });
  }

  async function viewGame(id, games, tk) {
    const g = games[id], [ref, side, name, intro, end, stages] = g, at = lessonAt(ref); App.loading();
    const ch = await App.loadChapter(at[0], at[1]); if (tk !== App.token) return;
    const study = ch.studies[at[2]], L = App.resolveLine(study, 0), fens = [L.start, ...L.moves.map((m) => m.f)], total = stages.length * 2;
    title(name); const bd = frame('Whole games', name, side, `You play ${SIDE[side]}`); $('#strip').hidden = false;
    let ply = 0, stage = 0, got = 0, busy = false, choose = null, next = null, view = 0, timer = 0;
    const show = (n, opt = {}) => { view = n; bd.trail = fens.slice(0, n + 1); const m = L.moves[n - 1]; bd.render(fens[n], { last: m?.ft ? [Chess.name(m.ft.from), Chess.name(m.ft.to)] : null, ...opt }); strip(); };
    const strip = () => { $('#strip').innerHTML = ply ? `<ol class="movelist" aria-label="Moves">${L.moves.slice(0, ply).map((m, i) => `${i % 2 ? '' : `<li class="pair"><span class="no">${i / 2 + 1}.</span>`}<button class="mv${i + 1 === view ? ' cur' : ''}" data-p="${i + 1}">${esc(m.s)}</button>${i % 2 || i === ply - 1 ? '</li>' : ''}`).join('')}</ol>` : '<span class="muted small">The game begins at move 1.</span>'; $('#strip .cur')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); };
    const button = (text, fn) => { next = fn; $('#ctl').innerHTML = `<button class="btn primary lg" id="nx">${text}</button>`; $('#nx').onclick = fn; };
    // Plays on to half-move `to`, one move at a time. A second click skips to the end.
    function play(to, then) {
      const step = () => { if (tk !== App.token) return; if (ply >= to) { busy = false; return then(); } ply++; App.moveSound(L.moves[ply - 1].s); show(ply, { anim: true }); timer = setTimeout(step, 700); };
      const skip = () => { clearTimeout(timer); ply = to; show(ply); busy = false; then(); };
      busy = true; next = skip; $('#ctl').innerHTML = '<button class="btn" id="plSkip">Skip ahead</button>'; $('#plSkip').onclick = skip;
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) skip(); else step();
    }
    function decide() {
      const [n, ...q] = stages[stage]; $('#plTag').textContent = `Decision ${stage + 1} of ${stages.length}`; $('#ctl').innerHTML = ''; next = null; show(n);
      $('#feed').innerHTML = '<div id="q"></div>'; $('#feed').scrollTop = 0;
      choose = ask($('#q'), fens[n], q, bd, side, (mine) => {
        got += mine; choose = null; stage++; const real = L.moves[n]; $('.planres').insertAdjacentHTML('beforeend', `<p class="small muted">The game went on with ${(n >> 1) + 1}.${n % 2 ? '..' : ''}${esc(real.s)}.</p>`);
        button(stage < stages.length ? 'Play on' : 'See the end', () => play(stage < stages.length ? stages[stage][0] : L.moves.length, stage < stages.length ? decide : finish));
        $('.planres .msg').focus({ preventScroll: true });
      });
    }
    function finish() {
      keep('plan/game/' + id, got, total); $('#plTag').textContent = `${got} of ${total} points`;
      $('#feed').innerHTML = `<h2 id="plEnd" tabindex="-1">The plan, looking back</h2><p>${App.rich(end)}</p><p>Your decisions earned ${got} of ${total} points: two for the best answer, one for a reasonable one.</p><p><a href="${App.to('s', ...at)}">Study the full game with notes</a></p>`;
      button('All exercises', () => { location.hash = '#plans'; }); $('#plEnd').focus({ preventScroll: true });
    }
    $('#strip').onclick = (e) => { const b = e.target.closest('[data-p]'); if (b && !busy) { show(+b.dataset.p); if (choose) $('#ctl').innerHTML = '<button class="btn" id="now">Back to the decision</button>', $('#now').onclick = () => { show(stages[stage][0]); $('#ctl').innerHTML = ''; }; } };
    keys(() => ({ choose, next })); const off = App.cleanup; App.cleanup = () => { off(); clearTimeout(timer); };
    show(0); $('#feed').innerHTML = `<p>${App.rich(intro)}</p><p class="muted small">${esc(study.game ? App.gameLine(study.game) : study.name)}</p>`;
    button('Begin', () => play(stages[0][0], decide));
  }

  App.view('plans', async ([id, sub], tk) => {
    App.loading(); const all = await App.loadPlans(); if (tk !== App.token) return;
    if (!id) return viewList(all);
    if (id === 'game' && Object.hasOwn(all.games, sub || '')) return viewGame(sub, all.games, tk);
    if (id === 'mixed') id = shuffle(Object.keys(all.tasks))[0];
    if (!Object.hasOwn(all.tasks, id)) return App.missing('There is no such exercise.');
    viewTask(id, all.tasks);
  });
})();
