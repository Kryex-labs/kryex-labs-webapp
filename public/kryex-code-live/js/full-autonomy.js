/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — "Full autonomy in Bypass mode" (Settings > Capabilities).

   Same shape/discipline as plan-confirm.js — ONE machine-wide boolean,
   living directly in localStorage — real-time, durable across restarts.

   Default OFF: even in Bypass mode, an action that would leave this
   session's sandbox (reading/writing/running something outside the
   working directory) still requires your explicit approval -- EVERY time,
   even if you typed that exact path yourself (that exemption was removed;
   the card shows which sandbox and which target). Destructive commands
   (delete / format / force-reset) also still ask in Bypass. That is the
   safe default, closing a real incident where an agent wandered the whole
   filesystem on its own with zero prompt.

   Turning this ON is a DELIBERATE, BYPASS-SCOPED, full-autonomy escape
   hatch: with it on, Bypass mode never asks before leaving the sandbox
   or before a destructive command either, exactly like every other Bypass action — the agent can read,
   write, or run whatever it decides it needs to, anywhere reachable on
   this machine, with no prompt at any point. This is a real increase in
   what the agent can do unattended, not just a UI convenience — never
   implied by Bypass mode alone, has to be turned on here specifically.

   Scope, precisely: this has NO effect on Manual/Accept-edits/Plan/Auto —
   those are unaffected regardless of this toggle's value; only Bypass
   mode ever reads it. See code_agent.py's sandbox-escape gate (_sbx_escape)
   and for_ur_refrence/agent-intelligence/SANDBOX-CONTAINMENT.md.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const LS_KEY = 'kryexFullAutonomyBypass';

  function read() {
    try { return localStorage.getItem(LS_KEY) === 'true'; } catch { return false; }
  }

  window.__kryexFullAutonomyBypass = () => read();

  /* Confirm dialog for turning this on from an approval card (see stream.js's
     "Turn on Full autonomy…" button). Resolves true only on an explicit click on
     "Turn on". SAFETY: the approval card behind this dialog has document-level
     shortcuts (Enter = Allow once, Esc = Deny). While this dialog is open we swallow
     Enter/Esc in the CAPTURE phase so they can never answer that card by accident, and
     focus starts on the SAFE button, so a stray Enter just means "Keep asking". */
  window.__kryexConfirmFullAutonomy = () => new Promise((resolve) => {
    const scrim = document.getElementById('fullauto-confirm-scrim');
    const yes = document.getElementById('fullauto-confirm-confirm');
    const no = document.getElementById('fullauto-confirm-cancel');
    if (!scrim || !yes || !no) { resolve(false); return; }
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); }
      else if (e.key === 'Enter') { e.stopPropagation(); }   // native press of the focused button only
    };
    const onScrim = (e) => { if (e.target === scrim) finish(false); };
    const onYes = () => finish(true);
    const onNo = () => finish(false);
    function finish(val) {
      scrim.classList.remove('open');
      document.removeEventListener('keydown', onKey, true);
      scrim.removeEventListener('click', onScrim);
      yes.removeEventListener('click', onYes);
      no.removeEventListener('click', onNo);
      resolve(val);
    }
    document.addEventListener('keydown', onKey, true);
    scrim.addEventListener('click', onScrim);
    yes.addEventListener('click', onYes);
    no.addEventListener('click', onNo);
    scrim.classList.add('open');
    no.focus();
  });

  window.__kryexSetFullAutonomyBypass = (on) => {
    const val = !!on;
    try { localStorage.setItem(LS_KEY, val ? 'true' : 'false'); } catch {}
    window.dispatchEvent(new CustomEvent('kryex:full-autonomy-bypass-changed', { detail: { on: val } }));
  };
})();
