/* Kryex Code — the application menu (☰ at the left of the titlebar): File · Edit · View · Go · Help.

   Every action here is something the app could already do — this makes them findable and gives each its shortcut.
   The menu is drawn in-app (the window is frameless on Windows/Linux) with the same popover styling as the rest of
   Kryex; on macOS the same model also becomes the native menu bar (app/src/app-menu.js builds it) and the ☰ button
   is hidden. Also owned here: the find-in-page bar (Ctrl+F), the Keyboard shortcuts sheet (Ctrl+/), About, the
   session history behind Go → Back/Forward, and Close session / Reopen closed session.

   Main-process pieces (zoom, edit roles, find, logs, diagnostics, reset) arrive through window.kryex.app
   (preload.js). Without a host (plain-browser preview) those items are shown but say so when used. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const HOST = !!(window.kryex && (window.kryex.host === 'desktop' || typeof window.kryex.app === 'object'));
  const PLATFORM = (window.kryex && window.kryex.platform) || (/Mac/i.test(navigator.platform) ? 'darwin' : 'win32');
  const IS_MAC = PLATFORM === 'darwin';
  const MOD = IS_MAC ? '⌘' : 'Ctrl';
  const ALT = IS_MAC ? '⌥' : 'Alt';
  const SHIFT = IS_MAC ? '⇧' : 'Shift';
  const APP_API = () => (window.kryex && window.kryex.app) || null;
  const SITE = 'https://www.kryexlabs.com';
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = (m, o) => window.__kryexToast?.(m, o);
  // Every label goes through the interface language (i18n.js); the English text is the fallback when it isn't loaded.
  const T = (key, fallback, vars) => (window.__kryexI18n?.has?.(key) ? window.__kryexI18n.t(key, vars) : (vars ? String(fallback).replace(/\{([a-zA-Z0-9_]+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : fallback));
  const notAvailable = () => toast(T('toast.desktopOnly', 'Available in the Kryex Code desktop app.'), { level: 'info' });

  /* ── Session history (Go → Back / Forward) and closed sessions (File → Reopen) ── */
  const hist = { ids: [], index: -1, navigating: false };
  const closed = [];
  const current = () => window.__kryexCurrentConvId?.() || '';
  window.addEventListener('kryex:conv-activated', (e) => {
    const id = e?.detail?.convId || null;
    if (!id) return;
    if (hist.navigating) { hist.navigating = false; return; }
    if (hist.ids[hist.index] === id) return;
    hist.ids = hist.ids.slice(0, hist.index + 1).concat(id).slice(-100);
    hist.index = hist.ids.length - 1;
  });
  function activateSession(id) {
    if (!id) return false;
    const row = window.__kryexSessionRow?.(id);
    window.dispatchEvent(new CustomEvent('kryex:session-selected', { detail: { convId: id, title: row?.title, repoPath: row?.repo_path } }));
    window.__kryexSetActiveSession?.(id);
    return true;
  }
  function historyGo(step) {
    const i = hist.index + step;
    if (i < 0 || i >= hist.ids.length) return false;
    hist.index = i; hist.navigating = true;
    return activateSession(hist.ids[i]);
  }
  const sessionIds = () => $$('.sess-item[data-conv-id]').map((el) => el.dataset.convId);
  function sessionStep(dir) {
    const ids = sessionIds(); if (!ids.length) return false;
    const i = ids.indexOf(current());
    const target = i < 0 ? ids[0] : ids[Math.min(ids.length - 1, Math.max(0, i + dir))];
    if (!target || target === current()) return false;
    return activateSession(target);
  }

  /* ── Actions ── */
  const open = (url) => (window.__kryexOpenExternal ? window.__kryexOpenExternal(url) : window.open(url, '_blank'));
  const visiblePane = () => ['browser', 'terminal', 'fileviewer', 'changes', 'artifacts', 'plan', 'processes', 'subagents', 'memory'].find((k) => window.__kryexPaneVisible?.(k)) || null;
  const sidebarVisible = () => { const sb = $('.sidebar'); return !!(sb && sb.offsetWidth > 0 && getComputedStyle(sb).display !== 'none'); };
  const ACTIONS = {
    'new-session': () => window.__kryexNewSession?.(),
    'new-side-chat': () => window.__kryexOpenSideChat?.(),
    'share-session': () => window.__kryexOpenSessionShare?.(current()),
    'shared-inbox': () => window.__kryexSharedInbox?.open(),
    'open-folder': () => {
      if (!HOST || !window.kryex.workspace?.pick) return notAvailable();
      const picked = window.kryex.workspace.pick();   // the native folder picker; workspace.js refreshes the badge and session list
      if (window.__kryexWorkspaceSwitchTo) window.__kryexWorkspaceSwitchTo(picked);
      else picked.then((p) => { if (p) { window.kryex.workspace.set?.(p); window.__kryexReloadSessions?.(); } });
    },
    'reopen-session': () => { const id = closed.pop(); if (id) activateSession(id); else toast(T('toast.noClosedSession', 'No closed session to reopen.'), { level: 'info' }); },
    'settings': () => window.__kryexOpenSettings?.(),
    'close-session': () => { const id = current(); if (id) closed.push(id); window.__kryexNewSession?.(); },
    'close-window': () => (HOST ? window.kryex.window.close() : window.close()),
    'exit': () => (HOST ? window.kryex.window.close() : window.close()),
    'undo': () => edit('undo'), 'redo': () => edit('redo'), 'cut': () => edit('cut'), 'copy': () => edit('copy'), 'paste': () => edit('paste'), 'delete': () => edit('delete'), 'select-all': () => edit('selectAll'),
    'find': () => findBar.open(), 'find-next': () => findBar.step(1), 'find-prev': () => findBar.step(-1),
    'find-in-files': () => { if (window.__kryexUniversalSearch?.open) window.__kryexUniversalSearch.open(); else $('#open-palette')?.click(); },
    'toggle-sidebar': () => window.__kryexToggleSidebar?.(),
    'maximize-pane': () => { const k = visiblePane(); if (k) window.__kryexSetPaneFullscreen?.(k); else toast(T('toast.openPaneFirst', 'Open a pane first.'), { level: 'info' }); },
    'reset-layout': () => window.__kryexResetDockLayout?.(),
    'zoom-in': () => zoom('in'), 'zoom-out': () => zoom('out'), 'zoom-reset': () => zoom('reset'),
    'language': () => window.__kryexI18n?.openPicker?.(),
    'theme-system': () => window.__kryexSetTheme?.('system'), 'theme-light': () => window.__kryexSetTheme?.('light'), 'theme-dark': () => window.__kryexSetTheme?.('dark'),
    'back': () => historyGo(-1), 'forward': () => historyGo(1),
    'prev-session': () => sessionStep(-1), 'next-session': () => sessionStep(1),
    'search': () => { if (window.__kryexUniversalSearch?.open) window.__kryexUniversalSearch.open(); else $('#open-palette')?.click(); },
    'home': () => window.__kryexNewSession?.(),
    'help': () => open(`${SITE}/docs`),
    'shortcuts': () => sheets.shortcuts(),
    'changelog': () => (window.__kryexOpenChangelog ? window.__kryexOpenChangelog() : open(`${SITE}/docs#changelog`)),
    'show-logs': async () => { const a = APP_API(); if (!a) return notAvailable(); await a.showLogs(); },
    'diagnostic': async () => {
      const a = APP_API(); if (!a) return notAvailable();
      const file = await a.diagnostic(rendererState());
      toast(T('toast.diagnosticSaved', 'Diagnostic report saved: {file}. It includes recent log lines — look it over before sharing.', { file }), { level: 'info', duration: 7000 });
    },
    'copy-install-id': async () => { const a = APP_API(); if (!a) return notAvailable(); const id = await a.copyInstallId(); toast(T('toast.installIdCopied', 'Installation ID copied: {id}', { id }), { level: 'info', duration: 4000 }); },
    'net-log': async () => { const a = APP_API(); if (!a) return notAvailable(); toast(T('toast.netLogStart', 'Recording network activity for 30 seconds… use Kryex normally.'), { level: 'info', duration: 5000 }); const file = await a.netLog(30); toast(T('toast.netLogSaved', 'Network log saved: {file}', { file }), { level: 'info', duration: 6000 }); },
    'clear-cache': async () => { const a = APP_API(); if (!a) return notAvailable(); toast(T('toast.clearingCache', 'Clearing cache and restarting…'), { level: 'info' }); await a.clearCacheRestart(); },
    'reset-data': async () => { const a = APP_API(); if (!a) return notAvailable(); await a.resetAppData({ title: T('reset.title', 'Reset app data'), message: T('reset.message', 'Reset Kryex Code on this device?'), detail: T('reset.detail', 'This signs you out and removes local settings, browser sign-ins, extensions and cached files from this computer. Your sessions, projects and account on the Kryex server are not affected.'), cancel: T('c.cancel', 'Cancel'), confirm: T('reset.confirm', 'Reset and restart') }); },
    'updates': () => (window.__kryexCheckForUpdates ? window.__kryexCheckForUpdates() : notAvailable()),
    'feedback': () => (window.__kryexReport?.open ? window.__kryexReport.open() : window.__kryexOpenSettings?.('reports')),
    'privacy': () => open(`${SITE}/privacy`),
    'terms': () => open(`${SITE}/terms`),
    'security': () => open(`${SITE}/security`),
    'about': () => sheets.about(),
  };
  async function edit(role) {
    const a = APP_API();
    if (a) { const ok = await a.edit(role); if (ok) return true; }
    try { return document.execCommand(role === 'selectAll' ? 'selectAll' : role); } catch { return false; }
  }
  async function zoom(dir) {
    const a = APP_API(); if (!a) return notAvailable();
    const r = await a.zoom(dir);
    if (r) { toast(T('toast.zoom', 'Zoom {percent}%', { percent: Math.round(r.factor * 100) }), { level: 'info', duration: 1200 }); window.dispatchEvent(new CustomEvent('kryex:ui-zoom', { detail: r })); }
  }
  function rendererState() {
    const m = (() => { try { const i = window.__kryexActiveModelInfo?.(); return i ? { id: i.id, name: i.display_name || i.name } : null; } catch { return null; } })();
    return {
      theme: window.__kryexThemePref?.() || '', uiZoom: window.kryex?.browser?.zoomFactor ? Number(window.kryex.browser.zoomFactor()).toFixed(3) : '',
      window: `${window.innerWidth}×${window.innerHeight}`, panes: ['browser', 'terminal', 'fileviewer', 'changes', 'artifacts', 'plan', 'processes', 'subagents', 'memory'].filter((k) => window.__kryexPaneVisible?.(k)),
      workspace: (() => { try { return window.__kryexWorkspacePath?.() || ''; } catch { return ''; } })(),
      permissionMode: (() => { try { return window.__kryexPermMode?.() || ''; } catch { return ''; } })(),
      model: m, sessions: sessionIds().length, activeSession: current() ? 'yes' : 'no',
    };
  }
  function run(id) { const fn = ACTIONS[id]; if (!fn) return false; closeMenu(); try { const r = fn(); if (r && r.catch) r.catch((e) => toast(e?.message || String(e), { level: 'warn' })); } catch (e) { toast(e?.message || String(e), { level: 'warn' }); } return true; }

  /* ── Model (built fresh on every open so checks and enabled states are live) ── */
  const item = (id, label, accel, o = {}) => ({ id, label, accel: accel || '', enabled: o.enabled !== false, checked: o.checked });
  const pane = (k, label, accel) => item('pane-' + k, label, accel, { checked: !!window.__kryexPaneVisible?.(k) });
  const L = (key, fallback) => T(key, fallback);
  ['browser', 'terminal', 'fileviewer', 'changes', 'artifacts', 'plan', 'processes', 'subagents', 'memory'].forEach((k) => { ACTIONS['pane-' + k] = () => window.__kryexTogglePane?.(k); });
  function model() {
    const theme = window.__kryexThemePref?.() || 'dark';
    return [
      { id: 'file', label: L('menu.file', 'File'), items: [
        item('new-session', L('menu.newSession', 'New session'), `${MOD}+N`),
        item('new-side-chat', L('menu.newSideChat', 'New side chat')),
        'sep',
        item('open-folder', L('menu.openFolder', 'Open folder…'), `${MOD}+${SHIFT}+O`),
        item('reopen-session', L('menu.reopenSession', 'Reopen closed session'), `${MOD}+${SHIFT}+T`, { enabled: closed.length > 0 }),
        'sep',
        item('share-session', L('menu.shareSession', 'Share session…'), '', { enabled: !!current() && !!window.__kryexSessionRow?.(current()) }),
        item('shared-inbox', L('menu.sharedInbox', 'Shared with you…')),
        'sep',
        item('settings', L('menu.settings', 'Settings'), `${MOD}+,`),
        'sep',
        item('close-session', L('menu.closeSession', 'Close session'), `${MOD}+W`, { enabled: !!current() }),
        item('close-window', L('menu.closeWindow', 'Close window'), `${MOD}+${SHIFT}+W`),
        ...(IS_MAC ? [] : [item('exit', L('menu.exit', 'Exit'))]),
      ] },
      { id: 'edit', label: L('menu.edit', 'Edit'), items: [
        item('undo', L('menu.undo', 'Undo'), `${MOD}+Z`), item('redo', L('menu.redo', 'Redo'), IS_MAC ? `${SHIFT}+${MOD}+Z` : `${MOD}+Y`),
        'sep',
        item('cut', L('menu.cut', 'Cut'), `${MOD}+X`), item('copy', L('menu.copy', 'Copy'), `${MOD}+C`), item('paste', L('menu.paste', 'Paste'), `${MOD}+V`), item('delete', L('menu.delete', 'Delete')), item('select-all', L('menu.selectAll', 'Select all'), `${MOD}+A`),
        'sep',
        item('find', L('menu.find', 'Find…'), `${MOD}+F`), item('find-next', L('menu.findNext', 'Find next'), 'F3'), item('find-prev', L('menu.findPrev', 'Find previous'), `${SHIFT}+F3`),
        'sep',
        item('find-in-files', L('menu.findInFiles', 'Find in files…'), `${MOD}+${SHIFT}+F`),
      ] },
      { id: 'view', label: L('menu.view', 'View'), items: [
        item('toggle-sidebar', L('menu.sidebar', 'Sidebar'), `${MOD}+B`, { checked: sidebarVisible() }),
        'sep',
        pane('browser', L('pane.browser', 'Browser'), `${MOD}+${SHIFT}+B`), pane('terminal', L('pane.terminal', 'Terminal'), `${MOD}+J`), pane('fileviewer', L('pane.files', 'Files'), `${MOD}+${SHIFT}+E`), pane('changes', L('pane.changes', 'Changes')),
        pane('artifacts', L('pane.artifacts', 'Artifacts')), pane('plan', L('pane.plan', 'Plan')), pane('processes', L('menu.backgroundTasks', 'Background tasks')), pane('subagents', L('pane.subagents', 'Sub-agents')), pane('memory', L('pane.memory', 'Memory')),
        'sep',
        item('maximize-pane', L('menu.fullscreenPane', 'Full-screen pane'), '', { enabled: !!visiblePane() }), item('reset-layout', L('menu.resetLayout', 'Reset layout')),
        'sep',
        item('zoom-in', L('menu.zoomIn', 'Zoom in'), `${MOD}+=`), item('zoom-out', L('menu.zoomOut', 'Zoom out'), `${MOD}+-`), item('zoom-reset', L('menu.zoomReset', 'Actual size'), `${MOD}+0`),
        'sep',
        { id: 'theme', label: L('menu.theme', 'Theme'), items: [
          item('theme-system', L('st.themeSystem', 'System'), '', { checked: theme === 'system' }), item('theme-light', L('st.themeLight', 'Light'), '', { checked: theme === 'light' }), item('theme-dark', L('st.themeDark', 'Dark'), '', { checked: theme === 'dark' }),
        ] },
        item('language', L('menu.language', 'Language…')),
      ] },
      { id: 'go', label: L('menu.go', 'Go'), items: [
        item('back', L('menu.back', 'Back'), `${ALT}+←`, { enabled: hist.index > 0 }), item('forward', L('menu.forward', 'Forward'), `${ALT}+→`, { enabled: hist.index < hist.ids.length - 1 }),
        'sep',
        item('prev-session', L('menu.prevSession', 'Previous session'), `${MOD}+${SHIFT}+[`), item('next-session', L('menu.nextSession', 'Next session'), `${MOD}+${SHIFT}+]`),
        'sep',
        item('search', L('menu.search', 'Search…'), `${MOD}+K`), item('home', L('menu.home', 'Home')),
      ] },
      { id: 'help', label: L('menu.help', 'Help'), items: [
        item('help', L('menu.helpCenter', 'Kryex Code Help'), 'F1'), item('shortcuts', L('menu.shortcuts', 'Keyboard shortcuts'), `${MOD}+/`), item('changelog', L('menu.whatsNew', "What's new")),
        'sep',
        { id: 'troubleshooting', label: L('menu.troubleshooting', 'Troubleshooting'), items: [
          item('show-logs', IS_MAC ? L('menu.showLogsFinder', 'Show logs in Finder') : L('menu.showLogsExplorer', 'Show logs in File Explorer')), item('diagnostic', L('menu.diagnostic', 'Generate diagnostic report')), item('copy-install-id', L('menu.copyInstallId', 'Copy installation ID')), item('net-log', L('menu.netLog', 'Record network log (30s)')),
          'sep',
          item('clear-cache', L('menu.clearCache', 'Clear cache and restart')), item('reset-data', L('menu.resetData', 'Reset app data…')),
        ] },
        'sep',
        item('feedback', L('menu.feedback', 'Send feedback…')),
        'sep',
        item('privacy', L('menu.privacy', 'Privacy policy')), item('terms', L('menu.terms', 'Terms of service')), item('security', L('menu.security', 'Security')),
        'sep',
        item('updates', L('menu.updates', 'Check for updates…')), item('about', L('menu.about', 'About Kryex Code')),
      ] },
    ];
  }

  /* ── Drawing the menu ── */
  const btn = $('#app-menu-btn');
  let levels = [];   // open popovers, root first
  const CHEV = '<svg class="ico ico-xs am-chev" aria-hidden="true"><use href="#i-chevron-right"/></svg>';
  function itemHtml(it) {
    if (it === 'sep') return '<div class="pop-sep"></div>';
    const sub = Array.isArray(it.items);
    return `<button type="button" class="pop-item am-item${it.checked ? ' selected' : ''}${it.enabled === false ? ' disabled' : ''}" data-am="${esc(it.id)}" ${sub ? 'data-sub="1" aria-haspopup="menu"' : ''} role="menuitem" ${it.enabled === false ? 'aria-disabled="true"' : ''}>` +
      `<span class="check">✓</span><span class="am-label">${esc(it.label)}</span>${it.accel ? `<span class="am-accel">${esc(it.accel)}</span>` : ''}${sub ? CHEV : ''}</button>`;
  }
  function makePop(items, cls) {
    const el = document.createElement('div');
    el.className = `popover app-menu ${cls || ''}`; el.setAttribute('role', 'menu');
    el.innerHTML = items.map(itemHtml).join('');
    document.body.appendChild(el);
    el.classList.add('open');
    return el;
  }
  function place(el, anchorRect, { below = false } = {}) {
    const r = el.getBoundingClientRect(), vw = innerWidth, vh = innerHeight;
    let left = below ? anchorRect.left : anchorRect.right - 4;
    let top = below ? anchorRect.bottom + 6 : anchorRect.top - 6;
    if (left + r.width > vw - 8) left = below ? vw - r.width - 8 : anchorRect.left - r.width + 4;
    if (top + r.height > vh - 8) top = Math.max(8, vh - r.height - 8);
    el.style.left = `${Math.round(Math.max(8, left))}px`; el.style.top = `${Math.round(Math.max(8, top))}px`;
  }
  // Closes every level deeper than `level`; only the new deepest level loses its "submenu open" mark (its parents
  // keep theirs, so File stays lit while Help → Troubleshooting is open).
  function closeFrom(level) {
    while (levels.length > level) { const l = levels.pop(); l.el.remove(); }
    const deepest = levels[levels.length - 1];
    deepest?.el.querySelectorAll('.am-item.open-sub').forEach((b) => b.classList.remove('open-sub'));
  }
  function closeMenu() { closeFrom(0); btn?.classList.remove('pane-active'); btn?.setAttribute('aria-expanded', 'false'); }
  function openSub(level, itemBtn, items) {
    closeFrom(level + 1);
    levels[level].el.querySelectorAll('.am-item.open-sub').forEach((b) => b.classList.remove('open-sub'));
    itemBtn.classList.add('open-sub');
    const el = makePop(items, 'am-sub');
    place(el, itemBtn.getBoundingClientRect());
    levels.push({ el, items });
    wire(el, level + 1);
  }
  function wire(el, level) {
    const items = levels[level].items;
    const find = (id) => items.find((it) => it !== 'sep' && it.id === id);
    let hoverT = 0;
    el.addEventListener('mouseover', (e) => {
      const b = e.target.closest('.am-item'); if (!b) return;
      clearTimeout(hoverT);
      if (!b.classList.contains('disabled')) b.focus();   // focus follows the pointer: one highlight, not two
      const it = find(b.dataset.am);
      hoverT = setTimeout(() => { if (Array.isArray(it?.items)) openSub(level, b, it.items); else closeFrom(level + 1); }, it?.items ? 60 : 180);
    });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('.am-item'); if (!b) return;
      e.stopPropagation();
      const it = find(b.dataset.am);
      if (!it || it.enabled === false) return;
      if (Array.isArray(it.items)) { if (b.classList.contains('open-sub')) closeFrom(level + 1); else openSub(level, b, it.items); return; }
      run(it.id);
    });
  }
  function openMenu() {
    if (levels.length) { closeMenu(); return; }
    $$('.popover.open').forEach((p) => { if (!p.classList.contains('app-menu')) p.classList.remove('open'); });
    const top = model().map((t) => ({ id: t.id, label: t.label, items: t.items }));
    const el = makePop(top, 'am-root');
    place(el, btn.getBoundingClientRect(), { below: true });
    levels.push({ el, items: top });
    wire(el, 0);
    btn.classList.add('pane-active'); btn.setAttribute('aria-expanded', 'true');
    el.querySelector('.am-item')?.focus();
  }
  btn?.addEventListener('click', (e) => { e.stopPropagation(); openMenu(); });
  document.addEventListener('mousedown', (e) => { if (levels.length && !e.target.closest('.app-menu') && !e.target.closest('#app-menu-btn')) closeMenu(); });
  window.addEventListener('resize', () => closeMenu());
  window.addEventListener('blur', () => closeMenu());
  // Keyboard inside the menu: arrows move, Right opens a submenu, Left closes it, Enter runs, Esc closes.
  document.addEventListener('keydown', (e) => {
    if (!levels.length) return;
    const deep = levels[levels.length - 1];
    const btns = $$('.am-item:not(.disabled)', deep.el);
    const i = btns.indexOf(document.activeElement);
    const focusAt = (n) => btns[(n + btns.length) % btns.length]?.focus();
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu(); btn?.focus(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); focusAt(i + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); focusAt(i - 1); }
    else if (e.key === 'Home') { e.preventDefault(); focusAt(0); }
    else if (e.key === 'End') { e.preventDefault(); focusAt(btns.length - 1); }
    else if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ') {
      const b = i >= 0 ? btns[i] : btns[0]; if (!b) return;
      e.preventDefault();
      const it = deep.items.find((x) => x !== 'sep' && x.id === b.dataset.am);
      if (Array.isArray(it?.items)) { openSub(levels.length - 1, b, it.items); levels[levels.length - 1].el.querySelector('.am-item')?.focus(); }
      else if (e.key !== 'ArrowRight') run(it.id);
    } else if (e.key === 'ArrowLeft') {
      if (levels.length > 1) { e.preventDefault(); const parent = levels[levels.length - 2].el.querySelector('.am-item.open-sub'); closeFrom(levels.length - 1); parent?.focus(); }
    }
  }, true);

  /* ── Global shortcuts for the menu's own items (prototype.js keeps Ctrl+K / J / B / Shift+B / ,) ── */
  const inEditable = (el) => !!(el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)));
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.target?.tagName === 'WEBVIEW') return;
    const mod = e.ctrlKey || e.metaKey, k = e.key, lk = typeof k === 'string' ? k.toLowerCase() : '';
    const go = (id) => { e.preventDefault(); run(id); };
    if (mod && e.shiftKey && lk === 'o') return go('open-folder');
    if (mod && e.shiftKey && lk === 't') return go('reopen-session');
    if (mod && e.shiftKey && lk === 'w') return go('close-window');
    if (mod && !e.shiftKey && lk === 'w') return go('close-session');
    if (mod && !e.shiftKey && lk === 'f') return go('find');
    if (mod && e.shiftKey && lk === 'f') return go('find-in-files');
    if (mod && e.shiftKey && lk === 'e') return go('pane-fileviewer');
    if (k === 'F3') return go(e.shiftKey ? 'find-prev' : 'find-next');
    if (k === 'F1') return go('help');
    if (mod && !e.shiftKey && (k === '/' || e.code === 'Slash')) return go('shortcuts');
    if (mod && e.shiftKey && (e.code === 'BracketLeft' || k === '{' || k === '[')) return go('prev-session');
    if (mod && e.shiftKey && (e.code === 'BracketRight' || k === '}' || k === ']')) return go('next-session');
    if (mod && !e.shiftKey && (k === '=' || k === '+' || e.code === 'NumpadAdd')) return go('zoom-in');
    if (mod && !e.shiftKey && (k === '-' || e.code === 'NumpadSubtract')) return go('zoom-out');
    if (mod && !e.shiftKey && (k === '0' || e.code === 'Numpad0')) return go('zoom-reset');
    if (e.altKey && !mod && !inEditable(e.target) && k === 'ArrowLeft') return go('back');
    if (e.altKey && !mod && !inEditable(e.target) && k === 'ArrowRight') return go('forward');
  });

  /* ── Find in page ── */
  const findBar = (() => {
    let el = null, input = null, count = null, last = '';
    function ensure() {
      if (el) return el;
      el = document.createElement('div'); el.className = 'kx-findbar'; el.hidden = true; el.setAttribute('role', 'search');
      const ph = esc(T('find.placeholder', 'Find in page')), pv = esc(T('find.prev', 'Previous match')), nx = esc(T('find.next', 'Next match')), cl = esc(T('find.close', 'Close find'));
      el.innerHTML = `<svg class="ico ico-sm" aria-hidden="true"><use href="#i-search"/></svg><input type="text" class="kx-find-input" placeholder="${ph}" aria-label="${ph}" spellcheck="false">` +
        '<span class="kx-find-count" aria-live="polite"></span>' +
        `<button type="button" class="btn btn-icon btn-sm" data-f="prev" title="${pv} (Shift+Enter)" aria-label="${pv}"><svg class="ico ico-sm"><use href="#i-chevron-up"/></svg></button>` +
        `<button type="button" class="btn btn-icon btn-sm" data-f="next" title="${nx} (Enter)" aria-label="${nx}"><svg class="ico ico-sm"><use href="#i-chevron-down"/></svg></button>` +
        `<button type="button" class="btn btn-icon btn-sm" data-f="close" title="${cl} (Esc)" aria-label="${cl}"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>`;
      document.body.appendChild(el);
      input = el.querySelector('input'); count = el.querySelector('.kx-find-count');
      input.addEventListener('input', () => search(false));
      input.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') { e.preventDefault(); step(e.shiftKey ? -1 : 1); }
        else if (e.key === 'Escape') { e.preventDefault(); close(); }
      });
      el.addEventListener('click', (e) => { const b = e.target.closest('[data-f]'); if (!b) return; if (b.dataset.f === 'close') close(); else step(b.dataset.f === 'next' ? 1 : -1); });
      APP_API()?.onFound?.((r) => { if (!el || el.hidden) return; count.textContent = r.matches ? T('find.count', '{n} of {total}', { n: r.active, total: r.matches }) : T('find.none', 'No results'); count.classList.toggle('none', !r.matches); });
      return el;
    }
    function search(next, forward = true) {
      const text = input.value;
      if (!text) { count.textContent = ''; APP_API()?.find?.({ stop: true }); last = ''; return; }
      const a = APP_API();
      if (!a) { count.textContent = window.find?.(text, false, !forward, true) ? '' : T('find.none', 'No results'); return; }
      a.find({ text, next: next && text === last, forward });   // next: step through the current results; otherwise a new search
      last = text;
    }
    function open() { ensure(); el.hidden = false; const sel = String(getSelection?.() || '').trim(); if (sel && sel.length < 80 && !inEditable(document.activeElement)) input.value = sel; input.focus(); input.select(); if (input.value) search(false); }
    function step(dir) { if (!el || el.hidden) { open(); return; } search(true, dir > 0); }
    function close() { if (!el) return; el.hidden = true; count.textContent = ''; APP_API()?.find?.({ stop: true }); }
    // A language change rebuilds the bar's labels (the bar is recreated on next open).
    function relabel() { if (!el) return; const wasOpen = !el.hidden; const v = input.value; el.remove(); el = null; if (wasOpen) { open(); input.value = v; } }
    return { open, close, step, relabel, isOpen: () => !!(el && !el.hidden) };
  })();

  /* ── Sheets: Keyboard shortcuts, About ── */
  const sheets = (() => {
    let overlay = null;
    function close() { overlay?.remove(); overlay = null; document.removeEventListener('keydown', onKey, true); }
    function onKey(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } }
    function show(title, bodyHtml, cls = '') {
      close();
      overlay = document.createElement('div'); overlay.className = 'kx-sheet-overlay';
      overlay.innerHTML = `<div class="kx-sheet ${cls}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="kx-sheet-head"><h2>${esc(title)}</h2><button type="button" class="btn btn-icon" data-sheet-close aria-label="${esc(T('c.close', 'Close'))}"><svg class="ico ico-sm"><use href="#i-x"/></svg></button></div><div class="kx-sheet-body">${bodyHtml}</div></div>`;
      overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });
      overlay.querySelector('[data-sheet-close]').addEventListener('click', close);
      document.body.appendChild(overlay);
      document.addEventListener('keydown', onKey, true);
      overlay.querySelector('.kx-sheet')?.focus?.();
      return overlay;
    }
    const kbd = (accel) => accel.split('+').map((p) => `<kbd>${esc(p)}</kbd>`).join('<span class="kx-plus">+</span>');
    function shortcuts() {
      const groups = model().map((top) => {
        const rows = [];
        const walk = (items) => items.forEach((it) => { if (it === 'sep') return; if (Array.isArray(it.items)) walk(it.items); else if (it.accel) rows.push(it); });
        walk(top.items);
        return { label: top.label, rows };
      }).filter((g) => g.rows.length);
      groups.push({ label: T('sc.composer', 'Composer'), rows: [{ label: T('sc.send', 'Send message'), accel: 'Enter' }, { label: T('sc.newline', 'New line'), accel: `${SHIFT}+Enter` }, { label: T('sc.slash', 'Attach / slash commands'), accel: '/' }] });
      const html = `<div class="kx-sc-grid">${groups.map((g) => `<section class="kx-sc-group"><h3>${esc(g.label)}</h3>${g.rows.map((r) => `<div class="kx-sc-row"><span>${esc(r.label)}</span><span class="kx-sc-keys">${kbd(r.accel)}</span></div>`).join('')}</section>`).join('')}</div>`;
      show(T('sc.title', 'Keyboard shortcuts'), html, 'kx-sheet-wide');
    }
    async function about() {
      const info = (await APP_API()?.info?.()) || { name: 'Kryex Code', version: 'preview', electron: '—', chrome: '—', node: '—', platform: PLATFORM, arch: '—', os: navigator.platform, installId: '—' };
      const rows = [[T('about.version', 'Version'), info.version + (info.packaged === false ? ' ' + T('about.development', '(development)') : '')], ['Electron', info.electron], ['Chromium', info.chrome], ['Node', info.node], [T('about.platform', 'Platform'), `${info.platform} ${info.arch} · ${info.os}`], [T('about.installId', 'Installation ID'), info.installId]];
      const html = `<div class="kx-about"><div class="kx-about-brand"><div class="kx-about-logo" aria-hidden="true">K</div><div><div class="kx-about-name">Kryex Code</div><div class="kx-about-tag">${esc(T('about.tagline', 'Your coding agent. Builds, fixes, tests and verifies — on your machine.'))}</div></div></div>` +
        `<dl class="kx-about-rows">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` +
        `<div class="kx-about-actions"><button type="button" class="btn btn-sm" data-about="copy">${esc(T('about.copyDetails', 'Copy details'))}</button><button type="button" class="btn btn-sm" data-about="changelog">${esc(T('menu.whatsNew', "What's new"))}</button><button type="button" class="btn btn-sm" data-about="updates">${esc(T('menu.updates', 'Check for updates…').replace(/…$/, ''))}</button><span class="spacer"></span><button type="button" class="btn btn-sm btn-primary" data-sheet-close>${esc(T('c.done', 'Done'))}</button></div>` +
        `<div class="kx-about-foot"><a href="#" data-about="privacy">${esc(T('menu.privacy', 'Privacy policy'))}</a> · <a href="#" data-about="terms">${esc(T('menu.terms', 'Terms of service'))}</a> · <a href="#" data-about="security">${esc(T('menu.security', 'Security'))}</a><span class="spacer"></span>${esc(T('about.rights', '© {year} Kryex Labs', { year: new Date().getFullYear() }))}</div></div>`;
      const ov = show(T('about.title', 'About Kryex Code'), html);
      ov.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-about]'); if (!b) return; e.preventDefault();
        const a = b.dataset.about;
        if (a === 'copy') { try { await navigator.clipboard.writeText(rows.map(([k, v]) => `${k}: ${v}`).join('\n')); toast(T('about.copied', 'Details copied.'), { level: 'info', duration: 1500 }); } catch { toast(T('toast.copyFailed', 'Couldn\'t copy.'), { level: 'warn' }); } return; }
        close(); run(a);
      });
      ov.querySelectorAll('[data-sheet-close]').forEach((b) => b.addEventListener('click', close));
    }
    return { shortcuts, about, close, isOpen: () => !!overlay };
  })();

  /* ── macOS: the same model as the native menu bar ── */
  function nativeTemplate() {
    const accel = (s) => s ? s.replace('⌘', 'CmdOrCtrl').replace('⇧', 'Shift').replace('⌥', 'Alt').replace('←', 'Left').replace('→', 'Right') : undefined;
    const ROLE = { undo: 'undo', redo: 'redo', cut: 'cut', copy: 'copy', paste: 'paste', delete: 'delete', 'select-all': 'selectAll', 'close-window': 'close' };
    const conv = (it) => it === 'sep' ? 'sep' : ROLE[it.id] ? { role: ROLE[it.id] } : Array.isArray(it.items) ? { id: it.id, label: it.label, items: it.items.map(conv) } : { id: it.id, label: it.label, accelerator: accel(it.accel), enabled: it.enabled !== false, checked: it.checked == null ? undefined : !!it.checked };
    return model().map((t) => ({ label: t.label, items: t.items.filter((it) => it === 'sep' || !['settings', 'exit', 'about'].includes(it.id)).map(conv) }));
  }
  let nativeT = 0;
  function syncNative() { if (!IS_MAC || !APP_API()?.setNativeMenu) return; clearTimeout(nativeT); nativeT = setTimeout(() => APP_API().setNativeMenu(nativeTemplate()), 150); }
  if (IS_MAC) {
    btn && (btn.style.display = 'none');
    APP_API()?.onMenuAction?.((id) => run(id));
    syncNative();
    ['kryex:pane-toggled', 'kryex:conv-activated', 'kryex:theme-changed', 'kryex:locale-changed'].forEach((ev) => window.addEventListener(ev, syncNative));
  }
  window.addEventListener('kryex:locale-changed', () => { closeMenu(); sheets.close(); findBar.relabel(); });

  window.__kryexAppMenu = { open: openMenu, close: closeMenu, run, model, findBar, sheets, history: hist, closed, activateSession, nativeTemplate };
})();
