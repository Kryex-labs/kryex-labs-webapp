/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Global failure toast (window.__kryexToast).

   Real, live-reported gap: things were already failing (a background
   webview couldn't load, a session's history couldn't be fetched) and
   getting logged to the terminal/console only — never surfaced anywhere a
   real user, running the packaged app with no terminal open, would ever
   see. The .toast CSS class already existed in this file's styles but had
   no JS behind it at all; this is the first thing that actually calls it.

   window.__kryexToast(message, { level, duration }) — level defaults to
   'warn' (the orange variant; this is overwhelmingly what this gets used
   for — a real failure worth flagging), duration defaults to 8000ms.
   Auto-dismisses, or closable immediately via its own × button. Multiple
   toasts stack rather than replace each other, so a second unrelated
   failure never silently swallows the first one's message.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  function stackEl() {
    let el = document.getElementById('toast-stack');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast-stack';
      el.className = 'toast-stack';
      document.body.appendChild(el);
    }
    return el;
  }
  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // Returns a dismiss() function, in case a caller wants to close its own
  // toast early (e.g. the thing it warned about just resolved itself).
  window.__kryexToast = function (message, opts = {}) {
    const level = opts.level || 'warn';
    const duration = Number.isFinite(opts.duration) ? opts.duration : 8000;
    const el = document.createElement('div');
    el.className = `toast${level === 'warn' ? ' toast-warn' : ''}`;
    el.innerHTML = `
      <svg class="ico ico-sm toast-icon"><use href="#${/^i-[a-z-]+$/.test(opts.icon || '') ? opts.icon : 'i-alert'}"/></svg>
      <div class="toast-body">${escapeHtml(message)}</div>
      <button class="toast-close" type="button" aria-label="Dismiss"><svg class="ico ico-xs"><use href="#i-x"/></svg></button>`;
    stackEl().appendChild(el);

    let dismissed = false;
    let timer = null;
    function dismiss() {
      if (dismissed) return;
      dismissed = true;
      if (timer) clearTimeout(timer);
      el.classList.add('leaving');
      setTimeout(() => el.remove(), 240);   // matches the toast-fade-out animation length
    }
    el.querySelector('.toast-close')?.addEventListener('click', dismiss);
    // opts.onClick: the toast's text becomes a link to whatever it is about (e.g. a reply on My reports).
    if (typeof opts.onClick === 'function') {
      const body = el.querySelector('.toast-body');
      body.classList.add('toast-link'); body.setAttribute('role', 'button'); body.tabIndex = 0;
      const go = () => { dismiss(); try { opts.onClick(); } catch { /* the caller's problem, never the toast's */ } };
      body.addEventListener('click', go);
      body.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    }
    if (duration > 0) timer = setTimeout(dismiss, duration);
    return dismiss;
  };
})();
