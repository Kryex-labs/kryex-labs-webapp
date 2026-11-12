/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Tool Loading (GLOBAL 3-way choice, Settings > Capabilities).

   Same shape/discipline as design-capability.js — ONE machine-wide value,
   not per-conversation, living directly in localStorage — real-time,
   durable across restarts, no extra plumbing.

   'always'    (default) — every tool declared every turn, exactly the
       behavior this app had before this feature existed. Zero change
       for anyone who never touches this setting.
   'on_demand' — a small set of infrequently-used tools (ask_questions,
       delegate_task, background-job tools) are hidden until the agent
       calls search_tools(query) to discover them — same pattern this
       very app's own AI assistant tooling uses for its own deferred
       tools. Fewer tokens declared per turn; costs one extra round-trip
       the first time a hidden tool is actually needed.
   'auto'      — resolved server-side using the ACTIVE MODEL's real
       context window (not a guess): small/uncalibrated models get
       'on_demand' (where the savings matter), large-context models get
       'always' (where a discovery round-trip isn't worth it). See
       code_agent.py's _resolve_tool_loading_mode.

   See for_ur_refrence (this feature's design discussion) for the full
   Phase 1 scope and why the browser tools, web_research, and
   render_design are deliberately NOT included yet (Phase 2, after their
   own refusal-nudge logic is taught to trigger discovery).
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const LS_KEY = 'kryexToolLoadingMode';
  const VALID = new Set(['auto', 'on_demand', 'always']);

  function read() {
    try {
      const v = localStorage.getItem(LS_KEY);
      return VALID.has(v) ? v : 'always';
    } catch { return 'always'; }
  }

  window.__kryexToolLoadingMode = () => read();

  window.__kryexSetToolLoadingMode = (mode) => {
    const val = VALID.has(mode) ? mode : 'always';
    try { localStorage.setItem(LS_KEY, val); } catch {}
    window.dispatchEvent(new CustomEvent('kryex:tool-loading-mode-changed', { detail: { mode: val } }));
  };
})();
