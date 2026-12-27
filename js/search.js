// Search: the box on the home page shows the best few of each kind, #search/<words> shows all of them with filters.
(function () {
  'use strict';
  const { P, $, app, esc, ic, plural, byId, to, title, surname } = App;
  const LEVELS_OF = ['Beginner', 'Elementary', 'Intermediate', 'Advanced', 'Expert'];
  // kind -> [label, how many the home page shows]; the order is the order of the results
  const KIND = { term: ['Glossary', 2], course: ['Courses', 4], lesson: ['Lessons', 5], line: ['Opening variations', 5], endgame: ['Endgame positions', 2], plan: ['Planning exercises', 2], puzzle: ['Puzzles', 3], game: ['Annotated games', 3], mine: ['Your own', 3] };
  let made = null; // the site's own content, put together at the first search
  const item = (kind, href, name, sub, hay, level, c) => ({ kind, href, name, sub, hay: hay.toLowerCase().replace(/defen[cs]e/g, 'defence defense'), level, topic: COURSES[c] && App.section(COURSES[c]).t }); // c: the course it belongs to
  const uk = (s) => s.toLowerCase().replace(/defense/g, 'defence');
  async function index() {
    let whole = true; // a file that does not load costs its own results only, and is asked for again at the next search
    const part = (load, none) => load().catch(() => { whole = false; return none; });
    const [names, glossary, ends, plans, lib] = await Promise.all([part(App.loadNames, []), part(App.loadGlossary, []), part(App.loadEndgames, {}), part(App.loadPlans, { tasks: {}, games: {} }), part(App.loadGames, { games: {} })]);
    const known = (k) => lib.games[k] || [], level = (i) => ['Elementary', 'Intermediate', 'Advanced'][i], of = (ref) => byId(ref.split('/')[0]), levelOf = (ref) => COURSES[of(ref)]?.level, terms = {};
    for (const e of glossary) for (const l of e.in || []) terms[l] = `${terms[l] || ''} ${e.t} ${e.also || ''}`; // a lesson is found by the terms it teaches
    const all = [
      ...glossary.map((e) => item('term', App.termLink(e.t), e.t, e.m, `${e.t} ${e.also || ''}`, undefined, byId((e.in?.[0] || e.id).split('/')[0]))),
      ...COURSES.map((c) => item('course', to('c', byId(c.id)), c.name, `Course, ${c.level || ''}`, `${c.name} ${c.family || ''} ${c.eco || ''} ${c.blurb || ''}`, c.level, byId(c.id))),
      ...COURSES.flatMap((co, c) => co.chapters.flatMap((ch, h) => ch.studies.map((s, si) => {
        if (!s.game) return item('lesson', to('s', c, h, si), s.name, `${co.name}, ${ch.title}`, `${s.name} ${ch.title} ${co.name}${terms[`${co.id}/${s.id}`] || ''}`, co.level, c);
        const k = known(`${co.id}/${s.id}`), g = s.game;
        return item('game', to('s', c, h, si), s.name, `${surname(g.w)} – ${surname(g.b)}, ${g.y}`, `${s.name} ${g.w} ${g.b} ${g.at} ${g.y} game ${k[1] || ''} ${[...(k[2] || []), ...(k[3] || []), ...(k[4] || []), k[5] || '', k[7] || ''].join(' ')}`, level(k[6]), c);
      }))),
      ...names.map(([n, eco, c, h, s, l]) => item('line', to('l', c, h, s, l, 'study'), n, `${eco}, ${COURSES[c].name}, line ${l + 1}`, `${n} ${eco}`, COURSES[c].level, c)),
      ...Object.entries(ends).map(([id, x]) => item('endgame', '#endgames/' + id, x[4], `${x[0]}, ${x[1] === 'win' ? 'to win' : 'to hold'}`, `${x[4]} ${x[0]} endgame ${x[5]} ${x[7]}`, levelOf(x[3]), of(x[3]))),
      ...Object.entries(plans.tasks).map(([id, t]) => item('plan', '#plans/' + id, t[3], t[0], `${t[3]} ${t[0]} plan`, levelOf(t[2]), of(t[2]))), ...Object.entries(plans.games).map(([id, g]) => item('plan', '#plans/game/' + id, g[2], 'A whole game, one plan', `${g[2]} ${g[3]} plan`, levelOf(g[0]), of(g[0]))),
      ...Object.entries(App.PUZZLE_THEMES).filter(([t]) => PUZZLES[t]).map(([t, x]) => item('puzzle', '#puzzles/' + t, x[0], plural(App.puzzleCount(t), 'puzzle'), `${x[0]} ${x[1]} puzzles`, levelOf(x[2]), of(x[2]))),
    ];
    if (whole) made = all;
    return all;
  }
  const mine = () => [
    ...Object.entries(P.my.items).map(([id, st]) => item('mine', '#my/' + id, st.name, 'Your study', [st.name, ...st.lines.flatMap((l) => [l.intro, ...l.moves.map((m) => m.c)])].join(' '))),
    ...Object.entries(P.box).filter(([, x]) => !x.gone && x.t !== 'card' && x.t !== 'mark').map(([id, x]) => item('mine', x.t === 'note' ? x.href || '#my/notes' : '#analysis/saved/' + id, x.name || (x.t === 'note' ? x.text.slice(0, 60) || 'Note' : 'Untitled'), { game: 'Your game', pos: 'Your position', note: 'Your note' }[x.t], `${x.name || ''} ${x.folder || ''} ${x.note || ''} ${x.text || ''} ${x.t === 'game' ? x.pgn.replace(/[^a-z ]+/gi, ' ') : ''}`)),
  ];
  // Every word must occur; names that hold the words come first
  async function find(words) {
    const terms = words.toLowerCase().split(/\s+/).filter(Boolean); if (!terms.length) return [];
    const site = made || await index();
    const order = Object.keys(KIND), ours = terms.map(uk), top = (x) => { const n = uk(x.name); return n === ours.join(' ') ? 0 : n.startsWith(ours[0]) ? 1 : ours.every((t) => n.includes(t)) ? 2 : 3; };
    return [...site, ...mine()].filter((x) => terms.every((t) => x.hay.includes(t))).map((x) => [x, top(x)]).sort((a, b) => order.indexOf(a[0].kind) - order.indexOf(b[0].kind) || a[1] - b[1]).map(([x]) => x);
  }
  const row = (x) => `<a class="studyrow" href="${esc(x.href)}"><span class="nm">${esc(x.name)}<div class="muted small">${esc(x.sub)}</div></span><span class="muted">${ic('right')}</span></a>`;
  const NONE = 'Try an opening, a player, a term such as opposition, or an ECO code such as C57.';

  App.wireSearch = () => {
    $('#q').onfocus = () => { if (!made) index().catch(() => {}); };
    const link = () => '#search/' + encodeURIComponent($('#q').value.trim());
    $('#q').onkeydown = (e) => { if (e.key === 'Enter' && $('#q').value.trim()) location.hash = link(); };
    $('#q').oninput = async (e) => {
      const typed = e.target.value, box = $('#res'); if (!typed.trim()) return box.classList.remove('show');
      let all; try { all = await find(typed); } catch (err) { all = null; }
      if (!box.isConnected || $('#q').value !== typed) return;
      const few = (all || []).filter(((n) => (x) => (n[x.kind] = (n[x.kind] || 0) + 1) <= KIND[x.kind][1])({}));
      box.innerHTML = few.length ? few.map(row).join('') + (all.length > few.length ? `<a class="studyrow" href="${link()}"><span class="nm"><b>All ${all.length} results</b></span></a>` : '') : `<div class="muted small" style="padding:14px 18px">${all ? `Nothing matches. ${NONE}` : 'The search could not be loaded. Check your connection and try again.'}</div>`;
      box.classList.add('show');
    };
  };

  App.view('search', async ([words = ''], tk) => {
    try { words = decodeURIComponent(words); } catch (e) { words = ''; }
    title('Search'); App.loading(); if (!made) await index(); if (tk !== App.token) return;
    let kind = '', level = '', topic = '', turn = 0;
    app.innerHTML = `<h1>Search</h1><div class="search">${ic('search')}<input id="q" type="search" aria-label="Search the whole site" value="${esc(words)}" autocomplete="off" spellcheck="false"></div>
      <p class="controls filters"><label class="sr" for="sk">Kind</label><select class="field sm" id="sk"></select><label class="sr" for="sl">Level</label><select class="field sm" id="sl"><option value="">Any level</option>${LEVELS_OF.map((l) => `<option>${l}</option>`).join('')}</select><label class="sr" for="st">Topic</label><select class="field sm" id="st"><option value="">Any topic</option>${[...new Set(COURSES.map((c) => App.section(c).t))].map((t) => `<option>${t}</option>`).join('')}</select><span class="muted small" id="sn" role="status"></span></p><div id="hits"></div>`;
    const show = async () => {
      const mineNow = ++turn, all = (await find($('#q').value)).filter((x) => (!level || !x.level || x.level === level) && (!topic || !x.topic || x.topic === topic)); // a term has no level, and your own things have no topic either
      if (mineNow !== turn || !$('#hits')) return;
      const n = {}; for (const x of all) n[x.kind] = (n[x.kind] || 0) + 1; if (kind && !n[kind]) kind = '';
      $('#sk').innerHTML = `<option value="">Everything (${all.length})</option>${Object.entries(KIND).filter(([k]) => n[k]).map(([k, [l]]) => `<option value="${k}"${k === kind ? ' selected' : ''}>${l} (${n[k]})</option>`).join('')}`;
      const l = kind ? all.filter((x) => x.kind === kind) : all, most = kind ? 200 : 12;
      $('#sn').textContent = !$('#q').value.trim() ? '' : l.length ? plural(l.length, 'result') : 'Nothing matches.';
      $('#hits').innerHTML = l.length ? Object.keys(KIND).filter((k) => (!kind || k === kind) && n[k]).map((k) => { const x = l.filter((y) => y.kind === k); return `<div class="section-h"><h2>${KIND[k][0]}</h2>${x.length > most ? `<button class="btn sm" data-more="${k}">${kind ? `The first ${most} of ${x.length}` : `All ${x.length}`}</button>` : ''}</div><div class="card" style="padding:0;overflow:hidden">${x.slice(0, most).map(row).join('')}</div>`; }).join('') : `<p class="muted">${level ? 'Nothing at this level. Choose any level to see the rest.' : topic ? 'Nothing on this topic. Choose any topic to see the rest.' : NONE}</p>`;
      history.replaceState(null, '', '#search' + ($('#q').value.trim() ? '/' + encodeURIComponent($('#q').value.trim()) : ''));
    };
    $('#q').oninput = show; $('#sk').onchange = (e) => { kind = e.target.value; show(); }; $('#sl').onchange = (e) => { level = e.target.value; show(); }; $('#st').onchange = (e) => { topic = e.target.value; show(); };
    $('#hits').onclick = (e) => { const k = e.target.closest('[data-more]')?.dataset.more; if (k && kind !== k) { kind = k; show().then(() => { $('#sk').focus(); }); } };
    await show(); if (!words) $('#q').focus();
  });
})();
