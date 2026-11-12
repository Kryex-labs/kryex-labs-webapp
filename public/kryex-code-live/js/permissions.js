/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Permission mode selector (composer #mode-chip + #mode-menu).

   Replaces the old "Auto-accept edits" toggle with a proper mode picker,
   Claude-Code style. Five modes, least → most autonomy:

     manual        — ask before every action (allow once / for session / deny)
     accept_edits  — auto-approve file edits; still ask for terminal & others
     plan          — clarify, build a todo plan, then execute it step by step
     auto          — the agent decides what to run vs. ask
     bypass        — run everything without asking (amber, high-risk state)

   This file owns ONLY the selector: state, the menu, keyboard shortcuts, and
   the chip's appearance. The chosen mode is read by stream.js (via
   window.__kryexPermMode) and sent with every /code/chat request; the BACKEND
   enforces it per turn — the UI is never the only gate.

   PER-CONVERSATION, not a single shared value: the mode lives on the active
   ConvState (cv.permissionMode, see conv-store.js), never in a module-level
   variable here. Picking Bypass while looking at session A must never leak
   into session B just because B happens to become the visible one next —
   that was the previous bug (a single `current` var + localStorage as the
   live source of truth for EVERY open conversation at once). A brand-new
   conversation still starts from the user's last-used choice (localStorage,
   `loadDefaultPermModeLS()` in conv-store.js) — that part is unchanged,
   it's just a DEFAULT for new convs now, not a live shared value.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  const MODES = [
    { id: 'manual',       label: 'Manual',             ico: 'i-shield', key: '1',
      desc: 'Ask before every action — allow once, for the session, or deny.' },
    { id: 'accept_edits', label: 'Accept edits',       ico: 'i-check',  key: '2',
      desc: 'Auto-approve file edits. Still ask for terminal commands & everything else.' },
    { id: 'plan',         label: 'Plan',               ico: 'i-list',   key: '3',
      desc: 'Clarify first, build a step-by-step plan, then follow it.' },
    { id: 'auto',         label: 'Auto',               ico: 'i-spark',  key: '4',
      desc: 'The agent decides — runs safe, reversible actions and asks for risky ones.' },
    { id: 'bypass',       label: 'Bypass permissions', ico: 'i-alert',  key: '5', risk: true,
      desc: 'Run everything without asking. Full autonomy — use with care.' },
  ];
  const byId = (id) => MODES.find(m => m.id === id) || MODES[0];

  const LS_KEY = 'kryexPermMode';   // last-used DEFAULT for new convs only — see conv-store.js

  const activeConv = () => window.__kryexConvStore?.active();
  const currentMode = () => byId(activeConv()?.permissionMode || 'manual').id;

  // The single source of truth other modules read — now resolves to
  // WHICHEVER conv is actually active at call time, never a cached value.
  window.__kryexPermMode = () => currentMode();

  const chip = $('#mode-chip');
  const menu = $('#mode-menu');
  if (!chip || !menu) return;

  function syncChip() {
    const m = byId(currentMode());
    chip.dataset.mode = m.id;
    const iconEl = chip.querySelector('.mode-ico use');
    const labelEl = chip.querySelector('.mode-label');
    if (iconEl) iconEl.setAttribute('href', `#${m.ico}`);
    if (labelEl) labelEl.textContent = m.label;
    // Same premium hover-card mechanism as every other icon tooltip now
    // (data-tip, see components.css) — this used to be a bare `title`
    // attribute, the browser's own plain OS tooltip, the one thing on this
    // whole chip that never matched the app's actual design.
    chip.setAttribute('data-tip', `${m.label} — ${m.desc}`);
    chip.setAttribute('data-tip-pos', 'top');
    chip.setAttribute('data-tip-js', '1');   // required — .mode-chip's own overflow:hidden (the shimmer) clips the plain ::after outright
    // Bypass is the one mode this app already treats as a real risk state
    // everywhere else (amber icon/label, the confirm gate before entering
    // it) — its tooltip gets the same amber treatment (ui-tips.js checks
    // this exact attribute), not the plain neutral card every other mode's
    // tooltip uses.
    if (m.risk) chip.setAttribute('data-tip-warn', '1');
    else chip.removeAttribute('data-tip-warn');
  }
  // Called by stream.js's activate() right after switching the visible
  // conversation, so the chip immediately reflects THAT conv's own mode
  // instead of whatever was last picked anywhere in the app.
  window.__kryexSyncModeChip = () => { syncChip(); renderMenu(); };
  // Called by a submit_plan approval card's "Accept plan & switch to Auto"
  // button (stream.js/side-chat.js) — the SAME real entry point every other
  // mode switch in the app goes through (menu click, number-key shortcut),
  // not a bespoke path: updates the bottom-right chip, persists the choice,
  // fires kryex:perm-mode-changed, and POSTs /code/set-mode so the backend's
  // own perm_mode (not just the plan-scoped relaxation flag) actually
  // becomes Auto — same org-policy check every other switch already gets.
  window.__kryexRequestPermMode = requestMode;

  /* ── Organization policy ────────────────────────────────────────────────
     An admin can set a permission FLOOR org-wide (kryex-admin → Kryex Code),
     or lock one locally via the MDM policy file. Modes above it must not be
     selectable.

     THE BUG THIS FIXES: setMode() changed the chip, localStorage and the menu
     FIRST, then fired /code/set-mode fire-and-forget with `.catch(() => {})`.
     When the backend began refusing over-permissive modes with 403, that
     refusal was swallowed — the chip proudly read "Bypass permissions" while
     the backend was still gating every call on Manual. The policy held, but
     the UI lied about the security state, which is arguably worse than not
     enforcing it: the user believes they are unattended when they are not.

     Fixed in three places, because one is not enough:
       1. Disallowed modes render LOCKED, so the wrong choice is not offered.
       2. Clicking one explains why instead of silently doing nothing.
       3. The backend's answer is AWAITED, and a refusal reverts the UI — the
          race (policy changes between render and click) has to be covered too. */
  let POLICY = { min_permission_mode: '', source: '', allowed: null };

  async function refreshPolicy() {
    try {
      const { body } = await window.__rpc('POST', '/gateway/policy', {});
      if (body && Array.isArray(body.allowed)) {
        POLICY = body;
        renderMenu();
        // A floor can arrive AFTER the user already sat in a richer mode
        // (policy changed mid-session, or this is the first fetch since
        // startup). Bring them down rather than leaving a mode the backend
        // will refuse on the next call.
        const cv = activeConv();
        if (cv && !modeAllowed(cv.permissionMode || currentMode())) {
          applyModeLocally(POLICY.min_permission_mode || 'manual');
          notifyPolicy(`Your organization now requires ${labelOf(POLICY.min_permission_mode)} or stricter.`);
        }
      }
    } catch { /* no policy service → no restriction, same as before */ }
  }

  const modeAllowed = (id) => !POLICY.allowed || POLICY.allowed.includes(id);
  // stream.js reads this to offer "Accept plan & switch to Auto" only when Auto is really allowed.
  window.__kryexModeAllowed = (id) => modeAllowed(id);
  const labelOf = (id) => (byId(id) || {}).label || id;

  const POLICY_SOURCE_TEXT = {
    policy: "your organization's device policy",
    org:    "your organization's Kryex Code policy",
  };

  /* Transient notice. Fades out on its own — a policy explanation the user has
     to dismiss would be nagging, and one that never appears leaves them
     wondering why the click did nothing. */
  let noticeTimer = null;
  function notifyPolicy(msg) {
    let el = document.getElementById('perm-policy-notice');
    if (!el) {
      el = document.createElement('div');
      el.id = 'perm-policy-notice';
      el.className = 'perm-notice';
      document.body.appendChild(el);
    }
    el.innerHTML =
      `<svg class="ico ico-sm"><use href="#i-alert"/></svg>` +
      `<span class="perm-notice-text"></span>` +
      `<button class="perm-notice-x" type="button" aria-label="Dismiss">` +
      `<svg class="ico ico-sm"><use href="#i-close"/></svg></button>`;
    el.querySelector('.perm-notice-text').textContent = msg;

    const dismiss = () => {
      el.classList.remove('show');
      if (noticeTimer) { clearTimeout(noticeTimer); noticeTimer = null; }
    };
    el.querySelector('.perm-notice-x').addEventListener('click', dismiss);
    // Esc dismisses too — the same reflex that closes every other transient
    // surface in the app should work here.
    const onKey = (e) => {
      if (e.key === 'Escape' && el.classList.contains('show')) {
        dismiss();
        document.removeEventListener('keydown', onKey);
      }
    };
    document.removeEventListener('keydown', el._permKey || (() => {}));
    el._permKey = onKey;
    document.addEventListener('keydown', onKey);

    // Restart the animation even if a notice is already showing.
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    if (noticeTimer) clearTimeout(noticeTimer);
    noticeTimer = setTimeout(dismiss, 7000);
  }

  function applyModeLocally(id) {
    const m = byId(id);
    const cv = activeConv();
    if (!cv || !m) return null;
    cv.permissionMode = m.id;
    try { localStorage.setItem(LS_KEY, m.id); } catch {}   // new-conv default only
    window.__kryexConvStore?.rememberPermMode?.(cv.convId, m.id);   // this chat's own, across restarts
    syncChip();
    renderMenu();
    return m;
  }

  function setMode(id) {
    const m = byId(id);
    const cv = activeConv();
    if (!cv || !m) return;

    // Refuse before touching anything. Explaining the limit is the point --
    // a click that silently does nothing reads as a broken app.
    if (!modeAllowed(m.id)) {
      const who = POLICY_SOURCE_TEXT[POLICY.source] || 'your organization';
      notifyPolicy(`${m.label} isn't allowed by ${who}. ` +
                   `${labelOf(POLICY.min_permission_mode)} or stricter is required.`);
      return;
    }

    const previous = cv.permissionMode || currentMode();
    applyModeLocally(m.id);
    window.dispatchEvent(new CustomEvent('kryex:perm-mode-changed', { detail: { mode: m.id, convId: cv.convId } }));
    // Push to THIS conv's own already-running turn, if any — without this,
    // switching e.g. Manual → Bypass mid-turn only took effect on the NEXT
    // message; a turn already in flight kept gating under whatever mode it
    // started with, so an approval card already on screen just sat there.
    // Backend re-checks its gate live off this, and auto-resolves a pending
    // card if the new mode wouldn't have gated it. Scoped to cv.sessionId
    // ONLY — a mode change must affect just the conversation it was made
    // in, never every other running session at once (that was the old,
    // deliberately-global behaviour; it's exactly the leak being fixed here).
    if (cv.sessionId) {
      // AWAITED, not fire-and-forget. The backend is the authority on what
      // policy permits; if it refuses, the UI must go back rather than keep
      // displaying a mode that is not in force. Covers the race where policy
      // changed between this menu being rendered and the click.
      window.__rpc?.('POST', '/code/set-mode',
                     { session_id: cv.sessionId, permission_mode: m.id })
        .then((res) => {
          const status = res?.status ?? 200;
          if (status === 403) {
            applyModeLocally(previous);
            const detail = res?.body?.error || res?.body?.detail || '';
            notifyPolicy(detail ||
              `${m.label} isn't allowed by your organization's policy.`);
            refreshPolicy();
          }
        })
        .catch(() => { /* transport failure -- the backend still enforces */ });
    }
  }

  /* ── Bypass-permissions confirm gate ─────────────────────────────────
     Entering Bypass must never be a single silent click — same reasoning
     as any other irreversible-feeling toggle in this app. requestMode()
     is what every UI entry point (menu click, number-key shortcut) calls
     instead of setMode() directly: it detours THROUGH the confirm modal
     when the target is Bypass and the conv isn't already there, and falls
     straight through to setMode() for every other mode unchanged. A mode
     already blocked by org policy still goes straight to setMode() too —
     that refusal path (with its own notice) already exists in setMode()
     and firing the confirm modal first would just be a pointless extra
     click in front of a click that was going to be rejected anyway. */
  const bypassScrim = $('#bypass-confirm-scrim');

  function requestMode(id) {
    if (id === 'bypass' && currentMode() !== 'bypass' && modeAllowed('bypass')) {
      openBypassConfirm();
      return;
    }
    setMode(id);
  }

  function openBypassConfirm() {
    if (!bypassScrim) { setMode('bypass'); return; }   // modal markup missing — fail open to the old direct behavior rather than trap the user
    bypassScrim.classList.add('open');
    const confirmBtn = $('#bypass-confirm-confirm'), cancelBtn = $('#bypass-confirm-cancel'), learnBtn = $('#bypass-confirm-learn');
    const close = () => { bypassScrim.classList.remove('open'); cleanup(); };
    const doConfirm = () => { setMode('bypass'); close(); };
    const onLearnMore = () => { window.__kryexOpenExternal?.('https://www.kryexlabs.com/'); };
    const onKeydown = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
    const onScrimClick = (e) => { if (e.target === bypassScrim) close(); };
    function cleanup() {
      document.removeEventListener('keydown', onKeydown);
      bypassScrim.removeEventListener('click', onScrimClick);
      confirmBtn.removeEventListener('click', doConfirm);
      cancelBtn.removeEventListener('click', close);
      learnBtn?.removeEventListener('click', onLearnMore);
    }
    document.addEventListener('keydown', onKeydown);
    bypassScrim.addEventListener('click', onScrimClick);
    confirmBtn.addEventListener('click', doConfirm);
    cancelBtn.addEventListener('click', close);
    learnBtn?.addEventListener('click', onLearnMore);
  }

  function renderMenu() {
    const cur = currentMode();
    menu.innerHTML = `
      <div class="mode-menu-head">Permission mode</div>
      ${MODES.map(m => `
        <button class="mode-item${m.id === cur ? ' selected' : ''}${m.risk ? ' risk' : ''}${modeAllowed(m.id) ? '' : ' locked'}" data-id="${m.id}"${modeAllowed(m.id) ? '' : ` title="Blocked by ${POLICY_SOURCE_TEXT[POLICY.source] || 'your organization'}"`}>
          <span class="mode-item-ico"><svg class="ico ico-sm"><use href="#${m.ico}"/></svg></span>
          <span class="mode-item-body">
            <span class="mode-item-title">${m.label}</span>
            <span class="mode-item-desc">${modeAllowed(m.id) ? m.desc : 'Not permitted by your organization'}</span>
          </span>
          <svg class="ico ico-sm mode-item-check"><use href="#i-check"/></svg>
        </button>`).join('')}`;
    $$('.mode-item', menu).forEach(b => b.addEventListener('click', () => {
      requestMode(b.dataset.id);
      $$('.popover').forEach(p => p.classList.remove('open'));
    }));
  }

  // Number shortcuts 1–5 while the menu is open.
  document.addEventListener('keydown', (e) => {
    if (!menu.classList.contains('open')) return;
    const m = MODES.find(x => x.key === e.key);
    if (m) {
      e.preventDefault();
      requestMode(m.id);
      $$('.popover').forEach(p => p.classList.remove('open'));
    } else if (e.key === 'Escape') {
      $$('.popover').forEach(p => p.classList.remove('open'));
    }
  });

  renderMenu();
  syncChip();
  refreshPolicy();
  // Re-check when the window regains focus: an admin may have changed the
  // floor while the user was elsewhere, and the manifest carrying it refreshes
  // on its own schedule.
  window.addEventListener('focus', refreshPolicy);
  window.__kryexRefreshPermPolicy = refreshPolicy;
})();
