// Saving progress to a file, loading it back, and erasing it.
(function () {
  'use strict';
  const { P, $, app, esc, title, plural } = App;
  const counts = (p) => `${plural(Object.keys(p.lines).length, 'practised line')}, ${plural(Object.keys(p.puz).length, 'puzzle')}, ${plural(Object.keys(p.quiz).filter((k) => !k.startsWith('skill/')).length, 'result')}, ${plural(Object.values(p.box).filter((x) => !x.gone && x.t !== 'mark').length, 'saved item')} and ${plural(Object.keys(p.my.items).length, 'study').replace('studys', 'studies')} of your own`;
  const stamp = () => new Date().toISOString().slice(0, 10);
  const hosted = !!window.claude?.use;

  function viewData() {
    title('Your progress');
    const broken = Store.damagedCopy();
    app.innerHTML = `<div class="setup"><h1>Your progress</h1>
      <p class="muted">${App.user || hosted ? 'Saved in this browser and with your account.' : 'Saved in this browser on this device only. Another browser or device has its own copy, and clearing your browsing data erases it. Save a file now and then, or to move your progress.'}</p>
      <p>${counts(P)}.</p>
      ${broken ? `<div class="note bad"><b>Some saved progress could not be read.</b><p>Everything readable was kept. The original is set aside in case it can be repaired.</p><div class="controls"><button class="btn sm" data-a="copy">Save the original</button><button class="btn sm" data-a="forget">Delete it</button></div></div>` : ''}
      <h2>Save to a file</h2><p class="muted small">Progress, your studies and notes, and your settings.</p><button class="btn primary" data-a="export">Save progress file</button>
      <h2>Load from a file</h2><p class="muted small">Adds the file to what is here. Where both have a record, the most recent one is kept.</p>
      <label class="btn" for="file">Choose a progress file</label><input class="sr" type="file" id="file" accept=".json,application/json">
      <div id="out" role="status"></div>
      ${hosted ? '<h2>Start again</h2><p class="muted small">Here your progress is kept in your account, and it cannot be erased all at once yet. Studies, saved items, mistakes and notes can each be deleted under My study.</p>' : `<h2>Start again</h2><p class="muted small">Erases progress and your own studies from this browser. Settings stay.</p><button class="btn danger" data-a="erase">Erase progress</button>
      <dialog id="sure" aria-labelledby="sureH"><h2 id="sureH">Erase all progress?</h2><p>This removes ${counts(P)}. It cannot be undone unless you save a file first.</p><div class="controls"><button class="btn primary" data-a="cancel">Keep my progress</button><button class="btn" data-a="export">Save a file first</button><button class="btn danger" data-a="really">Erase everything</button></div></dialog>`}</div>`;
    const tell = (cls, html) => { $('#out').innerHTML = `<div class="note ${cls}">${html}</div>`; };
    $('.setup').onclick = (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'export') App.download(`rookery-progress-${stamp()}.json`, JSON.stringify({ app: 'Rookery', saved: new Date().toISOString(), ...P }), 'application/json');
      else if (a === 'copy') App.download(`rookery-unreadable-${stamp()}.json`, broken, 'application/json');
      else if (a === 'forget') { if (App.armed(e.target)) { Store.forgetDamaged(); viewData(); } }
      else if (a === 'erase') $('#sure').showModal();
      else if (a === 'cancel') $('#sure').close();
      else if (a === 'really') {
        Object.assign(P, { ...Store.blank(), prefs: P.prefs, erased: Date.now() }); // `erased` tells other open tabs to drop their copy too
        Store.eraseCopies(); App.session = null; App.save(); App.updateBadge();
        viewData(); tell('good', 'Your progress has been erased.');
      }
    };
    $('#file').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      e.target.value = '';
      try {
        const { data, lost } = await Store.readFile(await f.text());
        const { prefs, ...rest } = App.merge(P, data), out = Object.keys(data.my.items).filter((id) => P.my.gone[id]).length + Object.entries(data.box).filter(([id, x]) => !x.gone && P.box[id]?.gone && P.box[id].at >= x.at).length;
        Object.assign(P.prefs, data.prefs);
        App.apply(rest);
        const ok = App.save(); App.applyPrefs(); viewData(); $('h1', App.app).tabIndex = -1; $('h1', App.app).focus({ preventScroll: true });
        tell(ok ? 'good' : 'bad', ok ? `Loaded. You now have ${counts(P)}.${lost ? ` ${plural(lost, 'damaged entry').replace('entrys', 'entries')} could not be read and ${lost === 1 ? 'was' : 'were'} left out.` : ''}${out ? ` ${plural(out, 'item')} you deleted later ${out === 1 ? 'was' : 'were'} left out.` : ''}` : 'Loaded, but this browser would not save it.');
      } catch (err) { tell('bad', esc(err.message)); }
    };
  }
  App.view('data', viewData);
})();
