// Home, Learn, Openings, Glossary and the search box.
(function () {
  'use strict';
  const { P, $, $$, app, esc, ic, plural, save, byId, courseOf, to, title, courseRow, courseState, drawCovers, studiesOf, totalLines, tabs, PATH, SHELVES, MY0 } = App;
  const { Board } = Chess;

  // The boards on the home page are things to do: the most overdue line, and today's puzzle.
  async function mountReview(due) {
    const box = $('#rvb'), x = due[0];
    $('#rvgo').onclick = () => App.startSession(due.slice(0, P.prefs.daily || 25), 'Due review', '#review');
    const ch = await App.loadChapter(x.c, x.h);
    if (!box.isConnected) return; // user already left the home page
    const L = App.resolveLine(ch.studies[x.s], x.l), m = L.moves[Math.min(L.moves.length, 6) - 1]; // early position: the end would give the answer away
    Board(box, { orientation: L.side || courseOf(x.c).color }).render(x.c < MY0 && COURSES[x.c].kind !== 'opening' ? L.start : m ? m.f : L.start);
  }
  async function mountDaily() {
    const box = $('#dpb'), [[id, fen, moves]] = await App.dailyPuzzle();
    if (!box.isConnected) return;
    const u = moves.split(' ')[0], after = Chess.play(fen, u.slice(0, 2), u.slice(2, 4), u[4]), white = after.split(' ')[1] === 'w';
    Board(box, { orientation: white ? 'w' : 'b' }).render(after, { last: [u.slice(0, 2), u.slice(2, 4)] });
    $('#dpt').textContent = P.puz[id] > 0 ? 'Solved' : `${white ? 'White' : 'Black'} to move`;
  }

  const notices = () => (Store.damagedCopy()
    ? '<div class="note bad notice-row" role="alert"><span><b>Some saved progress could not be read.</b> Everything readable was kept, and the original is set aside in this browser.</span><a class="btn sm" href="#data">See options</a></div>'
    : !Store.works() ? '<div class="note bad notice-row" role="alert"><span><b>This browser is blocking storage.</b> You can study, but progress will be lost when you close the page.</span></div>' : '');

  function viewHome() {
    title();
    const every = App.allLines().filter((x) => x.c < MY0), total = every.length, had = every.map((x) => P.lines[x.key]).filter(Boolean), done = had.length, solid = had.filter((r) => r.box >= 2).length;
    const last = P.last, from = last && COURSES[byId(last.hash.split('/')[1])];
    const due = App.dueLines(), { solved, all: puzzles } = App.puzzleState();
    const going = COURSES.map((c) => [c, courseState(c)]).filter(([, s]) => s.begun && !s.complete).sort((a, b) => b[1].at - a[1].at).map(([c]) => c).slice(0, 4), fresh = !last && !App.asked(), first = App.nextStep();
    const kept = Object.entries(P.box).filter(([, x]) => !x.gone && (x.t === 'game' || x.t === 'pos')).sort((a, b) => b[1].at - a[1].at), many = (n) => (n ? `: ${n}` : ''), rep = Object.entries(P.keep).filter(([k, v]) => k.startsWith('rep/') && v > 0).length, repDue = due.filter((x) => x.c < MY0 && P.keep['rep/' + COURSES[x.c].id] > 0).length, ends = Object.keys(P.quiz).filter((k) => k.startsWith('end/') && k !== 'end/test').length;
    const plan = App.today(), begun = Object.keys(P.quiz).some((k) => k.startsWith('skill/')) || solved, [won] = App.milestones(), path = App.myPath();
    app.innerHTML = `${notices()}
      <section class="desk">
        <div>
          ${fresh ? `${App.ratingHtml()}<p class="controls"><button class="linkbtn" data-rating="none">Skip this question</button></p>` : `<h1>${last ? 'Pick up where you left off' : 'Learn chess, move by move'}</h1>
          <p class="lead">${last ? `${esc(last.title)}${from && from.name !== last.title ? `, from ${esc(from.name)}` : ''}.` : first ? `Start with ${esc(first.name)}. ${esc(first.note)}` : 'Follow each move, then drill the line from memory.'}</p>
          <p class="controls">${last ? `<a class="btn primary lg" href="${esc(last.hash)}">Continue</a>` : `<a class="btn primary lg" href="${first?.href || '#learn'}">Start learning</a>`}<a class="btn lg" href="#puzzles/mixed">Solve puzzles</a></p>`}
          <p class="tally">${done || solved ? `<b>${done}</b> of ${total} lines practised, <b>${solid}</b> of them solid. <b>${solved}</b> of ${puzzles} puzzles solved.` : `${COURSES.filter((_, c) => App.mayRead(c)).length} courses, ${total} lines and ${puzzles} puzzles.`}</p>
        </div>
        <div class="boards">${due.length ? `<button class="deskboard" id="rvgo"><div class="board" id="rvb" aria-hidden="true"></div><b>Review ${plural(due.length, 'line')}</b><span>${esc(due[0].name)} is first</span></button>` : ''}
          <a class="deskboard" href="#puzzles/daily"><div class="board" id="dpb" aria-hidden="true"></div><b>Today’s puzzle</b><span id="dpt">Find the best move</span></a></div>
      </section>
      ${plan.length ? `<div class="section-h"><h2>Today</h2></div><ol class="pathlist today">${plan.map(([h, t, why]) => `<li><a class="pathstep" href="${h}"><div><h3>${esc(t)}</h3><p class="muted small">${esc(why)}</p></div><span class="muted">${ic('right')}</span></a></li>`).join('')}</ol>` : ''}
      <div class="search">${ic('search')}<input id="q" name="q" type="search" aria-label="Search the whole site" placeholder="Search openings, lessons, players, terms or your notes" autocomplete="off" spellcheck="false"><div class="results" id="res" aria-live="polite"></div></div>
      ${begun ? `<div class="section-h"><h2>What you know</h2><a class="small" href="#my/progress">See your progress</a></div>${App.skillList()}${won ? `<p class="small muted">Latest milestone: ${esc(won[0].toLowerCase())}.</p>` : ''}` : ''}
      ${going.length ? `<div class="section-h"><h2>In progress</h2><a class="small" href="#review">All your courses</a></div><div class="index">${going.map(courseRow).join('')}</div>` : ''}
      <p class="controls shortcuts"><a class="btn" href="${path.id === 'complete' ? '#learn' : `#learn/path/${path.id}`}">Pathway: ${esc(path.name)}</a><a class="btn" href="#repertoire">Repertoire${rep ? `: ${plural(rep, 'opening')}${repDue ? `, ${plural(repDue, 'line')} due` : ''}` : ''}</a><a class="btn" href="#endgames">Endgames${ends ? `: ${ends} played` : ''}</a><a class="btn" href="#my/saved">Saved games and positions${many(kept.length)}</a>${kept.length ? `<a class="btn" href="#analysis/saved/${kept[0][0]}">Latest: ${esc(kept[0][1].name || 'Untitled')}</a>` : ''}</p>`;
    drawCovers();
    mountDaily().catch((e) => { console.error(e); const el = $('#dpb'); if (el) el.parentElement.remove(); });
    if (due.length) mountReview(due).catch((e) => { console.error(e); const el = $('#rvb'); if (el) el.remove(); });
    App.wireSearch();
  }

  // ------------------------------------------------------------ Learn: everything except openings, one shelf at a time
  const learnTabs = (on) => tabs('Learn', [...Object.entries(SHELVES).map(([k, [l]]) => ['#learn/' + k, l]), ['#glossary', 'Glossary']], on);
  function levelBlock(l, n) {
    const r = P.quiz['test/level-' + n], done = App.passed('level-' + n);
    const mine = App.myLevel(), tag = mine === n ? ' <span class="pill solid">Suggested for you</span>' : mine !== null && n > mine ? ' <span class="pill">Needs more experience</span>' : '';
    return `<section class="level" id="level-${n}"><h2>Level ${n}: ${esc(l.name)}${tag}</h2><p class="muted">${esc(l.about)}</p>
      <details><summary>What you will be able to do</summary><ul>${l.goals.map((g) => `<li>${esc(g)}</li>`).join('')}</ul>${n ? `<p class="muted small">Best after level ${n - 1}, or if its test feels easy.</p>` : ''}</details>
      <div class="pathlist">${l.courses.map(([id, why]) => {
        const c = COURSES[byId(id)], tl = totalLines(c), st = courseState(c);
        return `<a class="pathstep" href="${to('c', byId(id))}"><div><h3>${esc(c.name)}${c.plus && !App.premium() ? ' <span class="pill plus">Premium</span>' : ''}</h3><p class="muted small">${esc(why)}</p></div>${st.complete ? '<span class="pill solid">Completed</span>' : `<span class="muted small">${plural(st.all, tl ? 'lesson' : 'game')}</span>`}<span class="bar"><i style="width:${st.pct}%"></i></span></a>`;
      }).join('')}
      <a class="pathstep" href="#test/level-${n}"><div><h3>Level ${n} test</h3><p class="muted small">Questions from every course above. Get ${App.PASS * 100}% right to pass.</p></div><span class="${done ? 'pill solid' : 'muted small'}">${r ? `${done ? 'Passed, ' : 'Best '}${r.best}/${r.total}` : 'Not taken'}</span></a></div></section>`;
  }
  // What to study next, on top of the Learn page
  function nextUp() {
    const next = App.nextStep(), c = next && /^#c\//.test(next.href) && COURSES[byId(next.href.slice(3))], st = c && courseState(c);
    return next ? `<section class="nextup">${c ? `<div class="board" data-cover="${byId(c.id)}" aria-hidden="true"></div>` : ''}<div><p class="muted small">Next for you</p><h2>${esc(next.name)}</h2><p>${esc(next.note)}</p><p class="controls"><a class="btn primary" href="${st?.next || next.href}">${st?.begun ? 'Continue learning' : 'Start'}</a>${App.asked() ? '' : '<a class="btn" href="#rating">Set your rating</a>'}</p></div></section>`
      : `<p class="lead">You have finished your pathway. ${App.myPath().id === 'complete' ? 'Pick any course to go deeper.' : 'Choose another below.'}</p>`;
  }
  const mixed = () => { const r = P.quiz['test/mixed']; return `<a class="pathstep" href="#test/mixed"><div><h3>Mixed test</h3><p class="muted small">Up to 15 questions from the levels you have reached.</p></div><span class="muted small">${r ? `Best ${r.best}/${r.total}` : 'Not taken'}</span></a>`; };
  function viewLearn([shelf = 'path', ...rest], tk) {
    if (!Object.hasOwn(SHELVES, shelf)) return App.missing();
    if (shelf === 'path' && rest[0]) return App.viewPath(`<h1>${SHELVES.path[0]}</h1>${learnTabs('#learn/path')}`, rest[0]);
    const [label, kinds] = SHELVES[shelf];
    if (shelf === 'games') return App.viewLibrary(`<h1>${label}</h1>${learnTabs('#learn/games')}`, rest, tk);
    title(label);
    app.innerHTML = `<h1>${label}</h1>${learnTabs('#learn/' + shelf)}` + (!kinds
      ? `${nextUp()}${App.pathList()}<div class="section-h"><h2>The complete path</h2></div><p class="muted">Five levels in order. Begin at any of them.</p>${LEVELS.map(levelBlock).join('')}<div class="pathlist">${mixed()}</div>`
      : `<div class="index">${COURSES.filter((c) => kinds.includes(c.kind)).map(courseRow).join('')}</div>${shelf === 'tactics' ? '<p style="margin-top:18px"><a class="btn" href="#puzzles">Practise these patterns in puzzles</a></p>' : ''}`);
    drawCovers();
  }

  // ------------------------------------------------------------ Openings
  const GRADES = ['Beginner', 'Elementary', 'Intermediate', 'Advanced', 'Expert'], FAMILIES = ['Open games', 'Semi-open games', 'Closed games', 'Indian defences', 'Flank openings'];
  let centre = '', aim = '', state = '', order = ''; // filters kept until the page is reloaded
  const STATE = { new: ['Not started', (s) => !s.begun && !s.complete], going: ['Studying', (s) => s.begun && !s.complete], done: ['Completed', (s) => s.complete] };
  const ORDER = { name: ['Name', (a, b) => a.name.localeCompare(b.name)], easy: ['Easiest first', (a, b) => GRADES.indexOf(a.level) - GRADES.indexOf(b.level)], size: ['Shortest first', (a, b) => studiesOf(a).length - studiesOf(b).length], pct: ['Most complete', (a, b) => courseState(b).pct - courseState(a).pct], recent: ['Last studied', (a, b) => courseState(b).at - courseState(a).at] };
  function viewOpenings() {
    title('Openings');
    app.innerHTML = `<h1>Openings</h1>${App.openingTabs('#openings')}<div id="lib"></div>`;
    drawOpenings();
  }
  function drawOpenings() {
    const pr = P.prefs, box = $('#lib'), side = pr.side || '', level = pr.level || '', all = COURSES.filter((c) => c.kind === 'opening');
    const list = all.filter((c) => (!side || c.color === side) && (!level || c.level === level) && (!centre || c.centre.includes(centre)) && (!aim || c.aims.includes(aim)) && (!state || STATE[state][1](courseState(c)))), pickOf = (id, label, any, opts, now) => `<span class="labelled"><label class="small muted" for="${id}">${label}</label><select class="field sm" id="${id}"><option value="">${any}</option>${Object.entries(opts).map(([k, [l]]) => `<option value="${k}"${k === now ? ' selected' : ''}>${l}</option>`).join('')}</select></span>`;
    const pick = (id, label, any, key, now) => `<span class="labelled"><label class="small muted" for="${id}">${label}</label><select class="field sm" id="${id}"><option value="">${any}</option>${[...new Set(all.flatMap((c) => c[key]))].sort().map((v) => `<option${v === now ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></span>`;
    box.innerHTML = `<div class="filters"><div class="seg" role="group" aria-label="Your colour">${[['', 'Both colours'], ['w', 'White'], ['b', 'Black']].map(([v, l]) => `<button data-side="${v}" class="${v === side ? 'on' : ''}" aria-pressed="${v === side}">${l}</button>`).join('')}</div>
      <span class="labelled"><label class="small muted" for="lvl">Level</label><select class="field sm" id="lvl"><option value="">Any level</option>${GRADES.filter((l) => all.some((c) => c.level === l)).map((l) => `<option${l === level ? ' selected' : ''}>${l}</option>`).join('')}</select></span>${pick('ctr', 'Pawns', 'Any structure', 'centre', centre)}${pick('aim', 'Your plan', 'Any plan', 'aims', aim)}${pickOf('pst', 'Progress', 'Any progress', STATE, state)}${pickOf('ord', 'Sort by', 'Family', ORDER, order)}<span class="muted small" role="status">${plural(list.length, 'opening')}</span></div>
      ${order && list.length ? `<div class="index">${[...list].sort(ORDER[order][1]).map(courseRow).join('')}</div>` : FAMILIES.map((f) => { const g = list.filter((c) => c.family === f); return g.length ? `<div class="section-h"><h2>${f}</h2><span class="muted small">${g.length}</span></div><div class="index">${g.map(courseRow).join('')}</div>` : ''; }).join('') || '<p class="muted">Nothing matches. Set one of the filters back to Any.</p>'}`;
    $('.seg', box).onclick = (e) => { const b = e.target.closest('[data-side]'); if (b) { pr.side = b.dataset.side; save(); drawOpenings(); $(`[data-side="${pr.side}"]`).focus(); } };
    $('#ctr').onchange = (e) => { centre = e.target.value; drawOpenings(); $('#ctr').focus(); }; $('#aim').onchange = (e) => { aim = e.target.value; drawOpenings(); $('#aim').focus(); };
    $('#pst').onchange = (e) => { state = e.target.value; drawOpenings(); $('#pst').focus(); }; $('#ord').onchange = (e) => { order = e.target.value; drawOpenings(); $('#ord').focus(); };
    $('#lvl').onchange = (e) => { pr.level = e.target.value; save(); drawOpenings(); $('#lvl').focus(); };
    drawCovers();
  }

  // ------------------------------------------------------------ Glossary (#glossary/<term> opens one entry)
  async function viewGlossary([term], tk) {
    title('Glossary');
    App.loading();
    const list = await App.loadGlossary();
    if (tk !== App.token) return;
    if (term) {
      let name = ''; try { name = decodeURIComponent(term).toLowerCase(); } catch (e) {}
      const e = list.find((x) => [x.t, ...(x.also || '').split(', ')].some((y) => y.toLowerCase() === name));
      return e ? viewTerm(e) : App.missing('That term is not in the glossary.');
    }
    app.innerHTML = `<h1>Glossary</h1>${learnTabs('#glossary')}
      <label class="sr" for="gq">Filter terms</label><input class="field" id="gq" type="search" placeholder="Filter terms" autocomplete="off" style="max-width:340px">
      <dl class="glossary">${list.map((e) => `<div data-t="${esc(`${e.t} ${e.also || ''} ${e.m}`.toLowerCase())}"><dt><a href="${App.termLink(e.t)}">${esc(e.t)}</a></dt><dd>${esc(e.m)}</dd></div>`).join('')}</dl><p class="muted" id="gnone" hidden>No term matches.</p>`;
    const filter = () => { const q = $('#gq').value.trim().toLowerCase(); let n = 0; $$('.glossary>div').forEach((d) => { d.hidden = !d.dataset.t.includes(q); n += !d.hidden; }); $('#gnone').hidden = !!n; };
    $('#gq').oninput = filter;
  }
  function viewTerm(e) {
    title(e.t);
    const lessons = (e.in || []).map((x) => App.locate(...x.split('/'))).filter(Boolean).map((a) => `<li><a href="${to('s', a.c, a.h, a.s)}">${esc(App.lessonOf(a.c, a.h, a.s).name)}</a> <span class="muted small">${esc(COURSES[a.c].name)}</span></li>`);
    if (!lessons.length && e.id) lessons.push(`<li><a href="${to('c', byId(e.id))}">${esc(COURSES[byId(e.id)].name)}</a></li>`);
    app.innerHTML = `${App.crumbs([{ t: 'Glossary', h: '#glossary' }, { t: e.t }])}<h1>${esc(e.t.replace(/^(.*), the$/, 'The $1'))}</h1>${e.also ? `<p class="muted">Also called: ${esc(e.also)}</p>` : ''}<p class="lead">${esc(e.m)}</p>
      <div class="term${e.fen ? '' : ' plain'}">${e.fen ? `<figure><div class="boardwrap"><div id="bd" role="img" aria-label="Example position for ${esc(e.t)}"></div></div>
        ${e.moves.length ? '<div class="controls"><button class="btn" id="tb">Back</button><button class="btn primary" id="tn">Play the next move</button><span class="muted" id="tm" role="status"></span></div>' : ''}<figcaption>${App.rich(e.note)}</figcaption></figure>` : ''}
      <section class="about"><h2>In plain words</h2><p>${App.rich(e.how)}</p><h2>Why it matters</h2><p>${App.rich(e.why)}</p>
        <h2>Related terms</h2><p>${e.see.map((t) => `<a href="${App.termLink(t)}">${esc(t.replace(/^(.*), the$/, 'The $1'))}</a>`).join(', ')}</p>${lessons.length ? `<h2>Learn it here</h2><ul>${lessons.join('')}</ul>` : ''}</section></div>`;
    if (!e.fen) return;
    const steps = [{ fen: e.fen }];
    for (const san of e.moves) { const f = steps.at(-1).fen, r = Chess.resolveSan(f, san), a = Chess.name(r.from), b = Chess.name(r.to); steps.push({ fen: Chess.play(f, a, b, r.promo), san, last: [a, b] }); }
    const bd = Chess.Board($('#bd'), { orientation: e.fen.split(' ')[1], interactive: false });
    let n = 0;
    const draw = (anim) => {
      const x = steps[n];
      bd.render(x.fen, n ? { last: x.last, anim } : { ann: { is: e.marks, ia: e.arrows } });
      if (!e.moves.length) return;
      $('#tm').textContent = n ? x.san : ''; $('#tb').disabled = !n; $('#tn').textContent = n === e.moves.length ? 'Start again' : 'Play the next move';
    };
    draw();
    if (e.moves.length) { $('#tn').onclick = () => { n = n === e.moves.length ? 0 : n + 1; if (n) App.moveSound(steps[n].san); draw(!!n); }; $('#tb').onclick = () => { n--; draw(); }; }
  }

  App.view('home', viewHome); App.view('learn', viewLearn); App.view('openings', viewOpenings); App.view('glossary', viewGlossary);
})();
