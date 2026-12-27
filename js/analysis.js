// Analysis board: a tree of moves with notes and drawings, Stockfish, setting up, opening, saving and copying positions and games.
(function () {
  'use strict';
  const { $, app, esc, say, plain, ic, VS, START, title, crumbs, moveSound, toast, save, P } = App;
  const { legalTargets, name: sqName, Board, pgn, parseFen, idx } = Chess;

  // Our own copy (site/engine), run in a worker. A page opened as a file, or hosted on claude.ai, may not start a worker of its own and uses an older copy from cdnjs.
  // It is GPL software: the page says so and links to its source.
  const ENGINE_URL = 'https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/10.0.2/stockfish.min.js';
  const OWN = /^http/.test(location.protocol) && !window.claude; App.engineNo = OWN ? 19 : 10;
  App.engineWorker = () => {
    const w = OWN ? new Worker('engine/stockfish-19-lite-single.js') : new Worker(URL.createObjectURL(new Blob([`importScripts(${JSON.stringify(ENGINE_URL)});`], { type: 'text/javascript' })));
    const late = setTimeout(() => w.onerror?.(new Event('error')), 40000); // it stays silent when its .wasm file is refused, for example when a server sends the wrong type
    w.addEventListener('message', () => clearTimeout(late), { once: true });
    return w;
  };

  const TINT = { G: ['idea', 'idea'], R: ['threat', 'threat'], Y: ['hint', 'sel'], B: ['blue', 'mark'] }, MARKS = { '': 'No mark', '!': 'Good move', '!!': 'Excellent move', '!?': 'Interesting move', '?!': 'Doubtful move', '?': 'Mistake', '??': 'Serious mistake' };
  const DRAFT = 'opening-lab-analysis'; // the board as it was left, for this browser tab only
  const day = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  App.gameName = (tags) => { const ok = (x) => x && x !== '?'; return ok(tags.White) || ok(tags.Black) ? `${tags.White || '?'} – ${tags.Black || '?'}${/^\d{4}/.test(tags.Date) ? `, ${tags.Date.slice(0, 4)}` : ''}` : ok(tags.Event) ? tags.Event : ''; };
  // The hosted page blocks ordinary downloads and offers its own, which refuses .pgn but takes .txt
  window.claude?.use?.('downloads').catch(() => {}); // asked for early, so that a click can save at once
  App.download = async (name, text, type = 'text/plain') => {
    if (window.claude?.use) {
      try { await (await window.claude.use('downloads')).save({ filename: name.replace(/\.pgn$/, '.pgn.txt'), data: text }); } catch (e) { if (e?.code !== 'declined') App.toast('The file could not be saved here. Open the page in a browser on claude.ai and try again.'); }
      return;
    }
    const u = URL.createObjectURL(new Blob([text], { type })), a = document.createElement('a'); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10000);
  };

  async function viewAnalysis(args, tk) {
    title('Analysis');
    let tree = { tags: {}, root: pgn.root(START), result: '*' }, cur = tree.root, orientation = 'w', from = null, doc = { id: null }; // doc.id: the saved game this board belongs to. Undo keeps the holder, so a game saved later is known in its earlier states too
    let tab = 'moves', undo = [], redo = [], drawing = '', edit = null, found = [], said = '';
    const up = new Map(), link = () => { up.clear(); const todo = [tree.root]; for (let n; (n = todo.pop());) for (const k of n.k) { up.set(k, n); todo.push(k); } };
    const path = () => { const out = [cur]; while (up.has(out[0])) out.unshift(up.get(out[0])); return out; };
    const spot = () => path().slice(1).map((n) => up.get(n).k.indexOf(n)), go = (way) => { cur = tree.root; for (const i of way) { if (!cur.k[i]) break; cur = cur.k[i]; } };
    const add = (n, k) => { const same = n.k.find((x) => x.u === k.u); if (same) return same; n.k.push(k); up.set(k, n); return k; };
    const mainEnd = () => { let n = cur; while (n.k.length) n = n.k[0]; return n; };
    const open = (text) => { const g = pgn.read(text, 1).games[0]; if (!g) return null; tree = g; cur = g.root; link(); return g; };
    link();
    if (args[0] === 'moves') { // #analysis/moves/e2e4.e7e5, from the explorer
      for (const u of (args[1] || '').split('.').filter(Boolean)) {
        const f = cur.f, a = u.slice(0, 2), b = u.slice(2, 4);
        if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(u) || !legalTargets(f, a).includes(b) || App.isPromo(f, a, b) !== !!u[4]) return App.missing('Those moves cannot be played.');
        cur = add(cur, pgn.san(f, Chess.toSan(f, a, b, u[4])));
      }
    } else if (args[0] === 'fen') { // #analysis/fen/<position>
      let r; try { r = pgn.fen(decodeURIComponent(args.slice(1).join('/'))); } catch (e) { r = { error: 'The address is damaged.' }; }
      if (r.error) return App.missing(r.error);
      tree.root = cur = pgn.root(r.fen); orientation = r.fen.split(' ')[1]; link();
    } else if (args[0] === 'saved') { // #analysis/saved/<id>
      const x = Object.hasOwn(P.box, args[1]) && P.box[args[1]];
      if (!x || x.gone || !(x.pgn || x.fen)) return App.missing('That saved game or position is not in this browser.');
      if (x.pgn) { if (!open(x.pgn)) return App.missing('That saved game cannot be read.'); doc.id = args[1]; } else { tree.root = cur = pgn.root(x.fen); cur.c = x.note || ''; orientation = x.fen.split(' ')[1]; link(); }
      from = { href: '#my/saved', name: x.name || 'Saved' };
    } else if (args.length) { // #analysis/<course>/<lesson>/<line>/<move>
      const x = args.length >= 3 && App.locate(...args.slice(0, 3));
      if (!x) return App.missing();
      App.loading();
      const ch = await App.loadChapter(x.c, x.h);
      if (tk !== App.token) return;
      const L = App.resolveLine(ch.studies[x.s], x.l), at = Math.max(0, Math.floor(+args[3]) || 0);
      tree.root = cur = pgn.root(L.start); let stop = cur;
      L.moves.forEach((m, i) => { const n = cur && pgn.san(cur.f, m.s); if (n) { cur = add(cur, n); if (i < at) stop = cur; } }); cur = stop;
      orientation = L.side || App.courseOf(x.c).color;
      from = { href: App.to('l', x.c, x.h, x.s, x.l, 'study'), name: `${App.courseOf(x.c).chapters[x.h].studies[x.s].name}, line ${x.l + 1}` };
    } else try { const d = JSON.parse(sessionStorage.getItem(DRAFT)); if (d && open(d.pgn)) { go(d.way); doc.id = Object.hasOwn(P.box, d.id) ? d.id : null; orientation = d.side === 'b' ? 'b' : 'w'; } } catch (e) {}
    let on = true, paused = false, worker = null, state = 'loading', busy = false, stale = false, lines = [], depth = 0, raf = 0;
    const fen = () => (edit ? edit.fen : cur.f);
    const over = () => !Chess.hasMoves(fen());
    const result = () => Chess.outcome(path().map((x) => x.f));
    const num = (f, first) => { const x = f.split(' '); return x[1] === 'w' ? `${+x[5] || 1}.` : first ? `${+x[5] || 1}...` : ''; };
    const snap = () => ({ pgn: pgn.write(tree), way: spot(), doc }), keep = () => { try { sessionStorage.setItem(DRAFT, JSON.stringify({ ...snap(), id: doc.id, side: orientation })); } catch (e) {} };
    const change = (fn) => { undo.push(snap()); if (undo.length > 60) undo.shift(); redo = []; fn(); }; // every edit goes through here, so all of them can be undone

    app.classList.add('wide');
    app.innerHTML = `
      <div class="lesson ev">
        ${App.frame(true)}
        <aside class="coach analysis">
          <div class="coach-h">
            <div class="row"><div class="t">${from ? crumbs([{ t: from.name, h: from.href }]) : ''}<h1>Analysis</h1></div><b id="evalNum" aria-label="Evaluation">–</b>
              <button class="btn sm on" id="engTog" aria-pressed="true">Engine on</button></div>
          </div>
          <div class="englines" id="engLines"></div>
          <div class="tabs antabs" id="anTabs" role="group" aria-label="Panel"></div>
          <div class="feed" id="feed"></div>
          <div class="coach-f">
            <div class="ctl"><button class="btn ibtn" data-a="first" aria-label="Go to start">${ic('first')}</button><button class="btn ibtn" data-a="prev" aria-label="Previous move">${ic('left')}</button><button class="btn ibtn" data-a="next" aria-label="Next move">${ic('right')}</button><button class="btn ibtn" data-a="last" aria-label="Go to end">${ic('last')}</button></div>
            <div class="opts-row"><button class="btn sm" data-a="undo">Undo</button><button class="btn sm" data-a="redo">Redo</button><button class="btn sm" data-a="draw" id="drawBtn" aria-pressed="false" title="Draw arrows and mark squares. With a mouse you can also drag with the right button.">Draw</button><button class="btn sm" data-a="reset">New board</button></div>
          </div>
        </aside>
      </div>`;
    const bd = Board($('#bd'), { orientation, interactive: true });
    $('#bd').classList.add('interactive');
    App.board = { flip() { orientation = orientation === 'w' ? 'b' : 'w'; draw(); renderEngine(); keep(); }, keys: [['← →', 'step through the moves'], ['Home End', 'first and last']] };

    function draw() {
      const best = on && !edit && lines[0] && lines[0].pv[0], x = edit ? [] : cur.x;
      bd.orientation = orientation;
      bd.render(fen(), { last: cur.u && !edit ? [cur.u.slice(0, 2), cur.u.slice(2, 4)] : null, selected: hand.sel, dots: hand.dots, tint: x.filter((m) => m.length === 3).map((m) => [m.slice(1), TINT[m[0]][1]]),
        arrows: [...(best ? [[best.slice(0, 2), best.slice(2, 4), 'good']] : []), ...x.filter((m) => m.length === 5).map((m) => [m.slice(1, 3), m.slice(3), TINT[m[0]][0]])] });
      $('#bd').setAttribute('aria-label', edit ? 'Setting up a position.' : `Analysis board. ${fen().split(' ')[1] === 'w' ? 'White' : 'Black'} to move.`);
    }
    function renderBars() {
      const named = { w: tree.tags.White, b: tree.tags.Black };
      App.bars({ fens: edit ? [fen()] : path().map((x) => x.f), name: (c) => esc(named[c] && named[c] !== '?' ? named[c] : c === 'w' ? 'White' : 'Black'), sub: (c) => (fen().split(' ')[1] === c ? 'to move' : '') });
    }
    // ---------- the panel under the engine: moves, note, open, save ----------
    const root = $('.coach.analysis'); let nodes = [];
    function treeHtml() {
      nodes = [];
      const mv = (n, m, force) => `${num(n.f, force) ? `<span class="no">${num(n.f, force)}</span>` : ''}<button class="mv ${m === cur ? 'cur' : ''}" data-p="${nodes.push(m) - 1}"${m === cur ? ' aria-current="step"' : ''}>${esc(m.s)}${m.g || ''}</button>${m.c ? `<span class="mc">${esc(m.c)}</span>` : ''}`;
      const run = (n, force) => { let out = ''; while (n.k.length) { const [m, ...alt] = n.k; out += mv(n, m, force); for (const v of alt) out += `<span class="var">${mv(n, v, true)}${run(v, !!v.c)}</span>`; force = !!m.c || alt.length > 0; n = m; } return out; };
      return `${tree.root.c ? `<span class="mc">${esc(tree.root.c)}</span>` : ''}${run(tree.root, true)}`;
    }
    const panels = {
      moves: ['Moves', () => {
        const isMain = path().slice(1).every((n) => up.get(n).k[0] === n);
        return tree.root.k.length || tree.root.c ? `<div class="movelist tree">${treeHtml()}</div>${cur !== tree.root ? `<div class="opts-row treeacts">${isMain ? '' : '<button class="btn sm" data-a="up">Make this the main line</button>'}<button class="btn sm" data-a="cut">Delete from ${esc(cur.s)} on</button></div>` : ''}`
          : '<p class="muted small">Move pieces for either side. Go back and play another move to start a variation.</p>'; }],
      note: ['Note', () => `<label class="notelabel" for="anNote">${cur === tree.root ? 'Your notes on this game' : `Your note on ${num(up.get(cur).f, true)} ${esc(cur.s)}`}</label><textarea class="field" id="anNote" maxlength="3000">${esc(cur.c)}</textarea>
        ${cur === tree.root ? '' : `<label class="notelabel" for="anMark">Mark</label><select class="field sm" id="anMark">${Object.entries(MARKS).map(([k, v]) => `<option value="${k}"${(cur.g || '') === k ? ' selected' : ''}>${k ? k + ' ' : ''}${v}</option>`).join('')}</select>`}
        ${cur.x.length ? '<button class="btn sm" data-a="wipe">Clear the drawings here</button>' : ''}`],
      open: ['Open', () => edit ? setupHtml() : `<label class="notelabel" for="anText">Paste a game (PGN) or a position (FEN)</label><textarea class="field" id="anText" spellcheck="false" autocomplete="off"></textarea>
        <div class="opts-row"><button class="btn sm primary" data-a="load">Open it</button><label class="btn sm" for="anFile">Choose a file</label><input class="sr" type="file" id="anFile" accept=".pgn,.txt,.fen"><button class="btn sm" data-a="setup">Set up a position</button><a class="btn sm" href="#my/saved">Saved games</a></div>
        <p class="small" id="anSaid" role="status">${esc(said)}</p>${found.length > 1 ? `<div class="pick">${found.map((g, i) => `<button class="engline" data-g="${i}"><span>${esc(App.gameName(g.tags) || `Game ${i + 1}`)}</span></button>`).join('')}</div>` : ''}`],
      save: ['Save', () => `<label class="notelabel" for="anName">Name</label><input class="field" id="anName" maxlength="120" autocomplete="off" value="${esc((doc.id && P.box[doc.id]?.name) || App.gameName(tree.tags) || `Analysis, ${day()}`)}">
        <label class="notelabel" for="anFolder">Collection (optional)</label><input class="field" id="anFolder" maxlength="60" autocomplete="off" list="anFolders" value="${esc((doc.id && P.box[doc.id]?.folder) || '')}"><datalist id="anFolders">${App.folders().map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
        <div class="opts-row"><button class="btn sm primary" data-a="saveGame">${doc.id ? 'Save changes' : 'Save game'}</button><button class="btn sm" data-a="savePos">Save position</button><button class="btn sm" data-a="card">Practise this position</button></div>
        <p class="small" id="anSaid" role="status">${esc(said)}</p>
        <label class="notelabel" for="anFen">Position (FEN)</label><div class="copyrow"><input class="field sm" id="anFen" readonly value="${esc(fen())}"><button class="btn sm" data-copy="anFen">Copy</button></div>
        <label class="notelabel" for="anPgn">Game (PGN)</label><textarea class="field" id="anPgn" readonly>${esc(pgn.write(tree))}</textarea><div class="opts-row"><button class="btn sm" data-copy="anPgn">Copy</button><button class="btn sm" data-a="file">Download</button></div>`],
      ...(App.reviewPanel ? { review: ['Review', () => App.reviewPanel.html()] } : {}),
    };
    function renderPanel() {
      $('#anTabs').innerHTML = Object.entries(panels).map(([k, [t]]) => `<button class="${k === tab ? 'on' : ''}" data-tab="${k}" aria-pressed="${k === tab}">${t}</button>`).join('');
      $('#feed').innerHTML = panels[tab][1](); root.dataset.tab = edit ? 'setup' : tab;
      $('[data-a="undo"]').disabled = !undo.length; $('[data-a="redo"]').disabled = !redo.length;
      const b = $('#drawBtn'); b.classList.toggle('on', !!drawing); b.setAttribute('aria-pressed', !!drawing); b.textContent = drawing ? { G: 'Draw: green', R: 'Draw: red' }[drawing] : 'Draw';
      $('#feed .mv.cur')?.scrollIntoView({ block: 'nearest' });
    }
    const tell = (t) => { said = t; const el = $('#anSaid'); if (el) el.textContent = t; };
    // ---------- setting up a position ----------
    const fenOf = (e) => { const rows = []; for (let r = 0; r < 8; r++) rows.push(e.b.slice(r * 8, r * 8 + 8).map((x) => x || '1').join('').replace(/1+/g, (m) => m.length)); return `${rows.join('/')} ${e.turn} ${e.castle || '-'} ${e.ep || '-'} 0 1`; };
    const passing = (e) => [...'abcdefgh'].map((f) => f + (e.turn === 'w' ? '6' : '3')).filter((s) => { const p = idx(s), d = e.turn === 'w' ? 8 : -8; return !e.b[p] && !e.b[p - d] && e.b[p + d] === (e.turn === 'w' ? 'p' : 'P'); });
    function setupHtml() {
      const eps = passing(edit), WORD = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn' };
      return `<p class="muted small">Choose a piece, then click squares. Drag pieces to move them.</p>
        <div class="palette">${[...'KQRBNPkqrbnp'].map((p) => `<button data-pc="${p}" class="${edit.pc === p ? 'on' : ''}" aria-pressed="${edit.pc === p}" aria-label="${App.isW(p) ? 'White' : 'Black'} ${WORD[p.toUpperCase()]}"><span class="board" aria-hidden="true"><svg viewBox="0 0 100 100">${Chess.pieceSvg(p, 50, 50)}</svg></span></button>`).join('')}<button class="wipe ${edit.pc === '' ? 'on' : ''}" data-pc="" aria-pressed="${edit.pc === ''}">Remove</button></div>
        <div class="opts-row"><label>To move <select class="field sm" id="suTurn"><option value="w">White</option><option value="b"${edit.turn === 'b' ? ' selected' : ''}>Black</option></select></label>${eps.length ? `<label>En passant <select class="field sm" id="suEp"><option value="">none</option>${eps.map((s) => `<option${s === edit.ep ? ' selected' : ''}>${s}</option>`).join('')}</select></label>` : ''}</div>
        <fieldset class="opts-row castle"><legend class="notelabel">May still castle</legend>${[['K', 'White short'], ['Q', 'White long'], ['k', 'Black short'], ['q', 'Black long']].map(([k, t]) => `<label><input type="checkbox" data-castle="${k}"${edit.castle.includes(k) ? ' checked' : ''}> ${t}</label>`).join('')}</fieldset>
        <div class="opts-row"><button class="btn sm" data-a="suEmpty">Empty board</button><button class="btn sm" data-a="suStart">Starting position</button></div>
        <p class="small" id="anSaid" role="status">${esc(said)}</p><div class="opts-row"><button class="btn sm primary" data-a="suDone">Use this position</button><button class="btn sm" data-a="suStop">Cancel</button></div>`;
    }
    function setEdit(f) { const x = parseFen(f); edit = { b: x.b, turn: x.turn, castle: x.castle === '-' ? '' : x.castle, ep: x.ep, pc: edit?.pc ?? 'K' }; edited(); }
    function edited() { if (!passing(edit).includes(edit.ep)) edit.ep = null; edit.fen = fenOf(edit); said = ''; update(); }

    function renderEngine() {
      raf = 0;
      const box = $('#engLines'), numEl = $('#evalNum'), fill = $('#evalFill');
      const white = fen().split(' ')[1] === 'w';
      const label = (l) => { const v = white ? l.v : -l.v; return l.mate ? `${v < 0 ? '-' : ''}M${Math.abs(v)}` : `${v > 0 ? '+' : ''}${(v / 100).toFixed(2)}`; };
      let pct = 50, text = '–', html = '';
      if (edit) html = '<p class="muted small">The engine starts when you use the position.</p>';
      else if (over()) {
        const mate = Chess.inCheck(fen());
        text = mate ? (white ? '0-1' : '1-0') : '½-½'; pct = mate ? (white ? 0 : 100) : 50;
        html = `<p class="muted small">${mate ? 'Checkmate' : 'Stalemate'}.</p>`;
      } else if (!on) html = '<p class="muted small">Engine is off.</p>';
      else if (state === 'failed') html = '<p class="muted small">The engine didn’t load. Check your connection.</p><button class="btn sm" data-a="retry">Try again</button>';
      else if (!lines[0]) html = `<p class="muted small">${state === 'loading' ? 'Loading Stockfish…' : 'Thinking…'}</p>`;
      else {
        const top = lines[0], v = white ? top.v : -top.v;
        text = label(top); pct = top.mate ? (v > 0 ? 100 : 0) : 100 / (1 + Math.exp(-v / 250));
        html = lines.filter(Boolean).map((l) => {
          let f = fen(); const out = [];
          for (const u of l.pv.slice(0, 8)) {
            const a = u.slice(0, 2), b = u.slice(2, 4);
            if (!legalTargets(f, a).includes(b)) break;
            const n = num(f, !out.length);
            out.push((n ? n + ' ' : '') + Chess.toSan(f, a, b, u[4]));
            f = Chess.play(f, a, b, u[4]);
          }
          return `<button class="engline" data-uci="${esc(l.pv[0])}" title="Play this move"><b>${label(l)}</b><span>${esc(out.join(' '))}</span></button>`;
        }).join('') + `<p class="muted small engmeta">Depth ${depth}. <a href="https://github.com/nmrugg/stockfish.js${OWN ? '/tree/v19.0.2' : ''}" target="_blank" rel="noopener">Stockfish ${App.engineNo}</a>, free software under the GPL.</p>`;
      }
      const drawn = !edit && !over() && result(); // the players could stop here; the board and engine carry on
      if (drawn) html = `<p class="note info">${drawn.why}.</p>` + html;
      numEl.textContent = text; fill.style.height = pct + '%';
      $('#evalSide').classList.toggle('flip', orientation === 'b');
      box.innerHTML = html;
    }
    const paint = () => { if (!raf) raf = requestAnimationFrame(renderEngine); };

    function search() {
      if (!worker || state !== 'ready') return;
      if (busy) { if (!stale) { stale = true; worker.postMessage('stop'); } return; } // restarts on its bestmove
      stale = false;
      if (!on || edit || paused || over()) return;
      busy = true;
      worker.postMessage('position fen ' + fen());
      worker.postMessage('go depth 20 movetime 15000');
    }
    function startEngine() {
      if (worker) { worker.onerror = null; worker.terminate(); }
      state = 'loading'; busy = stale = false;
      try { worker = App.engineWorker(); } catch (e) { state = 'failed'; return paint(); }
      worker.onerror = () => { state = 'failed'; paint(); };
      worker.onmessage = (e) => {
        const s = String(e.data);
        if (s === 'uciok') { state = 'ready'; worker.postMessage('setoption name MultiPV value 3'); search(); paint(); }
        else if (s.startsWith('bestmove')) { busy = false; if (stale) search(); }
        else if (!stale && on && s.startsWith('info') && s.includes(' pv ') && !/bound/.test(s)) {
          const m = s.match(/ depth (\d+) .*multipv (\d+) score (cp|mate) (-?\d+).* pv (.+)/);
          if (!m) return;
          const k = m[2] - 1, before = lines[0] && lines[0].pv[0];
          lines[k] = { mate: m[3] === 'mate', v: +m[4], pv: m[5].trim().split(' ') };
          if (k === 0) { depth = +m[1]; if (lines[0].pv[0] !== before) draw(); }
          paint();
        }
      };
      worker.postMessage('uci');
    }
    function update() {
      hand.clear(); hands(); lines = []; depth = 0;
      draw(); renderBars(); renderPanel(); renderEngine(); search(); if (!edit) keep();
    }
    function move(a, b, promo) {
      const san = Chess.toSan(cur.f, a, b, promo), had = cur.k.find((k) => k.s === san);
      if (had) cur = had; else change(() => { cur = add(cur, pgn.san(cur.f, san)); });
      moveSound(san); update();
      say(`${san}. ${result()?.why || ''}`);
    }
    function load(text) {
      const t = text.trim(); found = [];
      if (!t) return tell('Paste a game or a position first.');
      if (t.split(/\s/)[0].split('/').length === 8) { const r = pgn.fen(t); if (r.error) return tell(r.error); change(() => { tree = { tags: {}, root: pgn.root(r.fen), result: '*' }; cur = tree.root; doc = { id: null }; link(); }); orientation = r.fen.split(' ')[1]; said = ''; tab = 'moves'; return update(); }
      const r = pgn.read(t); found = r.games.filter((g) => g.root.k.length || g.root.f !== START || g.root.c);
      if (!found.length) return tell(r.games[0]?.error || 'No chess moves were found in that text.');
      if (found.length > 1) { said = `${App.plural(found.length, 'game')} found.${r.more ? ' Only the first 200 are listed.' : ''} Choose one.`; return renderPanel(); }
      use(found[0]);
    }
    function use(g) { change(() => { tree = g; cur = g.root; doc = { id: null }; link(); }); found = []; said = ''; tab = 'moves'; update(); if (g.error) toast(g.error.length > 60 ? 'Part of that game could not be read' : g.error); }
    function keepAs(x) { // -> false when the browser refuses
      const key = x.t === 'game' && doc.id ? doc.id : x.t[0] + Date.now().toString(36), was = P.box[key];
      P.box[key] = { ...x, ...(x.t === 'game' && App.reviewPanel?.summary(was)), at: Date.now(), name: $('#anName').value.trim().slice(0, 120) || 'Untitled', ...($('#anFolder').value.trim() && { folder: $('#anFolder').value.trim().slice(0, 60) }) };
      if (!save()) { if (was) P.box[key] = was; else delete P.box[key]; tell('Couldn’t save: this browser is blocking storage.'); return false; }
      if (x.t === 'game') doc.id = key;
      return true;
    }
    function act(k, b) {
      const way = path();
      if (k === 'first') cur = tree.root;
      else if (k === 'prev') cur = way.at(-2) || cur;
      else if (k === 'next') cur = cur.k[0] || cur;
      else if (k === 'last') cur = mainEnd();
      else if (k === 'reset') { if (tree.root.k.length || tree.root.f !== START) change(() => { tree = { tags: {}, root: pgn.root(START), result: '*' }; cur = tree.root; doc = { id: null }; link(); }); edit = null; tab = 'moves'; }
      else if (k === 'undo' || k === 'redo') { const [a, z] = k === 'undo' ? [undo, redo] : [redo, undo], s = a.pop(); if (!s) return; z.push(snap()); open(s.pgn); go(s.way); doc = s.doc; edit = null; }
      else if (k === 'draw') { drawing = { '': 'G', G: 'R', R: '' }[drawing]; hands(); toast(drawing ? 'Drag for an arrow, click for a square' : 'Drawing off'); draw(); return renderPanel(); }
      else if (k === 'wipe') change(() => { cur.x = []; });
      else if (k === 'up') change(() => { for (const n of way.slice(1)) { const p = up.get(n); p.k = [n, ...p.k.filter((x) => x !== n)]; } });
      else if (k === 'cut') change(() => { const p = up.get(cur); p.k = p.k.filter((x) => x !== cur); cur = p; });
      else if (k === 'load') return load($('#anText').value);
      else if (k === 'setup') { setEdit(cur.f); hands(); return; }
      else if (k === 'suEmpty') return setEdit('8/8/8/8/8/8/8/8 w - - 0 1');
      else if (k === 'suStart') return setEdit(START);
      else if (k === 'suStop') { edit = null; said = ''; hands(); }
      else if (k === 'suDone') { const r = pgn.fen(edit.fen); if (r.error) return tell(r.error); edit = null; hands(); load(r.fen); return; }
      else if (k === 'saveGame') { const text = pgn.write(tree); if (text.length > Store.LONGEST) return tell('This game is too long to save here. Download it as a file instead.'); if (keepAs({ t: 'game', pgn: text })) { said = 'Saved. You can find it under My study, Saved.'; renderPanel(); say(said); keep(); } return; }
      else if (k === 'savePos') { if (keepAs({ t: 'pos', fen: cur.f, note: cur.c })) { tell('Position saved. You can find it under My study, Saved.'); } return; }
      else if (k === 'card') {
        const u = cur.k[0]?.u || (depth >= 12 && lines[0]?.pv[0]); if (!u) return tell(over() ? 'The game is over here, so there is no move to find.' : 'Play the move you want to remember, step back, and try again. Or let the engine think a little longer.');
        App.slip({ fen: cur.f, want: [u], kind: 'own', why: cur.k[0]?.c || cur.c || '', name: $('#anName').value.trim().slice(0, 120) }); return tell(`Added to your mistakes and positions to practise. The move to find is ${Chess.toSan(cur.f, u.slice(0, 2), u.slice(2, 4), u[4])}${cur.k[0] ? '' : ', the engine’s choice'}.`);
      }
      else if (k === 'file') return App.download('game.pgn', pgn.write(tree), 'application/x-chess-pgn');
      else if (k === 'retry') { startEngine(); renderEngine(); return; }
      else if (App.reviewPanel?.act(k, b)) return;
      update();
    }
    const hand = App.mover(bd, { fen, turn: () => (edit || drawing ? null : fen().split(' ')[1]), move, draw, wrongSide: () => toast(`It’s ${fen().split(' ')[1] === 'w' ? 'White' : 'Black'} to move`) });
    const normal = { onSquare: bd.onSquare, onDrop: bd.onDrop, canDrag: bd.canDrag }, mark = (m) => { change(() => { cur.x = cur.x.some((x) => x.slice(1) === m.slice(1)) ? cur.x.filter((x) => x !== m && x.slice(1) !== m.slice(1)).concat(cur.x.includes(m) ? [] : [m]) : [...cur.x, m]; }); draw(); renderPanel(); keep(); };
    function hands() { // who gets clicks and drags on the board: the moves, the drawing or the setting up
      Object.assign(bd, edit ? { canDrag: (s) => !!edit.b[idx(s)], onSquare: (s, kind) => { if (kind !== 'click') return; const i = idx(s); edit.b[i] = edit.b[i] === edit.pc ? null : edit.pc || null; edited(); }, onDrop: (a, b) => { const p = edit.b[idx(a)]; if (!p) return; edit.b[idx(a)] = null; edit.b[idx(b)] = p; edited(); } }
        : drawing ? { canDrag: () => false, onSquare: (s, kind) => { if (kind === 'click') mark(drawing + s); }, onDrop: (a, b) => mark(drawing + a + b) } : normal);
    }
    let right = null; const board = $('#bd');
    board.addEventListener('contextmenu', (e) => e.preventDefault());
    board.addEventListener('pointerdown', (e) => { if (e.button === 2 && !edit) right = bd.squareAt(e); });
    board.addEventListener('pointerup', (e) => { if (e.button !== 2 || !right) return; const b = bd.squareAt(e), c = e.shiftKey ? 'R' : 'G'; if (b) mark(c + right + (b === right ? '' : b)); right = null; });
    root.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.id === 'engTog') { on = !on; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.textContent = on ? 'Engine on' : 'Engine off'; update(); }
      else if (b.dataset.uci) { const u = b.dataset.uci; if (legalTargets(fen(), u.slice(0, 2)).includes(u.slice(2, 4))) move(u.slice(0, 2), u.slice(2, 4), u[4]); }
      else if (b.dataset.tab) { if (edit) { edit = null; hands(); } tab = b.dataset.tab; said = ''; update(); $(`[data-tab="${tab}"]`).focus({ preventScroll: true }); }
      else if (b.dataset.p) { cur = nodes[b.dataset.p]; update(); }
      else if (b.dataset.g) use(found[b.dataset.g]);
      else if (b.dataset.pc !== undefined) { edit.pc = b.dataset.pc; renderPanel(); }
      else if (b.dataset.copy) { const el = $('#' + b.dataset.copy), done = () => { b.textContent = 'Copied'; say('Copied'); setTimeout(() => { if (b.isConnected) b.textContent = 'Copy'; }, 1500); }, pick = () => { el.focus(); el.select(); try { if (document.execCommand('copy')) done(); } catch (err) {} }; if (navigator.clipboard) navigator.clipboard.writeText(el.value).then(done, pick); else pick(); }
      else if (b.dataset.a) act(b.dataset.a, b);
    };
    let noted = null; // one undo step for each visit to a note, not one for each letter
    root.oninput = (e) => { if (e.target.id !== 'anNote') return; if (noted !== cur) { undo.push(snap()); redo = []; noted = cur; $('[data-a="undo"]').disabled = false; } cur.c = e.target.value; keep(); };
    root.onchange = (e) => {
      const el = e.target;
      if (el.id === 'anNote') noted = null;
      else if (el.id === 'anMark') { change(() => { if (el.value) cur.g = el.value; else delete cur.g; }); renderPanel(); keep(); }
      else if (el.id === 'rvWho') App.reviewPanel.pick(el.value);
      else if (el.id === 'suTurn') { edit.turn = el.value; edited(); } else if (el.id === 'suEp') { edit.ep = el.value || null; edited(); }
      else if (el.dataset.castle) { edit.castle = ['K', 'Q', 'k', 'q'].filter((k) => $(`[data-castle="${k}"]`).checked).join(''); edited(); }
      else if (el.id === 'anFile' && el.files[0]) { if (el.files[0].size > 2e6) return tell('That file is larger than 2 MB. Split it into smaller files.'); el.files[0].text().then((t) => { if ($('#feed')) load(t); }, () => tell('That file could not be read.')); }
    };
    const onKey = (e) => {
      if (e.target.closest && e.target.closest('input,textarea,select,.pop')) return;
      if ((e.ctrlKey || e.metaKey) && !e.altKey && /^[zy]$/i.test(e.key)) { e.preventDefault(); return act(/y/i.test(e.key) || e.shiftKey ? 'redo' : 'undo'); }
      if (!plain(e) || edit) return;
      const k = { ArrowLeft: 'prev', ArrowRight: 'next', Home: 'first', End: 'last' }[e.key];
      if (k) { e.preventDefault(); act(k); }
    };
    document.addEventListener('keydown', onKey);
    App.cleanup = () => { document.removeEventListener('keydown', onKey); cancelAnimationFrame(raf); App.reviewPanel?.stop(); if (worker) { worker.onerror = null; worker.terminate(); } }; // a late load error must not paint a page that is gone
    App.reviewPanel?.attach({ tree: () => tree, id: () => doc.id, side: () => orientation, show: (n) => { cur = n; update(); }, redraw: () => { if (tab === 'review' && $('#feed')) renderPanel(); }, change, pause: (yes) => { paused = yes; if (yes) { if (busy) search(); } else update(); } });
    startEngine();
    update();
  }

  App.view('analysis', viewAnalysis);
})();
