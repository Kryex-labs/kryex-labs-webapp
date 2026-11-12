/* Kryex Code — pane headers that fit any width (like Claude Code's dock).

   A dock pane can be narrow: two columns, a small window, a pane stacked under another. Its header used to keep
   every button in one row, so the right end — often the × — was cut off and labelled buttons ran into each other.
   Now each header (and the Browser's toolbar row) is measured whenever its size or contents change; if it doesn't
   fit, action buttons move, right-most first, into a "⋯" menu until it does. The title (which ellipsizes), tabs,
   the URL bar and the × always stay. Menu items press the original buttons, so no feature needs wiring twice, and
   their labels come from the buttons' own titles (already translated by i18n.js). */
(() => {
  'use strict';
  const CONTAINERS = '.pane > .pane-head, .browser-nav';
  // Never moved into the menu: closing the pane, the overflow button itself, menus that are already menus, tabs, the
  // URL bar, pickers, titles and spacers.
  // Collapsed before anything else: nice-to-have navigation (artifact version arrows) goes before actions like Share.
  const FIRST = '.art-ver, [data-ovf-first]';
  const KEEP = '[data-close-pane], .kx-ovf-btn, #br-menu-btn, .browser-tabstrip, .url-bar, select, .pane-title, .spacer, .art-status';
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const state = new WeakMap();   // container -> { btn, items }

  // Buttons (and button groups such as the artifact version arrows) that the app currently shows. Called right after
  // every earlier collapse was undone, so "shown" means shown by the app itself.
  function collapsibles(c) {
    return [...c.children].filter((el) => !el.matches(KEEP) && el.matches('button, .art-ver') && !el.hidden && getComputedStyle(el).display !== 'none');
  }
  function ensureBtn(c) {
    let st = state.get(c);
    if (st) return st;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-icon btn-sm kx-ovf-btn';
    btn.title = 'More'; btn.setAttribute('aria-label', 'More'); btn.setAttribute('aria-haspopup', 'menu');
    btn.innerHTML = '<svg class="ico ico-sm"><use href="#i-more-horiz"/></svg>';
    btn.hidden = true;
    const close = c.querySelector(':scope > [data-close-pane]');
    c.insertBefore(btn, close || null);
    btn.addEventListener('click', (e) => { e.stopPropagation(); toggleMenu(c); });
    st = { btn, hiddenItems: [] };
    state.set(c, st);
    return st;
  }
  const overflows = (c) => c.scrollWidth > c.clientWidth + 1;
  let fitting = false;
  function fit(c) {
    if (!c.isConnected || !c.offsetParent) return;          // pane closed: nothing to measure
    fitting = true;
    try {
      const st = ensureBtn(c);
      c.querySelectorAll(':scope > .kx-ovf-hidden').forEach((el) => el.classList.remove('kx-ovf-hidden'));
      st.btn.hidden = true;
      st.hiddenItems = [];
      if (!overflows(c)) return;
      st.btn.hidden = false;
      const items = collapsibles(c).filter((el) => el !== st.btn);
      // Collapse order: low-priority groups first, then right-most first.
      const order = [...items.filter((el) => el.matches(FIRST)), ...items.filter((el) => !el.matches(FIRST)).reverse()];
      for (const el of order) {
        if (!overflows(c)) break;
        el.classList.add('kx-ovf-hidden');
        st.hiddenItems.push(el);
      }
      st.hiddenItems.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));   // menu in header order
      if (!st.hiddenItems.length) st.btn.hidden = true;
    } finally { fitting = false; }
  }

  /* ── The ⋯ menu ── */
  let menu = null, menuFor = null;
  function closeMenu() { menu?.remove(); menu = null; menuFor = null; }
  function entriesOf(el) {
    // A group (e.g. the artifact version arrows) contributes one entry per button inside it.
    const btns = el.matches('button') ? [el] : [...el.querySelectorAll('button')];
    return btns.map((b) => ({
      b,
      // A labelled button keeps its visible label ("Share", "Edit"); an icon-only one uses its tooltip.
      label: ((b.textContent || '').trim() || b.getAttribute('title') || b.getAttribute('aria-label') || '').split(';')[0].replace(/\s*\(.*?\)\s*$/, '').trim(),   // "Full screen; hover for layout" → "Full screen"
      icon: b.querySelector('svg')?.outerHTML || '',
      disabled: b.disabled,
      active: b.classList.contains('active') || b.classList.contains('active-max') || b.getAttribute('aria-pressed') === 'true',
    })).filter((x) => x.label);
  }
  function toggleMenu(c) {
    if (menu && menuFor === c) { closeMenu(); return; }
    closeMenu();
    const st = state.get(c); if (!st) return;
    const entries = st.hiddenItems.flatMap(entriesOf);
    if (!entries.length) return;
    document.querySelectorAll('.popover.open').forEach((p) => { if (!p.classList.contains('kx-ovf-menu')) p.classList.remove('open'); });
    menu = document.createElement('div');
    menu.className = 'popover kx-ovf-menu open';
    menu.setAttribute('role', 'menu');
    menu.innerHTML = entries.map((x, i) => `<button type="button" class="pop-item${x.active ? ' selected' : ''}" role="menuitem" data-i="${i}" ${x.disabled ? 'disabled' : ''}>${x.icon}<span>${esc(x.label)}</span></button>`).join('');
    document.body.appendChild(menu);
    menuFor = c;
    const place = window.__kryexAnchorPopover;
    if (place) place(st.btn, menu, { align: 'right', preferBelow: true, gap: 4 });
    menu.addEventListener('click', (e) => {
      const it = e.target.closest('[data-i]'); if (!it || it.disabled) return;
      const x = entries[+it.dataset.i];
      closeMenu();
      x.b.click();
    });
    menu.querySelector('.pop-item:not([disabled])')?.focus();
  }
  document.addEventListener('mousedown', (e) => { if (menu && !e.target.closest('.kx-ovf-menu') && !e.target.closest('.kx-ovf-btn')) closeMenu(); });
  document.addEventListener('keydown', (e) => { if (menu && e.key === 'Escape') { e.stopPropagation(); closeMenu(); } }, true);
  window.addEventListener('resize', closeMenu);

  /* ── Watching ── */
  const pending = new Set();
  let raf = 0;
  const schedule = (c) => { pending.add(c); if (!raf) raf = requestAnimationFrame(() => { raf = 0; const list = [...pending]; pending.clear(); list.forEach(fit); }); };
  const ro = new ResizeObserver((entries) => entries.forEach((e) => schedule(e.target)));
  const mo = new MutationObserver((muts) => {
    if (fitting) return;
    const hit = new Set();
    for (const m of muts) { const c = m.target.closest?.(CONTAINERS) || m.target.parentElement?.closest?.(CONTAINERS); if (c) hit.add(c); }
    hit.forEach(schedule);
  });
  function watch(c) {
    if (c.__kxOvf) return; c.__kxOvf = true;
    ensureBtn(c);
    ro.observe(c);
    mo.observe(c, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'disabled'] });
    schedule(c);
  }
  function scan() { document.querySelectorAll(CONTAINERS).forEach(watch); }
  scan();
  window.addEventListener('kryex:pane-toggled', () => { scan(); document.querySelectorAll(CONTAINERS).forEach(schedule); });
  window.addEventListener('kryex:locale-changed', () => document.querySelectorAll(CONTAINERS).forEach(schedule));
  window.__kryexPaneOverflow = { fit, scan, refit: () => document.querySelectorAll(CONTAINERS).forEach(fit) };
})();
