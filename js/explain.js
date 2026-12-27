// Says in words what a move does. Only facts the rules can prove: captures, checks, attacks, pins, opened lines, mate threats.
(function () {
  'use strict';
  const { parseFen, legalTargets, play, inCheck, hasMoves, toSan, reaches, idx, name } = Chess;
  const WORD = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }, VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
  const white = (p) => p === p.toUpperCase(), val = (p) => VAL[p.toLowerCase()], word = (p) => WORD[p.toLowerCase()], colour = (w) => (w ? 'White' : 'Black');
  const list = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1));
  const hits = (b, from, to) => from !== to && reaches({ b }, from, to, b[from].toUpperCase(), white(b[from]), true);
  // Could the piece on sq be taken back after `by` takes it? Tested with `by` already there: leaving its square may open a line.
  function guarded(b, sq, by) { const c = b.slice(); c[sq] = c[by]; c[by] = null; return c.some((p, i) => p && white(p) !== white(c[sq]) && hits(c, i, sq)); }
  const at = (b, i) => `the ${word(b[i])} on ${name(i)}`;
  const moves = (fen) => { const w = fen.split(' ')[1] === 'w'; return parseFen(fen).b.flatMap((p, i) => (p && white(p) === w ? legalTargets(fen, name(i)).map((t) => [name(i), t]) : [])); };
  const taken = (b, from, to) => b[to] || (/p/i.test(b[from]) && (from & 7) !== (to & 7) ? (white(b[from]) ? 'p' : 'P') : null); // en passant takes a pawn beside it

  // The mate in one the side to move has, as SAN, or null
  function mateInOne(fen) {
    for (const [a, t] of moves(fen)) for (const q of /p/i.test(parseFen(fen).b[idx(a)]) && /[18]/.test(t) ? ['q', 'n'] : ['']) { // r and b never mate where q does not
      const next = play(fen, a, t, q);
      if (inCheck(next) && !hasMoves(next)) return toSan(fen, a, t, q);
    }
    return null;
  }
  // For a queen, rook or bishop on `from`: the enemy piece it hits and the enemy piece right behind it, on each line
  function throughs(b, from) {
    const out = [];
    if (!/[qrb]/i.test(b[from])) return out;
    for (let i = 0; i < 64; i++) {
      if (!b[i] || white(b[i]) === white(b[from]) || !hits(b, from, i)) continue;
      const dr = Math.sign((i >> 3) - (from >> 3)), df = Math.sign((i & 7) - (from & 7));
      for (let r = (i >> 3) + dr, f = (i & 7) + df; r >= 0 && r < 8 && f >= 0 && f < 8; r += dr, f += df) {
        const k = r * 8 + f;
        if (b[k]) { if (white(b[k]) !== white(b[from])) out.push([i, k]); break; }
      }
    }
    return out;
  }

  // What the move does, as one sentence
  function move(fen, u) {
    const [a, t, promo] = [u.slice(0, 2), u.slice(2, 4), u[4]], from = idx(a), to = idx(t), b0 = parseFen(fen).b, next = play(fen, a, t, promo), b = parseFen(next).b;
    const san = toSan(fen, a, t, promo), me = white(b0[from]), got = taken(b0, from, to), king = b.indexOf(me ? 'k' : 'K'), own = (i) => b[i] && white(b[i]) === me, foe = (i) => b[i] && white(b[i]) !== me;
    const all = [...b.keys()], worth = (i, by) => val(b[i]) > val(b[by]) || (!/p/i.test(b[i]) && !guarded(b, i, by));
    const does = [], tail = [];
    if (/^O-O/.test(san)) does.push('castles');
    if (got) does.push(`takes ${b0[to] ? `the ${word(got)} on ${t}` : 'the pawn in passing'}`);
    if (promo) does.push(`promotes to a ${WORD[promo]}`);
    if (san.endsWith('#')) return `${san} ${list([...does, 'is checkmate'])}.`;
    if (inCheck(next)) {
      const by = all.filter((i) => own(i) && hits(b, i, king));
      if (by.length > 1) tail.push('The king has to move.');
      does.push(by.length > 1 ? 'checks the king with two pieces at once' : by[0] === to ? 'checks the king' : `opens the line for a check from ${at(b, by[0])}`);
    }
    const old = throughs(b0, from).map(String), back = moves(next).filter(([, x]) => x === t).map(([x]) => idx(x)); // back: pieces that can take the one that moved
    const lines = throughs(b, to).filter((x) => !old.includes(String(x)) && !back.includes(x[0])); // a piece that can take its pinner is not pinned
    const prey = all.filter((i) => i !== king && foe(i) && hits(b, to, i) && worth(i, to) && !lines.some(([f, k]) => f === i && k === king)); // a piece pinned to the king is named below
    if (prey.length) does.push(`attacks ${list(prey.map((i) => at(b, i)))}`);
    for (const [f, k] of lines) {
      if (k === king) does.push(`pins ${at(b, f)} to the king`);
      else if (f === king && !/p/i.test(b[k]) && worth(k, to)) does.push(`has ${at(b, k)} in its sights behind the king`);
      else if (f !== king && !prey.includes(f) && val(b[k]) > val(b[f]) && val(b[k]) > val(b[to])) does.push(`pins ${at(b, f)} to ${at(b, k)}`);
    }
    for (const i of all) if (i !== to && own(i) && /[qrb]/i.test(b[i]) && b0[i] === b[i]) for (const k of all) if (foe(k) && k !== king && hits(b, i, k) && !hits(b0, i, k) && worth(k, i)) does.push(`opens the line from ${at(b, i)} to ${at(b, k)}`);
    if (!inCheck(next)) { // if it were our move again, would there be a mate?
      const x = next.split(' '); x[1] = me ? 'w' : 'b'; x[3] = '-';
      const threat = mateInOne(x.join(' '));
      if (threat) does.push(`threatens ${threat.replace('#', '')} mate`);
    }
    const offer = val(b[to]) > (got ? val(got) : 0) && !/[pk]/i.test(b[to]) && back.length;
    return `${san} ${does.length ? list(does) : inCheck(fen) ? 'gets out of check' : 'is a quiet move: no check and no capture'}.${[...tail, ...(offer ? [`The ${word(b[to])} on ${t} can be taken.`] : [])].map((x) => ' ' + x).join('')}`;
  }
  // The other side's answer, shorter
  function reply(fen, u) {
    const a = u.slice(0, 2), t = u.slice(2, 4), b = parseFen(fen).b, got = taken(b, idx(a), idx(t));
    return `${toSan(fen, a, t, u[4])}${got ? ` takes the ${word(got)}` : ''}${moves(fen).length === 1 ? `${got ? ' and' : ''} is the only legal move` : got ? '' : ' is the reply'}.`;
  }
  // Pieces each side took while these moves were played: { w: [...], b: [...] } by colour of the taker
  function tally(fen, ucis) {
    const out = { w: [], b: [] };
    for (const u of ucis) {
      const b = parseFen(fen).b, from = idx(u.slice(0, 2)), got = taken(b, from, idx(u.slice(2, 4)));
      if (got) out[white(b[from]) ? 'w' : 'b'].push(word(got));
      fen = play(fen, u.slice(0, 2), u.slice(2, 4), u[4]);
    }
    return out;
  }
  // A guided look at a position: { check, checks, captures, threats, loose } as notation or "the knight on c6"
  function scan(fen) {
    const b = parseFen(fen).b, me = fen.split(' ')[1] === 'w', all = moves(fen).map(([a, t]) => [toSan(fen, a, t, 'q'), !!taken(b, idx(a), idx(t))]);
    const kept = (i) => b.some((p, k) => p && k !== i && white(p) === white(b[i]) && hits(b, k, i)), out = { check: inCheck(fen), count: all.length };
    out.checks = all.filter(([s]) => /[+#]$/.test(s)).map(([s]) => s); out.captures = all.filter(([s, x]) => x && !/[+#]$/.test(s)).map(([s]) => s);
    out.loose = [...b.keys()].filter((i) => b[i] && white(b[i]) !== me && !/[pk]/i.test(b[i]) && !kept(i)).map((i) => at(b, i));
    out.threats = [];
    if (!out.check) { // what could they do if it were their move?
      const x = fen.split(' '); x[1] = me ? 'b' : 'w'; x[3] = '-'; const f = x.join(' '), mate = mateInOne(f);
      out.threats = mate ? [`${mate.replace('#', '')} mate`] : [...new Set(moves(f).filter(([a, t]) => b[idx(t)] && !/p/i.test(b[idx(t)]) && (val(b[idx(t)]) > val(b[idx(a)]) || !guarded(b, idx(t), idx(a)))).map(([, t]) => `taking ${at(b, idx(t))}`))];
    }
    return out;
  }
  const pieces = (a) => { const n = {}; a.forEach((x) => (n[x] = (n[x] || 0) + 1)); return list(Object.entries(n).map(([x, k]) => (k > 1 ? `${['two', 'three', 'four'][k - 2] || k} ${x}s` : `a ${x}`))); };

  Chess.explain = { scan, list, move, reply, tally, pieces, mateInOne, colour };
})();
