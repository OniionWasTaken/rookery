// The frame every board page shares: a bar for each player with the pieces they have taken, and the board's own settings.
(function () {
  'use strict';
  const { P, $, app, esc, ic, save, plain } = App, VAL = { p: 1, n: 3, b: 3, r: 5, q: 9 }, MANY = ['no', 'a', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'], WORD = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' };
  const men = (fen, p) => fen.split(' ')[0].split(p).length - 1;

  // What each side has taken along these positions, and by how much White is ahead on the board now.
  // A single position is not enough: a queen that was taken and then replaced by a promotion would leave no trace.
  function captured(fens) {
    const got = { w: [], b: [] }, now = fens[fens.length - 1];
    for (let i = 1; i < fens.length; i++) {
      const by = fens[i - 1].split(' ')[1];
      for (const t of 'pnbrq') { const p = by === 'w' ? t : t.toUpperCase(); if (men(fens[i], p) < men(fens[i - 1], p)) got[by].push(t); }
    }
    for (const c of 'wb') got[c].sort((a, b) => 'pnbrq'.indexOf(a) - 'pnbrq'.indexOf(b));
    return { ...got, lead: Object.entries(VAL).reduce((n, [t, v]) => n + v * (men(now, t.toUpperCase()) - men(now, t)), 0) };
  }
  const mini = (p, cls = '') => `<svg class="mini ${cls}" viewBox="0 0 100 100" aria-hidden="true">${Chess.pieceSvg(p, 50, 50)}</svg>`;

  // fens: the positions from the start to the one on the board. name and sub: text for a colour, already safe as HTML.
  let last = null;
  function bars(x) {
    last = x;
    const low = $('#bd').board.orientation, all = captured(x.fens);
    const bar = (c) => {
      const got = all[c], lead = c === 'w' ? all.lead : -all.lead, sub = x.sub?.(c), count = {};
      got.forEach((t) => (count[t] = (count[t] || 0) + 1));
      const said = [got.length && `Has taken ${Object.entries(count).map(([t, n]) => `${MANY[n] || n} ${WORD[t]}${n > 1 ? 's' : ''}`).join(', ')}.`, lead > 0 && `Ahead by ${lead}.`].filter(Boolean).join(' ');
      return `<span class="av ${c}">${mini(c === 'w' ? 'K' : 'k')}</span><span class="nm">${x.name(c)}</span>${sub ? `<span class="sub">${sub}</span>` : ''}${said ? `<span class="took" role="img" aria-label="${said}">${got.length ? `<span>${got.map((t, i) => mini(c === 'w' ? t : t.toUpperCase(), t === got[i - 1] ? 'same' : '')).join('')}</span>` : ''}${lead > 0 ? `<b>+${lead}</b>` : ''}</span>` : ''}`;
    };
    $('#pbot').innerHTML = bar(low); $('#ptop').innerHTML = bar(low === 'w' ? 'b' : 'w');
  }

  const frame = (evalbar) => `<section class="bcol">
      <div class="pbar"><div class="who" id="ptop"></div><button class="barbtn" id="bflip" aria-label="Flip the board" title="Flip the board (F)" aria-keyshortcuts="F">${ic('flip')}</button><button class="barbtn" id="bset" aria-label="Board settings" title="Board settings" aria-haspopup="dialog" aria-expanded="false">${ic('gear')}</button>
        <div class="pop bpop" id="bpop" role="dialog" aria-label="Board settings" hidden></div></div>
      ${evalbar ? '<div class="bframe"><div class="evalside" id="evalSide" aria-hidden="true"><i id="evalFill"></i></div>' : ''}<div class="boardwrap"><div id="bd"></div></div>${evalbar ? '</div>' : ''}
      <div class="pbar"><div class="who" id="pbot"></div></div>
    </section>`;

  function flip() {
    if (App.board?.flip) App.board.flip();
    else { const b = $('#bd').board; b.orientation = b.orientation === 'w' ? 'b' : 'w'; b.render(b.fen, { ...b.state, anim: false }); }
    if (last) bars(last);
  }

  // App.board, set by the page: { flip, tools: () => [[id, label, on]], act: (id) => {}, keys: [[key, what it does]] }
  const SHARED = { dots: 'Show legal moves', last: 'Highlight the last move', coords: 'Board coordinates', sound: 'Move sounds' };
  function paint() {
    const row = (attr, k, l, on) => `<div class="switch"><span id="b-${k}">${l}</span><button class="toggle${on ? ' on' : ''}" ${attr}="${k}" role="switch" aria-checked="${!!on}" aria-labelledby="b-${k}"></button></div>`, x = App.board || {};
    $('#bpop').innerHTML = `<div class="pop-t"><h2>Board settings</h2><button class="barbtn" data-shut aria-label="Close">${ic('close')}</button></div>
      ${(x.tools?.() || []).map(([k, l, on]) => row('data-tool', k, l, on)).join('')}${Object.entries(SHARED).filter(([k]) => k !== 'dots' || $('#bd').board.interactive).map(([k, l]) => row('data-pref', k, l, P.prefs[k])).join('')}
      <div class="keys"><p class="pop-h">Keyboard</p>${[...(x.keys || []), ['F', 'flip the board']].map(([k, t]) => `<div><kbd>${k}</kbd> ${t}</div>`).join('')}</div>
      <p class="pop-more"><button class="linkbtn" data-all>Colours, pieces and more</button></p>`;
  }
  const isOpen = () => !!$('#bpop') && !$('#bpop').hidden;
  function open(on) {
    const p = $('#bpop'); if (!p) return;
    if (on) paint();
    p.hidden = !on; $('#bset').setAttribute('aria-expanded', on);
    if (on) $('button', p).focus({ preventScroll: true });
  }
  function repaintSettings() { // something other than a switch changed what the switches show
    if (!isOpen()) return;
    const { tool, pref } = document.activeElement.dataset, k = tool ? 'tool' : 'pref'; paint(); if (tool || pref) $(`#bpop [data-${k}="${tool || pref}"]`)?.focus();
  }
  document.addEventListener('click', (e) => {
    const at = (s) => e.target.closest?.(s);
    if (at('#bflip')) return flip();
    if (at('#bset')) return open(!isOpen());
    if (!isOpen()) return;
    if (!at('#bpop')) return open(false);
    const b = at('button'); if (!b) return;
    if ('shut' in b.dataset) { open(false); return $('#bset').focus(); }
    if ('all' in b.dataset) { e.stopImmediatePropagation(); open(false); $('#setBtn').click(); return $('#pop button').focus({ preventScroll: true }); }
    const { pref, tool } = b.dataset;
    if (tool) App.board.act(tool);
    else { P.prefs[pref] = !P.prefs[pref]; save(); App.applyPrefs(); window.dispatchEvent(new Event('prefs')); if (pref === 'sound') App.sound('move'); }
    paint(); $(`#bpop [data-${tool ? 'tool' : 'pref'}="${tool || pref}"]`).focus();
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpen()) { open(false); $('#bset').focus(); }
    else if (e.key === 'f' && plain(e) && $('#bflip') && !e.target.closest?.('input,textarea,select')) flip();
  });
  window.addEventListener('prefs', () => { const b = $('#bd')?.board; if (b?.fen) b.render(b.fen, { ...b.state, anim: false }); }); // a display setting changed

  Object.assign(App, { frame, bars, captured, mini, repaintSettings });
})();
