/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — "Show thinking" (Settings → Capabilities).
   On (default): models that share their thinking show it in the chat as
   they work — a faded, collapsible block exactly where it happened in the
   turn (stream.js). Off: the backend stops asking for it and every
   thinking block, live or reopened, is hidden. The backend owns the value
   (agent_settings.json via /code/thinking/get|set); localStorage only
   keeps the last known value so the first paint is right.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const KEY = 'kryex.showThinking';
  let on = true;
  try { on = localStorage.getItem(KEY) !== 'false'; } catch { /* storage blocked: default on */ }

  const apply = () => document.documentElement.classList.toggle('hide-thinking', !on);
  const remember = () => { try { localStorage.setItem(KEY, on ? 'true' : 'false'); } catch { /* ignore */ } };
  apply();

  window.__kryexShowThinking = () => on;
  window.__kryexSetShowThinking = async (value) => {
    on = !!value;
    apply(); remember();
    window.dispatchEvent(new CustomEvent('kryex:show-thinking', { detail: { on } }));
    try { await window.__rpc?.('POST', '/code/thinking/set', { show: on }); } catch { /* applied locally; the next save retries */ }
    return on;
  };

  (async () => {
    try {
      const r = await window.__rpc?.('POST', '/code/thinking/get', {});
      if (r?.body && typeof r.body.show === 'boolean' && r.body.show !== on) {
        on = r.body.show; apply(); remember();
        window.dispatchEvent(new CustomEvent('kryex:show-thinking', { detail: { on } }));
      }
    } catch { /* no backend (browser preview): keep the local value */ }
  })();
})();
