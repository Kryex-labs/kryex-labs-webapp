/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — First-run workspace onboarding.

   Asked ONCE ever, remembered forever (main.js's onboarding.json — see
   that file's own comment). Two REAL choices, not two labels for the same
   behavior: "No workspace" and the old shared kryex_local_session folder
   collapsed into the exact same per-conversation-sandbox behavior once
   cross-conversation isolation shipped, so offering both as if they were
   different options would just be confusing later. The actual fork is
   "start with no project" vs. "start with a real project folder" —
   "Change directory" stays available afterward either way; this only
   decides the STARTING state, once.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const HAS_HOST = typeof window.kryex !== 'undefined';
  if (!HAS_HOST) return;
  // Old preload from before this feature existed (a running app not yet
  // fully quit+relaunched) simply won't have window.kryex.onboarding —
  // skip silently rather than throw; the next real relaunch picks it up.
  if (!window.kryex.onboarding) return;

  (async () => {
    let decision;
    try { decision = await window.kryex.onboarding.get(); } catch { decision = {}; }
    if (decision?.workspaceChoiceMade) return;

    const scrim = document.getElementById('onboarding-workspace-scrim');
    if (!scrim) return;
    scrim.classList.add('open');

    async function decide(choice) {
      try { await window.kryex.onboarding.set({ workspaceChoiceMade: true, workspaceChoice: choice }); }
      catch (e) { window.kryex.log?.('warn', `[onboarding] failed to persist choice — ${e.message}`); }
      scrim.classList.remove('open');
    }

    // A way out for people who don't want to choose yet: close (X, "Decide later" or Esc) starts without a
    // project for now -- the same starting state as "Continue without a project" -- but nothing is saved, so the
    // question comes back on the next launch.
    function later() {
      scrim.classList.remove('open');
      document.removeEventListener('keydown', onKey, true);
    }
    function onKey(e) {
      if (e.key === 'Escape' && scrim.classList.contains('open')) { e.stopPropagation(); later(); }
    }
    document.addEventListener('keydown', onKey, true);
    document.getElementById('onboarding-close')?.addEventListener('click', later);
    document.getElementById('onboarding-later')?.addEventListener('click', later);
    document.getElementById('onboarding-opt-none')?.addEventListener('click', () => { later(); decide('none'); });
    document.getElementById('onboarding-opt-pick')?.addEventListener('click', async () => {
      // workspace.pick() already gracefully falls back to the CURRENT
      // workspace (the default sandbox, at this point in a fresh install)
      // if the user cancels the native dialog — nothing extra to special-
      // case here, that fallback genuinely IS "continue without a
      // project" for this turn, exactly as it should be. Reuses
      // workspace.js's own switchTo (badge + session-list refresh) rather
      // than duplicating that logic here.
      await window.__kryexWorkspaceSwitchTo?.(window.kryex.workspace.pick());
      later();
      await decide('pick');
    });
  })();
})();
