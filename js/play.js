// The practice bot: plays the openings you have studied, then Stockfish at a chosen strength.
(function () {
  'use strict';
  const { P, $, $$, app, esc, say, isW, ic, VS, START, MY0, title, save, oneOf, courseOf, resolveLine, moveSound, isPromo } = App;
  const { parseFen, legalTargets, name: sqName, Board } = Chess;

  // One Stockfish worker behind a promise queue: go() resolves to the candidate moves, best first.
  function makeEngine() {
    let w, job = null, ok, fail;
    const ready = new Promise((res, rej) => { ok = res; fail = rej; });
    ready.catch(() => {});
    const die = () => { const e = new Error('engine'); fail(e); if (job) { job.rej(e); job = null; } };
    try {
      w = App.engineWorker();
      w.onerror = die;
      w.onmessage = (e) => {
        const s = String(e.data);
        if (s === 'uciok') return ok();
        if (!job) return;
        if (s.startsWith('bestmove')) { const j = job; job = null; return j.res(j.lines.filter(Boolean)); }
        if (!s.startsWith('info') || /bound/.test(s)) return;
        const m = s.match(/multipv (\d+) score (cp|mate) (-?\d+).* pv (.+)/);
        if (m) job.lines[m[1] - 1] = { cp: m[2] === 'cp' ? +m[3] : Math.sign(+m[3] || -1) * (10000 - Math.abs(+m[3])), uci: m[4].split(' ')[0], pv: m[4].trim().split(' ') };
      };
      w.postMessage('uci');
    } catch (e) { die(); }
    let chain = Promise.resolve();
    return {
      go(fen, depth, ms, multipv) {
        const p = chain.then(() => ready).then(() => new Promise((res, rej) => {
          job = { res, rej, lines: [] };
          w.postMessage('setoption name MultiPV value ' + multipv);
          w.postMessage('position fen ' + fen);
          w.postMessage(`go depth ${depth} movetime ${ms}`);
        }));
        chain = p.catch(() => {});
        return p;
      },
      quit() { if (w) { w.onerror = null; w.terminate(); } },
    };
  }

  App.makeEngine = makeEngine; // the puzzle page asks it why a move fails

  // Strength = how deep it looks, how freely it picks among its candidates (temp, in centipawns), and how often it plays any legal move.
  const BOTS = [
    { elo: 800, name: 'Pip', depth: 3, ms: 700, multipv: 8, temp: 230, wild: 0.16 },
    { elo: 1200, name: 'Milo', depth: 5, ms: 700, multipv: 6, temp: 130, wild: 0.06 },
    { elo: 1500, name: 'Nia', depth: 5, ms: 800, multipv: 5, temp: 92, wild: 0.025 },
    { elo: 1800, name: 'Victor', depth: 6, ms: 900, multipv: 4, temp: 62, wild: 0.008 },
    { elo: 2000, name: 'Ada', depth: 8, ms: 1900, multipv: 2, temp: 14, wild: 0 },
  ];
  const legalUci = (fen) => {
    const pos = parseFen(fen), out = [];
    pos.b.forEach((p, i) => { if (p && isW(p) === (pos.turn === 'w')) for (const t of legalTargets(fen, sqName(i))) out.push(sqName(i) + t + (isPromo(fen, sqName(i), t) ? 'q' : '')); });
    return out;
  };
  function pickBotMove(lines, bot, fen) {
    if (!lines.length || Math.random() < bot.wild) return oneOf(legalUci(fen));
    const top = Math.max(...lines.map((l) => l.cp)), ws = lines.map((l) => Math.exp((l.cp - top) / bot.temp));
    let r = Math.random() * ws.reduce((a, b) => a + b);
    for (let i = 0; i < lines.length; i++) if ((r -= ws[i]) < 0) return lines[i].uci;
    return lines[0].uci;
  }

  Object.assign(App, { BOTS, pickBotMove }); // for tools/bot-match.js

  const bookKey = (fen) => fen.split(' ').slice(0, 3).join(' ');
  // "Taken" = drilled, finished in Learn, or written by the user in My study.
  const takenLines = () => App.allLines().filter((x) => x.c >= MY0 || (COURSES[x.c].kind === 'opening' && (P.lines[x.key] || P.seen[x.key])));
  async function buildBook(items) {
    const book = new Map();
    for (const x of items) {
      let ch;
      try { ch = await App.loadChapter(x.c, x.h); } catch (e) { continue; }
      const L = resolveLine(ch.studies[x.s], x.l), from = courseOf(x.c).name; // used as "your {from}"
      let f = L.start;
      for (const m of L.moves) {
        if (m.ft) {
          const k = bookKey(f), uci = sqName(m.ft.from) + sqName(m.ft.to) + (m.ft.promo || '').toLowerCase();
          if (!book.has(k)) book.set(k, new Map());
          const e = book.get(k).get(uci) || { n: 0, san: m.s, from };
          e.n++; book.get(k).set(uci, e);
        }
        f = m.f;
      }
    }
    return book;
  }

  // Deliberately few: a greeting, leaving prep, a real blunder from either side, and the result.
  const SAY = {
    left: ['Your {from} plays {san} here. No problem, let’s see where this goes.', 'Something new. Your lines go {san} here, but I’m happy to play this.'],
    blunder: ['Careful, I think that drops something. You can take it back if you like.', 'Hmm. Have another look at that one? Take it back if you want.'],
    botSlip: ['I’m not sure about my last move. See if you can punish it.', 'Hmm, I may regret that. Have a look.'],
    iWin: ['Checkmate. Good game. Want to go again?', 'That’s mate. Have a rematch, I think you can get me.'],
    youWin: ['Checkmate. Well played!', 'You got me. Nicely done.'],
  };
  const line = (key, v = {}) => oneOf(SAY[key]).replace(/\{(\w+)\}/g, (_, k) => v[k]);

  function viewPlay(_, tk) {
    title('Practice bot');
    const pref = Object.assign({ elo: 1200, color: 'w', book: 'any' }, P.prefs.bot || {});
    function setup() {
      const taken = takenLines(), names = {};
      const chip = (group, val, label, sub = '') => `<button class="choice${String(pref[group]) === String(val) ? ' on' : ''}" data-g="${group}" data-v="${val}" aria-pressed="${String(pref[group]) === String(val)}"><b>${label}</b>${sub ? `<span>${sub}</span>` : ''}</button>`;
      const counts = {};
      for (const x of taken) { const co = courseOf(x.c); if (co.color === pref.color) { counts[co.id] = (counts[co.id] || 0) + 1; names[co.id] = co.name; } }
      if (pref.book !== 'any' && pref.book !== 'none' && !counts[pref.book]) pref.book = 'any';
      const total = Object.values(counts).reduce((a, b) => a + b, 0);
      app.innerHTML = `${App.practiceTabs('#play')}<div class="setup">
        <h1>Practice bot</h1>
        <p class="muted">It plays your openings, then continues at the strength you pick.</p>
        <h2 id="hElo">Strength</h2>
        <div class="choices elo" role="group" aria-labelledby="hElo">${BOTS.map((b) => chip('elo', b.elo, b.elo, b.name)).join('')}</div>
        <h2 id="hCol">You play</h2>
        <div class="choices two" role="group" aria-labelledby="hCol">${chip('color', 'w', 'White')}${chip('color', 'b', 'Black')}</div>
        <h2><label for="bookSel">Opening</label></h2>
        <select class="field" id="bookSel">
          <option value="any">Any of my openings as ${pref.color === 'w' ? 'White' : 'Black'} (${total} line${total === 1 ? '' : 's'})</option>
          ${Object.entries(counts).map(([c, n]) => `<option value="${c}">${esc(names[c])} (${n} line${n === 1 ? '' : 's'})</option>`).join('')}
          <option value="none">No opening book, just play</option>
        </select>
        ${total ? '' : `<p class="muted small" style="margin-top:8px">You haven’t studied any lines as ${pref.color === 'w' ? 'White' : 'Black'} yet, so it will play from move one. Finish a lesson or drill and those lines show up here.</p>`}
        <p style="margin-top:24px"><button class="btn primary lg" id="go">Start game</button></p>
        <p class="muted small">Ratings are approximate.</p>
      </div>`;
      $('#bookSel').value = String(pref.book);
      $('#bookSel').onchange = (e) => { pref.book = e.target.value; };
      $$('.choice', app).forEach((b) => (b.onclick = () => {
        const g = b.dataset.g;
        pref[g] = g === 'elo' ? +b.dataset.v : b.dataset.v;
        setup();
        const again = $(`.choice[data-g="${g}"].on`); if (again) again.focus();
      }));
      $('#go').onclick = async () => {
        P.prefs.bot = pref; save();
        const items = pref.book === 'none' ? [] : takenLines().filter((x) => courseOf(x.c).color === pref.color && (pref.book === 'any' || courseOf(x.c).id === pref.book));
        app.innerHTML = '<p class="muted pad">Setting up…</p>';
        const book = await buildBook(items);
        if (tk === App.token) game(book);
      };
    }

    function game(book) {
      const bot = BOTS.find((b) => b.elo === pref.elo) || BOTS[1], me = pref.color, engine = makeEngine();
      let hist, msgs, hint = null, gen = 0, end = null, broken = false, before = null, leftSaid = false, orientation = me;
      const fen = () => hist[hist.length - 1].fen;
      const myTurn = () => !end && !broken && fen().split(' ')[1] === me;
      const talk = (text) => { msgs.push({ text, at: hist.length }); renderChat(); say(text); };
      app.classList.add('wide');
      app.innerHTML = `
        <div class="lesson">
          ${App.frame()}
          <aside class="coach bot">
            <div class="coach-h"><div class="row"><div class="t"><h1>${bot.name} <span class="muted" style="font-size:.9rem;font-family:var(--sans);font-weight:500">${bot.elo}</span></h1></div>
              <button class="btn sm" data-a="new">New game</button></div></div>
            <div class="botsay"><span class="botface" aria-hidden="true">${bot.name[0]}</span><p id="bubble"></p></div>
            <div class="feed" id="strip"></div>
            <div class="coach-f"><div class="ctl" id="ctl"></div></div>
          </aside>
        </div>`;
      const bd = Board($('#bd'), { orientation, interactive: true });
      $('#bd').classList.add('interactive');
      App.board = { flip() { orientation = orientation === 'w' ? 'b' : 'w'; draw(); } };

      function draw(anim) {
        const h = hist[hist.length - 1];
        bd.orientation = orientation;
        bd.render(h.fen, { last: h.last, selected: hand.sel, dots: hand.dots, anim, arrows: hint ? [[hint.slice(0, 2), hint.slice(2, 4), 'hint']] : null });
        $('#bd').setAttribute('aria-label', `Game against ${bot.name}. ${h.fen.split(' ')[1] === 'w' ? 'White' : 'Black'} to move.`);
      }
      function renderChat() {
        // one bubble, and it goes away once the game has moved on
        const m = msgs[msgs.length - 1], b = $('#bubble');
        b.textContent = broken ? 'The engine didn’t load, so I can’t think. Check your connection and start a new game.' : m && (end || hist.length - m.at < 3) ? m.text : '';
        b.hidden = !b.textContent;
      }
      function renderRest() {
        App.bars({ fens: hist.map((h) => h.fen), name: (c) => (c === me ? 'You' : bot.name), sub: (c) => (end || fen().split(' ')[1] !== c ? '' : c === me ? 'your move' : 'thinking…') });
        const mv = hist.slice(1);
        $('#strip').innerHTML = mv.length ? `<ol class="movelist" aria-label="Moves">${mv.map((x, i) => `${i % 2 === 0 ? `<li class="pair"><span class="no">${(i >> 1) + 1}.</span>` : ''}<span class="mv${i === mv.length - 1 ? ' cur' : ''}">${esc(x.san)}</span>${i % 2 || i === mv.length - 1 ? '</li>' : ''}`).join('')}</ol>` : '<span class="muted small">No moves yet</span>';
        const cur = $('#strip .mv.cur'); if (cur) cur.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        const canBack = hist.some((h) => h.by === 'you');
        $('#ctl').innerHTML = end
          ? '<button class="btn primary lg" style="flex:1" data-a="rematch">Rematch</button>' + `<a class="btn lg" href="#analysis/moves/${hist.slice(1).map((h) => h.uci).join('.')}">Analyse this game</a>`
          : `<button class="btn" data-a="back"${canBack ? '' : ' disabled'}>Take back</button><button class="btn" data-a="hint"${myTurn() ? '' : ' disabled'}>${ic('hint')} Hint</button>`;
      }
      function push(uci, by) {
        const a = uci.slice(0, 2), b = uci.slice(2, 4), p = uci[4] || null, san = Chess.toSan(fen(), a, b, p);
        hist.push({ fen: Chess.play(fen(), a, b, p), san, uci, last: [a, b], by });
        hand.clear(); hint = null;
        moveSound(san); if (by === 'bot') say(`${bot.name} plays ${san}.`);
        draw(by === 'bot'); renderRest(); renderChat();
        return san;
      }
      function finish() {
        end = Chess.outcome(hist.map((h) => h.fen));
        if (!end) return false;
        talk(end.win ? line(end.win === me ? 'youWin' : 'iWin') : end.why + '. We’ll call that even.');
        renderRest();
        return true;
      }
      function next() {
        if (finish()) return;
        renderRest();
        if (myTurn()) before = book.has(bookKey(fen())) ? null : engine.go(fen(), 10, 900, 1).catch(() => null);
        else botMove(++gen);
      }
      async function userMove(a, b, promo) {
        const prior = fen();
        const known = book.get(bookKey(prior)), hit = known && known.get(a + b + promo), pending = before;
        before = null;
        push(a + b + promo, 'you'); const g = ++gen;
        if (finish()) return;
        if (known && !hit && !leftSaid) { leftSaid = true; talk(line('left', [...known.values()].sort((x, y) => y.n - x.n)[0])); }
        else if (!known) {
          try {
            const [pre, post] = await Promise.all([pending || engine.go(prior, 10, 900, 1), engine.go(fen(), 10, 900, 1)]);
            if (g !== gen) return;
            if (pre[0] && post[0]) {
              if (pre[0].cp + post[0].cp > 250 && post[0].cp > -300) talk(line('blunder'));
            }
          } catch (e) {
            if (g !== gen) return;
            broken = true; renderChat();
          }
        }
        botMove(g);
      }
      async function botMove(g) {
        renderRest();
        const f0 = fen(), known = book.get(bookKey(f0));
        let uci, slip = false;
        if (known) {
          const opts = [...known.entries()];
          let r = Math.random() * opts.reduce((s, [, e]) => s + e.n, 0);
          [uci] = opts.find(([, e]) => (r -= e.n) < 0) || opts[0];
          await new Promise((res) => setTimeout(res, 600));
        } else {
          try {
            const [lines] = await Promise.all([engine.go(f0, bot.depth, bot.ms, bot.multipv), new Promise((res) => setTimeout(res, 500))]);
            uci = pickBotMove(lines, bot, f0);
            const chosen = lines.find((l) => l.uci === uci);
            slip = lines[0] && (!chosen || lines[0].cp - chosen.cp > 220);
          } catch (e) {
            if (g !== gen) return;
            broken = true; renderChat(); renderRest(); return;
          }
        }
        if (g !== gen || tk !== App.token) return;
        push(uci, 'bot');
        if (slip && Math.random() < 0.35) talk(line('botSlip'));
        next();
      }
      async function act(k) {
        if (k === 'new') { engine.quit(); gen++; App.cleanup = null; app.classList.remove('wide'); return setup(); }
        else if (k === 'rematch') start();
        else if (k === 'back') {
          gen++; end = null; before = null;
          let i = hist.length - 1;
          while (i > 0 && hist[i].by !== 'you') i--;
          if (!i) return;
          hist.length = i;
          msgs = msgs.filter((m) => m.at <= hist.length);
          hand.clear(); hint = null;
          draw(); renderChat(); next();
        } else if (k === 'hint' && myTurn()) {
          const at = fen(), known = book.get(bookKey(at));
          if (known) { const [u, e] = [...known.entries()].sort((x, y) => y[1].n - x[1].n)[0]; hint = u; talk(`Your ${e.from} plays ${e.san} here.`); draw(); }
          else {
            const lines = await (before || engine.go(at, 10, 900, 1)).catch(() => null);
            if (fen() !== at || !lines || !lines[0]) return;
            hint = lines[0].uci; draw();
          }
        }
      }
      function start() {
        gen++; end = null; before = null; leftSaid = false; hand.clear(); hint = null;
        hist = [{ fen: START, last: null }]; msgs = [];
        draw(); renderChat();
        talk(`Hi, I’m ${bot.name}. ${book.size ? 'I’ll stick to your openings for as long as I can.' : 'No prep today, let’s just play.'} Take moves back whenever you like.`);
        next();
      }
      const hand = App.mover(bd, { fen, turn: () => (myTurn() ? me : null), move: userMove, draw });
      $('.coach.bot').onclick = (e) => { const b = e.target.closest('button[data-a]'); if (b) act(b.dataset.a); };
      App.cleanup = () => { gen++; engine.quit(); };
      start();
    }
    setup();
  }


  App.view('play', viewPlay);
})();
