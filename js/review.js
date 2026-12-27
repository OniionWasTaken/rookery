// Review: what is due, the courses being studied, the ones completed, and saved lessons. #review/lines: practised lines and sessions of your own choice.
(function () {
  'use strict';
  const { P, $, app, esc, ic, say, plural, day, byId, courseState, section, MY0, DAY, title, to, shuffle, allLines, dueLines, startSession } = App;

  const reviewTabs = (on) => App.tabs('Review', [['#review', 'Courses'], ['#review/lines', 'Practised lines']], on);
  const late = (l) => { const n = l.filter((t) => t < Date.now() - 7 * DAY).length; return n ? `, ${n} waiting over a week` : ''; };

  // ------------------------------------------------------------ courses
  let kind = '', sort = 'recent'; // kept until the page is reloaded
  const SORTS = { recent: ['Last studied', (a, b) => b.st.at - a.st.at], more: ['Most complete', (a, b) => b.st.pct - a.st.pct], less: ['Least complete', (a, b) => a.st.pct - b.st.pct], name: ['Name', (a, b) => a.c.name.localeCompare(b.c.name)] };
  const restartButton = App.restartButton = (c) => `<button class="btn" data-restart="${c.id}">Restart course</button>`;
  function card({ c, st }) {
    const href = to('c', byId(c.id)), earlier = st.before.length ? ` Also completed ${st.before.map(day).join(', ')}.` : '', lessons = `${st.lessons} of ${plural(st.all, 'lesson')}`;
    return `<li class="mycourse"><div class="board" data-cover="${byId(c.id)}" aria-hidden="true"></div><div><h3><a href="${href}">${esc(c.name)}</a></h3>
      <p class="muted small">${esc(section(c).t)}. ${st.complete ? `Completed${st.when ? ` ${day(st.when)}` : ''}.` : `${lessons}.${st.at ? ` Last studied ${day(st.at)}.` : ''}${st.from ? ` Started ${day(st.from)}.` : ''}`}${earlier}</p>
      ${st.complete && st.have === st.units ? '' : `<div class="pct"><span class="bar"><i style="width:${st.pct}%"></i></span><b>${st.pct}%</b></div>`}</div>
      <div class="controls">${st.complete ? `<a class="btn" href="${href}">Review course</a>` : `<a class="btn primary" href="${st.next}">Continue learning</a>`}${st.have ? restartButton(c) : ''}</div></li>`;
  }
  function drawCourses() {
    const mine = COURSES.filter((c, i) => App.mayRead(i)).map((c) => ({ c, st: courseState(c) })).filter((x) => x.st.begun || x.st.complete), kinds = [...new Set(mine.map((x) => section(x.c).t))].sort();
    if (!kinds.includes(kind)) kind = '';
    const list = mine.filter((x) => !kind || section(x.c).t === kind).sort(SORTS[sort][1]), going = list.filter((x) => !x.st.complete), done = list.filter((x) => x.st.complete), next = App.nextStep(), any = (f) => mine.some((x) => x.st.complete === f);
    $('#courses').innerHTML = `${mine.length > 1 ? `<div class="filters"><span class="labelled"><label class="small muted" for="ckind">Category</label><select class="field sm" id="ckind"><option value="">All categories</option>${kinds.map((k) => `<option${k === kind ? ' selected' : ''}>${esc(k)}</option>`).join('')}</select></span>
        <span class="labelled"><label class="small muted" for="csort">Sort by</label><select class="field sm" id="csort">${Object.entries(SORTS).map(([k, [l]]) => `<option value="${k}"${k === sort ? ' selected' : ''}>${l}</option>`).join('')}</select></span></div>` : ''}
      <div class="section-h"><h2>Currently studying</h2>${going.length ? `<span class="muted small">${going.length}</span>` : ''}</div>
      ${going.length ? `<ul class="mycourses">${going.map(card).join('')}</ul><p class="muted small">A lesson counts once you have drilled all its lines.</p>` : any(false) ? '<p class="muted">Nothing in this category. Choose All categories.</p>'
        : `<p class="muted">${any(true) ? 'You have finished every course you started.' : 'You have not started a course yet.'}</p><p class="controls">${next ? `<a class="btn primary" href="${next.href}">Start: ${esc(next.name)}</a>` : ''}<a class="btn" href="#openings">Choose an opening</a></p>`}
      <div class="section-h"><h2>Completed</h2>${done.length ? `<span class="muted small">${done.length}</span>` : ''}</div>
      ${done.length ? `<ul class="mycourses">${done.map(card).join('')}</ul>` : `<p class="muted">${any(true) ? 'Nothing in this category. Choose All categories.' : 'Courses you finish stay here, with the date.'}</p>`}`;
    for (const [id, set] of [['#ckind', (v) => { kind = v; }], ['#csort', (v) => { sort = v; }]]) if ($(id)) $(id).onchange = (e) => { set(e.target.value); drawCourses(); $(id).focus(); };
    App.drawCovers();
  }
  // Restarting asks first and says what it changes. Works on this page and on the page of a course.
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-restart]'); if (!b) return;
    const box = b.closest('.controls'), was = box.innerHTML, c = COURSES[byId(b.dataset.restart)];
    box.innerHTML = `<div class="ask" role="group" aria-label="Restart ${esc(c.name)}"><p><b>Restart ${esc(c.name)}?</b> Its progress goes back to 0%. Completion dates, notes and your review schedule stay.</p><button class="btn primary" data-yes>Restart</button><button class="btn" data-no>Keep my progress</button></div>`;
    $('[data-no]', box).onclick = () => { box.innerHTML = was; $('[data-restart]', box).focus(); };
    $('[data-yes]', box).onclick = () => { App.restart(c.id); App.redraw(`${c.name} starts again from 0%.`); };
    $('[data-no]', box).focus();
  });

  function viewReview([page]) {
    if (page === 'lines') return viewLines();
    if (page) return App.missing();
    title('Review');
    const cards = App.dueCards(), due = dueLines(), { missed } = App.puzzleState(), fading = App.fading(), saved = App.savedLessons();
    const ends = Object.entries(P.quiz).filter(([k, r]) => k.startsWith('end/') && k !== 'end/test' && r.last < Date.now() - (r.best === 3 ? 30 : 3) * DAY).sort((a, b) => a[1].last - b[1].last);
    const rows = [
      due.length && [plural(due.length, 'line'), `${due.slice(0, 3).map((x) => x.name).filter((x, i, l) => l.indexOf(x) === i).join(', ')}${due.length > 3 ? ' and more' : ''}${late(due.map((x) => P.lines[x.key].due))}`, `<button class="btn primary" id="goDue">Start review</button>`],
      cards.length && [plural(cards.length, 'mistake'), `Positions and questions you got wrong${late(cards.map(([, c]) => c.due))}`, '<a class="btn primary" href="#my/practise">Try them</a>'],
      missed && [plural(missed, 'missed puzzle'), 'They stay here until you solve them', '<a class="btn" href="#puzzles/missed">Solve them</a>'],
      ends.length && [plural(ends.length, 'endgame'), 'Played some time ago, or not without a slip', `<a class="btn" href="#endgames/${esc(ends[0][0].slice(4))}">Play one again</a>`],
      ...fading.slice(0, 3).map((x) => [x.label, 'You knew this well, but have not practised it for a while', `<a class="btn" href="${x.go}">Refresh</a>`]),
    ].filter(Boolean);
    app.innerHTML = `<h1>Review</h1>${reviewTabs('#review')}
      <div class="section-h"><h2>Due today</h2></div>
      ${rows.length ? `<ul class="replist duelist">${rows.map(([a, b, c]) => `<li class="reprow"><div style="flex:1 1 220px"><b>${esc(a)}</b><div class="muted small">${esc(b)}</div></div>${c}</li>`).join('')}</ul>` : '<p class="muted">Nothing is due. Practised lines return here on time.</p>'}
      <div id="courses"></div>
      <div class="section-h"><h2>Saved for review</h2>${saved.length > 6 ? `<a class="small" href="#my/saved">All ${saved.length}</a>` : ''}</div>
      ${saved.length ? `<ul class="replist">${saved.slice(0, 6).map((x) => `<li class="reprow"><a href="${x.href}">${esc(x.name)}</a><span class="muted small">${esc(x.course)}</span>${App.saveButton(x.key).replace('class="btn"', 'class="btn sm"')}</li>`).join('')}</ul>` : '<p class="muted">Press Save on a lesson to keep it here.</p>'}`;
    if ($('#goDue')) $('#goDue').onclick = () => startSession(due.slice(0, P.prefs.daily || 25), 'Due review', '#review');
    drawCourses();
  }

  // ------------------------------------------------------------ practised lines, sessions of your own, the schedule
  function viewLines() {
    title('Practised lines');
    const all = allLines(), practised = all.filter((x) => P.lines[x.key]), week = Date.now() - 7 * DAY, seen = practised.filter((x) => P.lines[x.key].last > week).length;
    app.innerHTML = `<h1>Review</h1>${reviewTabs('#review/lines')}
      <div class="section-h"><h2>Your own session</h2></div>
      <div class="controls"><label class="sr" for="rvWhat">What to practise</label><select class="field sm" id="rvWhat" style="flex:none">${practised.length ? '<option value="old">Lines I have practised</option>' : ''}<option value="open">Any opening line</option><option value="less">Any lesson line</option>${Object.values(P.box).some((x) => x.t === 'card' && !x.gone) ? '<option value="cards">All my mistakes</option>' : ''}<option value="puz">Mixed puzzles</option></select>
        <label class="sr" for="rvSize">How many</label><select class="field sm" id="rvSize" style="flex:none">${[5, 10, 20, 40].map((n) => `<option${n === 10 ? ' selected' : ''}>${n}</option>`).join('')}</select><button class="btn" id="goOwn">Start</button></div>
      <details class="chapter" style="margin-top:24px"><summary>${ic('right')}<h2>How the schedule works</h2></summary><div class="about"><p>Something you get right comes back after 1 day, then 2, 4, 8, 16, 32 and 64. Something you get wrong comes back within hours and starts again.</p><ul><li>Repeating it on the same day does not move it up, and neither does a line that needed a hint.</li><li>A puzzle you missed waits with the missed puzzles until you solve it. From then on its position comes back like everything else.</li><li>Still knowing it after twice the wait moves it up two steps.</li><li>What you have missed three times or more comes back in about two thirds of the time.</li><li>An answer after a hint or a second try counts as half in <a href="#my/progress">your progress</a>.</li></ul><p>Nothing is lost when you take a break. The list waits, and you can do as much of it as you like.</p></div></details>
      <div class="section-h"><h2>Practised lines</h2>${practised.length ? `<span class="muted small">${plural(seen, 'line')} in the last 7 days</span>` : ''}</div>${practised.length ? `<div class="card" style="padding:0;overflow:hidden">${practised.sort((a, b) => P.lines[a.key].due - P.lines[b.key].due).slice(0, 60).map((x) => {
        const r = P.lines[x.key], st = App.lineStatus(x.key);
        return `<a class="studyrow" href="${to('l', x.c, x.h, x.s, x.l, 'drill')}"><span class="nm">${x.c >= MY0 ? 'My study' : esc(COURSES[x.c].name)}: ${esc(x.name)}, line ${x.l + 1}</span><span class="pill ${st}">${st}</span><span class="muted small">${r.due <= Date.now() ? 'due' : 'in ' + Math.max(1, Math.round((r.due - Date.now()) / DAY)) + 'd'}</span></a>`;
      }).join('')}</div>${practised.length > 60 ? `<p class="small muted">The 60 due first, of ${practised.length}.</p>` : ''}` : '<p class="muted">Drill a line in any course and it appears here.</p>'}`;
    $('#goOwn').onclick = () => {
      const what = $('#rvWhat').value, kindOf = (x) => x.c >= MY0 || COURSES[x.c].kind === 'opening';
      if (what === 'cards') location.hash = '#my/practise/all'; else if (what === 'puz') location.hash = '#puzzles/mixed';
      else startSession(shuffle(what === 'old' ? practised : all.filter((x) => kindOf(x) === (what === 'open'))).slice(0, +$('#rvSize').value), 'Your own session', '#review/lines');
    };
  }

  App.view('review', viewReview);
})();
