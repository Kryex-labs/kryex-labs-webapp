/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — real Terminal pane (node-pty + xterm.js).

   The PTYs themselves live in the Electron MAIN process (see app/src/
   pty-manager.js) — this file only ever talks to them through
   window.kryex.term.*, the same contextBridge-only pattern the rest of the
   app already uses (workspace picker, attachments, etc.). Because the
   processes are owned by main, not by this renderer, they survive a
   session switch on their own: switching away just stops RENDERING them
   here (dispose the xterm.js instance, remove its DOM node) while the
   real shell keeps running server-side; switching back re-lists what's
   alive for that conversation and reattaches, replaying the buffered
   scrollback main kept so the tab isn't blank. Only a full app quit
   actually kills the shells (see pty-manager.js's killAll(), wired to
   app 'before-quit'/'window-all-closed') — there is no way to persist a
   live OS process across that, so a restart always starts every
   conversation's terminal state empty, same as VS Code's own terminal.

   Mirrors browser.js's session-scoping shape (kryex:conv-activated
   listener, per-conv tab list) but does NOT persist tab metadata to disk
   itself — main process is already the single source of truth for "what's
   alive for conversation X" (see pty-manager.js's listForConv), so there's
   nothing here to get out of sync. */
(() => {
  const HAS_HOST = typeof window.kryex !== 'undefined' && !!window.kryex.term;
  const pane   = document.getElementById('pane-terminal');
  const tabsEl = document.getElementById('term-tabs');
  const bodyEl = document.getElementById('term-body');
  const emptyEl = document.getElementById('term-empty');
  const toggleBtn = document.getElementById('toggle-terminal');
  if (!pane || !tabsEl || !bodyEl) {
    // Silent before this — the whole module (real terminals, Run/Open,
    // AND the agent's read-only mirror log — see agentTermWrite/Focus
    // below, exposed on window.__kryexAgentTerm*) never initializes past
    // this point, and every caller elsewhere reaches it only through
    // optional chaining, so nothing else would ever indicate why. log/warn
    // aren't defined yet this early, hence the direct kryex.log/console call.
    const missing = [!pane && 'pane-terminal', !tabsEl && 'term-tabs', !bodyEl && 'term-body'].filter(Boolean).join(', ');
    window.kryex?.log?.('warn', `[terminal] setup aborted — missing required DOM element(s): ${missing}`);
    console.warn(`[terminal] setup aborted — missing required DOM element(s): ${missing}`);
    return;
  }

  const MAX_TABS = 8;   // per-conv UI cap — pty-manager's own MAX_TERMINALS is the real, app-wide ceiling

  function log(msg)  { window.kryex?.log?.('info', `[terminal] ${msg}`); }
  function warn(msg) { window.kryex?.log?.('warn', `[terminal] ${msg}`); console.warn(`[terminal] ${msg}`); }
  function escapeHtml(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

  /* Terminal tabs sit inside .term-tabs-scroll, which needs overflow-y:
     hidden for its own horizontal scrollbar — that clips the app's usual
     CSS-only [data-tip]::after tooltip (see shell.css), so tabs get a
     JS-positioned floating tooltip instead, appended straight to <body>
     where nothing can clip it. Single shared element, reused for every
     tab via event delegation on tabsEl (survives renderTabStrip's
     innerHTML rebuilds since tabsEl itself is never replaced). */
  let floatTip = null, floatTipTimer = null;
  function showFloatTip(target) {
    const text = target.getAttribute('data-tip');
    if (!text) return;
    if (!floatTip) { floatTip = document.createElement('div'); floatTip.className = 'kryex-float-tip'; document.body.appendChild(floatTip); }
    floatTip.textContent = text;
    const r = target.getBoundingClientRect();
    floatTip.style.left = '0px';
    let left = r.left;
    const maxLeft = window.innerWidth - floatTip.offsetWidth - 8;
    if (left > maxLeft) left = Math.max(8, maxLeft);
    floatTip.style.left = `${left}px`;
    floatTip.style.top = `${r.bottom + 7}px`;
    clearTimeout(floatTipTimer);
    floatTipTimer = setTimeout(() => floatTip?.classList.add('show'), 350);
  }
  function hideFloatTip() {
    clearTimeout(floatTipTimer);
    floatTip?.classList.remove('show');
  }
  tabsEl.addEventListener('mouseover', (e) => {
    const btn = e.target.closest('.term-tab[data-tip]');
    if (btn) showFloatTip(btn);
  });
  tabsEl.addEventListener('mouseout', (e) => {
    const btn = e.target.closest('.term-tab[data-tip]');
    if (btn && !btn.contains(e.relatedTarget)) hideFloatTip();
  });
  tabsEl.addEventListener('mousedown', hideFloatTip);

  /* { termId, title, cwd, alive, container, xterm, fit, pendingBuffer } —
     only ever holds tabs belonging to currentConvId; a different conv's
     tabs simply aren't in this array right now (see teardownAllForSwitch/
     restoreForConv). */
  const tabs = [];
  let activeTermId = null;
  let currentConvId = null;

  /* ── Font (Settings → Terminal → Font) ────────────────────────────────
     Renderer-only, unlike the shell (that's a real process choice the
     main/pty side owns) — font is purely how xterm.js renders, so it lives
     in localStorage same as every other UI preference in this app. Applied
     to every ALREADY-MOUNTED tab immediately on change (applyFontToAll),
     not just new ones — "realtime" means the terminal you're looking at
     right now, not the next one you happen to open. */
  const FONT_LS = 'kryexTermFont';
  const DEFAULT_FONT = { family: "'JetBrains Mono', Consolas, 'Courier New', monospace", label: 'JetBrains Mono', size: 12 };
  function loadFontPref() {
    try {
      const raw = JSON.parse(localStorage.getItem(FONT_LS) || 'null');
      if (raw && raw.family && raw.size) return raw;
    } catch {}
    return DEFAULT_FONT;
  }
  // Terminal colours per theme. Background, text and cursor are Kryex's own (the background IS the app's --bg, so
  // there's no seam between the pane and the terminal); the 16 ANSI colours are Claude Code's dark terminal palette
  // in dark mode and GitHub's light terminal palette in light mode. Every open terminal follows a theme switch.
  const DARK_TERM = {
    foreground: '#D8D8DE', cursor: '#B79CFF', selectionBackground: 'rgba(97,144,255,0.25)',
    black: '#262626',  red: '#FF3A30',       green: '#32D74B',       yellow: '#FFD014',
    blue: '#0099FF',   magenta: '#FF2C56',   cyan: '#B796FF',        white: '#A6A6A6',
    brightBlack: '#525252', brightRed: '#FF5047', brightGreen: '#32D74B', brightYellow: '#FFD014',
    brightBlue: '#0087EE',  brightMagenta: '#FF2C56', brightCyan: '#B796FF', brightWhite: '#EDEDED',
  };
  const LIGHT_TERM = {
    foreground: '#24292F', cursor: '#8250DF', selectionBackground: 'rgba(9,105,218,0.18)',
    black: '#24292F',  red: '#CF222E',       green: '#116329',       yellow: '#4D2D00',
    blue: '#0969DA',   magenta: '#8250DF',   cyan: '#1B7C83',        white: '#6E7781',
    brightBlack: '#57606A', brightRed: '#A40E26', brightGreen: '#1A7F37', brightYellow: '#633C01',
    brightBlue: '#218BFF',  brightMagenta: '#A475F9', brightCyan: '#3192AA', brightWhite: '#8C959F',
  };
  function termTheme() {
    const light = document.documentElement.dataset.theme === 'light';
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || (light ? '#F4F4F6' : '#0A0A0C');
    return { ...(light ? LIGHT_TERM : DARK_TERM), background: bg, cursorAccent: bg };
  }
  new MutationObserver(() => {
    const theme = termTheme();
    for (const t of tabs) if (t.xterm) t.xterm.options.theme = theme;
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  let fontPref = loadFontPref();
  function applyFontToAll() {
    for (const t of tabs) {
      if (!t.xterm) continue;
      t.xterm.options.fontFamily = fontPref.family;
      t.xterm.options.fontSize = fontPref.size;
      try { t.fit?.fit(); } catch { /* pane not laid out — next resize/switch fits it */ }
    }
  }
  /** `next` is a partial patch — {label, family} or {size} or both. */
  function setTerminalFont(next) {
    fontPref = { ...fontPref, ...next };
    try { localStorage.setItem(FONT_LS, JSON.stringify(fontPref)); } catch {}
    applyFontToAll();
  }
  window.__kryexSetTerminalFont = setTerminalFont;
  window.__kryexGetTerminalFont = () => fontPref;

  function findTab(id) { return id ? tabs.find(t => t.termId === id) : activeTab(); }
  function activeTab() { return tabs.find(t => t.termId === activeTermId) || null; }

  function syncEmptyState() {
    if (emptyEl) emptyEl.style.display = tabs.length ? 'none' : 'flex';
  }

  function renderTabStrip() {
    hideFloatTip();
    // Titlebar state dot — reflects "a real shell is running" independent
    // of whether the terminal pane is currently open (see shell.css's
    // .has-state). This is the one choke point every tabs mutation
    // (create/close/conv-switch restore) already routes through.
    toggleBtn?.classList.toggle('has-state', tabs.some(t => t.alive));
    const rows = tabs.map(t => {
      const tip = t.readOnly
        ? 'Live output from agent-run commands — read-only'
        : [t.cwd, t.shell ? `Shell: ${t.shell}` : ''].filter(Boolean).join('  •  ');
      return `
      <button class="term-tab${t.termId === activeTermId ? ' active' : ''}${t.readOnly ? ' term-tab-readonly' : ''}" data-term-id="${t.termId}" data-tip="${escapeHtml(tip)}">
        ${t.readOnly ? '<svg class="ico ico-xs term-tab-lock"><use href="#i-lock"/></svg>' : ''}
        <span>${escapeHtml(t.title)}${!t.alive ? ' (exited)' : ''}</span>
        <span class="term-tab-close" data-term-close="${t.termId}" title="Close">&times;</span>
      </button>`;
    }).join('');
    // Tabs scroll horizontally in their own inner strip; the + button lives
    // OUTSIDE that scroller as a fixed sibling so opening enough tabs to
    // overflow never pushes it off-screen — it was previously rendered
    // inside the same unbounded flex row as the tabs themselves, so it
    // simply vanished past the pane's right edge once there wasn't room.
    tabsEl.innerHTML =
      `<div class="term-tabs-scroll" id="term-tabs-scroll">${rows}</div>` +
      `<button class="term-tab term-tab-new" id="term-tab-new" title="New terminal"><svg class="ico ico-xs"><use href="#i-plus"/></svg></button>`;
    tabsEl.querySelectorAll('[data-term-id]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        if (e.target.closest('[data-term-close]')) return;
        switchTab(btn.dataset.termId);
      });
    });
    tabsEl.querySelectorAll('[data-term-close]').forEach(btn =>
      btn.addEventListener('click', (e) => { e.stopPropagation(); closeTab(btn.dataset.termClose); }));
    document.getElementById('term-tab-new')?.addEventListener('click', () => newTerminal());
    tabsEl.querySelector('.term-tab.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function showOnlyActive() {
    for (const t of tabs) t.container?.classList.toggle('active', t.termId === activeTermId);
  }

  /** Creates the xterm.js instance + its DOM container the first time a tab
   *  is actually shown — lazy, same reasoning as browser.js's tabs not all
   *  eagerly getting live <webview>s. No-op if already mounted. */
  function mountTerminal(t) {
    if (t.xterm || !HAS_HOST) return;
    const container = document.createElement('div');
    container.className = 'term-instance';
    container.dataset.termId = t.termId;
    bodyEl.appendChild(container);
    t.container = container;

    const term = new Terminal({
      fontFamily: fontPref.family,
      fontSize: fontPref.size,
      lineHeight: 1,
      letterSpacing: 0,
      // Dim ANSI colours (e.g. PowerShell's dark-grey parameters on our
      // near-black background) are lifted to at least 3:1 contrast so they
      // stay readable without changing the palette itself.
      minimumContrastRatio: 3,
      // Agent tab: a live DISPLAY of output the agent itself is producing
      // (see agentTermWrite below), not a real shell the user types into —
      // there's no PTY behind it to send keystrokes to. disableStdin is
      // xterm's own built-in read-only mode, not a custom keydown-blocking
      // hack, so paste/selection/scrollback all keep working normally.
      disableStdin: !!t.readOnly,
      cursorBlink: !t.readOnly,
      // Solid block, not a thin bar — a 1-2px box-shadow-outlined bar at
      // 11px font size was apparently reading as a plain white line rather
      // than a clearly violet cursor. A solid filled block leaves no room
      // for that ambiguity.
      cursorStyle: 'block',
      scrollback: 5000,
      convertEol: true,
      // Solid, exact match to the app's own --bg (not a separate near-black
      // "terminal" color, and not left to allowTransparency — that relied
      // on xterm compositing a 0-alpha background correctly, which isn't
      // reliable across renderers and was reading as flat black in
      // practice). Cursor gets its own distinct premium violet rather than
      // reusing --accent's blue, so it reads as a deliberate terminal-only
      // accent instead of a copy of the rest of the UI's link/button color.
      theme: termTheme(),
    });
    const fit = new FitAddon.FitAddon();
    term.loadAddon(fit);
    term.open(container);
    // Belt-and-suspenders: re-assert the theme once more immediately after
    // open(). Constructor-time options and post-open state have, in some
    // xterm.js versions, had ordering quirks where a color set before the
    // renderer actually attaches doesn't fully take on the first paint.
    // Setting it again through the public options setter after open() is
    // the documented way to force a real re-apply.
    term.options.theme = { ...term.options.theme };   // new object reference, so a reference-equality check in the setter can't treat this as a no-op
    t.xterm = term;
    t.fit = fit;

    // Read-only tabs have no real PTY behind t.termId ('agent-log' is a
    // constant, not a backend-issued id) — wiring these would send stdin
    // writes/resizes to a process that doesn't exist. disableStdin already
    // stops xterm from generating onData for typed keys, but this is the
    // belt-and-suspenders guard against anything else that could trigger it
    // (a paste into a selection, programmatic input, a future xterm change).
    if (!t.readOnly) {
      term.onData((data) => window.kryex.term.write(t.termId, data));
      term.onResize(({ cols, rows }) => window.kryex.term.resize(t.termId, cols, rows));
    }

    // xterm.js doesn't wire OS clipboard on its own — selecting text and
    // pressing Ctrl+C did nothing (and Ctrl+C is ALSO a real terminal
    // control character — in a genuine shell it sends SIGINT, which is why
    // it can't just unconditionally mean "copy"). Same resolution real
    // terminals use (VS Code, Windows Terminal): Ctrl+C copies the
    // selection when one exists, and only falls through to sending ^C to
    // the shell when nothing is selected. Ctrl+V / Shift+Insert paste the
    // clipboard straight into the shell either way.
    term.attachCustomKeyEventHandler((e) => {
      if (e.type !== 'keydown') return true;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key?.toLowerCase();
      if (mod && key === 'c' && term.hasSelection()) {
        navigator.clipboard?.writeText(term.getSelection()).catch(() => {});
        return false;   // swallow — don't also send ^C to the shell
      }
      if (!t.readOnly && ((mod && key === 'v') || (e.shiftKey && e.key === 'Insert'))) {
        navigator.clipboard?.readText().then((text) => { if (text) term.paste(text); }).catch(() => {});
        return false;
      }
      return true;
    });

    if (t.pendingBuffer) { term.write(t.pendingBuffer); t.pendingBuffer = null; }
    if (!t.alive) term.write('\r\n\x1b[90m[process exited]\x1b[0m\r\n');

    requestAnimationFrame(() => { try { fit.fit(); } catch { /* pane not laid out yet */ } });
  }

  async function newTerminal() {
    if (!HAS_HOST) {
      warn('real terminal unavailable — not running inside the desktop shell');
      return;
    }
    if (tabs.length >= MAX_TABS) {
      warn(`already at the ${MAX_TABS}-terminal limit for this session — close one first`);
      return;
    }
    window.__kryexShowPane?.('terminal');
    let cwd;
    try { cwd = await window.kryex.term.cwd(); } catch { cwd = ''; }
    let res;
    try {
      res = await window.kryex.term.create({ convId: currentConvId, cwd, cols: 80, rows: 24 });
    } catch (e) {
      warn(`create failed — ${e.message}`);
      return;
    }
    if (!res || res.error) {
      warn(res?.error || 'terminal create failed with no reason given');
      return;
    }
    const title = res.label || 'shell';   // the shell actually started (pwsh, cmd, zsh ...)
    const t = { termId: res.termId, title, cwd: res.cwd, shell: res.shell || '', alive: true, xterm: null, fit: null, container: null, pendingBuffer: null };
    tabs.push(t);
    activeTermId = t.termId;
    renderTabStrip();
    syncEmptyState();
    mountTerminal(t);
    showOnlyActive();
    requestAnimationFrame(() => t.xterm?.focus());
    log(`opened ${t.termId} in ${t.cwd}`);
  }

  function switchTab(id) {
    const t = findTab(id);
    if (!t || t.termId === activeTermId) return;
    activeTermId = t.termId;
    mountTerminal(t);
    showOnlyActive();
    renderTabStrip();
    requestAnimationFrame(() => { try { t.fit?.fit(); } catch {} t.xterm?.focus(); });
  }

  async function closeTab(id) {
    const idx = tabs.findIndex(t => t.termId === id);
    if (idx === -1) return;
    const [t] = tabs.splice(idx, 1);
    t.xterm?.dispose();
    t.container?.remove();
    // Read-only tabs have no real backend PTY to kill (t.termId is a
    // constant, never issued by term.create) — closing one is purely local,
    // and closing it also drops the conv's buffered agent log so it stays
    // gone until the agent runs something new.
    if (t.readOnly) {
      const cv = window.__kryexConvStore?.get(currentConvId);
      if (cv) cv.agentTermBuf = '';
    } else {
      try { await window.kryex.term.kill(t.termId); } catch { /* best-effort */ }
    }
    if (activeTermId === t.termId) {
      const next = tabs[idx] || tabs[idx - 1] || null;
      activeTermId = next ? next.termId : null;
      if (next) { mountTerminal(next); showOnlyActive(); }
    }
    renderTabStrip();
    syncEmptyState();
  }

  /* ── Session switching ─────────────────────────────────────────────── */

  function teardownAllForSwitch() {
    for (const t of tabs) { t.xterm?.dispose(); t.container?.remove(); }
    tabs.length = 0;
    activeTermId = null;
    renderTabStrip();
    syncEmptyState();
  }

  async function restoreForConv(convId) {
    if (!HAS_HOST) { renderTabStrip(); syncEmptyState(); return; }
    let list = [];
    try { list = await window.kryex.term.list(convId); } catch { list = []; }
    for (const item of list) {
      const title = item.label || 'shell';
      const t = { termId: item.termId, title, cwd: item.cwd, alive: !!item.alive,
                  xterm: null, fit: null, container: null, pendingBuffer: item.buffer || null };
      tabs.push(t);
      if (!activeTermId) activeTermId = t.termId;
    }
    // The agent's read-only log isn't a real PTY, so it never comes back
    // from term.list() above — it has to be restored from the SAME place
    // the side chat's own thread survives a session switch: a buffer kept
    // on the conv's own state (cv.agentTermBuf), replayed through the
    // existing pendingBuffer mechanism mountTerminal() already uses for
    // real PTY reattach. Without this, switching away and back to a
    // conversation silently lost every command the agent had run in it.
    const cv = window.__kryexConvStore?.get(convId);
    if (cv?.agentTermBuf) {
      const t = { termId: 'agent-log', title: 'Agent', cwd: '', alive: true, readOnly: true,
                  xterm: null, fit: null, container: null, pendingBuffer: cv.agentTermBuf };
      tabs.push(t);
      if (!activeTermId) activeTermId = t.termId;
    }
    renderTabStrip();
    syncEmptyState();
    const at = activeTab();
    if (at) { mountTerminal(at); showOnlyActive(); }
  }

  window.addEventListener('kryex:conv-activated', async (e) => {
    const nextId = e?.detail?.convId || window.__kryexCurrentConvId?.() || null;
    if (nextId === currentConvId) return;
    teardownAllForSwitch();
    currentConvId = nextId;
    if (currentConvId) await restoreForConv(currentConvId);
  });

  /* ── Live streaming from main — registered ONCE, dispatched by termId
     into whichever tab currently owns it. A tab belonging to a conv that
     isn't active right now simply isn't in `tabs`, so its data harmlessly
     has nowhere to land here — main keeps buffering it regardless (see
     pty-manager.js's pushBuffer), which is what makes reattach-with-
     scrollback work. ── */
  if (HAS_HOST) {
    window.kryex.term.onData(({ termId, data }) => {
      const t = tabs.find(x => x.termId === termId);
      if (t?.xterm) t.xterm.write(data);
    });
    window.kryex.term.onExit(({ termId, exitCode }) => {
      const t = tabs.find(x => x.termId === termId);
      if (!t) return;
      t.alive = false;
      renderTabStrip();
      t.xterm?.write(`\r\n\x1b[90m[process exited${exitCode != null ? ` (code ${exitCode})` : ''}]\x1b[0m\r\n`);
    });
  }

  document.getElementById('term-empty-new')?.addEventListener('click', () => newTerminal());

  /* ── Public API: run/open a command from a tool row's action bar ────────
     "Run" types the command AND presses Enter (execute: true); "Open in
     terminal" types it and stops (execute: false) — the user reviews or
     edits it, then presses Enter themselves. Both reuse the current active
     tab if one is alive (matches "Run in Terminal" in most editors — it
     lands in the terminal you're already looking at, not a fresh one every
     click); a dead or missing tab gets a new one first.

     NEVER the agent's read-only log tab, even if it happens to be the
     active one — agentTermFocus (below) switches to it automatically
     whenever the agent runs something, so it's very often exactly what's
     focused when the USER then clicks Run/Open on a command of their own.
     'agent-log' has no real PTY behind it (disableStdin, no onData wiring
     — see mountTerminal), so a write there silently goes nowhere: the
     button looked dead, but it was actually succeeding, just into a tab
     that can't run anything. */
  async function runOrOpenCommand(cmd, execute) {
    if (!cmd) return;
    if (!HAS_HOST) {
      warn('real terminal unavailable — not running inside the desktop shell');
      return;
    }
    let t = activeTab();
    if (t?.readOnly) t = tabs.find(x => !x.readOnly && x.alive) || null;
    if (!t || !t.alive) {
      await newTerminal();
      t = activeTab();
      if (!t || !t.alive) return;   // newTerminal() already logged why
    } else {
      window.__kryexShowPane?.('terminal');
      switchTab(t.termId);
    }
    // mountTerminal()/xterm creation is synchronous, but give the pane a
    // frame to actually be visible/focused before writing — matches
    // newTerminal()'s own post-mount focus() timing.
    requestAnimationFrame(() => {
      window.kryex.term.write(t.termId, cmd + (execute ? '\r' : ''));
      t.xterm?.focus();
    });
  }
  window.__kryexRunInTerminal = (cmd) => runOrOpenCommand(cmd, true);
  window.__kryexOpenInTerminal = (cmd) => runOrOpenCommand(cmd, false);

  /* ── Agent terminal visibility ────────────────────────────────────────
     Settings → Terminal → "Agent terminal visibility": when on, every
     run_command the agent executes gets mirrored live into ONE read-only
     tab (not a tab per call — an ongoing log, same idea as a CI console).
     No real PTY backs it: the actual command already runs server-side in
     code_agent.py and streams back as tool_progress events (see
     _exec_run_command) — this tab is purely a DISPLAY for that stream,
     which is why it can't accept input (see disableStdin above) and why
     closing/killing it is just local cleanup, no backend call. */
  const AGENT_VIS_LS = 'kryexAgentTermVisible';
  function agentTermEnabled() {
    try { return localStorage.getItem(AGENT_VIS_LS) !== '0'; } catch { return true; }   // on by default, matches the settings mock's aria-checked="true"
  }
  function ensureAgentTab() {
    let t = tabs.find(x => x.readOnly);
    if (t) return t;
    t = { termId: 'agent-log', title: 'Agent', cwd: '', alive: true, readOnly: true,
          xterm: null, fit: null, container: null, pendingBuffer: null };
    tabs.push(t);
    renderTabStrip();
    syncEmptyState();
    return t;
  }
  /** `convId` lets a caller write into a conversation's log even when it
   *  isn't the one currently on screen — the buffer still needs updating
   *  (so switching to it later shows what happened), the visible tabs just
   *  don't, exactly like a background conversation's main transcript
   *  keeps streaming into its own detached .stream-inner while hidden. */
  function agentTermWrite(text, convId) {
    if (!HAS_HOST) { warn('agent write skipped — no desktop host (window.kryex.term unavailable)'); return; }
    if (!agentTermEnabled()) { log('agent write skipped — visibility setting is off'); return; }
    if (!text) return;
    const cv = window.__kryexConvStore?.get(convId || currentConvId);
    if (cv) {
      // Bounded: a long-running command could otherwise grow this without
      // limit for the life of the app. Keep the most recent output.
      const MAX_AGENT_TERM_CHARS = 500_000;
      const buf = (cv.agentTermBuf || '') + text;
      cv.agentTermBuf = buf.length > MAX_AGENT_TERM_CHARS ? buf.slice(buf.length - MAX_AGENT_TERM_CHARS) : buf;
    }
    else log(`agent write: no conv found for ${convId || currentConvId} — buffer not persisted`);
    if (convId && convId !== currentConvId) {
      log(`agent write: buffered for background conv ${convId} (current is ${currentConvId}) — not rendered live`);
      return;
    }
    const t = ensureAgentTab();
    mountTerminal(t);
    t.xterm?.write(text);
  }
  /** Called once, at the START of a run_command (see the tool_call hook
   *  in stream.js) — NOT on every output line, or a command producing
   *  output every few hundred ms would keep yanking the user back to this
   *  tab even after they'd deliberately switched away to look at
   *  something else. "Show a read-only tab" (the setting's own wording)
   *  means it actually becomes the visible one when the agent starts
   *  doing something, not just an entry sitting unfocused in the strip
   *  behind whatever tab the user already had open. */
  function agentTermFocus(convId) {
    if (!HAS_HOST) { warn('agent focus skipped — no desktop host (window.kryex.term unavailable)'); return; }
    if (!agentTermEnabled()) { log('agent focus skipped — visibility setting is off'); return; }
    if (convId && convId !== currentConvId) {
      // A background conv's activity shouldn't steal focus from whatever
      // the user is actually looking at.
      log(`agent focus skipped — ${convId} isn't the active conv (current is ${currentConvId})`);
      return;
    }
    const t = ensureAgentTab();
    window.__kryexShowPane?.('terminal');
    if (activeTermId !== t.termId) switchTab(t.termId);
    else { mountTerminal(t); showOnlyActive(); }
  }
  window.__kryexAgentTermWrite = agentTermWrite;
  window.__kryexAgentTermFocus = agentTermFocus;
  window.__kryexAgentTermEnabled = agentTermEnabled;
  // The settings toggle calls this to flip the setting live — no restart,
  // no page reload. Turning it off does NOT close an already-open tab or
  // discard its buffer (that's the user's own call via the tab's own close
  // button); it only stops NEW output from being mirrored in.
  window.__kryexSetAgentTermEnabled = (on) => {
    try { localStorage.setItem(AGENT_VIS_LS, on ? '1' : '0'); } catch {}
  };

  // Vertical mouse-wheel scrolls the (horizontal) tab strip — a normal
  // trackpad/wheel gesture over a row of tabs, not just click-dragging the
  // thin scrollbar thumb. Delegated on the stable outer #term-tabs (never
  // replaced by renderTabStrip's innerHTML rewrites), routed to whichever
  // #term-tabs-scroll child currently exists.
  tabsEl.addEventListener('wheel', (e) => {
    const scroller = document.getElementById('term-tabs-scroll');
    if (!scroller || scroller.scrollWidth <= scroller.clientWidth) return;
    e.preventDefault();
    scroller.scrollLeft += e.deltaY || e.deltaX;
  }, { passive: false });

  // Re-fit the active terminal whenever the pane itself changes size —
  // dock resizer drags, pane maximize/restore, window resize. xterm needs
  // an explicit fit() call; it doesn't reflow on its own like a webview.
  const ro = new ResizeObserver(() => {
    const t = activeTab();
    if (t?.fit) { try { t.fit.fit(); } catch { /* ignore mid-transition layout thrash */ } }
  });
  ro.observe(bodyEl);

  renderTabStrip();
  syncEmptyState();
})();
