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
    App.user = { id: u.id, email: u.email, name: u.user_metadata?.full_name || '', plan: 'free' };
    try {
      const { data: m } = await db.from('membership').select('plan,until').maybeSingle();
      if (m?.plan === 'premium' && (!m.until || new Date(m.until) > new Date())) App.user.plan = 'premium';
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
  const foot = '<footer class="foot"><span>Rookery</span><a href="#privacy">Privacy Policy</a><a href="#terms">Terms of Service</a></footer>';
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
      try { if (App.wanted) sessionStorage.wanted = App.wanted; text = await send($('#email')?.value.trim(), $('#pass')?.value, check?.t.getResponse(check.id) || undefined); } catch (err) { bad = /captcha/i.test(err.message) ? 'The security check did not pass. Wait for it to finish, then try again. An ad blocker can stop it.' : err.message || 'That did not work. Try again.'; }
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
      return 'Check your email for a confirmation link. If you already have an account, sign in instead.';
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

  // ------------------------------------------------------------ the account page (js/public.js draws the rest)
  App.accountTop = () => (App.user ? `<p><b>${esc(App.user.name || App.user.email)}</b><br><span class="muted small">${App.user.name ? esc(App.user.email) + '. ' : ''}${App.paid() ? (App.user.plan === 'premium' ? 'Premium member.' : 'Free member.') : ''}</span></p><p class="small muted" id="syncState" role="status">${esc(status)}</p>` : '');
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
