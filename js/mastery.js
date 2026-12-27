// What the learner can do, judged from their answers: mastery, weak spots, puzzle level, what to do next, pathways, milestones.
// Every topic keeps 30 answers, the latest and some of earlier days (trimHist in sync.js), in P.quiz['skill/<topic>'].hist: [time, score 0 to 1, rating of the puzzle]. All else is worked out from them.
(function () {
  'use strict';
  const { P, $, app, esc, say, DAY, title, save, plural, byId, to, totalLines, passed, PUZZLE_THEMES: PZ } = App;
  const RECENT = 10;

  // ------------------------------------------------------------ topics: eight areas, and the puzzle themes below two of them
  // area -> [name, where to learn it, where to practise it]
  const AREAS = { rules: ['Rules', '#c/chess-basics', '#test/chess-basics'], notation: ['Notation', '#c/chess-basics', '#vision'], vision: ['Board vision', '#c/calculation', '#vision'], tactics: ['Tactics', '#c/tactics-core', '#puzzles/mixed'], calc: ['Calculation', '#c/calculation', '#train/4'], opening: ['Openings', '#c/opening-principles', '#repertoire'], strategy: ['Strategy', '#c/positional-play', '#plans'], endgame: ['Endgames', '#c/endgames-essential', '#endgames'] };
  const AREA_OF = { tactic: 'tactics', calc: 'calc', opening: 'opening', position: 'strategy', endgame: 'endgame', rule: 'rules', notation: 'notation' }; // from the kinds of the mistake log
  const themes = Object.keys(PZ).filter((t) => PUZZLES[t]), under = (area) => themes.filter((t) => (PZ[t][1] === 'Endgames' ? 'endgame' : 'tactics') === area);
  const topic = (k) => (AREAS[k] ? { label: AREAS[k][0], learn: AREAS[k][1], go: AREAS[k][2] } : { label: PZ[k][0], learn: '#c/' + PZ[k][2], go: '#puzzles/' + k });
  // Before these records existed, puzzles only kept the time of the last try, negative when it failed
  function old(t) { const out = []; for (let i = 0, ids = PUZZLE_IDS[t] || ''; i < ids.length; i += 5) { const v = P.puz[ids.slice(i, i + 5)]; if (v) out.push([Math.abs(v) * 1000, v > 0 ? 1 : 0]); } return App.trimHist(out.sort((a, b) => a[0] - b[0])); }
  const own = (k) => P.quiz['skill/' + k]?.hist || (PZ[k] ? old(k) : []);
  const answers = (k) => (AREAS[k] ? App.trimHist([...own(k), ...under(k).flatMap(own)].sort((a, b) => a[0] - b[0])) : own(k));
  // One answer: 1 right without help, 0.5 with a hint or at the second try, 0 wrong
  App.mark = (k, score, rating) => {
    const key = 'skill/' + k, prev = P.quiz[key], hist = own(k), t = Math.max(Date.now(), (hist.at(-1)?.[0] || 0) + 1);
    P.quiz[key] = { best: Math.max(prev?.best || 0, score === 1 && rating ? rating : 0), total: 1, last: t, hist: App.trimHist([...hist, rating ? [t, score, rating] : [t, score]]) }; save();
  };
  App.markKind = (kind, score) => { if (AREA_OF[kind]) App.mark(AREA_OF[kind], score); };

  // ------------------------------------------------------------ mastery: only answers count, never opening a page
  const STATES = ['Not started', 'Learning', 'Practising', 'Developing', 'Proficient', 'Mastered'], mean = (l) => l.reduce((a, x) => a + x, 0) / (l.length || 1);
  const dayOf = (t) => Math.floor((t - new Date(t).getTimezoneOffset() * 6e4) / DAY);
  function judge(h, now = Date.now()) {
    const n = h.length, last = h.slice(-RECENT), acc = mean(last.map((x) => x[1])), days = new Set(h.map((x) => dayOf(x[0]))).size, idle = n ? (now - h[n - 1][0]) / DAY : 0;
    const level = !n ? 0 : n < 4 ? 1 : acc < 0.5 ? 2 : acc < 0.75 || n < 8 || days < 2 ? 3 : acc >= 0.9 && n >= 15 && days >= 4 && h[n - 1][0] - h[0][0] >= 7 * DAY ? 5 : 4;
    return { n, acc, days, level, idle, due: level >= 4 && idle > (level === 5 ? 45 : 21), missed: last.filter((x) => x[1] === 0).length, helped: last.filter((x) => x[1] > 0 && x[1] < 1).length, of: last.length, last: n ? h[n - 1][0] : 0 };
  }
  const skill = App.skill = (k) => { const s = judge(answers(k)); return { ...s, word: s.due ? 'Revision due' : STATES[s.level] }; };
  // Weak: at least five answers, and fewer than six in ten of the recent ones right. The sentence says what was counted.
  App.weak = () => [...Object.keys(AREAS).filter((k) => k !== 'tactics'), ...themes].map((k) => ({ k, ...topic(k), ...skill(k) })).filter((x) => x.of >= 5 && x.acc < 0.6).sort((a, b) => a.acc - b.acc)
    .map((x) => ({ ...x, why: x.k === 'vision' || x.k === 'notation' ? `About ${Math.round(x.acc * 100)}% right in the last ${x.of}.` : `${x.missed ? `You missed ${x.missed} of the last ${x.of}${x.helped ? ` and needed help with ${x.helped}` : ''}` : `You needed help with ${x.helped} of the last ${x.of}`}.` }));

  // ------------------------------------------------------------ puzzle level: moves with results against rated puzzles, never with their number alone
  // The answer to "What is your chess rating?", kept as given and never checked: [id, words, level to begin with, first puzzles]
  const RATINGS = [['new', 'I am an absolute beginner', 0, 600], ['u400', 'Below 400', 1, 600], ['400', '400–799', 1, 800], ['800', '800–1199', 2, 1050], ['1200', '1200–1499', 3, 1350], ['1500', '1500–1799', 3, 1650], ['1800', '1800+', 4, 1900]];
  const START_AT = [700, 900, 1200, 1500, 1800]; // by level, for those who chose one before the rating question existed
  // The last level chosen or suggested, or null
  const chosen = (what) => Object.entries(P.keep).filter(([k, v]) => k.startsWith(what + '/') && v > 0).sort((a, b) => b[1] - a[1])[0]?.[0].slice(what.length + 1);
  const choose = (what, id) => { const k = `${what}/${id}`, top = Math.max(0, ...Object.entries(P.keep).filter(([x]) => x.startsWith(what + '/')).map(([, v]) => Math.abs(v))); P.keep[k] = Math.max(Math.floor(Date.now() / 1000), top + 1); save(); };
  const rating = () => RATINGS.find(([id]) => id === chosen('rating')), myLevel = () => (chosen('rating') ? rating()?.[2] ?? null : chosen('level') ? +chosen('level') : null); // an answer, even "not given", replaces the older choice
  Object.assign(App, { chosen, choose, myLevel, asked: () => !!chosen('rating') });
  function rate(h, r) { let n = 0; for (const [, score, q] of h) if (q) r += (n++ < 6 ? 90 : 32) * (score - 1 / (1 + 10 ** ((q - r) / 400))); return Math.round(Math.max(500, Math.min(2800, r)) / 10) * 10; }
  App.puzzleLevel = (t) => { const all = rate(answers('tactics'), rating()?.[3] || START_AT[myLevel() ?? 1] || 900), h = t ? own(t).filter((x) => x[2]) : []; return h.length >= 5 ? rate(h, all) : all; };
  const rated = () => answers('tactics').filter((x) => x[2]).length;

  // ------------------------------------------------------------ pathways (content/pathways.json) and what each step asks for
  const count = (prefix, ok) => Object.entries(P.quiz).filter(([k, r]) => k.startsWith(prefix) && ok(r, k)).length, live = (t) => Object.values(P.box).filter((x) => x.t === t && !x.gone);
  const ever = (c) => App.keysOf(c).filter((k) => P.lines[k]).length; // lines practised at any time: restarting a course takes no step back
  // measure -> [have, need, link, name]
  const MEASURE = {
    course: (id) => { const c = COURSES[byId(id)]; const ok = passed(id) || P.course[id]?.done, t = Math.ceil(totalLines(c) * 0.8) || 1, d = totalLines(c) ? ever(c) : +App.courseState(c).complete; return [ok ? t : Math.min(d, t), t, to('c', byId(id)), c.name]; },
    test: (id) => [+passed(id), 1, '#test/' + id, id === 'mixed' ? 'Mixed test' : /^level-/.test(id) ? `Level ${id.slice(6)} test` : `Test: ${COURSES[byId(id)].name}`],
    puzzles: (t, n) => [App.puzzleState(t).ever, +n, '#puzzles/' + t, `${n} puzzles: ${PZ[t][0].toLowerCase()}`],
    vision: (n) => [count('vision/', (r) => r.best >= 0.8 * r.total), +n, '#vision', `${n} board vision exercises at 80%`],
    train: (n) => [count('train/', (r, k) => /\d$/.test(k) && r.best >= 0.8 * r.total), +n, '#puzzles', `${n} training stages passed`],
    ends: (n) => [count('end/', (r, k) => k !== 'end/test' && r.best >= 2), +n, '#endgames', `${n} endgames played out well`],
    plans: (n) => [count('plan/', (r) => r.best > 0), +n, '#plans', `${n} planning exercises`],
    guess: (n) => [count('guess/', () => true), +n, '#learn/games', `Guess the moves of ${n} games`],
    rep: (n) => [Object.entries(P.keep).filter(([k, v]) => k.startsWith('rep/') && v > 0).length, +n, '#repertoire', `${plural(+n, 'opening')} in your repertoire`],
    lines: (n) => [Object.entries(P.lines).filter(([k, r]) => (r.box >= 1 || r.mist === 0) && COURSES[byId(k.split('/')[0])]?.kind === 'opening').length, +n, '#repertoire', `${n} opening lines played without a mistake`],
    games: (n) => [live('game').filter((x) => x.review).length, +n, '#analysis', `${plural(+n, 'game')} saved and reviewed`],
    cards: (n) => [live('card').filter((x) => x.box > 0).length, +n, '#my/mistakes', `${n} mistakes put right`],
    skill: (k) => [Math.min(4, skill(k).level), 4, AREAS[k][2], `${AREAS[k][0]}: proficient`],
  };
  const step = ([m, note, level]) => { const [what, ...x] = m.split(':'), [have, need, href, name] = MEASURE[what](...x); return { locked: /^(course|test)$/.test(what) && byId(x[0]) >= 0 && !App.mayRead(byId(x[0])), have: Math.min(have, need), need, href, name, note, level, ok: have >= need }; };
  const WHOLE = { id: 'complete', name: 'The complete path', about: 'Every level in order, from the rules to preparation for tournaments.', steps: LEVELS.flatMap((l, n) => [...l.courses.map(([id, why]) => ['course:' + id, why, n]), ['test:level-' + n, 'Questions from every course of the level.', n]]) };
  const PATHS = [...PATHWAYS, WHOLE], pathOf = (id) => PATHS.find((p) => p.id === id), stepsOf = (p) => p.steps.map(step);
  App.myPath = () => pathOf(chosen('path')) || WHOLE;
  // The first step of the learner's pathway that is not done and open to them; on the complete path, from the learner's level on
  App.nextStep = () => { const path = App.myPath(), from = myLevel() ?? 0; return stepsOf(path).find((x) => !x.ok && !x.locked && !(path === WHOLE && (x.level < from || passed('level-' + x.level)))); };

  // ------------------------------------------------------------ the one question of the start (#rating, and Home on the first visit)
  App.ratingHtml = () => `<h1>What is your chess rating?</h1><p class="lead">A guess is fine. It only suggests where to begin, and you can change it later.</p>
    <div class="ratings" role="group" aria-label="Your chess rating">${RATINGS.map(([id, words]) => `<button class="btn" data-rating="${id}" aria-pressed="${id === chosen('rating')}">${words}${id === 'new' ? '<small>No experience or rating needed</small>' : ''}</button>`).join('')}</div>`;
  App.view('rating', () => {
    title('Your rating');
    const next = rating() && App.nextStep();
    app.innerHTML = `<div class="setup">${App.ratingHtml()}${next ? `<p role="status">Start with <b>${esc(next.name)}</b>. ${esc(next.note)}</p><p class="controls"><a class="btn primary" href="${next.href}">Open it</a><a class="btn" href="#learn">See all courses</a></p>` : ''}</div>`;
  });
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-rating]'); if (!b) return; choose('rating', b.dataset.rating); App.redraw('Saved.'); });
  App.pathList = () => `<div class="section-h"><h2>Pathways</h2></div><p class="muted small">Follow one subject from start to finish. Change at any time.</p><div class="themegrid">${PATHWAYS.map((p) => { const s = stepsOf(p), n = s.filter((x) => x.ok).length; return `<a class="themecard" href="#learn/path/${p.id}"><div><b>${esc(p.name)}</b><div class="muted small">${esc(p.about)}</div></div><span class="muted small">${App.myPath() === p ? 'Yours, ' : ''}${n}/${s.length}</span></a>`; }).join('')}</div>`;
  App.viewPath = (head, id) => {
    const p = pathOf(id); if (!p || p === WHOLE) return App.missing('There is no such pathway.');
    const s = stepsOf(p), next = s.find((x) => !x.ok && !x.locked), mine = App.myPath() === p, after = pathOf(p.after);
    title(p.name); const again = [...App.weak(), ...App.fading()].slice(0, 3), waiting = App.dueLines().length + App.dueCards().length;
    app.innerHTML = `${head}<h2 class="pathname">${esc(p.name)}</h2><p class="lead">${esc(p.about)}</p>
      <p class="controls">${next ? `<a class="btn primary" href="${next.href}">${s[0] === next ? 'Start' : 'Go on'}: ${esc(next.name)}</a>` : ''}<button class="btn" id="mine"${mine ? ' disabled' : ''}>${mine ? 'This is your pathway' : 'Make this my pathway'}</button></p>
      <div class="about two"><div><h2>What you will be able to do</h2><ul>${p.goals.map((g) => `<li>${esc(g)}</li>`).join('')}</ul></div><div><h2>Before you start</h2><p>${esc(p.needs)}</p><h2>When it is finished</h2><p>When every step below is done: courses by practising four lines in five or passing the test, tests at ${App.PASS * 100}%.${after ? ` After it, <a href="#learn/path/${after.id}">${esc(after.name.toLowerCase())}</a> fits well.` : ''}</p></div></div>
      <ol class="pathlist steplist">${s.map((x) => `<li><a class="pathstep" href="${x.href}"><div><h3>${esc(x.name)}${x.locked ? ' <span class="pill plus">Premium</span>' : ''}</h3><p class="muted small">${esc(x.note)}</p></div><span class="${x.ok ? 'pill solid' : 'muted small'}">${x.ok ? 'Done' : `${x.have}/${x.need}`}</span><span class="bar"><i style="width:${Math.round((100 * x.have) / x.need)}%"></i></span></a></li>`).join('')}</ol>
      <div class="section-h"><h2>Worth revising</h2></div>${again.length ? `<ul class="replist">${again.map((x) => `<li class="reprow"><a href="${x.go}">${esc(x.label)}</a><span class="muted small">${esc(x.why || 'You knew this well, but have not practised it for a while.')}</span></li>`).join('')}</ul>` : ''}<p class="muted small">${waiting ? `<a href="#review">${plural(waiting, 'item')} due for review</a>` : again.length ? 'Nothing is due in <a href="#review">Review</a>.' : 'Nothing yet. Weak topics and what is due for review appear here as you practise.'}</p>`;
    $('#mine').onclick = () => { choose('path', id); App.viewPath(head, id); say(`${p.name} is your pathway now.`); $('h2.pathname').tabIndex = -1; $('h2.pathname').focus({ preventScroll: true }); };
  };

  // ------------------------------------------------------------ what to do today, and why
  const date = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  App.fading = () => [...Object.keys(AREAS), ...themes].map((k) => ({ k, ...topic(k), ...skill(k) })).filter((x) => x.due).sort((a, b) => b.idle - a.idle);
  App.today = () => {
    const out = [], lines = App.dueLines(), cards = App.dueCards(), late = [...lines.map((x) => P.lines[x.key].due), ...cards.map(([, c]) => c.due)].filter((t) => t < Date.now() - 7 * DAY).length;
    if (lines.length + cards.length) out.push(['#review', `Review ${plural(lines.length + cards.length, 'item')}`, `${[lines.length && plural(lines.length, 'line'), cards.length && plural(cards.length, 'mistake')].filter(Boolean).join(' and ')} ${lines.length + cards.length === 1 ? 'is' : 'are'} due.${late ? ` ${late} ${late === 1 ? 'has' : 'have'} waited over a week.` : ''}`]);
    const [w] = App.weak(); if (w) out.push([w.go, `Work on ${w.label.toLowerCase()}`, w.why]);
    if (!App.asked() && P.last) out.push(['#rating', 'What is your chess rating?', 'One question. It decides where you start.']);
    const path = App.myPath(), next = App.nextStep(); if (next) out.push([next.href, next.name, `Next on ${path === WHOLE ? 'the complete path' : `your pathway, ${path.name.toLowerCase()}`}. ${next.note}`]);
    const [f] = App.fading(); if (f) out.push([f.go, `Refresh ${f.label.toLowerCase()}`, `You knew this well, but last practised it on ${date(f.last)}.`]);
    return out.slice(0, 4);
  };
  const pill = (s) => `<span class="pill ${s.due ? 'due' : s.level >= 4 ? 'solid' : ''}">${s.word}</span>`;
  const row = (k) => { const s = skill(k), t = topic(k); return `<li class="skillrow"><a href="${t.go}">${esc(t.label)}</a><span class="bar" aria-hidden="true"><i style="width:${s.level * 20}%"></i></span>${pill(s)}</li>`; };
  App.skillList = () => `<ul class="skills">${Object.keys(AREAS).map(row).join('')}</ul>`;

  // ------------------------------------------------------------ milestones: each says what was shown, and is kept with its date in P.keep['won/<id>']
  const best = (k) => { const r = P.quiz[k]; return r ? r.best / r.total : 0; }, solid = () => Object.values(P.lines).filter((r) => r.box >= 3).length;
  const MILES = () => [
    ['line', 'First line played from memory without a mistake', Object.values(P.lines).some((r) => r.box >= 0 && r.mist === 0)], ['solid10', 'Ten lines still right after a week', solid() >= 10], ['solid50', 'Fifty lines still right after a week', solid() >= 50],
    ['puz50', 'Fifty different puzzles solved', App.puzzleState().solved >= 50], ['puz300', 'Three hundred different puzzles solved', App.puzzleState().solved >= 300], ['streak', 'Ten answers in a row right in one theme', themes.some((t) => { const h = own(t).slice(-10); return h.length === 10 && h.every((x) => x[1] === 1); })],
    ['fix10', 'Ten mistakes put right', live('card').filter((x) => x.box > 0).length >= 10], ['fix3', 'A mistake solved again after two weeks', live('card').some((x) => x.box >= 5)],
    ['end10', 'Ten endgames played out without a slip', count('end/', (r, k) => k !== 'end/test' && r.best === 3) >= 10], ['endtest', 'Every position right in the endgame test', best('end/test') === 1], ['guess', 'Four in five points for the moves of a master game', count('guess/', (r) => r.best >= 0.8 * r.total) > 0], ['plan10', 'Ten plans chosen well', count('plan/', (r, k) => !k.startsWith('plan/game') && r.best === r.total) >= 10],
    ...LEVELS.map((l, n) => ['level' + n, `Level ${n} test passed: ${l.name.toLowerCase()}`, passed('level-' + n)]), ...Object.entries(AREAS).map(([k, [name]]) => ['area-' + k, `${name} mastered`, skill(k).level === 5]),
    ...COURSES.filter((c) => totalLines(c)).map((c) => ['course-' + c.id, `${c.name}: every line practised`, ever(c) === totalLines(c)]), ...PATHWAYS.map((p) => ['path-' + p.id, `Pathway finished: ${p.name.toLowerCase()}`, stepsOf(p).every((x) => x.ok)]),
  ];
  App.milestones = () => { // [text, time], the latest first
    const all = MILES(); let fresh = false;
    for (const [id, , ok] of all) if (ok && !P.keep['won/' + id]) { P.keep['won/' + id] = Math.floor(Date.now() / 1000); fresh = true; }
    if (fresh) save();
    return all.filter(([id]) => P.keep['won/' + id] > 0).map(([id, text]) => [text, P.keep['won/' + id] * 1000]).sort((a, b) => b[1] - a[1]);
  };

  // ------------------------------------------------------------ the progress page (#my/progress)
  App.myPages.progress = App.myPages.activity = () => {
    title('Progress');
    const l = App.activity(), miles = App.milestones(), weak = App.weak(), today = dayOf(Date.now()), on = new Set(l.map(([d]) => dayOf(d + DAY / 2))), days = Array.from({ length: 14 }, (_, i) => today - 13 + i), n = days.filter((d) => on.has(d)).length;
    const top = Math.max(0, ...themes.map((t) => P.quiz['skill/' + t]?.best || 0)), all = rated(), quizzes = (k, x) => plural(x, k).replace('quizs', 'quizzes');
    app.innerHTML = `${App.studyTabs('#my/progress')}<h1>Progress</h1>
      <p class="lead">${l.length ? 'What your answers show you know, and what needs work.' : 'Solve puzzles or drill lines to see what you know.'}</p>
      ${App.skillList()}
      ${weak.length ? `<div class="section-h"><h2>Needs work</h2></div><ul class="replist">${weak.slice(0, 6).map((x) => `<li class="reprow"><a href="${x.go}">${esc(x.label)}</a><span class="muted small">${x.why}</span><a class="btn sm" href="${x.learn}">Lessons</a><a class="btn sm" href="${x.go}">Practise</a></li>`).join('')}</ul>` : ''}
      <details class="chapter"><summary>${App.ic('right')}<h2>Every puzzle theme</h2></summary><ul class="skills">${themes.map(row).join('')}</ul></details>
      <details class="chapter"><summary>${App.ic('right')}<h2>What the words mean</h2></summary><dl class="prof"><div><dt>Learning</dt><dd>Fewer than four answers so far.</dd></div><div><dt>Practising, Developing</dt><dd>Under half, or under three quarters, of the last ten right. An answer with a hint counts half. Developing also means there are too few answers, or all on one day.</dd></div><div><dt>Proficient</dt><dd>Three in four right, over at least eight answers on two days.</dd></div><div><dt>Mastered</dt><dd>Nine in ten right, over fifteen answers on four days, a week or more apart.</dd></div><div><dt>Revision due</dt><dd>You were proficient or better, but have not practised it for three weeks (six when mastered).</dd></div></dl></details>
      ${all >= 5 ? `<p>Puzzle level: about <b>${App.puzzleLevel()}</b>, estimated from your last ${plural(all, 'rated puzzle')}.${top ? ` Hardest solved without help: <b>${top}</b>.` : ''}</p>` : ''}
      ${miles.length ? `<div class="section-h"><h2>Milestones</h2></div><ul class="replist">${miles.slice(0, 12).map(([t, at]) => `<li class="reprow"><span style="flex:1">${esc(t)}</span><span class="muted small">${date(at)}</span></li>`).join('')}</ul>` : ''}
      ${l.length ? `<div class="section-h"><h2>Days</h2></div><p>You studied on <b>${n}</b> of the last 14 days. Rest days cost nothing: the schedule waits for you.</p><div class="days" aria-hidden="true">${days.map((d) => `<i${on.has(d) ? ' class="on"' : ''}></i>`).join('')}</div>
      <ul class="replist">${l.slice(0, 30).map(([d, x]) => `<li class="reprow"><b>${date(d)}</b><span>${Object.entries(x).map(([k, c]) => quizzes(k, c)).join(', ')}</span></li>`).join('')}</ul><p class="small muted">Each item counts once, on the day you last did it.</p>` : ''}`;
  };

  // ------------------------------------------------------------ learning preferences (#prefs)
  App.view('prefs', () => {
    title('Learning preferences');
    const pick = (id, label, note, opts, now) => `<div class="prefrow"><label for="${id}"><b>${label}</b><span class="muted small">${note}</span></label><select class="field sm" id="${id}">${opts.map(([v, t]) => `<option value="${v}"${String(now) === String(v) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></div>`;
    app.innerHTML = `<div class="setup"><h1>Learning preferences</h1><p class="muted">How Rookery teaches you. Colours and sound are under Settings, top right.</p>
      ${pick('pfRating', 'Your chess rating', 'Your own estimate. Sets where courses and puzzles start.', [['none', 'Not given'], ...RATINGS.map(([id, words]) => [id, words])], chosen('rating') || 'none')}
      ${pick('pfPath', 'Pathway', 'Decides the next step on your home page.', PATHS.map((p) => [p.id, p.name]), App.myPath().id)}
      ${pick('pfPzl', 'Puzzle difficulty', 'Following your results keeps about two in three solvable.', Object.entries(App.PUZZLE_LEVELS).map(([k, [l]]) => [k, l]), P.prefs.pzl || '')}
      ${pick('pfHints', 'Hints', 'Without them, puzzles and questions show no hint button.', [['', 'Offer hints'], ['off', 'No hints']], P.prefs.hints || '')}
      ${pick('pfDaily', 'Lines in one review', 'The rest waits for the next one.', [[10, '10'], [25, '25'], [50, '50']], P.prefs.daily || 25)}
      <p class="controls"><a class="btn" href="#data">Save, load or erase your progress</a></p></div>`;
    $('.setup').onchange = ({ target: { id, value } }) => { if (id === 'pfRating') choose('rating', value); else if (id === 'pfPath') choose('path', value); else { P.prefs[{ pfPzl: 'pzl', pfHints: 'hints', pfDaily: 'daily' }[id]] = id === 'pfDaily' ? +value : value; save(); } say('Saved.'); };
  });
  App.judge = judge; App.rate = rate; // for tools/smoke.js
})();
