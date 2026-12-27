// One line of a lesson: Learn (guided, with the instructor) and Drill (from memory).
(function () {
  'use strict';
  const { P, $, $$, app, esc, say, plain, isW, ic, MY0, title, save, courseOf, to, lk, setLast, resolveLine, crumbs, paras, surname, plyOf, sound, moveSound, askPromo, recordLine } = App;
  const { parseFen, idx, legalTargets, name: sqName, Board } = Chess;

  async function viewLine({ c, h, s: si, l: li }, tk, [mode]) {
    App.loading();
    const course = courseOf(c);
    const ch = await App.loadChapter(c, h);
    if (tk !== App.token) return;
    const study = ch.studies[si];
    if (!study?.lines[li]) return App.missing();
    const L = resolveLine(study, li), moves = L.moves, n = moves.length;
    if (!n) return location.replace(`#my/${c - MY0}`); // a Study-tab line with no moves yet
    const key = lk(c, h, si, li);
    const me = L.side || course.color, userWhite = me === 'w'; // lessons from a set position say who the learner is
    const off = plyOf(L.start), mvNo = (i) => `${((i + off) >> 1) + 1}.${(i + off) % 2 ? '..' : ''}`;
    const isUserPly = (i) => ((i + off) % 2 === 0) === userWhite; // is move #i (0-based) played by the learner?
    const game = study.game; // a real game: read it or guess the key moves, nothing to memorise
    if (game && mode === 'drill') return location.replace(to('l', c, h, si, 0, 'study'));
    const drill = mode === 'drill', at = (l, m) => to('l', c, h, si, l, m);
    const sq0 = App.session && App.session.queue[App.session.pos];
    const inSession = !!(sq0 && lk(sq0.c, sq0.h, sq0.s, sq0.l) === key);
    title(`Line ${li + 1} · ${study.name}`);
    setLast(at(li, drill ? 'drill' : 'study'), game ? study.name : `${study.name}, line ${li + 1}`);
    const here = P.last; // the home board reads here.ply

    app.classList.add('wide');
    let ply = 0, flip = App.bottom(me) !== me, sel = null, dots = [], mistakes = 0, streak = 0, hintLvl = 0, helped = false, finished = false, wrong = null, pre = null; // pre: [from, to] queued while the opponent is thinking
    let timer = null, auto = null, revealed = false, anim = false, prevRender = -1;
    const noteAt = {}; // transient notes keyed by ply ("Not quite…", "Line complete")
    const fenAt = (p) => (p === 0 ? L.start : moves[p - 1].f);
    const lastSq = (p) => (p > 0 && moves[p - 1].ft ? [sqName(moves[p - 1].ft.from), sqName(moves[p - 1].ft.to)] : null);
    const orient = () => (flip ? (me === 'w' ? 'b' : 'w') : me);
    const guided = () => !drill && !game && P.prefs.guided;
    const canPlay = () => !finished && ply < n && isUserPly(ply) && (drill || guided());
    const waiting = () => !finished && ply < n && !isUserPly(ply) && (drill || (guided() && !!timer)); // opponent's reply is on its way
    const nextLine = study.lines[li + 1] ? at(li + 1, drill ? 'drill' : 'study') : null;
    // screen-reader line for the current position (the visible feed is rebuilt on every step, so it is not a live region)
    const speak = (extra = '') => say(ply ? `${mvNo(ply - 1)} ${moves[ply - 1].s}. ${moves[ply - 1].c || ''} ${extra}` : 'Start of line.');

    app.innerHTML = `
      <div class="lesson">
        ${App.frame()}
        <aside class="coach${drill ? ' drill' : ''}">
          <div class="coach-h">
            <div class="row"><div class="t">${crumbs([{ t: course.name, h: to('c', c) }, { t: study.name, h: to('s', c, h, si) }])}
              <h1>${game ? esc(`${surname(game.w)} – ${surname(game.b)}`) : `Line ${li + 1}`} <span class="muted" style="font-size:.9rem;font-family:var(--sans);font-weight:500">${game ? esc(game.y) : `of ${study.lines.length}`}${inSession ? ` · ${esc(App.session.title)} ${App.session.pos + 1}/${App.session.queue.length}` : ''}</span></h1>${L.name ? `<div class="varname" title="${esc(L.name)}">${esc(L.eco)} ${esc(L.name)}</div>` : ''}</div>
              <div class="tabs"><a class="${drill ? '' : 'on'}"${drill ? '' : ' aria-current="page"'} href="${at(li, 'study')}">${game ? 'Read' : 'Learn'}</a>${game ? (study.quizzes.length ? `<a href="${to('q', c, h, si)}">Guess</a>` : '') : `<a class="${drill ? 'on' : ''}"${drill ? ' aria-current="page"' : ''} href="${at(li, 'drill')}">Drill</a>`}<a id="anTab" href="${to('analysis', c, h, si, li, 0)}">Analyze</a>${App.reportButton()}</div></div>
          </div>
          <div class="strip" id="strip"></div>
          <div class="feed" id="feed"></div>
          <div class="coach-f" id="foot2"></div>
        </aside>
      </div>`;

    const bd = Board($('#bd'), { orientation: me });

    function renderBars() {
      App.bars({ fens: Array.from({ length: ply + 1 }, (_, i) => fenAt(i)), name: (x) => (game ? esc(game[x]) : x === me ? 'You' : 'Opponent'), sub: (x) => (ply < n && parseFen(fenAt(ply)).turn === x ? 'to move' : '') });
    }
    App.board = {
      flip() { flip = !flip; refresh(); }, act,
      tools: () => (drill ? [] : [...(game ? [] : [['guided', 'Guided play: you make your own moves', guided()]]), ['ann', 'Idea and threat arrows', P.prefs.ann], ['auto', 'Play the moves by themselves', !!auto]]),
      keys: drill ? [['H', 'hint'], ['Enter', 'next line, when done']] : [['← →', 'step through the moves'], ['Home End', 'first and last']],
    };

    function draw() {
      const st = { last: lastSq(ply), selected: sel, premove: pre, wrong, dots, anim };
      anim = false;
      const exp = moves[ply] && moves[ply].ft;
      if (!drill) {
        if (P.prefs.ann && ply > 0) st.ann = moves[ply - 1].a;
        if (guided() && ply < n && isUserPly(ply) && exp) st.arrows = [[sqName(exp.from), sqName(exp.to), 'good']];
      } else if (hintLvl >= 1 && !finished && exp) {
        st.hint = sqName(exp.from);
        if (hintLvl >= 2) st.arrows = [[sqName(exp.from), sqName(exp.to), 'hint']];
      }
      bd.orientation = orient();
      bd.interactive = !finished && ply < n && (drill || guided()); // also on the opponent's turn, for premoves
      $('#bd').classList.toggle('interactive', bd.interactive);
      if (!bd.interactive) $('#bd').setAttribute('role', 'img');
      $('#bd').setAttribute('aria-label', `Chess board. ${ply ? `After ${mvNo(ply - 1)} ${moves[ply - 1].s}.` : 'Starting position.'} ${parseFen(fenAt(ply)).turn === 'w' ? 'White' : 'Black'} to move. You play ${userWhite ? 'White' : 'Black'}.`);
      bd.render(fenAt(ply), st);
      if (P.last === here && here.ply !== ply) { here.ply = ply; here.at = Date.now(); save(); }
    }

    function renderStrip() {
      const upto = drill ? ply : n, parts = [];
      for (let i = 0; i < n; i++) {
        if (i === 0 || (i + off) % 2 === 0) parts.push(`<li class="pair"><span class="no">${mvNo(i)}</span>`);
        parts.push(i >= upto ? `<span class="mv hidden" aria-hidden="true">•••</span>` : drill ? `<span class="mv ${i + 1 === ply ? 'cur' : ''} ${i < L.k ? 'shared' : ''}">${esc(moves[i].s)}</span>` : `<button class="mv ${i + 1 === ply ? 'cur' : ''} ${i < L.k ? 'shared' : ''}" data-p="${i + 1}" tabindex="${i + 1 === ply || (ply === 0 && i === 0) ? 0 : -1}" aria-label="Go to ${mvNo(i)} ${esc(moves[i].s)}"${i + 1 === ply ? ' aria-current="step"' : ''}>${esc(moves[i].s)}</button>`);
        if ((i + off) % 2 === 1 || i === n - 1) parts.push('</li>');
      }
      $('#strip').innerHTML = `<ol class="movelist" aria-label="Moves">${parts.join('')}</ol>` + (!drill && L.par >= 0 ? `<div class="shared-note">Greyed moves are shared with line ${L.par + 1}.</div>` : '');
      const cur = $('.mv.cur', $('#strip')); if (cur) cur.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      if (!drill) $$('#strip .mv[data-p]').forEach((b) => (b.onclick = () => jump(+b.dataset.p)));
    }

    // A closer look: only what the rules settle, and the other lines of this lesson. The instructor's own text stays above it.
    let closerOpen = false, lines = null;
    function closer() {
      const f = fenAt(ply), s = Chess.explain.scan(f), white = parseFen(f).turn === 'w', [who, foe] = white ? ['White', 'Black'] : ['Black', 'White'], m = ply ? moves[ply - 1] : null, rows = [];
      const few = (a) => a.slice(0, 5).map(esc).join(', ') + (a.length > 5 ? ' and more' : '');
      if (m?.ft) rows.push(['This move', App.rich(Chess.explain.move(fenAt(ply - 1), sqName(m.ft.from) + sqName(m.ft.to) + (m.ft.promo || '').toLowerCase()))]);
      lines ||= study.lines.map((_, j) => resolveLine(study, j));
      const here = Chess.posKey(f), seen = new Set([moves[ply]?.s]), other = lines.map((x, j) => [x.moves[ply]?.s, j, ply ? x.moves[ply - 1]?.f : x.start]).filter(([mv, j, g]) => j !== li && mv && g && Chess.posKey(g) === here && !seen.has(mv) && seen.add(mv));
      if (other.length) rows.push([`Other moves for ${who} in this lesson`, other.slice(0, 6).map(([mv, j]) => `<a href="${at(j, 'study')}">${mvNo(ply)} ${esc(mv)}, line ${j + 1}</a>`).join('<br>')]);
      if (s.threats.length) rows.push([`${foe} threatens`, few(s.threats)]);
      if (s.checks.length) rows.push([`Checks for ${who}`, few(s.checks)]);
      if (s.captures.length) rows.push([`Captures for ${who}`, few(s.captures)]);
      if (s.loose.length) rows.push([`Unprotected for ${foe}`, few(s.loose)]);
      return rows.length ? `<details class="closer"${closerOpen ? ' open' : ''}><summary>A closer look at the position</summary><dl class="prof">${rows.map(([t, d]) => `<div><dt>${t}</dt><dd>${d}</dd></div>`).join('')}</dl></details>` : '';
    }

    // The move on the board, explained. A move without a text of its own keeps the last explanation in view below it.
    function renderFeed() {
      const feed = $('#feed'), old = ply === prevRender ? ' old' : '';
      const hide = drill && !finished && ply < n && isUserPly(ply) && !revealed; // don't spoil the next move in Drill
      const chip = (p) => `<span class="mvchip ${isUserPly(p - 1) ? 'me' : ''}">${mvNo(p - 1)} ${esc(moves[p - 1].s)}</span>`;
      const text = (p) => (p ? moves[p - 1].c : L.intro);
      const bub = (p, cls) => `<div class="bub ${cls}" data-p="${p}"><div class="body"><div class="who">${p ? `${chip(p)}<span>${game ? '' : isUserPly(p - 1) ? 'Your move' : 'Opponent'}</span>` : 'Instructor'}</div>${paras(text(p))}</div></div>`;
      let html = noteAt[ply] ? `<div class="note ${noteAt[ply].cls}${old}">${noteAt[ply].html}</div>` : '';
      if (text(ply) && !(hide && ply)) html += bub(ply, 'cur' + old);
      else {
        if (ply) html += `<div class="quiet cur${old}">${chip(ply)}<span>${hide ? 'Opponent plays. What is your reply?' : game ? '' : isUserPly(ply - 1) ? 'You play ' + esc(moves[ply - 1].s) : 'Opponent plays ' + esc(moves[ply - 1].s)}</span></div>`;
        else html += `<div class="bub cur${old}"><div class="body">${drill ? (isUserPly(0) ? 'Play the first move from memory.' : 'Your opponent begins.') : guided() ? (isUserPly(0) ? 'Play the highlighted move to begin.' : 'Watch the first move…') : 'Press <b>Next</b> or → to begin.'}</div></div>`;
        let p = ply - 1; while (p > 0 && !text(p)) p--;
        if (p >= 0 && text(p)) html += bub(p, 'dim' + old);
      }
      const held = document.activeElement?.matches('.closer summary');
      feed.innerHTML = html + (drill && !finished ? '' : closer());
      if (held) $('.closer summary', feed)?.focus({ preventScroll: true });
      if (!drill) $$('#feed .bub.dim').forEach((el) => (el.onclick = () => jump(+el.dataset.p)));
      const more = $('.closer', feed); if (more) more.ontoggle = () => { closerOpen = more.open; };
      if (ply !== prevRender) { feed.scrollTop = 0; if (window.scrollY) window.scrollTo({ top: 0, behavior: 'instant' }); } // on a phone the page itself scrolls
      prevRender = ply;
    }

    function renderFoot() {
      const pct = Math.round((100 * ply) / n);
      let ctl = '', opts = '';
      if (!drill) {
        const done = ply >= n;
        ctl = `<button class="btn ibtn" data-a="first" title="Start (Home)" aria-label="Go to start" aria-keyshortcuts="Home">${ic('first')}</button><button class="btn ibtn" data-a="prev" title="Back (←)" aria-label="Previous move" aria-keyshortcuts="ArrowLeft"${ply === 0 ? 'disabled' : ''}>${ic('left')}</button>
          ${auto ? `<button class="btn primary lg" style="flex:1" data-a="auto">${ic('pause')} Pause</button>` : done ? (game ? `<a class="btn primary lg" style="flex:1" href="${to(study.quizzes.length ? 'q' : 's', c, h, si)}">${study.quizzes.length ? 'Guess the key moves' : 'Back to the game'}</a>` : `<a class="btn primary lg" style="flex:1" href="${at(li, 'drill')}">Drill this line</a>`) : `<button class="btn primary lg" style="flex:1" data-a="next" aria-keyshortcuts="ArrowRight">${guided() && isUserPly(ply) ? 'Play it for me' : 'Next'} ${ic('right')}</button>`}
          <button class="btn ibtn" data-a="last" title="End (End)" aria-label="Go to end" aria-keyshortcuts="End">${ic('last')}</button>`;
        opts = done && nextLine ? `<a class="btn sm" href="${nextLine}">Next line</a>` : '';
      } else if (finished) {
        const next = inSession && App.session.queue[App.session.pos + 1];
        const nh = next ? to('l', next.c, next.h, next.s, next.l, 'drill') : null;
        ctl = `<button class="btn" data-a="restart">${ic('again')} Again</button>
          ${next ? `<a class="btn primary lg" style="flex:1" id="nxt" href="${nh}">Next line</a>` : inSession ? `<a class="btn primary lg" style="flex:1" id="nxt" href="${esc(App.session.back || '#review')}">Finish session</a>` : nextLine ? `<a class="btn primary lg" style="flex:1" id="nxt" href="${nextLine}">Next line</a>` : `<a class="btn primary lg" style="flex:1" id="nxt" href="${to('s', c, h, si)}">Back to lesson</a>`}`;
        opts = `<a class="btn sm" href="${at(li, 'study')}">Study notes</a>`;
      } else {
        ctl = `<button class="btn" data-a="hint" aria-keyshortcuts="H">${ic('hint')} Hint</button><button class="btn" data-a="show">Show move</button><button class="btn" data-a="restart">${ic('again')} Restart</button>`;
      }
      const ae = document.activeElement, keep = ae && $('#foot2').contains(ae) ? ae.dataset.a || ae.id : ''; // the footer is rebuilt on every step: put keyboard focus back
      $('#foot2').innerHTML = `<div class="progress"><span>${drill ? 'Drill' : 'Lesson'}</span><div class="bar" role="progressbar" aria-label="${drill ? 'Drill' : 'Lesson'} progress" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${ply}"><i style="width:${pct}%"></i></div><span>${ply}/${n}</span>${drill ? `<span>Mistakes: <b style="color:${mistakes ? 'var(--bad)' : 'var(--good)'}">${mistakes}</b></span>` : ''}</div>
        <div class="ctl">${ctl}</div>${opts ? `<div class="opts-row">${opts}</div>` : ''}`;
      $$('#foot2 [data-a]').forEach((b) => (b.onclick = () => act(b.dataset.a)));
      const back = keep ? $(`#foot2 [data-a="${keep}"]`) || (keep === 'auto' ? $('#foot2 .btn.primary') : null) : null; // Pause gives way to Next
      if (back && !back.disabled) back.focus();
      if (inSession && finished) { const nx = $('#nxt'); const next = App.session.queue[App.session.pos + 1]; if (nx) nx.onclick = () => { if (next) App.session.pos++; else App.session = null; }; }
    }

    function refresh() { draw(); renderBars(); renderStrip(); renderFeed(); renderFoot(); $('#anTab').href = to('analysis', c, h, si, li, ply); }

    function clearTimers() { clearTimeout(timer); timer = null; }
    function stopAuto() { if (auto) { clearInterval(auto); auto = null; App.repaintSettings(); } }

    // ----- Learn mode stepping
    function jump(p) { clearTimers(); stopAuto(); pre = null; ply = Math.max(0, Math.min(n, p)); sel = null; dots = []; wrong = null; Object.keys(noteAt).forEach((k) => +k >= ply && delete noteAt[k]); refresh(); speak(); }
    function forward() {
      if (ply >= n) return;
      clearTimers();
      delete noteAt[ply];
      moveSound(moves[ply].s);
      ply++; anim = true; keepSel(); wrong = null;
      if (ply >= n) { noteAt[n] = { cls: 'good', html: game ? `<b>${game.r.replace('-', '–')}.</b> ${study.quizzes.length ? 'Now see if you can find the key moves yourself.' : 'End of the game.'}` : `<b>Line complete.</b> That was ${n} moves. Ready to try it from memory?` }; sound('good'); stopAuto(); App.markSeen(key); }
      refresh();
      speak(ply >= n ? 'Line complete.' : '');
      if (ply < n && isUserPly(ply)) firePremove();
      else if (ply < n && guided()) timer = setTimeout(forward, 750);
    }

    function act(a) {
      if (!drill) {
        if (a === 'first') jump(0);
        else if (a === 'prev') jump(ply - 1);
        else if (a === 'next') { stopAuto(); forward(); }
        else if (a === 'last') jump(n);
        else if (a === 'ann') { P.prefs.ann = !P.prefs.ann; save(); App.applyPrefs(); refresh(); }
        else if (a === 'guided') { P.prefs.guided = !P.prefs.guided; save(); clearTimers(); pre = null; refresh(); if (guided() && ply < n && !isUserPly(ply) && ply > 0) timer = setTimeout(forward, 600); }
        else if (a === 'auto') {
          if (auto) { stopAuto(); renderFoot(); return; }
          if (ply >= n) jump(0);
          auto = setInterval(() => { if (ply >= n) { stopAuto(); renderFoot(); } else forward(); }, 1700);
          forward(); renderFoot();
        }
      } else if ((a === 'hint' || a === 'show') && !canPlay()) return; // the opponent is about to move
      else if (a === 'hint') { helped = true; if (hintLvl < 2 && ++hintLvl === 2) { revealed = true; mistakes++; } refresh(); } // the arrow is the answer
      else if (a === 'show') { if (!revealed) mistakes++; playUser(true); }
      else if (a === 'restart') startDrill();
    }

    // ----- Drill mode
    function startDrill() {
      clearTimers(); pre = null;
      ply = 0; mistakes = 0; streak = 0; hintLvl = 0; helped = false; finished = false; sel = null; dots = []; wrong = null; revealed = false; prevRender = -1;
      Object.keys(noteAt).forEach((k) => delete noteAt[k]);
      refresh();
      if (!isUserPly(0)) oppMove();
    }
    function oppMove() {
      if (finished || ply >= n || isUserPly(ply)) return;
      timer = setTimeout(() => { moveSound(moves[ply].s); ply++; anim = true; revealed = false; afterMove(); }, 600);
    }
    // A piece picked up during the opponent's turn stays picked up when their move lands.
    function keepSel() {
      if (!(sel && canPlay() && mine(sel))) sel = null;
      dots = sel ? legalTargets(fenAt(ply), sel) : [];
    }
    function afterMove() {
      keepSel(); wrong = null; hintLvl = 0;
      if (ply >= n) return finish();
      say(`${isUserPly(ply - 1) ? 'You played' : 'Opponent played'} ${moves[ply - 1].s}.${isUserPly(ply) ? ' Your move.' : ''}`);
      refresh();
      if (isUserPly(ply)) firePremove(); else oppMove();
    }
    function playUser(forced) {
      delete noteAt[ply];
      moveSound(moves[ply].s);
      if (forced) noteAt[ply + 1] = { cls: 'info', html: `The book move was <b>${esc(mvNo(ply))} ${esc(moves[ply].s)}</b>.` };
      ply++; anim = true; streak = 0; revealed = false;
      afterMove();
    }
    function finish() {
      finished = true; sel = null; dots = []; wrong = null; pre = null;
      recordLine(key, mistakes, helped); App.markKind(c >= App.MY0 ? 'opening' : App.kindOf(App.courseOf(c), study.id), mistakes ? (mistakes === 1 ? 0.5 : 0) : helped ? 0.5 : 1);
      noteAt[n] = { cls: mistakes ? 'info' : 'good', html: `<b>${mistakes === 0 ? (helped ? 'Line complete, with a hint.' : 'Perfect, line complete!') : `Line complete with ${mistakes} mistake${mistakes > 1 ? 's' : ''}.`}</b><div class="muted small" style="margin-top:3px">${mistakes === 0 ? 'It will come back for review later.' : 'It will come back for review soon.'}</div>` };
      sound(mistakes ? 'move' : 'good');
      say(mistakes ? `Line complete with ${mistakes} mistake${mistakes > 1 ? 's' : ''}.` : helped ? 'Line complete, with a hint.' : 'Perfect. Line complete.');
      refresh();
    }

    // ----- board input (Learn-guided and Drill)
    function attempt(from, to) {
      if (!canPlay()) return;
      const exp = moves[ply].ft;
      tried = from + to;
      sel = null; dots = []; pre = null;
      const white = parseFen(fenAt(ply)).turn === 'w';
      const rookSq = exp && exp.castle ? (exp.castle === 'k' ? (white ? 'h1' : 'h8') : (white ? 'a1' : 'a8')) : null;
      const accept = () => { if (drill) return playUser(false); delete noteAt[ply]; forward(); };
      if (exp && sqName(exp.from) === from && (sqName(exp.to) === to || to === rookSq)) {
        if (!exp.promo) return accept();
        const was = ply;
        draw();
        return void askPromo(white).then((k) => {
          if (!k || ply !== was || !canPlay()) return;
          if (k === exp.promo.toLowerCase()) accept(); else { tried += k; miss(to); }
        });
      }
      if (moves[ply].alt?.some((u) => u.slice(0, 4) === from + to)) { // as good as the lesson's move: say so, count nothing
        noteAt[ply] = { cls: 'info', html: 'That works too. The lesson has another move in mind.' }; say('That works too. Try the lesson’s move.');
        draw(); renderFeed(); return;
      }
      miss(to);
    }
    // The position goes into the mistake log; the line itself comes back on its own schedule
    const logSlip = (u) => { const m = moves[ply], r = Chess.resolveSan(fenAt(ply), m.s); if (r && c < App.MY0) App.slip({ fen: fenAt(ply), want: [Chess.name(r.from) + Chess.name(r.to) + (r.promo || '').toLowerCase(), ...(m.alt || [])], you: u, kind: App.kindOf(App.courseOf(c), study.id), name: `${study.name}, line ${li + 1}`, why: m.c || Chess.explain.move(fenAt(ply), Chess.name(r.from) + Chess.name(r.to) + (r.promo || '').toLowerCase()), href: at(li, 'study'), by: 'line' }); };
    let tried = '';
    function miss(to) {
      wrong = to; streak++; sound('wrong');
      say(drill ? 'Not the book move. Try again.' : 'Not quite. Follow the highlighted move.');
      if (drill) { mistakes++; if (streak === 1) logSlip(tried); }
      const a = tried.slice(0, 2), b = tried.slice(2, 4), mate = drill && legalTargets(fenAt(ply), a).includes(b) && Chess.explain.mateInOne(Chess.play(fenAt(ply), a, b, tried[4] || null));
      noteAt[ply] = { cls: 'bad', html: drill ? `Not the book move.${mate ? ` It allows <b>${esc(mate)}</b>, which is mate.` : ''}${streak >= 2 ? ' Try a hint.' : ''}` : 'Not quite. Follow the green arrow.' };
      if (drill && !mate) judge(tried, noteAt[ply]);
      const el = $('#bd'); el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
      draw(); renderFeed(); renderFoot();
      setTimeout(() => { wrong = null; if (!finished) draw(); }, 600);
    }
    // What the engine makes of a wrong move in Drill, added to the note when it is ready. Without the engine the note stays as it is.
    let engine = null;
    async function judge(u, note) {
      const was = ply, f = fenAt(ply), book = moves[ply].f;
      if (!legalTargets(f, u.slice(0, 2)).includes(u.slice(2, 4))) return;
      try {
        engine ||= App.makeEngine();
        const got = await App.answer(engine, Chess.play(f, u.slice(0, 2), u.slice(2, 4), u[4] || null)), ours = Chess.hasMoves(book) ? -(await engine.go(book, 13, 1500, 1))[0].cp : 1e4;
        if (tk !== App.token || ply !== was || noteAt[ply] !== note) return;
        const text = got.cp >= ours - 30 ? 'It is a sound move too, but this line goes another way.' : got.text;
        note.html += ` ${text}`; say(text.replace(/<[^>]+>/g, '')); renderFeed();
      } catch (e) { engine?.quit(); engine = null; }
    }
    const mine = (sq) => { const p = parseFen(fenAt(ply)).b[idx(sq)]; return p && isW(p) === userWhite; };
    let prevSel = null;
    function setPremove(from, to) {
      pre = [from, to]; sel = null; dots = [];
      say(`Premove ${from} to ${to}.`);
      draw();
    }
    function firePremove() {
      if (!pre || !canPlay()) return;
      const was = ply;
      timer = setTimeout(() => { // short pause, so the opponent's move is seen first
        if (!pre || ply !== was || !canPlay()) return;
        const [from, to] = pre; pre = null;
        if (mine(from) && legalTargets(fenAt(ply), from).includes(to)) return attempt(from, to);
        say('Premove cancelled.'); draw(); // their move made it illegal: drop it, no mistake counted
      }, 250);
    }
    $('#bd').addEventListener('contextmenu', (e) => {
      if (!pre && !(sel && waiting())) return;
      e.preventDefault(); pre = null; sel = null; dots = []; draw();
    });
    bd.canDrag = (sq) => (canPlay() || waiting()) && mine(sq);
    bd.onSquare = (sq, kind) => {
      if (!canPlay() && !waiting()) return;
      if (kind === 'click') { if (prevSel === sq) { sel = null; dots = []; draw(); } return; } // tapping the selected piece again deselects it
      prevSel = sel;
      if (mine(sq)) { sel = sq; pre = null; dots = canPlay() ? legalTargets(fenAt(ply), sel) : []; }
      else if (sel) return canPlay() ? attempt(sel, sq) : setPremove(sel, sq);
      else pre = null;
      draw();
    };
    bd.onDrop = (from, to) => {
      if (!mine(from)) return;
      if (canPlay()) attempt(from, to); else if (waiting()) setPremove(from, to);
    };

    const onKey = (e) => {
      if (!plain(e) || (e.target.closest && e.target.closest('input,textarea,select,.pop'))) return;
      const onCtl = !!(e.target.closest && e.target.closest('a,button,summary')); // Enter/Space belong to a focused control
      if (!drill) {
        if (e.key === 'ArrowRight' || (!onCtl && (e.key === 'Enter' || e.key === ' '))) { stopAuto(); forward(); }
        else if (e.key === 'ArrowLeft') jump(ply - 1);
        else if (e.key === 'Home') jump(0); else if (e.key === 'End') jump(n);
        else return;
        e.preventDefault();
      } else if (e.key === 'h') act('hint');
      else if (e.key === 'Enter' && finished && !onCtl) { const nx = $('#nxt'); if (nx) nx.click(); }
    };
    const onPrefs = () => refresh();
    document.addEventListener('keydown', onKey);
    window.addEventListener('prefs', onPrefs);
    App.cleanup = () => { document.removeEventListener('keydown', onKey); window.removeEventListener('prefs', onPrefs); clearTimers(); stopAuto(); engine?.quit(); };

    if (drill) startDrill();
    else {
      refresh();
      if (!isUserPly(0) && guided()) timer = setTimeout(forward, 1200); // Black courses: White opens by itself
    }
  }


  App.view('l', viewLine);
})();
