/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Agent avatar (GLOBAL toggles, Settings > Avatar).

   Three independent, machine-wide booleans — same flat localStorage
   read/modify/write pattern as cost.js's Save Cost switch (see that file's
   own comment for why this shape over a per-conversation setting): one
   real value, every reader always sees the current one, durable across
   restarts, zero extra plumbing.

     dashboard — the hanging character shown next to the window's top-right
                 controls while the "New session" dashboard is the visible
                 view. Pure decoration — no functional signal.
     live      — the small reactive character mounted into the most recent
                 turn's footer, driving real state (thinking/tool/waiting/
                 executing/retrying/done) via companion.js's onAgentEvent.
     bubbles   — the speech-bubble asides (hover greetings, the auto-shown
                 done/error message, the "still working on it" terminal
                 escalation). Only visible when `live` or `dashboard` is
                 also on, but kept as its own switch — some users want the
                 character but not the chatter, or vice versa.

   All default OFF. A fresh install shows no avatar anywhere (same state as
   picking "Off" in Settings > Avatar); a user opts in there by choosing
   Character or Ambient. A value the user has ALREADY saved is always
   honoured -- only a never-set flag falls back to this default.

   companion.js reads these three getters directly and never caches them,
   so a toggle flip is picked up by the very next mount/bubble call. It
   also listens for 'kryex:avatar-settings-changed' to react to a flip
   made WHILE something is already on screen (see that file's own
   listener for exactly what does and doesn't update instantly).
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const KEYS = {
    dashboard: 'kryexAvatarDashboard',
    live:      'kryexAvatarLive',
    bubbles:   'kryexAvatarBubbles',
  };

  function read(key) {
    try {
      const v = localStorage.getItem(KEYS[key]);
      return v === null ? false : v === '1';   // unset = default OFF
    } catch { return false; }
  }
  function write(key, on) {
    const val = !!on;
    try { localStorage.setItem(KEYS[key], val ? '1' : '0'); } catch {}
    window.dispatchEvent(new CustomEvent('kryex:avatar-settings-changed', { detail: { key, on: val } }));
    return val;
  }

  window.__kryexAvatarDashboardEnabled = () => read('dashboard');
  window.__kryexSetAvatarDashboardEnabled = (on) => write('dashboard', on);

  window.__kryexAvatarLiveEnabled = () => read('live');
  window.__kryexSetAvatarLiveEnabled = (on) => write('live', on);

  window.__kryexAvatarBubblesEnabled = () => read('bubbles');
  window.__kryexSetAvatarBubblesEnabled = (on) => write('bubbles', on);

  // style — 'character' (the animated mascot, ambient.js's own comment has
  // the full case for the alternative) or 'ambient' (the dot-field state
  // indicator, no character at all — see ambient.js). A string, not a
  // boolean, so it gets its own tiny read/write pair rather than reusing
  // the boolean helpers above. Defaults to 'character': this only changes
  // what the EXISTING "live" slot renders — nothing about current users'
  // behavior changes until they visit this page and pick Ambient
  // themselves, same opt-out-not-opt-in stance as the rest of this file.
  const STYLE_KEY = 'kryexAvatarStyle';
  function readStyle() {
    try {
      const v = localStorage.getItem(STYLE_KEY);
      return v === 'ambient' ? 'ambient' : 'character';
    } catch { return 'character'; }
  }
  window.__kryexAvatarStyle = () => readStyle();
  window.__kryexSetAvatarStyle = (style) => {
    const val = style === 'ambient' ? 'ambient' : 'character';
    try { localStorage.setItem(STYLE_KEY, val); } catch {}
    window.dispatchEvent(new CustomEvent('kryex:avatar-settings-changed', { detail: { key: 'style', style: val } }));
    return val;
  };
})();
