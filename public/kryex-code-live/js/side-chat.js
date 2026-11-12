/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Side chat: a floating, independent clarification thread.

   WHAT IT IS: a small agent conversation you can open next to the main one
   to ask something without derailing it ("what is Azure AD?", "is this
   pattern safe?"). It has its own history, its own model, and real tool
   access — but it is NOT a second main chat.

   WHY IT DOESN'T SHARE THE PARENT'S MEMORY (deliberate, not a shortcut):
   the entire reason to open one is "don't pollute the main conversation".
   Feeding side-chat turns into the parent's context would pollute it
   anyway — invisibly, costing tokens and context drift the user can no
   longer see — which is strictly worse than just asking in the main chat.
   The passage you selected travels in as the opening context, which is the
   part that actually matters for a clarification question; and when
   something here DOES turn out to matter, Reply (chat-actions.js) carries
   it back deliberately and visibly. That's a better bridge than automatic
   sync, not a weaker one.

   HOW IT STREAMS WITHOUT TOUCHING stream.js: every turn in this app opens
   its OWN SSE stream via __rpcStream(…, onEvent) keyed by conv_id — there
   is no shared event bus to contend with. So this module runs a completely
   independent turn loop against its own conversation id, and stream.js is
   untouched. Rendering reuses the exported helpers (__kryexRenderMarkdown,
   __kryexBuildToolRowHtml) rather than re-implementing them, so a side
   chat and the main transcript can never drift into looking like two
   different products.

   LIFETIME: one side chat per parent session, held on that session's
   ConvState. Closing the window hides it and keeps the thread; Delete
   starts a fresh one. Its conversation id is prefixed `sc-` so the backend
   keeps it out of the sidebar (see SIDE_CHAT_CONV_PREFIX in code_agent.py)
   — it belongs to its parent session, not to the user's session history.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const HAS_HOST = typeof window.kryex !== 'undefined';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const RECT_LS   = 'kryexSideChatRect';    // window geometry is a UI preference — global, not per-session
  const DOCKED_LS = 'kryexSideChatDocked';
  const MIN_W = 320, MIN_H = 260;
  const DOCK_HINT_PX = 90;                  // drag within this of the right edge to dock

  let win = null;          // the floating window element
  let docked = false;
  let dragEndedAt = 0;

  const Store = () => window.__kryexConvStore;
  const parentConv = () => Store()?.active?.() || null;

  function newSideConvId() {
    const rand = window.crypto?.randomUUID
      ? window.crypto.randomUUID().replace(/-/g, '')
      : Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    return 'sc-' + rand;
  }

  /* One side chat per PARENT session, stored on that session's own state —
     so switching sessions swaps in that session's thread, and a thread can
     never follow the user into an unrelated conversation. `inner` is a
     detached element holding the rendered messages, exactly the pattern
     conv-store.js uses for the main transcript: it survives the window
     being closed and reopened without anything being replayed or rebuilt. */
  // Which side-chat conversation belongs to which session, across restarts
  // (the thread used to vanish on restart while its log stayed on disk).
  const SIDE_IDS_LS = 'kryexSideChatIds';
  function sideIds() {
    try { return JSON.parse(localStorage.getItem(SIDE_IDS_LS) || '{}') || {}; } catch { return {}; }
  }
  function setSideId(parentId, sideId) {
    try {
      const m = sideIds();
      if (sideId) m[parentId] = sideId; else delete m[parentId];
      localStorage.setItem(SIDE_IDS_LS, JSON.stringify(m));
    } catch {}
  }
  /** Forget a session's side chat and delete its stored conversation (used by
   *  "start over" here and when the parent session itself is deleted). */
  function forgetSideChat(parentId) {
    const sideId = sideIds()[parentId];
    setSideId(parentId, '');
    if (sideId && window.__rpc) window.__rpc('POST', '/code/sessions/delete', { conv_id: sideId }).catch(() => {});
  }
  window.__kryexForgetSideChat = forgetSideChat;

  function stateFor(cv) {
    if (!cv) return null;
    if (!cv.sideChat) {
      const savedId = sideIds()[cv.convId];
      const convId = savedId || newSideConvId();
      if (!savedId && cv.convId) setSideId(cv.convId, convId);
      cv.sideChat = {
        convId,
        needsHistory: !!savedId,   // restored after a restart: load its thread on first show
        inner: Object.assign(document.createElement('div'), { className: 'sc-inner' }),
        running: false,
        modelId: '',
        draft: '',
        quote: '',            // opening context from the selection that started it
        quoteUsed: false,
        sessionId: null,
      };
    }
    return cv.sideChat;
  }
  const st = () => stateFor(parentConv());

  /* ── Geometry ─────────────────────────────────────────────────────────── */
  function loadRect() {
    try {
      const r = JSON.parse(localStorage.getItem(RECT_LS) || 'null');
      if (r && Number.isFinite(r.w) && Number.isFinite(r.h)) return r;
    } catch {}
    return null;
  }
  function saveRect() {
    if (!win || docked) return;   // a docked window's size belongs to the dock, not to this preference
    try {
      localStorage.setItem(RECT_LS, JSON.stringify({
        x: win.offsetLeft, y: win.offsetTop, w: win.offsetWidth, h: win.offsetHeight,
      }));
    } catch {}
  }
  /* Always re-clamped against the CURRENT viewport rather than trusted as
     saved. A window placed near the right edge of a large monitor and
     reopened on a smaller one would otherwise restore completely offscreen,
     with no way to drag it back. */
  function applyRect(r) {
    const vw = window.innerWidth, vh = window.innerHeight;
    const w = Math.min(Math.max(r?.w ?? 420, MIN_W), Math.max(MIN_W, vw - 24));
    const h = Math.min(Math.max(r?.h ?? 520, MIN_H), Math.max(MIN_H, vh - 24));
    const x = Math.min(Math.max(r?.x ?? (vw - w - 32), 8), Math.max(8, vw - w - 8));
    const y = Math.min(Math.max(r?.y ?? 88, 8), Math.max(8, vh - h - 8));
    Object.assign(win.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
  }

  /* ── Window shell ─────────────────────────────────────────────────────── */
  function build() {
    if (win && document.body.contains(win)) return win;
    win = document.createElement('div');
    win.className = 'sc-win';
    win.id = 'side-chat';
    win.innerHTML = `
      <div class="sc-head" data-sc-drag>
        <svg class="ico ico-xs sc-head-ico"><use href="#i-spark"/></svg>
        <span class="sc-title">Side chat</span>
        <span class="sc-spacer"></span>
        <button class="sc-hbtn" data-sc="clear" title="Delete this side chat"><svg class="ico ico-xs"><use href="#i-trash"/></svg></button>
        <button class="sc-hbtn" data-sc="dock" title="Dock to side panel"><svg class="ico ico-xs"><use href="#i-panel-right"/></svg></button>
        <button class="sc-hbtn" data-sc="close" title="Close"><svg class="ico ico-xs"><use href="#i-x"/></svg></button>
      </div>
      <div class="sc-body" data-sc-body></div>
      <div class="sc-foot">
        <div class="sc-quote" data-sc-quote hidden>
          <svg class="ico ico-xs sc-quote-ico"><use href="#i-quote"/></svg>
          <span class="sc-quote-text"></span>
          <button class="sc-quote-x" data-sc="unquote" title="Remove context"><svg class="ico ico-xs"><use href="#i-x"/></svg></button>
        </div>
        <div class="sc-input-row">
          <textarea class="sc-ta" data-sc-input rows="1" placeholder="Ask anything…"></textarea>
          <button class="sc-send" data-sc="send" title="Send"><svg class="ico ico-xs ico-fill"><use href="#i-send"/></svg></button>
        </div>
        <div class="sc-bar">
          <button class="sc-model" data-sc="model"><span data-sc-modelname>Default model</span> <svg class="ico ico-xs"><use href="#i-chevron-down"/></svg></button>
          <span class="sc-spacer"></span>
        </div>
      </div>
      <div class="sc-resize sc-resize-n" data-sc-resize="n"></div>
      <div class="sc-resize sc-resize-s" data-sc-resize="s"></div>
      <div class="sc-resize sc-resize-e" data-sc-resize="e"></div>
      <div class="sc-resize sc-resize-w" data-sc-resize="w"></div>
      <div class="sc-resize sc-resize-ne" data-sc-resize="ne"></div>
      <div class="sc-resize sc-resize-nw" data-sc-resize="nw"></div>
      <div class="sc-resize sc-resize-se" data-sc-resize="se"></div>
      <div class="sc-resize sc-resize-sw" data-sc-resize="sw"></div>`;
    document.body.appendChild(win);
    bind();
    applyRect(loadRect());
    return win;
  }

  function bind() {
    win.addEventListener('click', (e) => {
      const act = e.target.closest('[data-sc]')?.dataset.sc;
      if (!act) return;
      e.stopPropagation();
      if (act === 'close')   close();
      if (act === 'clear')   clearThread();
      if (act === 'dock')    toggleDock();
      // One button, two states — exactly how the main composer's send button
      // behaves (see syncComposer in stream.js). A separate Stop control
      // meant two ways to end up looking at a running turn, and the button
      // you were already aiming at did nothing.
      if (act === 'send')    { st()?.running ? stop() : send(); }
      if (act === 'unquote') { const s = st(); if (s) { s.quote = ''; renderQuote(); } }
      if (act === 'model')   openModelMenu(e.target.closest('[data-sc="model"]'));
    });

    const ta = win.querySelector('[data-sc-input]');
    ta.addEventListener('input', () => {
      const s = st(); if (s) s.draft = ta.value;
      ta.style.height = 'auto';
      ta.style.height = Math.min(ta.scrollHeight, 140) + 'px';
    });
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
    });

    dragBy(win.querySelector('[data-sc-drag]'));
    // All 8 edges/corners, not just the bottom-right corner — the window
    // should resize from wherever the user grabs it, same as any normal
    // floating window.
    win.querySelectorAll('[data-sc-resize]').forEach(h => resizeBy(h, h.dataset.scResize));
    window.addEventListener('resize', () => { if (win && !docked && win.classList.contains('open')) applyRect(loadRect()); });
  }

  /* ── Drag, with drag-to-dock ──────────────────────────────────────────── */
  function dragBy(handle) {
    let sx = 0, sy = 0, ox = 0, oy = 0, dragging = false;
    const onMove = (e) => {
      if (!dragging) return;
      const vw = window.innerWidth, vh = window.innerHeight;
      const x = Math.min(Math.max(ox + (e.clientX - sx), 8), Math.max(8, vw - win.offsetWidth - 8));
      const y = Math.min(Math.max(oy + (e.clientY - sy), 8), Math.max(8, vh - win.offsetHeight - 8));
      win.style.left = x + 'px';
      win.style.top  = y + 'px';
      // Dragging toward the right edge offers the dock — the drop zone is
      // shown rather than snapping immediately, so passing over it on the
      // way somewhere else never hijacks the drag.
      showDockHint(e.clientX >= vw - DOCK_HINT_PX);
    };
    const onUp = (e) => {
      if (!dragging) return;
      dragging = false;
      dragEndedAt = Date.now();
      document.body.classList.remove('sc-dragging');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      const wantsDock = e.clientX >= window.innerWidth - DOCK_HINT_PX;
      showDockHint(false);
      if (wantsDock) dock(); else saveRect();
    };
    handle.addEventListener('pointerdown', (e) => {
      if (e.target.closest('[data-sc]')) return;   // a header button is not a drag handle
      if (docked) return;                          // docked: the dock owns placement
      e.preventDefault();
      dragging = true;
      sx = e.clientX; sy = e.clientY;
      ox = win.offsetLeft; oy = win.offsetTop;
      document.body.classList.add('sc-dragging');
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });
  }

  let hintEl = null;
  function showDockHint(on) {
    if (on && !hintEl) {
      hintEl = document.createElement('div');
      hintEl.className = 'sc-dock-hint';
      hintEl.innerHTML = `<span>Drop to dock</span>`;
      document.body.appendChild(hintEl);
    } else if (!on && hintEl) {
      hintEl.remove();
      hintEl = null;
    }
  }

  /* `dir` is any combination of one vertical (n/s) + one horizontal (e/w)
     letter — 'e', 'w', 'n', 's', 'ne', 'nw', 'se', 'sw' — matching which
     edge(s) the handle sits on. Dragging the TOP or LEFT edge has to move
     that edge (top/left) while keeping the OPPOSITE edge fixed in place,
     not just change width/height — otherwise "resize from the left" would
     silently resize from the right instead, which is what a single
     bottom-right-only grip was standing in for before this. */
  function resizeBy(handle, dir) {
    let sx = 0, sy = 0, ow = 0, oh = 0, ox = 0, oy = 0, sizing = false;
    const n = dir.includes('n'), s = dir.includes('s'), e = dir.includes('e'), w = dir.includes('w');
    const onMove = (ev) => {
      if (!sizing) return;
      const vw = window.innerWidth, vh = window.innerHeight;
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (e) {
        win.style.width = Math.min(Math.max(ow + dx, MIN_W), vw - ox - 8) + 'px';
      } else if (w) {
        const maxW = ox + ow - 8;   // right edge is the fixed anchor
        const nw = Math.min(Math.max(ow - dx, MIN_W), maxW);
        win.style.width = nw + 'px';
        win.style.left = (ox + ow - nw) + 'px';
      }
      if (s) {
        win.style.height = Math.min(Math.max(oh + dy, MIN_H), vh - oy - 8) + 'px';
      } else if (n) {
        const maxH = oy + oh - 8;   // bottom edge is the fixed anchor
        const nh = Math.min(Math.max(oh - dy, MIN_H), maxH);
        win.style.height = nh + 'px';
        win.style.top = (oy + oh - nh) + 'px';
      }
    };
    const onUp = () => {
      if (!sizing) return;
      sizing = false;
      document.body.classList.remove('sc-resizing');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      saveRect();
    };
    handle.addEventListener('pointerdown', (ev) => {
      if (docked) return;
      ev.preventDefault(); ev.stopPropagation();
      sizing = true;
      sx = ev.clientX; sy = ev.clientY;
      ow = win.offsetWidth; oh = win.offsetHeight;
      ox = win.offsetLeft; oy = win.offsetTop;
      document.body.classList.add('sc-resizing');
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });
  }

  /* ── Dock / undock ──────────────────────────────────────────────────────
     Docking moves this element into #pane-sidechat — a REAL registered pane
     (see PANE_ORDER in prototype.js) — and then opens that pane through the
     app's own togglePane. Parking the element in #dock directly was the bug
     behind "it goes to the bottom corner and doesn't fill the panel":
     rebuildDockLayout rebuilds the dock's children from PANE_ORDER on every
     pane open/close, so an unregistered element got shoved aside, and the
     dock itself stays display:none whenever no registered pane is open —
     which is why it only ever appeared alongside some other panel. */
  function dock() {
    const host = $('#sc-dock-host');
    if (!host || docked) return;
    docked = true;
    // Cleared so the pane's own layout governs — leftover inline
    // left/top/width/height from floating mode would fight it.
    win.style.cssText = '';
    win.classList.add('sc-docked');
    host.appendChild(win);
    if (!window.__kryexPaneVisible?.('sidechat')) window.__kryexTogglePane?.('sidechat');
    try { localStorage.setItem(DOCKED_LS, '1'); } catch {}
    syncDockBtn();
  }
  function undock() {
    if (!docked) return;
    docked = false;
    win.classList.remove('sc-docked');
    document.body.appendChild(win);
    // Close the now-empty pane, so the dock doesn't keep a blank slot open
    // (and collapses entirely if this was the only pane showing).
    if (window.__kryexPaneVisible?.('sidechat')) window.__kryexTogglePane?.('sidechat');
    applyRect(loadRect());
    try { localStorage.setItem(DOCKED_LS, '0'); } catch {}
    syncDockBtn();
  }
  function toggleDock() { docked ? undock() : dock(); }
  function syncDockBtn() {
    const btn = win?.querySelector('[data-sc="dock"]');
    if (!btn) return;
    btn.title = docked ? 'Pop out to a floating window' : 'Dock to side panel';
    btn.querySelector('use')?.setAttribute('href', docked ? '#i-external' : '#i-panel-right');
  }

  /* ── Open / close / clear ─────────────────────────────────────────────── */
  function open(quoteText) {
    build();
    const s = st();
    if (!s) return;
    if (quoteText) { s.quote = quoteText; s.quoteUsed = false; }
    if (!docked && localStorage.getItem(DOCKED_LS) === '1') dock();
    // Already-docked but the pane was closed behind it (see close() below) —
    // reopening the side chat has to bring its pane back, or the window
    // would be "open" inside a hidden pane and appear not to open at all.
    else if (docked && !window.__kryexPaneVisible?.('sidechat')) window.__kryexTogglePane?.('sidechat');
    win.classList.add('open');
    mount();
    syncDockBtn();
    win.querySelector('[data-sc-input]').focus();
  }
  function close() {
    // Hide, never destroy — the thread stays on the parent session so
    // reopening shows exactly what was there. Delete is the explicit
    // "start over", and it's a separate button for that reason.
    win?.classList.remove('open');
    // While DOCKED, hiding the window is not enough: its host pane stays
    // registered as visible, so visiblePaneKeys() keeps counting it, the
    // dock never gets `dock-hidden`, and the side panel sits there holding
    // width with nothing in it. Close the pane too — `docked` is left true
    // on purpose, so reopening returns it to the dock rather than silently
    // demoting it to a floating window.
    if (docked && window.__kryexPaneVisible?.('sidechat')) window.__kryexTogglePane?.('sidechat');
  }
  function clearThread() {
    const cv = parentConv();
    if (!cv) return;
    forgetSideChat(cv.convId);  // the old thread's stored log goes too
    cv.sideChat = null;         // next stateFor() mints a fresh thread + conv id
    mount();
  }

  /* A side chat restored after a restart: draw its saved thread (user and
     assistant text; tool activity isn't replayed) once, on first show. */
  async function loadHistory(s) {
    s.needsHistory = false;
    let data = null;
    try { data = (await window.__rpc('POST', '/code/sessions/load', { conv_id: s.convId }))?.body; } catch { return; }
    const msgs = (data && (data.display_messages || data.messages)) || [];
    const textOf = (c) => typeof c === 'string' ? c
      : Array.isArray(c) ? c.filter(b => b && b.type === 'text').map(b => b.text || '').join('\n') : '';
    let drew = false;
    for (const m of msgs) {
      if (!m || m._nudge) continue;
      const t = textOf(m.content).trim();
      if (!t) continue;
      if (!drew) { s.inner.replaceChildren(); drew = true; }
      if (m.role === 'user') addUser(s, t);
      else if (m.role === 'assistant') {
        const d = document.createElement('div');
        d.className = 'sc-cell sc-cell-agent';
        const md = document.createElement('div');
        md.className = 'sc-md';
        md.innerHTML = renderBlockMd(t);
        d.appendChild(md);
        s.inner.appendChild(d);
      }
    }
    if (drew && st() === s) scrollDown();
  }

  /* Swap in THIS parent session's thread — same reattach-don't-rebuild rule
     the main transcript uses, so nothing is replayed and nothing is lost. */
  function mount() {
    if (!win) return;
    const s = st();
    const body = win.querySelector('[data-sc-body]');
    if (!s) { body.replaceChildren(); return; }
    if (!s.inner.childElementCount) showEmpty(s);
    if (s.needsHistory) loadHistory(s);
    body.replaceChildren(s.inner);
    const ta = win.querySelector('[data-sc-input]');
    ta.value = s.draft || '';
    renderQuote();
    renderModelName();
    scrollDown();
  }
  function showEmpty(s) {
    s.inner.innerHTML = `<div class="sc-empty">
      <div class="sc-empty-glyph"><svg class="ico ico-sm"><use href="#i-spark"/></svg></div>
      <div class="sc-empty-title">Side chat</div>
    </div>`;
  }
  function renderQuote() {
    const s = st();
    const box = win?.querySelector('[data-sc-quote]');
    if (!box) return;
    const has = !!(s && s.quote && !s.quoteUsed);
    box.hidden = !has;
    if (has) box.querySelector('.sc-quote-text').textContent = s.quote;
  }
  function scrollDown() {
    const body = win?.querySelector('[data-sc-body]');
    if (body) body.scrollTop = body.scrollHeight;
  }

  /* ── Model picker ─────────────────────────────────────────────────────── */
  function modelList() { return window.__kryexModels || []; }
  function renderModelName() {
    const s = st();
    const el = win?.querySelector('[data-sc-modelname]');
    if (!el) return;
    const m = modelList().find(x => x.id === s?.modelId);
    el.textContent = m ? (m.label || m.model_id || m.id) : 'Default model';
  }
  function openModelMenu(anchor) {
    let menu = $('#sc-model-menu');
    if (!menu) {
      menu = document.createElement('div');
      menu.className = 'popover';
      menu.id = 'sc-model-menu';
      document.body.appendChild(menu);
    }
    const s = st();
    const list = modelList();
    menu.innerHTML = `<div class="pop-scroll">
      <button class="pop-item${!s?.modelId ? ' selected' : ''}" data-sc-model="">
        <span class="model-name">Default model</span><svg class="ico ico-sm check"><use href="#i-check"/></svg>
      </button>
      ${list.map(m => `<button class="pop-item${m.id === s?.modelId ? ' selected' : ''}" data-sc-model="${esc(m.id)}">
        <span class="model-name">${esc(m.label || m.model_id || m.id)}</span>
        <svg class="ico ico-sm check"><use href="#i-check"/></svg>
      </button>`).join('')}
      ${!list.length ? `<div class="mm-empty-mini">No models yet</div>` : ''}
    </div>`;
    document.querySelectorAll('.popover.open').forEach(p => p.classList.remove('open'));
    menu.classList.add('open');
    requestAnimationFrame(() => window.__kryexAnchorPopover?.(anchor, menu, { align: 'left', preferBelow: true }));
    menu.querySelectorAll('[data-sc-model]').forEach(btn => btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const cur = st();
      if (cur) cur.modelId = btn.dataset.scModel || '';
      menu.classList.remove('open');
      renderModelName();
    }));
  }
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#sc-model-menu') && !e.target.closest('[data-sc="model"]')) {
      $('#sc-model-menu')?.classList.remove('open');
    }
  });

  /* ── Cells ────────────────────────────────────────────────────────────── */
  function addUser(s, text, quote) {
    s.inner.querySelector('.sc-empty')?.remove();
    const d = document.createElement('div');
    d.className = 'sc-cell sc-cell-user';
    if (quote) {
      const q = document.createElement('div');
      q.className = 'sc-sent-quote';
      q.textContent = quote;
      d.appendChild(q);
    }
    const b = document.createElement('div');
    b.className = 'sc-bubble';
    // Same structured-content rendering as the main transcript's user
    // bubble (stream.js's renderUserBubbleContent) — one shared parser, so
    // a pasted SQL/JSON/labeled-fields message looks the same whether it
    // was sent from the main composer or this floating side chat.
    // data-raw-text preserves the original for any future copy/edit code
    // path here, same reasoning as the main bubble's own dataset.rawText.
    b.dataset.rawText = text;
    const structuredHtml = window.__kryexRenderUserContent?.(text);
    if (structuredHtml) { b.innerHTML = structuredHtml; b.classList.add('structured'); }
    else b.textContent = text;
    d.appendChild(b);
    s.inner.appendChild(d);
    scrollDown();
  }
  function addAssistant(s) {
    const d = document.createElement('div');
    d.className = 'sc-cell sc-cell-agent';
    // Status line first: without it there is no signal at all that a prompt
    // was even received — the panel just sat there looking dead while the
    // model thought, which is exactly the "I can't tell if it's active"
    // problem. Shows a live phase + an elapsed counter from the moment the
    // turn starts, and settles to a plain duration when it ends.
    d.innerHTML = `
      <div class="sc-status" data-sc-status>
        <span class="sc-dot"></span>
        <span class="sc-phase" data-sc-phase>Working</span>
        <span class="sc-elapsed" data-sc-elapsed>0s</span>
      </div>`;
    s.inner.appendChild(d);
    scrollDown();
    const cell = {
      root: d,
      status: d.querySelector('[data-sc-status]'),
      phase: d.querySelector('[data-sc-phase]'),
      elapsed: d.querySelector('[data-sc-elapsed]'),
      // No fixed "text area" / "tools area" — text and tool blocks are
      // appended as ordered siblings of .sc-status, in the order events
      // actually arrive (same pattern as currentTextBlock/currentToolGroup
      // in stream.js). Two FIXED containers is what caused "tool calls show
      // below, response stays up": every text_chunk landed in one slot and
      // every tool_call in another, regardless of which happened first.
      current: null,   // { type:'text', el, buf } | { type:'tools', el }
      textBlocks: [],  // every text block this turn made, for flushPendingText
      rows: new Map(), // tool_id -> row, searched across ALL tool blocks so
                        // a late tool_result finds its row even after the
                        // cell has moved on to a new text block.
      t0: Date.now(), timer: null,
    };
    cell.timer = setInterval(() => {
      cell.elapsed.textContent = Math.round((Date.now() - cell.t0) / 1000) + 's';
    }, 250);
    return cell;
  }
  function currentTextBlock(cell) {
    if (cell.current?.type === 'text') return cell.current;
    const el = document.createElement('div');
    el.className = 'sc-md';
    cell.root.appendChild(el);
    cell.current = { type: 'text', el, buf: '', shown: 0 };
    cell.textBlocks.push(cell.current);
    return cell.current;
  }

  /* ── Text reveal (blur-fog word-by-word), matching the main transcript ──
     Same rAF catch-up loop as textBlockTick/flushTextBlock in stream.js,
     driven here with the exported wrapWordsForReveal/revealTiming so the
     timing and easing are byte-identical rather than a second, un-tuned
     re-implementation. A block is a plain {el, buf, shown, tail, _raf}
     bag — cell.textBlocks tracks every one this turn made so a turn that
     ends mid-animation can force them all to their final, un-blurred state. */
  const REVEAL_MIN_STEP = 3, REVEAL_CATCHUP = 0.35;
  function renderBlockMd(text) {
    return window.__kryexRenderMarkdown ? window.__kryexRenderMarkdown(text) : esc(text);
  }
  function scheduleReveal(block) {
    if (block._raf) return;
    block._raf = requestAnimationFrame(() => textBlockTick(block));
  }
  function textBlockTick(block) {
    block._raf = 0;
    const backlog = block.buf.length - block.shown;
    const tailAnimating = block.tail && block.tail.some(e =>
      e.t0 !== undefined && performance.now() - e.t0 < e.duration);
    if (backlog <= 0 && !tailAnimating) return;
    if (backlog > 0) {
      const step = Math.max(REVEAL_MIN_STEP, Math.round(backlog * REVEAL_CATCHUP));
      block.shown = Math.min(block.buf.length, block.shown + step);
    }
    block.el.innerHTML = renderBlockMd(block.buf.slice(0, block.shown));
    const stillAnimating = window.__kryexWrapWordsForReveal?.(block.el, block);
    scrollDown();
    if (block.shown < block.buf.length || stillAnimating) scheduleReveal(block);
  }
  function flushTextBlock(block) {
    if (!block) return;
    if (block._raf) { cancelAnimationFrame(block._raf); block._raf = 0; }
    const needsPlainRepaint = block.shown !== block.buf.length || block.tail;
    block.shown = block.buf.length;
    if (needsPlainRepaint) block.el.innerHTML = renderBlockMd(block.buf);
    block.tail = null;
  }
  function flushPendingText(cell) {
    if (!cell.textBlocks || !cell.textBlocks.length) return;
    for (const block of cell.textBlocks) flushTextBlock(block);
  }
  /* A burst of tool calls collapses into ONE line — "Read 2 files, ran 1
     command" — that expands only on click, exactly like the main
     transcript's .tool-group. Before this, side-chat.js appended bare
     .tool-row elements straight into a plain container: every call showed
     as its own full-height expanded-looking row, so 4 calls took 4x the
     space the main chat would give the same burst. */
  function currentToolBlock(cell) {
    if (cell.current?.type === 'tools') return cell.current;
    const el = document.createElement('div');
    el.className = 'sc-tools tool-group';
    el.innerHTML = `
      <button class="tool-group-head running">
        <span class="summary"></span>
        <span class="count num"></span>
        <svg class="ico ico-xs chev"><use href="#i-chevron-right"/></svg>
      </button>
      <div class="tool-group-body"></div>`;
    el.querySelector('.tool-group-head').addEventListener('click', () => el.classList.toggle('open'));
    cell.root.appendChild(el);
    cell.current = {
      type: 'tools', el, count: 0,
      pending: 0,   // calls with no result yet — 0 means the group can settle to its aggregate line
      stats: { edited: new Set(), read: new Set(), ran: 0, searched: 0, other: 0, add: 0, del: 0 },
    };
    return cell.current;
  }
  function setPhase(cell, text) { if (cell?.phase) cell.phase.textContent = text; }

  /* ── Retry status — there was NO visibility into this at all before: a
     transient provider failure just left the panel stuck on "Thinking"
     forever with nothing on screen to say a retry was happening, how many,
     or why. Mirrors beginRetryWait/endRetryWait in stream.js (same event,
     same fields — attempt/max/delay_s/reason) but writing into .sc-phase
     instead of the main transcript's .turn-meta line. */
  function beginRetryWait(cell, ev) {
    endRetryWait(cell);
    cell.retrying = true;
    cell.status?.classList.add('sc-retrying');
    const max = ev.max || 10;
    const label = ev.reason === 'empty_response' ? 'Empty response' : 'Request failed';
    // Same fix as stream.js's beginRetryWait — ev.delay_s is a raw backend
    // float (e.g. 2.6625607129999977); Math.ceil it once so the whole
    // countdown displays clean whole seconds, not that float verbatim.
    let remaining = Math.max(0, Math.ceil(ev.delay_s || 0));
    const render = () => setPhase(cell, `${label} · retrying (${ev.attempt}/${max}) · ${remaining}s`);
    render();
    cell.retryHandle = setInterval(() => {
      remaining = Math.max(0, remaining - 1);
      render();
      if (remaining <= 0) { clearInterval(cell.retryHandle); cell.retryHandle = null; }
    }, 1000);
  }
  function endRetryWait(cell) {
    if (!cell?.retrying) return;
    cell.retrying = false;
    cell.status?.classList.remove('sc-retrying');
    if (cell.retryHandle) { clearInterval(cell.retryHandle); cell.retryHandle = null; }
  }

  function endCell(cell, note) {
    if (!cell) return;
    endRetryWait(cell);
    // Force any still-blurring words to their final, settled state — a
    // turn ending mid-word-reveal (e.g. Stop was hit) must not leave a
    // permanently half-blurred span behind.
    flushPendingText(cell);
    clearInterval(cell.timer);
    cell.timer = null;
    cell.root.classList.add('sc-settled');
    const secs = Math.max(0, Math.round((Date.now() - cell.t0) / 1000));
    // Same "retried 1× · 14s lost" wording the main transcript settles to,
    // via the same retrySummary() the done event's `retries` array already
    // matches the shape of — so a turn that spent most of its time waiting
    // out provider failures reads as that, not as "the model was just slow".
    const retrySum = window.__kryexRetrySummary?.(cell.retries);
    const bits = [note, retrySum?.text].filter(Boolean).map(esc).join(' · ');
    cell.status.innerHTML = `<span class="sc-elapsed"${retrySum ? ` title="${esc(retrySum.title)}"` : ''}>${bits ? bits + ' · ' : ''}${secs}s</span>`;
  }

  /* Tool rows, via the SAME builder the main transcript uses. It takes
     (name, args, resultText, isError) as four separate arguments — passing
     the raw event object instead is what rendered the literal
     "Used [object Object]". A row is created on tool_call and REBUILT in
     place on tool_result, keyed by tool_id, so the result lands on the row
     it belongs to rather than appending a second one. */
  function groupHead(block) { return block.el.querySelector('.tool-group-head'); }
  function groupCount(block) {
    const el = block.el.querySelector('.count');
    if (el) el.textContent = `${block.count} tool call${block.count === 1 ? '' : 's'}`;
  }
  function groupSummary(block, html) {
    const el = block.el.querySelector('.summary');
    if (el) el.innerHTML = html;
  }
  function upsertToolRow(cell, ev, resultText, isError) {
    if (!window.__kryexBuildToolRowHtml) return;
    // The backend's own inconsistency, not a client choice: code_agent.py
    // emits `tool_call` with the id under "id" but `tool_result` with the
    // SAME id under "tool_id" (see emit({"type":"tool_call","id":tc_id,...})
    // vs emit({"type":"tool_result","tool_id":tc_id,...})). Reading only
    // ev.tool_id meant every tool_call fell back to a synthetic id, so its
    // tool_result (real id) never matched — resolving into a SECOND row
    // instead of the first one, which is why every tool call rendered twice.
    const id = ev.tool_id ?? ev.id ?? ('t' + cell.rows.size);
    const prev = cell.rows.get(id);
    const name = ev.name || ev.tool_name || prev?.name || 'tool';
    const args = ev.args !== undefined ? ev.args : prev?.args;
    const isResult = resultText !== undefined;
    const html = window.__kryexBuildToolRowHtml(name, args, resultText, isError);
    if (!html) return;
    const holder = document.createElement('div');
    holder.innerHTML = html;
    const row = holder.firstElementChild;
    if (!row) return;
    // The shared builder emits `tool-row open` because its other caller is
    // history replay, where every row is already settled. A LIVE row starts
    // COLLAPSED — that's what the main transcript does (addToolCall sets a
    // bare `tool-row`), and it's why these were arriving as huge always-open
    // blocks here. Preserve whatever the user had toggled across the
    // rebuild that tool_result triggers, so answering a result doesn't
    // silently re-collapse a row they had just opened.
    const wasOpen = prev?.el?.classList.contains('open');
    row.classList.toggle('open', !!wasOpen);
    if (wasOpen) window.__kryexEnsureStaticRowBody?.(row);   // a row's body is built when it's open (stream.js)
    let block;
    if (prev?.el && prev.el.isConnected) {
      // Updating an existing row (tool_result) — it stays exactly where it
      // already lives, even if the cell has since moved on to a new text or
      // tool block. This must NOT touch cell.current: a result landing after
      // text has resumed should not reopen/append into a stale tools block.
      prev.el.replaceWith(row);
      window.__kryexBindToolRowToggles?.(row.parentElement);
      block = prev.block;
    } else {
      block = currentToolBlock(cell);
      // Into .tool-group-body specifically, NOT the group root — the root
      // also holds .tool-group-head, and .tool-group-body is the piece
      // display:none hides until .open. Appending onto the root put rows
      // outside that toggle entirely, so they showed permanently regardless
      // of collapsed/expanded state — the exact "always showing" bug.
      block.el.querySelector('.tool-group-body').appendChild(row);
      window.__kryexBindToolRowToggles?.(block.el);
      block.count += 1;
      block.pending += 1;
      groupCount(block);
      groupSummary(block, window.__kryexToolVerbSummary?.('ing', name, args) || esc(name));
    }
    cell.rows.set(id, { el: row, name, args, block });

    if (isResult && block) {
      block.pending = Math.max(0, block.pending - 1);
      const st = block.stats;
      if (name === 'edit_file' || name === 'write_file') st.edited.add(args?.path || id);
      else if (name === 'read_file') st.read.add(args?.path || id);
      else if (name === 'run_command') st.ran++;
      else if (name === 'search_code') st.searched++;
      else st.other++;
      // The still-running group line keeps live-cycling through whichever
      // action just finished ("Read x.js" → "Editing y.js" → …); once
      // nothing in the group is pending it settles once to the aggregate
      // ("Read 2 files, ran 1 command") and the shimmer stops for good.
      if (block.pending === 0) {
        groupHead(block)?.classList.remove('running');
        groupSummary(block, window.__kryexAggregateHtml?.(st)
          || window.__kryexToolVerbSummary?.('done', name, args) || esc(name));
      } else {
        groupSummary(block, window.__kryexToolVerbSummary?.('done', name, args) || esc(name));
      }
    }
    scrollDown();
  }

  /* Approval gate. The side chat runs in Manual mode (a clarification
     thread must not quietly touch the machine), which means the backend
     asks before every gated action — so this UI is not optional: without
     it the very first tool call blocks forever with nothing on screen
     explaining why. Answers go back on the same /code/approve channel the
     main transcript uses. */
  function addApproval(s, cell, ev) {
    const answer = async (approved, feedback = '', switchToAuto = false) => {
      try {
        await window.__rpc('POST', '/code/approve', {
          session_id: s.sessionId, approval_id: ev.approval_id, approved, feedback,
          switch_to_auto: switchToAuto,
        });
      } catch (e) {
        addNote(s, `Could not send that decision: ${e.message}`, 'err');
      }
    };

    // "Allow for session" auto-approves silently — no card, no touching the
    // cell/DOM at all. This MUST run before anything else: side chat is
    // ALWAYS in Manual mode, so with a tool already allowed for the session
    // every later call of that name still fires approval_required. The
    // previous code built a card, appended it, and reset cell.current to
    // open a fresh block for whatever comes after — THEN checked the
    // allow-list and instantly removed the card. The card never became
    // visible, but cell.current had already been reset, so a run of N
    // auto-approved same-name calls rendered as N separate one-call groups
    // instead of one — the exact "why did my tool calls split into
    // separate lines with nothing shown between them" bug.
    if (s.allowedTools?.has(ev.tool_name)) { answer(true); return; }

    // The SAME card the main transcript builds (__kryexBuildApprovalCard) —
    // not a lookalike. An approval is the most safety-critical surface here,
    // so it must never be a second, subtly-different design the user has to
    // learn twice.
    if (!window.__kryexBuildApprovalCard) {
      addNote(s, `Approval needed for ${ev.tool_name || 'an action'}, but the approval UI failed to load.`, 'err');
      return;
    }
    const card = window.__kryexBuildApprovalCard(ev);
    // The side chat runs pinned to Manual and has no mode switch of its own, so it can't
    // honestly offer "switch to Auto" -- a plan here is approved once and every step still asks.
    card.querySelector('.approval-plan-auto-row')?.remove();
    // Inline into the cell, after whatever block is currently open — not
    // appended to the whole thread, which always lands below the live cell
    // regardless of when the approval actually came up. Whatever text/tools
    // happens after this resolves must start a fresh block below the card,
    // not silently continue the block that was open before it. Only
    // reached now when a card is ACTUALLY shown — an interruption the user
    // can see, not an invisible one.
    cell.root.appendChild(card);
    cell.current = null;
    scrollDown();
    setPhase(cell, 'Waiting for you');

    const reviseBox = card.querySelector('.approval-revise');
    const finishCard = (approved, label, feedback, switchToAuto = false) => {
      setPhase(cell, 'Working');
      if (approved) {
        // Approved cards are REMOVED, not collapsed — same rule as the main
        // transcript, and the direct fix for "the permission asker stays on
        // screen after I allow it".
        card.remove();
      } else {
        window.__kryexMarkApprovalDenied?.(card, label);
        if (feedback) {
          const note = document.createElement('div');
          note.className = 'approval-revise-note';
          note.textContent = feedback;
          card.querySelector('.approval-head')?.after(note);
        }
      }
      answer(approved, feedback, switchToAuto);
    };

    card.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (!act) return;
      e.stopPropagation();
      if (act === 'once')    finishCard(true, 'Allowed');
      else if (act === 'session') {
        (s.allowedTools ||= new Set()).add(ev.tool_name);
        finishCard(true, 'Allowed');
      }
      // submit_plan only (see buildApprovalCardEl's planAutoRowHtml) — the
      // explicit opt-in to relax this session's own gating for the plan's
      // steps. Plain "Allow once" above stays in Manual mode as normal.
      // Deliberately does NOT also call __kryexRequestPermMode here unlike
      // stream.js's identical handler: the side chat has no permission-mode
      // chip of its own (it runs pinned to Manual mode by design — see this
      // file's own addApproval comment) and requestMode() operates on
      // whatever conversation is currently ACTIVE in the main transcript,
      // which is a different, unrelated session — calling it here would
      // silently flip the WRONG conversation's mode. The backend-side
      // relaxation (switch_to_auto above) still takes effect correctly for
      // this side-chat session either way; there's just no visible badge to
      // sync here.
      else if (act === 'plan-auto') finishCard(true, 'Plan approved', '', false);
      else if (act === 'deny') finishCard(false, 'Denied');
      else if (act === 'revise') {
        reviseBox.style.display = '';
        reviseBox.querySelector('textarea')?.focus();
      }
      else if (act === 'revise-cancel') reviseBox.style.display = 'none';
      else if (act === 'revise-send') {
        // Revise is a DENIAL carrying feedback — the backend folds it into
        // the denial the model sees, so the correction lands inside this
        // same turn rather than starting a new one.
        const fb = reviseBox.querySelector('textarea')?.value.trim() || '';
        finishCard(false, 'Revision requested', fb);
      }
    });
  }
  function addNote(s, text, kind) {
    const d = document.createElement('div');
    d.className = 'sc-note' + (kind ? ' ' + kind : '');
    d.textContent = text;
    s.inner.appendChild(d);
    scrollDown();
  }

  /* ── Send / stream ────────────────────────────────────────────────────── */
  function frameParser(onEvent) {
    let buf = '';
    return (text) => {
      buf += text;
      let i;
      while ((i = buf.indexOf('\n\n')) !== -1) {
        const frame = buf.slice(0, i);
        buf = buf.slice(i + 2);
        if (!frame.startsWith('data: ')) continue;
        try { onEvent(JSON.parse(frame.slice(6))); } catch {}
      }
    };
  }

  async function send() {
    const s = st();
    const ta = win?.querySelector('[data-sc-input]');
    if (!s || !ta) return;
    const text = ta.value.trim();
    if (!text || s.running) return;
    if (!HAS_HOST) { addNote(s, 'Side chat needs the desktop app to run a turn.', 'warn'); return; }

    // The passage that opened this side chat rides along with the FIRST
    // prompt only — after that the thread has its own context and
    // re-sending it every turn would just be noise.
    const quote = (s.quote && !s.quoteUsed) ? s.quote : '';
    const task = quote ? quote.split('\n').map(l => '> ' + l).join('\n') + '\n\n' + text : text;

    addUser(s, text, quote);
    if (quote) { s.quoteUsed = true; renderQuote(); }
    ta.value = ''; ta.style.height = 'auto';
    s.draft = '';
    s.running = true;
    setBusy(true);

    const cell = addAssistant(s);
    s.liveCell = cell;
    const handle = (ev) => {
      if (!ev || !ev.type) return;
      switch (ev.type) {
        case 'session':
          // Captured before anything else can need it — /code/stop and
          // /code/approve are both addressed by session_id, so a turn that
          // missed this would have an unusable Stop button and an approval
          // gate that could never be answered.
          s.sessionId = ev.session_id || s.sessionId;
          break;
        case 'thinking_start':
          endRetryWait(cell);
          setPhase(cell, 'Thinking');
          break;
        case 'gen_progress':
          setPhase(cell, 'Thinking');
          break;
        case 'retry_wait':
          // Visible the instant it starts, not just recorded for after —
          // matching main chat's live "Request failed · retrying (N/max) ·
          // Ns" countdown instead of the panel just sitting there looking
          // stuck with zero explanation.
          (cell.retries ||= []).push({
            attempt: ev.attempt, reason: ev.reason, delay_s: ev.delay_s,
          });
          beginRetryWait(cell, ev);
          break;
        case 'text_chunk': {
          endRetryWait(cell);
          const raw = ev.text || '';
          // An empty/whitespace-only chunk must not silently end a running
          // tool group: currentTextBlock() would still open a new (blank,
          // invisible) text block, and the NEXT tool_call would then be
          // forced to start its own separate group — which is exactly the
          // "why did my tool calls split into separate lines with nothing
          // between them" bug. Only skip when there's no visible text
          // block open yet to receive it; once one exists, an empty chunk
          // is harmless (buf += '' is a no-op) so there's nothing to guard.
          if (!raw.trim() && cell.current?.type !== 'text') break;
          setPhase(cell, 'Responding');
          // A new block starts fresh (empty buf) whenever the previous block
          // was a tool call — that's what lets text before and after a tool
          // call render as two separate, correctly-ordered paragraphs instead
          // of one bucket that always sits above every tool row.
          const block = currentTextBlock(cell);
          block.buf += raw;
          // Buffer, don't snap-render: scheduleReveal drives the same
          // catch-up + blur-fog word reveal the main transcript uses, so
          // chunks arriving in bursts don't jump the whole block in one
          // hard flash — that hard-snap was the "streaming looks odd" bug.
          scheduleReveal(block);
          break;
        }
        case 'tool_call':
          endRetryWait(cell);
          setPhase(cell, 'Running ' + (ev.name || 'tool'));
          upsertToolRow(cell, ev);
          break;
        case 'tool_result':
          upsertToolRow(cell, ev, ev.result, ev.is_error);
          setPhase(cell, 'Working');
          break;
        case 'approval_required':
          addApproval(s, cell, ev);
          break;
        case 'error':
          addNote(s, ev.message || 'Something went wrong.', 'err');
          finish(s, ev.message ? 'Failed' : '');
          break;
        case 'done':
          // Same array shape retrySummary() already expects (see
          // turn_retries in code_agent.py) — prefer the backend's own
          // final tally over the live one this side built up locally, same
          // as stream.js's applyRetryChip does, so a `detail`/`hinted`/
          // `failed_after_s` the live retry_wait event never carried still
          // makes it into the settled summary.
          if (ev.retries && ev.retries.length) cell.retries = ev.retries;
          finish(s, ev.aborted ? 'Stopped' : '');
          break;
      }
    };

    try {
      const _rpcRes = await window.__rpcStream('POST', '/code/chat', {
        task,
        repo_path: window.__kryexWorkspacePath || '',
        conv_id: s.convId,
        images: [], attached_files: [], attached_folders: [],
        attached_snippets: [], attachments_meta: [], context_messages: [],
        // A side chat is for asking, not for changing things — the safest
        // mode is the right default here regardless of what the parent
        // session is set to, and it is never silently inherited.
        permission_mode: 'manual',
        save_cost: !!window.__kryexSaveCost?.(),
        ui_language: window.__kryexI18n?.lang?.() || 'en-US',
        design_enabled: window.__kryexDesignEnabled?.() ?? true,
        credit_kryex: window.__kryexCreditKryex?.() ?? true,
        tool_loading_mode: window.__kryexToolLoadingMode?.() ?? 'always',
        skip_plan_confirm_in_bypass: window.__kryexSkipPlanConfirmInBypass?.() ?? false,
        behavioral_rules_enabled: window.__kryexBehavioralRulesEnabled?.() ?? true,
        model_id: s.modelId || '',
      }, frameParser(handle), () => finish(s));
      // Same gap as stream.js's runTurn: a plain non-streaming error
      // response (missing task, the agentic-feature gate) resolves rather
      // than throws, so the catch below never sees it on its own.
      if (_rpcRes && _rpcRes.status >= 400) {
        addNote(s, (_rpcRes.body && _rpcRes.body.error) || `Request failed (${_rpcRes.status})`, 'err');
        finish(s, 'Failed');
      }
    } catch (e) {
      addNote(s, `Stream failed: ${e.message}`, 'err');
      finish(s, 'Failed');
    }
  }
  /* Idempotent on purpose: a turn can end via the `done` event AND via the
     RPC-level completion callback, and some backend exits (quota, unknown
     LLM errors) only ever produce the latter. Whichever lands first wins;
     the second is a no-op instead of double-stopping the timer. */
  function finish(s, note) {
    if (!s || !s.running) return;
    s.running = false;
    s.stopping = false;
    endCell(s.liveCell, note);
    s.liveCell = null;
    setBusy(false);
  }

  async function stop() {
    const s = st();
    // Real, reported incident (same bug as the main composer's stream.js
    // stopTask): with no feedback between the click and the turn actually
    // ending, users clicked several times in a row assuming the first
    // click hadn't registered. s.stopping makes a second click here a
    // genuine no-op instead of firing a redundant request.
    if (!s?.running || !s.sessionId || s.stopping) return;
    s.stopping = true;
    addNote(s, 'Stopping…');
    setBusy(true, true);
    try {
      await window.__rpc('POST', '/code/stop', { session_id: s.sessionId });
    } catch (e) {
      addNote(s, `Stop failed: ${e.message}`, 'err');
      // The request never reached the backend — the turn is still
      // genuinely running, so undo the stopping state rather than leaving
      // the button disabled on a stop that's never going to land. finish()
      // is the only other place that clears s.stopping, and it won't fire
      // for a turn that's still actually active.
      s.stopping = false;
      setBusy(true, false);
    }
  }
  /* Send ⇄ Stop on the one button. Disabled ONLY for the brief stopping
     window (`stopping` — set by stop() above, between the click and the
     turn actually tearing down) so a frustrated repeat click can't fire a
     second redundant request. Never disabled for the rest of a running
     turn: while it's genuinely still going it IS the stop control, and
     disabling it then would strand the user with no way to end a long
     turn from the panel. */
  function setBusy(on, stopping) {
    win?.classList.toggle('sc-busy', !!on);
    const b = win?.querySelector('[data-sc="send"]');
    if (!b) return;
    b.disabled = !!stopping;
    b.classList.toggle('stop', !!on);
    b.classList.toggle('stopping', !!stopping);
    b.title = stopping ? 'Stopping…' : on ? 'Stop' : 'Send';
    b.innerHTML = on
      ? '<svg class="ico ico-xs ico-fill"><use href="#i-stop"/></svg>'
      : '<svg class="ico ico-xs ico-fill"><use href="#i-send"/></svg>';
  }

  /* ── Public API ───────────────────────────────────────────────────────── */
  window.__kryexOpenSideChat = (quoteText) => open(quoteText);
  window.__kryexSideChatOpen = () => !!win?.classList.contains('open');
  // Switching sessions swaps in that session's own thread, the same way the
  // main transcript and the composer draft already do.
  window.__kryexSideChatSyncConv = () => { if (win?.classList.contains('open')) mount(); };
})();
