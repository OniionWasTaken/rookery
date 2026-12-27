// Calculation worksheet (#sheet/course/lesson/number): record candidate moves, replies and a verdict on the board, then compare with the answer.
(function () {
  'use strict';
  const { P, $, $$, app, esc, title, save, to, sk, crumbs, sound, moveSound, plyOf, mvNo, MY0 } = App;
  const { parseFen, name: sqName, Board } = Chess;
  const VERDICT = { ww: 'White is winning', wb: 'White is better', eq: 'About equal', bb: 'Black is better', bw: 'Black is winning' };
  const CHECKLIST = ['What changed with the last move?', 'Am I in check?', 'What is threatened?', 'Which pieces are undefended, on both sides?', 'Which forcing moves are there?', 'Which moves are my candidates?', 'What is the strongest reply to each?', 'Does my move leave anything hanging?'];
  const SHORT = [2, 5, 6, 7]; // the full list first, then four questions, then none
  const lead = (v) => ({ w: 1, b: -1 }[v[0]] || 0); // who the verdict favours

  function viewSheet({ c, h, s: si }, tk, [no = '0']) {
    App.loading();
    if (c >= MY0) return App.missing();
    return App.loadChapter(c, h).then((ch) => {
      if (tk !== App.token) return;
      const study = ch.studies[si], sheets = study.sheets || [], k = /^\d$/.test(no) ? +no : -1, sheet = sheets[k];
      if (!sheet) return App.missing('That worksheet does not exist.');
      const course = COURSES[c], back = to('s', c, h, si), key = `sheet/${sk(c, h, si)}/${sheet.id}`, heading = `Worksheet: ${study.name}`;
      title(heading); App.setLast(to('sheet', c, h, si) + '/' + k, heading);
      const turn = parseFen(sheet.fen).turn, ply0 = plyOf(sheet.fen), main = sheet.tree, answers = [main, ...(main[0].alt || [])];
      const num = (i) => mvNo(ply0 + i), text = (ms) => ms.map((m, i) => ((ply0 + i) % 2 && i ? '' : num(i) + ' ') + m.s).join(' ');
      const asks = sheet.list === 'none' ? [] : sheet.list === 'short' ? SHORT.map((i) => CHECKLIST[i]) : CHECKLIST;
      let rows = [], cur = null, pick = null, at = null, done = false; // rows: [{ moves: [{ s, f, u }], v }]; cur: the row being played; at: a move clicked in the answer

      app.innerHTML = `${crumbs([App.section(course), { t: course.name, h: to('c', c) }, { t: study.name, h: back }, { t: 'Worksheet' }])}<h1 class="sr">${esc(heading)}</h1>
        <div class="qlayout"><div><div class="boardwrap"><div id="bd" class="interactive"></div></div></div>
        <div class="sheet"><div class="qtype">Worksheet${sheets.length > 1 ? ` ${k + 1} of ${sheets.length}` : ''}</div><div class="prompt">${esc(sheet.prompt)}</div>
          ${asks.length ? `<details class="asks"${asks.length > 4 && innerWidth > 900 ? ' open' : ''}><summary>Ask yourself first</summary><ol>${asks.map((x) => `<li>${x}</li>`).join('')}</ol></details>` : ''}
          <div id="work"></div><div id="res" aria-live="polite"></div></div></div>`;
      const bd = Board($('#bd'), { orientation: turn, interactive: true });
      const here = () => at || rows[cur]?.moves.at(-1) || null, fen = () => here()?.f || sheet.fen;
      const draw = (extra = {}) => bd.render(fen(), { last: here() ? [here().u.slice(0, 2), here().u.slice(2, 4)] : null, ...extra });
      const hand = App.mover(bd, { fen, turn: () => (done ? null : parseFen(fen()).turn), move: play, draw: () => draw({ selected: hand.sel, dots: hand.dots }) });

      function play(a, b, promo) {
        hand.clear();
        const f0 = fen(), m = { s: Chess.toSan(f0, a, b, promo), f: Chess.play(f0, a, b, promo), u: a + b };
        const same = cur === null ? rows.findIndex((r) => r.moves[0].s === m.s) : -1;
        if (same >= 0) cur = same;
        else if (cur === null) { cur = rows.length; rows.push({ moves: [m], v: '' }); }
        else rows[cur].moves.push(m);
        moveSound(m.s); draw({ anim: true }); work();
      }
      // what is still missing before the answer may be shown
      const todo = () => {
        const r = rows[pick];
        if (rows.length < 2) return `Record ${rows.length ? 'one more candidate' : 'at least two candidates'}.`;
        if (!r) return 'Choose the move you would play.';
        return r.moves.length < 2 ? 'Add the reply you expect to your chosen move.' : !r.v ? 'Judge the final position of your chosen move.' : '';
      };
      function work() {
        const r = rows[cur], left = todo();
        $('#work').innerHTML = `<div class="msg info" id="tip">${!r ? `Play a move you want to consider for ${turn === 'w' ? 'White' : 'Black'}.` : r.moves.length < 2 ? 'Now play the strongest reply you can find.' : 'Go on for as long as moves are forced, then judge the final position.'}</div>
          <div class="controls"><button class="btn sm" id="new"${r ? '' : ' disabled'}>New candidate</button><button class="btn sm" id="undo"${r ? '' : ' disabled'}>Take back</button></div>
          ${rows.length ? `<ol class="cands">${rows.map((x, i) => `<li class="${i === cur ? 'on' : ''}"><button class="line" data-i="${i}">${text(x.moves)}</button>
            <select class="field" data-v="${i}" aria-label="Final position after ${x.moves[0].s}"><option value="">Judge the end</option>${Object.entries(VERDICT).map(([v, t]) => `<option value="${v}"${x.v === v ? ' selected' : ''}>${t}</option>`).join('')}</select>
            <label><input type="radio" name="pick" value="${i}"${pick === i ? ' checked' : ''}> My move</label></li>`).join('')}</ol>` : ''}
          <div class="controls"><button class="btn primary" id="cmp"${left ? ' disabled' : ''}>Compare with the answer</button>${left ? `<span class="muted small">${left}</span>` : ''}</div>`;
        const go = (i) => { cur = i; hand.clear(); draw(); work(); };
        $('#new').onclick = () => go(null);
        $('#undo').onclick = () => {
          r.moves.pop();
          if (!r.moves.length) { rows.splice(cur, 1); pick = pick === cur ? null : pick > cur ? pick - 1 : pick; cur = null; }
          go(cur);
        };
        $$('.cands .line').forEach((b) => (b.onclick = () => go(+b.dataset.i)));
        $$('.cands select').forEach((x) => (x.onchange = () => { rows[+x.dataset.v].v = x.value; work(); $(`[data-v="${x.dataset.v}"]`).focus(); }));
        $$('.cands input').forEach((x) => (x.onchange = () => { pick = +x.value; work(); $('.cands input:checked').focus(); }));
        $('#cmp').onclick = compare;
      }

      function compare() {
        const mine = rows[pick], best = main[0], replies = main[1] ? [main[1], ...(main[1].alt || []).map((x) => x[0])].map((m) => m.s) : [];
        const row = rows.find((r) => r.moves[0].s === best.s), ticks = [
          [!!row, `The best move, ${best.s}, was among your candidates`, `You did not consider ${best.s}`],
          [mine === row, 'You chose it', `You chose ${mine.moves[0].s}`],
          [!!row && replies.includes(row.moves[1]?.s), 'You expected a main reply', `The main reply is ${replies[0]}`],
          [!!row?.v && lead(row.v) === lead(best.v), 'You judged the final position correctly', `The verdict: ${VERDICT[best.v]}`],
        ], n = ticks.filter((t) => t[0]).length, prev = P.quiz[key];
        P.quiz[key] = { best: Math.max(prev?.best || 0, n), total: ticks.length, last: Date.now() }; save();
        const uci = (s) => { const x = Chess.resolveSan(sheet.fen, s); return sqName(x.from) + sqName(x.to) + (x.promo || '').toLowerCase(); }, right = answers.map((a) => a[0].s);
        if (!prev) App.mark('calc', n / ticks.length); // a second try is partly memory
        if (!right.includes(mine.moves[0].s)) App.slip({ fen: sheet.fen, want: right.map(uci), you: uci(mine.moves[0].s), kind: 'calc', name: heading, why: best.c, href: to('sheet', c, h, si) + '/' + k });
        done = true; cur = null; at = null; hand.clear(); draw(); sound(n >= 3 ? 'good' : 'wrong');
        const flat = [], button = (m, i, first) => { flat.push(m); return `<button class="mv" data-m="${flat.length - 1}">${(ply0 + i) % 2 && !first ? '' : num(i) + ' '}${m.s}</button>`; };
        // moves in order; other answers to a move are indented below it
        const branch = (ms, i0) => { let fresh = true; return ms.map((m, j) => {
          const i = i0 + j, html = button(m, i, fresh) + (m.c ? ` <span class="why">${esc(m.c)}</span> ` : ' ');
          const alt = i ? (m.alt || []).map((a) => `<div class="branch">${branch(a, i)}</div>`).join('') : '';
          fresh = !!(m.c || alt); return html + alt; }).join(''); };
        const others = rows.filter((r) => !answers.some((a) => a[0].s === r.moves[0].s)).map((r) => r.moves[0].s);
        $('.asks')?.remove(); $('#work').innerHTML = '';
        $('#res').innerHTML = `<div class="msg ${n === ticks.length ? 'good' : 'info'}"><b>${n} of ${ticks.length}</b><ul class="ticks">${ticks.map(([ok, yes, not]) => `<li class="${ok ? 'ok' : 'no'}">${ok ? yes : not}.</li>`).join('')}</ul></div>
          <p class="muted small">Your line: ${text(mine.moves)}. ${VERDICT[mine.v]}. Click a move below to see it on the board.</p>
          ${answers.map((a, i) => `<div class="answer"><div class="qtype">${i ? 'Also considered' : 'Best'}: ${a[0].s}. ${VERDICT[a[0].v]}</div><div>${branch(a, 0)}</div></div>`).join('')}
          ${others.length ? `<p class="muted small">Not covered here: ${others.join(', ')}. You can test ${others.length > 1 ? 'them' : 'it'} on the Analysis tab.</p>` : ''}
          <div class="controls" style="margin-top:14px">${sheets[k + 1] ? `<a class="btn primary" href="${to('sheet', c, h, si)}/${k + 1}">Next worksheet</a>` : `<a class="btn primary" href="${back}">Back to the lesson</a>`}<button class="btn" id="again">Try again</button></div>`;
        $$('.mv').forEach((b) => (b.onclick = () => { at = flat[+b.dataset.m]; $$('.mv.on').forEach((x) => x.classList.remove('on')); b.classList.add('on'); draw({ anim: true }); }));
        $('#again').onclick = App.route;
      }
      draw(); work();
    });
  }
  App.view('sheet', viewSheet);
})();
