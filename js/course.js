// A course's contents, and the page of one lesson.
(function () {
  'use strict';
  const { P, $, $$, app, esc, ic, plural, byId, to, sk, lk, title, setLast, studiesOf, lineCount, doneIn, totalLines, gamesIn, crumbs, section, sideTag, gameLine, courseRow, drawCovers, resolveLine, fmtTokens, paras, PATH, MY0 } = App;
  const { Board } = Chess;

  // openings whose typical middlegames are taught in a particular lesson course
  const LESSON_FOR = { 'attacking-the-king': ['kings-gambit', 'danish-gambit', 'smith-morra', 'blackmar-diemer', 'grand-prix-attack', 'sicilian-najdorf', 'jobava-london', 'birds-opening', 'dutch-defence'], 'pawn-structures': ['queens-gambit-declined', 'queens-gambit-accepted', 'french-defence', 'kings-indian-defence', 'nimzo-indian', 'alapin-sicilian', 'modern-benoni', 'benko-gambit', 'semi-slav', 'slav-defence', 'tarrasch-defence'], 'checkmate-patterns': ['italian-game', 'kings-gambit', 'danish-gambit', 'bishops-opening', 'colle-system', 'scotch-game', 'philidor', 'latvian', 'trompowsky'] };
  function relatedTo(me) {
    const find = (ids) => ids.map((id) => COURSES[byId(id)]).filter((x) => x && x !== me);
    if (me.kind !== 'opening') { const at = PATH.findIndex(([id]) => id === me.id); return find([...PATH.slice(at + 1, at + 3).map(([id]) => id), ...(LESSON_FOR[me.id] || []).slice(0, 2)]); }
    const kin = COURSES.filter((x) => x !== me && x.kind === 'opening' && x.family === me.family && x.color === me.color).slice(0, 2);
    return [...kin, ...find([Object.keys(LESSON_FOR).find((k) => LESSON_FOR[k].includes(me.id)) || 'positional-play', ...(gamesIn(me) ? [] : ['master-games'])])];
  }

  const testOf = (course, ch) => `#test/${course.id}${ch ? '/' + ch.studies[0].id : ''}`;
  const testRow = (name, href) => { const key = href.slice(6), r = P.quiz['test/' + key]; return `<a class="studyrow test" href="${href}"><span class="nm">${name}</span><span class="${App.passed(key) ? 'pill solid' : 'muted small'}">${r ? `${App.passed(key) ? 'Passed, ' : 'Best '}${r.best}/${r.total}` : 'Not taken'}</span></a>`; };

  function viewCourse({ c }, tk) {
    if (c >= MY0) return location.replace('#my/' + (c - MY0));
    const course = COURSES[c], all = studiesOf(course);
    title(course.name);
    if (App.mayRead(c)) setLast(to('c', c), course.name);
    const st = App.courseState(course), tl = totalLines(course), done = doneIn(course, all), games = gamesIn(course), themes = Object.entries(App.PUZZLE_THEMES).filter(([t, x]) => PUZZLES[t] && (course.kind === 'opening' ? t === 'opening' : x[2] === course.id));
    app.innerHTML = `${crumbs([section(course), { t: course.name }])}
      <header class="coursehead"><div><h1>${esc(course.name)}</h1>
        ${course.blurb ? `<p class="blurb">${esc(course.blurb)}</p>` : ''}
        <div class="facts">${App.planTag(course)}${course.kind === 'opening' ? sideTag(course.color) : ''}${[course.level, course.family, course.eco, tl && `${tl} lines`, games && plural(games, course.kind === 'games' ? 'game' : 'model game')].filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join('')}</div>
        <div class="controls">${!App.mayRead(c) ? `<a class="btn primary" href="#premium/${course.id}">What Premium includes</a>` : st.complete ? '' : `<a class="btn primary" href="${st.begun ? st.next : to('s', c, 0, 0)}">${st.begun ? 'Continue learning' : 'Start course'}</a>`}${st.have && App.mayRead(c) ? App.restartButton(course) : ''}</div>
        <p class="muted small">${st.complete ? `Completed${st.when ? ` ${App.day(st.when)}` : ''}. ` : ''}${st.lessons} of ${plural(st.all, course.kind === 'games' ? 'game' : 'lesson')} done${tl ? `, ${done} of ${tl} lines practised` : ''}.</p></div>
        <div class="board" data-cover="${c}"></div></header>
      ${App.mayRead(c) ? '' : '<p class="note info">The lessons need Premium. Below is what the course covers.</p>'}
      ${course.goals && !st.begun ? `<div class="about"><h2>What you will learn</h2><ul>${course.goals.map((g) => `<li>${esc(g)}</li>`).join('')}</ul></div>` : ''}
      ${course.kind === 'opening' ? '<div id="prof"></div>' : ''}
      ${course.chapters.map((ch, h) => {
        const nl = lineCount(ch.studies);
        return `<details class="chapter" ${h === 0 ? 'open' : ''}>
          <summary>${ic('right')}<h2>${esc(ch.title)}</h2><span class="meta">${nl ? `<span>${doneIn(course, ch.studies)}/${nl} lines</span><span>${plural(ch.studies.length, 'lesson')}</span>` : `<span>${plural(ch.studies.length, 'game')}</span>`}</span></summary>
          <div class="studies">${ch.studies.map((s, si) => `<a class="studyrow" href="${to('s', c, h, si)}"><span class="nm">${esc(s.name)}${s.game ? `<div class="muted small">${esc(gameLine(s.game))}</div>` : ''}</span>
              <span class="muted small">${s.game ? '' : plural(s.ids.length, 'line')}${s.quizzes ? `${s.game ? '' : ', '}${s.quizzes} to solve` : ''}${s.sheets ? `, ${plural(s.sheets, 'worksheet')}` : ''}</span>${s.game ? '' : `<span class="bar"><i style="width:${Math.round((100 * doneIn(course, [s])) / s.ids.length)}%"></i></span>`}</a>`).join('')}${course.kind !== 'games' && App.canTest(ch.studies.map((s) => s.quizzes)) ? testRow('Chapter test', testOf(course, ch)) : ''}</div></details>`;
      }).join('')}
      ${App.canTest(all.map((s) => s.quizzes)) ? testRow('Course test', testOf(course)) : ''}
      ${themes.length ? `<div class="section-h"><h2>Practise it</h2></div><div class="themegrid">${themes.map(([t, x]) => `<a class="themecard" href="#puzzles/${t}"><b>${x[0]}</b><span class="muted small">${App.puzzleCount(t)} puzzles</span></a>`).join('')}</div>` : ''}
      <div class="section-h"><h2>${course.kind === 'opening' ? 'Goes well with' : 'Study next'}</h2></div>
      <div class="index" id="rel">${relatedTo(course).map(courseRow).join('')}</div>`;
    drawCovers();
    if (course.kind === 'opening') App.loadProfiles().then((all) => { if (tk === App.token && all[course.id]) $('#prof').innerHTML = `<details class="chapter"><summary>${ic('right')}<h2>Aims, plans and structures</h2></summary>${App.profileHtml(all[course.id])}</details>`; }).catch(() => {});
  }

  // The written parts of a lesson: headers in the content file (tools/AUTHORING.md). `about` comes before the lines, `after` behind them.
  const list = (head, items, line = esc) => (items ? `<div><h2>${head}</h2><ul>${items.map((x) => `<li>${line(x)}</li>`).join('')}</ul></div>` : '');
  function about(st) {
    const needs = (st.needs || []).map((n) => {
      const at = App.locate(...n.split('/'));
      return at ? `<a href="${at.h === undefined ? to('c', at.c) : to('s', at.c, at.h, at.s)}">${esc(at.h === undefined ? COURSES[at.c].name : COURSES[at.c].chapters[at.h].studies[at.s].name)}</a>` : '';
    }).filter(Boolean).join(', ');
    const link = (t, label) => `<a href="${App.termLink(t)}" data-term="${esc(t)}">${label}</a>`, left = new Map((st.terms || []).map((t) => [t.replace(/, the$| \(.*\)$/, '').toLowerCase(), t]));
    const re = left.size && new RegExp(`\\b(${[...left.keys()].sort((a, b) => b.length - a.length).join('|')})\\b`, 'gi');
    // the first mention of each term in the explanation opens its meaning on the spot
    const linked = (x) => { const h = App.rich(x); return re ? h.replace(re, (m) => { const k = m.toLowerCase(), t = left.get(k); left.delete(k); return t ? link(t, m) : m; }) : h; };
    const text = (st.why ? `<h2>Why it matters</h2><p>${App.rich(st.why)}</p>` : '') + (st.explain ? `<h2>How it works</h2>${st.explain.map((x) => `<p>${linked(x)}</p>`).join('')}` : '')
      + (st.terms ? `<p class="small muted">Words to know: ${st.terms.map((t) => link(t, esc(t.replace(/^(.*), the$/, 'The $1')))).join(', ')}</p>` : '');
    const side = list('You will learn to', st.goals) + (needs ? `<div><h2>Best after</h2><p>${needs}</p></div>` : '');
    return text || side ? `<section class="about${text && side ? ' two' : ''}">${text ? `<div>${text}</div>` : ''}${side ? `<div>${side}</div>` : ''}</section>` : '';
  }
  function after(st) {
    const parts = list('Common mistakes', st.mistakes, (x) => { const [wrong, why] = x.split(' = '); return why ? `<b>${App.rich(wrong)}.</b> ${App.rich(why)}` : App.rich(x); }) + list('Remember', st.summary, App.rich);
    return parts && `<section class="about two">${parts}</section>`;
  }

  // A term in a lesson shows its meaning under the paragraph; a second click closes it. Opening a new tab still works.
  document.addEventListener('click', async (e) => {
    const a = e.target.closest('a[data-term]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    e.preventDefault();
    const open = $('#word'), same = open?.dataset.t === a.dataset.term, tk = App.token;
    open?.remove();
    if (same) return;
    const x = await App.loadGlossary().then((l) => l.find((y) => y.t === a.dataset.term)).catch(() => null);
    if (!x) return void (location.hash = a.hash);
    if (tk !== App.token || $('#word')) return;
    a.closest('p').insertAdjacentHTML('afterend', `<div class="msg info" id="word" role="status" data-t="${esc(x.t)}"><b>${esc(x.t)}.</b> ${esc(x.m)} <a href="${a.hash}">Example and more</a></div>`);
  });

  const sheetLink = (study, href, key) => { // straight to the first worksheet not tried yet
    const l = study.sheets || [], tried = l.map((x) => !!P.quiz[`sheet/${key}/${x.id}`]), n = tried.filter(Boolean).length;
    return l.length ? `<a class="btn" href="${href}/${Math.max(0, tried.indexOf(false))}">${plural(l.length, 'worksheet')}${n ? `, ${n} done` : ''}</a>` : '';
  };
  async function viewStudy({ c, h, s: si }, tk) {
    if (c >= MY0) return location.replace('#my/' + (c - MY0));
    const course = COURSES[c];
    App.loading();
    const ch = await App.loadChapter(c, h);
    if (tk !== App.token) return;
    const study = ch.studies[si], quiz = to('q', c, h, si), q = P.quiz[sk(c, h, si)];
    title(study.name);
    setLast(to('s', c, h, si), study.name);
    const top = crumbs([section(course), { t: course.name, h: to('c', c) }, { t: ch.title }, { t: study.name }]);
    if (study.game) {
      const g = study.game, L = resolveLine(study, 0), key = study.quizzes.length, guessed = P.quiz[`guess/${sk(c, h, si)}`];
      app.innerHTML = `${top}<h1>${esc(study.name)}</h1>
        <div class="gamecard"><div class="board" id="gb"></div><div>
          <p class="players">${sideTag('w').replace('White', esc(g.w))}<br>${sideTag('b').replace('Black', esc(g.b))}</p>
          <div class="facts"><span>${esc([g.at, g.y].filter(Boolean).join(' '))}</span><span>${g.r === '1-0' ? 'White won' : g.r === '0-1' ? 'Black won' : 'Draw'} in ${Math.ceil(L.moves.length / 2)} moves</span></div>
          ${L.intro ? `<div style="max-width:62ch;margin-top:14px">${paras(L.intro)}</div>` : ''}
          <p class="controls"><a class="btn primary" href="${to('l', c, h, si, 0, 'study')}">Play through the game</a>${key ? `<a class="btn" href="${to('guess', c, h, si)}">Guess the moves${guessed ? `, best ${guessed.best}/${guessed.total}` : ''}</a>` : ''}${App.saveButton(`s/${sk(c, h, si)}`)}</p></div></div><div id="gmore"></div>${about(study)}<p class="muted small">Game score: ${/^classics\//.test(study.source) ? 'PGN Mentor' : 'Lichess masters database'}. Notes written for this site.</p>${App.noteHtml(to('s', c, h, si))}`; App.noteBind(to('s', c, h, si), study.name);
      App.gameInfo(sk(c, h, si), L, [c, h, si]).then((x) => { if (tk === App.token) $('#gmore').innerHTML = x; }).catch(() => {}); // the page is complete without it
      const at = L.moves[Math.floor(L.moves.length * 0.6)];
      return void Board($('#gb'), { orientation: L.side || course.color }).render(at.f);
    }
    const next = ch.studies[si + 1] ? [h, si + 1] : course.chapters[h + 1] ? [h + 1, 0] : null;
    app.innerHTML = `${top}
      <div class="pagehead">
        <div><h1>${esc(study.name)}</h1><div class="muted">${esc(course.level)}, ${plural(study.lines.length, 'line')}${study.quizzes.length ? ` and ${plural(study.quizzes.length, 'question')}` : ''}${study.minutes ? `, about ${plural(study.minutes, 'minute')}` : ''}</div></div>
        <div class="controls"><a class="btn primary" href="${to('l', c, h, si, 0, 'study')}">Start lesson</a><button class="btn" id="drillAll">Drill all lines</button>
        ${study.quizzes.length ? `<a class="btn" href="${quiz}">Practice questions${q ? `, best ${q.best}/${q.total}` : ''}</a>` : ''}${sheetLink(study, to('sheet', c, h, si), sk(c, h, si))}${App.saveButton(`s/${sk(c, h, si)}`)}</div>
      </div>
      ${about(study)}
      <div class="grid lines" style="margin-top:20px">
        ${study.lines.map((_, li) => {
          const L = resolveLine(study, li), st = App.lineStatus(lk(c, h, si, li)), final = L.moves[L.moves.length - 1].f;
          return `<div class="card linecard"><div class="th"><div class="board" data-fen="${course.kind === 'opening' ? final : L.start}" data-side="${L.side || course.color}"></div>
            <div><b>Line ${li + 1}</b> <span class="pill ${st}">${st}</span>${L.name ? `<div class="varname">${esc(L.eco)} ${esc(L.name)}</div>` : ''}${course.kind === 'opening' ? `<div class="mvs">${esc(fmtTokens(L.tokens))}</div>` : `<div class="mvs">${(L.side || course.color) === 'w' ? 'White' : 'Black'} plays, ${plural(L.moves.length, 'move')}</div>`}</div></div>
            ${L.par >= 0 && course.kind === 'opening' ? `<div class="shared-note">Branches from line ${L.par + 1} after move ${((L.k - 1) >> 1) + 1}${L.k % 2 ? '' : '…'}</div>` : ''}
            <div class="acts"><a class="btn sm" href="${to('l', c, h, si, li, 'study')}">Study</a><a class="btn sm" href="${to('l', c, h, si, li, 'drill')}">Drill</a></div></div>`;
        }).join('')}
      </div>${after(study)}${App.noteHtml(to('s', c, h, si))}
      <p class="controls onward"><span id="egs" hidden></span>${study.puzzles && PUZZLES[study.puzzles] ? `<a class="btn" href="#puzzles/${study.puzzles}">Puzzles: ${App.PUZZLE_THEMES[study.puzzles][0].toLowerCase()}</a>` : ''}${next ? `<a class="btn" href="${to('s', c, ...next)}">Next lesson: ${esc(course.chapters[next[0]].studies[next[1]].name)}</a>` : ''}${App.canTest(ch.studies.map((s) => s.quizzes.length)) ? `<a class="btn" href="${testOf(course, course.chapters[h])}">Test on this chapter</a>` : ''}</p>`;
    $$('.linecard .board', app).forEach((el) => Board(el, { orientation: el.dataset.side }).render(el.dataset.fen));
    if (course.kind === 'endgames') App.loadEndgames().then((all) => { if (tk === App.token) $('#egs').outerHTML = Object.entries(all).filter(([, x]) => x[3] === `${course.id}/${study.id}`).map(([id, x]) => `<a class="btn" href="#endgames/${id}">Play it out: ${esc(x[4])}</a>`).join(''); }).catch(() => {});
    App.noteBind(to('s', c, h, si), study.name);
    $('#drillAll').onclick = () => App.startSession(study.lines.map((_, l) => ({ c, h, s: si, l })), study.name, to('s', c, h, si));
  }

  App.view('c', viewCourse); App.view('s', viewStudy);
})();
