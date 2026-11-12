/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Welcome / sign-in popup.

   Shown whenever the app knows it's signed out: a fresh install, a returning
   user who signed out earlier, or a sign-out during this run (Log out, or
   signed out from another device). "Sign in" and "Create account" both go
   straight into the existing browser flow (/account/signin-browser, the
   same one Settings → Account and the chat banner use); "Create account"
   just opens the hosted page on its sign-up view.

   Never a wall: ✕, Esc and a click outside all close it, and the
   app works the same underneath. Closed = not shown again this run unless
   the account signs out again. Signing in anywhere else closes it too.
   It waits for any other popup (e.g. first-run workspace choice) to close
   first, and stays away while the account state is unknown (offline).
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const HAS_HOST = typeof window.kryex !== 'undefined';
  if (!HAS_HOST) return;

  const HAD_ACCOUNT_KEY = 'kx_had_account';
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage blocked — only changes the wording */ } };
  const log = (m) => window.kryex.log?.('info', `[welcome] ${m}`);

  const COPY = {
    fresh:     { title: 'Welcome to Kryex Code', sub: 'Create a free account or sign in to start building. It takes a moment in your browser.', primary: 'signup' },
    returning: { title: 'Welcome back',          sub: 'Sign in to pick up where you left off.',                                               primary: 'signin' },
    signedout: { title: "You're signed out",     sub: 'Sign in again to keep working.',                                                       primary: 'signin' },
    // The app signed this device out by itself (kryex_account._end_session):
    // the sub line is the backend's reason ("Your session was ended by …").
    ended:     { title: 'Your session ended',    sub: 'Sign in again to keep working.',                                                       primary: 'signin' },
  };
  // Sign-in stages the backend reports (state().signin_progress.stage).
  const STAGE_TEXT = {
    browser: "Finish in your browser — this closes by itself once you're in.",
    signing_in: 'Signing in…',
    loading_org: 'Loading your organization…',
    ready: 'Ready',
  };
  const READY_WAIT_MS = 12000;   // never hold the popup open longer than this for "Loading your organization…"


  let lastSignedIn = null;      // null = not known yet this run
  let dismissed = false;        // closed by the person this run
  let scrim = null;
  let pollTimer = null;
  let lastUrl = '';
  let restoreFocus = null;
  let finishing = false;        // the "Signed in" moment before it closes itself
  let endedNotice = null;       // {reason, message} when the app signed this device out by itself
  let lastMode = 'signin';

  const isOpen = () => !!scrim?.classList.contains('open');

  function build() {
    scrim = document.createElement('div');
    scrim.className = 'sp-edit-scrim kx-welcome-scrim';
    scrim.id = 'kx-welcome-scrim';
    scrim.innerHTML = `
      <div class="sp-edit-card kx-welcome-card" role="dialog" aria-modal="true" aria-labelledby="kx-welcome-title">
        <button type="button" class="btn btn-icon btn-sm kx-welcome-x" data-close aria-label="Close"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>
        <div class="kx-welcome-logo"><img src="assets/img/kryex-logo-tile.png" alt="Kryex"></div>
        <h3 id="kx-welcome-title"></h3>
        <p class="kx-welcome-sub"></p>
        <div class="kx-welcome-actions" data-view="choose"></div>
        <div class="kx-welcome-wait" data-view="wait" hidden>
          <span class="kx-welcome-spin" aria-hidden="true"></span>
          <span class="kx-welcome-wait-text">Finish in your browser — this closes by itself once you're in.</span>
          <span class="kx-welcome-wait-links">
            <button type="button" class="kx-welcome-link" data-reopen>Open the page again</button>
            <span aria-hidden="true">·</span>
            <button type="button" class="kx-welcome-link" data-back>Back</button>
          </span>
        </div>
        <div class="kx-welcome-msg" role="status" aria-live="polite"></div>
        <p class="kx-welcome-foot">You'll finish in your browser.</p>
      </div>`;
    document.body.appendChild(scrim);

    scrim.addEventListener('click', (e) => {
      if (e.target === scrim) return close();
      const t = e.target.closest('button');
      if (!t) return;
      if (t.hasAttribute('data-close')) close();
      else if (t.dataset.mode) start(t.dataset.mode, t);
      else if (t.hasAttribute('data-reopen') && lastUrl) window.__hostCommand({ command: 'openExternalUrl', url: lastUrl });
      else if (t.hasAttribute('data-back')) { stopPoll(); showView('choose'); }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isOpen()) { e.stopPropagation(); close(); }
    }, true);
  }

  function showView(v) {
    scrim.querySelectorAll('[data-view]').forEach((el) => { el.hidden = el.dataset.view !== v; });
    scrim.querySelector('.kx-welcome-foot').hidden = v !== 'choose';
  }

  function setMsg(text, ok) {
    const m = scrim.querySelector('.kx-welcome-msg');
    m.textContent = text || '';
    m.classList.toggle('ok', !!ok);
  }

  // Step-by-step progress on the waiting view ("Signing in…", "Loading your
  // organization…", "Ready"), from the backend's own stage -- not a timer.
  function setStage(stage) {
    const el = scrim?.querySelector('.kx-welcome-wait-text');
    if (el && STAGE_TEXT[stage]) el.textContent = STAGE_TEXT[stage];
    const links = scrim?.querySelector('.kx-welcome-wait-links');
    if (links) links.hidden = stage !== 'browser' && !!stage;
  }

  // A step failed: say what the backend said and offer to try again.
  function showError(text) {
    stopPoll();
    finishing = false;
    showView('choose');
    setMsg(text || 'Sign-in didn\u2019t finish. Try again.');
    const again = document.createElement('button');
    again.type = 'button';
    again.className = 'kx-welcome-link';
    again.textContent = 'Try again';
    again.addEventListener('click', () => {
      const b = scrim.querySelector(`[data-mode="${lastMode}"]`) || scrim.querySelector('[data-mode]');
      if (b) start(lastMode, b);
    });
    scrim.querySelector('.kx-welcome-msg').append(' ', again);
  }

  function render(kind) {
    const c = COPY[kind] || COPY.fresh;
    scrim.querySelector('#kx-welcome-title').textContent = c.title;
    scrim.querySelector('.kx-welcome-sub').textContent = kind === 'ended' && endedNotice?.message ? endedNotice.message : c.sub;
    const btn = (mode) => `<button type="button" class="btn ${mode === c.primary ? 'btn-primary' : 'kx-welcome-secondary'}" data-mode="${mode}">${mode === 'signup' ? 'Create account' : 'Sign in'}</button>`;
    scrim.querySelector('.kx-welcome-actions').innerHTML = c.primary === 'signup' ? btn('signup') + btn('signin') : btn('signin') + btn('signup');
    setMsg('');
    showView('choose');
  }

  function open(kind) {
    if (!scrim) build();
    if (isOpen()) return;
    render(kind);
    restoreFocus = document.activeElement;
    scrim.classList.add('open');
    scrim.querySelector('.kx-welcome-actions .btn')?.focus();
    log(`shown (${kind})`);
  }

  function close() {
    stopPoll();
    if (!isOpen()) return;
    scrim.classList.remove('open');
    dismissed = true;
    try { restoreFocus?.focus?.(); } catch { /* element gone */ }
  }

  function stopPoll() { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } }

  async function start(mode, btnEl) {
    lastMode = mode;
    const btns = [...scrim.querySelectorAll('[data-mode]')];
    const label = btnEl.textContent;
    btns.forEach((b) => { b.disabled = true; });
    btnEl.textContent = 'Opening…';
    setMsg('');
    try {
      const { body } = await window.__rpc('POST', '/account/signin-browser', { mode });
      if (!body?.ok) throw new Error(body?.error || 'Could not start sign-in');
      lastUrl = body.url;
      window.__hostCommand({ command: 'openExternalUrl', url: body.url });
      showView('wait');
      setStage('browser');
      stopPoll();
      pollTimer = setInterval(async () => {
        try {
          const { body: st } = await window.__rpc('POST', '/account/state', {});
          const stage = st?.signin_progress?.stage || '';
          if (st?.signed_in) {
            stopPoll();
            done(st.account, stage);
          } else if (stage === 'error') {
            showError(st.signin_progress.error);
          } else if (stage === 'signing_in') {
            setStage('signing_in');
          } else if (!st?.oauth_pending) {
            showError('The browser sign-in ended without signing you in.');
          }
        } catch { /* a missed tick (e.g. a network blip) — the next one retries */ }
      }, 1000);
    } catch (e) {
      setMsg(e?.message || String(e));
    } finally {
      btns.forEach((b) => { b.disabled = false; });
      btnEl.textContent = label;
    }
  }

  function done(account, stage) {
    // The reloads below announce the signed-in state again; only the first
    // announcement does anything.
    if (!isOpen() || finishing) return;
    finishing = true;
    stopPoll();
    endedNotice = null;
    showView('wait');
    const who = account?.email ? ` as ${account.email}` : '';
    setStage(stage === 'ready' ? 'ready' : 'loading_org');
    setMsg(`Signed in${who}.`, true);
    window.__kryexReloadModels?.();
    window.__kryexReloadAccount?.();
    // The models / organization load in parallel in the background; show
    // "Loading your organization…" until the backend says ready (capped),
    // then "Ready" and close. The app is usable underneath the whole time.
    const t0 = Date.now();
    const close = () => {
      setStage('ready');
      window.__kryexReloadModels?.();
      setTimeout(() => {
        finishing = false;
        if (isOpen()) { scrim.classList.remove('open'); try { restoreFocus?.focus?.(); } catch { /* element gone */ } }
      }, 700);
    };
    if (stage === 'ready') return close();
    const tick = async () => {
      if (!isOpen()) { finishing = false; return; }
      let st = null;
      try { ({ body: st } = await window.__rpc('POST', '/account/state', {})); } catch { /* retry next tick */ }
      const sg = st?.signin_progress?.stage;
      if (!sg || sg === 'ready' || Date.now() - t0 > READY_WAIT_MS) return close();
      setTimeout(tick, 700);
    };
    setTimeout(tick, 500);
  }

  // Waits until no other popup (first-run workspace choice, a rename, …) is
  // open, then shows — re-checking that it's still wanted at that moment.
  function showWhenFree(kind) {
    const busy = () => [...document.querySelectorAll('.sp-edit-scrim.open')].some((el) => el !== scrim);
    if (!busy()) { open(kind); return; }
    const mo = new MutationObserver(() => {
      if (busy()) return;
      mo.disconnect();
      if (lastSignedIn === false && !dismissed) open(kind);
    });
    mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
  }

  // data.js announces every successful /account/state read (startup, focus,
  // the 60 s check, and every reload after a sign-in/out anywhere in the app).
  // A failed read announces nothing, so being offline never pops this up.
  window.addEventListener('kryex:account-state', (e) => {
    const st = e.detail || {};
    if (st.signed_in) {
      lsSet(HAD_ACCOUNT_KEY, '1');
      lastSignedIn = true;
      if (isOpen()) done(st.account, st.signin_progress?.stage);
      return;
    }
    // A session IS stored but the macOS Keychain hasn't let Kryex open it yet:
    // not signed out. The Keychain banner (mac-permissions.js) asks for access;
    // offering a new sign-in here would replace the stored session.
    if (st.locked) return;
    const justSignedOut = lastSignedIn === true;
    lastSignedIn = false;
    const ended = st.session_ended && st.session_ended.message ? st.session_ended : null;
    if (justSignedOut || (ended && (!endedNotice || endedNotice.at !== ended.at))) dismissed = false;   // a new sign-out offers it again
    endedNotice = ended;
    if (dismissed || isOpen()) return;
    showWhenFree(ended ? 'ended' : justSignedOut ? 'signedout' : (lsGet(HAD_ACCOUNT_KEY) ? 'returning' : 'fresh'));
  });
})();
