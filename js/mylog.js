// The personal study area: saved games, positions and lessons, notes, the mistake log with its practice, and what was studied when.
// Everything kept here lives in P.box (site/js/store.js), one entry per thing, so it is saved, exported and synced with the rest.
(function () {
  'use strict';
  const { P, $, $$, app, esc, say, ic, DAY, title, save, plural, to, byId, crumbs, armed, sound, moveSound, rich } = App;
  const { Board, pgn } = Chess, SIDE = { w: 'White', b: 'Black' };
  const KINDS = App.KINDS = { tactic: 'Tactics', calc: 'Calculation', opening: 'Opening play', position: 'Positional play', endgame: 'Endgame technique', rule: 'Rules', notation: 'Notation', own: 'Positions you added' };
  const FOR = { tactic: 'tactics-core', calc: 'calculation', opening: 'opening-principles', position: 'positional-play', endgame: 'endgames-essential', rule: 'chess-basics', notation: 'chess-basics' };
  App.lessonFor = (kind) => { const c = byId(FOR[kind]); return c < 0 ? [] : [[to('c', c), COURSES[c].name]]; };
  // What a wrong answer in a lesson of this course is about
  App.kindOf = (course, lesson = '') => (course.kind === 'opening' || course.id === 'opening-principles' ? 'opening' : course.id === 'calculation' ? 'calc' : /tactics|mates/.test(course.kind) ? 'tactic' : course.kind === 'endgames' ? 'endgame' : course.kind === 'basics' ? (/naming-the-squares|piece-letters|captures-and-check|mate-sign|notation/.test(lesson) ? 'notation' : 'rule') : 'position');

  // ------------------------------------------------------------ the log
  // A card: { fen, kind, want: [moves that are right], q: the question if it is not "find the move", ans: its answer, you: what was played, why, name, href, by, n: times, box, due }.
  // `by` names what already brings the position back (a line, a puzzle), so that it is not asked twice.
  const hash = (s) => { let h = 5381; for (const c of s) h = (h * 33 ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };
  const idOf = (fen, q = '') => 'c' + hash(fen.split(' ').slice(0, 4).join(' ') + q), MOST = 400;
  const live = (t) => Object.entries(P.box).filter(([, x]) => x.t === t && !x.gone).sort((a, b) => b[1].at - a[1].at);
  const drop = (id) => { P.box[id] = { t: P.box[id].t, at: Math.max(Date.now(), P.box[id].at + 1), gone: 1 }; }; // a dated mark, so that syncing does not bring it back
  App.cardId = idOf;
  App.slip = ({ fen, q, ...x }) => {
    const id = idOf(fen, q), old = P.box[id], text = Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined && v !== ''));
    if (text.why) text.why = text.why.slice(0, 1500);
    P.box[id] = { ...(old && !old.gone ? old : {}), ...text, ...(q && { q }), want: x.want || [], t: 'card', fen, n: ((!old?.gone && old?.n) || 0) + 1, box: 0, due: Date.now(), at: Date.now() };
    // shortcut: 400 mistakes, the oldest that come back by another way leave first; raise it if one record of the online copy can hold more
    const all = live('card'); if (all.length > MOST) drop((all.findLast(([, c]) => c.by) || all.at(-1))[0]);
    for (const [k, v] of Object.entries(P.box)) if (v.gone && v.at < Date.now() - 365 * DAY) delete P.box[k];
    save(); App.updateBadge(); return id;
  };
  App.dueCards = () => live('card').filter(([, c]) => !c.by && c.due <= Date.now()).sort((a, b) => a[1].due - b[1].due);
  App.gradeCard = (id, ok) => {
    const c = P.box[id]; if (!c || c.gone || (ok && c.box > 0 && Date.now() - c.at < (App.BOX_DAYS[c.box - 1] / 2) * DAY)) return; // solved again too soon to prove anything
    P.box[id] = { ...c, box: ok ? Math.min(c.box + 1, Store.BOXES - 1) : 0, due: Date.now() + (ok ? App.BOX_DAYS[Math.min(c.box, Store.BOXES - 1)] * (c.n >= 3 ? 0.7 : 1) : 0.2) * DAY, // often missed: sooner
      at: Date.now(), ...(!ok && { n: c.n + 1 }) };
    save(); App.updateBadge();
  };
  // A missed puzzle comes back with the puzzles until it is solved. From then on its position follows the schedule
  App.puzzleSolved = (id) => { for (const [k, c] of Object.entries(P.box)) if (c.by === 'puzzle' && c.name?.endsWith(`puzzle ${id}`)) { delete c.by; App.gradeCard(k, true); } };
  const TABS = [['#my', 'My openings'], ['#my/saved', 'Saved'], ['#my/mistakes', 'Mistakes'], ['#my/notes', 'Notes'], ['#my/progress', 'Progress']];
  App.studyTabs = (on) => App.tabs('My study', TABS, on);
  const san = (f, u) => Chess.toSan(f, u.slice(0, 2), u.slice(2, 4), u[4] || ''), legal = (f, u) => typeof u === 'string' && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(u) && Chess.legalTargets(f, u.slice(0, 2)).includes(u.slice(2, 4));
  const wants = (c) => c.want.filter((u) => legal(c.fen, u)).map((u) => san(c.fen, u)).join(' or ') || c.ans || '';
  const day = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const when = (t) => { const d = Math.ceil((t - Date.now()) / DAY); return t <= Date.now() ? 'due now' : d <= 1 ? 'due tomorrow' : `due in ${d} days`; };

  function viewMistakes() {
    title('Mistakes');
    const all = live('card'), due = App.dueCards(), kinds = Object.keys(KINDS).map((k) => [k, all.filter(([, c]) => c.kind === k)]).filter(([, l]) => l.length);
    app.innerHTML = `${App.studyTabs('#my/mistakes')}<h1>Mistakes</h1>
      <p class="lead">${all.length ? 'Your wrong answers by topic. Solved ones return after growing gaps.' : 'None yet. Wrong answers collect here so you can retry them.'}</p>
      ${due.length ? `<p class="controls"><a class="btn primary" href="#my/practise">Practise ${plural(due.length, 'position')}</a></p>` : ''}
      ${kinds.map(([k, l]) => `<div class="section-h"><h2>${KINDS[k]}</h2><span class="muted small">${plural(l.length, 'position')}</span></div>
        ${App.lessonFor(k).map(([h, t]) => `<p class="small muted">To revise: <a href="${h}">${esc(t)}</a></p>`).join('')}
        <ul class="replist">${l.slice(0, 60).map(([id, c]) => `<li class="reprow"><a href="#my/practise/${id}">${esc(c.name || KINDS[k])}</a><span class="muted small">${legal(c.fen, c.you) ? `you played ${esc(san(c.fen, c.you))}, ` : ''}${c.n > 1 ? `${c.n} times, ` : ''}${c.by ? (c.by === 'line' ? 'comes back with its line' : 'comes back with the missed puzzles') : when(c.due)}</span><button class="btn sm" data-del="${id}">Remove</button></li>`).join('')}</ul><p class="controls"><a class="btn sm" href="#my/practise/${k}">Practise all of these</a></p>${l.length > 60 ? `<p class="small muted">The latest 60 of ${l.length} are listed.</p>` : ''}`).join('')}`;
    $$('[data-del]', app).forEach((b) => (b.onclick = () => { drop(b.dataset.del); save(); App.updateBadge(); const at = $$('[data-del]', app).indexOf(b); viewMistakes(); ($$('[data-del]', app)[at] || $('h1', app)).focus?.(); say('Removed.'); }));
  }

  // ------------------------------------------------------------ trying a position again
  function viewPractise(id) {
    const kind = id === 'all' || Object.hasOwn(KINDS, id || ''), one = id !== undefined && !kind; if (one && (P.box[id]?.t !== 'card' || P.box[id].gone)) return App.missing('That position is not in your list.');
    const queue = one ? [id] : kind ? live('card').filter(([, c]) => id === 'all' || c.kind === id).sort((a, b) => a[1].due - b[1].due).slice(0, 20).map(([k]) => k) : App.dueCards().slice(0, 20).map(([k]) => k); let at = 0, right = 0, engine = null;
    App.cleanup = () => engine?.quit();
    const end = () => { app.classList.remove('wide'); title('Mistakes'); app.innerHTML = `${App.studyTabs('#my/mistakes')}<div class="card" style="max-width:520px;margin:30px auto"><h1 id="done" tabindex="-1">${queue.length ? `${right} of ${queue.length} right` : 'Nothing is due'}</h1><p class="muted">${queue.length ? 'The ones you missed come back within hours.' : 'Your mistakes come back on their own schedule.'}</p><p class="controls"><a class="btn primary" href="#my/mistakes">All mistakes</a><a class="btn" href="#review">Review</a></p></div>`; $('#done').focus({ preventScroll: true }); };
    function show() {
      while (at < queue.length && (!P.box[queue[at]] || P.box[queue[at]].gone)) queue.splice(at, 1); // deleted meanwhile, here or on another device
      if (at >= queue.length) return end();
      const key = queue[at], c = P.box[key], f = c.fen, me = f.split(' ')[1], want = c.want.filter((u) => legal(f, u)), n = at; let over = false, busy = false, note = '';
      title(c.name || 'Practise'); app.classList.add('wide');
      app.innerHTML = `<div class="lesson">${App.frame()}
        <aside class="coach puzzle"><div class="coach-h">${crumbs([{ t: 'Mistakes', h: '#my/mistakes' }, { t: KINDS[c.kind] || 'Position' }])}<div class="row"><h1 id="cdName" tabindex="-1">${SIDE[me]} to move</h1>${one ? '' : `<span class="tag">${at + 1} of ${queue.length}</span>`}</div></div>
        <div class="feed" id="feed" role="status"></div><div class="coach-f"><div class="ctl" id="ctl"></div></div></aside></div>`;
      const bd = Board($('#bd'), { orientation: me, interactive: !!want.length }); $('#bd').classList.toggle('interactive', !!want.length); $('#bd').setAttribute('aria-label', `${SIDE[me]} to move.`);
      const draw = (x = {}) => { bd.render(f, { selected: hand.sel, dots: hand.dots, ...x }); App.bars({ fens: [f], name: (c) => (c === me ? 'You' : 'Opponent') }); };
      const hand = App.mover(bd, { fen: () => f, turn: () => (over || busy || !want.length ? null : me), draw: () => draw(), move: attempt });
      const btn = (a, t, cls = '') => `<button class="btn ${cls}" data-a="${a}">${t}</button>`;
      const panel = () => {
        $('#feed').innerHTML = over ? `<div class="note ${over === 'good' ? 'good' : 'info'}">${note}</div>${c.why ? `<p>${rich(c.why)}</p>` : ''}${legal(f, c.you) ? `<p class="muted">Before, you played ${esc(san(f, c.you))}.</p>` : ''}<p class="controls">${c.href ? `<a class="btn sm" href="${esc(c.href)}">Where it came from</a>` : ''}<a class="btn sm" href="#analysis/fen/${encodeURIComponent(f)}">Analyse</a>${App.lessonFor(c.kind).map(([h, t]) => `<a class="btn sm" href="${h}">${esc(t)}</a>`).join('')}</p>`
          : note ? `<div class="note info">${note}</div>` : `<p>${c.q ? esc(c.q) : 'Find the best move.'}</p>`;
        $('#ctl').innerHTML = over ? btn('next', at + 1 >= queue.length ? 'Done' : 'Next', 'primary lg') : want.length ? btn('show', 'Show the answer') : note ? btn('knew', 'I knew it', 'primary') + btn('not', 'Not yet') : btn('answer', 'Show the answer', 'primary');
      };
      const finish = (ok, text) => { over = ok ? 'good' : 'bad'; note = text; if (ok) right++; App.gradeCard(key, ok); App.markKind(c.kind, ok ? 1 : 0); hand.clear(); draw({ arrows: want.length ? [[want[0].slice(0, 2), want[0].slice(2, 4), 'good']] : null }); sound(ok ? 'good' : 'wrong'); panel(); $('[data-a="next"]').focus({ preventScroll: true }); };
      const answer = () => (wants(c) ? `The answer: <b>${esc(wants(c))}</b>.` : '');
      async function attempt(a, b, promo) {
        const u = a + b + (promo || ''), s = san(f, u), next = Chess.play(f, a, b, promo); hand.clear(); moveSound(s);
        if (want.includes(u) || (Chess.inCheck(next) && !Chess.hasMoves(next))) return finish(true, `<b>${esc(s)}</b> is right.`);
        // another move can be as good: ask the engine before calling it wrong
        busy = true; draw({ last: [a, b] }); note = 'Checking your move…'; panel(); let as = false, unknown = false;
        try { engine ||= App.makeEngine(); const [x] = Chess.hasMoves(next) ? await engine.go(next, 14, 900, 1) : [{ cp: 0 }], w = want[0], [y] = await engine.go(Chess.play(f, w.slice(0, 2), w.slice(2, 4), w[4]), 14, 900, 1); as = x.cp <= (y?.cp ?? -10000) + 35; } catch (e) { engine?.quit(); engine = null; unknown = true; }
        if (n !== at || !$('#cdName')) return; busy = false;
        if (unknown) { note = 'The engine did not load, so your move could not be compared. Try another move or show the answer.'; draw(); return panel(); }
        if (as) return finish(true, `<b>${esc(s)}</b> is as good, the engine finds. ${answer()}`);
        finish(false, `<b>${esc(s)}</b> is not as good. ${answer()}`);
      }
      $('.coach-f').onclick = (e) => {
        const k = e.target.closest('[data-a]')?.dataset.a; if (!k || busy) return;
        if (k === 'next') { at++; show(); $('#cdName')?.focus({ preventScroll: true }); } else if (k === 'show') finish(false, answer()); else if (k === 'answer') { note = `${answer()}${c.why ? ` ${rich(c.why)}` : ''}`; panel(); $('[data-a="knew"]').focus(); } else finish(k === 'knew', answer());
      };
      draw(); panel();
    }
    show();
  }

  // ------------------------------------------------------------ saved games, positions, lessons
  App.saveButton = (key) => `<button class="btn" data-keep="${esc(key)}" aria-pressed="${P.keep[key] > 0}">${P.keep[key] > 0 ? 'Saved' : 'Save'}</button>`;
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-keep]'); if (!b) return; const on = App.toggleKeep(b.dataset.keep); b.textContent = on ? 'Saved' : 'Save'; b.setAttribute('aria-pressed', on); say(on ? 'Saved under My study.' : 'Removed from your saved lessons.'); });
  const lessons = App.savedLessons = () => Object.entries(P.keep).filter(([k, v]) => k.startsWith('s/') && v > 0).flatMap(([k, v]) => { const x = App.locate(...k.split('/').slice(1)); return x && x.h !== undefined && COURSES[x.c] ? [{ key: k, at: v, name: App.lessonOf(x.c, x.h, x.s).name, course: COURSES[x.c].name, href: to('s', x.c, x.h, x.s) }] : []; }).sort((a, b) => b.at - a.at);
  // A lesson or puzzle is saved in P.keep; the collection it belongs to is an entry of its own: { t: 'mark', key, folder }
  const markId = (key) => 'm' + hash(key);
  App.folderOf = (key) => { const x = P.box[markId(key)]; return x && !x.gone ? x.folder || '' : ''; };
  const themeOf = (id) => Object.keys(PUZZLE_IDS).find((t) => { for (let i = 0; i < 5 * App.puzzleCount(t); i += 5) if (PUZZLE_IDS[t].startsWith(id, i)) return true; return false; });
  const puzzles = () => Object.entries(P.keep).filter(([k, v]) => v > 0 && /^[-A-Za-z0-9]{5}$/.test(k)).sort((a, b) => b[1] - a[1]).flatMap(([id]) => { const t = themeOf(id); return t ? [{ key: id, name: `Puzzle ${id}`, course: App.PUZZLE_THEMES[t][0], href: '#puzzles/saved/' + id }] : []; });
  let only = '';
  function viewSaved() {
    title('Saved');
    const folders = App.folders(); if (only && !folders.includes(only)) only = '';
    const items = [...live('game'), ...live('pos')].sort((a, b) => b[1].at - a[1].at), shown = items.filter(([, x]) => !only || x.folder === only), games = shown.filter(([, x]) => x.t === 'game'), inside = (l) => l.filter((x) => !only || App.folderOf(x.key) === only), less = inside(lessons()), puz = inside(puzzles()), any = items.length || less.length || puz.length;
    const folder = (id, name, now, key = '') => `<label class="sr" for="f-${id}">Collection of ${esc(name)}</label><input class="field sm folder" id="f-${id}" data-folder="${id}" data-key="${esc(key)}" value="${esc(now)}" list="folders" maxlength="60" placeholder="Collection" autocomplete="off">`;
    const row = ([id, x]) => `<li class="reprow"><a href="#analysis/saved/${id}">${esc(x.name || 'Untitled')}</a><span class="muted small">${x.t === 'game' ? 'game' : 'position'}, ${day(x.at)}${x.review ? `, reviewed: weak moves White ${x.review.w}, Black ${x.review.b}` : ''}</span>${folder(id, x.name || 'Untitled', x.folder || '')}<button class="btn sm" data-del="${id}">Delete</button></li>`;
    app.innerHTML = `${App.studyTabs('#my/saved')}<h1>Saved</h1>
      <p class="lead">${any ? 'Your saved games, positions, lessons and puzzles, grouped in collections.' : 'Nothing yet. Use Save on the analysis board, a lesson or a puzzle.'}</p>
      <p class="controls"><a class="btn primary" href="#analysis">Analysis board</a>${puz.length ? `<a class="btn" href="#puzzles/saved${only ? '/' + encodeURIComponent(only) : ''}">Solve the saved puzzles</a>` : ''}<a class="btn" href="#repertoire">My repertoire</a>${folders.length ? `<label class="sr" for="only">Collection</label><select class="field sm" id="only" style="flex:none"><option value="">All collections</option>${folders.map((x) => `<option${x === only ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select>` : ''}${games.length ? `<button class="btn" id="allPgn">Download ${plural(games.length, 'game')}</button>` : ''}</p>
      <datalist id="folders">${folders.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
      ${shown.length ? `<div class="section-h"><h2>Games and positions</h2></div><ul class="replist">${shown.map(row).join('')}</ul>` : ''}
      ${[['Lessons', less], ['Puzzles', puz]].map(([h, l]) => (l.length ? `<div class="section-h"><h2>${h}</h2></div><ul class="replist">${l.slice(0, 60).map((x) => `<li class="reprow"><a href="${x.href}">${esc(x.name)}</a><span class="muted small">${esc(x.course)}</span>${folder(markId(x.key), x.name, App.folderOf(x.key), x.key)}${App.saveButton(x.key).replace('class="btn"', 'class="btn sm"')}</li>`).join('')}</ul>${l.length > 60 ? `<p class="small muted">The latest 60 of ${l.length} are listed.</p>` : ''}` : '')).join('')}`;
    if ($('#only')) $('#only').onchange = (e) => { only = e.target.value; viewSaved(); $('#only')?.focus(); };
    if ($('#allPgn')) $('#allPgn').onclick = () => App.download('my-games.pgn', games.map(([, x]) => x.pgn).join('\n'), 'application/x-chess-pgn');
    $$('[data-folder]', app).forEach((el) => (el.onchange = () => { const id = el.dataset.folder, key = el.dataset.key, v = el.value.trim(); if (key && (!P.box[id] || P.box[id].gone)) P.box[id] = { t: 'mark', at: 0, key }; const x = P.box[id]; if (!x || x.gone) return; if (v) x.folder = v; else delete x.folder; x.at = Date.now(); save(); say(v ? `Moved to ${v}.` : 'Taken out of its collection.'); viewSaved(); $('#' + el.id)?.focus(); }));
    $$('[data-del]', app).forEach((b) => (b.onclick = () => { if (!armed(b)) return; drop(b.dataset.del); save(); viewSaved(); say('Deleted.'); }));
  }

  // ------------------------------------------------------------ notes: free ones, and one for each lesson
  const noteId = (href) => 'n' + hash(href);
  App.noteHtml = (href) => { const x = P.box[noteId(href)], text = x && !x.gone ? x.text : ''; return `<details class="chapter mynote"${text ? ' open' : ''}><summary>${ic('right')}<h2>My note</h2></summary><label class="sr" for="myNote">My note on this lesson</label><textarea class="field" id="myNote" maxlength="6000" placeholder="What do you want to remember?">${esc(text)}</textarea></details>`; };
  App.noteBind = (href, name) => { $('#myNote').oninput = (e) => { const id = noteId(href), text = e.target.value; if (text.trim()) P.box[id] = { t: 'note', at: Date.now(), href, name, text }; else if (P.box[id]) drop(id); save(); }; };
  function viewNotes() {
    title('Notes');
    const all = live('note');
    app.innerHTML = `${App.studyTabs('#my/notes')}<h1>Notes</h1><p class="lead">Your own notes. They save as you type.</p>
      <p class="controls"><button class="btn primary" id="newNote">New note</button>${all.length ? '<button class="btn" id="allNotes">Download notes</button>' : ''}</p>
      <div class="notes">${all.map(([id, x]) => `<section class="onenote"><div class="row">${x.href ? `<a href="${esc(x.href)}">${esc(x.name || 'Lesson')}</a>` : '<span class="muted small">Note</span>'}<span class="muted small">${day(x.at)}</span><button class="btn sm" data-del="${id}">Delete</button></div><label class="sr" for="t-${id}">${esc(x.name || 'Note')}</label><textarea class="field" id="t-${id}" data-note="${id}" maxlength="6000">${esc(x.text)}</textarea></section>`).join('')}</div>`;
    $('#newNote').onclick = () => { const id = 'n' + Date.now().toString(36); P.box[id] = { t: 'note', at: Date.now(), text: '' }; save(); viewNotes(); $(`#t-${id}`).focus(); };
    if ($('#allNotes')) $('#allNotes').onclick = () => App.download('my-notes.txt', live('note').map(([, x]) => `${x.name || 'Note'} (${day(x.at)})\n${x.text}\n`).join('\n'));
    const mine = Object.fromEntries(all); // syncing may put other copies into P.box while someone types
    $$('[data-note]', app).forEach((el) => (el.oninput = () => { P.box[el.dataset.note] = { ...mine[el.dataset.note], text: el.value, at: Date.now() }; save(); }));
    $$('[data-del]', app).forEach((b) => (b.onclick = () => { if (P.box[b.dataset.del].text?.trim() && !armed(b)) return; drop(b.dataset.del); save(); viewNotes(); say('Deleted.'); }));
  }

  // ------------------------------------------------------------ activity: what was last touched on which day
  App.activity = () => {
    const days = {}, at = (t, k) => { if (!(t > 0) || t > Date.now() + DAY) return; const d = new Date(t); d.setHours(0, 0, 0, 0); ((days[+d] ||= {})[k] ||= 0); days[+d][k]++; };
    for (const x of Object.values(P.lines)) at(x.last, 'line');
    for (const [k, x] of Object.entries(P.quiz)) if (!k.startsWith('skill/')) at(x.last, k.startsWith('test/') || k === 'end/test' ? 'test' : k.startsWith('train/') ? 'training round' : k.startsWith('guess/') ? 'game guessed' : k.startsWith('sheet/') ? 'worksheet' : k.startsWith('end/') ? 'endgame' : k.startsWith('plan/') ? 'planning exercise' : k.startsWith('vision/') ? 'vision exercise' : 'lesson quiz');
    for (const v of Object.values(P.puz)) at(Math.abs(v) * 1000, 'puzzle');
    for (const x of Object.values(P.box)) if (!x.gone && x.t !== 'card' && x.t !== 'mark') at(x.at, { game: 'saved game', pos: 'saved position', note: 'note' }[x.t]);
    return Object.entries(days).map(([d, x]) => [+d, x]).sort((a, b) => b[0] - a[0]);
  };
  App.myPages = { saved: viewSaved, mistakes: viewMistakes, practise: viewPractise, notes: viewNotes };
})();
