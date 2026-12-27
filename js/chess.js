// Minimal chess helpers: FEN parsing, SAN -> from/to resolution, and an SVG board.
// tools/perft.mjs checks the rules against published move counts; tools/test-rules.mjs checks the rest.
(function () {
  const FILES = 'abcdefgh';
  const idx = (name) => (8 - +name[1]) * 8 + FILES.indexOf(name[0]); // a8 = 0 ... h1 = 63
  const name = (i) => FILES[i & 7] + (8 - (i >> 3));
  const isWhitePiece = (p) => p && p === p.toUpperCase();

  function parseFen(fen) {
    const [pos, turn, castle = '-', ep] = fen.split(' ');
    const b = new Array(64).fill(null);
    let i = 0;
    for (const ch of pos) {
      if (ch === '/') continue;
      if (/\d/.test(ch)) i += +ch;
      else b[i++] = ch;
    }
    return { b, turn, castle, ep: ep && ep !== '-' ? ep : null };
  }

  const KN = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
  const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  function attacked(b, sq, byWhite) {
    const r = sq >> 3, f = sq & 7;
    const at = (rr, ff) => (rr < 0 || rr > 7 || ff < 0 || ff > 7 ? null : b[rr * 8 + ff]);
    const own = (p, t) => p && (byWhite ? p === t.toUpperCase() : p === t.toLowerCase());
    for (const [dr, df] of KN) if (own(at(r + dr, f + df), 'n')) return true;
    const pr = byWhite ? r + 1 : r - 1; // pawn attacking us sits one row "behind" us
    if (own(at(pr, f - 1), 'p') || own(at(pr, f + 1), 'p')) return true;
    for (let dr = -1; dr <= 1; dr++) for (let df = -1; df <= 1; df++) if ((dr || df) && own(at(r + dr, f + df), 'k')) return true;
    for (const [dr, df] of DIAG) {
      let rr = r + dr, ff = f + df, p;
      while ((p = at(rr, ff)) === null && rr >= 0 && rr < 8 && ff >= 0 && ff < 8) { rr += dr; ff += df; }
      if (p && (own(p, 'b') || own(p, 'q'))) return true;
    }
    for (const [dr, df] of ORTH) {
      let rr = r + dr, ff = f + df, p;
      while ((p = at(rr, ff)) === null && rr >= 0 && rr < 8 && ff >= 0 && ff < 8) { rr += dr; ff += df; }
      if (p && (own(p, 'r') || own(p, 'q'))) return true;
    }
    return false;
  }

  function pathClear(b, from, to) {
    const dr = Math.sign((to >> 3) - (from >> 3)), df = Math.sign((to & 7) - (from & 7));
    let r = (from >> 3) + dr, f = (from & 7) + df;
    while (r * 8 + f !== to) {
      if (b[r * 8 + f]) return false;
      r += dr; f += df;
    }
    return true;
  }

  function reaches(pos, from, to, type, white, capture) {
    const { b } = pos;
    const dr = (to >> 3) - (from >> 3), df = (to & 7) - (from & 7);
    const adr = Math.abs(dr), adf = Math.abs(df);
    switch (type) {
      case 'N': return (adr === 1 && adf === 2) || (adr === 2 && adf === 1);
      case 'K': return adr <= 1 && adf <= 1;
      case 'B': return adr === adf && adr > 0 && pathClear(b, from, to);
      case 'R': return (dr === 0 || df === 0) && adr + adf > 0 && pathClear(b, from, to);
      case 'Q': return ((adr === adf && adr > 0) || ((dr === 0 || df === 0) && adr + adf > 0)) && pathClear(b, from, to);
      case 'P': {
        const dir = white ? -1 : 1;
        if (capture) return dr === dir && adf === 1;
        if (df !== 0 || b[to]) return false;
        if (dr === dir) return true;
        const startRow = white ? 6 : 1;
        return dr === 2 * dir && (from >> 3) === startRow && !b[from + dir * 8];
      }
    }
    return false;
  }

  // SAN -> {from,to,promo,castle} for the side to move in `fen`; null if it is illegal, unreadable or ambiguous.
  function resolveSan(fen, san) {
    const pos = parseFen(fen), white = pos.turn === 'w', s = san.replace(/[+#!?]+$/, '');
    const castle = /^(O-O-O|0-0-0)$/.test(s) ? 'q' : /^(O-O|0-0)$/.test(s) ? 'k' : null;
    if (castle) {
      const row = white ? '1' : '8', from = 'e' + row, to = (castle === 'k' ? 'g' : 'c') + row;
      return pos.b[idx(from)] === (white ? 'K' : 'k') && legalTargets(fen, from).includes(to) ? { from: idx(from), to: idx(to), castle } : null;
    }
    const m = s.match(/^([KQRBN])?([a-h])?([1-8])?x?([a-h][1-8])(?:=?([QRBN]))?$/);
    if (!m) return null;
    const type = m[1] || 'P', piece = white ? type : type.toLowerCase();
    if (!!m[5] !== (type === 'P' && /[18]/.test(m[4][1]))) return null; // promotion must be named, and only then
    if (type === 'P' && !m[2] && s.includes('x')) return null;
    const cands = [];
    pos.b.forEach((p, i) => {
      const at = name(i);
      if (p !== piece || (m[2] && at[0] !== m[2]) || (m[3] && at[1] !== m[3])) return;
      if (type === 'P' && !m[2] && at[0] !== m[4][0]) return; // "e5" is a push, never a capture
      if (legalTargets(fen, at).includes(m[4])) cands.push(i);
    });
    return cands.length === 1 ? { from: cands[0], to: idx(m[4]), promo: m[5] || null } : null;
  }

  // Legal destination squares (names) for the piece on `from` — used for the little move dots.
  function legalTargets(fen, from) {
    const pos = parseFen(fen);
    const i = idx(from), p = pos.b[i];
    if (!p) return [];
    const white = isWhitePiece(p), type = p.toUpperCase();
    const out = [];
    for (let t = 0; t < 64; t++) {
      if (t === i) continue;
      const tp = pos.b[t];
      if (tp && isWhitePiece(tp) === white) continue;
      let capture = !!tp, ep = false;
      if (type === 'P') {
        const diag = (t & 7) !== (i & 7);
        if (diag) {
          ep = !tp && pos.ep === name(t);
          if (!tp && !ep) continue;
          capture = true;
        } else capture = false;
      }
      if (!reaches(pos, i, t, type, white, capture)) continue;
      const nb = pos.b.slice();
      nb[t] = nb[i]; nb[i] = null;
      if (ep) nb[t + (white ? 8 : -8)] = null;
      const ks = type === 'K' ? t : nb.findIndex((x) => x === (white ? 'K' : 'k'));
      if (ks >= 0 && attacked(nb, ks, !white)) continue;
      out.push(name(t));
    }
    if (type === 'K') { // castling: the right, the rook, empty squares, and not out of, through or into check
      const r = white ? 7 : 0, rights = pos.castle;
      const free = (...fs) => fs.every((f) => !pos.b[r * 8 + f]);
      if (i === r * 8 + 4) {
        const safe = (...fs) => fs.every((f) => !attacked(pos.b, r * 8 + f, !white)), rook = (f) => pos.b[r * 8 + f] === (white ? 'R' : 'r');
        if (rights.includes(white ? 'K' : 'k') && rook(7) && free(5, 6) && safe(4, 5, 6)) out.push(name(r * 8 + 6));
        if (rights.includes(white ? 'Q' : 'q') && rook(0) && free(1, 2, 3) && safe(4, 3, 2)) out.push(name(r * 8 + 2));
      }
    }
    return out;
  }

  // ---------- making moves (analysis board) ----------
  // FEN after moving from -> to (square names). The move must already be known to be legal.
  function play(fen, from, to, promo) {
    const pos = parseFen(fen), b = pos.b;
    const f = idx(from), t = idx(to), p = b[f], white = isWhitePiece(p), type = p.toUpperCase();
    let capture = !!b[t];
    if (type === 'P' && (f & 7) !== (t & 7) && !b[t]) { b[t + (white ? 8 : -8)] = null; capture = true; } // en passant
    const q = promo || 'q';
    b[t] = type === 'P' && (t >> 3) === (white ? 0 : 7) ? (white ? q.toUpperCase() : q.toLowerCase()) : p;
    b[f] = null;
    if (type === 'K' && Math.abs((t & 7) - (f & 7)) === 2) {
      const row = f - (f & 7), k = (t & 7) === 6, rook = row + (k ? 7 : 0);
      b[row + (k ? 5 : 3)] = b[rook]; b[rook] = null;
    }
    let rights = pos.castle || '-';
    const lost = { e1: 'KQ', e8: 'kq', h1: 'K', a1: 'Q', h8: 'k', a8: 'q' };
    for (const sq of [from, to]) for (const c of lost[sq] || '') rights = rights.replace(c, '');
    const rows = [];
    for (let r = 0; r < 8; r++) rows.push(b.slice(r * 8, r * 8 + 8).map((x) => x || '1').join('').replace(/1+/g, (m) => m.length));
    const old = fen.split(' ');
    const ep = type === 'P' && Math.abs(t - f) === 16 ? name((f + t) / 2) : '-';
    return [rows.join('/'), white ? 'b' : 'w', rights || '-', ep, type === 'P' || capture ? 0 : (+old[4] || 0) + 1, (+old[5] || 1) + (white ? 0 : 1)].join(' ');
  }
  function inCheck(fen) {
    const pos = parseFen(fen), white = pos.turn === 'w', k = pos.b.indexOf(white ? 'K' : 'k');
    return k >= 0 && attacked(pos.b, k, !white);
  }
  function hasMoves(fen) {
    const pos = parseFen(fen), white = pos.turn === 'w';
    return pos.b.some((p, i) => p && isWhitePiece(p) === white && legalTargets(fen, name(i)).length);
  }
  function toSan(fen, from, to, promo) {
    const pos = parseFen(fen), p = pos.b[idx(from)], type = p.toUpperCase();
    let s;
    if (type === 'K' && Math.abs(FILES.indexOf(from[0]) - FILES.indexOf(to[0])) === 2) s = to[0] === 'g' ? 'O-O' : 'O-O-O';
    else if (type === 'P') s = (from[0] !== to[0] ? from[0] + 'x' : '') + to + (/[18]/.test(to[1]) ? '=' + (promo || 'q').toUpperCase() : '');
    else {
      const rivals = [];
      pos.b.forEach((x, i) => { if (x === p && name(i) !== from && legalTargets(fen, name(i)).includes(to)) rivals.push(name(i)); });
      const d = !rivals.length ? '' : !rivals.some((r) => r[0] === from[0]) ? from[0] : !rivals.some((r) => r[1] === from[1]) ? from[1] : from;
      s = type + d + (pos.b[idx(to)] ? 'x' : '') + to;
    }
    const next = play(fen, from, to, promo);
    return s + (inCheck(next) ? (hasMoves(next) ? '+' : '#') : '');
  }

  // The same position for the repetition rule: an en-passant square counts only if the capture is really possible.
  function posKey(fen) {
    const x = fen.split(' '), pawn = x[1] === 'w' ? 'P' : 'p';
    const ep = x[3] && x[3] !== '-' && parseFen(fen).b.some((p, i) => p === pawn && legalTargets(fen, name(i)).includes(x[3]));
    return `${x[0]} ${x[1]} ${x[2]} ${ep ? x[3] : '-'}`;
  }
  // Is the game over? `fens` is every position so far. -> null | { win: 'w' | 'b', why } | { why }
  function outcome(fens) {
    const fen = fens[fens.length - 1], x = fen.split(' ');
    if (!hasMoves(fen)) return inCheck(fen) ? { win: x[1] === 'w' ? 'b' : 'w', why: 'Checkmate' } : { why: 'Stalemate' };
    if (+x[4] >= 100) return { why: 'Draw by the fifty-move rule' };
    const men = parseFen(fen).b.map((p, i) => [p, ((i >> 3) + i) & 1]).filter(([p]) => p && !/k/i.test(p));
    if ((men.length < 2 && men.every(([p]) => /[nb]/i.test(p))) || (men.every(([p]) => /b/i.test(p)) && new Set(men.map((m) => m[1])).size === 1)) return { why: 'Draw: not enough material to mate' };
    const same = fens.filter((f) => f.split(' ')[0] === x[0]); // cheap test first
    if (same.length > 2 && same.filter((f) => posKey(f) === posKey(fen)).length > 2) return { why: 'Draw by repetition' };
    return null;
  }

  // ---------- SVG board ----------
  // Our own drawings, 100 by 100: [outline, lines inside it]. The same on every device, unlike the chess signs of a font.
  const SHAPE = {
    p: ['M50 16a12.5 12.5 0 0 1 8.500 21.600c6 3.200 9 7 9 9.900h-9c1 12 5.500 19 12.500 25 3.500 3 5 7.500 5 13.500H24c0-6 1.500-10.500 5-13.500 7-6 11.500-13 12.500-25h-9c0-2.900 3-6.700 9-9.900A12.500 12.500 0 0 1 50 16z', 'M33 74h34'],
    r: ['M25 17h11v8h8.500v-8h11v8H64v-8h11v18l-8 8v24l7 8v11H26V75l7-8V43l-8-8z', 'M34 42h32M34 68h32'],
    n: ['M38 12l9 9c20 2 31 20 31 44 0 8-.5 14-2 21H29c0-13 5-20 13-27 5-4.500 7-8 7-12-4 4-10 6-15 6.500L27 61c-2 2-5 2-7 .5l-4-4.500c-1.500-2-1-4 0-6l13-20 5-7z', 'M35.500 34.500h.1M57 30c8 7 12 18 12 34M35 78h38'],
    b: ['M50 9a6.500 6.500 0 0 1 4.500 11.200C65 28 71 37 71 46c0 7-3.500 12.500-9 16v7c6 1.500 13 6 14 17H24c1-11 8-15.500 14-17v-7c-5.500-3.500-9-9-9-16 0-9 6-18 16.500-25.800A6.500 6.500 0 0 1 50 9z', 'M39 62h22M39 69h22M50 33v17M42 41h16'],
    q: ['M28 68L16 33l17 17-2-27 13 24 6-29 6 29 13-24-2 27 17-17-12 35c3 3.500 4 9 4 18H24c0-9 1-14.500 4-18zM10 29a5 5 0 1 0 10 0a5 5 0 1 0-10 0zM25.500 19a5 5 0 1 0 10 0a5 5 0 1 0-10 0zM45 14a5 5 0 1 0 10 0a5 5 0 1 0-10 0zM64.500 19a5 5 0 1 0 10 0a5 5 0 1 0-10 0zM80 29a5 5 0 1 0 10 0a5 5 0 1 0-10 0z', 'M30 68h40M27 77h46'],
    k: ['M46.500 8h7v6H60v7h-6.500v8c3-2.500 8-4.500 14-4.500 10 0 17 7 17 16.500 0 10-8 17-12.500 27 3 3.500 4 9 4 18H24c0-9 1-14.500 4-18-4.500-10-12.500-17-12.500-27 0-9.500 7-16.500 17-16.500 6 0 11 2 14 4.500v-8H40v-7h6.500z', 'M50 36v30M30 68h40M27 77h46'],
  };

  // One piece. The piece style's CSS variables set the colours, or show the letter instead of the drawing.
  function pieceSvg(p, cx, cy, sq = '') {
    const t = p.toLowerCase(), [shape, lines] = SHAPE[t];
    return `<g class="pc ${isWhitePiece(p) ? 'w' : 'b'}" data-sq="${sq}" data-man="${p}"><g transform="translate(${cx - 50} ${cy - 50})"><path class="g" d="${shape}"/><path class="ln" d="${lines}"/><text class="t" x="50" y="74" text-anchor="middle">${t.toUpperCase()}</text></g></g>`; // moves are animated on the outer group, so the place is set on the inner one
  }

  const WORD = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
  const show = { coords: true, dots: true, last: true, anim: true }; // display settings, shared by every board

  function Board(el, opts = {}) {
    const self = {
      el,
      orientation: opts.orientation || 'w',
      fen: null,
      state: {},
      onSquare: opts.onSquare || null,
      onDrop: opts.onDrop || null,
      interactive: !!opts.interactive,
    };
    el.classList.add('board'); el.board = self;
    let down = null, cursor = null, keys = false, pointing = false; // keys: the board is being used from the keyboard

    function px(i) {
      let c = i & 7, r = i >> 3;
      if (self.orientation === 'b') { c = 7 - c; r = 7 - r; }
      return [c * 100 + 50, r * 100 + 50];
    }

    function arrow(from, to, cls) {
      const [x1, y1] = px(idx(from)), [x2, y2] = px(idx(to));
      const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
      if (!len) return '';
      const ux = dx / len, uy = dy / len;
      const head = 34, w = 11;
      const sx = x1 + ux * 22, sy = y1 + uy * 22;
      const ex = x2 - ux * (head - 6), ey = y2 - uy * (head - 6);
      const tx = x2 - ux * 10, ty = y2 - uy * 10;
      const bx = x2 - ux * head, by = y2 - uy * head;
      return `<g class="arrow ${cls}"><line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}" stroke-width="${w * 1.3}" stroke-linecap="round"/>` +
        `<polygon points="${tx},${ty} ${bx - uy * w * 1.4},${by + ux * w * 1.4} ${bx + uy * w * 1.4},${by - ux * w * 1.4}"/></g>`;
    }

    self.render = function (fen, state = {}) {
      self.fen = fen || self.fen;
      self.state = state;
      const pos = parseFen(self.fen);
      const flip = self.orientation === 'b';
      let svg = `<svg viewBox="0 0 800 800" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">`;
      for (let i = 0; i < 64; i++) {
        const [cx, cy] = px(i);
        const light = ((i >> 3) + (i & 7)) % 2 === 0;
        svg += `<rect x="${cx - 50}" y="${cy - 50}" width="100" height="100" class="sq ${light ? 'l' : 'd'}" data-sq="${name(i)}"/>`;
      }
      // highlights
      const hl = (sq, cls) => { const [cx, cy] = px(idx(sq)); return `<rect x="${cx - 50}" y="${cy - 50}" width="100" height="100" class="hl ${cls}"/>`; };
      if (state.last && show.last) for (const sq of state.last) svg += hl(sq, 'last');
      if (inCheck(self.fen)) svg += hl(name(pos.b.indexOf(pos.turn === 'w' ? 'K' : 'k')), 'check');
      if (state.selected) svg += hl(state.selected, 'sel');
      if (state.premove) for (const sq of state.premove) svg += hl(sq, 'pre');
      if (state.tint) for (const [sq, cls] of state.tint) svg += hl(sq, cls);
      if (state.marks) for (const sq of state.marks) svg += hl(sq, 'mark');
      if (state.wrong) svg += hl(state.wrong, 'wrong');
      if (state.hint) svg += hl(state.hint, 'hint');
      const dotted = show.dots ? state.dots || [] : [];
      const a = state.ann;
      if (a) {
        for (const sq of a.is || []) svg += hl(sq, 'idea');
        for (const sq of a.ts || []) svg += hl(sq, 'threat');
      }
      // coordinates
      if (show.coords) for (let k = 0; k < 8; k++) {
        const fileIdx = flip ? 7 - k : k;
        const rankNum = flip ? k + 1 : 8 - k;
        svg += `<text x="${k * 100 + 93}" y="794" class="coord ${(k + 7) % 2 ? 'l' : 'd'}" text-anchor="end">${FILES[fileIdx]}</text>`;
        svg += `<text x="6" y="${k * 100 + 22}" class="coord ${k % 2 ? 'l' : 'd'}">${rankNum}</text>`;
      }
      // pieces
      for (let i = 0; i < 64; i++) {
        const p = pos.b[i];
        if (!p) continue;
        const [cx, cy] = px(i);
        svg += pieceSvg(p, cx, cy, name(i));
      }
      for (const sq of dotted) {
        const [cx, cy] = px(idx(sq));
        svg += pos.b[idx(sq)]
          ? `<circle cx="${cx}" cy="${cy}" r="46" class="dot cap"/>`
          : `<circle cx="${cx}" cy="${cy}" r="16" class="dot"/>`;
      }
      if (a) {
        for (const [f, t] of a.ia || []) svg += arrow(f, t, 'idea');
        for (const [f, t] of a.ta || []) svg += arrow(f, t, 'threat');
      }
      if (state.arrows) for (const [f, t, cls] of state.arrows) svg += arrow(f, t, cls || 'idea');
      if (keys) { const [cx, cy] = px(idx(cursor)); svg += `<rect x="${cx - 45}" y="${cy - 45}" width="90" height="90" class="cursor"/>`; }
      svg += `</svg>`;
      if (self.interactive) { el.tabIndex = 0; el.setAttribute('role', 'application'); el.setAttribute('aria-roledescription', 'chess board'); }
      else if (el.hasAttribute('tabindex')) { el.tabIndex = -1; el.setAttribute('role', 'img'); }
      el.innerHTML = svg;
      if (drag && drag.started) { const dp = pieceAt(drag.sq); if (dp) dp.style.opacity = '0.25'; } // re-rendered mid-drag
      // slide the moved piece from its origin square (only when the caller asks for it)
      if (show.anim && state.anim && state.last && el.animate && !self.skipAnim) {
        const [f, t] = state.last;
        const piece = el.querySelector(`.pc[data-sq="${t}"]`);
        if (piece && f !== t) {
          const [x1, y1] = px(idx(f)), [x2, y2] = px(idx(t));
          piece.animate([{ transform: `translate(${x1 - x2}px,${y1 - y2}px)` }, { transform: 'translate(0,0)' }], { duration: 170, easing: 'ease-out' });
        }
      }
    };

    function sqFromEvent(e) {
      const svg = el.querySelector('svg');
      if (!svg) return null;
      const r = svg.getBoundingClientRect();
      const s = Math.min(r.width, r.height);
      const x = (e.clientX - r.left - (r.width - s) / 2) / s, y = (e.clientY - r.top - (r.height - s) / 2) / s;
      if (x < 0 || x >= 1 || y < 0 || y >= 1) return null;
      let c = Math.floor(x * 8), rr = Math.floor(y * 8);
      if (self.orientation === 'b') { c = 7 - c; rr = 7 - rr; }
      return name(rr * 8 + c);
    }

    self.squareAt = sqFromEvent;
    // ---- drag & drop: press a piece, move >5px and a floating copy follows the pointer;
    // releasing over another square drops it there. A plain press/release is still a "click".
    let drag = null, ghost = null;
    const pieceAt = (sq) => el.querySelector(`.pc[data-sq="${sq}"]`);
    function endDrag() {
      if (ghost) ghost.remove();
      ghost = null; drag = null;
      document.body.classList.remove('dragging');
    }
    function moveGhost(e) {
      if (!ghost) return;
      const s = ghost.dataset.size | 0;
      ghost.style.left = e.clientX - s / 2 + 'px';
      ghost.style.top = e.clientY - s / 2 + 'px';
    }
    el.addEventListener('pointerdown', (e) => {
      pointing = true; keys = false;
      if (!self.interactive || (e.button !== undefined && e.button > 0)) return;
      const sq = sqFromEvent(e);
      if (!sq) return;
      down = sq;
      if (self.onSquare) self.onSquare(sq, 'down'); // may re-render the board
      if (pieceAt(sq) && (!self.canDrag || self.canDrag(sq))) {
        drag = { sq, x: e.clientX, y: e.clientY, started: false, id: e.pointerId };
        try { el.setPointerCapture(e.pointerId); } catch (err) {}
      }
    });
    el.addEventListener('pointermove', (e) => {
      if (!drag) return;
      if (!drag.started) {
        if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
        const p = pieceAt(drag.sq);
        if (!p) return endDrag();
        drag.started = true;
        const rect = el.querySelector('svg').getBoundingClientRect();
        const size = Math.round(Math.min(rect.width, rect.height) / 8);
        const [cx, cy] = px(idx(drag.sq));
        ghost = document.createElement('div');
        ghost.className = 'ghost board'; // "board" so the piece styles, which are scoped to .board, apply to it
        ghost.dataset.size = size;
        ghost.style.width = ghost.style.height = size + 'px';
        ghost.innerHTML = `<svg viewBox="${cx - 50} ${cy - 50} 100 100" width="${size}" height="${size}">${p.outerHTML}</svg>`;
        document.body.appendChild(ghost);
        document.body.classList.add('dragging');
        p.style.opacity = '0.25'; // leave a faint "shadow" on the origin square
      }
      moveGhost(e);
    });
    function release(e, cancelled) {
      const wasDrag = drag && drag.started;
      const from = down;
      endDrag();
      down = null;
      if (cancelled) { if (wasDrag) self.render(self.fen, self.state); return; }
      const sq = sqFromEvent(e);
      const stBefore = self.state;
      self.skipAnim = wasDrag; // a dropped piece is already where the user put it: no slide
      if (from && sq && sq !== from && self.onDrop) self.onDrop(from, sq);
      else if (from && sq === from && !wasDrag && self.onSquare) self.onSquare(sq, 'click');
      self.skipAnim = false;
      if (wasDrag && self.state === stBefore) self.render(self.fen, self.state); // rejected drop: snap the piece back
    }
    el.addEventListener('pointerup', (e) => { if (self.interactive) release(e, false); });
    // ---- keyboard: the arrows move a cursor, Enter or Space does what a click on that square would do.
    // A board focused by mouse leaves the keys to the page (arrows step through the moves).
    const tell = (text) => el.dispatchEvent(new CustomEvent('boardsay', { detail: text, bubbles: true }));
    const what = (sq) => { const p = parseFen(self.fen).b[idx(sq)]; return `${sq}, ${p ? `${isWhitePiece(p) ? 'white' : 'black'} ${WORD[p.toLowerCase()]}` : 'empty'}`; };
    const redraw = () => self.render(self.fen, { ...self.state, anim: false });
    el.addEventListener('focus', () => {
      if (pointing) { pointing = false; return; }
      if (!self.interactive) return;
      keys = true; cursor ||= self.orientation === 'w' ? 'e2' : 'e7'; redraw();
      tell(`${el.getAttribute('aria-label') || 'Chess board.'} Arrow keys move around the board, Enter ${self.state.fixed ? 'chooses a square' : 'picks up or drops a piece'}. ${what(cursor)}`);
    });
    el.addEventListener('blur', () => { pointing = false; if (keys) { keys = false; redraw(); } });
    el.addEventListener('keydown', (e) => {
      if (!keys || !self.interactive || e.ctrlKey || e.metaKey || e.altKey) return;
      const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
      if (!step && e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault(); e.stopPropagation();
      if (step) {
        const way = self.orientation === 'w' ? 1 : -1, f = FILES.indexOf(cursor[0]) + step[0] * way, r = +cursor[1] + step[1] * way;
        if (f < 0 || f > 7 || r < 1 || r > 8) return;
        cursor = FILES[f] + r; redraw();
        return tell(what(cursor));
      }
      if (!self.onSquare) return;
      self.onSquare(cursor, 'down'); self.onSquare(cursor, 'click');
      if (self.state.selected === cursor && !self.state.fixed) tell(`${what(cursor)}, picked up.${self.state.dots?.length ? ` Can go to ${self.state.dots.join(', ')}.` : ''}`);
    });
    el.addEventListener('pointercancel', (e) => release(e, true));
    return self;
  }

  window.Chess = { parseFen, resolveSan, legalTargets, Board, pieceSvg, play, inCheck, hasMoves, toSan, posKey, outcome, reaches, show, idx, name, FILES };
})();
