// The gate, and the pages a visitor may see without an account: landing, create account, sign in, privacy, terms. Also the account page.
// The gate only decides what is shown. It protects nothing by itself, because a visitor can change it in the browser:
// course files are safe only once the server refuses them without a session (docs/ROOKERY-TRACKER.md, 3E-3).
(function () {
  'use strict';
  const { $, $$, app, esc, ic, byId, title, view, moveSound } = App;
  const PUBLIC = ['welcome', 'join', 'signin', 'forgot', 'reset', 'privacy', 'terms', 'feedback'];
  // On the computer it is developed on, the site also opens without an account. Anywhere else a lesson needs a session (js/account.js).
  const preview = App.preview = location.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  App.isPublic = (page) => PUBLIC.includes(page);
  App.mayOpen = (page) => PUBLIC.includes(page) || !!App.user || preview;

  const soon = preview ? '<p class="small muted soon"><a href="#home">Open the preview on this computer</a></p>' : '';
  const foot = '<footer class="foot"><span>Rookery</span><a href="#privacy">Privacy Policy</a><a href="#terms">Terms of Service</a><a href="#feedback">Feedback</a></footer>';

  // ------------------------------------------------------------ landing page
  // Légal's mate, an old pattern; the words are ours.
  const LEAD = ['e4', 'e5', 'Nf3', 'd6', 'Bc4', 'Bg4', 'Nc3', 'g6'], SAMPLE = [
    [null, 'Black’s bishop pins the knight on f3. If the knight moves, the queen behind it falls, so it looks stuck. White to move.'],
    ['Nxe5', 'The knight moves anyway. If the d6 pawn takes it, White’s queen takes the undefended bishop on g4 and White is a pawn up.'],
    ['Bxd1', 'Black takes the queen, and overlooks what the bishop on c4 and the knight on e5 now do together.'],
    ['Bxf7+', 'Check. The king cannot take the bishop, because the knight protects it. The knight also covers d7.'],
    ['Ke7', 'The only legal move.'],
    ['Nd5#', 'Checkmate. Two knights and a bishop beat a queen that took no part.'],
  ];
  function sample() {
    const go = (fen, san) => { const r = Chess.resolveSan(fen, san), a = Chess.name(r.from), b = Chess.name(r.to); return { fen: Chess.play(fen, a, b, r.promo), last: [a, b] }; };
    let at = { fen: LEAD.reduce((f, san) => go(f, san).fen, App.START) }, n = 0;
    const steps = SAMPLE.map(([san, text], i) => { if (san) at = go(at.fen, san); return { ...at, san, text, no: `${5 + (i - 1 >> 1)}.${i % 2 ? '' : '..'}` }; });
    const bd = Chess.Board($('#bd'), { orientation: 'w', interactive: false });
    const draw = (anim) => {
      const s = steps[n];
      bd.render(s.fen, s.last ? { last: s.last, anim } : {});
      $('#smText').innerHTML = `${s.san ? `<b>${s.no}${s.san}</b> ` : ''}${s.text}`;
      $('#smBack').disabled = !n; $('#smNext').textContent = n === steps.length - 1 ? 'Start again' : 'Next move';
    };
    $('#smNext').onclick = () => { n = (n + 1) % steps.length; if (n) moveSound(steps[n].san); draw(!!n); };
    $('#smBack').onclick = () => { n--; draw(); if (!n) $('#smNext').focus(); };
    draw();
  }
  view('welcome', () => {
    title('Learn chess move by move');
    const openings = COURSES.filter((c) => c.kind === 'opening').length;
    const cover = (id) => COURSES[byId(id)].cover, area = (fen, name, text) => `<div class="courserow"><div class="board" data-fen="${fen}" aria-hidden="true"></div><div><h3>${name}</h3><p class="muted">${text}</p></div></div>`;
    app.innerHTML = `<section class="hero">
        <div><h1>Learn the reason behind every move</h1>
          <p class="lead">Rookery teaches chess on the board, from how the pieces move to preparing for a tournament.</p>
          <p class="controls"><a class="btn primary lg" href="#join">Create account</a><a class="btn lg" href="#signin">Sign in</a></p>${soon}</div>
        <figure><div class="boardwrap"><div id="bd" role="img" aria-label="The position described below the board"></div></div>
          <figcaption id="smText" role="status"></figcaption><div class="controls"><button class="btn" id="smBack">Back</button><button class="btn primary" id="smNext">Next move</button></div></figure>
      </section>
      <section><h2>What you study</h2><div class="index areas">
        ${area(cover('italian-game'), 'Openings', `${openings} courses on the plans as well as the moves.`)}
        ${area(cover('tactics-core'), 'Tactics', `${App.puzzleState().all.toLocaleString('en-GB')} puzzles from real games, sorted by idea.`)}
        ${area(cover('attacking-the-king'), 'Strategy', 'Judge a position, then find a plan.')}
        ${area(cover('endgames-pieces'), 'Endgames', 'Win the won positions and hold the drawn ones.')}
        ${area('1n1Rkb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2K5 b k - 1 17', 'Master games', 'More than 160 complete games with notes.')}
        ${area(App.START, 'First steps', 'The rules, the basic mates and good habits.')}</div></section>
      <section><h2>How a lesson works</h2><ol class="pathlist">${[['Learn', 'Follow a line on the board while its moves are explained.'], ['Drill', 'Play the same line from memory.'], ['Review', 'What you missed comes back soon. What you know comes back later.']].map(([h, t]) => `<li><div class="pathstep"><div><h3>${h}</h3><p class="muted">${t}</p></div></div></li>`).join('')}</ol></section>
      ${App.paid() ? `<section><h2>Free and Premium</h2><div class="plans">
        <div><h3>Free</h3><p class="muted">Every account starts here.</p><ul><li>Chess fundamentals and beginner courses</li><li>Opening principles, first tactics and basic endgames</li><li>A selection of puzzles</li><li>Progress tracking and review</li></ul></div>
        <div><h3>Premium</h3><p class="muted">For advanced study. Not on sale yet.</p><ul><li>Everything in Free</li><li>Advanced openings, strategy and endgames</li><li>Harder puzzles and calculation training</li></ul></div></div></section>` : ''}
      <section><h2>Why you need an account</h2><p class="lead">It keeps your courses, results and saved games together. There is no guest access.</p><p class="controls"><a class="btn primary" href="#join">Create account</a></p></section>${foot}`;
    sample(); $$('[data-fen]', app).forEach((el) => Chess.Board(el, { orientation: 'w' }).render(el.dataset.fen));
  });

  // ------------------------------------------------------------ privacy and terms: drafts for the owner to check
  const legal = (name, parts) => () => {
    title(name);
    app.innerHTML = `<article class="about legal"><h1>${name}</h1><p class="note info">Rookery is run by Nayo. These pages have not been checked by a lawyer.</p>${parts.map(([h, t]) => `<h2>${h}</h2>${t.map((x) => `<p>${x}</p>`).join('')}`).join('')}</article>${foot}`;
  };
  view('privacy', legal('Privacy Policy', [
    ['What is stored', ['Your account holds your email address and, if you sign in with Google, the name and picture on that Google account. Your progress, settings, notes and saved games are kept in this browser and with your account, so that you can study on another device.', 'A username and profile picture, if you choose them, are kept with your account and shown only to you.', 'Feedback you send is kept with your account, so that the owner can read it and reply by email. A report from a lesson also records which lesson and position you were on.', 'Under Account you can delete the account, which removes it and everything stored with it. Under Your data you can save a copy of your progress to a file.']],
    ['Other services', ['Accounts and progress are stored by Supabase. Google provides Google sign-in and sends the confirmation and password emails. Cloudflare hosts the pages and checks that sign-up, sign-in and password reset are not being used by bots. Each has its own privacy policy, and each sees the network address you connect from.', 'The chess engine comes from Rookery itself and runs on your own device. Your games are not sent anywhere for analysis.', 'Some puzzles link to lichess.org, which has its own privacy policy. Rookery has no advertising and no visitor tracking.']],
    ['Contact', ['Rookery is run by Nayo. Email <a href="mailto:nayopj@gmail.com">nayopj@gmail.com</a>.']],
  ]));
  view('terms', legal('Terms of Service', [
    ['Using Rookery', ['Rookery is for learning chess. Every learner needs their own account. Do not share it, copy the courses in bulk or try to reach other people’s data.']],
    ['Lessons and results', ['We check positions and moves with software, but mistakes are possible. Rookery does not promise a rating or a result.']],
    ['Content', ['Lesson texts belong to Rookery unless a source is named. Many puzzles come from the Lichess puzzle database, which is free for anyone to use. What you write in your own studies and notes stays yours.']],
    ['Software by others', ['Accounts use supabase-js, under the <a href="vendor/supabase-LICENSE.txt">MIT licence</a>.', 'The chess engine is Stockfish 19, free software under the GNU General Public License: <a href="engine/LICENSE.txt">licence</a> and <a href="engine/README.txt">address of its source code</a>. The fonts Besley and Hanken Grotesk are under the SIL Open Font License: <a href="fonts/besley-LICENSE.txt">Besley</a>, <a href="fonts/hanken-grotesk-LICENSE.txt">Hanken Grotesk</a>.']],
    ['Membership', ['An account is free, and so is everything in it today. If paid membership is offered later, its price, renewal and cancellation terms will be shown here and accepted by you before any payment.']],
    ['Contact', ['Rookery is run by Nayo. Email <a href="mailto:nayopj@gmail.com">nayopj@gmail.com</a>.']],
  ]));

  // ------------------------------------------------------------ account
  view('account', () => {
    title('Account');
    const row = (h, t, d) => `<a class="pathstep" href="${h}"><div><h2>${t}</h2><p class="muted small">${d}</p></div><span class="muted">${ic('right')}</span></a>`;
    app.innerHTML = `<div class="setup"><h1>Account</h1>${App.accountTop() || `<p class="note info">You are not signed in. <a href="#signin">Sign in</a>. ${Store.works() ? 'Your progress is kept in this browser only.' : 'This browser is blocking storage, so progress is lost when you close the page.'}</p>`}
      <div class="pathlist rows">${App.user ? row('#profile', 'Profile', 'Username and picture.') : ''}${row('#prefs', 'Learning preferences', `Rating, pathway, puzzles and hints. Pathway now: ${esc(App.myPath().name.toLowerCase())}.`)}${row('#my/progress', 'Progress', 'What you know and what needs work.')}${row('#data', 'Your data', 'Save, load or erase your progress.')}${App.paid() ? row('#premium', 'Free and Premium', 'What each one includes.') : ''}${row('#privacy', 'Privacy Policy', 'What is stored, and where.')}${row('#terms', 'Terms of Service', 'The rules for using Rookery.')}${row('#feedback', 'Feedback', 'Send a suggestion, a complaint or a problem.')}</div>${App.planSwitch()}${App.accountEnd()}</div>`;
    App.accountBind();
  });
})();
