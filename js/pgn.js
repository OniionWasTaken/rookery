// Reads and writes games (PGN) and checks positions (FEN). Pasted text is data: every move is replayed by the rules, and nothing is ever run as code.
// A node: { s: SAN, f: FEN after it, u: 'e2e4q', c: comment, x: marks, k: [next moves, the main one first] }. The root has only f, c, x and k.
// Marks: 'Ge2e4' is a green arrow, 'Re4' a red square (G, R, Y, B), as in [%cal] and [%csl].
(function () {
  'use strict';
  const { parseFen, resolveSan, play, inCheck, name, toSan } = Chess;
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', NAGS = { 1: '!', 2: '?', 3: '!!', 4: '??', 5: '!?', 6: '?!' };
  const root = (f) => ({ f, c: '', x: [], k: [] });

  // -> { fen } completed and tidied, or { error } in words
  function fen(text) {
    const [pos = '', turn = 'w', castle = '-', ep = '-', half = '0', full = '1'] = String(text).trim().split(/\s+/), rows = pos.split('/'), no = (error) => ({ error });
    if (rows.length !== 8 || rows.some((r) => /[^1-8pnbrqkPNBRQK]/.test(r) || [...r].reduce((n, c) => n + (+c || 1), 0) !== 8)) return no('The board needs eight rows of eight squares.');
    if (!/^[wb]$/.test(turn)) return no('It must say whose move it is: w or b.');
    const { b } = parseFen(`${pos} ${turn}`), count = (p) => b.filter((x) => x === p).length;
    if (count('K') !== 1 || count('k') !== 1) return no('Each side needs exactly one king.');
    if (/[pP]/.test(rows[0] + rows[7])) return no('A pawn cannot stand on the first or last rank.');
    for (const [side, re] of [['White', /[PNBRQK]/], ['Black', /[pnbrqk]/]]) if (b.filter((x) => x && re.test(x)).length > 16) return no(`${side} has more than sixteen pieces.`);
    if (count('P') > 8 || count('p') > 8) return no('A side has more than eight pawns.');
    if (inCheck(`${pos} ${turn === 'w' ? 'b' : 'w'} - - 0 1`)) return no(`${turn === 'w' ? 'Black' : 'White'} is in check, so it cannot be ${turn === 'w' ? 'White' : 'Black'}’s move.`);
    const at = { K: 'e1h1', Q: 'e1a1', k: 'e8h8', q: 'e8a8' }, here = (s, p) => b[Chess.idx(s)] === p; // a castling right needs its king and rook at home
    const rights = ['K', 'Q', 'k', 'q'].filter((c) => castle.includes(c) && here(at[c].slice(0, 2), c < 'a' ? 'K' : 'k') && here(at[c].slice(2), c < 'a' ? 'R' : 'r')).join('') || '-';
    const e = /^[a-h][36]$/.test(ep) && ep[1] === (turn === 'w' ? '6' : '3') && !here(ep, undefined) && b[Chess.idx(ep)] === null && here(ep[0] + (turn === 'w' ? '5' : '4'), turn === 'w' ? 'p' : 'P') ? ep : '-';
    return { fen: [pos, turn, rights, e, /^\d{1,3}$/.test(half) ? +half : 0, /^[1-9]\d{0,3}$/.test(full) ? +full : 1].join(' ') };
  }

  // One move in the notation people really use: 0-0, e8Q, e8(Q), e.p., Nge2, R1a3, dxe5
  function san(f, t) {
    const clean = t.replace(/0/g, 'O').replace(/[+#!?]+$/, '').replace(/e\.?p\.?$/, '').replace(/^([a-h](?:x[a-h])?[18])\(?=?([QRBN])\)?$/, '$1=$2');
    const r = resolveSan(f, /^O-O(-O)?$/.test(clean) ? clean : t.replace(/[+#!?]+$/, '').replace(/e\.?p\.?$/, '').replace(/^([a-h](?:x[a-h])?[18])\(?=?([QRBN])\)?$/, '$1=$2')); if (!r) return null;
    const a = name(r.from), b = name(r.to), promo = (r.promo || '').toLowerCase(); if (!Chess.legalTargets(f, a).includes(b)) return null;
    if (/^[pP]$/.test(parseFen(f).b[r.from]) && /[18]/.test(b[1]) && !promo) return null;
    return { s: toSan(f, a, b, promo), f: play(f, a, b, promo), u: a + b + promo, c: '', x: [], k: [] };
  }
  function comment(node, text) {
    const marks = []; const words = text.replace(/\[%(c[as]l) ([^\]]*)\]/g, (_, kind, list) => { for (const m of list.split(',')) if ((kind === 'cal' ? /^[GRYB]([a-h][1-8]){2}$/ : /^[GRYB][a-h][1-8]$/).test(m.trim())) marks.push(m.trim()); return ''; }).replace(/\[%[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
    node.c = [node.c, words].filter(Boolean).join(' '); node.x.push(...marks);
  }

  // Text with one or more games -> { games: [{ tags, root, result, error }], more: true if some were left out }
  function read(text, most = 200) {
    const src = String(text).replace(/^\uFEFF/, '').replace(/\r/g, ''), games = [];
    const re = /\[\s*([A-Za-z0-9_]+)\s+"((?:[^"\\]|\\.)*)"\s*\]|\{([^}]*)\}?|;([^\n]*)|(\()|(\))|\$(\d+)|(1-0|0-1|1\/2-1\/2|½-½|\*)|(\d+)\s*\.+|([^\s(){};]+)/g; // each alternative moves on, so no input can make it loop
    let g = null, node, stack, dead; const start = () => { g = { tags: {}, root: null, result: '*', error: '' }; node = null; stack = []; dead = 0; games.push(g); };
    const begin = () => { if (g.root) return; const f = g.tags.FEN ? fen(g.tags.FEN) : { fen: START }; if (f.error) { g.error = 'Its starting position is not possible. ' + f.error; dead = 1; } g.root = node = root(f.fen || START); };
    const parents = new Map();
    for (const m of src.matchAll(re)) {
      if (m[1] !== undefined) { if (!g || g.root) { if (games.length >= most) return { games, more: true }; start(); } g.tags[m[1].slice(0, 40)] = m[2].replace(/\\(.)/g, '$1').slice(0, 200); continue; }
      if (!g) { if (/^\s*$/.test(m[0])) continue; start(); }
      if (g.done) { if (m[8] || m[3] !== undefined || m[4] !== undefined) continue; if (games.length >= most) return { games, more: true }; start(); }
      begin();
      if (m[3] !== undefined || m[4] !== undefined) { if (!dead) comment(node, m[3] ?? m[4]); }
      else if (m[5]) { if (dead) dead++; else { stack.push(node); node = parents.get(node) || node; } }
      else if (m[6]) { if (dead > 1) dead--; else if (dead === 1 && stack.length) { dead = 0; node = stack.pop(); } else if (!dead && stack.length) node = stack.pop(); }
      else if (m[7]) { if (!dead && NAGS[m[7]] && node !== g.root) node.g = NAGS[m[7]]; }
      else if (m[8]) { if (!stack.length) { g.result = m[8] === '½-½' ? '1/2-1/2' : m[8]; g.done = true; } }
      else if (m[10] && !dead && !/^(\.+|--|Z0|e\.?p\.?)$/.test(m[10])) {
        const t = m[10].replace(/^\.+/, ''), nag = t.match(/[!?]{1,2}$/)?.[0]; if (/^[!?]+$/.test(t)) { if (node !== g.root) node.g = t.slice(0, 2); continue; }
        const next = san(node.f, t); if (!next) { const no = node.f.split(' '); g.error ||= `Move ${no[5]}${no[1] === 'b' ? '...' : '.'} ${t.slice(0, 12)} is not possible, so that line ends before it.`; dead = 1; continue; }
        const same = node.k.find((x) => x.u === next.u), n = same || next; if (nag) n.g = nag; if (!same) { node.k.push(n); parents.set(n, node); } node = n;
      }
    }
    return { games: games.filter((x) => x.root), more: false };
  }

  // -> PGN text, lines of at most 80 characters
  function write({ tags = {}, root: r, result = '*' }) {
    const t = { Event: '?', Site: '?', Date: '????.??.??', Round: '?', White: '?', Black: '?', Result: result, ...tags, ...(r.f !== START && { SetUp: '1', FEN: r.f }) }, out = [];
    const note = (n) => { const a = n.x.filter((m) => m.length > 3), s = n.x.filter((m) => m.length === 3), txt = [n.c.replace(/[{}]/g, ''), a.length ? `[%cal ${a.join()}]` : '', s.length ? `[%csl ${s.join()}]` : ''].filter(Boolean).join(' '); return txt && out.push(...`{${txt}}`.split(' ')); };
    const line = (from, number) => {
      for (let n = from, first = number; n.k.length; n = n.k[0], first = false) {
        const [, side, , , , no] = n.f.split(' '), put = (m, force) => { if (side === 'w') out.push(`${no}.`); else if (force) out.push(`${no}...`); out.push(m.s); if (m.g) out.push('$' + Object.keys(NAGS).find((k) => NAGS[k] === m.g)); return note(m); };
        const said = put(n.k[0], first); for (const v of n.k.slice(1)) { out.push('('); put(v, true); line(v, false); out.push(')'); }
        first = !!said || n.k.length > 1; if (n.k[0].k.length && first) { n = { k: [n.k[0]] }; line(n.k[0], true); return; }
      }
    };
    note(r); line(r, true); out.push(result);
    const rows = ['']; for (const w of out) { const last = rows.at(-1), glue = !last || last.endsWith('(') || w === ')' ? '' : ' '; if (last.length + w.length + 1 > 80) rows.push(w); else rows[rows.length - 1] += glue + w; }
    return `${Object.entries(t).map(([k, v]) => `[${k} "${String(v).replace(/[\\"]/g, '\\$&').replace(/\s+/g, ' ')}"]`).join('\n')}\n\n${rows.join('\n')}\n`;
  }
  Chess.pgn = { read, write, fen, san, root, START };
})();
