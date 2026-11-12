/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — one dropdown for the whole app.

   Every native <select> is upgraded automatically (including ones rendered
   later — a MutationObserver watches the document): the browser's own
   list (which looks like 1990) is replaced by a trigger button and a
   floating list in the app's popover style. Nothing that uses a <select>
   has to change:
     • the real <select> stays in the DOM (hidden) and is the source of truth;
     • picking an option sets select.value and fires 'input' + 'change' on it;
     • code that sets select.value / selectedIndex, adds options, or toggles
       disabled is reflected on the trigger.
   Keyboard: Enter / Space / ↓ open; ↑ ↓ Home End move; Enter picks; Esc
   closes; typing jumps to an option. ARIA: button + listbox + options.
   Opt out with <select data-native> (and <select multiple> / size > 1 are
   left as they are).
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const DONE = '__kxSelect';
  const valueDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  const indexDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'selectedIndex');
  let openState = null;              // { sel, panel, items, hi }
  let uid = 0;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CHEVRON = '<svg class="kxs-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const CHECK = '<svg class="kxs-check" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function eligible(sel) {
    return sel instanceof HTMLSelectElement && !sel[DONE] && !sel.multiple && !(sel.size > 1)
      && !sel.hasAttribute('data-native') && sel.isConnected;
  }

  function labelOf(sel) {
    const o = sel.options[sel.selectedIndex];
    return o ? (o.label || o.textContent || '') : '';
  }

  function isPlaceholder(sel) {
    const o = sel.options[sel.selectedIndex];
    return !o || o.value === '';
  }

  function refresh(sel) {
    const st = sel[DONE];
    if (!st) return;
    st.text.textContent = labelOf(sel) || ' ';
    st.btn.classList.toggle('kxs-placeholder', isPlaceholder(sel));
    st.btn.disabled = sel.disabled;
    st.btn.hidden = sel.hidden;   // a select the app hides (e.g. a one-item picker) hides its trigger too
    st.btn.title = sel.title || '';
    if (openState && openState.sel === sel) renderItems();
  }

  function upgrade(sel) {
    if (!eligible(sel)) return;
    const id = `kxs-${++uid}`;
    const btn = document.createElement('button');
    btn.type = 'button';
    // Same classes as the select, so each page's own sizing/look for it applies.
    btn.className = `kxs-trigger ${sel.className || ''}`.trim();
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', `${id}-list`);
    btn.innerHTML = `<span class="kxs-text"></span>${CHEVRON}`;
    // Carry the select's inline sizing over to the trigger.
    if (sel.style.width) btn.style.width = sel.style.width;
    if (sel.style.minWidth) btn.style.minWidth = sel.style.minWidth;
    if (sel.style.maxWidth) btn.style.maxWidth = sel.style.maxWidth;
    // The <label for="..."> still names it: point aria-labelledby at labels for the select.
    if (sel.id) {
      const lab = document.querySelector(`label[for="${CSS.escape(sel.id)}"]`);
      if (lab) { if (!lab.id) lab.id = `${id}-label`; btn.setAttribute('aria-labelledby', `${lab.id} ${id}-btn`); }
      lab?.addEventListener('click', (e) => { e.preventDefault(); btn.focus(); });
    }
    if (sel.getAttribute('aria-label')) btn.setAttribute('aria-label', sel.getAttribute('aria-label'));
    btn.id = `${id}-btn`;
    sel[DONE] = { btn, text: btn.querySelector('.kxs-text'), id };
    sel.classList.add('kxs-native');
    sel.tabIndex = -1;
    sel.setAttribute('aria-hidden', 'true');
    sel.insertAdjacentElement('afterend', btn);

    // Programmatic changes (select.value = x / selectedIndex = n) update the trigger.
    Object.defineProperty(sel, 'value', {
      configurable: true,
      get() { return valueDesc.get.call(this); },
      set(v) { valueDesc.set.call(this, v); refresh(this); },
    });
    Object.defineProperty(sel, 'selectedIndex', {
      configurable: true,
      get() { return indexDesc.get.call(this); },
      set(v) { indexDesc.set.call(this, v); refresh(this); },
    });
    sel.addEventListener('change', () => refresh(sel));
    new MutationObserver(() => refresh(sel)).observe(sel, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'title', 'selected', 'hidden'] });

    btn.addEventListener('click', () => (openState && openState.sel === sel ? close(true) : open(sel)));
    btn.addEventListener('keydown', (e) => {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key) && !(openState && openState.sel === sel)) {
        e.preventDefault(); open(sel);
      }
    });
    refresh(sel);
  }

  function options(sel) {
    return [...sel.options].map((o, i) => ({ i, value: o.value, label: o.label || o.textContent || '', disabled: o.disabled || (o.parentElement?.tagName === 'OPTGROUP' && o.parentElement.disabled), group: o.parentElement?.tagName === 'OPTGROUP' ? o.parentElement.label : '' }));
  }

  function renderItems() {
    const { sel, panel } = openState;
    const opts = options(sel);
    const cur = sel.selectedIndex;
    let lastGroup = '';
    panel.innerHTML = opts.map((o) => {
      const head = o.group && o.group !== lastGroup ? `<div class="kxs-group">${esc(o.group)}</div>` : '';
      lastGroup = o.group;
      const isSel = o.i === cur;
      return `${head}<div class="kxs-opt${isSel ? ' selected' : ''}${o.disabled ? ' disabled' : ''}${o.i === openState.hi ? ' focused' : ''}${o.value === '' ? ' kxs-opt-empty' : ''}"
        role="option" id="${sel[DONE].id}-o${o.i}" data-i="${o.i}" aria-selected="${isSel}" ${o.disabled ? 'aria-disabled="true"' : ''}>
        <span class="kxs-opt-text">${esc(o.label) || '&nbsp;'}</span>${isSel ? CHECK : ''}</div>`;
    }).join('');
    openState.items = opts;
    sel[DONE].btn.setAttribute('aria-activedescendant', openState.hi >= 0 ? `${sel[DONE].id}-o${openState.hi}` : '');
    panel.querySelector('.kxs-opt.focused')?.scrollIntoView({ block: 'nearest' });
  }

  function position() {
    if (!openState) return;
    const { sel, panel } = openState;
    const r = sel[DONE].btn.getBoundingClientRect();
    panel.style.minWidth = `${Math.max(r.width, 180)}px`;
    panel.style.maxHeight = '';
    const ph = Math.min(panel.scrollHeight, 320);
    const below = window.innerHeight - r.bottom - 8;
    const above = r.top - 8;
    const up = below < ph && above > below;
    const room = Math.max(120, (up ? above : below) - 6);
    panel.style.maxHeight = `${Math.min(320, room)}px`;
    const h = Math.min(ph, room);
    panel.style.top = `${up ? r.top - h - 6 : r.bottom + 6}px`;
    const w = panel.offsetWidth;
    panel.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - w - 8))}px`;
    panel.classList.toggle('kxs-up', up);
  }

  function open(sel) {
    if (sel.disabled) return;
    close(false);
    const panel = document.createElement('div');
    panel.className = 'kxs-panel';
    panel.id = `${sel[DONE].id}-list`;
    panel.setAttribute('role', 'listbox');
    const lb = sel[DONE].btn.getAttribute('aria-labelledby');
    if (lb) panel.setAttribute('aria-labelledby', lb);
    document.body.appendChild(panel);
    openState = { sel, panel, items: [], hi: sel.selectedIndex, typed: '', typedAt: 0 };
    renderItems();
    position();
    sel[DONE].btn.setAttribute('aria-expanded', 'true');
    sel[DONE].btn.classList.add('open');
    panel.addEventListener('mousedown', (e) => e.preventDefault());       // keep focus on the trigger
    panel.addEventListener('click', (e) => {
      const el = e.target.closest('.kxs-opt');
      if (!el || el.classList.contains('disabled')) return;
      pick(Number(el.dataset.i));
    });
    panel.addEventListener('mousemove', (e) => {
      const el = e.target.closest('.kxs-opt');
      if (!el || el.classList.contains('disabled')) return;
      const i = Number(el.dataset.i);
      if (i !== openState.hi) { openState.hi = i; panel.querySelectorAll('.kxs-opt.focused').forEach(x => x.classList.remove('focused')); el.classList.add('focused'); }
    });
  }

  function close(focusBack) {
    if (!openState) return;
    const { sel, panel } = openState;
    panel.remove();
    sel[DONE].btn.setAttribute('aria-expanded', 'false');
    sel[DONE].btn.removeAttribute('aria-activedescendant');
    sel[DONE].btn.classList.remove('open');
    openState = null;
    if (focusBack) sel[DONE].btn.focus();
  }

  function pick(i) {
    const { sel } = openState;
    const changed = sel.selectedIndex !== i;
    indexDesc.set.call(sel, i);
    close(true);
    refresh(sel);
    if (changed) {
      sel.dispatchEvent(new Event('input', { bubbles: true }));
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  function move(delta, abs) {
    const items = openState.items.filter(o => !o.disabled);
    if (!items.length) return;
    let idx = items.findIndex(o => o.i === openState.hi);
    if (abs === 'start') idx = 0;
    else if (abs === 'end') idx = items.length - 1;
    else idx = idx < 0 ? 0 : Math.max(0, Math.min(items.length - 1, idx + delta));
    openState.hi = items[idx].i;
    renderItems();
  }

  document.addEventListener('keydown', (e) => {
    if (!openState) return;
    const k = e.key;
    if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); return; }
    if (k === 'Tab') { close(false); return; }
    if (k === 'ArrowDown') { e.preventDefault(); move(1); return; }
    if (k === 'ArrowUp') { e.preventDefault(); move(-1); return; }
    if (k === 'Home') { e.preventDefault(); move(0, 'start'); return; }
    if (k === 'End') { e.preventDefault(); move(0, 'end'); return; }
    if (k === 'Enter' || k === ' ') {
      e.preventDefault();
      if (k === ' ' && openState.typed && Date.now() - openState.typedAt < 700) { typeahead(' '); return; }
      if (openState.hi >= 0) pick(openState.hi); else close(true);
      return;
    }
    if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) typeahead(k);
  }, true);

  function typeahead(ch) {
    const now = Date.now();
    openState.typed = (now - openState.typedAt < 700 ? openState.typed : '') + ch.toLowerCase();
    openState.typedAt = now;
    const hit = openState.items.find(o => !o.disabled && o.label.toLowerCase().startsWith(openState.typed));
    if (hit) { openState.hi = hit.i; renderItems(); }
  }

  document.addEventListener('mousedown', (e) => {
    if (!openState) return;
    if (openState.panel.contains(e.target) || openState.sel[DONE].btn.contains(e.target)) return;
    close(false);
  }, true);
  window.addEventListener('resize', () => close(false));
  document.addEventListener('scroll', (e) => {
    if (openState && !openState.panel.contains(e.target)) position();
  }, true);

  function scan(root) {
    if (root instanceof HTMLSelectElement) upgrade(root);
    root.querySelectorAll?.('select').forEach(upgrade);
  }

  // Added nodes are scanned once per frame, not on every mutation: a streaming reply or a busy panel adds nodes in
  // bursts, and each burst used to be scanned synchronously as it happened.
  const pendingScan = new Set();
  let scanFrame = 0;
  function queueScan(n) {
    pendingScan.add(n);
    if (scanFrame) return;
    scanFrame = requestAnimationFrame(() => {
      scanFrame = 0;
      const nodes = [...pendingScan];
      pendingScan.clear();
      for (const node of nodes) if (node.isConnected) scan(node);
    });
  }

  function start() {
    scan(document);
    new MutationObserver((muts) => {
      for (const m of muts) {
        for (const n of m.addedNodes) if (n.nodeType === 1) queueScan(n);
        // A select's trigger left behind when its select was removed.
        for (const n of m.removedNodes) {
          if (n.nodeType !== 1) continue;
          const sels = n instanceof HTMLSelectElement ? [n] : [...(n.querySelectorAll?.('select') || [])];
          for (const s of sels) {
            if (openState && openState.sel === s) close(false);
            if (s[DONE] && !s.isConnected && s[DONE].btn.isConnected && s[DONE].btn.parentNode !== n) s[DONE].btn.remove();
          }
        }
      }
    }).observe(document.body, { childList: true, subtree: true });
  }

  window.__kxSelectUpgrade = scan;          // for anything that wants to upgrade right away
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
