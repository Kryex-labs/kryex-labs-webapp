/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Real data wiring (P1)
   Replaces the mocked account chip with live backend data over the RPC
   bridge (window.__rpc from bridge.js).

   Endpoints used (verified against http_server.py / kryex_account.py):
     POST /account/state → {signed_in, account:{email,tier,...}}

   Sessions and models each moved to their own single-owner file
   (sessions.js, models.js) — both render dual-mode (host RPC + prototype
   localStorage sim) and register their own kryex:backend-ready listener,
   so nothing needs loading from here anymore. Rendering the SAME element
   from two different files was the exact bug that killed "Manage
   models…": a second renderer replaced the DOM node after the first had
   already bound its click handlers, silently detaching them.

   In prototype mode (no Electron host) this file no-ops entirely — the
   mocked account chip stays exactly as-is.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const HAS_HOST = typeof window.kryex !== 'undefined';
  if (!HAS_HOST) return;   // keep the static prototype fully mocked/browsable

  const $  = (s, r = document) => r.querySelector(s);
  const log = (m) => window.kryex.log('info', `[data] ${m}`);
  const warn = (m) => window.kryex.log('warn', `[data] ${m}`);

  /* ── Account ────────────────────────────────────────────────────────── */
  async function loadAccount() {
    try {
      const { body } = await window.__rpc('POST', '/account/state', {});
      renderAccount(body);
      log(`account: signed_in=${body?.signed_in}`);
      // For anything that reacts to signing in/out (welcome-signin.js). Only
      // on a real answer: a failed read (offline) says nothing either way.
      if (body) window.dispatchEvent(new CustomEvent('kryex:account-state', { detail: body }));
    } catch (e) {
      warn(`account: load failed — ${e.message}`);
    }
  }

  function renderAccount(state) {
    const chip = $('#account-chip');
    if (!chip || !state) return;
    // The sidebar popover's "Sign in" CTA (menu-signin) is the only
    // discoverable path to Settings → Account for a first-time, signed-out
    // user — hide it once actually signed in so it doesn't sit there
    // pointlessly next to Log out.
    const signinItem = $('#menu-signin');
    const signinSep = $('#menu-signin-sep');
    if (state.signed_in && state.account) {
      const a = state.account;
      // Your name (Settings → Account), else the email's name part; your photo, else initials.
      const name = (a.name || a.full_name || a.email.split('@')[0] || '').trim();
      const words = name.split(/\s+/).filter(Boolean);
      const initials = (a.full_name && words.length > 1
        ? words[0][0] + words[words.length - 1][0]
        : (a.full_name ? name.slice(0, 2) : (a.email || '??').slice(0, 2))).toUpperCase();
      const av = chip.querySelector('.avatar');
      av.textContent = '';
      av.classList.toggle('has-photo', !!a.avatar);
      if (a.avatar) {
        const img = document.createElement('img');
        img.src = a.avatar; img.alt = '';
        av.appendChild(img);
      } else {
        av.textContent = initials;
      }
      chip.querySelector('.acc-name').textContent = name;
      chip.querySelector('.acc-tier').textContent =
        `Kryex ${a.tier?.[0]?.toUpperCase()}${a.tier?.slice(1) || ''}${a.suspended ? ' · Suspended' : ''}`;
      const headEmail = $('#account-menu .email');
      if (headEmail) headEmail.textContent = a.email;
      const headName = $('#account-menu .acc-name');
      if (headName) headName.textContent = name;
      if (signinItem) signinItem.style.display = 'none';
      if (signinSep) signinSep.style.display = 'none';
    } else {
      // Clear every field a PRIOR signed-in render touched — otherwise a
      // real bug shows here: avatar initials, name and popover email all
      // keep whatever the last signed-in account was, even after sign-out,
      // since nothing below this branch used to reset them.
      chip.querySelector('.avatar').textContent = '';
      chip.querySelector('.avatar').classList.remove('has-photo');
      chip.querySelector('.acc-name').textContent = 'Sign in';
      chip.querySelector('.acc-tier').textContent = '';
      const headEmail = $('#account-menu .email');
      if (headEmail) headEmail.textContent = '';
      const headName = $('#account-menu .acc-name');
      if (headName) headName.textContent = 'Sign in';
      if (signinItem) signinItem.style.display = '';
      if (signinSep) signinSep.style.display = '';
    }
  }

  window.__kryexReloadAccount = loadAccount;

  // Only load once the backend has actually emitted its ready frame — main.js
  // replays that event after did-finish-load, so this is race-safe even if
  // the backend became ready before this script attached its listener.
  window.addEventListener('kryex:backend-ready', loadAccount);

  // Real user feedback: signing in/out in "one place" should be reflected
  // "everywhere" — every call site that actually changes account state
  // ALREADY calls __kryexReloadAccount right after (signout/signin/coupon/
  // refresh, see account.js), so a single window updates itself instantly.
  // What that can't cover is account state changing somewhere OUTSIDE this
  // window's own knowledge — a second Kryex window open at the same time,
  // a token the backend silently refreshed/expired on its own, anything
  // that isn't this window's own button click. Same "stale-while-
  // revalidate on refocus" pattern most apps use for exactly this (Slack,
  // VS Code, etc. all re-check auth state when a window regains focus) —
  // cheap, self-healing, and needs no new IPC/broadcast plumbing.
  window.addEventListener('focus', loadAccount);

  // Session renewal nudges: waking from sleep (main.js powerMonitor), the
  // network coming back, or the window regaining focus asks the backend to
  // check the Kryex session now (kryex_account.notify_wake renews only when
  // it's due, at most every 30 s while backing off). A Mac sleeps instead of
  // quitting, so start-up alone never renewed the 24 h license.
  let lastWake = 0;
  function wake(reason, force) {
    const now = Date.now();
    if (!force && now - lastWake < 60000) return;
    lastWake = now;
    window.__rpc('POST', '/account/wake', { reason }).catch(() => { /* backend not up yet */ });
  }
  window.addEventListener('kryex:system-resume', (e) => { wake(e.detail?.reason || 'resume', true); setTimeout(loadAccount, 4000); });
  window.addEventListener('kryex:online', () => wake('online', true));
  window.addEventListener('focus', () => wake('focus', false));
  // Belt-and-suspenders poll, same cadence as this app's other lightweight
  // background checks (e.g. usage.js) — catches the case where the window
  // stays focused for a long time while something external changed.
  setInterval(loadAccount, 60000);
})();
