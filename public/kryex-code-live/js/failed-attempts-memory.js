/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — "Remember failed attempts across sessions" (GLOBAL toggle,
   Settings > Memory). Same shape as behavioral-rules.js, deliberately its
   OWN toggle rather than reusing that one — this is memory the AGENT
   records automatically from its own repeated failures, not something the
   user said, and bundling it under the corrections switch would misrepresent
   what that switch controls.

   ON (default) — when the error-loop governor's hard tier fires (the same
       error genuinely recurring 6x in a row, not a one-off guess — see
       AGENT-RELIABILITY-ROADMAP.md Phase 2/5), that failure is recorded as a
       durable, REPO-scoped entry (%APPDATA%\Kryex\failed_attempts.json) and
       re-injected into the system prompt for every future turn against that
       repo, in every session — so a brand-new session doesn't blindly
       repeat an approach already proven not to work.
   OFF — stops BOTH halves: no new failed attempt gets recorded, AND
       anything already stored stops being injected. Nothing already stored
       is deleted — turning this back ON later picks it back up.

   Real-time, machine-wide, localStorage-backed — same contract as every
   other capability toggle here.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const LS_KEY = 'kryexFailedAttemptsEnabled';

  function read() {
    try {
      const v = localStorage.getItem(LS_KEY);
      return v === null ? true : v === '1';
    } catch { return true; }
  }

  window.__kryexFailedAttemptsEnabled = () => read();

  window.__kryexSetFailedAttemptsEnabled = (on) => {
    const val = !!on;
    try { localStorage.setItem(LS_KEY, val ? '1' : '0'); } catch {}
    window.dispatchEvent(new CustomEvent('kryex:failed-attempts-enabled-changed', { detail: { on: val } }));
  };
})();
