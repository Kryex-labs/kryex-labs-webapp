/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — "Never confirm plans in Bypass mode" (Settings > Capabilities).

   Same shape/discipline as tool-loading-mode.js — ONE machine-wide boolean,
   living directly in localStorage — real-time, durable across restarts.

   Default OFF: submit_plan always pauses for the user's sign-off, even in
   Bypass mode — bypass mode's existing "skip the per-action approval card"
   behavior and "skip reviewing the plan itself" are different decisions,
   and the explicit baseline expectation is that planning still needs
   confirmation in bypass. Turning this ON is the deliberate, bypass-
   scoped escape hatch for a user who wants truly zero interruption in
   that one mode specifically.

   Scope, precisely: this has NO effect on Manual/Accept-edits/Plan/Auto —
   those always confirm a proposed plan regardless of this toggle's value.
   Only Bypass mode ever reads it. See code_agent.py's submit_plan
   dispatch branch and for_ur_refrence/agent-intelligence/PLAN-MODE.md.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const LS_KEY = 'kryexSkipPlanConfirmInBypass';

  function read() {
    try { return localStorage.getItem(LS_KEY) === 'true'; } catch { return false; }
  }

  window.__kryexSkipPlanConfirmInBypass = () => read();

  window.__kryexSetSkipPlanConfirmInBypass = (on) => {
    const val = !!on;
    try { localStorage.setItem(LS_KEY, val ? 'true' : 'false'); } catch {}
    window.dispatchEvent(new CustomEvent('kryex:skip-plan-confirm-in-bypass-changed', { detail: { on: val } }));
  };
})();
