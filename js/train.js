// Training: eight stages from "you are told the idea" to "is this really good?", and practice in listing candidate moves.
// The board and the feedback are the puzzle page's (App.trainRun). Checked positions: puzzles/training.json, made by tools/train-data.mjs.
(function () {
  'use strict';
  const { P, $, $$, app, esc, say, VS, title, save, oneOf, shuffle, crumbs, moveSound, PUZZLE_THEMES: PZ } = App;
  const { Board, explain } = Chess, ROUND = 10, PASS = 8;
  const step = (f, u) => Chess.play(f, u.slice(0, 2), u.slice(2, 4), u[4]), san = (f, u) => Chess.toSan(f, u.slice(0, 2), u.slice(2, 4), u[4]);
  const men = (f) => f.split(' ')[0].replace(/[^a-z]/gi, '').length, mine = ([, , moves]) => moves.split(' ').length / 2; // how many moves the solver has to find

  // The patterns a learner can be asked to name. Ideas that share a sacrifice are easy to argue about, so they are never offered against each other.
  const PATTERNS = ['fork', 'pin', 'skewer', 'discovered', 'doubleCheck', 'trapped', 'hanging', 'backRank', 'smothered', 'deflection', 'attraction', 'intermezzo', 'clearance', 'interference', 'xray', 'defender', 'overloading', 'desperado'];
  const ALIKE = ['deflection', 'attraction', 'clearance', 'interference', 'defender', 'intermezzo', 'overloading', 'desperado'];
  // What the explanation of a solution says when it contains a pattern, whatever its tags say
  const SHOWS = { fork: /attacks the \w+ on \w\d(,| and) the|checks the king.* attacks the/, pin: /pins/, skewer: /behind the king/, discovered: /opens the line/, doubleCheck: /two pieces at once/, backRank: /^([QR]\S*[18]|\S*[18]=[QR])# /m, smothered: /^N\S*# /m };
  // The same for patterns the sentences do not name: taking an unprotected piece; a queen, rook or bishop that hits something and then takes from where it stood; one that takes along a line that was closed before
  function also([, fen, moves]) {
    const out = [], u = moves.split(' '), seen = []; let f = fen;
    const f1 = step(fen, u[0]), b1 = Chess.parseFen(f1).b; // a piece taken later may have hung from the start
    if (u.some((m, i) => { const t = m.slice(2, 4), p = b1[Chess.idx(t)]; if (i < 3 || i % 2 === 0 || !/[qrbn]/i.test(p || '') || (p === p.toUpperCase()) === (f1.split(' ')[1] === 'w')) return false;
      const a = Chess.FILES.split('').flatMap((c) => [1, 2, 3, 4, 5, 6, 7, 8].map((r) => c + r)).find((q) => Chess.legalTargets(f1, q).includes(t)); if (!a) return false;
      const g = Chess.play(f1, a, t); return !Chess.parseFen(g).b.some((x, k) => x && Chess.legalTargets(g, Chess.name(k)).includes(t)); })) out.push('hanging');
    u.forEach((m, i) => {
      if (i === 1 && /[qrbn]/i.test(Chess.parseFen(f).b[Chess.idx(m.slice(2, 4))] || '')) { const g = step(f, m); if (!Chess.parseFen(g).b.some((p, k) => p && Chess.legalTargets(g, Chess.name(k)).includes(m.slice(2, 4)))) out.push('hanging'); }
      if (i % 2 && i > 2 && m.slice(0, 2) === u[i - 2].slice(2, 4) && /^[QRB].*x/.test(san(f, m))) out.push('skewer');
      if (i % 2) {
        const a = m.slice(0, 2), t = m.slice(2, 4), at = (g, s) => Chess.parseFen(g).b[Chess.idx(s)];
        if (/^[QRB].*x/.test(san(f, m)) && seen.some((g) => at(g, a) === at(f, a) && at(g, t) && !Chess.legalTargets(g, a).includes(t))) out.push('discovered');
        seen.push(f);
      }
      f = step(f, m);
    });
    return out;
  }
  const told = ([, fen, moves]) => { const out = []; let f = fen; moves.split(' ').forEach((u, i) => { if (i % 2) out.push(explain.move(f, u)); f = step(f, u); }); return out.join('\n'); };

  let pool = null; // every puzzle as [row, theme]
  const all = async () => (pool ||= (await Promise.all(Object.keys(PUZZLES).map(async (t) => (await App.loadPack(t)).map((p) => [p, t])))).flat());
  // one that fits, not shown in this round; new ones before those already tried
  function choose(list, skip) { const left = list.filter(([p]) => !skip.has(p[0])), fresh = left.filter(([p]) => !P.puz[p[0]]); return oneOf(fresh.length ? fresh : left); }
  const from = (ok) => async (skip) => choose((await all()).filter(([p, t]) => ok(p, t)), skip);
  const group = (...g) => (t) => g.includes(PZ[t][1]);

  const more = (a) => (a.length > 8 ? `${a.slice(0, 8).join(', ')} and ${a.length - 8} more` : a.join(', ')); // a full board can have twenty captures
  function help(fen) {
    const s = explain.scan(fen), row = (t, a) => (a.length ? `<li><b>${t}:</b> ${esc(more(a))}</li>` : '');
    return `<ul class="scan">${s.check ? `<li>You are in check. You have ${App.plural(s.count, 'legal move')}.</li>` : ''}${row('Checks', s.checks)}${row('Other captures', s.captures)}${row('Their unprotected pieces', s.loose)}${row('They would like', s.threats)}</ul><p class="muted small">Compare at least two moves. The answer can also be a quiet move.</p>`;
  }
  const YESNO = [['yes', 'Yes, a move wins'], ['no', 'No, nothing wins']];
  const ENDS = { win: 'I am winning', level: 'It is about level', loss: 'I am losing' }, worth = (e) => ({ win: 1000, draw: 0, loss: -1000 })[e] ?? e, ends = (e) => (worth(e) >= 300 ? 'win' : worth(e) <= -300 ? 'loss' : 'level'); // the limits of App.verdict

  const STAGES = {
    1: ['Recognition', 'You are told the idea. Find it on the board.', { hints: true, pick: from((p, t) => group('Core tactics', 'Checkmate')(t) && mine(p) <= 2 && p[3] < 1300) }],
    2: ['Guided calculation', 'The checks, captures and threats are listed. You compare them.', { hide: true, hints: true, help, pick: from((p, t) => group('Core tactics', 'Combinations')(t) && mine(p) === 2 && p[3] >= 900 && p[3] < 1500) }],
    3: ['On your own', 'No theme and no hints.', { hide: true, pick: from((p, t) => group('Core tactics', 'Combinations', 'Checkmate')(t) && mine(p) === 2 && p[3] >= 1100 && p[3] < 1700) }],
    4: ['Name the pattern', 'Say which pattern it is, then play it.', { hide: true, intro: () => 'Work it out on the board first.', pick: async (skip) => { const { tags } = await App.loadTraining(); return choose((await all()).filter(([p, t]) => PATTERNS.includes(t) && p[3] < 1700 && (tags[p[0]] || []).filter((x) => PATTERNS.includes(x)).join() === t), skip); },
      ask(row, theme) {
        const text = told(row), more = also(row), wrong = shuffle(PATTERNS.filter((t) => t !== theme && !more.includes(t) && !SHOWS[t]?.test(text) && !(ALIKE.includes(t) && ALIKE.includes(theme)))).slice(0, 3), name = PZ[theme][0].toLowerCase();
        return { text: 'Which pattern wins here?', options: shuffle([theme, ...wrong]).map((t) => [t, PZ[t][0]]), right: theme, after: `The pattern is ${name}.`, wrong: `Lichess files this one under ${name}. Now find the move.` };
      } }],
    5: ['Long combinations', 'Three moves or more. See the end before you start.', { hide: true, intro: (n) => `Your side has ${n} moves to find. Work out the whole line, with their best replies, before you play the first one.`, pick: from((p) => mine(p) >= 3 && p[3] >= 1000 && p[3] < 2100) }],
    6: ['Tactic or not?', 'A position from a game. Decide whether there is a winning move at all.', { hide: true, intro: () => 'In a game nobody tells you that there is something to find.', pick: async (skip) => {
      const { quiet } = await App.loadTraining();
      if (Math.random() < 0.5) { const q = oneOf(quiet.filter((x) => !skip.has(x[0]))); if (q) return [[q[0], q[1], '', 0, 0, '', 0], '', { still: true, free: true, quiet: q.slice(2) }]; }
      const p = choose((await all()).filter(([x, t]) => men(x[1]) >= 18 && x[3] >= 900 && x[3] < 1800 && !group('Checkmate')(t) && ends(x[4]) === 'win'), skip);
      return p && [...p, { still: true }];
    }, ask: (row, theme, { quiet }) => ({ text: 'Is there a move that wins by force or wins material?', options: YESNO, right: quiet ? 'no' : 'yes', next: quiet ? '' : 'Now find it.', wrong: quiet ? 'There is nothing to win here.' : 'There is one. Find it.' }) }],
    7: ['Defence', 'You are the one in trouble. Find the move that holds.', { hide: true, intro: () => 'Ask first what they threaten. Then find the move that defends.', pick: from((p) => p[5] && ends(p[4]) === 'level' && worth(p[4]) < 200 && worth(p[6]) <= -100) }],
    8: ['Is it really good?', 'Follow a line in your head and judge the end of it.', { hide: true, intro: () => '', pick: async (skip) => {
      const { lines } = await App.loadTraining(), want = oneOf(Object.keys(ENDS)), x = oneOf(lines.filter((l) => ends(l[3]) === want && !skip.has(l[0])));
      return x && [[x[0], x[1], x[2], 0, x[3], '', 0], '', { still: true, free: true, line: true }];
    }, ask([, fen, moves, , cp]) {
      const right = ends(cp); let f = fen, n = +fen.split(' ')[5] || 1;
      const text = moves.split(' ').map((u, i) => { const w = f.split(' ')[1] === 'w', s = `${w ? `${n}. ` : i ? '' : `${n}... `}${san(f, u)}`; if (!w) n++; f = step(f, u); return s; }).join(' ');
      return { text: `Play this line in your head: <b>${esc(text)}</b><br>How do you stand at the end?`, options: Object.entries(ENDS), right, after: 'Here is the line.', wrong: `${{ win: 'You are winning', level: 'It is about level', loss: 'You are losing' }[right]} at the end. Here is the line.` };
    } }],
  };
  const best = (k) => { const r = P.quiz['train/' + k]; return r ? `${r.best}/${r.total}` : ''; };
  App.trainingList = () => `<div class="section-h"><h2>Training in eight stages</h2></div><div class="themegrid">${Object.entries(STAGES).map(([k, [n, d]]) => `<a class="themecard" href="#train/${k}"><div><b>${k}. ${n}</b><div class="muted small">${d}</div></div><span class="muted small">${best(k)}</span></a>`).join('')}<a class="themecard" href="#train/challenge"><div><b>Challenge set</b><div class="muted small">Ten puzzles just above your level. No theme, no hints, one try.</div></div><span class="muted small">${best('challenge')}</span></a><a class="themecard" href="#train/candidates"><div><b>Candidate moves</b><div class="muted small">List the moves worth a look before you choose one.</div></div><span class="muted small">${best('candidates')}</span></a></div>`;

  function result(k, name, score, total, tk) {
    const key = 'train/' + k, prev = P.quiz[key], pass = score >= total * (PASS / ROUND), next = STAGES[+k + 1];
    P.quiz[key] = { best: Math.max(prev?.best || 0, score), total, last: Date.now() }; save();
    app.classList.remove('wide');
    app.innerHTML = `${crumbs([{ t: 'Puzzles', h: '#puzzles' }, { t: name }])}<div class="card" style="max-width:520px;margin:20px auto;text-align:center;padding:30px"><h1 class="qtype" id="done" tabindex="-1">${name}</h1><div class="score">${score}<span class="muted" style="font-size:1.4rem"> / ${total}</span></div>
      <p class="muted">${pass ? (next ? `Good. You are ready for stage ${+k + 1}, ${next[0].toLowerCase()}.` : 'Good. Come back to it now and then.') : `Take another round before you move on. ${Math.ceil(total * (PASS / ROUND))} right is a good mark to aim for.`}</p>
      <div class="controls" style="justify-content:center">${pass && next ? `<a class="btn primary" href="#train/${+k + 1}">Next stage</a>` : ''}<button class="btn${pass && next ? '' : ' primary'}" id="more">Another round</button><a class="btn" href="#puzzles">All puzzles</a></div></div>`;
    $('#more').onclick = async () => { if (App.cleanup) App.cleanup(); await open([k], tk); const h = $('#pzTitle'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); say(`${name}. ${h.textContent}.`); } };
    $('#done').focus({ preventScroll: true }); say(`${name}. ${score} of ${total} right.`);
  }

  // Candidate moves: list two or three moves, choose one, then compare with the engine
  async function candidates(tk) {
    const N = 5, name = 'Candidate moves', MAX = 3;
    App.loading(); title(name);
    const { quiet } = await App.loadTraining(), rows = (await all()).filter(([p, t]) => men(p[1]) >= 18 && mine(p) <= 3 && p[3] < 1700 && p[5] && !p[7]?.some((x) => x.startsWith('1:')) && !['Checkmate', 'Endgames'].includes(PZ[t][1]));
    if (tk !== App.token) return;
    // fen, good: the best moves with centipawns, other: the next best one of a puzzle
    const tactic = ([, fen0, moves, , end, other, cp]) => { const u = moves.split(' '), fen = step(fen0, u[0]); return { fen, good: [[u[1], end]], other: [other, cp] }; };
    const set = shuffle([...shuffle(quiet).slice(0, 2).map(([, fen, ...m]) => ({ fen, good: m })), ...shuffle(rows).slice(0, N - 2).map(([p]) => tactic(p))]);
    let n = 0, score = 0, engine = null;
    App.cleanup = () => { engine?.quit(); engine = null; };
    app.classList.add('wide');
    function ask() {
      if (n === set.length) return result('candidates', name, score, set.length, tk);
      const { fen, good, other } = set[n], turn = ++n, me = fen.split(' ')[1], list = []; // list: [uci, san]
      let over = false;
      app.innerHTML = `<div class="lesson">${App.frame()}
        <aside class="coach puzzle"><div class="coach-h">${crumbs([{ t: 'Puzzles', h: '#puzzles' }, { t: name }])}<div class="row"><h1 id="pzTitle" tabindex="-1">${me === 'w' ? 'White' : 'Black'} to move</h1><span class="tag">${n} of ${set.length}</span></div></div>
        <div class="feed" id="feed" role="status"></div><div class="coach-f"><div class="ctl" id="ctl"></div><div class="opts-row">${App.reportButton('btn sm')}</div></div></aside></div>`;
      const bd = Board($('#bd'), { orientation: me, interactive: true }); $('#bd').classList.add('interactive');
      App.bars({ fens: [fen], name: (c) => (c === me ? 'You' : 'Opponent') });
      const draw = () => { bd.render(fen, { selected: hand.sel, dots: hand.dots, arrows: list.map(([u]) => [u.slice(0, 2), u.slice(2, 4), 'hint']) }); $('#bd').setAttribute('aria-label', `${me === 'w' ? 'White' : 'Black'} to move. Play a move to add it to your list.`); };
      const side = () => {
        $('#feed').innerHTML = `<p>Which moves deserve a closer look? Play two or three of them on the board. Each goes on your list, and the board stays as it is. Then choose the one you would play.</p>${list.length ? `<div class="opts">${list.map(([u, s]) => `<div class="cand"><b>${esc(s)}</b><button class="btn sm" data-drop="${u}" aria-label="Remove ${esc(s)}">Remove</button><button class="btn sm" data-take="${u}"${list.length < 2 ? ' disabled' : ''} aria-label="Play ${esc(s)}">Play this</button></div>`).join('')}</div>` : ''}`;
        $('#ctl').innerHTML = `<span class="muted small">${list.length ? (list.length < 2 ? 'Add at least one more.' : list.length < MAX ? 'You can add one more, or choose.' : 'Your list is full.') : 'Your list is empty.'}</span>`;
      };
      const hand = App.mover(bd, { fen: () => fen, turn: () => (over || list.length >= MAX ? null : me), draw, move: (a, b, promo) => {
        const u = a + b + promo, s = san(fen, u); hand.clear();
        if (!list.some(([x]) => x === u)) { list.push([u, s]); moveSound(s); say(`${s} is on your list.`); }
        draw(); side();
      } });
      $('#feed').onclick = (e) => {
        const b = e.target.closest('button'); if (!b || over) return;
        if (b.dataset.drop) { list.splice(list.findIndex(([u]) => u === b.dataset.drop), 1); draw(); side(); ($('#feed button') || $('#pzTitle')).focus(); }
        else if (b.dataset.take) compare(b.dataset.take);
      };
      async function compare(take) {
        over = true; hand.clear(); draw();
        const here = () => tk === App.token && turn === n && $('#ctl');
        $('#feed').innerHTML = '<p>Comparing your moves…</p>'; $('#ctl').innerHTML = '';
        const known = new Map([...good, ...(other ? [other] : [])]), isGood = (u) => good.some(([x]) => x === u) || mates(u), said = [];
        const mates = (u) => { const f = step(fen, u); return Chess.inCheck(f) && !Chess.hasMoves(f); };
        let pick = false, seen = false, unknown = false; // unknown: the engine could not be loaded, and more moves than the listed ones may be good
        const value = async (u) => { // centipawns for the learner after u, or null without the engine
          if (mates(u)) return 1e5;
          if (known.has(u)) return known.get(u);
          const f = step(fen, u); if (!Chess.hasMoves(f)) return 0;
          try { engine ||= App.makeEngine(); const cp = -(await engine.go(f, 13, 1500, 1))[0].cp; return Math.abs(cp) > 9000 ? Math.sign(cp) * 1e5 : cp; } catch (e) { engine?.quit(); engine = null; return null; }
        };
        const best = worth(good[0][1]), clamp = (x) => Math.max(-1000, Math.min(1000, worth(x)));
        for (const [u, s] of list) {
          const cp = await value(u); if (!here()) return;
          const ok = isGood(u) || (cp !== null && clamp(best) - clamp(cp) <= 40); // as good as the best
          seen ||= ok; if (u === take) pick = ok;
          if (cp === null && !ok && u === take && good.length > 1) unknown = true;
          said.push(`<li${ok ? '' : ' class="no"'}><b>${esc(s)}</b>${u === take ? ' (your choice)' : ''} ${cp === null ? (ok ? 'is the best move' : good.length > 1 ? 'could not be checked without a connection' : 'is not the best move') : App.verdict(cp)}.</li>`);
        }
        if (!here()) return;
        score += pick; if (!unknown) { App.sound(pick ? 'good' : 'wrong'); App.mark('calc', pick ? 1 : 0); }
        if (!pick && !unknown) App.slip({ fen, want: good.map(([u]) => u), you: take, kind: 'calc', name, why: explain.move(fen, good[0][0]), href: '#train/candidates' });
        const names = good.map(([u]) => `<b>${esc(san(fen, u))}</b>`).join(', ');
        const why = good.length > 1 ? `Several moves are about equally good here: ${names}. No move wins.` : esc(explain.move(fen, good[0][0]));
        $('#pzTitle').textContent = pick ? 'Good choice' : unknown ? 'Not checked' : 'Not the best';
        $('#feed').innerHTML = `<div class="note ${pick ? 'good' : unknown ? 'info' : 'bad'}">${pick ? 'You chose a move that belongs at the top.' : unknown ? 'Your move could not be compared without a connection, so it earns no point this time.' : seen ? 'A best move was on your list, but you chose another. Compare the end of each line, not the first impression.' : `The best move was not on your list${good.length > 1 ? '' : `: <b>${esc(san(fen, good[0][0]))}</b>`}. Go through checks, captures and threats before you settle.`}</div><ul class="ticks">${said.join('')}</ul><p>${why}</p>`;
        bd.render(fen, { arrows: good.map(([u]) => [u.slice(0, 2), u.slice(2, 4), 'good']) });
        $('#ctl').innerHTML = `<button class="btn primary lg" style="flex:1" id="nx">${n === set.length ? 'See your score' : 'Next'}</button>`;
        $('#nx').onclick = ask; $('#nx').focus(); say($('#pzTitle').textContent + '.');
      }
      draw(); side(); if (n > 1) $('#pzTitle').focus({ preventScroll: true });
    }
    ask();
  }

  function open([k], tk) {
    if (k === 'candidates') return candidates(tk);
    if (k === 'challenge') { const goal = Math.min(App.puzzleLevel() + 100, App.premium() ? 2200 : MEMBERSHIP.puzzles - 120); return App.trainRun({ key: k, name: 'Challenge set', round: ROUND, hide: true, pick: from((p) => Math.abs(p[3] - goal) <= 120 || (goal < 700 && p[3] < 800)), result: (score) => result(k, 'Challenge set', score, ROUND, tk) }, tk); }
    const s = Object.hasOwn(STAGES, k) && STAGES[k];
    if (!s) return App.missing('There is no such stage.');
    return App.trainRun({ key: k, name: `${k}. ${s[0]}`, round: ROUND, ...s[2], result: (score) => result(k, s[0], score, ROUND, tk) }, tk);
  }
  App.view('train', open);
})();
