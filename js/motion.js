/* Movement between pages: one highlight slides between the header links and the lesson tabs, and pages slide in the direction you are going. */
(function () {
  const app = document.getElementById('app'), nav = document.querySelector('.top nav');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  // ---- sliding highlight
  const memo = {}; // where the highlight last was, so a freshly drawn tab strip starts from there
  let queued = false;
  const kind = (host) => (host === nav ? 'nav' : 'tabs');
  const active = (host) => [...host.querySelectorAll('a.on')].find((a) => a.offsetParent); // a link folded into the More menu has no place for the highlight
  function place(host, el, jump) {
    const g = host._glide, hr = host.getBoundingClientRect();
    if (!el) { g.style.opacity = 0; return; }
    const r = el.getBoundingClientRect();
    if (jump) g.style.transition = 'none';
    Object.assign(g.style, { width: r.width + 'px', height: r.height + 'px', transform: `translate(${r.left - hr.left - host.clientLeft}px,${r.top - hr.top - host.clientTop}px)`, opacity: 1 });
    if (jump) { void g.offsetWidth; g.style.transition = ''; }
    memo[kind(host)] = r;
  }
  function setup(host) {
    const g = host._glide = Object.assign(document.createElement('span'), { className: 'glide' }), prev = memo[kind(host)], hr = host.getBoundingClientRect();
    g.setAttribute('aria-hidden', 'true');
    host.prepend(g);
    host.classList.add('glide-host');
    if (!prev) return true;
    Object.assign(g.style, { transition: 'none', width: prev.width + 'px', height: prev.height + 'px', transform: `translate(${prev.left - hr.left}px,${prev.top - hr.top}px)`, opacity: 1 });
    void g.offsetWidth; g.style.transition = '';
    return false;
  }
  function sync() {
    queued = false;
    document.querySelectorAll('.top nav, .tabs').forEach((host) => {
      const jump = host._glide ? false : setup(host);
      host.querySelectorAll('a').forEach((a) => a.classList.add('gl-item'));
      place(host, active(host), jump);
    });
  }
  const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(sync); } };
  addEventListener('hashchange', schedule);
  addEventListener('resize', schedule);
  new MutationObserver(schedule).observe(nav, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'hidden'] });
  new MutationObserver(schedule).observe(app, { childList: true });
  document.fonts?.ready.then(schedule);
  schedule();

  // ---- page transitions
  if (!document.startViewTransition) return;
  let replaying = false, sliding = null;
  // While the new page slides in, the browser hands every click to <html>. Finish the slide and pass the click on.
  // Not the second click of a double click, and not one with a key held down. A tap on the board only ends the slide.
  addEventListener('click', async (e) => {
    if (!sliding || e.detail > 1 || e.ctrlKey || e.metaKey || e.shiftKey || e.target !== document.documentElement) return;
    const move = sliding; move.skipTransition(); await move.finished.catch(() => {});
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('a,button,label,select,input,summary'); el?.focus({ preventScroll: true });
    if (el?.matches('select')) { try { el.showPicker(); } catch (x) {} } else el?.click(); // where a list cannot be opened by script it has the focus
  }, true);
  const RANK = { '': -1, welcome: -1, join: -0.5, signin: -0.5, privacy: -0.4, terms: -0.4, home: 0, learn: 1, glossary: 1.1, openings: 2, puzzles: 3, train: 3.1, vision: 3.15, play: 3.3, review: 3.5, analysis: 4, my: 5, account: 5.8, prefs: 5.9, data: 6, c: 7, s: 8, l: 9, q: 10, sheet: 10, test: 10 };
  const rank = (url) => { const p = new URL(url).hash.slice(1).split('/'); return (RANK[p[0]] ?? 0) + (p[0] === 'l' && p[4] === 'drill' ? 0.5 : p[0] === 'puzzles' && p[1] ? 0.05 : p[0] === 'my' && p[1] ? 0.5 : 0); };
  const settled = () => new Promise((resolve) => { // the new page has rendered (lessons load their data first)
    const t0 = performance.now();
    (function look() { app.textContent.trim() !== 'Loading…' || performance.now() - t0 > 2500 ? resolve() : setTimeout(look, 20); })();
  });
  addEventListener('hashchange', (e) => {
    if (replaying || reduce.matches || 'still' in document.documentElement.dataset || document.hidden) return;
    document.documentElement.dataset.dir = rank(e.newURL) < rank(e.oldURL) ? 'back' : 'fwd';
    e.stopImmediatePropagation(); // hold the router until the old page has been captured
    const move = document.startViewTransition(() => {
      replaying = true;
      try { dispatchEvent(new HashChangeEvent('hashchange', { oldURL: e.oldURL, newURL: e.newURL })); } finally { replaying = false; }
      return settled();
    });
    move.ready.then(() => { sliding = move; }, () => {}); move.finished.catch(() => {}).then(() => { if (sliding === move) sliding = null; }); // both fail when another page is opened quickly
  }, true);
})();
