// Free and Premium. What is Premium comes from content/membership.json through the build: course.plus and window.MEMBERSHIP.
// This file only decides what is shown. The lock is on the server (supabase/schema.sql), which must refuse the files listed as premium in supabase/files.json.
(function () {
  'use strict';
  const { $, $$, app, esc, title, view, to, byId, plural } = App;
  const asFree = () => { try { return sessionStorage.viewAs === 'free'; } catch (e) { return false; } };
  // App.user.plan has to be 'premium' only while the server's is_premium() says so (a cancelled plan keeps its name until `until` has passed), never by the learner's own profile. App.preview: only on the computer the site is built on
  App.paid = () => COURSES.some((c) => c.plus) || Object.keys(MEMBERSHIP.more).length > 0; // false while everything is free: no plan is shown anywhere
  App.premium = () => (App.user ? App.user.plan === 'premium' : App.preview && !asFree());
  App.mayRead = (c) => !COURSES[c]?.plus || App.premium();
  App.puzzleCount = (t) => PUZZLES[t] - (App.premium() ? 0 : MEMBERSHIP.more[t] || 0);
  App.planTag = (c) => (!App.paid() ? '' : c.plus ? '<span class="pill plus">Premium</span>' : '<span class="pill">Free</span>');

  const plus = () => COURSES.filter((c) => c.plus), hard = () => Object.values(MEMBERSHIP.more).reduce((a, b) => a + b, 0);
  // Shown instead of a Premium page. No price and no buy button: nothing is on sale (docs/MEMBERSHIP.md).
  App.upgrade = (c) => {
    const course = COURSES[c], free = COURSES.length - plus().length;
    title('Premium');
    app.innerHTML = `<div class="upgrade"><h1>${course ? `${esc(course.name)} is a Premium course` : 'Free and Premium'}</h1>
      <p class="lead">${course ? 'You can read its outline now. The lessons need Premium.' : 'Free covers the rules to intermediate play. Premium adds advanced study.'}</p>
      <div class="plans"><div><h2>Free</h2><ul><li>${plural(free, 'course')}, from the rules to intermediate play</li><li>${(App.puzzleState().every - hard()).toLocaleString('en-GB')} puzzles, rated up to ${MEMBERSHIP.puzzles}</li><li>Review, progress, analysis and your own studies</li></ul></div>
        <div><h2>Premium</h2><ul><li>Everything in Free</li><li>${plural(plus().length, 'advanced course')}</li><li>${plural(hard(), 'harder puzzle')}</li></ul></div></div>
      <p class="note info">Premium is not on sale yet. There is no price, and nothing can be bought.</p>
      <p class="controls">${course ? `<a class="btn primary" href="${to('c', c)}">See the outline</a>` : ''}<a class="btn${course ? '' : ' primary'}" href="#learn">Free courses</a></p>
      ${course ? '' : `<div class="section-h"><h2>Premium courses</h2></div><div class="index">${plus().map(App.courseRow).join('')}</div>`}</div>`;
    App.drawCovers();
  };
  view('premium', ([id]) => { const c = id ? byId(id) : -1; if (!App.paid() || (id && !COURSES[c]?.plus)) return App.missing(); App.upgrade(c); });

  // For the account page, on this computer only: look at the site as a Free member would see it
  App.planSwitch = () => (App.paid() && App.preview && !App.user ? `<div class="note"><b>Test on this computer</b><p class="small">See the site as a Free or a Premium member. This changes no account.</p><div class="seg" role="group" aria-label="View as">${[['premium', 'Premium'], ['free', 'Free']].map(([k, l]) => `<button data-as="${k}" class="${(k === 'free') === asFree() ? 'on' : ''}" aria-pressed="${(k === 'free') === asFree()}">${l}</button>`).join('')}</div></div>` : '');
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-as]'); if (!b || !App.preview) return; try { sessionStorage.viewAs = b.dataset.as; } catch (x) {} location.reload(); }); // a fresh page, so no Premium file stays loaded
})();
