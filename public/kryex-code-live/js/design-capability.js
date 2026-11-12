/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Design & Diagrams (GLOBAL toggle, Settings > Capabilities).

   Same shape and same reasoning as cost.js's Save Cost toggle and
   doc_extract.js's Document text extraction toggle: ONE machine-wide
   boolean, not per-conversation, living directly in localStorage —
   real-time (every reader always sees the current value, no restart, no
   server round trip) and durable across restarts with no extra plumbing.

   ON (default) — render_design (inline SVG mockups/diagrams) is offered to
       the model as normal.
   OFF — render_design is REMOVED from the tool list the model is even
       offered, for every turn, not just discouraged — see code_agent.py's
       _run_agent (design_enabled param) and _effective_tool_defs. Offering
       fewer tools is strictly safer than offering-then-hoping the model
       declines.

   This is a SEPARATE fix from render_design's own tool-description
   rewrite (see TOOL_DEFS in code_agent.py) — that fix stops the model
   reaching for a diagram when a plain markdown table was asked for, which
   matters regardless of whether this capability is on. This toggle is for
   someone who never wants the tool available at all, for any request.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const LS_KEY = 'kryexDesignEnabled';

  function read() {
    try {
      const v = localStorage.getItem(LS_KEY);
      return v === null ? true : v === '1';
    } catch { return true; }
  }

  window.__kryexDesignEnabled = () => read();

  window.__kryexSetDesignEnabled = (on) => {
    const val = !!on;
    try { localStorage.setItem(LS_KEY, val ? '1' : '0'); } catch {}
    window.dispatchEvent(new CustomEvent('kryex:design-enabled-changed', { detail: { on: val } }));
  };
})();
