/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Save Cost (GLOBAL toggle, Settings > Capabilities).

   A single machine-wide boolean, not per-conversation — this used to be a
   composer chip mirroring permission mode's per-conv pattern, but that's
   the wrong shape for a "how should the agent behave everywhere" workspace
   preference: the user wants ONE switch in Settings, not a per-session
   choice they'd have to remember to flip in every new chat. Lives directly
   in localStorage (the same flat read/modify/write pattern models.js and
   sessions.js already use for their own settings — see conv-store.js's
   history for why the earlier per-conv version was reverted), so it's
   real-time and durable across restarts with no extra plumbing: every
   reader always sees the CURRENT value because there's only one value.

   Pure efficiency knob, never a correctness one — see code_agent.py's
   _save_cost_prompt. Off by default; existing behavior is completely
   unchanged unless a user opts in from Settings.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const LS_KEY = 'kryexSaveCost';

  function read() {
    try { return localStorage.getItem(LS_KEY) === '1'; } catch { return false; }
  }

  // The single source of truth every reader (stream.js's /code/chat payload
  // builder, capabilities.js's switch) resolves against — always the live
  // on-disk value, never a stale cached copy.
  window.__kryexSaveCost = () => read();

  // The only writer. Fires a DOM event so any UI showing this state (right
  // now just the Capabilities switch, but this keeps the door open for
  // e.g. a status indicator elsewhere) can react without polling.
  window.__kryexSetSaveCost = (on) => {
    const val = !!on;
    try { localStorage.setItem(LS_KEY, val ? '1' : '0'); } catch {}
    window.dispatchEvent(new CustomEvent('kryex:save-cost-changed', { detail: { on: val } }));
  };
})();
