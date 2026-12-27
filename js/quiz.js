// Questions: the practice of one lesson (#q/course/lesson), and tests on a chapter, a course or a level (#test/...).
(function () {
  'use strict';
  const { P, $, $$, app, esc, plain, MY0, title, save, to, setLast, shuffle, crumbs, sound, moveSound, byId, oneOf, PASS } = App;
  const { parseFen, name: sqName, Board } = Chess;
  const kind = (q) => (q.type === 'MOVE_QUIZ' ? 'move' : q.type === 'spot the square' ? 'squares' : 'mc');
  const LABEL = { move: 'Play the move', squares: 'Find the squares', mc: 'Choose the answer' };

  // items: [{ q, side?, from? }]. In a test every question gets one attempt and no hint, and `from` says which lesson to revise.
  // A wrong answer goes into the mistake log (site/js/mylog.js), with the question unless it is "find the move"
  const areaOf = (item) => item.area || (item.at && App.kindOf(COURSES[item.at[0]], COURSES[item.at[0]].chapters[item.at[1]].studies[item.at[2]].id));
  function log(q, item, k, you) {
    if (!item.at) return;
    const [c, h, s] = item.at, course = COURSES[c], st = course.chapters[h].studies[s], r = k === 'move' && Chess.resolveSan(q.fen, q.answerText), why = (k === 'mc' ? q.expl[q.answer] : q.expl[q.answer] || q.expl['*']) || '';
    App.slip({ fen: q.fen, ...(r ? { want: [sqName(r.from) + sqName(r.to) + (r.promo || '').toLowerCase(), ...(q.alt || [])], you } : { q: q.prompt, ans: k === 'mc' ? q.options.find((o) => o.k === q.answer)?.t : q.answerText.replace(/-(?=[a-h][1-8])/g, ', ') }), why, kind: App.kindOf(course, st.id), name: st.name, href: to('s', c, h, s) });
  }
  function run({ heading, path, items, back, backLabel, key, test, again }) {
    let pool = items, i = 0, results = [], answered = false, tries = 0, marks = [], first = '', helped = false, retry = false, qHandler = null;
    const shell = (inner) => { app.innerHTML = `${crumbs(path)}<h1 class="sr">${esc(heading)}</h1>${inner}`; };

    function show() {
      if (i >= pool.length) return summary();
      const { q, side } = pool[i], k = kind(q), white = parseFen(q.fen).turn === 'w';
      answered = false; tries = 0; marks = []; first = ''; helped = false;
      shell(`<div class="qlayout">
        <div><div class="boardwrap"><div id="bd"></div></div></div>
        <div>
          <div class="progress" style="display:flex;gap:12px;align-items:center;font-size:.8rem;color:var(--muted)"><span class="qtype">${LABEL[k]}</span><div class="bar" style="flex:1"><i style="width:${Math.round((100 * i) / pool.length)}%"></i></div><span>${i + 1}/${pool.length}</span></div>
          <div class="prompt">${esc(q.prompt)}</div>
          <div id="area"></div>${q.hint && !test && P.prefs.hints !== 'off' ? '<div class="controls" style="margin-top:10px"><button class="btn sm" id="hint">Hint</button></div>' : ''}<div id="res" aria-live="polite"></div><div class="controls" style="margin-top:14px">${App.reportButton('btn sm')}</div>
        </div></div>`);
      const bd = Board($('#bd'), { orientation: App.bottom(side || (white ? 'w' : 'b')), interactive: k !== 'mc' });
      $('#bd').classList.toggle('interactive', k !== 'mc');
      if (k === 'mc') $('#bd').setAttribute('role', 'img');
      $('#bd').setAttribute('aria-label', `Quiz position. ${white ? 'White' : 'Black'} to move.`);
      const draw = (extra = {}) => bd.render(q.fen, { marks, ...extra });
      draw();
      if ($('#hint')) $('#hint').onclick = (e) => { helped = true; e.target.parentElement.outerHTML = `<div class="msg info" role="status" style="margin-top:12px">${esc(q.hint)}</div>`; };
      const finish = (ok, html, part) => { // part: right, but not at the first try
        answered = true; results[i] = { ok, item: pool[i] };
        const area = !retry && areaOf(pool[i]), score = ok ? (helped ? 0.5 : 1) : part ? 0.5 : 0;
        if (area === 'vision') App.mark(area, score); else if (area) App.markKind(area, score);
        if (!ok) log(q, pool[i], k, first); else if (!retry) App.gradeCard(App.cardId(q.fen, k === 'move' ? '' : q.prompt), true);
        sound(ok ? 'good' : 'wrong');
        $('#hint')?.remove();
        $('#res').innerHTML = `${html}<div class="controls" style="margin-top:14px"><button class="btn primary lg" id="nx">${i + 1 >= pool.length ? 'See results' : 'Next question'} <kbd>Enter</kbd></button></div>`;
        $('#nx').onclick = () => { i++; show(); };
        $('#nx').focus();
      };
      const done = (ok, extraDraw) => {
        const counted = ok && tries === 0, exp = q.expl[q.answer] || q.expl['*'] || '';
        draw({ ann: q.ann, ...(extraDraw || {}) });
        finish(counted, `<div class="msg ${counted ? 'good' : ok ? 'info' : 'bad'}" style="margin-top:12px"><b>${counted ? 'Correct!' : ok ? 'Correct, but not on the first try.' : 'Answer: ' + esc(q.answerText.replace(/-(?=[a-h][1-8])/g, ', '))}</b>${exp ? `<div style="margin-top:6px">${esc(exp)}</div>` : ''}</div>`, ok);
      };
      const onEnter = (e) => { if (answered && e.key === 'Enter') $('#nx')?.click(); };

      if (k === 'mc') {
        $('#area').innerHTML = `<div class="opts">${q.options.map((o) => `<button class="opt" data-k="${o.k}"><span class="k">${o.k}</span><span>${esc(o.t)}</span></button>`).join('')}</div>`;
        const pick = (kk) => {
          if (answered) return;
          const ok = kk === q.answer;
          $$('.opt').forEach((b) => {
            const o = b.dataset.k, why = q.expl[o]; b.disabled = true;
            b.classList.toggle('right', o === q.answer);
            b.classList.toggle('wrong', o === kk && !ok);
            if (why && (o === q.answer || o === kk)) b.querySelector('span:last-child').insertAdjacentHTML('beforeend', `<span class="why">${esc(why)}</span>`);
          });
          draw({ ann: q.ann });
          finish(ok, `<div class="msg ${ok ? 'good' : 'bad'}" style="margin-top:12px"><b>${ok ? 'Correct!' : `Not right. The answer is ${esc(q.answer)}.`}</b></div>`);
        };
        $$('.opt').forEach((b) => (b.onclick = () => pick(b.dataset.k)));
        qHandler = (e) => {
          const o = q.options['1234567'.indexOf(e.key)] || q.options.find((x) => e.key.length === 1 && x.k === e.key.toUpperCase());
          if (!answered && o) pick(o.k); else onEnter(e);
        };
      } else if (k === 'move') {
        const exp = Chess.resolveSan(q.fen, q.answerText), answer = [sqName(exp.from), sqName(exp.to)];
        $('#area').innerHTML = `<div class="msg info">Play the move on the board <span class="muted">(${white ? 'White' : 'Black'} to move)</span>.</div><div class="controls" style="margin-top:10px"><button class="btn sm" id="giveup">Show answer</button></div>`;
        const reveal = () => { tries++; done(false, { last: answer, arrows: [[...answer, 'good']] }); };
        const attempt = (from, to, promo) => {
          hand.clear();
          if (answer[0] === from && answer[1] === to && (exp.promo || '').toLowerCase() === promo) { moveSound(q.answerText); return done(true, { last: [from, to], anim: true }); }
          if (q.alt?.some((u) => u.slice(0, 4) === from + to)) { draw(); $('#res').innerHTML = '<div class="msg info" style="margin-top:12px">That’s a good move too, but there is another one to find.</div>'; return; }
          if (test) { first = from + to + promo; return reveal(); }
          tries++; first ||= from + to + promo; sound('wrong');
          draw({ wrong: to }); const mate = Chess.explain.mateInOne(Chess.play(q.fen, from, to, promo || null));
          const el = $('#bd'); el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
          $('#res').innerHTML = `<div class="msg bad" style="margin-top:12px">Not quite.${mate ? ` It allows <b>${esc(mate)}</b>, which is mate.` : ''} Try again${tries >= 2 ? ' or show the answer' : ''}.</div>`;
          setTimeout(() => !answered && draw(), 500);
        };
        $('#giveup').onclick = () => !answered && reveal();
        const hand = App.mover(bd, { fen: () => q.fen, turn: () => (answered ? null : white ? 'w' : 'b'), move: attempt, draw: () => draw({ selected: hand.sel, dots: hand.dots }) });
        qHandler = onEnter;
      } else {
        const want = q.answerText.split('-').map((s) => s.trim());
        $('#area').innerHTML = `<div class="msg info">Click ${want.length === 1 ? 'the square' : `the <b>${want.length}</b> squares`} on the board, then check.</div>
          <div class="controls" style="margin-top:10px"><button class="btn primary" id="chk">Check</button><button class="btn sm" id="clr">Clear</button><button class="btn sm" id="giveup">Show answer</button></div>`;
        const reveal = () => { tries++; marks = []; done(false, { marks: want }); };
        bd.onSquare = (sq, how) => { if (answered || how === 'click') return; marks = marks.includes(sq) ? marks.filter((x) => x !== sq) : [...marks, sq]; draw(); };
        $('#clr').onclick = () => { if (!answered) { marks = []; draw(); } };
        $('#chk').onclick = () => {
          if (answered) return;
          if (marks.length === want.length && want.every((s) => marks.includes(s))) { marks = []; return done(true, { marks: want }); }
          if (test) return reveal();
          tries++; sound('wrong'); $('#res').innerHTML = `<div class="msg bad" style="margin-top:12px">Not quite.${marks.length !== want.length ? ` Pick exactly ${want.length}.` : ''} Try again or show the answer.</div>`;
        };
        $('#giveup').onclick = () => !answered && reveal();
        qHandler = onEnter;
      }
    }

    function summary() {
      const ok = results.filter((r) => r.ok).length, missed = results.filter((r) => !r.ok).map((r) => r.item), pass = ok >= PASS * pool.length;
      if (!retry) {
        const prev = P.quiz[key], old = prev && test ? prev.best / prev.total : 0; // tests can differ in length: keep the better share
        P.quiz[key] = test ? { ...(old > ok / pool.length ? prev : { best: ok, total: pool.length }), last: Date.now() } : { best: Math.max(prev ? prev.best : 0, ok), total: pool.length, last: Date.now() };
        save();
      }
      qHandler = null;
      const topics = new Map();
      if (test) for (const { ok: good, item: { from } } of results) { const t = topics.get(from.topic) || { ok: 0, n: 0, lessons: new Map() }; t.n++; t.ok += good; if (!good) t.lessons.set(from.href, from.name); topics.set(from.topic, t); }
      const verdict = test && retry ? 'These were the questions you missed. Take a new test to pass.' : test ? (pass ? 'Passed. Move on when you are ready.' : `You need ${Math.ceil(PASS * pool.length)} to pass. Revise the lessons below, then try again.`) : ok === pool.length ? 'Flawless.' : ok / pool.length > 0.7 ? 'Solid. A little review will finish the job.' : 'Worth another pass through the lines.';
      shell(`<div class="card" style="max-width:640px;margin:20px auto;text-align:center;padding:30px">
        <div class="qtype">${test ? esc(heading) : 'Quiz complete'}</div><div class="score">${ok}<span class="muted" style="font-size:1.4rem"> / ${pool.length}</span></div>
        <p class="muted">${verdict}</p>
        <div class="qdots" style="justify-content:center;margin:12px 0 22px">${results.map((r) => `<i class="${r.ok ? 'ok' : 'no'}"></i>`).join('')}</div>
        ${topics.size ? `<div class="topics">${[...topics].sort((a, b) => a[1].ok / a[1].n - b[1].ok / b[1].n).map(([t, x]) => `<div><b>${esc(t)}</b><span class="muted">${x.ok} of ${x.n}</span>${x.lessons.size ? `<p class="small">Revise: ${[...x.lessons].map(([h, n]) => `<a href="${h}">${esc(n)}</a>`).join(', ')}</p>` : ''}</div>`).join('')}</div>` : ''}
        <div class="controls" style="justify-content:center">
          ${missed.length ? `<button class="btn primary" id="rm">Retry ${missed.length} missed</button>` : ''}
          <button class="btn" id="ra">${test ? 'Take a new test' : 'Restart quiz'}</button><a class="btn" href="${back}">${backLabel}</a></div></div>`);
      if (missed.length) $('#rm').onclick = () => { pool = missed; i = 0; results = []; retry = true; show(); };
      $('#ra').onclick = async () => { const tk = App.token; let next; try { next = await again(); } catch (e) { if (tk === App.token) App.toast('The questions did not load. Check your connection and try again.'); return; } if (tk !== App.token) return; pool = next; i = 0; results = []; retry = false; show(); };
    }

    // a focused "Next" button handles its own Enter; don't also advance from here
    const onKey = (e) => { if (qHandler && plain(e) && !e.target.closest('.pop') && !(e.key === 'Enter' && e.target.closest('button,a'))) qHandler(e); };
    document.addEventListener('keydown', onKey);
    App.cleanup = () => document.removeEventListener('keydown', onKey);
    show();
  }

  App.runTest = run; // the recall test (site/js/explorer.js)
  const sideOf = (course) => (course.kind === 'opening' ? course.color : undefined);

  async function viewQuiz({ c, h, s: si }, tk) {
    App.loading();
    if (c >= MY0) return App.missing();
    const course = COURSES[c], study = (await App.loadChapter(c, h)).studies[si];
    if (tk !== App.token) return;
    title(`Quiz · ${study.name}`);
    if (!study.quizzes.length) return App.missing('That lesson has no questions.');
    const back = to('s', c, h, si), items = study.quizzes.map((q) => ({ q, side: sideOf(course), at: [c, h, si] }));
    setLast(back, study.name);
    run({ heading: `Quiz · ${study.name}`, path: [App.section(course), { t: course.name, h: to('c', c) }, { t: study.name, h: back }, { t: 'Quiz' }], items, back, backLabel: 'Back to the lesson', key: App.sk(c, h, si), again: () => shuffle(items) });
  }

  // ------------------------------------------------------------ tests
  const MIN = 5, SIZE = { chapter: 10, course: 15, level: 20 };
  App.canTest = (counts) => counts.reduce((a, b) => a + b, 0) >= MIN;
  // Questions drawn evenly from every topic, so a long chapter cannot crowd out the others.
  function draw(all, size) {
    const topics = new Map();
    for (const x of shuffle(all)) { if (!topics.has(x.from.topic)) topics.set(x.from.topic, []); topics.get(x.from.topic).push(x); }
    const out = [], piles = shuffle([...topics.values()]);
    while (out.length < size && piles.some((p) => p.length)) for (const p of piles) if (p.length && out.length < size) out.push(p.pop());
    return shuffle(out);
  }
  // Tests over the whole path: n questions from each group of courses, each from a chapter picked at random.
  async function sample(groups) {
    const picks = groups.flatMap(({ courses, n, topic }) => shuffle(courses.filter(App.mayRead).flatMap((c) => COURSES[c].chapters.map((ch, h) => ({ c, h, topic: topic || (courses.length > 1 ? COURSES[c].name : ch.title), any: ch.studies.some((s) => s.quizzes) })))).filter((x) => x.any).slice(0, n));
    return Promise.all(picks.map(async ({ c, h, topic }) => {
      const { s, si, q } = oneOf((await App.loadChapter(c, h)).studies.flatMap((s, si) => s.quizzes.map((q) => ({ s, si, q }))));
      return { q, side: sideOf(COURSES[c]), at: [c, h, si], from: { topic, name: s.name, href: to('s', c, h, si) } };
    }));
  }
  const pathCourses = (l) => l.courses.map(([x]) => byId(x));
  const WIDE = {
    mixed: ['Mixed test', async () => { const top = LEVELS.findIndex((_, n) => !App.passed('level-' + n)); return shuffle(await sample([{ courses: [...new Set(LEVELS.slice(0, top < 0 ? LEVELS.length : top + 1).flatMap(pathCourses))], n: SIZE.course }])); }],
  };
  async function viewTest([id, lesson], tk) {
    if (id === 'diagnostic') return location.replace('#rating'); // the old placement test
    App.loading();
    if (Object.hasOwn(WIDE, id || '') && !lesson) {
      const [heading, again] = WIDE[id], items = await again();
      if (tk !== App.token) return;
      title(heading);
      return run({ heading, path: [{ t: 'Learning path', h: '#learn' }, { t: heading }], items, again, back: '#learn', backLabel: 'Back to the path', key: 'test/' + id, test: true });
    }
    const n = /^level-(\d)$/.exec(id || '')?.[1], level = n && LEVELS[n], at = !n && id && App.locate(id, lesson);
    if (!level && (!at || at.c >= MY0)) return App.missing('That test does not exist.');
    const courses = level ? level.courses.map(([x]) => byId(x)).filter(App.mayRead) : [at.c], what = level ? 'level' : lesson ? 'chapter' : 'course', all = [];
    for (const c of courses) for (const [h, meta] of COURSES[c].chapters.entries()) {
      if (what === 'chapter' && h !== at.h) continue;
      const ch = await App.loadChapter(c, h);
      ch.studies.forEach((s, si) => s.quizzes.forEach((q) => all.push({ q, side: sideOf(COURSES[c]), at: [c, h, si], from: { topic: level && courses.length > 1 ? COURSES[c].name : what === 'chapter' ? s.name : meta.title, name: s.name, href: to('s', c, h, si) } })));
    }
    if (tk !== App.token) return;
    if (all.length < MIN) return App.missing('There are not enough questions here for a test yet.');
    const course = COURSES[courses[0]], heading = level ? `Level ${n} test` : lesson ? `${course.chapters[at.h].title}: chapter test` : `${course.name}: course test`;
    title(heading);
    const back = level ? '#learn' : to('c', at.c), again = () => draw(all, SIZE[what]);
    run({ heading, path: [level ? { t: 'Learning path', h: back } : App.section(course), ...(level ? [] : [{ t: course.name, h: back }]), { t: heading }], items: again(), again, back, backLabel: level ? 'Back to the path' : 'Back to the course', key: `test/${id}${lesson ? '/' + lesson : ''}`, test: true });
  }

  App.view('q', viewQuiz); App.view('test', viewTest);
})();
