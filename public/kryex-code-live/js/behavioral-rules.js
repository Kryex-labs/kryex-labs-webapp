/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — "Remember corrections for this repo" (GLOBAL toggle,
   Settings > Capabilities). Same shape as design-capability.js.

   ON (default) — a denial WITH real feedback on a gated tool call (edit_file,
       run_command, submit_plan, etc.) becomes a durable, REPO-scoped rule —
       stored on disk (%APPDATA%\Kryex\behavioral_rules.json, keyed by repo
       path) and re-injected into the system prompt for every future turn
       against that same repo, in every session. See code_agent.py's
       _record_behavioral_rule / _behavioral_rules_prompt and
       AGENT-RELIABILITY-ROADMAP.md's Phase 5.
   OFF — stops BOTH halves, not just one: no new correction gets recorded,
       AND nothing already stored gets injected into the prompt anymore.
       Existing entries on disk are left untouched (turning this back ON
       later picks them back up) — this is a pause, not a delete.

   Real-time, machine-wide, localStorage-backed — same contract as every
   other capability toggle here (design-capability.js, doc_extract.js,
   plan-confirm.js).
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const LS_KEY = 'kryexBehavioralRulesEnabled';

  function read() {
    try {
      const v = localStorage.getItem(LS_KEY);
      return v === null ? true : v === '1';
    } catch { return true; }
  }

  window.__kryexBehavioralRulesEnabled = () => read();

  window.__kryexSetBehavioralRulesEnabled = (on) => {
    const val = !!on;
    try { localStorage.setItem(LS_KEY, val ? '1' : '0'); } catch {}
    window.dispatchEvent(new CustomEvent('kryex:behavioral-rules-enabled-changed', { detail: { on: val } }));
  };
})();
