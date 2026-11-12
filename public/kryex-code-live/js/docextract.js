/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Document extraction mode (GLOBAL toggle, Settings > Capabilities).

   Same shape and same reasoning as cost.js's Save Cost toggle: ONE
   machine-wide boolean, not per-conversation, living directly in
   localStorage — real-time (every reader always sees the current value,
   no restart, no server round trip) and durable across restarts with no
   extra plumbing.

   ON  (default) — an attached PDF/DOCX/XLSX/PPTX is converted to clean
       Markdown text locally (MarkItDown, fully offline) before it reaches
       any model. Cheap: real text at roughly the token cost of the
       document's actual content, works with every model regardless of
       whether that model has any native document support.
   OFF — the file is sent to the model AS-IS, using that provider's own
       native document understanding where it has one (today: Anthropic,
       Gemini). Costs more tokens where it works at all, and simply does
       not work for a provider/model with no native document support —
       code_agent.py surfaces that plainly rather than pretending it read
       the file.

   Per-turn transmission mirrors save_cost exactly — see stream.js's
   /code/chat payload builder (`doc_extract_mode`) and code_agent.py's
   handle_chat (payload.get('doc_extract_mode')).
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const LS_KEY = 'kryexDocExtractMode';   // 'markitdown' | 'direct'
  const DEFAULT_MODE = 'markitdown';

  function read() {
    try {
      const v = localStorage.getItem(LS_KEY);
      return v === 'direct' ? 'direct' : DEFAULT_MODE;
    } catch { return DEFAULT_MODE; }
  }

  // Single source of truth every reader resolves against — same discipline
  // as __kryexSaveCost: always the live on-disk value, never a stale copy.
  window.__kryexDocExtractMode = () => read();

  window.__kryexSetDocExtractMode = (mode) => {
    const val = mode === 'direct' ? 'direct' : 'markitdown';
    try { localStorage.setItem(LS_KEY, val); } catch {}
    window.dispatchEvent(new CustomEvent('kryex:doc-extract-mode-changed', { detail: { mode: val } }));
  };
})();
