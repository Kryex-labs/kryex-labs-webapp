/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Prototype interaction layer
   Tab switching · sidebar/dock toggles · drag-resize · popovers ·
   settings overlay · command palette · theme · live timer · shortcuts
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const $  = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const app = $('#app');
  const escHtml = (s) => String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* Shared by every "managed" switch (Agent terminal visibility, Use
     pointer cursor, …) that paints its own state via inline style instead
     of trusting the [aria-checked] CSS attribute selector alone. The
     FIRST version of this hardcoded raw hex (#6190FF/#3a3a44) — which is
     literally dark theme's own --accent/--surface-4 values baked in as
     constants. On light theme that painted a dark-theme-colored switch
     into a light page: wrong accent blue, and an off-state background
     dark enough that the (correctly theme-aware) dot sitting on top of it
     lost most of its contrast — which is exactly "the border disappears"
     and "not clickable" it looked like. Reading the LIVE computed custom
     properties instead means this adapts to whatever theme is actually
     active, including a future one neither of us has thought of yet. */
  function paintManagedSwitch(sw, label, on) {
    const cs = getComputedStyle(document.documentElement);
    const v = (name) => cs.getPropertyValue(name).trim();
    sw.style.background = on ? v('--accent') : v('--surface-4');
    sw.style.setProperty('--sw-dot-x', on ? '14px' : '0px');
    if (label) {
      label.textContent = on ? 'ON' : 'OFF';
      label.style.color = on ? v('--ok') : v('--text-4');
    }
  }

  /* ── Column resize shared math ─────────────────────────────────────────
     Sidebar and dock both eat into the same finite width. Each resize must
     leave the center pane at least MIN_CENTER wide, or the layout silently
     overflows the window (content gets clipped off-screen). Defined early
     (before the dock/pane section below) because opening a pane can ALSO
     newly violate this floor with no drag involved — e.g. the file-viewer
     pane's default width plus an already-narrow window could leave center
     squeezed well under MIN_CENTER, which used to go uncorrected until the
     next real 'resize' event fired (often never, in a fixed-size desktop
     window) — that silent squeeze is what read as "dragging stops working /
     the dock stretch overlaps the middle session". clampDockWidth() below
     is the fix: called after every pane toggle, not just window resizes. */
  // Center-column floor. Deliberately small so the dock (file viewer,
  // browser, terminal) can be dragged WIDE — pushed almost to the window
  // edge like Claude's canvas, leaving just enough chat column to stay
  // usable — instead of stopping "mid" the way a conservative 360 floor did.
  // 200 matches the sidebar's own minimum, so dragging the dock resizer can
  // genuinely push it to its physical limit rather than stopping early.
  const MIN_CENTER = 200;
  const CHROME_W = 36;   // .main side padding (8+8) + two gap-resizers (8+8)
  function currentSidebarW() {
    const sb = $('.sidebar');
    return app.classList.contains('sidebar-collapsed') || !sb ? 0 : sb.offsetWidth;
  }
  function currentDockW() {
    const dk = $('#dock');
    // In the shared layout (the chat is one of its cells) the dock is the whole area, not a strip beside the chat:
    // count about one panel's worth so the sidebar's own limit stays sensible.
    if (app.classList.contains('layout-unified')) return 300;
    return app.classList.contains('dock-hidden') || !dk ? 0 : dk.offsetWidth;
  }
  function maxDockW(sidebarW) {
    return Math.max(300, window.innerWidth - sidebarW - MIN_CENTER - CHROME_W);
  }
  function maxSidebarW(dockW) {
    return Math.max(200, window.innerWidth - dockW - MIN_CENTER - CHROME_W);
  }
  // With 2+ side-by-side dock columns, letting the WHOLE dock claim the
  // same "almost the whole window" ceiling that's deliberately allowed for
  // a single wide pane (MIN_CENTER's own comment above) leaves chat
  // squeezed to a sliver next to two full-width columns — opening a 3rd/
  // 4th pane shouldn't itself eat further into chat's share just because
  // the dock happened to already be dragged wide for a single-pane view.
  // Single-column behavior is untouched; this only tightens the ceiling
  // once there's more than one column, capping the dock to a fixed
  // proportion of the available width so chat keeps a real, guaranteed
  // share regardless of how wide the dock was left at.
  const MULTI_COL_DOCK_FRAC = 0.5;
  // Five or more panels get a third column (like Claude Code) instead of stacking 3–4 deep: the chat gives up room
  // for it, down to this width -- still a readable conversation.
  const CHAT_MIN_3COL = 350;
  function maxDockWForCols(sidebarW, nCols) {
    const base = maxDockW(sidebarW);
    if (nCols < 2) return base;
    const avail = window.innerWidth - sidebarW - CHROME_W;
    const half = avail * MULTI_COL_DOCK_FRAC;
    return Math.max(300, Math.min(base, nCols >= 3 ? Math.max(half, avail - CHAT_MIN_3COL) : half));
  }
  // Shrinks (never grows) the dock down to whatever the CURRENT window/
  // sidebar size actually allows. Idempotent and cheap enough to call after
  // any layout-affecting action, not just an active drag. nCols defaults to
  // 1 (the plain single-column ceiling) for callers that don't track it.
  function clampDockWidth(nCols) {
    const dk = $('#dock');
    if (!dk || app.classList.contains('dock-hidden') || app.classList.contains('layout-unified')) return;
    const cap = maxDockWForCols(currentSidebarW(), nCols || 1);
    if (dk.offsetWidth > cap) { dk.style.setProperty('--dock-w', cap + 'px'); dk.style.width = cap + 'px'; }
  }

  /* ── Theme ─────────────────────────────────────────────────────────── */
  // Previously reset to dark on every single launch — data-theme="dark" was
  // just a static HTML default nothing ever read from or wrote back to.
  // Persisted now so the choice actually sticks; the titlebar icon and the
  // Settings → Appearance cards below both go through applyTheme() so they
  // can never fall out of sync with each other.
  //
  // Two data attributes on <html>, deliberately distinct: data-theme-pref
  // is what the USER chose ('system' | 'dark' | 'light') — the tokens.css
  // dark/light blocks never key off this, only off data-theme, which is
  // the RESOLVED value actually driving colors. 'system' is a pref, never
  // a resolved value — every token rule stays a plain two-state switch.
  const THEME_LS = 'kryexTheme';
  const themeMedia = window.matchMedia?.('(prefers-color-scheme: dark)');
  function resolveTheme(pref) {
    if (pref === 'system') return themeMedia?.matches ? 'dark' : 'light';
    return pref === 'light' ? 'light' : 'dark';
  }
  function applyTheme(pref) {
    document.documentElement.dataset.themePref = pref;
    document.documentElement.dataset.theme = resolveTheme(pref);
    try { localStorage.setItem(THEME_LS, pref); } catch {}
  }
  function loadThemePref() {
    try { return localStorage.getItem(THEME_LS) || 'dark'; } catch { return 'dark'; }
  }
  applyTheme(loadThemePref());
  // Live-follow the OS while "System" is selected — a change mid-session
  // (someone's OS auto-switches at sunset, say) shouldn't need a restart.
  themeMedia?.addEventListener?.('change', () => {
    if (document.documentElement.dataset.themePref === 'system') applyTheme('system');
  });
  // A simple binary toggle — clicking it while "System" is active breaks
  // OUT of system-follow into an explicit choice, same as manually
  // overriding any "auto" setting anywhere else. Kept as a standalone
  // function (not inlined into a button listener) because it has two
  // callers: the command palette's "Toggle light/dark theme" entry, and
  // formerly a dedicated titlebar icon — removed from the titlebar (the
  // full picker now lives in Settings → Appearance) but the function
  // itself, and the palette's access to it, stay intact.
  function toggleTheme() {
    const current = resolveTheme(document.documentElement.dataset.themePref || 'dark');
    applyTheme(current === 'dark' ? 'light' : 'dark');
  }
  $('#toggle-theme')?.addEventListener('click', toggleTheme);
  // Command palette (universal-search.js) runs these as actions.
  window.__kryexToggleTheme = toggleTheme;
  window.__kryexSetTheme = applyTheme;
  window.__kryexThemePref = () => document.documentElement.dataset.themePref || 'dark';

  /* ── Reduce motion (Settings → Appearance → Preferences) ─────────────
     Global, blunt, and deliberately so: near-zero durations rather than
     `animation: none` (0ms) — some code waits on transitionend/animationend
     firing, and a true 0-duration animation can skip that event entirely
     in some engines, so a literal `none` risked silently breaking whatever
     was listening. This still reads as "instant" to a user, which is the
     actual accessibility goal. */
  const MOTION_LS = 'kryexReduceMotion';
  const motionMedia = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  function resolveMotion(pref) {
    if (pref === 'system') return motionMedia?.matches ? 'on' : 'off';
    return pref === 'on' ? 'on' : 'off';
  }
  function applyMotion(pref) {
    document.documentElement.dataset.reduceMotionPref = pref;
    document.documentElement.dataset.reduceMotion = resolveMotion(pref);
    try { localStorage.setItem(MOTION_LS, pref); } catch {}
  }
  function loadMotionPref() {
    try { return localStorage.getItem(MOTION_LS) || 'system'; } catch { return 'system'; }
  }
  applyMotion(loadMotionPref());
  motionMedia?.addEventListener?.('change', () => {
    if (document.documentElement.dataset.reduceMotionPref === 'system') applyMotion('system');
  });
  window.__kryexReduceMotionPref = () => document.documentElement.dataset.reduceMotionPref || 'system';
  window.__kryexSetReduceMotion = applyMotion;

  /* ── Pointer cursor (Settings → Appearance → Preferences) ────────────
     On by default (matches how every button already renders today) — this
     is an opt-OUT for someone who prefers a plainer, more "native app"
     feel without hover-affordance cursors on the main interactive
     surfaces (buttons, tabs, popovers, nav items). Not literally every
     clickable pixel in the app — text inputs and resize handles keep
     their own semantic cursors regardless, which is correct: this
     preference is about button/link affordance cursors, not cursor
     semantics generally. */
  const POINTER_LS = 'kryexPointerCursor';
  function pointerCursorEnabled() {
    try { return localStorage.getItem(POINTER_LS) !== '0'; } catch { return true; }
  }
  function setPointerCursor(on) {
    document.documentElement.dataset.pointerCursor = on ? 'on' : 'off';
    try { localStorage.setItem(POINTER_LS, on ? '1' : '0'); } catch {}
  }
  setPointerCursor(pointerCursorEnabled());
  window.__kryexPointerCursorEnabled = pointerCursorEnabled;
  window.__kryexSetPointerCursor = setPointerCursor;

  /* ── UI font size (Settings → Appearance → Preferences) ───────────────
     Scales the 5 --fs-* tokens proportionally from their tokens.css
     defaults via inline :root overrides — tokens.css itself is never
     edited, so this is fully reversible (removing the inline properties
     restores the exact shipped defaults) and every component that already
     reads var(--fs-*) picks up the change with no per-component work. */
  const UI_FONT_LS = 'kryexUiFontScale';
  const UI_FONT_BASE = { caption: 11.5, ui: 12.5, body: 13.5, title: 15, display: 19 };
  const UI_FONT_DEFAULT = UI_FONT_BASE.ui;   // the dial the Settings UI shows/steps
  function applyUiFontScale(px) {
    const scale = px / UI_FONT_DEFAULT;
    const root = document.documentElement.style;
    for (const [key, base] of Object.entries(UI_FONT_BASE)) {
      root.setProperty(`--fs-${key}`, (base * scale).toFixed(2) + 'px');
    }
    try { localStorage.setItem(UI_FONT_LS, String(px)); } catch {}
  }
  function loadUiFontScale() {
    try { const v = parseFloat(localStorage.getItem(UI_FONT_LS)); return Number.isFinite(v) ? v : UI_FONT_DEFAULT; }
    catch { return UI_FONT_DEFAULT; }
  }
  let uiFontScalePx = loadUiFontScale();
  applyUiFontScale(uiFontScalePx);
  window.__kryexGetUiFontScale = () => uiFontScalePx;
  window.__kryexBumpUiFontScale = (delta) => {
    uiFontScalePx = Math.max(10, Math.min(16, uiFontScalePx + delta));
    applyUiFontScale(uiFontScalePx);
  };

  /* ── UI / Code font family (Settings → Appearance → Preferences) ──────
     Two independent pickers, not one — a UI font (this app's chrome text)
     and a Code font (--font-mono, everything monospace: chat code blocks,
     the file viewer, command chips). Every entry's stack leads with the
     REAL font name and falls back to a safe generic — a font not actually
     installed on this machine just silently steps down to the fallback
     rather than rendering blank, same principle as the terminal font
     picker's own chains. The list itself is curated to fonts that ship
     with Windows by default (this app's confirmed target), not an
     exhaustive scan of the machine — querying installed fonts for real
     (the Local Font Access API) needs its own permission prompt and isn't
     reliably available in every Electron/Chromium build, which made it
     too fragile a foundation for something this visible. */
  const UI_FONT_FAMILY_LS = 'kryexUiFontFamily';
  const UI_FONT_FAMILIES = [
    { id: 'inter',  label: 'Inter (default)', stack: `"Inter", "Segoe UI Variable", "Segoe UI", system-ui, sans-serif` },
    { id: 'system', label: 'System default',  stack: `system-ui, "Segoe UI", -apple-system, sans-serif` },
    { id: 'agency-fb',       label: 'Agency FB',            stack: `"Agency FB", sans-serif` },
    { id: 'arial',           label: 'Arial',                stack: `Arial, Helvetica, sans-serif` },
    { id: 'arial-black',     label: 'Arial Black',           stack: `"Arial Black", Arial, sans-serif` },
    { id: 'arial-rounded',   label: 'Arial Rounded MT Bold', stack: `"Arial Rounded MT Bold", Arial, sans-serif` },
    { id: 'bahnschrift',     label: 'Bahnschrift',          stack: `Bahnschrift, "Segoe UI", sans-serif` },
    { id: 'baskerville',     label: 'Baskerville Old Face', stack: `"Baskerville Old Face", Georgia, serif` },
    { id: 'book-antiqua',    label: 'Book Antiqua',         stack: `"Book Antiqua", Georgia, serif` },
    { id: 'bookman',         label: 'Bookman Old Style',    stack: `"Bookman Old Style", Georgia, serif` },
    { id: 'calibri',         label: 'Calibri',              stack: `Calibri, "Segoe UI", sans-serif` },
    { id: 'cambria',         label: 'Cambria',              stack: `Cambria, Georgia, serif` },
    { id: 'candara',         label: 'Candara',              stack: `Candara, "Segoe UI", sans-serif` },
    { id: 'century-gothic',  label: 'Century Gothic',       stack: `"Century Gothic", sans-serif` },
    { id: 'comic-sans',      label: 'Comic Sans MS',        stack: `"Comic Sans MS", cursive, sans-serif` },
    { id: 'constantia',      label: 'Constantia',           stack: `Constantia, Georgia, serif` },
    { id: 'corbel',          label: 'Corbel',               stack: `Corbel, "Segoe UI", sans-serif` },
    { id: 'franklin-gothic', label: 'Franklin Gothic Medium', stack: `"Franklin Gothic Medium", Arial, sans-serif` },
    { id: 'garamond',        label: 'Garamond',             stack: `Garamond, Georgia, serif` },
    { id: 'georgia',         label: 'Georgia',              stack: `Georgia, serif` },
    { id: 'impact',          label: 'Impact',               stack: `Impact, "Arial Black", sans-serif` },
    { id: 'lucida-sans',     label: 'Lucida Sans Unicode',  stack: `"Lucida Sans Unicode", "Lucida Sans", sans-serif` },
    { id: 'segoe-ui',        label: 'Segoe UI',             stack: `"Segoe UI", system-ui, sans-serif` },
    { id: 'segoe-print',     label: 'Segoe Print',          stack: `"Segoe Print", "Segoe UI", sans-serif` },
    { id: 'tahoma',          label: 'Tahoma',               stack: `Tahoma, "Segoe UI", sans-serif` },
    { id: 'times-new-roman', label: 'Times New Roman',      stack: `"Times New Roman", Times, serif` },
    { id: 'trebuchet',       label: 'Trebuchet MS',         stack: `"Trebuchet MS", sans-serif` },
    { id: 'verdana',         label: 'Verdana',              stack: `Verdana, "Segoe UI", sans-serif` },
  ];
  function applyUiFontFamily(id) {
    const found = UI_FONT_FAMILIES.find(f => f.id === id) || UI_FONT_FAMILIES[0];
    document.documentElement.style.setProperty('--font-ui', found.stack);
    try { localStorage.setItem(UI_FONT_FAMILY_LS, found.id); } catch {}
  }
  function loadUiFontFamily() {
    try { return localStorage.getItem(UI_FONT_FAMILY_LS) || 'inter'; } catch { return 'inter'; }
  }
  let uiFontFamilyId = loadUiFontFamily();
  applyUiFontFamily(uiFontFamilyId);
  window.__kryexGetUiFontFamily = () => UI_FONT_FAMILIES.find(f => f.id === uiFontFamilyId) || UI_FONT_FAMILIES[0];
  window.__kryexListUiFontFamilies = () => UI_FONT_FAMILIES;
  window.__kryexSetUiFontFamily = (id) => {
    uiFontFamilyId = UI_FONT_FAMILIES.some(f => f.id === id) ? id : 'inter';
    applyUiFontFamily(uiFontFamilyId);
  };

  // Code font — a SEPARATE list, monospace-only (a UI font like Georgia
  // would make code unreadable), driving --font-mono: every chat code
  // block, the file viewer, and command chips all read that one variable.
  const CODE_FONT_FAMILY_LS = 'kryexCodeFontFamily';
  const CODE_FONT_FAMILIES = [
    { id: 'jetbrains', label: 'JetBrains Mono (default)', stack: `"JetBrains Mono", "Cascadia Code", Consolas, monospace` },
    { id: 'code-system', label: 'System monospace', stack: `ui-monospace, Consolas, monospace` },
    { id: 'cascadia-code', label: 'Cascadia Code', stack: `"Cascadia Code", Consolas, monospace` },
    { id: 'cascadia-mono', label: 'Cascadia Mono',  stack: `"Cascadia Mono", Consolas, monospace` },
    { id: 'consolas',      label: 'Consolas',       stack: `Consolas, monospace` },
    { id: 'courier-new',   label: 'Courier New',    stack: `"Courier New", Courier, monospace` },
    { id: 'lucida-console', label: 'Lucida Console', stack: `"Lucida Console", Consolas, monospace` },
  ];
  function applyCodeFontFamily(id) {
    const found = CODE_FONT_FAMILIES.find(f => f.id === id) || CODE_FONT_FAMILIES[0];
    document.documentElement.style.setProperty('--font-mono', found.stack);
    try { localStorage.setItem(CODE_FONT_FAMILY_LS, found.id); } catch {}
  }
  function loadCodeFontFamily() {
    try { return localStorage.getItem(CODE_FONT_FAMILY_LS) || 'jetbrains'; } catch { return 'jetbrains'; }
  }
  let codeFontFamilyId = loadCodeFontFamily();
  applyCodeFontFamily(codeFontFamilyId);
  window.__kryexGetCodeFontFamily = () => CODE_FONT_FAMILIES.find(f => f.id === codeFontFamilyId) || CODE_FONT_FAMILIES[0];
  window.__kryexListCodeFontFamilies = () => CODE_FONT_FAMILIES;
  window.__kryexSetCodeFontFamily = (id) => {
    codeFontFamilyId = CODE_FONT_FAMILIES.some(f => f.id === id) ? id : 'jetbrains';
    applyCodeFontFamily(codeFontFamilyId);
  };

  /* ── Sidebar & dock toggles ────────────────────────────────────────── */
  const toggleSidebar = () => app.classList.toggle('sidebar-collapsed');
  $('#toggle-sidebar').addEventListener('click', toggleSidebar);
  window.__kryexToggleSidebar = toggleSidebar;

  /* ── Unified dock: Browser / Terminal / Memory / Processes ──────────
     One shared docked area for anything that can be shown alongside the
     agent — not a separate floating-panel mechanism per feature. Whichever
     panes are toggled "on" stack vertically inside the SAME dock, with a
     resizer dynamically inserted between each adjacent visible pair. */
  const dock = $('#dock');
  const PANE_ORDER = ['browser', 'terminal', 'memory', 'processes', 'subagents', 'fileviewer', 'changes', 'plan', 'artifacts', 'sidechat'];
  const paneEls = {
    browser: $('#pane-browser'), terminal: $('#pane-terminal'),
    memory: $('#pane-memory'), processes: $('#pane-processes'),
    subagents: $('#pane-subagents'),
    fileviewer: $('#pane-fileviewer'),
    changes: $('#pane-changes'),
    plan: $('#pane-plan'),
    artifacts: $('#pane-artifacts'),
    // The side chat's DOCKED home. A first-class pane rather than an
    // element side-chat.js parks in the dock itself: rebuildDockLayout
    // rebuilds the dock's children from PANE_ORDER on every pane
    // open/close, so anything not registered here gets displaced the
    // moment an unrelated pane is toggled — which is exactly what pushed
    // the docked side chat into a corner.
    sidechat: $('#pane-sidechat'),
  };

  function visiblePaneKeys() {
    return PANE_ORDER.filter(k => paneEls[k] && paneEls[k].style.display !== 'none');
  }

  // Any drag-resize (row/dock/sidebar) that crosses over the Browser pane's
  // <webview>/<iframe> stops receiving mousemove the instant the cursor
  // enters it — the guest is a genuinely separate surface (its own compositor
  // layer for <webview>, its own document for <iframe>) that swallows the
  // event before the outer document ever sees it. That's why the drag looked
  // "stuck" only over the live page and un-stuck the moment the cursor left
  // it for plain window chrome. Fix: make every browser guest pointer-
  // transparent for the duration of ANY drag, so mousemove always reaches
  // the listener on `document` no matter where the cursor crosses.
  function beginResizeGuard() { document.body.classList.add('kx-resizing'); }
  function endResizeGuard() { document.body.classList.remove('kx-resizing'); }
  window.__kryexBeginResizeGuard = beginResizeGuard;   // other files' drags (file viewer) use the same guard
  window.__kryexEndResizeGuard = endResizeGuard;
  // Safety net: the window losing focus mid-drag (Alt+Tab, a system dialog) never delivers the release, which left the
  // drag following the mouse. End it as if released.
  window.addEventListener('blur', () => {
    if (!document.body.classList.contains('kx-resizing')) return;
    document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    endResizeGuard();
  });

  function makeRowResizer(paneA, paneB) {
    const r = document.createElement('div');
    r.className = 'row-resizer';
    r.addEventListener('mousedown', e => {
      e.preventDefault();
      r.classList.add('dragging');
      beginResizeGuard();   // see header comment on beginResizeGuard below
      const aStart = paneA.getBoundingClientRect().height;
      const bStart = paneB.getBoundingClientRect().height;
      const pairHeight = aStart + bStart;
      const startY = e.clientY;
      const move = ev => {
        const dy = ev.clientY - startY;
        const newA = Math.min(Math.max(aStart + dy, pairHeight * 0.15), pairHeight * 0.85);
        const fracA = newA / pairHeight;
        paneA.style.flex = `1 1 ${(fracA * 100).toFixed(1)}%`;
        paneB.style.flex = `1 1 ${((1 - fracA) * 100).toFixed(1)}%`;
      };
      const up = () => {
        r.classList.remove('dragging');
        endResizeGuard();
        document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up);
      };
      document.addEventListener('mousemove', move);
      document.addEventListener('mouseup', up);
    });
    return r;
  }

  // Up to MAX_PER_COL panes stack in one column (resized against each
  // other via .row-resizer, exactly as the dock always worked); the next
  // pane beyond that starts a new column alongside the first, resized
  // against ITS neighbor column via .dock-col-resizer — matching a real
  // tiling layout (Claude Code Desktop's own dock) instead of cramming
  // every open pane into one ever-shrinking vertical stack.
  const MAX_PER_COL = 2;
  // Column wrapper pool — created lazily, HIDDEN (not removed) when not
  // currently needed, and never recreated. Column count changes often (any
  // pane open/close), and recreating wrapper divs would force every pane
  // inside them through insertBefore into a brand-new parent on every such
  // change — exactly the kind of unnecessary reparent the comment below
  // already had to fix once for the browser <webview>. Reusing the same
  // wrapper nodes keeps a pane's parent stable whenever its column
  // assignment doesn't actually change.
  let dockCols = [];
  // initialPct only matters the FIRST time column i is ever created — see
  // rebuildDockLayout's comment on why existing columns never get their
  // flex-basis touched again after that.
  function ensureDockCol(i, initialPct) {
    if (dockCols[i]) return dockCols[i];
    const col = document.createElement('div');
    col.className = 'dock-col';
    col.style.flex = `1 1 ${initialPct}%`;
    dockCols[i] = col;
    return col;
  }

  function makeColResizer(colA, colB) {
    const r = document.createElement('div');
    r.className = 'dock-col-resizer';
    r.addEventListener('mousedown', e => {
      e.preventDefault();
      r.classList.add('dragging');
      beginResizeGuard();
      const aStart = colA.getBoundingClientRect().width;
      const bStart = colB.getBoundingClientRect().width;
      const pairWidth = aStart + bStart;
      const startX = e.clientX;
      const move = ev => {
        const dx = ev.clientX - startX;
        const newA = Math.min(Math.max(aStart + dx, pairWidth * 0.2), pairWidth * 0.8);
        const fracA = newA / pairWidth;
        colA.style.flex = `1 1 ${(fracA * 100).toFixed(1)}%`;
        colB.style.flex = `1 1 ${((1 - fracA) * 100).toFixed(1)}%`;
      };
      const up = () => {
        r.classList.remove('dragging');
        endResizeGuard();
        document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up);
      };
      document.addEventListener('mousemove', move);
      document.addEventListener('mouseup', up);
    });
    return r;
  }

  // Set whenever the number of COLUMNS actually changes — a fresh column
  // appearing or an existing one disappearing — so rebuildDockLayout below
  // knows to reset every column back to an even split right then. Any
  // OTHER rebuild (a pane toggling inside an already-existing column,
  // switching conversations, etc.) leaves widths alone, so a manual
  // column-resizer drag survives until the column count itself changes.
  let lastColCount = 0;

  /* The panes' arrangement: columns of pane keys the person arranged (drag a pane by its header, or its Layout
     menu), remembered across launches, plus which side of the chat the dock sits on. Until they arrange anything
     (layout.cols null) panes group automatically, as they always have: in PANE_ORDER, MAX_PER_COL per column. A pane
     opened that isn't placed yet joins the last column with room, or a new column. */
  const LAYOUT_LS = 'kryexDockLayout';
  let layout = { cols: null, side: 'right' };
  try { layout = { ...layout, ...(JSON.parse(localStorage.getItem(LAYOUT_LS) || '{}') || {}) }; } catch {}
  if (layout.cols && !Array.isArray(layout.cols)) layout.cols = null;
  function saveLayout() { try { localStorage.setItem(LAYOUT_LS, JSON.stringify(layout)); } catch {} }
  /* The chat is a cell of the layout too, once the person puts a panel beside / above / below it ('chat' in
     layout.cols): the dock then stops being a fixed strip beside the chat and the whole area next to the sidebar is
     one arrangement of columns (layout-unified). Without 'chat' in the arrangement it's the classic layout: the chat
     in the middle, the dock on its left or right. Reset layout goes back to that. */
  const centerEl = $('.center');
  const centerHome = { parent: centerEl?.parentElement, next: $('#dock-resizer') };
  const chatInLayout = () => !!(layout.cols && layout.cols.some(c => c.includes('chat')));
  const cellEl = (k) => (k === 'chat' ? centerEl : paneEls[k]);
  // The chat starts with a bigger share than a panel; the browser too (pages need room), a bit less.
  const cellWeight = (k) => (k === 'chat' ? 2 : k === 'browser' ? 1.5 : 1);
  /* The dock is a grid like Claude Code's. Two panels per column: 3–4 panels make two columns (4 = a 2×2 grid), 5–6
     make three columns -- the chat gives up width for the third (down to CHAT_MIN_3COL) -- rather than stacking 3–4
     panels in one column where none of them has room. Only when the window can't fit more readable columns do
     panels stack deeper. Panels never keep adding columns until each one is a sliver. */
  const DOCK_MAX_COLS = 3;
  const GRID_COL_MIN_W = 230;                                      // narrowest column that still reads well (headers fold into ⋯ below that)
  function dockMaxCols() {
    if (chatInLayout()) return 3;                                 // the chat is one of the cells
    const sb = currentSidebarW();
    for (let n = DOCK_MAX_COLS; n > 1; n--) if (maxDockWForCols(sb, n) >= n * GRID_COL_MIN_W) return n;
    return 1;
  }
  // Columns a set of panels should use: two per column, within what fits.
  const wantCols = (n, limit) => Math.max(1, Math.min(limit, Math.ceil(n / MAX_PER_COL)));
  // A saved arrangement whose columns stack 3+ panels while the window has room for more columns: spread the extra
  // panels into new columns for this render (the saved arrangement itself stays as the person left it).
  function spreadColumns(cols, limit) {
    const out = cols.map(c => c.slice());
    const n = out.reduce((a, c) => a + c.filter(k => k !== 'chat').length, 0);
    const hasChat = out.some(c => c.includes('chat')) ? 1 : 0;      // the chat's own column counts toward the limit
    while (out.length < wantCols(n, limit - hasChat) + hasChat) {
      let tall = -1;
      out.forEach((c, i) => { if (!c.includes('chat') && c.length > MAX_PER_COL && (tall < 0 || c.length > out[tall].length)) tall = i; });
      if (tall < 0) break;
      out.splice(tall + 1, 0, out[tall].splice(Math.ceil(out[tall].length / 2)));   // split the tallest column in half
    }
    return out;
  }
  // Folds columns beyond the limit into the remaining ones (each extra panel joins the shortest column), so a saved
  // three-column arrangement still fits a smaller window — without overwriting what the person arranged.
  function foldColumns(cols, limit) {
    const out = cols.map(c => c.slice());
    while (out.length > limit) {
      const extra = out.splice(out.findLastIndex(c => !c.includes('chat')), 1)[0] || out.pop();
      for (const k of extra) {
        let best = -1;
        out.forEach((c, i) => { if (!c.includes('chat') && (best < 0 || c.length < out[best].length)) best = i; });
        (best >= 0 ? out[best] : out[0]).push(k);
      }
    }
    return out;
  }
  function layoutGroups(vis) {
    if (chatInLayout()) vis = [...vis, 'chat'];
    const limit = dockMaxCols();
    if (!layout.cols) {
      // Automatic: panels in PANE_ORDER, two per column, never more than `limit` columns. Columns are as even as
      // possible (5 panels -> 2+2+1), and the browser takes the least crowded column so pages get the most room.
      const nCols = wantCols(vis.length, limit);
      const sizes = Array.from({ length: nCols }, (_, i) => Math.floor(vis.length / nCols) + (i < vis.length % nCols ? 1 : 0));
      const g = sizes.map(() => []);
      const rest = vis.filter(k => k !== 'browser');
      if (vis.includes('browser')) g[nCols - 1].push('browser');
      let ci = 0;
      for (const k of rest) { while (g[ci].length >= sizes[ci]) ci++; g[ci].push(k); }
      return g.filter(c => c.length);
    }
    const cols = layout.cols.map(c => c.filter(k => paneEls[k] || k === 'chat'));
    let changed = false;
    for (const k of vis) {
      if (cols.some(c => c.includes(k))) continue;
      // A newly opened panel: a new column while there is room for one, otherwise it stacks under the column with the
      // fewest panels -- never in the chat's own column (it shouldn't land on top of the conversation uninvited).
      const visCols = cols.filter(c => c.some(x => vis.includes(x) && x !== k));
      // Two panels per column: a new column only when the panels now open need it (3 -> 2 columns, 5 -> 3).
      if (visCols.length < wantCols(vis.filter(x => x !== 'chat').length, chatInLayout() ? limit - 1 : limit) + (chatInLayout() ? 1 : 0)) {
        if (chatInLayout() && layout.side === 'left') cols.unshift([k]); else cols.push([k]);
      } else {
        let best = -1, bestN = Infinity;
        cols.forEach((c, i) => { const n = c.filter(x => vis.includes(x)).length; if (n && !c.includes('chat') && n < bestN) { best = i; bestN = n; } });
        if (best >= 0) cols[best].push(k); else cols.push([k]);
      }
      changed = true;
    }
    if (changed) { layout.cols = cols; saveLayout(); }
    const shown = cols.map(c => c.filter(k => vis.includes(k))).filter(c => c.length);
    return spreadColumns(foldColumns(shown, limit), limit);
  }
  // A window resize that changes how many columns fit re-flows the dock (wide → 2 columns, narrow → 1).
  let lastMaxCols = 0;
  window.addEventListener('resize', () => {
    clearTimeout(window.__kxDockReflowT);
    window.__kxDockReflowT = setTimeout(() => { const m = dockMaxCols(); if (m !== lastMaxCols) { lastMaxCols = m; rebuildDockLayout(); } }, 120);
  });

  /* A column added to the dock makes the dock wider (about COL_MIN_W per column, within what the window allows), so
     three columns don't squeeze into the width one had; fewer columns bring it back toward the width it had before
     it grew. Dragging the dock's edge yourself takes over (autoBaseW cleared). */
  const COL_MIN_W = 320;
  let shownCols = 0;
  let autoBaseW = 0;
  function setDockW(w) { dock.style.setProperty('--dock-w', w + 'px'); dock.style.width = w + 'px'; }
  function fitDockToCols(n, before) {
    if (chatInLayout()) return;                          // one shared area: no fixed-width dock to size
    if (!n || app.classList.contains('dock-hidden') && n === 0) return;
    const cur = dock.offsetWidth || parseFloat(getComputedStyle(dock).width) || 460;
    if (n > before && n > 1) {
      const want = Math.min(maxDockWForCols(currentSidebarW(), n), n * COL_MIN_W);
      if (want > cur) { if (!autoBaseW) autoBaseW = cur; setDockW(Math.round(want)); }
    } else if (n < before && autoBaseW) {
      const back = Math.max(autoBaseW, n > 1 ? Math.min(cur, n * COL_MIN_W) : autoBaseW);
      if (back < cur) setDockW(Math.round(back));
      if (n <= 1) autoBaseW = 0;
    }
  }

  function rebuildDockLayout() {
    const vis = visiblePaneKeys();
    const unified = chatInLayout();
    app.classList.toggle('layout-unified', unified);
    // Moving the chat between cells must not lose the reader's place: remember the message at the top of the view
    // and where it sat; after the move (the chat's width may change, so lines re-wrap) put it back at that spot.
    const streamEl = $('#stream');
    let anchor = null, anchorOff = 0;
    if (streamEl && streamEl.scrollTop > 0) {
      const sr = streamEl.getBoundingClientRect();
      // The smallest thing at the top edge (a paragraph, a line of a tool row) -- a whole message can be taller than
      // the view, and its top says nothing about which part of it was being read once the lines re-wrap.
      const hit = document.elementFromPoint(sr.left + Math.min(sr.width / 2, 160), sr.top + 12);
      anchor = hit && hit !== streamEl && streamEl.contains(hit) ? hit : null;
      if (anchor) anchorOff = anchor.getBoundingClientRect().top - sr.top;
    }
    if (!unified && centerEl && centerHome.parent && centerEl.parentElement !== centerHome.parent) {
      centerHome.parent.insertBefore(centerEl, centerHome.next);
      centerEl.style.flex = '';
    }
    // Visible panes grouped into columns: the person's arrangement, or automatically [P1,P2,P3,P4] -> [[P1,P2],[P3,P4]].
    const groups = layoutGroups(vis);
    const colEvenPct = (100 / Math.max(groups.length, 1)).toFixed(1);
    // A 3rd/4th column should open the SAME size as the existing ones —
    // an even grid, matching how the first 2 columns already look — not
    // visibly smaller/"short" next to them. So whenever the column COUNT
    // changes (one appears or disappears), every currently-visible column
    // gets reset to this same even share, INCLUDING the ones that already
    // existed — not just the new one. A manual column-resizer drag is
    // still respected in between: it's only re-evened out the next time
    // the count itself changes, never on an unrelated rebuild (e.g. a
    // pane toggling inside one of the existing columns).
    const colCountChanged = groups.length !== lastColCount;
    lastColCount = groups.length;
    if (groups.length !== shownCols) { fitDockToCols(groups.length, shownCols); shownCols = groups.length; }

    // Resizers carry no state worth preserving — clear every one (both
    // kinds, at any depth under #dock) and rebuild fresh below. The panes
    // themselves are never touched by this line.
    $$('.row-resizer, .dock-col-resizer', dock).forEach(r => r.remove());

    // Within each column: same "only move a node if it's not already
    // sitting in the right spot" discipline the dock has always used (see
    // the long-standing comment this used to carry) — insertBefore no-ops
    // when the node's already correctly positioned, so a pane that hasn't
    // changed column never gets detached/reattached, which is what used to
    // silently reload the browser pane's live <webview> on ANY unrelated
    // dock change. A pane that DOES move columns is simply moved via
    // insertBefore, which detaches it from its old column automatically —
    // no separate cleanup step needed.
    // Column widths: the chat's column starts widest; the browser's a little wider than the rest (rows give it more).
    const colWeight = (k) => (k === 'browser' ? 1.25 : cellWeight(k));
    const colW = groups.map(g => Math.max(...g.map(colWeight)));
    const colSum = colW.reduce((a, b) => a + b, 0) || 1;
    groups.forEach((group, ci) => {
      const col = ensureDockCol(ci, colEvenPct);
      col.style.display = '';
      if (colCountChanged) col.style.flex = `1 1 ${(colW[ci] / colSum * 100).toFixed(1)}%`;
      const rowSum = group.reduce((a, k) => a + cellWeight(k), 0);
      const desired = [];
      group.forEach((key, i) => {
        cellEl(key).style.flex = `1 1 ${(cellWeight(key) / rowSum * 100).toFixed(1)}%`;
        desired.push(cellEl(key));
        if (i < group.length - 1) desired.push(makeRowResizer(cellEl(key), cellEl(group[i + 1])));
      });
      let cur = col.firstElementChild;
      for (const node of desired) {
        if (cur === node) { cur = cur.nextElementSibling; }
        else { col.insertBefore(node, cur); }
      }
    });
    // Columns beyond what's needed right now are hidden, not destroyed —
    // pool entry stays put in dockCols for reuse if pane count grows again.
    for (let i = groups.length; i < dockCols.length; i++) {
      if (dockCols[i]) dockCols[i].style.display = 'none';
    }

    // Assemble #dock itself from columns + column-resizers, same
    // move-only-if-out-of-place discipline as above, one level up.
    const desiredTop = [];
    groups.forEach((_, ci) => {
      desiredTop.push(dockCols[ci]);
      if (ci < groups.length - 1) desiredTop.push(makeColResizer(dockCols[ci], dockCols[ci + 1]));
    });
    let curTop = dock.firstElementChild;
    for (const node of desiredTop) {
      if (curTop === node) { curTop = curTop.nextElementSibling; }
      else { dock.insertBefore(node, curTop); }
    }
    app.classList.toggle('dock-hidden', vis.length === 0 && !unified);
    if (anchor && anchor.isConnected) {
      const delta = (anchor.getBoundingClientRect().top - streamEl.getBoundingClientRect().top) - anchorOff;
      if (Math.abs(delta) > 1) streamEl.scrollTop += delta;
    }
    // Re-clamp using the tighter multi-column ceiling whenever there's now
    // more than one column — see maxDockWForCols above. A single-column
    // layout still gets the generous "drag it almost to the window edge"
    // ceiling nothing here changes.
    clampDockWidth(groups.length);
  }

  /* ── Pane maximize ────────────────────────────────────────────────────
     Expand button on each pane card: that pane takes over the whole dock
     (CSS hides the siblings without touching their toggled state), click
     again to restore the stack exactly as it was. Any pane open/close
     clears the maximize so the layout never gets stuck. With multiple
     columns now possible, maximizing a pane also has to hide every OTHER
     column outright — otherwise that column's now-empty pane slot would
     still be sitting there claiming its usual share of dock width next to
     the maximized one. */
  let maximizedPane = null;
  function setMaximize(key) {
    maximizedPane = maximizedPane === key ? null : key;
    dock.classList.toggle('has-max', !!maximizedPane);
    PANE_ORDER.forEach(k => {
      if (!paneEls[k]) return;
      paneEls[k].classList.toggle('pane-max', k === maximizedPane);
      const btn = paneEls[k].querySelector('[data-expand-pane]');
      if (btn) btn.classList.toggle('active-max', k === maximizedPane);
    });
    dockCols.forEach(col => {
      if (!col) return;
      const isMaxCol = !!maximizedPane && col.contains(paneEls[maximizedPane]);
      col.classList.toggle('dock-col-hidden', !!maximizedPane && !isMaxCol);
    });
  }
  /* Full screen: the expand button makes the pane fill the whole window under the title bar (over the sidebar and
     the chat), not just the dock. CSS only (position: fixed) -- the pane is never moved in the DOM, so the browser
     pane's page doesn't reload. Esc or the button again restores it. "Fill the dock" (setMaximize above) is in
     the Layout menu. */
  let fullPane = null;
  function placeFull() {
    if (!fullPane) return;
    const tb = $('.titlebar');
    paneEls[fullPane].style.setProperty('--kx-full-top', `${Math.round(tb ? tb.getBoundingClientRect().bottom : 0)}px`);
  }
  function setFullscreen(key) {
    const next = fullPane === key ? null : key;
    if (fullPane && paneEls[fullPane]) {
      paneEls[fullPane].classList.remove('pane-full');
      paneEls[fullPane].querySelector('[data-expand-pane]')?.classList.remove('active-max');
    }
    fullPane = next && paneEls[next] ? next : null;
    document.body.classList.toggle('kx-pane-full', !!fullPane);
    if (fullPane) {
      if (maximizedPane) setMaximize(maximizedPane);
      const el = paneEls[fullPane];
      el.classList.add('pane-full');
      const b = el.querySelector('[data-expand-pane]');
      b?.classList.add('active-max');
      if (b) b.setAttribute('aria-label', 'Exit full screen (Esc); hover for layout');
      placeFull();
    }
    $$('[data-expand-pane]').forEach(b => { if (b.dataset.expandPane !== fullPane) b.setAttribute('aria-label', 'Full screen; hover for layout'); });
    window.dispatchEvent(new Event('resize'));          // terminals/editors refit to their new size
  }
  window.__kryexSetPaneFullscreen = setFullscreen;
  $$('[data-expand-pane]').forEach(b => {
    b.removeAttribute('title');                         // the hover menu explains it; a native tooltip would cover it
    b.setAttribute('aria-label', 'Full screen; hover for layout');
    b.addEventListener('click', () => setFullscreen(b.dataset.expandPane));
  });
  window.addEventListener('resize', placeFull);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !fullPane) return;
    if (document.querySelector('.popover.open, .modal.open, .kx-ctx, .fv-findw[style*="flex"]')) return;   // Esc closes those first
    setFullscreen(fullPane);
  });

  // Moving panes. Any move starts from what's on screen now (the automatic arrangement becomes the person's).
  function currentCols() {
    return layout.cols ? layout.cols.map(c => c.slice()) : layoutGroups(visiblePaneKeys()).map(c => c.slice());
  }
  // The chat joins the arrangement on the side opposite the dock (where it already is on screen).
  function withChat(cols) {
    if (cols.some(c => c.includes('chat'))) return cols;
    return layout.side === 'left' ? [...cols, ['chat']] : [['chat'], ...cols];
  }
  const layoutVis = () => (chatInLayout() ? [...visiblePaneKeys(), 'chat'] : visiblePaneKeys());
  function commitCols(cols) {
    layout.cols = cols.filter(c => c.length);
    saveLayout();
    if (maximizedPane) setMaximize(maximizedPane);
    lastColCount = -1;                                   // column count may change: re-even the widths
    rebuildDockLayout();
    syncPaneToggleActive();
    window.dispatchEvent(new Event('resize'));
  }
  // Drop `key` next to `target`: above/below it in its column, or in a new column left/right of it.
  function movePane(key, target, side) {
    if (!key || !target || key === target) return;
    const base = target === 'chat' || key === 'chat' ? withChat(currentCols()) : currentCols();
    const cols = base.map(c => c.filter(k => k !== key));
    const ci = cols.findIndex(c => c.includes(target));
    if (ci < 0) return;
    if (side === 'top' || side === 'bottom') {
      const i = cols[ci].indexOf(target);
      cols[ci].splice(side === 'top' ? i : i + 1, 0, key);
    } else {
      cols.splice(side === 'left' ? ci : ci + 1, 0, [key]);
    }
    commitCols(cols);
  }
  // Layout menu arrows: up/down within the column (among visible panes); left/right into the neighbouring column,
  // or a column of its own at that edge.
  function nudgePane(key, dir) {
    const vis = layoutVis();
    const cols = currentCols();
    const ci = cols.findIndex(c => c.includes(key));
    if (ci < 0) return;
    const visCols = cols.map((c, i) => [i, c.filter(k => vis.includes(k))]).filter(([, c]) => c.length);
    const vi = visCols.findIndex(([i]) => i === ci);
    if (dir === 'up' || dir === 'down') {
      const mine = visCols[vi][1];
      const j = mine.indexOf(key) + (dir === 'up' ? -1 : 1);
      if (j < 0 || j >= mine.length) return;
      movePane(key, mine[j], dir === 'up' ? 'top' : 'bottom');
      return;
    }
    const nb = visCols[vi + (dir === 'left' ? -1 : 1)];
    if (nb) { movePane(key, nb[1][nb[1].length - 1], 'bottom'); return; }
    if (visCols[vi][1].length < 2) return;               // already alone at that edge
    const rest = cols.map(c => c.filter(k => k !== key));
    if (dir === 'left') rest.unshift([key]); else rest.push([key]);
    commitCols(rest);
  }
  function canNudge(key, dir) {
    const vis = layoutVis();
    const visCols = currentCols().map(c => c.filter(k => vis.includes(k))).filter(c => c.length);
    const vi = visCols.findIndex(c => c.includes(key));
    if (vi < 0) return false;
    const mine = visCols[vi];
    if (dir === 'up') return mine.indexOf(key) > 0;
    if (dir === 'down') return mine.indexOf(key) < mine.length - 1;
    if (dir === 'left') return vi > 0 || mine.length > 1;
    return vi < visCols.length - 1 || mine.length > 1;
  }
  function setDockSide(side) {
    const was = layout.side;
    layout.side = side === 'left' ? 'left' : 'right';
    if (chatInLayout() && was !== layout.side) {            // one arrangement: the chat's column goes to the other end
      const cols = layout.cols.filter(c => c.length);
      const ci = cols.findIndex(c => c.includes('chat'));
      const [chatCol] = cols.splice(ci, 1);
      if (layout.side === 'left') cols.push(chatCol); else cols.unshift(chatCol);
      layout.cols = cols;
      saveLayout();
      app.classList.remove('dock-left');
      lastColCount = -1;
      rebuildDockLayout();
      window.dispatchEvent(new Event('resize'));
      return;
    }
    saveLayout();
    app.classList.toggle('dock-left', layout.side === 'left');
    window.dispatchEvent(new Event('resize'));
  }
  app.classList.toggle('dock-left', layout.side === 'left' && !chatInLayout());
  function evenSizes() {
    lastColCount = -1;
    rebuildDockLayout();
    window.dispatchEvent(new Event('resize'));
  }
  function resetLayout() {
    layout = { cols: null, side: 'right' };
    saveLayout();
    app.classList.remove('dock-left', 'layout-unified');
    if (maximizedPane) setMaximize(maximizedPane);
    if (fullPane) setFullscreen(fullPane);
    evenSizes();
  }
  window.__kryexResetDockLayout = resetLayout;   // View → Reset layout (app-menu.js)

  // The Layout menu: a button on every pane's header, next to full screen.
  const layoutMenu = document.createElement('div');
  layoutMenu.className = 'popover kx-layout-menu';
  layoutMenu.setAttribute('role', 'menu');
  document.body.appendChild(layoutMenu);
  function closeLayoutMenu() { layoutMenu.classList.remove('open'); $$('[data-expand-pane].open').forEach(b => b.classList.remove('open')); }
  // Each layout choice drawn the way it lands: a little window with the panel's new place filled in.
  const LAY_ICO = (inner) => `<svg class="kx-lay-ico" viewBox="0 0 22 16" aria-hidden="true"><rect x="1.25" y="1.25" width="19.5" height="13.5" rx="2.6" fill="none" stroke="currentColor" stroke-width="1.3"/>${inner}</svg>`;
  const LAY_SHAPES = {
    left: '<rect x="3.6" y="3.6" width="5.6" height="8.8" rx="1.1" fill="currentColor"/>',
    right: '<rect x="12.8" y="3.6" width="5.6" height="8.8" rx="1.1" fill="currentColor"/>',
    up: '<rect x="3.6" y="3.6" width="14.8" height="3.9" rx="1.1" fill="currentColor"/>',
    down: '<rect x="3.6" y="8.5" width="14.8" height="3.9" rx="1.1" fill="currentColor"/>',
    fill: '<rect x="3.6" y="3.6" width="14.8" height="8.8" rx="1.1" fill="currentColor"/>',
    even: '<rect x="3.6" y="3.6" width="6.9" height="8.8" rx="1.1" fill="currentColor"/><rect x="11.5" y="3.6" width="6.9" height="8.8" rx="1.1" fill="currentColor" opacity=".55"/>',
    sideL: '<rect x="3.6" y="3.6" width="5" height="8.8" rx="1.1" fill="currentColor"/><path d="M11.2 5.6h5.6M11.2 8h5.6M11.2 10.4h3.6" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" opacity=".55"/>',
    sideR: '<rect x="13.4" y="3.6" width="5" height="8.8" rx="1.1" fill="currentColor"/><path d="M5.2 5.6h5.6M5.2 8h5.6M5.2 10.4h3.6" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" opacity=".55"/>',
  };
  function openLayoutMenu(btn, key) {
    if (layoutMenu.classList.contains('open') && layoutMenu.dataset.pane === key) return;
    $$('.popover.open').forEach(pp => { if (pp !== layoutMenu) pp.classList.remove('open'); });
    closeLayoutMenu();
    layoutMenu.dataset.pane = key;
    const tile = (k, label, ok = true, on = false) =>
      `<button type="button" class="kx-lay-tile${on ? ' on' : ''}" data-lay="${k}" title="${label}" aria-label="${label}" ${ok ? '' : 'disabled'}>${LAY_ICO(LAY_SHAPES[k === 'side' ? (layout.side === 'left' ? 'sideR' : 'sideL') : k])}</button>`;
    layoutMenu.innerHTML = `
      <div class="pop-section">Move</div>
      <div class="kx-lay-row">${tile('left', 'Move left', canNudge(key, 'left'))}${tile('right', 'Move right', canNudge(key, 'right'))}${tile('up', 'Move up', canNudge(key, 'up'))}${tile('down', 'Move down', canNudge(key, 'down'))}</div>
      <div class="pop-section">Fill and arrange</div>
      <div class="kx-lay-row">${tile('fill', maximizedPane === key ? 'Show all panels' : 'Fill the dock', true, maximizedPane === key)}${tile('even', 'Even out sizes')}${tile('side', `Dock on the ${layout.side === 'left' ? 'right' : 'left'} of the chat`)}</div>
      <div class="pop-sep"></div>
      <button type="button" class="pop-item" data-lay="full"><svg class="ico ico-sm"><use href="#i-expand"/></svg><span class="kx-lay-label">${fullPane === key ? 'Exit full screen' : 'Full screen'}</span><kbd>${fullPane === key ? 'Esc' : 'Click'}</kbd></button>
      ${layout.cols || layout.side === 'left' ? `<button type="button" class="pop-item" data-lay="reset"><svg class="ico ico-sm"><use href="#i-undo"/></svg><span class="kx-lay-label">Reset layout</span></button>` : ''}
      <div class="kx-lay-tip">Tip: drag a panel by its header onto another one.</div>`;
    layoutMenu.classList.add('open');
    btn.classList.add('open');
    anchorPopover(btn, layoutMenu, { align: 'right', preferBelow: true });
  }
  layoutMenu.addEventListener('click', (e) => {
    const b = e.target.closest('[data-lay]');
    if (!b || b.disabled) return;
    e.stopPropagation();
    const key = layoutMenu.dataset.pane, a = b.dataset.lay;
    closeLayoutMenu();
    if (['left', 'right', 'up', 'down'].includes(a)) nudgePane(key, a);
    else if (a === 'fill') { if (fullPane) setFullscreen(fullPane); setMaximize(key); }
    else if (a === 'even') evenSizes();
    else if (a === 'side') setDockSide(layout.side === 'left' ? 'right' : 'left');
    else if (a === 'full') setFullscreen(key);
    else if (a === 'reset') resetLayout();
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.kx-layout-menu') && !e.target.closest('[data-expand-pane]')) closeLayoutMenu();
  });
  // The layout choices show while you hover a pane's full-screen button (like Claude's): no extra button. A click
  // on it is still full screen. The menu stays while the pointer travels into it, and closes shortly after leaving.
  const LAY_OPEN_MS = 120, LAY_CLOSE_MS = 260;
  let layOpenT = 0, layCloseT = 0;
  const layCancelClose = () => clearTimeout(layCloseT);
  const layScheduleClose = () => { clearTimeout(layOpenT); clearTimeout(layCloseT); layCloseT = setTimeout(closeLayoutMenu, LAY_CLOSE_MS); };
  $$('[data-expand-pane]').forEach(exp => {
    const key = exp.dataset.expandPane;
    exp.setAttribute('aria-haspopup', 'menu');
    exp.addEventListener('mouseenter', () => {
      if (drag?.live) return;
      layCancelClose();
      clearTimeout(layOpenT);
      layOpenT = setTimeout(() => openLayoutMenu(exp, key), LAY_OPEN_MS);
    });
    exp.addEventListener('mouseleave', layScheduleClose);
    exp.addEventListener('click', () => { clearTimeout(layOpenT); closeLayoutMenu(); });
    exp.addEventListener('keydown', (e) => {                // keyboard: Alt+Down / context-menu key opens the choices
      if ((e.altKey && e.key === 'ArrowDown') || e.key === 'ContextMenu') { e.preventDefault(); openLayoutMenu(exp, key); layoutMenu.querySelector('button:not(:disabled)')?.focus(); }
    });
  });
  layoutMenu.addEventListener('mouseenter', layCancelClose);
  layoutMenu.addEventListener('mouseleave', layScheduleClose);

  /* Drag a pane by its header and drop it on another pane: a highlight shows where it lands (left / right of it as
     a new column, or above / below it in its column). Only the header's empty space starts a drag -- its buttons,
     tabs and fields work as always. While dragging, the browser pane's page lets the pointer through (kx-resizing). */
  const DRAG_START_PX = 6;
  let drag = null;
  function dropTarget(x, y) {
    const el = document.elementFromPoint(x, y);
    const pane = el?.closest?.('#dock .pane, .center');
    if (!pane || pane === drag.el || pane.style.display === 'none') return null;
    const r = pane.getBoundingClientRect();
    const fx = (x - r.left) / r.width, fy = (y - r.top) / r.height;
    const d = { left: fx, right: 1 - fx, top: fy, bottom: 1 - fy };
    const side = Object.keys(d).reduce((a, b2) => (d[b2] < d[a] ? b2 : a));
    return { pane, key: pane.classList.contains('center') ? 'chat' : pane.dataset.pane, side, r };
  }
  function paintDrop(t) {
    const z = drag.zone;
    if (!t) { z.style.display = 'none'; return; }
    const { r, side } = t;
    const h = side === 'left' || side === 'right';
    z.style.display = 'block';
    z.style.left = `${side === 'right' ? r.left + r.width / 2 : r.left}px`;
    z.style.top = `${side === 'bottom' ? r.top + r.height / 2 : r.top}px`;
    z.style.width = `${h ? r.width / 2 : r.width}px`;
    z.style.height = `${h ? r.height : r.height / 2}px`;
  }
  document.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || fullPane) return;
    const head = e.target.closest?.('#dock .pane > .pane-head');
    if (!head) return;
    if (e.target.closest('button, input, select, textarea, a, [contenteditable], [draggable="true"], .br-tab, .term-tab, .fv-tab, .browser-tabstrip > *, .term-tabs > *')) return;
    const el = head.parentElement;
    drag = { el, key: el.dataset.pane, x: e.clientX, y: e.clientY, live: false, ghost: null, zone: null, target: null };
  });
  document.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (!drag.live) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < DRAG_START_PX) return;
      if (!visiblePaneKeys().length) { drag = null; return; }
      drag.live = true;
      beginResizeGuard();
      document.body.classList.add('kx-pane-dragging');
      drag.el.classList.add('pane-dragging');
      drag.ghost = document.createElement('div');
      drag.ghost.className = 'kx-pane-ghost';
      drag.ghost.textContent = (drag.el.querySelector('.pane-title')?.textContent || drag.key).trim().split('\n')[0] || drag.key;
      drag.zone = document.createElement('div');
      drag.zone.className = 'kx-drop-zone';
      document.body.append(drag.ghost, drag.zone);
    }
    drag.ghost.style.transform = `translate(${e.clientX + 12}px, ${e.clientY + 10}px)`;
    drag.target = dropTarget(e.clientX, e.clientY);
    paintDrop(drag.target);
  });
  function endDrag(commit) {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (!d.live) return;
    endResizeGuard();
    document.body.classList.remove('kx-pane-dragging');
    d.el.classList.remove('pane-dragging');
    d.ghost?.remove(); d.zone?.remove();
    if (commit && d.target) movePane(d.key, d.target.key, d.target.side);
  }
  document.addEventListener('pointerup', () => endDrag(true));
  document.addEventListener('pointercancel', () => endDrag(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && drag?.live) endDrag(false); });

  // Titlebar triggers that open/close a dock pane — used to give each one a
  // subtle "this is currently open" highlight. #dock-menu-btn is shared by
  // processes AND fileviewer (they live behind its popover, not a dedicated
  // button each), so it lights up if EITHER is visible.
  const PANE_TOGGLE_BTN = {
    browser: '#toggle-browser', terminal: '#toggle-terminal',
    memory: '#open-compression-panel',
    processes: '#dock-menu-btn', fileviewer: '#toggle-files', changes: '#toggle-changes', subagents: '#dock-menu-btn',
  };
  const DOCK_MENU_PANES = new Set(['processes', 'subagents']);
  function syncPaneToggleActive() {
    const vis = visiblePaneKeys();
    Object.entries(PANE_TOGGLE_BTN).forEach(([pane, sel]) => {
      const btn = $(sel);
      if (!btn) return;
      const active = DOCK_MENU_PANES.has(pane)
        ? [...DOCK_MENU_PANES].some(p => vis.includes(p))
        : vis.includes(pane);
      btn.classList.toggle('pane-active', active);
    });
  }

  function togglePane(which) {
    const el = paneEls[which];
    if (!el) return;
    if (maximizedPane) setMaximize(maximizedPane);   // clear maximize first
    if (fullPane && (fullPane === which || el.style.display === 'none')) setFullscreen(fullPane);
    el.style.display = el.style.display === 'none' ? '' : 'none';
    rebuildDockLayout();
    clampDockWidth();   // opening a pane can newly violate the center-column
                         // floor even though nothing was dragged — see below
    syncPaneToggleActive();
    window.dispatchEvent(new CustomEvent('kryex:pane-toggled', { detail: { pane: which, visible: el.style.display !== 'none' } }));
  }
  window.__kryexTogglePane = togglePane;
  window.__kryexPaneVisible = (which) => paneEls[which]?.style.display !== 'none';
  // Reveal-only, never closes — clicking a second file link while the
  // fileviewer pane is already open must swap its content, not toggle it
  // shut (which plain togglePane would do on repeat calls).
  window.__kryexShowPane = (which) => { if (!window.__kryexPaneVisible(which)) togglePane(which); };

  /* ── Per-session layout: which panes are open belongs to the conversation ──
     What is INSIDE each pane was already per conversation (browser tabs, terminal tabs, the open file all park
     and restore on kryex:conv-activated), but whether a pane was open was global: a browser or file viewer opened
     in session A stayed open in session B, and in a brand-new session that had never opened anything. Each
     conversation now remembers its own set of open panes (saved on this device, keyed by conversation id); switching
     restores exactly what was left there, and a new conversation starts with nothing open. The docked side chat is
     deliberately not part of this (it follows its own open/close logic in side-chat.js). */
  const SESSION_LAYOUT_LS = 'kryex.paneLayout.v1';
  const LAYOUT_PANES = PANE_ORDER.filter(k => k !== 'sidechat');
  function loadLayouts() { try { return JSON.parse(localStorage.getItem(SESSION_LAYOUT_LS) || '{}') || {}; } catch { return {}; } }
  function saveLayouts(m) {
    try {
      const ids = Object.keys(m).sort((a, b) => (m[a]?.at || 0) - (m[b]?.at || 0));
      for (const id of ids.slice(0, Math.max(0, ids.length - 400))) delete m[id];   // oldest first, keeps the store small
      localStorage.setItem(SESSION_LAYOUT_LS, JSON.stringify(m));
    } catch {}
  }
  let layoutConvId = null;
  function rememberLayout(convId) {
    if (!convId) return;
    const m = loadLayouts();
    m[convId] = { visible: visiblePaneKeys().filter(k => LAYOUT_PANES.includes(k)), at: Date.now() };
    saveLayouts(m);
  }
  function applyLayout(convId) {
    const saved = convId ? loadLayouts()[convId] : null;
    const want = new Set(Array.isArray(saved?.visible) ? saved.visible : []);
    for (const key of LAYOUT_PANES) {
      if (!paneEls[key]) continue;
      if (window.__kryexPaneVisible(key) !== want.has(key)) togglePane(key);
    }
  }
  window.addEventListener('kryex:conv-activated', (e) => {
    const next = e?.detail?.convId || null;
    if (next === layoutConvId) return;
    if (layoutConvId) rememberLayout(layoutConvId);
    layoutConvId = next;
    applyLayout(next);
  });
  // Keep the active conversation's saved layout current as panes open and close (survives an app restart).
  window.addEventListener('kryex:pane-toggled', () => { if (layoutConvId) rememberLayout(layoutConvId); });
  window.__kryexPaneLayoutFor = (convId) => loadLayouts()[convId] || null;   // tests

  $('#toggle-terminal').addEventListener('click', () => togglePane('terminal'));
  $('#toggle-browser').addEventListener('click', () => togglePane('browser'));
  $('#toggle-files')?.addEventListener('click', () => togglePane('fileviewer'));
  $('#toggle-changes')?.addEventListener('click', () => togglePane('changes'));
  $$('[data-close-pane]').forEach(b =>
    b.addEventListener('click', () => togglePane(b.dataset.closePane)));

  rebuildDockLayout();   // establish the initial browser+terminal resizer on load
  syncPaneToggleActive();   // reflect whichever panes are visible by default on first paint
  clampDockWidth();      // and immediately enforce the floor against the actual initial window size

  const sidebar = $('.sidebar');

  /* ── Dock drag-resize (column width) ─────────────────────────────────── */
  const dockResizer = $('#dock-resizer');
  dockResizer.addEventListener('mousedown', e => {
    e.preventDefault();
    if (app.classList.contains('layout-unified')) return;   // before the guard: returning after it left the guard on (pages unclickable)
    dockResizer.classList.add('dragging');
    beginResizeGuard();
    const startX = e.clientX, startW = dock.offsetWidth;
    const cap = maxDockW(currentSidebarW());
    autoBaseW = 0;                                       // the person sizes it now
    const move = ev => {
      const dx = layout.side === 'left' ? ev.clientX - startX : startX - ev.clientX;   // dock left of the chat: drag right to widen
      const w = Math.min(Math.max(startW + dx, 300), cap);
      dock.style.setProperty('--dock-w', w + 'px');
      dock.style.width = w + 'px';
    };
    const up = () => {
      dockResizer.classList.remove('dragging');
      endResizeGuard();
      document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up);
    };
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', up);
  });

  /* ── Sidebar drag-resize (column width) ──────────────────────────────── */
  const sidebarResizer = $('#sidebar-resizer');
  if (sidebarResizer) {
    sidebarResizer.addEventListener('mousedown', e => {
      e.preventDefault();
      sidebarResizer.classList.add('dragging');
      beginResizeGuard();
      const startX = e.clientX, startW = sidebar.offsetWidth;
      const cap = maxSidebarW(currentDockW());
      const move = ev => {
        const w = Math.min(Math.max(startW + (ev.clientX - startX), 200), cap);
        sidebar.style.setProperty('--sidebar-w', w + 'px');
      };
      const up = () => {
        sidebarResizer.classList.remove('dragging');
        endResizeGuard();
        document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up);
      };
      document.addEventListener('mousemove', move);
      document.addEventListener('mouseup', up);
    });
  }

  /* Keep both columns within bounds if the window itself is resized. */
  window.addEventListener('resize', () => {
    const sCap = maxSidebarW(currentDockW());
    if (sidebar.offsetWidth > sCap) sidebar.style.setProperty('--sidebar-w', sCap + 'px');
    if (app.classList.contains('layout-unified')) return;
    const nCols = Math.max(1, layoutGroups(visiblePaneKeys()).length);
    const dCap = maxDockWForCols(currentSidebarW(), nCols);
    if (dock.offsetWidth > dCap) { dock.style.setProperty('--dock-w', dCap + 'px'); dock.style.width = dCap + 'px'; }
  });

  /* ── Mode switcher (Chat / Code / PR — sidebar segmented control) ──── */
  $$('.seg-btn').forEach(t => t.addEventListener('click', () => {
    $$('.seg-btn').forEach(x => x.classList.remove('active'));
    t.classList.add('active');
  }));

  /* ── Tool-group expand/collapse ────────────────────────────────────── */
  $$('.tool-group-head').forEach(h =>
    h.addEventListener('click', () => h.closest('.tool-group').classList.toggle('open')));

  /* ── Popovers ──────────────────────────────────────────────────────────
     Anchored to their trigger's actual bounding rect (not fixed offsets),
     so they stay correctly placed regardless of layout changes. Prefers
     opening above the trigger (composer/statusbar-adjacent triggers);
     falls back to below when there isn't enough room above, and clamps
     horizontally to the viewport. */
  function anchorPopover(trigger, pop, { align = 'left', gap = 8, preferBelow = false } = {}) {
    const t = trigger.getBoundingClientRect();
    const p = pop.getBoundingClientRect();
    const vw = window.innerWidth, vh = window.innerHeight;

    let left = align === 'right' ? t.right - p.width : t.left;
    left = Math.min(Math.max(left, 8), vw - p.width - 8);

    const spaceAbove = t.top, spaceBelow = vh - t.bottom;
    let top;
    if (preferBelow) {
      top = (spaceBelow >= p.height + gap || spaceBelow > spaceAbove) ? t.bottom + gap : t.top - p.height - gap;
    } else if (spaceAbove >= p.height + gap || spaceAbove > spaceBelow) {
      top = t.top - p.height - gap;
    } else {
      top = t.bottom + gap;
    }
    top = Math.min(Math.max(top, 8), vh - p.height - 8);

    // Round to whole device pixels before writing to style. getBoundingClientRect
    // returns sub-pixel values under non-100% OS display scaling (Windows
    // 125%/150% etc. — very common), and leaving that fractional offset in
    // `top`/`left` can put the popover's PAINTED position a fraction of a
    // pixel off from where the browser's hit-testing places its actual
    // clickable box, most noticeable right at an edge (a button's bottom
    // row can visually render fine but silently miss clicks there).
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
    pop.style.bottom = 'auto';
    pop.style.right = 'auto';
    pop.style.transform = 'none';
  }
  // Shared with other renderers (sessions.js's kebab menu) so every popover
  // in the app anchors and clamps the same way instead of reinventing it.
  window.__kryexAnchorPopover = anchorPopover;

  const popovers = [
    { trigger: '#model-chip',   pop: '#model-menu',   opts: { align: 'left' } },
    { trigger: '#ctx-chip',     pop: '#context-menu', opts: { align: 'left', preferBelow: true } },
    { trigger: '#mode-chip',    pop: '#mode-menu',    opts: { align: 'right' } },
    { trigger: '#account-chip', pop: '#account-menu', opts: { align: 'left' } },
  ];
  popovers.forEach(({ trigger, pop, opts }) => {
    const t = $(trigger), el = $(pop);
    if (!t || !el) return;
    t.addEventListener('click', e => {
      e.stopPropagation();
      const wasOpen = el.classList.contains('open');
      $$('.popover').forEach(p => p.classList.remove('open'));
      if (!wasOpen) {
        el.classList.add('open');
        // Measure after display:block applies, then position precisely.
        requestAnimationFrame(() => anchorPopover(t, el, opts));
      }
    });
  });
  window.addEventListener('resize', () => $$('.popover.open').forEach(p => p.classList.remove('open')));
  document.addEventListener('click', e => {
    if (!e.target.closest('.popover')) $$('.popover').forEach(p => p.classList.remove('open'));
  });

  /* Model select — owned by models.js (single renderer for host AND
     prototype modes; binding here died the moment the menu re-rendered). */

  /* ── Switches ──────────────────────────────────────────────────────── */
  $$('.switch').forEach(s => {
    const flip = () => s.setAttribute('aria-checked', s.getAttribute('aria-checked') !== 'true');
    s.addEventListener('click', flip);
    s.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); } });
  });

  /* ── Settings overlay ──────────────────────────────────────────────── */
  const scrim = $('#settings-scrim');
  const SECTIONS = {
    general: `
      <h2 data-i18n="st.appearance">Appearance</h2>
      <h3 class="set-subhead" data-i18n="lang.title">Language</h3>
      <div class="kx-lang-row">
        <div class="kx-lang-row-text"><div class="kx-lang-row-title" data-i18n="lang.row">Display language</div><div class="kx-lang-row-desc" data-i18n="lang.rowDesc">The language of Kryex Code's interface. Kryex also writes its replies to you in this language; code stays as it is.</div></div>
        <button type="button" class="btn btn-sm" id="lang-change-btn"><svg class="ico ico-sm"><use href="#i-globe"/></svg> <span id="lang-current-name">English (United States)</span> <svg class="ico ico-xs"><use href="#i-chevron-down"/></svg></button>
      </div>
      <h3 class="set-subhead" data-i18n="st.theme">Theme</h3>
      <div class="theme-cards" id="theme-cards">
        <button class="theme-card" data-theme-choice="system">
          <div class="theme-card-preview theme-card-preview-system">
            <div class="tcp-bar"></div><div class="tcp-line"></div><div class="tcp-line short"></div>
          </div>
          <span class="theme-card-label" data-i18n="st.themeSystem">System</span>
        </button>
        <button class="theme-card" data-theme-choice="light">
          <div class="theme-card-preview theme-card-preview-light">
            <div class="tcp-bar"></div><div class="tcp-line"></div><div class="tcp-line short"></div>
          </div>
          <span class="theme-card-label" data-i18n="st.themeLight">Light</span>
        </button>
        <button class="theme-card" data-theme-choice="dark">
          <div class="theme-card-preview theme-card-preview-dark">
            <div class="tcp-bar"></div><div class="tcp-line"></div><div class="tcp-line short"></div>
          </div>
          <span class="theme-card-label" data-i18n="st.themeDark">Dark</span>
        </button>
      </div>

      <h3 class="set-subhead">Preferences</h3>
      <div class="set-row"><div class="set-info"><div class="set-title">Reduce motion</div>
        <div class="set-desc">Reduce animations, or match your system's setting.</div></div>
        <div class="set-ctl"><div class="seg3" id="motion-seg" role="radiogroup">
          <button class="seg3-btn" data-motion-choice="system">System</button>
          <button class="seg3-btn" data-motion-choice="on">On</button>
          <button class="seg3-btn" data-motion-choice="off">Off</button>
        </div></div></div>
      <div class="set-row"><div class="set-info"><div class="set-title">Use pointer cursor</div>
        <div class="set-desc">Show a pointer cursor over clickable buttons, tabs, and menu items.</div></div>
        <div class="set-ctl"><span class="pointer-cursor-state" data-pointer-cursor-label></span><span class="switch" role="switch" data-managed="pointer-cursor" aria-checked="true" tabindex="0"></span></div></div>
      <div class="set-row"><div class="set-info"><div class="set-title">UI font family</div>
        <div class="set-desc" data-ui-font-family-desc>Font used across the interface chrome.</div></div>
        <div class="set-ctl"><button class="btn btn-outline btn-sm" id="ui-font-family-btn"><span data-ui-font-family-label>Inter</span> <svg class="ico ico-xs"><use href="#i-chevron-down"/></svg></button></div></div>
      <div class="set-row"><div class="set-info"><div class="set-title">Code font family</div>
        <div class="set-desc" data-code-font-family-desc>Font used for code blocks in chat and the file viewer.</div></div>
        <div class="set-ctl"><button class="btn btn-outline btn-sm" id="code-font-family-btn"><span data-code-font-family-label>JetBrains Mono</span> <svg class="ico ico-xs"><use href="#i-chevron-down"/></svg></button></div></div>
      <div class="set-row"><div class="set-info"><div class="set-title">UI font size</div>
        <div class="set-desc" data-ui-font-desc>Base size the whole interface scales from.</div></div>
        <div class="set-ctl">
          <button class="btn btn-sm btn-outline" data-ui-font-down>−</button>
          <span class="term-font-size-val" data-ui-font-val style="display:inline-block;min-width:38px">12.5px</span>
          <button class="btn btn-sm btn-outline" data-ui-font-up>+</button>
        </div></div>

      <!-- Hidden, not deleted: both controls below were inert mock dropdowns
           (nothing read either choice). Unhide when they're really wired. -->
      <h3 class="set-subhead" style="display:none">Other</h3>
      <div class="set-row" style="display:none"><div class="set-info"><div class="set-title">Open files in</div>
        <div class="set-desc">Editor used when the agent references a file (e.g. code -g {file}:{line}).</div></div>
        <div class="set-ctl"><button class="btn btn-outline btn-sm">VS Code <svg class="ico ico-xs"><use href="#i-chevron-down"/></svg></button></div></div>
      <div class="set-row" style="display:none"><div class="set-info"><div class="set-title">Tool transparency</div>
        <div class="set-desc">How much of the agent's tool activity is shown in the stream.</div></div>
        <div class="set-ctl"><button class="btn btn-outline btn-sm">Normal <svg class="ico ico-xs"><use href="#i-chevron-down"/></svg></button></div></div>`,
    models: `<h2>Models</h2>`,   /* models.js takes over this section on show */
    // account.js takes over this section on show INSIDE Electron; this static
    // mock is what a plain static-page preview (no window.kryex bridge) shows
    // instead — see account.js's own top comment. Generic placeholder person,
    // not a real account.
    account: `
      <h2>Account</h2>
      <div class="set-row"><div class="set-info"><div class="set-title">Jane Doe — jane@example.com</div>
        <div class="set-desc">Signed in via Kryex Cloud · license valid · renews via entitlement</div></div>
        <div class="set-ctl"><span class="badge badge-accent">KRYEX PRO</span></div></div>
      <div class="set-row"><div class="set-info"><div class="set-title">Gateway quota</div>
        <div class="set-desc num">82% of daily tokens used · resets 00:00 UTC</div></div>
        <div class="set-ctl"><button class="btn btn-outline btn-sm">Request more access</button></div></div>
      <div class="set-row"><div class="set-info"><div class="set-title">Coupon</div>
        <div class="set-desc">Redeem an entitlement code (KRYEX-XXXX-XXXX).</div></div>
        <div class="set-ctl"><button class="btn btn-outline btn-sm">Redeem…</button></div></div>
      <div class="set-row"><div class="set-info"><div class="set-title">Sign out</div>
        <div class="set-desc">Local sessions and models stay on this machine.</div></div>
        <div class="set-ctl"><button class="btn btn-danger btn-sm">Sign out</button></div></div>`,
    usage: `<h2>Usage</h2>`,   /* usage.js takes over this section on show */
    requests: `<h2>My requests</h2>`,   /* my-requests.js takes over this section on show */
    reports: `<h2>My reports</h2>`,     /* my-reports.js takes over this section on show */
    import: `<h2>Import sessions</h2>`, /* session-import.js takes over this section on show */
    websearch: `<h2>Web search</h2>`,   /* web-search-settings.js takes over this section on show */
    capabilities: `<h2>Capabilities</h2>`,   /* capabilities.js takes over this section on show */
    memory: `<h2>Memory</h2>`,   /* memory.js takes over this section on show */
    skills: `<h2>Skills</h2>`,   /* memory.js takes over this section too — see its own comment */
    avatar: `<h2>Avatar</h2>`,   /* avatar.js takes over this section on show */
    connectors: `<h2>Connectors</h2>`,
    connections: `
      <h2>Connections</h2>
      <div class="set-row"><div class="set-info"><div class="set-title">Azure DevOps</div>
        <div class="set-desc">dev.azure.com/Kryex-Labs · PAT stored locally (DPAPI)</div></div>
        <div class="set-ctl"><span class="badge badge-ok">CONNECTED</span></div></div>
      <div class="set-row"><div class="set-info"><div class="set-title">Jira</div>
        <div class="set-desc">kryexlabs.atlassian.net · used for ticket context in commits & PRs</div></div>
        <div class="set-ctl"><span class="badge badge-ok">CONNECTED</span></div></div>
      <div class="set-row"><div class="set-info"><div class="set-title">Test all connections</div>
        <div class="set-desc">Verifies credentials without sending any repository data.</div></div>
        <div class="set-ctl"><button class="btn btn-outline btn-sm">Run tests</button></div></div>`,
    terminal: `
      <h2>Terminal</h2>
      <div class="set-row"><div class="set-info"><div class="set-title">Default shell</div>
        <div class="set-desc" data-shell-desc>Shell launched for new terminal tabs.</div></div>
        <div class="set-ctl"><button class="btn btn-outline btn-sm" id="term-shell-btn"><span data-shell-label>…</span> <svg class="ico ico-xs"><use href="#i-chevron-down"/></svg></button></div></div>
      <div class="set-row"><div class="set-info"><div class="set-title">Font</div>
        <div class="set-desc" data-font-desc>…</div></div>
        <div class="set-ctl"><button class="btn btn-outline btn-sm" id="term-font-btn">Change… <svg class="ico ico-xs"><use href="#i-chevron-down"/></svg></button></div></div>
      <div class="set-row"><div class="set-info"><div class="set-title">Agent terminal visibility</div>
        <div class="set-desc">Show a read-only tab when the agent runs commands.</div></div>
        <div class="set-ctl">
          <span class="agent-vis-state" data-agent-vis-label></span>
          <span class="switch" role="switch" data-managed="agent-term-vis" aria-checked="true" tabindex="0"></span>
        </div></div>`,
  };

  // ── Universal settings search ──────────────────────────────────────────
  // Two layers: a small static map of the 10 top-level nav destinations
  // (always searchable, even before anything's rendered), plus a LIVE index
  // scanned straight out of #settings-content's real DOM for everything
  // else — model names, connections, capability toggles, account rows.
  // Several of those sections (models/account/usage/gateway/connections)
  // are actually owned by their own JS files and fetch real, changing data
  // (e.g. connections.js polls Kryex Cloud for whatever your admin has
  // granted) — a hand-typed list would go stale the moment an admin adds a
  // new MCP/connection. Scanning the rendered DOM instead means the search
  // index is exactly what's on screen, automatically, forever.
  // Key order = the grouped nav order in index.html (General, Agent,
  // Integrations, This computer), so search results list in the same order.
  const SETTINGS_SECTION_LABEL = {
    general: 'Appearance', avatar: 'Avatar', account: 'Account', usage: 'Usage', requests: 'My requests', reports: 'My reports',
    models: 'Models', capabilities: 'Capabilities', websearch: 'Web search', skills: 'Skills', memory: 'Memory',
    connections: 'Connections', connectors: 'Connectors', gateway: 'Gateway',
    terminal: 'Terminal', import: 'Import sessions',
  };
  const SETTINGS_SECTION_ICON = {
    general: 'i-settings', models: 'i-box', account: 'i-user', usage: 'i-chart', requests: 'i-bell', reports: 'i-bug',
    gateway: 'i-globe', connections: 'i-link', connectors: 'i-plug', capabilities: 'i-sliders',
    memory: 'i-database', skills: 'i-spark', avatar: 'i-robot', terminal: 'i-terminal', websearch: 'i-search', import: 'i-download',
  };
  const SETTINGS_SECTION_ORDER = Object.keys(SETTINGS_SECTION_LABEL);
  // Genuinely fixed control labels — these sections are rendered directly
  // by THIS file (no fetch, no per-org variance in which controls exist,
  // only in their on/off state), so hand-listing them is accurate rather
  // than a guess, and makes them searchable instantly instead of only
  // after the page's first visit.
  const SETTINGS_STATIC_SUBITEMS = {
    general: ['Theme', 'Reduce motion', 'Use pointer cursor', 'UI font family', 'Code font family', 'UI font size'],
    terminal: ['Default shell', 'Font', 'Agent terminal visibility'],
    import: ['Claude Code', 'Codex', 'Gemini CLI', 'OpenCode', 'Import sessions from other coding tools'],
    capabilities: ['Save Cost', 'Document text extraction', 'Design & Diagrams', 'Tool Loading', 'Never confirm plans in Bypass mode',
      'Full autonomy in Bypass mode', 'Interface tooltips', 'Desktop notifications'],
    // Rendered by web-search-settings.js (fixed rows; the org line only when the org provides search).
    websearch: ['Search provider', 'Search API key', 'SearXNG URL', 'Test search', 'Organization search'],
    avatar: ['Avatar style', 'Dashboard companion', 'Live agent avatar', 'Speech bubbles'],
    // Rendered by memory.js / account.js (fixed rows, state varies only).
    memory: ['Remember corrections for this repo', 'Project instructions', 'Global instructions',
      'Remember failed attempts across sessions', 'Auto-recover from stuck loops', 'Auto-clean no-workspace sessions after'],
    account: ['Profile photo', 'Log out of all devices', 'Your role', 'Organization', 'Team', 'Organization ID', 'Member since',
      'Models included with your plan', 'Active sessions', 'Sync account', 'Sign out', "Your organization's instructions"],
  };
  // Whatever the DOM scanner has seen in a section is remembered across
  // launches, so a row that only exists after a fetch (a connection, a
  // skill, a signed-in account row) stays searchable from the palette
  // without reopening that page first. Refreshed every time it's shown.
  const SETTINGS_INDEX_LS = 'kryexSettingsSearchIndex.v1';
  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  // Real controls only — reads each element's OWN text, not its
  // descendants', so a model row's context-window chip (nested inside
  // .mm-name) doesn't get glued onto the model's name.
  function directText(el) {
    let s = '';
    el.childNodes.forEach(n => { if (n.nodeType === Node.TEXT_NODE) s += n.textContent; });
    return s.replace(/\s+/g, ' ').trim();
  }
  const SETTINGS_SCAN_SELECTOR = '.set-title, .mm-name, .conn-name, h3.set-subhead, .sk-row-name';
  function scanSettingsContent(root) {
    const seen = new Set();
    const out = [];
    root.querySelectorAll(SETTINGS_SCAN_SELECTOR).forEach(el => {
      const label = directText(el) || el.textContent.trim();
      if (!label || label.length > 60) return;
      const key = label.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      out.push(label);
    });
    return out;
  }
  // section -> array of real labels last scanned out of its rendered DOM.
  const settingsDynamicIndex = (() => {
    try { const v = JSON.parse(localStorage.getItem(SETTINGS_INDEX_LS) || '{}'); return v && typeof v === 'object' ? v : {}; }
    catch { return {}; }
  })();
  let settingsIndexSaveTimer = null;
  function saveSettingsIndexSoon() {
    clearTimeout(settingsIndexSaveTimer);
    settingsIndexSaveTimer = setTimeout(() => {
      try { localStorage.setItem(SETTINGS_INDEX_LS, JSON.stringify(settingsDynamicIndex)); } catch {}
    }, 800);
  }
  let settingsIndexObserver = null;
  // Keeps the CURRENTLY open section's index fresh for as long as it stays
  // open — several sections (connections/usage/account) keep polling and
  // re-rendering themselves after the initial load, so a one-time scan
  // right after selectSection() would miss real data that only shows up a
  // moment later (or changes later, e.g. a new connection appearing).
  function watchSettingsContentForSearch(section) {
    const content = $('#settings-content');
    settingsIndexObserver?.disconnect();
    if (!content) return;
    const rescan = () => {
      const labels = scanSettingsContent(content);
      // A section mid-load (skeleton / empty) must not wipe what was remembered.
      if (labels.length || !settingsDynamicIndex[section]) settingsDynamicIndex[section] = labels;
      saveSettingsIndexSoon();
    };
    rescan();
    settingsIndexObserver = new MutationObserver(rescan);
    settingsIndexObserver.observe(content, { childList: true, subtree: true, characterData: true });
  }
  // Models and Connections are read straight from the SAME in-memory data
  // their own files already fetch (window.__kryexModelsSearchLabels /
  // __kryexConnectionsSearchLabels) instead of scanning rendered HTML —
  // models.js loads at app boot regardless of Settings, so it's correct
  // from the very first keystroke; connections.js is kicked off silently
  // the moment Settings first opens (see the 'kryex:settings-preload'
  // dispatch in openSettings, below) so it's usually warm by the time
  // someone actually types. `null` back from the connections getter means
  // "hasn't loaded yet" — surfaced as a small loading note rather than
  // silently looking empty.
  function getLiveSectionLabels(section) {
    if (section === 'models') return window.__kryexModelsSearchLabels?.() ?? [];
    if (section === 'connections') return window.__kryexConnectionsSearchLabels?.();
    if (section === 'connectors') return window.__kryexConnectorsSearchLabels?.() ?? null;
    return null; // not a live-data section — caller falls back to static + scanned
  }
  const settingsSearchInput = $('#settings-search-input');
  const settingsSearchResults = $('#settings-search-results');
  const settingsNavList = $('#settings-nav-list');
  // Real, live-reported issue: the search box felt like only its bottom
  // edge was reliably clickable — could not be reproduced as a CSS/DOM hit-
  // box bug directly, but a click anywhere in this whole control's wrapper
  // (icon padding included) should always land you in the input regardless
  // of the exact pixel, the same way clicking a <label> focuses its input.
  // Purely defensive/additive — never changes what typing/search itself do.
  $('.settings-search')?.addEventListener('click', () => settingsSearchInput?.focus());
  // Every searchable settings destination, in nav order: each section
  // itself plus every row label known for it (static + scanned + live).
  // ONE collector shared by the Settings sheet's own search box and the
  // command palette (window.__kryexSettingsSearchEntries), so both always
  // offer exactly the same set.
  function collectSettingsEntries() {
    const matches = [];
    let connectionsLoading = false;
    for (const section of SETTINGS_SECTION_ORDER) {
      const topLabel = SETTINGS_SECTION_LABEL[section];
      matches.push({ section, label: topLabel, icon: SETTINGS_SECTION_ICON[section], top: true });
      const live = getLiveSectionLabels(section);
      if (section === 'connections' && live === null) connectionsLoading = true;
      const labels = live !== null ? (live || [])
        : [...(SETTINGS_STATIC_SUBITEMS[section] || []), ...(settingsDynamicIndex[section] || [])];
      for (const label of labels) {
        if (label.toLowerCase() === topLabel.toLowerCase()) continue; // skip dupes of the h2 itself
        matches.push({ section, label, icon: SETTINGS_SECTION_ICON[section], top: false });
      }
    }
    // De-dupe (a static subitem the user has also visited — and so also
    // picked up by the DOM scanner — would otherwise show twice).
    const seen = new Set();
    const entries = matches.filter(m => {
      const k = `${m.section} ${m.label.toLowerCase()}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    return { entries, connectionsLoading };
  }
  window.__kryexSettingsSearchEntries = () => collectSettingsEntries().entries
    .map(m => ({ ...m, sectionLabel: SETTINGS_SECTION_LABEL[m.section] || m.section }));
  function renderSettingsSearch(query) {
    const q = query.trim().toLowerCase();
    if (!settingsSearchResults || !settingsNavList) return;
    if (!q) {
      settingsSearchResults.hidden = true;
      settingsSearchResults.innerHTML = '';
      settingsNavList.style.display = '';
      return;
    }
    settingsNavList.style.display = 'none';
    settingsSearchResults.hidden = false;
    const { entries, connectionsLoading } = collectSettingsEntries();
    const deduped = entries.filter(m => m.label.toLowerCase().includes(q));
    const loadingNote = connectionsLoading
      ? `<div class="settings-search-empty">Still loading Connections — results from that page may be incomplete for a moment.</div>` : '';
    if (!deduped.length) {
      settingsSearchResults.innerHTML = `<div class="settings-search-empty">No settings match "${escapeHtml(query.trim())}"</div>${loadingNote}`;
      return;
    }
    settingsSearchResults.innerHTML = deduped.map(m => `
      <button class="settings-nav-item search-result-item" data-section="${m.section}" data-jump-label="${escapeHtml(m.label)}">
        <svg class="ico ico-sm"><use href="#${m.icon}"/></svg> ${escapeHtml(m.label)}
        ${m.top ? '' : `<span class="p-cat">${escapeHtml(SETTINGS_SECTION_LABEL[m.section] || '')}</span>`}
      </button>`).join('') + loadingNote;
  }
  // Best-effort jump: finds the row whose visible label matches the picked
  // search result and flashes it — reads whatever's on screen right now, no
  // manifest wiring into each section's own render code required.
  function jumpToSettingsLabel(label) {
    const content = $('#settings-content');
    if (!content || !label) return false;
    const norm = s => (s || '').trim().toLowerCase();
    const nodes = content.querySelectorAll(SETTINGS_SCAN_SELECTOR);
    const target = [...nodes].find(n => norm(directText(n) || n.textContent) === norm(label));
    if (!target) return false;
    const row = target.closest('.set-row, .mm-row, .conn-row, .sk-row') || target;
    row.scrollIntoView({ behavior: 'smooth', block: 'center' });
    row.classList.remove('search-flash');
    void row.offsetWidth; // restart the animation if the same row flashes twice in a row
    row.classList.add('search-flash');
    return row;
  }
  // Deep link used by the command palette: open the exact pane, then find
  // and flash the row. Several sections render after a fetch, so it keeps
  // looking for a short while instead of giving up on the first frame.
  window.__kryexOpenSettingsAt = (section, label) => {
    openSettings(section || 'general');
    if (!label || label === SETTINGS_SECTION_LABEL[section]) return;
    const started = Date.now();
    let row = null;
    const tryJump = () => {
      if (!scrim.classList.contains('open') || window.__kryexCurrentSettingsSection?.() !== section) return;
      // Found it — but a section that re-renders once its data arrives
      // replaces the row, so follow it to the new one for a moment.
      if (row && row.isConnected) { if (Date.now() - started < 2500) setTimeout(tryJump, 150); return; }
      row = jumpToSettingsLabel(label) || null;
      if (Date.now() - started < 3000) setTimeout(tryJump, row ? 150 : 120);
    };
    setTimeout(tryJump, 0);
  };
  function clearSettingsSearch() {
    if (settingsSearchInput) settingsSearchInput.value = '';
    renderSettingsSearch('');
  }
  settingsSearchInput?.addEventListener('input', () => renderSettingsSearch(settingsSearchInput.value));
  settingsSearchResults?.addEventListener('click', e => {
    const btn = e.target.closest('.search-result-item');
    if (!btn) return;
    const section = btn.dataset.section;
    const jumpLabel = btn.dataset.jumpLabel;
    selectSection(section);
    clearSettingsSearch();
    if (jumpLabel && jumpLabel !== SETTINGS_SECTION_LABEL[section]) {
      requestAnimationFrame(() => jumpToSettingsLabel(jumpLabel));
    }
  });

  let settingsPreloadFired = false;
  function openSettings(section = 'general') {
    scrim.classList.add('open');
    clearSettingsSearch();
    selectSection(section);
    // Kicks off connections.js's real background fetch once per session —
    // a plain event dispatch, not a DOM render, so it never touches
    // whatever section is actually on screen (see connections.js's own
    // listener + its render()'s existing "only if this section is open"
    // guard). Lets Connections show up in search right away instead of
    // only after the user has clicked into that page once.
    if (!settingsPreloadFired) { settingsPreloadFired = true; window.dispatchEvent(new CustomEvent('kryex:settings-preload')); }
  }
  function selectSection(section) {
    $$('.settings-nav-item').forEach(b => b.classList.toggle('active', b.dataset.section === section));
    $('#settings-content').innerHTML = SECTIONS[section] || SECTIONS.general;
    // re-bind switches injected into settings — decorative/unwired ones
    // just flip their own visual state; a switch marked data-managed owns
    // a REAL persisted value and binds its own handler instead (see
    // capabilities.js), so it's skipped here to avoid double-binding.
    $$('#settings-content .switch').forEach(s => {
      if (s.dataset.managed) return;
      s.addEventListener('click', () => s.setAttribute('aria-checked', s.getAttribute('aria-checked') !== 'true'));
    });
    // Agent terminal visibility — wired HERE, inline, in the exact same
    // function and timing as the decorative switches right above, rather
    // than a separate file listening for a custom event. A cross-file,
    // cross-event rebind was hard to rule out as the reason this one
    // switch (and only this one) stopped responding — this removes that
    // whole indirection: same call, same tick, same proven-working path.
    const agentSw = $('#settings-content .switch[data-managed="agent-term-vis"]');
    const agentLabel = $('#settings-content [data-agent-vis-label]');
    if (agentSw) {
      const enabled = window.__kryexAgentTermEnabled ? window.__kryexAgentTermEnabled() : true;
      agentSw.setAttribute('aria-checked', enabled ? 'true' : 'false');
      paintManagedSwitch(agentSw, agentLabel, enabled);
      const flip = () => {
        const next = agentSw.getAttribute('aria-checked') !== 'true';
        agentSw.setAttribute('aria-checked', String(next));
        paintManagedSwitch(agentSw, agentLabel, next);
        window.__kryexSetAgentTermEnabled?.(next);
        window.kryex?.log?.('info', `[settings] agent terminal visibility -> ${next}`);
        console.log(`[kryex] agent terminal visibility switch clicked -> ${next}`);
      };
      agentSw.addEventListener('click', flip);
      agentSw.addEventListener('keydown', e => {
        if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); }
      });
    }

    // Theme — three visual preview cards, not a text dropdown (a card
    // shows what you're actually picking; a word doesn't). Clicking
    // applies immediately — no confirm step, no popover, same applyTheme()
    // the titlebar icon uses so the two can never disagree with each other.
    if (section === 'general') {
      const cardsWrap = $('#theme-cards');
      const syncThemeCards = () => {
        const pref = document.documentElement.dataset.themePref || 'dark';
        cardsWrap?.querySelectorAll('.theme-card').forEach(c => {
          c.classList.toggle('selected', c.dataset.themeChoice === pref);
          c.setAttribute('aria-pressed', c.dataset.themeChoice === pref ? 'true' : 'false');
        });
      };
      syncThemeCards();
      cardsWrap?.querySelectorAll('.theme-card').forEach(card => {
        card.addEventListener('click', () => {
          applyTheme(card.dataset.themeChoice);
          syncThemeCards();
          // Pointer cursor's switch sits in this SAME section, right below
          // the cards — its inline-painted colors were read from the OLD
          // theme and won't self-update just because data-theme changed
          // (that's the whole reason they're painted inline in the first
          // place). Re-paint every managed switch currently on screen so
          // switching Light/Dark here doesn't leave a stale-colored one
          // sitting right underneath the cards you just clicked.
          $$('#settings-content .switch[data-managed]').forEach(sw => {
            const lbl = sw.parentElement?.querySelector('[data-agent-vis-label], [data-pointer-cursor-label]');
            paintManagedSwitch(sw, lbl, sw.getAttribute('aria-checked') === 'true');
          });
        });
      });
      // If "System" is selected and the OS theme changes while Settings is
      // open, the cards' selected ring should stay correct — applyTheme
      // already re-resolves data-theme; this just keeps this render in sync.
      window.matchMedia?.('(prefers-color-scheme: dark)')?.addEventListener?.('change', syncThemeCards);

      // Reduce motion — System / On / Off, same 3-state shape as the
      // reference. "System" reads prefers-reduced-motion live; "On" forces
      // it regardless of OS; "Off" never reduces motion even if the OS
      // asks for it (an explicit override, not just a default).
      const motionSeg = $('#motion-seg');
      const syncMotionSeg = () => {
        const pref = window.__kryexReduceMotionPref?.() || 'system';
        motionSeg?.querySelectorAll('.seg3-btn').forEach(b => b.classList.toggle('active', b.dataset.motionChoice === pref));
      };
      syncMotionSeg();
      motionSeg?.querySelectorAll('.seg3-btn').forEach(btn => {
        btn.addEventListener('click', () => { window.__kryexSetReduceMotion?.(btn.dataset.motionChoice); syncMotionSeg(); });
      });

      // Pointer cursor — same bulletproof inline-painted switch as Agent
      // terminal visibility (see that switch's own comment for why: never
      // trust the [aria-checked] CSS selector alone to be visibly obvious).
      const pcSw = $('#settings-content .switch[data-managed="pointer-cursor"]');
      const pcLabel = $('#settings-content [data-pointer-cursor-label]');
      if (pcSw) {
        const enabled = window.__kryexPointerCursorEnabled ? window.__kryexPointerCursorEnabled() : true;
        pcSw.setAttribute('aria-checked', enabled ? 'true' : 'false');
        paintManagedSwitch(pcSw, pcLabel, enabled);
        const flip = () => {
          const next = pcSw.getAttribute('aria-checked') !== 'true';
          pcSw.setAttribute('aria-checked', String(next));
          paintManagedSwitch(pcSw, pcLabel, next);
          window.__kryexSetPointerCursor?.(next);
        };
        pcSw.addEventListener('click', flip);
        pcSw.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); } });
      }

      // UI font size — scales the app's 5 --fs-* tokens proportionally
      // from their tokens.css defaults, applied live to every open pane,
      // not just after a reload.
      const uiFontValEl = $('#settings-content [data-ui-font-val]');
      const refreshUiFontVal = () => { if (uiFontValEl) uiFontValEl.textContent = (window.__kryexGetUiFontScale?.() ?? 12.5) + 'px'; };
      refreshUiFontVal();
      $('#settings-content [data-ui-font-down]')?.addEventListener('click', () => { window.__kryexBumpUiFontScale?.(-0.5); refreshUiFontVal(); });
      $('#settings-content [data-ui-font-up]')?.addEventListener('click', () => { window.__kryexBumpUiFontScale?.(0.5); refreshUiFontVal(); });

      // Font family pickers — one shared binder for both UI and Code, so
      // the two can never quietly drift apart in behavior. Each list item
      // renders its OWN label in its OWN font (the whole point: you see
      // what you're about to get, not just its name), inside a scrollable
      // list since the curated set runs 25-30 entries deep.
      function bindFontFamilyPicker({ btn, menu, labelSel, listFn, currentIdFn, setFn, labelFor }) {
        const labelEl = btn?.querySelector(labelSel);
        const refreshLabel = () => { if (labelEl) labelEl.textContent = labelFor(); };
        refreshLabel();
        btn?.addEventListener('click', (e) => {
          e.stopPropagation();
          if (!menu) return;
          const reopening = menu.classList.contains('open');
          document.querySelectorAll('.popover.open').forEach(p => p.classList.remove('open'));
          if (reopening) return;
          const current = currentIdFn();
          const families = listFn();
          menu.innerHTML = `<div class="pop-scroll font-pop-scroll">${families.map(f => `
            <button class="pop-item" data-font-choice="${f.id}">
              <span class="model-name" style="font-family:${escHtml(f.stack)}">${escHtml(f.label)}</span>
              ${f.id === current ? '<svg class="ico ico-sm check"><use href="#i-check"/></svg>' : ''}
            </button>`).join('')}</div>`;
          menu.classList.add('open');
          requestAnimationFrame(() => window.__kryexAnchorPopover?.(btn, menu, { align: 'left', preferBelow: true }));
          menu.querySelectorAll('[data-font-choice]').forEach(item => item.addEventListener('click', (ev) => {
            ev.stopPropagation();
            menu.classList.remove('open');
            setFn(item.dataset.fontChoice);
            refreshLabel();
          }));
        });
      }
      bindFontFamilyPicker({
        btn: $('#ui-font-family-btn'), menu: $('#ui-font-family-menu'),
        labelSel: '[data-ui-font-family-label]',
        listFn: () => window.__kryexListUiFontFamilies?.() || [],
        currentIdFn: () => window.__kryexGetUiFontFamily?.()?.id,
        setFn: (id) => window.__kryexSetUiFontFamily?.(id),
        labelFor: () => window.__kryexGetUiFontFamily?.()?.label || 'Inter',
      });
      bindFontFamilyPicker({
        btn: $('#code-font-family-btn'), menu: $('#code-font-family-menu'),
        labelSel: '[data-code-font-family-label]',
        listFn: () => window.__kryexListCodeFontFamilies?.() || [],
        currentIdFn: () => window.__kryexGetCodeFontFamily?.()?.id,
        setFn: (id) => window.__kryexSetCodeFontFamily?.(id),
        labelFor: () => window.__kryexGetCodeFontFamily?.()?.label || 'JetBrains Mono',
      });
    }

    // Default shell — only ever lists shells pty-manager.js actually
    // detected on THIS machine (see listShells()), never a fixed menu that
    // could claim one is available when it isn't — that mismatch (label
    // said "PowerShell 7", the real spawned shell was legacy PowerShell,
    // which doesn't support &&) is exactly what caused a real, confusing
    // failure earlier. Picking one is live for the NEXT terminal opened;
    // an already-running shell can't be swapped mid-process.
    if (section === 'terminal' && window.kryex?.term) {
      const shellBtn = $('#term-shell-btn');
      const shellLabelEl = shellBtn?.querySelector('[data-shell-label]');
      const shellMenu = $('#term-shell-menu');
      let shellList = [], shellCurrent = '';
      const refreshShellLabel = () => {
        const match = shellList.find(s => s.path === shellCurrent);
        if (shellLabelEl) shellLabelEl.textContent = match ? match.label : 'Unknown';
      };
      Promise.all([window.kryex.term.listShells(), window.kryex.term.getDefaultShell()])
        .then(([shells, current]) => { shellList = shells || []; shellCurrent = current || ''; refreshShellLabel(); })
        .catch(() => { if (shellLabelEl) shellLabelEl.textContent = 'Unavailable'; });
      shellBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!shellMenu) return;
        const reopening = shellMenu.classList.contains('open');
        document.querySelectorAll('.popover.open').forEach(p => p.classList.remove('open'));
        if (reopening) return;
        shellMenu.innerHTML = shellList.length
          ? shellList.map(s => `<button class="pop-item" data-shell-path="${escHtml(s.path)}">
              <span class="model-name">${escHtml(s.label)}</span>
              ${s.path === shellCurrent ? '<svg class="ico ico-sm check"><use href="#i-check"/></svg>' : ''}
            </button>`).join('')
          : `<div class="mm-empty-mini">No shells detected on this machine</div>`;
        shellMenu.classList.add('open');
        requestAnimationFrame(() => window.__kryexAnchorPopover?.(shellBtn, shellMenu, { align: 'left', preferBelow: true }));
        shellMenu.querySelectorAll('[data-shell-path]').forEach(item => item.addEventListener('click', async (ev) => {
          ev.stopPropagation();
          shellMenu.classList.remove('open');
          const path = item.dataset.shellPath;
          const ok = await window.kryex.term.setDefaultShell(path);
          if (ok) { shellCurrent = path; refreshShellLabel(); }
        }));
      });
    }

    // Font — renderer-only (xterm.js rendering, not a process choice), so
    // it lives in localStorage via terminal.js's own setter/getter, and
    // applies to every ALREADY-OPEN terminal tab immediately, not just new
    // ones (see applyFontToAll in terminal.js).
    if (section === 'terminal') {
      const FONT_CHOICES = [
        { label: 'JetBrains Mono', family: "'JetBrains Mono', Consolas, 'Courier New', monospace" },
        { label: 'Cascadia Code',  family: "'Cascadia Code', Consolas, 'Courier New', monospace" },
        { label: 'Fira Code',      family: "'Fira Code', Consolas, 'Courier New', monospace" },
        { label: 'Consolas',       family: "Consolas, 'Courier New', monospace" },
        { label: 'Menlo',          family: "Menlo, Consolas, 'Courier New', monospace" },
        { label: 'Courier New',    family: "'Courier New', monospace" },
      ];
      const fontBtn = $('#term-font-btn');
      const fontDescEl = $('#settings-content [data-font-desc]');
      const fontMenu = $('#term-font-menu');
      const curFont = () => window.__kryexGetTerminalFont?.() || { label: 'JetBrains Mono', size: 11 };
      const refreshFontDesc = () => {
        const pref = curFont();
        if (fontDescEl) fontDescEl.textContent = `${pref.label || 'JetBrains Mono'} · ${pref.size}px`;
      };
      refreshFontDesc();
      fontBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!fontMenu) return;
        const reopening = fontMenu.classList.contains('open');
        document.querySelectorAll('.popover.open').forEach(p => p.classList.remove('open'));
        if (reopening) return;
        const pref = curFont();
        fontMenu.innerHTML = `
          <div class="pop-scroll">
            ${FONT_CHOICES.map(f => `<button class="pop-item" data-font-family="${escHtml(f.family)}" data-font-label="${escHtml(f.label)}">
              <span class="model-name">${escHtml(f.label)}</span>
              ${f.label === pref.label ? '<svg class="ico ico-sm check"><use href="#i-check"/></svg>' : ''}
            </button>`).join('')}
          </div>
          <div class="term-font-size-row">
            <span>Size</span>
            <button class="btn btn-sm btn-outline" data-font-size-down>−</button>
            <span class="term-font-size-val" data-font-size-val>${pref.size}px</span>
            <button class="btn btn-sm btn-outline" data-font-size-up>+</button>
          </div>`;
        fontMenu.classList.add('open');
        requestAnimationFrame(() => window.__kryexAnchorPopover?.(fontBtn, fontMenu, { align: 'left', preferBelow: true }));

        fontMenu.querySelectorAll('[data-font-family]').forEach(item => item.addEventListener('click', (ev) => {
          ev.stopPropagation();
          window.__kryexSetTerminalFont?.({ family: item.dataset.fontFamily, label: item.dataset.fontLabel });
          refreshFontDesc();
          fontMenu.classList.remove('open');
        }));
        const clampSize = (n) => Math.max(9, Math.min(20, n));
        const bumpSize = (delta) => {
          const next = clampSize(curFont().size + delta);
          window.__kryexSetTerminalFont?.({ size: next });
          const val = fontMenu.querySelector('[data-font-size-val]');
          if (val) val.textContent = next + 'px';
          refreshFontDesc();
        };
        fontMenu.querySelector('[data-font-size-down]')?.addEventListener('click', (ev) => { ev.stopPropagation(); bumpSize(-1); });
        fontMenu.querySelector('[data-font-size-up]')?.addEventListener('click', (ev) => { ev.stopPropagation(); bumpSize(1); });
      });
    }

    // account.js owns the real login/register flow — it replaces this
    // section's content with a live view once notified it's on screen.
    window.dispatchEvent(new CustomEvent('kryex:settings-section-shown', { detail: { section } }));
    // Keep the universal search index fresh for whichever section is now
    // showing — see watchSettingsContentForSearch above.
    watchSettingsContentForSearch(section);
  }
  window.__kryexCurrentSettingsSection = () => document.querySelector('.settings-nav-item.active')?.dataset.section;
  // Re-rendered UI (models.js picker, etc.) binds against this instead of a
  // load-time [data-open-settings] scan, so replaced nodes still work.
  window.__kryexOpenSettings = openSettings;
  $$('.settings-nav-item').forEach(b => b.addEventListener('click', () => selectSection(b.dataset.section)));
  $$('[data-open-settings]').forEach(b => b.addEventListener('click', e => {
    e.stopPropagation();
    $$('.popover').forEach(p => p.classList.remove('open'));
    openSettings(b.dataset.openSettings);
  }));
  // Reuses the same 'kryex:settings-section-shown' event every section
  // listener already reacts to (section: null matches none of them) — a
  // section that mounts something live for as long as it's on screen
  // (avatar.js's preview companion, a real rAF loop) needs to hear the
  // overlay actually closing, not just that a DIFFERENT section was
  // picked, or it leaks that loop running invisibly behind the closed
  // sheet forever.
  function closeSettings() {
    scrim.classList.remove('open');
    window.dispatchEvent(new CustomEvent('kryex:settings-section-shown', { detail: { section: null } }));
  }
  scrim.addEventListener('click', e => { if (e.target === scrim) closeSettings(); });
  $('#settings-close')?.addEventListener('click', closeSettings);
  window.__kryexCloseSettings = closeSettings;

  /* ── Command palette ───────────────────────────────────────────────── */
  // The palette itself (search across commands, settings, sessions and
  // their messages, models, integrations, jobs and files) lives in
  // universal-search.js; this file only owns the shortcut and the titlebar
  // button that open it, and the actions it reuses (exported above).
  const palette = $('#palette');
  function openPalette() {
    if (window.__kryexUniversalSearch) window.__kryexUniversalSearch.open();
    else { palette.classList.add('open'); $('#palette-input')?.focus(); }
  }
  function closePalette() {
    if (window.__kryexUniversalSearch) window.__kryexUniversalSearch.close();
    else palette.classList.remove('open');
  }
  $('#open-palette').addEventListener('click', openPalette);
  palette.addEventListener('click', e => { if (e.target === palette) closePalette(); });

  /* ── Global shortcuts ──────────────────────────────────────────────── */
  document.addEventListener('keydown', e => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); }
    else if (mod && e.key.toLowerCase() === 'j') { e.preventDefault(); togglePane('terminal'); }
    else if (mod && e.shiftKey && e.key.toLowerCase() === 'b') { e.preventDefault(); togglePane('browser'); }
    else if (mod && e.key.toLowerCase() === 'b') { e.preventDefault(); toggleSidebar(); }
    else if (mod && e.key === ',') { e.preventDefault(); openSettings(); }
    else if (e.key === 'Escape') { closePalette(); closeSettings(); $$('.popover').forEach(p => p.classList.remove('open')); }
  });

  /* ── Live turn timer (streaming telemetry demo) ────────────────────── */
  const timer = $('#live-timer');
  const tokensEl = $('#live-tokens');
  let secs = 34, toks = 18.2;
  setInterval(() => {
    secs += 1; toks += 0.3 + Math.random() * 0.4;
    if (timer) timer.textContent = `Working · ${secs}s`;
    if (tokensEl) tokensEl.textContent = `${toks.toFixed(1)}k tokens`;
  }, 1000);

  /* ── Session name / workspace chip — real space-pressure responsive ──
     The name ellipsizes continuously via CSS. On top of that, once the
     whole session-id block itself gets squeezed below a usable width by
     its row-1 neighbors (sidebar toggle, search pill, win-controls), the
     workspace chip collapses to a bare folder icon — measured live via
     ResizeObserver, not a window-width guess, so it reacts to whatever is
     actually competing for space in that row. */
  const sessionIdEl = $('.session-id');
  const sessionNameEl = $('.session-id .session-name');
  if (sessionNameEl && sessionIdEl && !sessionIdEl.title) sessionIdEl.title = sessionNameEl.textContent.trim();

  if (sessionIdEl && 'ResizeObserver' in window) {
    const COMPACT_BELOW = 170; // px — below this the full workspace chip no longer fits comfortably
    const ro = new ResizeObserver(entries => {
      for (const entry of entries) {
        sessionIdEl.classList.toggle('compact', entry.contentRect.width < COMPACT_BELOW);
      }
    });
    ro.observe(sessionIdEl);
  }

  /* ── Composer autosize ─────────────────────────────────────────────── */
  const ta = $('.composer textarea');
  ta.addEventListener('input', () => {
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight, 200) + 'px';
  });

  // Boot-time dock sync. This used to call syncDockVisibility(), which no
  // longer exists anywhere — it threw an uncaught ReferenceError on every
  // launch, so the initial dock layout/toggle state was never synced at all.
  // These two are the functions that actually do that job today.
  rebuildDockLayout();
  syncPaneToggleActive();
})();
