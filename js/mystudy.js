// My study: the user's own lines and notes.
(function () {
  'use strict';
  const { P, $, $$, app, esc, say, plain, ic, VS, START, MY0, title, save, lk, myLines, dueLines, updateBadge, startSession, crumbs, fmtTokens, mvNo, moveSound, toast, armed } = App;
  const { name: sqName, Board } = Chess;

  function viewMy() {
    title('My openings');
    const items = Object.entries(P.my.items);
    let color = 'w';
    app.innerHTML = `${App.studyTabs('#my')}<h1>My openings</h1>
      <p class="lead">Add your own openings, note the ideas, then drill them.</p>
      <form class="card newstudy" id="newStudy">
        <label class="sr" for="newName">Name of the new study</label>
        <input class="field" id="newName" placeholder="Name it, e.g. King’s Gambit" autocomplete="off" maxlength="80">
        <div class="choices two" role="group" aria-label="You play"><button type="button" class="choice on" data-v="w" aria-pressed="true"><b>I play White</b></button><button type="button" class="choice" data-v="b" aria-pressed="false"><b>I play Black</b></button></div>
        <button class="btn primary">Create study</button>
      </form>
      <div class="grid lines" style="margin-top:20px">${items.map(([id, st]) => {
        const lines = myLines(+id, st), due = dueLines(lines).length;
        return `<div class="card linecard"><div class="th"><div class="board" data-id="${id}"></div>
          <div><b>${esc(st.name)}</b> ${due ? `<span class="pill due">${due} due</span>` : ''}<div class="mvs">plays ${st.color === 'w' ? 'White' : 'Black'}, ${App.plural(lines.length, 'line')}</div></div></div>
          <div class="acts"><a class="btn sm" href="#my/${id}">Open</a>${lines.length ? `<button class="btn sm primary" data-drill="${id}">Drill all</button>` : ''}</div></div>`;
      }).join('')}</div>`;
    $$('.linecard .board', app).forEach((el) => {
      const st = P.my.items[el.dataset.id], mv = st.lines[0].moves, m = mv[Math.min(mv.length, 8) - 1];
      Board(el, { orientation: st.color }).render(m ? m.f : START);
    });
    $$('#newStudy .choice').forEach((b) => (b.onclick = () => {
      color = b.dataset.v;
      $$('#newStudy .choice').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
    }));
    $('#newStudy').onsubmit = (e) => {
      e.preventDefault();
      const id = Date.now(); // unique across devices, so two of them never create the same study number
      P.my.items[id] = { name: $('#newName').value.trim() || 'My study', color, lines: [{ intro: '', moves: [] }] };
      save();
      location.hash = `#my/${id}`;
    };
    $$('[data-drill]', app).forEach((b) => (b.onclick = () => startSession(myLines(+b.dataset.drill, P.my.items[b.dataset.drill]), P.my.items[b.dataset.drill].name, '#my')));
  }

  function viewMyStudy(id) {
    const st = P.my.items[id];
    if (!st) return App.missing('That study is not in this browser.');
    title(st.name);
    let li = 0, ply = 0;
    const ln = () => st.lines[li];
    const fenAt = (p) => (p ? ln().moves[p - 1].f : START);
    const keep = () => {
      if (P.my.gone[id]) return toast('This study was deleted on another device or in another tab. Changes are no longer saved.');
      st.at = Date.now(); const now = P.my.items[id];
      if (now !== st) { if (now) { st.lines = App.addLines(st, now).lines; if ((now.cut || 0) > (st.cut || 0)) st.cut = now.cut; } P.my.items[id] = st; } // syncing had put another copy in its place
      if (!save()) toast('Couldn’t save: this browser is blocking storage');
    };
    app.classList.add('wide');
    app.innerHTML = `
      <div class="lesson">
        ${App.frame()}
        <aside class="coach mystudy">
          <div class="coach-h">
            ${crumbs([{ t: 'My openings', h: '#my' }])}
            <label class="sr" for="stName">Study name</label>
            <input class="field name" id="stName" value="${esc(st.name)}" maxlength="80" autocomplete="off">
            <div class="row"><select class="field sm" id="lineSel" aria-label="Line"></select>
              <div class="tabs" id="stTabs"></div></div>
          </div>
          <div class="strip" id="strip"></div>
          <div class="feed" id="feed">
            <label class="notelabel" for="note" id="noteLabel"></label>
            <textarea class="field" id="note"></textarea>
            <p class="muted small" id="tip"></p>
          </div>
          <div class="coach-f">
            <div class="ctl"><button class="btn ibtn" data-a="first" aria-label="Go to start">${ic('first')}</button><button class="btn ibtn" data-a="prev" aria-label="Previous move">${ic('left')}</button><button class="btn ibtn" data-a="next" aria-label="Next move">${ic('right')}</button><button class="btn ibtn" data-a="last" aria-label="Go to end">${ic('last')}</button></div>
            <div class="opts-row"><button class="btn sm" data-a="color" id="colBtn"></button><button class="btn sm" data-a="new">New line</button><button class="btn sm" data-a="cut" id="cutBtn">Delete this move</button><button class="btn sm" data-a="delLine" id="delLine">Delete line</button><button class="btn sm" data-a="delStudy">Delete study</button></div>
          </div>
        </aside>
      </div>`;
    const bd = Board($('#bd'), { orientation: st.color, interactive: true });
    $('#bd').classList.add('interactive');

    function draw() {
      const m = ply ? ln().moves[ply - 1] : null, r = m ? Chess.resolveSan(fenAt(ply - 1), m.s) : null;
      bd.render(fenAt(ply), { last: r ? [sqName(r.from), sqName(r.to)] : null, selected: hand.sel, dots: hand.dots });
      $('#bd').setAttribute('aria-label', `Study board. ${fenAt(ply).split(' ')[1] === 'w' ? 'White' : 'Black'} to move.`);
    }
    function refresh() {
      hand.clear();
      draw();
      App.bars({ fens: Array.from({ length: ply + 1 }, (_, i) => fenAt(i)), name: (c) => (c === st.color ? 'You' : 'Opponent'), sub: (c) => (fenAt(ply).split(' ')[1] === c ? 'to move' : '') });
      const mv = ln().moves;
      $('#strip').innerHTML = mv.length ? `<ol class="movelist" aria-label="Moves">${mv.map((x, i) => `${i % 2 === 0 ? `<li class="pair"><span class="no">${(i >> 1) + 1}.</span>` : ''}<button class="mv${i + 1 === ply ? ' cur' : ''}" data-p="${i + 1}"${i + 1 === ply ? ' aria-current="step"' : ''}>${esc(x.s)}${x.c ? '<span aria-label="has a note"> ✎</span>' : ''}</button>${i % 2 || i === mv.length - 1 ? '</li>' : ''}`).join('')}</ol>` : '<span class="muted small">No moves yet</span>';
      const cur = $('#strip .mv.cur'); if (cur) cur.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      $('#lineSel').innerHTML = st.lines.map((o, i) => `<option value="${i}"${i === li ? ' selected' : ''}>Line ${i + 1}${o.moves.length ? `: ${esc(fmtTokens(o.moves.map((m) => m.s), 6))}` : ' (empty)'}</option>`).join('');
      const can = myLines(id, st).some((x) => x.l === li), base = `#l/my${id}/0/${li}`;
      $('#stTabs').innerHTML = can ? `<a href="${base}/study">Learn</a><a href="${base}/drill">Drill</a>` : '';
      $('#noteLabel').textContent = ply ? `Your note on ${mvNo(ply - 1)} ${mv[ply - 1].s}` : 'Your notes on this line';
      const note = $('#note');
      note.value = (ply ? mv[ply - 1].c : ln().intro) || '';
      note.placeholder = ply ? 'Why this move? What’s the idea, what should you watch for?' : 'What is this line about?';
      $('#tip').textContent = !mv.length ? 'Play the first move on the board, for both sides.' : ply < mv.length ? 'Play a different move here and it starts a new line from this position.' : can ? 'Keep playing moves to extend the line, or hit Drill.' : 'Add a move for your side and you can drill this.';
      $('#colBtn').textContent = `I play ${st.color === 'w' ? 'White' : 'Black'}`;
      $('#cutBtn').disabled = !ply;
      $('#delLine').hidden = st.lines.length < 2;
    }
    function move(a, b, promo) {
      const f0 = fenAt(ply);
      const s = Chess.toSan(f0, a, b, promo), m = { s, f: Chess.play(f0, a, b, promo), c: '' }, mv = ln().moves;
      if (ply === mv.length) mv.push(m);
      else if (mv[ply].s !== s) {
        const path = (o, n) => o.moves.slice(0, n).map((x) => x.s).join(' ');
        const want = (path(ln(), ply) + ' ' + s).trim();
        let j = st.lines.findIndex((o) => o.moves.length > ply && path(o, ply + 1) === want);
        if (j < 0) { j = st.lines.push({ intro: ln().intro, moves: mv.slice(0, ply).map((x) => ({ ...x })).concat(m) }) - 1; toast(`Started line ${j + 1}`); }
        else toast(`That’s line ${j + 1}`);
        li = j;
      }
      ply++; moveSound(s); keep(); refresh(); say(s);
    }
    function deleteLine() {
      // progress is keyed by line number, so the lines after this one bring theirs down with them
      const k = (i) => lk(MY0 + id, 0, 0, i);
      for (let i = li; i < st.lines.length; i++) for (const box of [P.lines, P.seen]) {
        if (i + 1 < st.lines.length && box[k(i + 1)]) box[k(i)] = box[k(i + 1)]; else delete box[k(i)];
      }
      st.lines.splice(li, 1);
      st.cut = Date.now(); // line numbers moved: this copy's progress keys are now the right ones
      li = Math.min(li, st.lines.length - 1); ply = 0;
    }
    function act(k, b) {
      const n = ln().moves.length;
      if (k === 'first') ply = 0;
      else if (k === 'prev') ply = Math.max(0, ply - 1);
      else if (k === 'next') ply = Math.min(n, ply + 1);
      else if (k === 'last') ply = n;
      else if (k === 'color') { st.color = st.color === 'w' ? 'b' : 'w'; bd.orientation = st.color; }
      else if (k === 'new') { const e = st.lines.findIndex((o) => !o.moves.length); li = e < 0 ? st.lines.push({ intro: '', moves: [] }) - 1 : e; ply = 0; }
      else if (k === 'cut') {
        if (!ply || (n > ply && !armed(b))) return; // deleting from the middle takes later moves with it
        ln().moves.length = --ply; st.less = Date.now(); // so that syncing does not bring the moves back
        if (!myLines(id, st).some((x) => x.l === li)) { delete P.lines[lk(MY0 + id, 0, 0, li)]; st.cut = Date.now(); }
      } else if (k === 'delLine') { if (!armed(b)) return; delete b.dataset.armed; b.textContent = 'Delete line'; deleteLine(); }
      else if (k === 'delStudy') {
        if (!armed(b)) return;
        for (const box of [P.lines, P.seen]) for (const key of Object.keys(box)) if (key.startsWith(`my${id}/`)) delete box[key];
        delete P.my.items[id];
        P.my.gone[id] = 1;
        if (P.last && P.last.hash.startsWith(`#l/my${id}/`)) P.last = null;
        save(); updateBadge(); location.hash = '#my'; return;
      }
      if (k !== 'first' && k !== 'prev' && k !== 'next' && k !== 'last') { keep(); updateBadge(); }
      refresh();
    }
    const turn = () => fenAt(ply).split(' ')[1];
    const hand = App.mover(bd, { fen: () => fenAt(ply), turn, move, draw, wrongSide: () => toast(`It’s ${turn() === 'w' ? 'White' : 'Black'} to move`) });
    const root = $('.coach.mystudy');
    root.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.p) { ply = +b.dataset.p; refresh(); } else if (b.dataset.a) act(b.dataset.a, b);
    };
    $('#lineSel').onchange = (e) => { li = +e.target.value; ply = 0; refresh(); };
    $('#stName').oninput = (e) => { st.name = e.target.value.trim() || 'My study'; keep(); };
    $('#note').oninput = (e) => {
      if (!ply) ln().intro = e.target.value;
      else { // lines that share the moves up to here share the note
        const path = (o) => o.moves.slice(0, ply).map((x) => x.s).join(' '), here = path(ln());
        for (const o of st.lines) if (o.moves.length >= ply && path(o) === here) o.moves[ply - 1].c = e.target.value;
      }
      keep();
    };
    const onKey = (e) => {
      if (!plain(e) || (e.target.closest && e.target.closest('input,textarea,select,.pop'))) return;
      const k = { ArrowLeft: 'prev', ArrowRight: 'next', Home: 'first', End: 'last' }[e.key];
      if (k) { e.preventDefault(); act(k); }
    };
    document.addEventListener('keydown', onKey);
    App.cleanup = () => document.removeEventListener('keydown', onKey);
    refresh();
  }


  App.view('my', ([id, sub]) => (id === undefined ? viewMy() : Object.hasOwn(App.myPages, id) ? App.myPages[id](sub) : viewMyStudy(+id)));
})();
