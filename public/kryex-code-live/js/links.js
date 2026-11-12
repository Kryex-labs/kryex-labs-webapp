/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Chat link chips (stream.js's inlineMd emits the markup via
   linkChip(); this file owns everything interactive about it).

   Behaviour:
     - Plain click on the link text → opens in the app's OWN governed
       Browser pane (new tab) — clicking a link the agent surfaced is, by
       default, "show me this without leaving Kryex."
     - Hover → two small icon-only action buttons appear beside the chip:
       agent-browser and default-browser. Each is a plain icon; its own
       native tooltip (title attribute) is what reveals the label, on
       hovering THAT icon specifically — not a wide text menu sitting over
       the chat.
     - Favicon: the glyph renders immediately; if the site's favicon.ico
       actually loads, it silently replaces the glyph — no third-party
       favicon service (see stream.js's linkChip comment for why), and no
       stacking of the two on top of each other.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const HAS_HOST = typeof window.kryex !== 'undefined';

  function openExternal(url) {
    if (HAS_HOST) window.kryex.postToHost(JSON.stringify({ command: 'openExternalUrl', url }));
    else window.open(url, '_blank', 'noopener');
  }
  // Exposed so other modules (e.g. permissions.js's bypass-confirm modal)
  // can open a real external link through the same shell.openExternal path
  // instead of a bare <a> tag, which Electron would otherwise try to
  // navigate the app window itself to.
  window.__kryexOpenExternal = openExternal;

  function openInAgent(url) {
    window.__kryexBrowserOpenInNewTab?.(url);
  }

  /* ── Favicon swap-on-load ──────────────────────────────────────────────
     linkChip() ships the <img> hidden (inline display:none) and the globe
     glyph visible. 'load' does not bubble, but it DOES reach a capturing
     listener on document — the same trick already used for 'error' below.
     Only flip once the image has genuinely finished loading successfully;
     a favicon that 404s never fires this, so the glyph is simply what's
     left — the intended fallback, not a race. */
  document.addEventListener('load', (e) => {
    const img = e.target;
    if (img.tagName !== 'IMG' || !img.classList.contains('md-link-ico')) return;
    const chip = img.closest('.md-link');
    const glyph = chip?.querySelector('.md-link-glyph');
    if (glyph) glyph.style.display = 'none';
    img.style.display = '';
  }, true);

  // A favicon request that 404s/errors must not sit there as a broken-
  // image icon — the <img> is already display:none by default (see
  // linkChip), so there's nothing to undo; this only guards against a
  // browser occasionally painting a broken-image glyph before the error
  // event lands.
  document.addEventListener('error', (e) => {
    const img = e.target;
    if (img.tagName === 'IMG' && img.classList.contains('md-link-ico')) img.style.display = 'none';
  }, true);

  /* ── Hover action pair — one shared element, positioned per-hover ──── */
  let actions = null;
  let hideTimer = 0;
  let currentUrl = '';

  function buildActions() {
    if (actions) return actions;
    actions = document.createElement('div');
    actions.className = 'md-link-actions';
    actions.innerHTML = `
      <button type="button" class="md-link-action-btn" data-choice="agent" title="Open in agent browser">
        <svg class="ico ico-xs"><use href="#i-globe"/></svg>
      </button>
      <button type="button" class="md-link-action-btn" data-choice="external" title="Open in default browser">
        <svg class="ico ico-xs"><use href="#i-external"/></svg>
      </button>`;
    actions.addEventListener('mouseenter', cancelHide);
    actions.addEventListener('mouseleave', scheduleHide);
    actions.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-choice]');
      if (!btn || !currentUrl) return;
      if (btn.dataset.choice === 'agent') openInAgent(currentUrl);
      else openExternal(currentUrl);
      hideActions();
    });
    document.body.appendChild(actions);
    return actions;
  }

  function positionActions(anchor) {
    const r = anchor.getBoundingClientRect();
    const el = buildActions();
    el.style.display = 'flex';
    // Directly below the link, left-aligned to it — reads as "attached to
    // this link," not a detached side menu. Flips above when there's no
    // room below (last line of a long message, near the composer), and
    // clamps horizontally so it never runs off either edge.
    const margin = 6;
    let left = r.left;
    let top = r.bottom + margin;
    const maxLeft = window.innerWidth - el.offsetWidth - 8;
    const maxTop = window.innerHeight - el.offsetHeight - 8;
    if (top > maxTop) top = r.top - el.offsetHeight - margin;   // no room below — sit above instead
    left = Math.min(Math.max(8, left), Math.max(8, maxLeft));
    top = Math.max(8, top);
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  }

  function showActions(anchor, url) {
    cancelHide();
    currentUrl = url;
    positionActions(anchor);
  }

  function scheduleHide() {
    cancelHide();
    // Small grace window so a mouse path from the link to the buttons (a
    // few pixels of gap) doesn't dismiss them mid-travel.
    hideTimer = setTimeout(hideActions, 220);
  }

  function cancelHide() {
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = 0; }
  }

  function hideActions() {
    cancelHide();
    if (actions) actions.style.display = 'none';
    currentUrl = '';
  }

  document.addEventListener('mouseover', (e) => {
    const a = e.target.closest('.md-link');
    if (!a) return;
    showActions(a, a.dataset.url || '');
  });
  document.addEventListener('mouseout', (e) => {
    if (!e.target.closest('.md-link')) return;
    scheduleHide();
  });
  document.addEventListener('scroll', hideActions, true);

  document.addEventListener('click', (e) => {
    const a = e.target.closest('.md-link');
    if (!a) return;
    e.preventDefault();
    hideActions();
    openInAgent(a.dataset.url || '');
  });
})();
