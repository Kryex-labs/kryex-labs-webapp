/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Interface hints (GLOBAL toggle, Settings > Capabilities).

   One flag gating every data-tip hover card app-wide (see components.css'
   own [data-tip] rules) — the composer's Attach button, the context/
   permission-mode chips, the titlebar's icon row, the dock menu's items.
   Same flat localStorage read/modify/write shape as avatar-settings.js's
   three switches (see that file's own comment for why this shape over a
   per-conversation setting): one real value, every reader always sees the
   current one, durable across restarts.

   Applied via html[data-tips-off] rather than a class, and applied
   IMMEDIATELY at load (the call at the bottom of this file, not just on
   toggle) — the CSS gate has to already be in its correct state before
   the user's very first hover, or turning this off would still show one
   last tooltip on whatever they happen to hover next before this file
   got a chance to react.

   Default ON — this is an opt-out, not an opt-in; existing behavior is
   unchanged until a user visits Settings > Capabilities. */
(() => {
  const KEY = 'kryexUiTipsEnabled';

  function read() {
    try {
      const v = localStorage.getItem(KEY);
      return v === null ? true : v === '1';   // unset = default ON
    } catch { return true; }
  }

  function applyDom(on) {
    document.documentElement.toggleAttribute('data-tips-off', !on);
  }

  function write(on) {
    const val = !!on;
    try { localStorage.setItem(KEY, val ? '1' : '0'); } catch {}
    applyDom(val);
    window.dispatchEvent(new CustomEvent('kryex:ui-tips-changed', { detail: { on: val } }));
    return val;
  }

  window.__kryexUiTipsEnabled = () => read();
  window.__kryexSetUiTipsEnabled = (on) => write(on);

  applyDom(read());
})();
