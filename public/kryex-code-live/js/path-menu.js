/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Right-click menus for file paths and links.

   Right-clicking a file path did nothing (Electron shows no menu of its
   own), so there was no way to copy a path or open a file in your editor
   from the conversation. One small menu now, the same everywhere a file
   shows up — a path in a reply, a tool row, the "Edited N files" card, the
   file panel's tree and tabs:

     Open                       (the file panel: also what a click does)
     Open in ›                  (the editors installed here, with their icons)
     Reveal in File Explorer
     Copy path / Copy relative path / Copy file name

   and for a web link: open it in the browser pane or your browser, or copy it.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const HAS_HOST = typeof window.kryex !== 'undefined';
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isMac = /Mac/i.test(navigator.platform || '');
  let menu = null, sub = null, subTimer = 0;

  function close() {
    clearTimeout(subTimer);
    menu?.remove(); sub?.remove();
    menu = sub = null;
  }
  function place(el, x, y) {
    document.body.appendChild(el);
    const w = el.offsetWidth, h = el.offsetHeight, pad = 8;
    el.style.left = `${Math.max(pad, Math.min(x, window.innerWidth - w - pad))}px`;
    el.style.top = `${Math.max(pad, y + h > window.innerHeight - pad ? y - h : y)}px`;
  }
  function build(items) {
    const el = document.createElement('div');
    el.className = 'popover open kx-ctx';
    el.setAttribute('role', 'menu');
    el.innerHTML = items.map(it => it === '-' ? '<div class="pop-sep"></div>'
      : `<button type="button" class="pop-item${it.strong ? ' kx-ctx-strong' : ''}${it.sub ? ' kx-ctx-has-sub' : ''}${it.dim ? ' kx-ctx-dim' : ''}" role="menuitem" data-k="${esc(it.k)}"${it.disabled ? ' disabled' : ''}>
          <span class="kx-ctx-ico">${it.icon || ''}</span><span class="kx-ctx-label">${esc(it.label)}</span>
          ${it.hint ? `<span class="kx-ctx-hint">${esc(it.hint)}</span>` : ''}${it.sub ? '<svg class="ico ico-xs kx-ctx-more"><use href="#i-chevron-right"/></svg>' : ''}
        </button>`).join('');
    return el;
  }
  const ico = (id) => `<svg class="ico ico-sm"><use href="#${id}"/></svg>`;
  function copy(text) {
    navigator.clipboard?.writeText(text).then(() => window.__kryexToast?.('Copied to clipboard', { level: 'info', duration: 1600 })).catch(() => {});
  }

  // "src/app.js:42" -> {file: "src/app.js", line: "42"}; a relative path is resolved against its project.
  function resolvePath(spec, repoRoot) {
    let file = String(spec || ''), line = '';
    const m = file.match(/^(.+?):(\d+)$/);
    if (m && !/^[A-Za-z]:$/.test(m[1])) { file = m[1]; line = m[2]; }
    const root = repoRoot || window.__kryexWorkspacePath || '';
    const isAbs = /^([A-Za-z]:[\\/]|\\\\|\/)/.test(file);
    const sep = root.includes('\\') ? '\\' : '/';
    const abs = isAbs || !root ? file : root.replace(/[\\/]+$/, '') + sep + file.replace(/^\.?[\\/]/, '').split(/[\\/]/).join(sep);
    let rel = '';
    if (root) {
      const n = (s) => s.replace(/\\/g, '/').replace(/\/+$/, '');
      const r = n(root), a = n(abs);
      if (a.toLowerCase().startsWith(r.toLowerCase() + '/')) rel = a.slice(r.length + 1);
    }
    return { abs, rel, line, root, name: abs.split(/[\\/]/).pop() };
  }

  // Every editor main.js knows about: the installed ones (with their icons) and the main ones that aren't here
  // (installed: false), so the menu can say "not installed" instead of quietly leaving them out.
  let editorsP = null;
  function allEditors() {
    if (!HAS_HOST || !window.kryex.file?.listEditors) return Promise.resolve([]);
    if (!editorsP) {
      editorsP = window.kryex.file.listEditors().then(l => l || []).catch(() => []);
      setTimeout(() => { editorsP = null; }, 60_000);   // pick up an editor installed meanwhile
    }
    return editorsP;
  }
  window.__kryexAllEditors = allEditors;
  window.__kryexInstalledEditors = () => allEditors().then(l => l.filter(e => e.installed !== false));
  // Open a file in an editor, saying plainly when it can't (not installed / wouldn't start).
  async function openInEditor(ed, file, root, line) {
    if (!ed.installed) { notInstalled(ed.label); return; }
    const res = await window.kryex.file.openIn(ed.id, file, root || file.replace(/[\\/][^\\/]+$/, ''), Number(line) || 0);
    if (res && res.ok === false) {
      if (res.reason === 'not-found') notInstalled(res.label || ed.label);
      else window.__kryexToast?.(`${res.label || ed.label} didn't start. Try again, or pick another editor.`, { level: 'warn', duration: 5000 });
    }
  }
  function notInstalled(label) {
    window.__kryexToast?.(`${label} isn't installed on this computer. Install it, or open the file in another editor.`, { level: 'warn', duration: 5000 });
  }
  window.__kryexOpenInEditor = openInEditor;
  window.__kryexEditorIcon = (ed) => ed?.icon
    ? `<img class="kx-editor-ico" src="${esc(ed.icon)}" alt="" draggable="false">`
    : ico('i-code');

  async function openSub(anchorBtn, info) {
    sub?.remove();
    const eds = await allEditors();
    if (!menu) return;
    const have = eds.filter(ed => ed.installed), missing = eds.filter(ed => !ed.installed);
    sub = build([
      ...have.map(ed => ({ k: `ed:${ed.id}`, label: ed.label, icon: window.__kryexEditorIcon(ed) })),
      ...(have.length && missing.length ? ['-'] : []),
      ...missing.map(ed => ({ k: `ed:${ed.id}`, label: ed.label, icon: ico('i-code'), hint: 'Not installed', dim: true })),
      ...(eds.length ? [] : [{ k: 'none', label: 'No editors found on this computer', disabled: true }]),
    ]);
    sub.classList.add('kx-ctx-sub');
    const r = anchorBtn.getBoundingClientRect();
    place(sub, r.right + 2, r.top - 4);
    if (parseFloat(sub.style.left) < r.right) sub.style.left = `${Math.max(8, r.left - sub.offsetWidth - 2)}px`;
    sub.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-k^="ed:"]');
      if (!b) return;
      e.stopPropagation();
      close();
      const ed = eds.find(x => x.id === b.dataset.k.slice(3));
      if (ed) openInEditor(ed, info.abs, info.root, info.line);
    });
    sub.addEventListener('mouseenter', () => clearTimeout(subTimer));
  }

  window.__kryexPathMenu = (e, { path, repoRoot } = {}) => {
    if (!path) return;
    e.preventDefault();
    close();
    const info = resolvePath(path, repoRoot);
    menu = build([
      { k: 'open', label: 'Open', icon: ico('i-file'), strong: true, hint: 'Click' },
      { k: 'openin', label: 'Open in', icon: ico('i-external'), sub: true },
      { k: 'reveal', label: isMac ? 'Reveal in Finder' : 'Reveal in File Explorer', icon: ico('i-folder') },
      '-',
      { k: 'copy', label: 'Copy path', icon: ico('i-copy') },
      ...(info.rel ? [{ k: 'copyrel', label: 'Copy relative path', icon: ico('i-link') }] : []),
      { k: 'copyname', label: 'Copy file name', icon: ico('i-pencil') },
    ]);
    place(menu, e.clientX, e.clientY);
    const subBtn = menu.querySelector('[data-k="openin"]');
    subBtn.addEventListener('mouseenter', () => { clearTimeout(subTimer); subTimer = setTimeout(() => openSub(subBtn, info), 120); });
    menu.querySelectorAll('.pop-item:not([data-k="openin"])').forEach(b => b.addEventListener('mouseenter', () => {
      clearTimeout(subTimer); subTimer = setTimeout(() => { sub?.remove(); sub = null; }, 200);
    }));
    menu.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-k]');
      if (!b) return;
      ev.stopPropagation();
      const k = b.dataset.k;
      if (k === 'openin') { openSub(b, info); return; }
      close();
      if (k === 'open') window.__kryexOpenFileViewer?.(info.abs, info.line, info.root);
      else if (k === 'reveal') window.kryex?.file?.revealInExplorer?.(info.abs);
      else if (k === 'copy') copy(info.abs);
      else if (k === 'copyrel') copy(info.rel);
      else if (k === 'copyname') copy(info.name);
    });
  };

  window.__kryexLinkMenu = (e, url) => {
    if (!url) return;
    e.preventDefault();
    close();
    menu = build([
      { k: 'pane', label: 'Open in browser pane', icon: ico('i-globe'), strong: true, hint: 'Click' },
      { k: 'ext', label: 'Open in your browser', icon: ico('i-external') },
      '-',
      { k: 'copy', label: 'Copy link', icon: ico('i-copy') },
    ]);
    place(menu, e.clientX, e.clientY);
    menu.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-k]');
      if (!b) return;
      ev.stopPropagation();
      close();
      if (b.dataset.k === 'pane') window.__kryexBrowserOpenInNewTab?.(url);
      else if (b.dataset.k === 'ext') window.__kryexOpenExternal?.(url);
      else copy(url);
    });
  };

  // One listener for every place a file or link shows up.
  document.addEventListener('contextmenu', (e) => {
    const t = e.target;
    const p = t.closest('[data-open-path]');
    if (p) { window.__kryexPathMenu(e, { path: p.dataset.openPath, repoRoot: p.dataset.repoRoot }); return; }
    const chg = t.closest('.chg-row[data-path]');
    if (chg) { window.__kryexPathMenu(e, { path: chg.dataset.path }); return; }
    const tree = t.closest('.fv-tree-file[data-path]');
    if (tree) { window.__kryexPathMenu(e, { path: tree.dataset.path, repoRoot: tree.dataset.repoRoot }); return; }
    const tab = t.closest('.fv-tab[data-path]');
    if (tab && !tab.dataset.path.startsWith('kryex://')) { window.__kryexPathMenu(e, { path: tab.dataset.path }); return; }
    const link = t.closest('.md-link[data-url]');
    if (link) { window.__kryexLinkMenu(e, link.dataset.url); return; }
    close();
  });
  document.addEventListener('mousedown', (e) => { if (menu && !e.target.closest('.kx-ctx')) close(); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  window.addEventListener('blur', close);
  document.addEventListener('scroll', (e) => { if (!e.target.closest?.('.kx-ctx')) close(); }, true);
})();
