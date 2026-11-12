/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Chat-cell actions + context breakdown (runs in BOTH modes)

   stream.js only runs inside Electron (it talks to the live backend), so
   the user-facing chrome that must also work in the browser prototype —
   copy / edit / pin buttons on a prompt, see-more on long prompts, the
   context-meter color, and the rich context-breakdown popover — lives
   here and is wired by event delegation so it covers BOTH the static demo
   cells and the ones stream.js builds live.

   Backend calls (pin toggle, /code/memory/state) run only when hosted;
   in the prototype they no-op or use mock data so every interaction stays
   exercisable in a plain browser.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const HAS_HOST = typeof window.kryex !== 'undefined';
  const $  = (s, r = document) => r.querySelector(s);

  /* ── Pinned-prompt tracking ────────────────────────────────────────────
     The backend correlates pins by message content (it doesn't expose its
     internal message ids), so the frontend keeps a set of pinned prompt
     texts and marks any matching bubble. Populated from /code/memory/state. */
  const pinnedTexts = new Set();
  window.__kryexPinnedTexts = pinnedTexts;

  // stream.js's structured-message rendering (see renderUserBubbleContent)
  // can put a code panel's own header/gutter text, field labels, etc.
  // inside the bubble alongside the real content — data-raw-text is the
  // untouched original the user actually typed, and takes priority so
  // Copy/Edit/Pin never return that reconstruction instead of the real
  // message. Falls back to .textContent for any bubble that never went
  // through that renderer (plain messages, and old static demo markup).
  const bubbleText = (bubble) => (bubble?.dataset.rawText ?? bubble?.textContent ?? '').trim();

  function reflectPinned() {
    document.querySelectorAll('.cell-user .user-wrap').forEach(wrap => {
      const b = wrap.querySelector('.bubble');
      const on = b && pinnedTexts.has(bubbleText(b));
      wrap.classList.toggle('pinned', !!on);
      const pinBtn = wrap.querySelector('.uact-pin');
      if (pinBtn) {
        pinBtn.classList.toggle('on', !!on);
        // data-tip, not a native title — same premium floating tooltip
        // (ui-tips.js) every other icon in this app already uses, instead
        // of the plain OS tooltip this used to fall back to. data-tip-js
        // is already set once in the markup (stream.js's appendUserCell);
        // ui-tips.js re-reads data-tip live on every hover, so updating
        // just the attribute here is enough to keep the pinned/unpinned
        // wording in sync.
        pinBtn.setAttribute('data-tip', on ? 'Pinned — survives compression (click to unpin)'
                                            : 'Pin — survives compression');
      }
    });
  }
  window.__kryexReflectPinned = reflectPinned;

  /* ── Long-prompt clamp + show-more ─────────────────────────────────────
     Clamp only when the text actually overflows the max height, so short
     prompts never get a pointless "Show more". Clamps .bubble-content (an
     inner, backgroundless wrapper stream.js's appendUserCell always
     builds — see its own comment there), never .bubble itself: that's
     what keeps the fade limited to the TEXT while the bubble's own
     border/background/corners (components.css's .bubble rule) stay fully
     solid, matching the Claude Code reference this was built to match. */
  function clampBubble(bubble) {
    if (!bubble) return;
    const content = bubble.querySelector(':scope > .bubble-content') || bubble;
    const wrap = bubble.closest('.user-wrap');
    if (!wrap) return;
    // measure natural height without the clamp
    content.classList.remove('clamped');
    bubble.querySelector('.bubble-more')?.remove();
    content.classList.add('clamped');
    if (content.scrollHeight <= content.clientHeight + 2) {
      content.classList.remove('clamped');   // fits — no clamp, no button
      return;
    }
    addMoreButton(bubble, content);
  }
  function addMoreButton(bubble, content) {
    const more = document.createElement('button');
    more.className = 'bubble-more';
    more.textContent = 'Show more';
    more.addEventListener('click', () => {
      const expanded = content.classList.toggle('clamped') === false;
      more.textContent = expanded ? 'Show less' : 'Show more';
    });
    // Appended INSIDE .bubble (as its own flex-column child, after
    // .bubble-content) — not after the bubble as a separate floating
    // element. This is what keeps "Show more" inside the same rounded
    // container instead of sitting below the card's own border.
    bubble.appendChild(more);
  }
  // Same as clampBubble on each, but all writes first and all measurements in
  // ONE layout pass — clamping bubbles one by one forced a full layout of the
  // whole transcript per bubble, which is what made switching to a long
  // conversation stall.
  function clampBubbles(list) {
    const items = [];
    for (const bubble of list) {
      if (!bubble) continue;
      const content = bubble.querySelector(':scope > .bubble-content') || bubble;
      if (!bubble.closest('.user-wrap')) continue;
      content.classList.remove('clamped');
      bubble.querySelector('.bubble-more')?.remove();
      content.classList.add('clamped');
      items.push([bubble, content]);
    }
    const overflow = items.map(([, content]) => content.scrollHeight > content.clientHeight + 2);
    items.forEach(([bubble, content], i) => {
      if (!overflow[i]) content.classList.remove('clamped');   // fits — no clamp, no button
      else addMoreButton(bubble, content);
    });
  }
  window.__kryexClampBubble = clampBubble;
  window.__kryexClampBubbles = clampBubbles;
  // Re-clamp everything on load / resize (static demo + reflow).
  function clampAll() { clampBubbles(document.querySelectorAll('.cell-user .bubble')); }
  window.__kryexClampAll = clampAll;

  /* ── Delegated actions: copy · edit · pin ─────────────────────────────── */
  /* "Fork from here" on a reply: a NEW session with a full copy of this conversation up to and including that reply
     (like Claude Code's --fork-session: the whole history, not a summary). The original is never touched. */
  let forking = false;
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('.tact-fork');
    if (!btn) return;
    e.preventDefault(); e.stopPropagation();
    const cellEl = btn.closest('.cell-assistant');
    const msgId = cellEl?.dataset.msgId;
    const convId = window.__kryexCurrentConvId?.();
    const toast = (m, o) => window.__kryexToast?.(m, o || {});
    if (!msgId || !convId || forking) return;
    forking = true;
    btn.disabled = true;
    try {
      const { status, body } = await window.__rpc('POST', '/code/sessions/fork', { conv_id: convId, msg_id: msgId });
      if (status !== 200 || !body?.ok || !body.conv_id) throw new Error(body?.error || `HTTP ${status}`);
      toast(`Forked into a new session: ${body.title}`, { icon: 'i-check', duration: 4000 });
      window.__kryexReloadSessions?.();
      const newId = body.conv_id;
      setTimeout(() => {
        const row = document.querySelector(`.sess-item-main[data-conv-id="${CSS.escape(newId)}"]`);
        if (row) { row.click(); return; }
        window.__kryexSetActiveSession?.(newId);
        window.dispatchEvent(new CustomEvent('kryex:session-selected', { detail: { convId: newId, title: body.title } }));
      }, 400);
    } catch (err) {
      toast(`Couldn't fork: ${err?.message || err}`, { level: 'error', duration: 6000 });
    } finally {
      forking = false;
      btn.disabled = false;
    }
  }, true);

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.uact');
    if (!btn) return;
    const wrap = btn.closest('.user-wrap');
    const bubble = wrap?.querySelector('.bubble');
    const text = bubbleText(bubble);

    if (btn.classList.contains('uact-copy')) {
      navigator.clipboard?.writeText(text).catch(() => {});
      btn.classList.add('uact-copied');
      const svg = btn.querySelector('use');
      const orig = svg?.getAttribute('href');
      if (svg) svg.setAttribute('href', '#i-check');
      setTimeout(() => { btn.classList.remove('uact-copied'); if (svg && orig) svg.setAttribute('href', orig); }, 1400);
      return;
    }

    if (btn.classList.contains('uact-edit')) {
      const ta = $('#composer-input');
      if (ta) {
        ta.value = text;
        ta.focus();
        ta.dispatchEvent(new Event('input', { bubbles: true }));   // trigger autosize
        ta.setSelectionRange(ta.value.length, ta.value.length);
        ta.scrollIntoView({ block: 'nearest' });
      }
      return;
    }

    if (btn.classList.contains('uact-pin')) {
      togglePin(wrap, bubble, text, btn);
      return;
    }
  });

  function togglePin(wrap, bubble, text, btn) {
    if (!text) return;
    const nowPinned = !btn.classList.contains('on');
    // optimistic flip
    btn.classList.toggle('on', nowPinned);
    wrap?.classList.toggle('pinned', nowPinned);
    if (nowPinned) pinnedTexts.add(text); else pinnedTexts.delete(text);

    if (!HAS_HOST) return;   // prototype: visual only
    const convId = window.__kryexCurrentConvId?.();
    if (!convId) { flashPinErr(wrap, 'Save in progress — try again in a moment'); revert(); return; }
    window.__rpc('POST', '/code/memory/pin', {
      conv_id: convId, match_text: text, match_role: 'user', pinned: nowPinned,
    }).then(({ body }) => {
      if (body && body.error) { flashPinErr(wrap, body.error); revert(); }
      else window.__kryexRefreshCtxBreakdown?.();
    }).catch(() => { /* keep optimistic */ });

    function revert() {
      btn.classList.toggle('on', !nowPinned);
      wrap?.classList.toggle('pinned', !nowPinned);
      if (nowPinned) pinnedTexts.delete(text); else pinnedTexts.add(text);
    }
  }
  function flashPinErr(wrap, msg) {
    if (!wrap) return;
    wrap.querySelector('.uact-err')?.remove();
    const err = document.createElement('div');
    err.className = 'uact-err';
    err.textContent = msg;
    wrap.appendChild(err);
    setTimeout(() => err.remove(), 4200);
  }

  /* ── Context meter color level ─────────────────────────────────────────
     Green with headroom → app-accent in the mid-band → amber → red near
     the ceiling. Applied to any .meter passed (composer chip + statusbar). */
  function meterLevel(pct) {
    if (pct >= 90) return 'lvl-high';
    if (pct >= 75) return 'lvl-warn';
    if (pct >= 45) return 'lvl-mid';
    return 'lvl-low';
  }
  function applyCtxLevel(pct) {
    const lvl = meterLevel(pct);
    document.querySelectorAll('#ctx-chip .meter, .ctx-pop-bar').forEach(m => {
      m.classList.remove('lvl-low', 'lvl-mid', 'lvl-warn', 'lvl-high');
      m.classList.add(lvl);
    });
  }
  window.__kryexApplyCtxLevel = applyCtxLevel;

  /* ── Context breakdown popover ─────────────────────────────────────────
     Renders the /code/memory/state breakdown (or a mock in prototype mode)
     into #ctx-breakdown: model window, current usage split into active /
     pinned / working-summary tiers, available headroom, compress-at. */
  const fmt = (n) => (n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(Math.round(n)));

  function bar(pct, color) {
    return `<div class="ctxb-bar"><i style="width:${Math.min(100, pct).toFixed(1)}%;background:${color}"></i></div>`;
  }
  function row(label, value, tokens, windowTokens, opts = {}) {
    const { sub, hint, color, warn, showBar = true } = opts;
    const pct = windowTokens > 0 ? (tokens / windowTokens) * 100 : 0;
    return `<div class="ctxb-row${sub ? ' sub' : ''}${warn ? ' warn' : ''}">
      <div class="ctxb-row-top">
        <span class="ctxb-label">${label}</span>
        ${hint ? `<span class="ctxb-hint">${hint}</span>` : ''}
        <span class="ctxb-value num">${value}</span>
      </div>
      ${showBar && tokens != null ? bar(pct, color || 'var(--accent)') : ''}
    </div>`;
  }

  function renderBreakdown(state) {
    const host = $('#ctx-breakdown');
    const pctEl = $('#ctx-pop-pct');
    if (!host) return;
    const b = (state && state.breakdown) || {};
    const win     = Number(b.model_window)   || window.__kryexCtx?.window || 200000;
    const used    = Number(b.total_used)     || window.__kryexCtx?.used   || 0;
    const active  = Number(b.active_tokens)  || 0;
    const pinned  = Number(b.pinned_tokens)  || 0;
    const summary = Number(b.summary_tokens) || 0;
    const avail   = Number(b.available)      || Math.max(0, win - used);
    const pinLim  = Number(b.pinned_limit)   || Math.max(2000, Math.floor(win * 0.10));
    const trig    = Number(b.compress_trigger_pct) || 70;
    const src     = state?.window_source || window.__kryexCtx?.windowSource || '';
    const pct     = win > 0 ? (used / win) * 100 : 0;
    if (pctEl) pctEl.textContent = `${pct.toFixed(1)}%`;

    // v2 discovery state wins over the legacy `window_source` when present:
    // it is the same value the dispatcher budgets against, so the popover can
    // never disagree with the bar above it.
    const wState = state?.window_state || window.__kryexCtx?.windowState || '';
    const srcHint = wState === 'uncharted' ? 'not measured yet'
                  : wState === 'exploring' ? 'at least this'
                  : wState === 'charted'   ? 'measured'
                  : src === 'calibrated'   ? 'calibrated'
                  : src === 'user'         ? 'custom'
                  : src === 'default'      ? 'unverified' : '';

    // Headroom is judged by PROPORTION, not an absolute token count — 11k
    // free looks fine in isolation but is critical in a 123k window (9%
    // left). Percentage also stays correct across wildly different windows
    // (32k local model vs 1M gemini), which an absolute threshold cannot.
    const availPct = win > 0 ? (avail / win) * 100 : 100;
    const availCrit = availPct < 10;
    const availLow  = availPct < 25;
    const availColor = availCrit ? 'var(--danger)' : availLow ? 'var(--warn)' : 'var(--ok)';
    const availHint  = availCrit ? 'critical' : availLow ? 'low' : '';
    // Usage bar mirrors the same scale so both rows tell one story.
    const usedColor = availCrit ? 'var(--danger)' : availLow ? 'var(--warn)' : 'var(--accent)';

    host.innerHTML =
      row('Model window', fmt(win), null, win, { hint: srcHint, showBar: false }) +
      row('Current usage', fmt(used), used, win, { color: usedColor }) +
      (active  > 0 ? row('· Active messages', fmt(active),  active,  win, { sub: true, color: 'var(--accent)' }) : '') +
      (pinned  > 0 ? row('· Pinned memory',   fmt(pinned),  pinned,  win, { sub: true, color: 'var(--warn)', hint: 'limit ' + fmt(pinLim) }) : '') +
      (summary > 0 ? row('· Working summary', fmt(summary), summary, win, { sub: true, color: 'var(--text-3)' }) : '') +
      `<div class="ctxb-sep"></div>` +
      row('Available', fmt(avail), avail, win, { color: availColor, warn: availCrit, hint: availHint }) +
      // v2: compression is no longer a flat percentage. It fires when the
      // PROJECTED next turn would cross the usable budget, so a fixed "70%"
      // was simply wrong — a file-heavy run compresses far earlier, a
      // small-edit run far later. Describe the real rule instead of a number
      // that no longer exists, and say plainly when we have nothing to
      // compress against yet.
      (wState === 'uncharted'
        ? row('Compression', 'on first limit', null, win, { showBar: false, hint: 'discovering' })
        : row('Compression', 'predictive', null, win, { showBar: false, hint: 'adapts to turn size' }));

    renderBreakdownDetail(b, win);
    paintCompress(pct);
  }
  window.__kryexRenderCtxBreakdown = renderBreakdown;

  /* ── Compress now ──────────────────────────────────────────────────────
     Always offered under the numbers; from 80% full it turns yellow with a
     warning. Disabled while a turn runs (the backend would refuse anyway: one
     writer per conversation) and while it is already compressing. The work
     itself is stream.js's __kryexCompressNow, which owns the chat-side card. */
  const COMPRESS_WARN_PCT = 80;
  let _lastCtxPct = 0;
  // Closing the warning hides it for THAT conversation until usage drops below 80% (e.g. after compressing) and
  // climbs past it again; the 1.5 s refresh never brings it back on its own. In memory only: a restart shows it again.
  const _warnDismissed = new Set();
  function paintCompress(pct) {
    if (typeof pct === 'number' && isFinite(pct)) _lastCtxPct = pct;
    const btn = $('#ctx-compress-btn'), warn = $('#ctx-compress-warn'), note = $('#ctx-compress-note');
    if (!btn) return;
    const cv = window.__kryexActiveConv?.();
    const convId = window.__kryexCurrentConvId?.() || '';
    if (_lastCtxPct < COMPRESS_WARN_PCT) _warnDismissed.delete(convId);   // re-arm once it is back under
    const high = _lastCtxPct >= COMPRESS_WARN_PCT && !_warnDismissed.has(convId);
    const busy = !!cv?.compacting, running = !!cv?.running;
    const usable = HAS_HOST && !!window.__kryexCurrentConvId?.() && !!window.__kryexCompressNow;
    if (warn) {
      warn.hidden = !high;
      const p = $('#ctx-compress-pct'); if (p) p.textContent = `${Math.floor(_lastCtxPct)}%`;
    }
    btn.classList.toggle('warn', high);
    btn.disabled = !usable || busy || running;
    btn.setAttribute('aria-busy', busy ? 'true' : 'false');
    const label = btn.querySelector('.ctx-compress-label');
    if (label) label.textContent = busy ? 'Compressing…' : 'Compress now';
    if (note) {
      note.textContent = busy ? 'Summarising older turns — you can keep reading.'
        : running ? 'Available when this turn finishes.'
        : !usable ? 'Open a conversation to compress it.'
        : 'Summarises older turns. The newest half stays word for word, and pinned messages are kept.';
    }
  }
  window.__kryexPaintCompress = () => paintCompress();
  $('#ctx-compress-warn-x')?.addEventListener('click', (e) => {
    e.stopPropagation();                       // keep the popover open
    _warnDismissed.add(window.__kryexCurrentConvId?.() || '');
    paintCompress();
  });
  $('#ctx-compress-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    window.__kryexCompressNow?.();
  });

  /* ── Detailed, categorized breakdown (behind the "Full breakdown" toggle) ─
     Deliberately mirrors Claude Code's own layout: one segmented proportion
     bar across every REAL (currently-sent) category, then a dense list —
     colored swatch, label, value, percentage — with deferred/disabled rows
     shown muted and percentage replaced by "—" (not counted toward the bar
     or the window total, exactly like Claude Code's own "(deferred)" rows).
     Adapted to what Kryex actually computes (see handle_memory_state's
     breakdown dict — every number here is real, not fabricated):
       Messages -> System tools -> System tools (deferred) -> System prompt
       -> Skills (real, lazy — 0 until a load_skill call actually happened
       this conversation) -> MCP tools -> Memory files (always-on, the
       global + per-repo KRYEX.md/AGENTS.md) -> Memory (pinned) -> Free
       space.
     Deliberately NO "MCP tools (deferred)" row and NO "Autocompact buffer"
     row — see the backend comments this mirrors: Kryex's governed tools are
     a small fixed set (nothing to defer), and v2 compression is predictive
     rather than a fixed reserved percentage (a precise buffer number would
     misrepresent it). Hidden by default; only rendered while the detail
     panel is actually expanded, so this never costs anything for someone
     who never opens it. Own class names (ctxb2-*) — deliberately does NOT
     reuse the collapsed view's ctxb-row/ctxb-bar styling, since the
     collapsed view above must stay pixel-identical to before this feature. */
  const CTX_CAT_COLORS = {
    messages: '#3fa9f5',
    sysTools: '#f0883e',
    deferred: '#5b6472',
    prompt:   '#3fb950',
    skills:   '#d29922',
    mcp:      '#8b8fa8',
    memoryFiles: '#a371f7',
    memory:   '#58a6ff',
    free:     '#39404d',
  };
  const fmtPct = (n) => `${n.toFixed(1)}%`;

  function segBar(segments) {
    // segments: [{pct, color}]. Renders one stacked horizontal bar —
    // proportion of the WINDOW each real (non-deferred) category occupies.
    const parts = segments
      .filter(s => s.pct > 0)
      .map(s => `<i style="width:${s.pct.toFixed(2)}%;background:${s.color}"></i>`)
      .join('');
    return `<div class="ctxb2-segbar">${parts}</div>`;
  }
  function ctxRow2(color, label, value, pct, opts = {}) {
    const { hint, disabled } = opts;
    return `<div class="ctxb2-row${disabled ? ' disabled' : ''}">
      <i class="ctxb2-swatch" style="background:${color}"></i>
      <span class="ctxb2-label">${label}</span>
      ${hint ? `<span class="ctxb2-hint">${hint}</span>` : ''}
      <span class="ctxb2-value num">${value}</span>
      <span class="ctxb2-pct num">${pct}</span>
    </div>`;
  }

  function renderBreakdownDetail(b, winFallback) {
    const host = $('#ctx-breakdown-detail');
    if (!host) return;
    const win = Number(b.model_window) || winFallback || 200000;
    // Deliberately messages_detail_tokens, NOT total_used (that field can
    // legitimately equal the whole real request size once the provider's
    // own reported usage dominates it — reusing it here double-counted
    // system prompt/tool costs on top of a number that already included
    // them; see the backend's own comment on messages_detail_tokens).
    const messages    = Number(b.messages_detail_tokens)        || 0;
    const sysTools     = Number(b.system_tools_tokens)          || 0;
    const sysDeferred   = Number(b.system_tools_deferred_tokens) || 0;
    const sysPrompt      = Number(b.system_prompt_tokens)         || 0;
    const skills           = Number(b.skills_tokens)                 || 0;
    const mcpTools         = Number(b.mcp_tools_tokens)              || 0;
    const memoryFiles         = Number(b.memory_files_tokens)           || 0;
    const pinned              = Number(b.pinned_tokens)                  || 0;
    const freeSpace              = Number(b.free_space_tokens)              || 0;
    const mode = b.tool_loading_mode || 'always';
    const showDeferred = mode !== 'always' && sysDeferred > 0;
    const pct = (n) => win > 0 ? (n / win) * 100 : 0;

    const bar = segBar([
      { pct: pct(messages),    color: CTX_CAT_COLORS.messages },
      { pct: pct(sysTools),    color: CTX_CAT_COLORS.sysTools },
      { pct: pct(sysPrompt),   color: CTX_CAT_COLORS.prompt },
      { pct: pct(skills),      color: CTX_CAT_COLORS.skills },
      { pct: pct(mcpTools),    color: CTX_CAT_COLORS.mcp },
      { pct: pct(memoryFiles), color: CTX_CAT_COLORS.memoryFiles },
      { pct: pct(pinned),      color: CTX_CAT_COLORS.memory },
      { pct: pct(freeSpace),   color: CTX_CAT_COLORS.free },
    ]);

    let html = bar;
    html += ctxRow2(CTX_CAT_COLORS.messages, 'Messages', fmt(messages), fmtPct(pct(messages)));
    html += ctxRow2(CTX_CAT_COLORS.sysTools, 'System tools', fmt(sysTools), fmtPct(pct(sysTools)));
    // Only shown at all when there's something real to show — on 'always'
    // mode this bucket is genuinely 0 (nothing is deferred), and a 0-token
    // row for a concept that doesn't apply this turn would be noise, not
    // information. "—" for percentage (not counted in the bar/window total)
    // — same honest treatment Claude Code gives its own deferred rows.
    if (showDeferred) {
      html += ctxRow2(CTX_CAT_COLORS.deferred, 'System tools (deferred)', fmt(sysDeferred), '—',
                       { disabled: true, hint: 'loads if needed' });
    }
    html += ctxRow2(CTX_CAT_COLORS.prompt, 'System prompt', fmt(sysPrompt), fmtPct(pct(sysPrompt)));
    // Skills — now a REAL, measured number (backend: skills_tokens /
    // _conversation_skill_tokens), never fake. Same "nothing loads until
    // it's actually used" discipline as MCP tools/System tools deferred:
    // this conversation's real skills stay 0 until a load_skill call
    // actually pulled skill content into context — a query via
    // search_skills alone doesn't count, only content that landed in the
    // window. A skills catalog is never sent upfront, so 0 is the honest
    // starting state, not a placeholder.
    html += ctxRow2(CTX_CAT_COLORS.skills, 'Skills', fmt(skills), fmtPct(pct(skills)),
                     skills === 0 ? { hint: 'none loaded yet' } : {});
    // Real, live report: this showed "MCP tools: 115" even while signed
    // out, reading as if it were a real governed connection — it wasn't;
    // governed_tool_defs' own defensive fallback (registry state unknown)
    // was firing. mcp_tools_is_fallback distinguishes the two so this
    // never implies established access that doesn't actually exist.
    html += ctxRow2(CTX_CAT_COLORS.mcp, 'MCP tools', fmt(mcpTools), fmtPct(pct(mcpTools)),
                     mcpTools === 0 ? { hint: 'no admin connections' }
                     : b.mcp_tools_is_fallback ? { hint: 'checking access…' } : {});
    // Memory files — the ALWAYS-loaded global + per-repo KRYEX.md/
    // AGENTS.md/.kryexrules (backend: memory_files_tokens /
    // _memory_files_tokens_for_repo). Distinct from "Memory (pinned)"
    // below — that's conversation-specific pinned turns; this is the
    // project/global instructions files, loaded on every turn regardless
    // of what's pinned. Only shown when nonzero — a repo with neither file
    // genuinely has nothing here, same treatment as pinned memory below.
    if (memoryFiles > 0) {
      html += ctxRow2(CTX_CAT_COLORS.memoryFiles, 'Memory files', fmt(memoryFiles), fmtPct(pct(memoryFiles)));
    }
    if (pinned > 0) {
      html += ctxRow2(CTX_CAT_COLORS.memory, 'Memory (pinned)', fmt(pinned), fmtPct(pct(pinned)));
    }
    html += ctxRow2(CTX_CAT_COLORS.free, 'Free space', fmt(freeSpace), fmtPct(pct(freeSpace)));

    host.innerHTML = html;
  }

  function ctxDetailExpanded() {
    const host = $('#ctx-breakdown-detail');
    return !!host && !host.hidden;
  }
  function setCtxDetailExpanded(expanded) {
    const host = $('#ctx-breakdown-detail');
    const btn  = $('#ctxb-expand-btn');
    if (!host || !btn) return;
    host.hidden = !expanded;
    btn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    btn.classList.toggle('open', expanded);
    // Real bug, found live: anchorPopover positions the popover ONCE, sized
    // to whatever it measured at that moment — which is always the
    // COLLAPSED height, since the detail section starts hidden. Expanding
    // it afterward grows the popover well past that fixed position with
    // nothing re-measuring, so on a shorter window the detail section
    // rendered past the bottom edge, invisible. Re-anchoring on every
    // toggle (both directions — collapsing should also re-settle) fixes
    // this the same way every other popover in the app already positions
    // itself, not a one-off hack: reads the CURRENT (post-toggle) height
    // and re-clamps against the real viewport, same function, same options
    // prototype.js used to open it in the first place.
    requestAnimationFrame(() => {
      const trigger = $('#ctx-chip');
      const pop = $('#context-menu');
      if (trigger && pop && pop.classList.contains('open')) {
        window.__kryexAnchorPopover?.(trigger, pop, { align: 'left', preferBelow: true });
      }
    });
  }
  $('#ctxb-expand-btn')?.addEventListener('click', () => {
    setCtxDetailExpanded(!ctxDetailExpanded());
  });

  // Pull fresh state from the backend (host) and refresh both the breakdown
  // and the pinned-cell highlights. In prototype mode render from whatever
  // the live meter knows (window.__kryexCtx), so the popover still shows.
  function refreshBreakdown() {
    if (!HAS_HOST) { renderBreakdown(null); return; }
    const convId = window.__kryexCurrentConvId?.();
    if (!convId) { renderBreakdown(null); return; }
    window.__rpc('POST', '/code/memory/state', { conv_id: convId })
      .then(({ body }) => {
        renderBreakdown(body);
        // v2: /code/memory/state also carries the discovery state, so the
        // context bar shows an honest denominator on session load/reopen —
        // not only after the first streaming `usage` event of a live turn.
        if (body?.window_state) {
          window.__kryexApplyWindowState?.(body.window_state,
                                           body.effective_window,
                                           !!body.window_authoritative);
        }
        pinnedTexts.clear();
        (body?.pinned_texts || []).forEach(t => pinnedTexts.add(String(t).trim()));
        reflectPinned();
      })
      .catch(() => renderBreakdown(null));
  }
  window.__kryexRefreshCtxBreakdown = refreshBreakdown;
  // For the per-step `usage` stream: at most one /code/memory/state every 4 s
  // (plus a trailing one so the last step is always reflected). That call
  // folds the whole conversation, so doing it on EVERY model step of a long
  // run was real, growing work; the context bar itself still updates
  // instantly from each usage event.
  let _ctxSoonLast = 0, _ctxSoonTimer = null;
  window.__kryexRefreshCtxBreakdownSoon = () => {
    if (_ctxSoonTimer) return;
    const wait = 4000 - (Date.now() - _ctxSoonLast);
    if (wait <= 0) { _ctxSoonLast = Date.now(); refreshBreakdown(); return; }
    _ctxSoonTimer = setTimeout(() => { _ctxSoonTimer = null; _ctxSoonLast = Date.now(); refreshBreakdown(); }, wait);
  };

  // Fill the breakdown whenever the ctx popover is opened (prototype.js
  // toggles .open on #context-menu via the ctx-chip click). Also always
  // resets the detailed view back to collapsed on open — "not every time
  // we have to show the exact breakdown," it's an explicit action each
  // time, not a sticky expanded state that carries across opens.
  const ctxChip = $('#ctx-chip');
  ctxChip?.addEventListener('click', () => setTimeout(() => {
    setCtxDetailExpanded(false);
    refreshBreakdown();
  }, 0));

  /* ── Keep the popover LIVE while it is open ────────────────────────────
     It used to refresh only on the click that opened it, so during a long
     agentic run the numbers froze at whatever they were when you opened it —
     the "breakdown is not realtime" report. The context bar behind it kept
     updating from `usage` events, so the two visibly disagreed.

     Poll only while the popover is actually open: /code/memory/state folds the
     whole conversation event log, so polling it continuously in the background
     would burn real CPU for a panel nobody is looking at. Same
     gated-poll pattern the Connections panel already uses. */
  const CTX_POLL_MS = 1500;
  let ctxPollTimer = null;
  function ctxPopoverOpen() {
    const menu = document.querySelector('#context-menu');
    return !!menu && menu.classList.contains('open');
  }
  function startCtxPoll() {
    if (ctxPollTimer) return;
    ctxPollTimer = setInterval(() => {
      if (!ctxPopoverOpen()) { clearInterval(ctxPollTimer); ctxPollTimer = null; return; }
      refreshBreakdown();
    }, CTX_POLL_MS);
  }
  ctxChip?.addEventListener('click', () => setTimeout(() => {
    if (ctxPopoverOpen()) startCtxPoll();
  }, 50));

  /* Also repaint immediately whenever the bar itself moves (a `usage` event
     landed), so an open popover reflects the new turn without waiting out the
     poll interval. */
  window.__kryexCtxChanged = () => { if (ctxPopoverOpen()) refreshBreakdown(); };

  /* ── Reply: quote a passage from the transcript ────────────────────────
     Selecting text anywhere in the conversation raises a small toolbar; Reply
     stages that passage as a removable chip above the composer, and it rides
     along with the next prompt as a markdown blockquote.

     Why a chip and not just pasting the text into the textarea: a quote is a
     POINTER ("I mean this part"), not something the user typed. Dumping it
     into the input makes it editable prose they then have to scroll past to
     type their actual question, and it becomes the permanent literal text of
     their message in the transcript. As a chip it stays out of the way, is
     removable in one click, and the composer keeps holding only what they
     actually wrote — the same reasoning behind attachments.js's tray, which
     this deliberately sits alongside rather than duplicating.

     Scoped to #stream on purpose: a selection in the composer, the file
     viewer, or any other pane must never raise this. The file viewer has its
     own toolbar with its own actions and containment check, so the two can
     never both fire for one selection. */
  const Store = () => window.__kryexConvStore;
  const activeConv = () => Store()?.active?.() || null;
  const QUOTE_PREVIEW_CHARS = 220;

  let seltipEl = null;
  function ensureSeltip() {
    if (seltipEl && document.body.contains(seltipEl)) return seltipEl;
    seltipEl = document.createElement('div');
    seltipEl.className = 'chat-seltip';
    seltipEl.id = 'chat-seltip';
    document.body.appendChild(seltipEl);
    return seltipEl;
  }
  function closeSeltip() { seltipEl?.classList.remove('open'); }

  function showSeltip(text, rect, srcEl) {
    const tip = ensureSeltip();
    // Two ways to act on a passage, and the split is the whole point:
    // Reply keeps you in THIS conversation with the passage attached; Side
    // chat takes the question somewhere else entirely so the main thread
    // stays on topic. Side chat only appears where it can actually run.
    tip.innerHTML = `<button class="chat-seltip-btn" data-chat-sel="reply">
        <svg class="ico ico-xs"><use href="#i-quote"/></svg> Reply
      </button>` + (window.__kryexOpenSideChat ? `
      <span class="chat-seltip-sep"></span>
      <button class="chat-seltip-btn" data-chat-sel="side">
        <svg class="ico ico-xs"><use href="#i-spark"/></svg> Side chat
      </button>` : '');
    tip.classList.add('open');
    // Same anchoring helper every other popover in the app uses, so this
    // clamps to the viewport identically instead of re-inventing placement.
    const anchor = { getBoundingClientRect: () => rect };
    requestAnimationFrame(() => window.__kryexAnchorPopover?.(anchor, tip, { align: 'left', preferBelow: false }));
    tip.querySelector('[data-chat-sel="reply"]').addEventListener('click', (e) => {
      e.stopPropagation();
      addQuote(text, srcEl);
      closeSeltip();
      window.getSelection()?.removeAllRanges();
    });
    tip.querySelector('[data-chat-sel="side"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      window.__kryexOpenSideChat?.(text);
      closeSeltip();
      window.getSelection()?.removeAllRanges();
    });
  }

  /* Jump back to where a quote was taken from.

     Two ways to find it, in order. The captured element is the fast, exact
     path — it survives for as long as that cell is on screen, which covers
     the entire life of a staged quote in practice. The text scan is the
     fallback for when it doesn't: a reloaded session rebuilds every cell, so
     the original node is gone even though the passage is still right there
     in the transcript. Without the fallback, clicking a quote after a reload
     would silently do nothing. */
  function findCellByText(text, before) {
    const streamEl = $('#stream');
    if (!streamEl || !text) return null;
    const needle = text.replace(/\s+/g, ' ').trim();
    if (!needle) return null;
    const cells = [...streamEl.querySelectorAll('.cell-user, .cell-assistant')];
    const matches = cells.filter(c => c !== before &&
      c.textContent.replace(/\s+/g, ' ').includes(needle));
    if (!matches.length) return null;
    // When jumping from a SENT quote, the source is by definition something
    // said EARLIER — and the sent message itself also contains the passage,
    // so a naive "first match" would happily scroll to the very cell that
    // was clicked. Take the nearest match above it instead; without a
    // reference point (a staged chip), first match is right.
    if (!before) return matches[0];
    const prior = matches.filter(c =>
      (c.compareDocumentPosition(before) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0);
    return prior.length ? prior[prior.length - 1] : null;
  }
  const QUOTE_FLASH_MS = 1500;
  /* Scroll to a cell and flash it.

     The pending-timer clear matters: jumping to the SAME cell twice inside
     the flash window would otherwise let the FIRST jump's cleanup timer
     fire partway through the second flash and cut it short — the second
     click would visibly do less than the first. One timer per element,
     always replaced, so the last jump always gets a full flash. */
  function flashCell(target) {
    if (!target) return;
    target.scrollIntoView({ block: 'center', behavior: 'smooth' });
    clearTimeout(target._quoteFlashTimer);
    // Removing the class and forcing a reflow restarts the animation, which
    // re-adding it alone would not do.
    target.classList.remove('quote-flash');
    void target.offsetWidth;
    target.classList.add('quote-flash');
    target._quoteFlashTimer = setTimeout(() => {
      target.classList.remove('quote-flash');
      target._quoteFlashTimer = null;
    }, QUOTE_FLASH_MS);
  }
  function jumpToQuote(q) {
    flashCell((q.srcEl && q.srcEl.isConnected) ? q.srcEl : findCellByText(q.text));
  }

  document.addEventListener('mouseup', (e) => {
    if (e.target.closest('#chat-seltip')) return;   // acting on the toolbar itself
    const streamEl = $('#stream');
    const sel = window.getSelection();
    const text = sel?.toString().trim() || '';
    if (!streamEl || !text || !sel.anchorNode || !streamEl.contains(sel.anchorNode)) { closeSeltip(); return; }
    let rect;
    try { rect = sel.getRangeAt(0).getBoundingClientRect(); } catch { return; }
    if (!rect.width && !rect.height) return;
    // The whole message cell, not the exact text node — a cell is what the
    // user recognises when we scroll them back to it, and it survives the
    // node-level churn a streaming message goes through as it re-renders.
    const host = sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement;
    showSeltip(text, rect, host?.closest('.cell-user, .cell-assistant') || null);
  });
  document.addEventListener('click', (e) => {
    if (e.target.closest('#chat-seltip')) return;
    if (!window.getSelection()?.toString().trim()) closeSeltip();
  });

  /* An already-SENT quote is clickable too, by delegation so it covers cells
     stream.js built live and ones replayed from disk alike. There's no
     captured element here (the send happened, possibly in a previous run of
     the app), so this is text-search only — anchored to the clicked cell so
     it resolves to the passage ABOVE it rather than to itself. */
  document.addEventListener('click', (e) => {
    const sq = e.target.closest('.sent-quote');
    if (!sq) return;
    const text = sq.querySelector('.sent-quote-text')?.textContent || '';
    const ownCell = sq.closest('.cell-user, .cell-assistant');
    flashCell(findCellByText(text, ownCell));
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSeltip(); });

  /* The chip strip. A sibling BEFORE .composer — same placement rule and
     reasoning as attachments.js's tray (staged content sits above the input
     box, never inside its border), and it renders above that tray so the
     quote reads as the thing being replied to rather than another
     attachment. */
  let quoteTrayEl = null;
  function ensureQuoteTray() {
    if (quoteTrayEl && document.body.contains(quoteTrayEl)) return quoteTrayEl;
    const wrap = $('.composer-wrap');
    const composer = $('.composer');
    if (!wrap || !composer) return null;
    quoteTrayEl = document.createElement('div');
    quoteTrayEl.className = 'quote-tray';
    quoteTrayEl.id = 'quote-tray';
    wrap.insertBefore(quoteTrayEl, $('#att-tray') || composer);
    return quoteTrayEl;
  }

  function quotesOf(cv) {
    if (!cv) return [];
    if (!Array.isArray(cv.pendingQuotes)) cv.pendingQuotes = [];
    return cv.pendingQuotes;
  }

  function renderQuoteTray() {
    const tray = ensureQuoteTray();
    if (!tray) return;
    const list = quotesOf(activeConv());
    tray.innerHTML = list.map(q => {
      const preview = q.text.length > QUOTE_PREVIEW_CHARS
        ? q.text.slice(0, QUOTE_PREVIEW_CHARS) + '…' : q.text;
      return `<div class="quote-chip" data-quote-id="${escapeAttr(q.id)}" title="Click to jump to this passage">
        <svg class="ico ico-xs quote-chip-ico"><use href="#i-quote"/></svg>
        <span class="quote-chip-text">${escapeHtml(preview)}</span>
        <button class="quote-chip-x" data-quote-x="${escapeAttr(q.id)}" title="Remove quote">
          <svg class="ico ico-xs"><use href="#i-x"/></svg>
        </button>
      </div>`;
    }).join('');
    tray.classList.toggle('has-content', list.length > 0);
    // Bound BEFORE the chip-body handler below and stopping propagation, so
    // removing a quote never also scrolls the transcript on the way out.
    tray.querySelectorAll('[data-quote-x]').forEach(btn => btn.addEventListener('click', (e) => {
      e.stopPropagation();
      removeQuote(btn.dataset.quoteX);
    }));
    tray.querySelectorAll('.quote-chip').forEach(chip => chip.addEventListener('click', () => {
      const q = quotesOf(activeConv()).find(x => x.id === chip.dataset.quoteId);
      if (q) jumpToQuote(q);
    }));
  }

  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  const escapeAttr = escapeHtml;

  function addQuote(text, srcEl) {
    const cv = activeConv();
    if (!cv || !text) return;
    const list = quotesOf(cv);
    // Same passage twice is a no-op rather than a duplicate chip — matches
    // how attachments.js dedupes an already-attached path.
    if (list.some(q => q.text === text)) { renderQuoteTray(); return; }
    list.push({ id: 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), text, srcEl: srcEl || null });
    renderQuoteTray();
    $('#composer-input')?.focus();
  }
  function removeQuote(id) {
    const cv = activeConv();
    if (!cv) return;
    const list = quotesOf(cv);
    const i = list.findIndex(q => q.id === id);
    if (i !== -1) list.splice(i, 1);
    renderQuoteTray();
  }

  /* Consumed by stream.js's sendTask. Returns the markdown to prepend and
     CLEARS the staged quotes in one step — the same capture-then-clear shape
     attachments.js uses, so a queued turn keeps its own captured copy and the
     strip can never keep showing something already sent. */
  window.__kryexTakeQuotes = () => {
    const cv = activeConv();
    const list = quotesOf(cv);
    if (!list.length) return '';
    const md = list.map(q =>
      q.text.split('\n').map(line => '> ' + line).join('\n')
    ).join('\n>\n') + '\n\n';
    cv.pendingQuotes = [];
    renderQuoteTray();
    return md;
  };
  window.__kryexHasQuotes = () => quotesOf(activeConv()).length > 0;
  // Switching sessions must swap in THAT conversation's staged quotes, the
  // same way the draft text and attachment tray already do.
  window.__kryexRenderQuoteTray = renderQuoteTray;

  /* ── Boot ──────────────────────────────────────────────────────────── */
  function boot() {
    clampAll();
    renderBreakdown(null);
    reflectPinned();
    renderQuoteTray();
    // Seed a color level from whatever the meter currently shows, so it's
    // never uncolored before the first usage event repaints it (host mode).
    const fill = document.querySelector('#ctx-chip .meter i');
    applyCtxLevel(fill ? parseFloat(fill.style.width) || 0 : 0);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.addEventListener('resize', () => clampAll());
})();
