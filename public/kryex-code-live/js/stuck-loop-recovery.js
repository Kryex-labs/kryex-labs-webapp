/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — "Auto-recover from stuck loops" (GLOBAL toggle,
   Settings > Memory). Same shape as behavioral-rules.js.

   ON (default) — when the same underlying failure genuinely recurs 6 times
       in a row even after being told once to switch strategies (the
       error-loop governor's HARD tier — AGENT-RELIABILITY-ROADMAP.md
       Phase 2), Kryex force-compresses the stuck trajectory down to a
       clean summary and reinjects the original goal, instead of continuing
       to feed the model its own polluted history.
   OFF — disables ONLY that action, a real, visible change to your
       conversation (it summarizes away detail). The lighter soft nudge (3x
       recurring failure, no compression, no history change) keeps firing
       regardless — it's a strict improvement with nothing to opt out of.

   Real-time, machine-wide, localStorage-backed — same contract as every
   other capability toggle here.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const LS_KEY = 'kryexStuckLoopRecoveryEnabled';

  function read() {
    try {
      const v = localStorage.getItem(LS_KEY);
      return v === null ? true : v === '1';
    } catch { return true; }
  }

  window.__kryexStuckLoopRecoveryEnabled = () => read();

  window.__kryexSetStuckLoopRecoveryEnabled = (on) => {
    const val = !!on;
    try { localStorage.setItem(LS_KEY, val ? '1' : '0'); } catch {}
    window.dispatchEvent(new CustomEvent('kryex:stuck-loop-recovery-enabled-changed', { detail: { on: val } }));
  };
})();
