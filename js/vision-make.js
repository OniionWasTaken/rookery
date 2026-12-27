// The questions of the board vision drills. No page code, so tools can check them (test-vision.mjs).
// pool: [position, next moves] from real games; lines: opening moves as SAN. Levels run from 0 to 2.
// A question: { ask, line, fen, shown, mark, squares + many | options + answer, after, last, arrows, why, slow }
//   shown: draw this position instead of fen until the answer is in; after: the position at the end; line: moves or pieces to read
(function () {
  'use strict';
  const { parseFen, legalTargets, resolveSan, toSan, play, inCheck, reaches, idx, name } = Chess;
  const EMPTY = '8/8/8/8/8/8/8/8 w - - 0 1', START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const WORD = { P: 'pawn', N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king' }, VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
  const white = (p) => p === p.toUpperCase(), side = (w) => (w ? 'White' : 'Black'), board = (fen) => parseFen(fen).b, all = [...Array(64).keys()];
  const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }, one = (a) => a[Math.floor(Math.random() * a.length)];
  const men = (fen) => board(fen).filter(Boolean).length, step = (f, u) => play(f, u.slice(0, 2), u.slice(2, 4), u[4]);
  const hits = (b, from, to) => from !== to && reaches({ b }, from, to, b[from].toUpperCase(), white(b[from]), true);
  const toFen = (b) => Array.from({ length: 8 }, (_, r) => b.slice(r * 8, r * 8 + 8).map((x) => x || '1').join('').replace(/1+/g, (m) => m.length)).join('/') + ' w - - 0 1';
  const called = (p) => (p ? `${white(p) ? 'White' : 'Black'} ${WORD[p.toUpperCase()]}` : 'Nothing');
  // "White: Kg1, Re1, e4. Black: Kg8."
  function listed(fen) {
    const b = board(fen), of = (w) => all.filter((i) => b[i] && white(b[i]) === w).sort((x, y) => 'KQRBNP'.indexOf(b[x].toUpperCase()) - 'KQRBNP'.indexOf(b[y].toUpperCase())).map((i) => b[i].toUpperCase().replace('P', '') + name(i)).join(', ');
    return `White: ${of(true)}. Black: ${of(false)}.`;
  }
  function numbered(fen, sans) {
    let n = +fen.split(' ')[5] || 1, w = fen.split(' ')[1] === 'w';
    return sans.map((s, i) => { const t = `${w ? `${n}. ` : i ? '' : `${n}... `}${s}`; if (!w) n++; w = !w; return t; }).join(' ');
  }
  const SIZE = [[0, 12], [13, 20], [21, 32]], sized = (pool, l) => { const [lo, hi] = SIZE[l]; return pool.filter(([f]) => men(f) >= lo && men(f) <= hi); };
  // try positions until one gives a question
  function until(list, make) { for (const x of shuffle(list)) { const q = make(x); if (q) return q; } return null; }

  // One white piece, both kings and a few pawns, chosen again until there are 2 to 8 squares to find.
  function setup(piece) {
    for (;;) {
      const b = Array(64).fill(null), free = shuffle(all), p = piece || one(['N', 'B', 'R', 'Q', 'K']), at = free.pop();
      b[at] = p;
      if (p !== 'K') b[free.pop()] = 'K';
      b[free.pop()] = 'k';
      for (let n = 0; n < 5; n++) { const i = free.pop(); if (!/[18]/.test(name(i)[1])) b[i] = n % 2 ? 'P' : 'p'; }
      const fen = toFen(b), squares = legalTargets(fen, name(at));
      // no king in check, and no pin to puzzle over: this drill is about movement
      if (squares.length < 2 || squares.length > 8 || inCheck(fen) || inCheck(fen.replace(' w ', ' b ')) || squares.length !== all.filter((i) => i !== at && !(b[i] && white(b[i])) && b[i] !== 'k' && hits(b, at, i)).length) continue;
      return { fen, from: name(at), word: WORD[p], squares };
    }
  }
  function moves(l, pool, piece) {
    if (l === 1) return until(pool, ([f]) => {
      const x = f.split(' '); x[2] = x[3] = '-'; const fen = x.join(' '), w = x[1] === 'w', b = board(fen); if (inCheck(fen)) return null;
      const i = one(all.filter((k) => b[k] && white(b[k]) === w && !/p/i.test(b[k]) && (!piece || b[k].toUpperCase() === piece) && legalTargets(fen, name(k)).length > 2)); if (i === undefined || legalTargets(f, name(i)).length !== legalTargets(fen, name(i)).length) return null; // no castling in this drill
      return { ask: `Click every square the ${side(w).toLowerCase()} ${WORD[b[i].toUpperCase()]} on ${name(i)} can legally move to.`, fen, mark: name(i), squares: legalTargets(fen, name(i)), many: true };
    });
    const { fen, from, word, squares } = setup(piece), ask = `Click every square the ${l ? 'white ' : ''}${word} on ${from} can move to. There are ${squares.length}.`;
    return l ? { ask, line: listed(fen), fen, shown: EMPTY, squares, many: true } : { ask, fen, mark: from, squares, many: true };
  }
  function pawns(l, pool) {
    const w = Math.random() < 0.5, p = w ? 'P' : 'p';
    const make = (fen) => { const b = board(fen), own = all.filter((i) => b[i] === p), squares = all.filter((t) => own.some((i) => hits(b, i, t))).map(name); return own.length < 2 ? null : { ask: `Click every square ${side(w)}’s pawns attack. Squares with a piece on them count too.`, fen, squares, many: true }; };
    if (l === 2) return until(sized(pool, 1), ([f]) => make(f));
    const b = Array(64).fill(null), free = shuffle(all.filter((i) => i > 7 && i < 56)); for (let n = 0; n < (l ? 4 : 2); n++) { b[free.pop()] = p; if (l) b[free.pop()] = w ? 'p' : 'P'; }
    return make(toFen(b));
  }
  function attackers(l, pool) {
    return until(sized(pool, l), ([fen]) => {
      const b = board(fen), w = Math.random() < 0.5, by = (t) => all.filter((i) => b[i] && white(b[i]) === w && hits(b, i, t));
      const t = one(all.filter((i) => !/k/i.test(b[i] || '') && by(i).length > (l ? 1 : 0))); if (t === undefined) return null;
      const what = !b[t] ? `attacks ${name(t)}` : `${white(b[t]) === w ? 'protects' : 'attacks'} the ${WORD[b[t].toUpperCase()]} on ${name(t)}`;
      return { ask: `Click every ${side(w).toLowerCase()} piece that ${what}. Pawns, the king and pinned pieces count too.`, fen, mark: name(t), squares: by(t).map(name), many: true };
    });
  }
  function loose(l, pool) {
    return until(sized(pool, l), ([fen]) => {
      const b = board(fen), w = Math.random() < 0.5, own = all.filter((i) => b[i] && white(b[i]) === w && !(l === 2 ? /k/i : /[kp]/i).test(b[i]));
      const squares = own.filter((i) => !all.some((k) => b[k] && white(b[k]) === w && hits(b, k, i))).map(name);
      return !squares.length || own.length < 2 ? null : { ask: `Click every ${side(w).toLowerCase()} piece that no other ${side(w).toLowerCase()} piece protects. Protection by the king, by pawns and by pinned pieces counts. Do not click the king${l === 2 ? '' : ' or the pawns'}.`, fen, squares, many: true };
    });
  }
  // Read a few moves, then say what stands on a square they touched.
  function stands(fen, ucis) {
    const end = ucis.reduce(step, fen), b0 = board(fen), b = board(end), touched = [...new Set(ucis.flatMap((u) => [u.slice(0, 2), u.slice(2, 4)]))], bare = touched.filter((s) => !b[idx(s)]);
    const sq = one(bare.length && Math.random() < 0.25 ? bare : touched.filter((s) => b[idx(s)])), answer = called(b[idx(sq)]), can = new Set([called(b0[idx(sq)]), 'Nothing']);
    for (const u of shuffle(ucis)) can.add(called(b[idx(u.slice(2, 4))]));
    for (const p of shuffle('PNBRQpnbrq')) can.add(called(p));
    can.delete(answer);
    return { sq, end, answer, options: shuffle([answer, ...[...can].slice(0, 3)]) };
  }
  const bare = (s) => (/^O/.test(s) ? s.replace(/[+#]/, '') : (/^[KQRBN]/.test(s) ? s[0] : 'P') + s.replace(/=.*|[+#]/g, '').slice(-2)); // piece and target square
  // Which move is possible now? The wrong ones are moves the same side's pieces would have on an empty board, or had before the moves: a line is blocked, a piece has left, a king would be in check.
  function possible(fen, before) {
    const b = board(fen), w = fen.split(' ')[1] === 'w', own = (g) => { const c = board(g); return all.filter((i) => c[i] && white(c[i]) === w && !/p/i.test(c[i])).map((i) => [c[i].toUpperCase(), i]); };
    const legal = all.flatMap((i) => (b[i] && white(b[i]) === w ? legalTargets(fen, name(i)).map((t) => toSan(fen, name(i), t, 'q').replace(/[+#]/g, '')) : [])), can = new Set(legal.map(bare)), yes = legal.filter((s) => /^[KQRBN]x?[a-h][1-8]$/.test(s));
    const no = new Set(), empty = Array(64).fill(null);
    for (const [p, i] of [...own(before), ...own(fen)]) for (const t of all) {
      if (i === t || can.has(p + name(t)) || !reaches({ b: empty }, i, t, p, w, true)) continue;
      no.add(p + (b[t] && white(b[t]) !== w ? 'x' : '') + name(t));
    }
    if (!yes.length) return null;
    const answer = one(yes), rest = shuffle(no), alike = rest.filter((s) => s[0] === answer[0]), other = rest.filter((s) => s[0] !== answer[0]), wrong = [...alike.slice(0, 1), ...other, ...alike.slice(1)].slice(0, 3);
    return wrong.length < 3 ? null : { ask: `Which of these moves can ${side(w)} play next?`, answer, options: shuffle([answer, ...wrong]) };
  }
  // Squares can be read off the moves with a little care, possible moves cannot: the higher levels ask more for those
  const question = (l, fen, ucis) => {
    const end = ucis.reduce(step, fen), p = Math.random() < [0.4, 0.2, 0.1][l] ? null : possible(end, fen);
    if (p) return p;
    const { sq, answer, options } = stands(fen, ucis); return { ask: `What stands on ${sq} after these moves?`, answer, options };
  };
  function track(l, pool) {
    const n = [2, 4, 6][l];
    return until(pool.filter(([, u]) => u.length >= n), ([fen, u]) => {
      const ucis = u.slice(0, n), end = ucis.reduce(step, fen); let f = fen; const sans = ucis.map((x) => { const s = toSan(f, x.slice(0, 2), x.slice(2, 4), x[4]); f = step(f, x); return s; });
      return { ...question(l, fen, ucis), line: numbered(fen, sans), fen, after: end, last: [ucis.at(-1).slice(0, 2), ucis.at(-1).slice(2, 4)], arrows: ucis.map((x) => [x.slice(0, 2), x.slice(2, 4), 'hint']), slow: true };
    });
  }
  // Every capture on one square, the cheapest piece first
  function captures(l, pool) {
    const need = [[2, 2], [3, 3], [4, 9]][l];
    return until(pool, ([fen]) => {
      const b = board(fen), w = fen.split(' ')[1] === 'w'; if (inCheck(fen)) return null;
      return until(all.filter((i) => b[i] && white(b[i]) !== w && !/k/i.test(b[i])), (t) => {
        const sans = [], ucis = [], sums = [0]; let f = fen;
        for (;;) {
          const now = board(f), me = f.split(' ')[1] === 'w', from = all.filter((i) => now[i] && white(now[i]) === me && legalTargets(f, name(i)).includes(name(t))).sort((x, y) => VAL[now[x].toLowerCase()] - VAL[now[y].toLowerCase()])[0];
          if (from === undefined) break;
          if (/p/i.test(now[from]) && /[18]/.test(name(t))) return null; // a promotion would change the count
          sums.push(sums.at(-1) + (me === w ? 1 : -1) * VAL[now[t].toLowerCase()]); sans.push(toSan(f, name(from), name(t))); ucis.push(name(from) + name(t)); f = step(f, ucis.at(-1));
        }
        if (sans.length < need[0] || sans.length > need[1]) return null;
        const net = sums.at(-1), say = (x) => (x === 0 ? 'Even' : `${x > 0 ? 'Wins' : 'Loses'} ${Math.abs(x)}`), below = Math.floor(Math.random() * 4); // how many options are smaller, so that no place among the four pays
        const near = (way) => [...new Set([...shuffle(sums.filter((x) => (x - net) * way > 0)), ...shuffle([1, 2, 3, 4, 5]).map((d) => net + d * way)])];
        const can = [...near(-1).slice(0, below), ...near(1).slice(0, 3 - below)].map(say);
        return { line: numbered(fen, sans), ask: `Count every capture. What does ${side(w)} win or lose in all?`, note: 'Pawn 1, knight 3, bishop 3, rook 5, queen 9.', fen, options: shuffle([say(net), ...can]), answer: say(net), after: f, last: [ucis.at(-1).slice(0, 2), name(t)], arrows: ucis.map((x) => [x.slice(0, 2), x.slice(2, 4), 'hint']), slow: true };
      });
    });
  }
  function blind(l, lines) {
    const n = [4, 8, 12][l];
    return until(lines.filter((x) => x.length > n), (line) => {
      const ucis = []; let f = START;
      for (const s of line.slice(0, n)) { const r = resolveSan(f, s); if (!r) return null; ucis.push(name(r.from) + name(r.to) + (r.promo || '')); f = step(f, ucis.at(-1)); }
      return { ...question(l, START, ucis), line: numbered(START, line.slice(0, n)), fen: f, shown: EMPTY, hide: true, slow: true, last: [ucis.at(-1).slice(0, 2), ucis.at(-1).slice(2, 4)] };
    });
  }
  function remember(l, pool) {
    const [lo, hi] = [[3, 6], [7, 9], [10, 13]][l];
    return until(pool.filter(([f]) => men(f) >= lo && men(f) <= hi), ([fen]) => ({ ask: 'Take your time and remember where every piece stands.', fen, list: listed(fen), place: true, slow: true }));
  }
  Chess.vision = { EMPTY, moves, pawns, attackers, loose, track, captures, blind, remember, listed, toFen };
})();
