// Accounts (Supabase): sign-up, sign-in, the session, and progress kept with the account. The locks are on the server
// (supabase/schema.sql); this file only asks. The three values below are public by design.
(function () {
  'use strict';
  const { $, app, esc, title, view, byId } = App;
  const URL_ = 'https://xtzzfxneuxyazjzalpmh.supabase.co', KEY = 'sb_publishable_IaghkapEhdcHBW6iKcM09w_A_-hJyW8', SITEKEY = '0x4AAAAAAHEkukToIxZbdFI-';
  const db = location.protocol !== 'file:' && window.supabase ? window.supabase.createClient(URL_, KEY, { auth: { flowType: 'pkce' } }) : null;
  const here = () => location.origin + location.pathname; // where Google and the mails send people back
  const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const put = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };

  // ------------------------------------------------------------ whose progress the browser holds
  // One record is in use (Store.KEY). Another account's waits under its own name; nothing is thrown away.
  function hand(uid) { // uid '' = signed out
    const was = get(Store.OWNER) || '';
    if (was === uid) return false;
    const now = get(Store.KEY);
    if (was) { put(`${Store.KEY}-${was}`, now); put(Store.KEY, uid ? get(`${Store.KEY}-${uid}`) : null); }
    else if (get(`${Store.KEY}-${uid}`)) { // progress made before any sign-in goes to an account that has none here, and is kept aside otherwise
      if (now) put(`${Store.KEY}-guest`, now);
      put(Store.KEY, get(`${Store.KEY}-${uid}`));
    }
    put(Store.OWNER, uid || null);
    return (get(Store.OWNER) || '') === uid; // a browser that refuses the write must not reload for ever
  }
  const leave = () => { hand(''); location.hash = '#welcome'; location.reload(); };

  // ------------------------------------------------------------ progress
  let rev = null, sent = '', timer = null, chain = Promise.resolve(), status = '';
  const tell = (t) => { status = t; const el = $('#syncState'); if (el) el.textContent = t; };
  const fail = (e) => { console.warn(e); tell('Couldn’t sync just now. Your progress is safe on this device.'); };
  const combine = (mine, theirs) => (theirs.erased > mine.erased ? theirs : mine.erased > theirs.erased ? mine : { ...App.merge(mine, theirs), erased: mine.erased });

  async function pull() {
    const { data: row, error } = await db.from('progress').select('data,rev').eq('user_id', App.user.id).maybeSingle();
    if (error) throw error;
    if (!row) { rev = 0; sent = ''; return false; }
    rev = row.rev;
    if (!Object.keys(row.data).length) return false;
    const theirs = await Store.upgrade(Store.check(row.data).data);
    sent = JSON.stringify(theirs);
    App.apply(combine(App.P, theirs));
    return theirs;
  }
  async function push(again = 2) {
    if (rev === null) await pull();
    const text = JSON.stringify(App.P);
    if (text === sent) return tell('Progress saved to your account.');
    const q = rev ? db.from('progress').update({ data: App.P }).eq('user_id', App.user.id).eq('rev', rev) : db.from('progress').insert({ user_id: App.user.id, data: App.P });
    const { data, error } = await q.select('rev');
    if (error && error.code !== '23505') throw error; // 23505: another device created the record first
    if (!data?.length) { if (!again) throw new Error('progress keeps changing elsewhere'); rev = null; return push(again - 1); }
    rev = data[0].rev; sent = text; tell('Progress saved to your account.');
  }
  const queue = (job) => (chain = chain.then(job).catch(fail));

  // ------------------------------------------------------------ start: who is this?
  const freshParams = () => history.replaceState(null, '', location.pathname + location.hash);
  async function boot() {
    if (!db) return;
    const q = new URLSearchParams(location.search), token = q.get('token_hash'), type = q.get('type');
    if (q.get('error_description')) App.authError = q.get('error_description');
    if (token) {
      const { error } = await db.auth.verifyOtp({ token_hash: token, type });
      if (error) App.authError = error.message; else if (type === 'recovery') location.hash = '#reset';
    }
    db.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') location.hash = '#reset';
      if (event === 'SIGNED_OUT' && App.user) leave();
    });
    const { data: { session } } = await db.auth.getSession(); // also finishes a return from Google or a mailed link
    if (location.search) freshParams();
    if (!session) { if (App.authError) location.hash = '#signin'; if (hand('')) location.reload(); return; }
    const u = session.user;
    if (hand(u.id)) { location.reload(); return new Promise(() => {}); }
    App.user = { id: u.id, email: u.email, name: u.user_metadata?.full_name || '', plan: 'free', username: '', avatar: '' };
    try {
      const { data: m } = await db.from('membership').select('plan,until').maybeSingle();
      if (m?.plan === 'premium' && (!m.until || new Date(m.until) > new Date())) App.user.plan = 'premium';
      const { data: pr } = await db.from('profile').select('username,avatar').maybeSingle();
      App.user.username = pr?.username || ''; App.user.avatar = pr?.avatar || ''; face();
      const theirs = await pull();
      if (theirs) { Object.assign(App.P.prefs, theirs.prefs); App.applyPrefs(); } // settings follow the account to a new device
      App.save(); queue(push);
    } catch (e) { fail(e); }
    window.addEventListener('saved', () => { clearTimeout(timer); timer = setTimeout(() => queue(push), 1500); });
    document.addEventListener('visibilitychange', () => queue(document.hidden ? push : async () => { await pull(); await push(); }));
    let wanted; try { wanted = sessionStorage.wanted; delete sessionStorage.wanted; } catch (e) {}
    const at = location.hash.slice(1);
    if (at !== 'reset') {
      if (!App.P.prefs.level && rev <= 1 && !wanted) location.hash = '#rating';
      else if (wanted || ['signin', 'join'].includes(at)) location.hash = wanted && !/^#(signin|join)/.test(wanted) ? wanted : '#home';
    }
  }
  App.boot = () => boot().catch((e) => console.warn(e)); // core.js waits for this before the first page

  // Course files come from the private stores for a signed-in learner; the server refuses what the plan does not include.
  App.fetchData = async (name) => {
    const plus = name.endsWith('-plus') || (name.startsWith('course-') && COURSES[byId(name.slice(7))]?.plus);
    const { data, error } = await db.storage.from(plus ? 'premium' : 'free').download(`${name}.js`);
    if (error) throw new Error('This part of the site could not be loaded. Check your connection and try again.');
    return URL.createObjectURL(new Blob([data], { type: 'text/javascript' }));
  };

  // ------------------------------------------------------------ forms
  const foot = '<footer class="foot"><span>Rookery</span><a href="#privacy">Privacy Policy</a><a href="#terms">Terms of Service</a><a href="#feedback">Feedback</a></footer>';
  const input = (id, label, type, auto, extra = '') => `<label for="${id}">${label}</label><input class="field" id="${id}" type="${type}" autocomplete="${auto}" required ${extra}>`;
  const email = () => input('email', 'Email', 'email', 'email'), newPass = () => input('pass', 'Password (8 characters or more)', 'password', 'new-password', 'minlength="8"');
  // Cloudflare's bot check, loaded only for the forms that make Supabase sign someone in or send mail
  let loading = null;
  const turnstile = () => (loading ||= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.onload = () => res(window.turnstile);
    s.onerror = () => { loading = null; s.remove(); rej(new Error('The security check could not load')); };
    document.head.append(s);
  }));
  function form(name, inner, submit, send, after = '') {
    const bot = db && inner.includes('id="email"');
    title(name);
    const off = db ? '' : '<p class="note info">Accounts need the site to be opened from a web address, not from a file.</p>';
    app.innerHTML = `<div class="setup signup"><h1>${name}</h1>${App.wanted ? '<p>That page needs an account.</p>' : ''}${off}<form id="auth">${inner}${bot ? '<div id="bot"></div>' : ''}<button class="btn primary lg" ${db ? '' : 'disabled'}>${submit}</button></form><div id="out" role="alert">${App.authError ? `<p class="note bad">${esc(App.authError)}</p>` : ''}</div>${after}</div>${foot}`;
    App.authError = '';
    let check = null; // the widget on this form
    if (bot) turnstile().then((t) => { const at = $('#bot'); if (at) check = { t, id: t.render(at, { sitekey: SITEKEY, size: 'flexible' }) }; }).catch((e) => console.warn(e));
    $('#auth').onsubmit = async (e) => {
      e.preventDefault();
      const b = $('#auth button'), out = $('#out'); b.disabled = true; out.innerHTML = '';
      let text, bad;
      try { if (App.wanted) sessionStorage.wanted = App.wanted; text = await send($('#email')?.value.trim(), $('#pass')?.value, check?.t.getResponse(check.id) || undefined); } catch (err) { bad = /captcha/i.test(err.message) ? 'The security check did not pass. Wait for it to finish, then try again. An ad blocker can stop it.' : /not confirmed/i.test(err.message) ? 'Open the confirmation link we emailed you first. Look in your spam folder too.' : err.message || 'That did not work. Try again.'; }
      check?.t.reset(check.id); // a token works once
      if (!b.isConnected) return;
      b.disabled = false;
      if (bad || text) out.innerHTML = `<p class="note ${bad ? 'bad' : 'good'}">${esc(bad || text)}</p>`;
    };
  }
  const ok = (r) => { if (r.error) throw r.error; return r.data; };
  const enter = () => { location.reload(); return new Promise(() => {}); }; // a fresh start loads the account

  async function google(wanted) { // shown only once Google is switched on in the project
    if (!db) return;
    try {
      const s = await (await fetch(`${URL_}/auth/v1/settings`, { headers: { apikey: KEY } })).json(), at = $('#auth');
      if (!s.external?.google || !at || $('#google')) return;
      at.insertAdjacentHTML('beforebegin', '<button class="btn lg" id="google">Continue with Google</button><p class="muted small">or with email</p>');
      $('#google').onclick = () => { try { if (wanted) sessionStorage.wanted = wanted; } catch (e) {} db.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: here() } }); };
    } catch (e) { console.warn(e); }
  }
  const legal = '<p class="small muted">Read the <a href="#privacy">Privacy Policy</a> and <a href="#terms">Terms of Service</a>.</p>';
  const signedIn = () => (App.user ? (location.replace('#home'), true) : false);

  view('join', () => {
    if (signedIn()) return;
    const wanted = App.wanted;
    form('Create account', email() + newPass(), 'Create account', async (mail, pass, captchaToken) => {
      const d = ok(await db.auth.signUp({ email: mail, password: pass, options: { emailRedirectTo: here(), captchaToken } }));
      if (d.session) return enter();
      $('#auth').hidden = true; // a second press would mail an unconfirmed address again
      return 'Check your email for a confirmation link, and your spam folder. You can sign in after opening it. If you already have an account, sign in instead.';
    }, `<p class="muted switch">Already registered? <a href="#signin">Sign in</a></p>${legal}`);
    google(wanted);
  });
  view('signin', () => {
    if (signedIn()) return;
    const wanted = App.wanted;
    form('Sign in', email() + input('pass', 'Password', 'password', 'current-password'), 'Sign in', async (mail, pass, captchaToken) => { ok(await db.auth.signInWithPassword({ email: mail, password: pass, options: { captchaToken } })); return enter(); },
      `<p class="muted switch"><a href="#forgot">Forgot your password?</a></p><p class="muted switch">New to Rookery? <a href="#join">Create account</a></p>${legal}`);
    google(wanted);
  });
  view('forgot', () => form('Reset password', email(), 'Send reset link', async (mail, _, captchaToken) => {
    ok(await db.auth.resetPasswordForEmail(mail, { redirectTo: here(), captchaToken }));
    return 'If that address has an account, a reset link is on its way.';
  }, '<p class="muted switch"><a href="#signin">Back to sign in</a></p>'));
  view('reset', () => {
    if (!App.user) return location.replace('#forgot');
    form('New password', newPass(), 'Save password', async (_, pass) => { ok(await db.auth.updateUser({ password: pass })); return 'Password changed.'; }, '<p class="muted switch"><a href="#home">Home</a></p>');
  });

  // ------------------------------------------------------------ feedback: kept in the project (supabase/feedback.sql), read in the dashboard
  const MAIL = '<a href="mailto:nayopj@gmail.com">nayopj@gmail.com</a>';
  view('feedback', () => {
    title('Feedback');
    const kinds = [['suggestion', 'Suggestion'], ['complaint', 'Complaint'], ['problem', 'Something is broken'], ['other', 'Something else']];
    app.innerHTML = `<div class="setup signup"><h1>Feedback</h1>${App.user ? `<p>Tell us what to fix or add. A reply, if one is needed, goes to ${esc(App.user.email)}.</p>
      <form id="fb"><label for="fbKind">About</label><select class="field" id="fbKind">${kinds.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select>
      <label for="fbText">Message</label><textarea class="field" id="fbText" rows="7" maxlength="4000" required></textarea><button class="btn primary lg">Send</button></form><div id="out" role="alert"></div>
      <p class="small muted">You can also email ${MAIL}.</p>` : `<p>Email ${MAIL}, or <a href="#signin">sign in</a> to send a message from this page.</p>`}</div>${foot}`;
    if (!App.user) return;
    $('#fb').onsubmit = async (e) => {
      e.preventDefault();
      const b = $('#fb button'), out = $('#out'), box = $('#fbText');
      if (!box.value.trim()) return box.focus();
      b.disabled = true; out.innerHTML = '';
      const { error } = await db.from('feedback').insert({ kind: $('#fbKind').value, message: box.value.trim() });
      b.disabled = false;
      if (!error) box.value = ''; // kept when it fails, so nothing typed is lost
      out.innerHTML = !error ? '<p class="note good">Sent. Thank you.</p>'
        : `<p class="note bad">${/limit/.test(error.message) ? 'You have sent a lot of messages today. Try again tomorrow' : 'The message was not sent. Try again'}, or email ${MAIL}.</p>`;
    };
  });

  // ------------------------------------------------------------ "Report" on a lesson, quiz or puzzle: its address and the position go with it
  const WRONG = [['position', 'Position is wrong or confusing'], ['answer', 'A good move is marked wrong'], ['explanation', 'Explanation is unclear or wrong'], ['other', 'Something else']];
  const FLAG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4h12l-2 4 2 4H5"/></svg>';
  App.reportButton = (cls = '') => (App.user ? `<button type="button" class="${cls}" data-report aria-label="Report a problem with this position">${FLAG}<span>Report</span></button>` : '');
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-report]')) return;
    const page = location.hash.slice(1, 201), fen = $('#bd')?.board?.fen || null; // taken now: a drill moves on by itself
    const d = document.createElement('dialog');
    d.setAttribute('aria-label', 'Report a problem');
    d.innerHTML = `<form class="signup"><h2>Report a problem</h2><p class="small muted">This lesson and the position on the board are sent with it.</p>
      <label for="rKind">What is wrong?</label><select class="field" id="rKind">${WRONG.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select>
      <label for="rText">Details, if you like</label><textarea class="field" id="rText" rows="4" maxlength="4000"></textarea>
      <button class="btn primary">Send</button><button type="button" class="btn" data-close>Close</button><div role="alert"></div></form>`;
    document.body.append(d);
    d.onkeydown = (ev) => ev.stopPropagation(); // the board's shortcuts stay out while typing
    d.onclose = () => d.remove();
    d.querySelector('[data-close]').onclick = () => d.close();
    d.querySelector('form').onsubmit = async (ev) => {
      ev.preventDefault();
      const b = d.querySelector('.primary'), out = d.querySelector('[role=alert]'), kind = d.querySelector('#rKind').value;
      b.disabled = true; out.innerHTML = '';
      const { error } = await db.from('feedback').insert({ kind, message: d.querySelector('#rText').value.trim() || WRONG.find((w) => w[0] === kind)[1], page, fen });
      if (error) { b.disabled = false; out.innerHTML = '<p class="note bad">The report was not sent. Try again later.</p>'; return; }
      b.hidden = true; out.innerHTML = '<p class="note good">Sent. Thank you.</p>';
    };
    d.showModal();
  });

  // ------------------------------------------------------------ profile: a username and a small picture (supabase/update-1.sql)
  const picture = (size) => `<img class="face ${size}" src="${esc(App.user.avatar)}" alt="">`;
  const face = () => { const a = $('.acct'); if (a) a.innerHTML = App.user?.avatar ? picture('') : App.ic('account'); }; // the header button
  // any picture becomes a 128px square, so what is stored stays a few kilobytes
  async function shrink(file) {
    const pic = await createImageBitmap(file), side = Math.min(pic.width, pic.height), c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = c.height = 128;
    g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128); // see-through parts would turn black
    g.drawImage(pic, (pic.width - side) / 2, (pic.height - side) / 2, side, side, 0, 0, 128, 128);
    return c.toDataURL('image/jpeg', 0.85);
  }
  view('profile', () => {
    if (!App.user) return location.replace('#signin');
    title('Profile');
    let pic = App.user.avatar;
    app.innerHTML = `<div class="setup signup"><h1>Profile</h1><form id="prof">
      <label for="uname">Username</label><input class="field" id="uname" autocomplete="nickname" maxlength="20" pattern="[A-Za-z0-9_]{3,20}" title="3 to 20 letters, numbers or _" aria-describedby="unameHelp" value="${esc(App.user.username)}"><p class="small muted" id="unameHelp">3 to 20 letters, numbers or _</p>
      <label for="upic">Profile picture</label><img class="face big" id="preview" alt="Your picture" ${pic ? `src="${esc(pic)}"` : 'hidden'}><input class="field" id="upic" type="file" accept="image/*">
      <button class="btn" type="button" id="nopic" ${pic ? '' : 'hidden'}>Remove picture</button><button class="btn primary lg">Save</button></form><div id="out" role="alert"></div><p class="controls"><a href="#account">Back to Account</a></p></div>`;
    const out = $('#out'), say = (kind, text) => { out.innerHTML = `<p class="note ${kind}">${text}</p>`; };
    const show = () => { const img = $('#preview'); if (pic) img.src = pic; img.hidden = $('#nopic').hidden = !pic; };
    $('#upic').onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try { pic = await shrink(file); out.innerHTML = ''; show(); } catch (x) { e.target.value = ''; say('bad', 'That file is not a picture this browser can read. Try a JPG or PNG.'); }
    };
    $('#nopic').onclick = () => { pic = ''; $('#upic').value = ''; show(); };
    $('#prof').onsubmit = async (e) => {
      e.preventDefault();
      const b = $('#prof .primary'), username = $('#uname').value.trim();
      b.disabled = true; out.innerHTML = '';
      const { error } = await db.from('profile').upsert({ user_id: App.user.id, username: username || null, avatar: pic || null });
      b.disabled = false;
      if (error) return say('bad', error.code === '23505' ? 'That username is taken. Try another.' : 'Your profile was not saved. Try again.');
      App.user.username = username; App.user.avatar = pic; face(); say('good', 'Saved.');
    };
  });

  // ------------------------------------------------------------ the account page (js/public.js draws the rest)
  App.accountTop = () => (App.user ? `${App.user.avatar ? picture('big') : ''}<p><b>${esc(App.user.username || App.user.name || App.user.email)}</b><br><span class="muted small">${App.user.username || App.user.name ? esc(App.user.email) + '. ' : ''}${App.paid() ? (App.user.plan === 'premium' ? 'Premium member.' : 'Free member.') : ''}</span></p><p class="small muted" id="syncState" role="status">${esc(status)}</p>` : '');
  App.accountEnd = () => (App.user ? `<p class="controls"><button class="btn" id="signOut">Sign out</button><a class="btn" href="#reset">Change password</a><button class="btn danger" id="delAccount">Delete account</button></p><div id="out" role="alert"></div>` : '');
  App.accountBind = () => {
    if (!App.user) return;
    $('#signOut').onclick = async () => { await queue(push); await db.auth.signOut({ scope: 'local' }); };
    $('#delAccount').onclick = async (e) => {
      if (!App.armed(e.target)) return;
      const { error } = await db.rpc('delete_my_account');
      if (error) { $('#out').innerHTML = '<p class="note bad">The account was not deleted. Try again.</p>'; return; }
      const id = App.user.id; App.user = null; // their choice to delete: this browser's copy goes too
      put(Store.KEY, null); put(`${Store.KEY}-${id}`, null); put(Store.OWNER, null);
      await db.auth.signOut({ scope: 'local' });
      location.hash = '#welcome'; location.reload();
    };
  };
})();
