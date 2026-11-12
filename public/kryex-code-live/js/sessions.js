/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Session list manager (single owner of .session-scroll)

   Renders the sidebar's session list AND owns per-session management —
   a hover-revealed kebab opening Detail / Rename / Delete. Single owner,
   single binding pass, for both host and prototype modes (same discipline
   as models.js — two renderers touching the same DOM is what silently
   detached "Manage models…" earlier in this app).

   Dual mode, identical shapes end to end:
     HOST      → real backend RPC (/code/sessions/list|rename|delete) via
                 window.__rpc from bridge.js.
     PROTOTYPE → localStorage-backed simulation, so the whole flow —
                 rename, delete, detail — is exercisable in a plain browser.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const HAS_HOST = typeof window.kryex !== 'undefined';

  // Archive stays collapsed across renders AND restarts — it exists to get out
  // of the way, so reopening the app must not dump it back on screen. A view
  // preference, deliberately NOT conv state: it isn't per-session and must
  // never ride along in a conversation's own persisted data.
  //
  // Declared HERE, at the top, rather than beside render(): `render` is a
  // hoisted function declaration but `archiveOpen` is a `let`, so any render()
  // reached during module init would hit its temporal dead zone and throw.
  const ARCHIVE_OPEN_LS = 'kryexArchiveOpen';
  let archiveOpen = false;
  try { archiveOpen = localStorage.getItem(ARCHIVE_OPEN_LS) === '1'; } catch {}

  // Per-repo group collapse state — same persistence discipline as archive
  // above (a view preference, not conv state), but per GROUP NAME rather
  // than a single flag, and open by default (unlike archive) since that's
  // the existing behavior every group already had before this feature
  // existed — collapsing is something the user opts INTO, not out of. Real
  // bug this closes: collapsing a group, then quitting and reopening the
  // app, silently re-expanded everything — there was no persistence at all.
  const GROUP_COLLAPSED_LS = 'kryexGroupCollapsed';
  // A synthetic group key for the Pinned section — real repo groups key
  // off a repo name, which this can never collide with, so it shares the
  // exact same collapsedGroups Set/localStorage entry as every other group
  // rather than needing a second collapse-state mechanism just for itself.
  const PINNED_GROUP_KEY = '__pinned__';
  let collapsedGroups = new Set();
  try { collapsedGroups = new Set(JSON.parse(localStorage.getItem(GROUP_COLLAPSED_LS) || '[]')); } catch {}
  function saveCollapsedGroups() {
    try { localStorage.setItem(GROUP_COLLAPSED_LS, JSON.stringify([...collapsedGroups])); } catch {}
  }
  // How the list is grouped, sorted and filtered (the sliders button by the filter box). A view preference like the
  // two above: per machine, never conversation state.
  const VIEW_LS = 'kryexSessView';
  const VIEW_DEFAULT = { group: 'folder', sort: 'recent', show: 'all' };
  let view = { ...VIEW_DEFAULT };
  try { view = { ...VIEW_DEFAULT, ...(JSON.parse(localStorage.getItem(VIEW_LS) || '{}') || {}) }; } catch {}
  function saveView() {
    try { localStorage.setItem(VIEW_LS, JSON.stringify(view)); } catch {}
  }
  const $  = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const wait = (ms) => new Promise(r => setTimeout(r, ms));

  function timeAgo(ts) {
    if (!ts) return '';
    const s = Math.max(0, Date.now() / 1000 - ts);
    if (s < 90) return `${Math.round(s)}s`;
    if (s < 3600) return `${Math.round(s / 60)}m`;
    if (s < 86400) return `${Math.round(s / 3600)}h`;
    return `${Math.round(s / 86400)}d`;
  }
  function repoName(path) {
    if (!path) return 'No workspace';
    return path.replace(/\\/g, '/').split('/').filter(Boolean).pop() || path;
  }
  function fullDateTime(ts) {
    if (!ts) return 'Unknown';
    try { const L = window.__kryexI18n?.lang?.(); return new Date(ts * 1000).toLocaleString(L && !/^en(-|$)/.test(L) ? L : undefined, { dateStyle: 'medium', timeStyle: 'short' }); }
    catch { return 'Unknown'; }
  }

  /* ── Prototype simulation ────────────────────────────────────────────── */
  const LS_KEY = 'kryexProtoSessions';
  function simLoad() {
    try { const d = JSON.parse(localStorage.getItem(LS_KEY)); if (Array.isArray(d) && d.length) return d; } catch {}
    const now = Math.floor(Date.now() / 1000);
    const seed = [
      { id: 'sess-fx-gainloss',  title: 'Fix FX Gain/Loss base amount calc',       timestamp: now - 120,    repo_path: 'C:/repos/AtlasFive',  message_count: 6 },
      { id: 'sess-bulk-upload',  title: 'BulkUploadService.ApproveTask refactor',  timestamp: now - 1080,   repo_path: 'C:/repos/AtlasFive',  message_count: 14 },
      { id: 'sess-retry-policy', title: 'Add retry policy to EventDispatcher',     timestamp: now - 7200,   repo_path: 'C:/repos/AtlasFive',  message_count: 9 },
      { id: 'sess-ledger-tests', title: 'Unit tests for LedgerReconciler',         timestamp: now - 18000,  repo_path: 'C:/repos/AtlasFive',  message_count: 5 },
      { id: 'sess-nullable',     title: 'Nullable warnings sweep — Services/',     timestamp: now - 86400,  repo_path: 'C:/repos/AtlasFive',  message_count: 22 },
      { id: 'sess-position-snap', title: 'Explain PositionSnapshot pipeline',      timestamp: now - 172800, repo_path: 'C:/repos/AtlasFive',  message_count: 3 },
      { id: 'sess-jwt-auth',     title: 'Migrate auth middleware to JWT',          timestamp: now - 259200, repo_path: 'C:/repos/wealth-api', message_count: 11 },
    ];
    localStorage.setItem(LS_KEY, JSON.stringify(seed));
    return seed;
  }
  function simStore(list) { localStorage.setItem(LS_KEY, JSON.stringify(list)); }

  /* ── Unified API — host RPC or simulation ────────────────────────────── */
  const PAGE_SIZE = 30;   // matches the old hard-coded "top 30" — first
                           // paint looks identical to before; pagination
                           // only kicks in once there's actually more than
                           // one page of real history to lazy-load.
  async function apiList(limit = PAGE_SIZE, offset = 0) {
    if (HAS_HOST) {
      const { body } = await window.__rpc('POST', '/code/sessions/list', { limit, offset });
      return {
        sessions: body?.sessions || [], total: body?.total ?? (body?.sessions || []).length,
        hasMore: !!body?.has_more,
        // The FULL pinned+archived subset of the user's whole history, not
        // just this page — see code_agent.py's _list_convs/handle_sessions_
        // list for why this needs to ride along on every page fetch rather
        // than only ever reflecting whatever's been paginated in so far.
        pinnedArchived: body?.pinned_archived || [],
      };
    }
    await wait(80);
    const all = simLoad().slice().sort((a, b) => b.timestamp - a.timestamp);
    const page = all.slice(offset, offset + limit);
    return {
      sessions: page, total: all.length, hasMore: offset + page.length < all.length,
      pinnedArchived: all.filter(s => s.pinned || s.archived),
    };
  }
  async function apiRename(id, title) {
    if (HAS_HOST) { const { body } = await window.__rpc('POST', '/code/sessions/rename', { conv_id: id, title }); return body; }
    await wait(120);
    const list = simLoad();
    const m = list.find(s => s.id === id);
    if (m) m.title = title || m.title;
    simStore(list);
    return { ok: true };
  }
  async function apiDelete(id) {
    if (HAS_HOST) {
      const { body } = await window.__rpc('POST', '/code/sessions/delete', { conv_id: id });
      window.__kryexForgetSideChat?.(id);   // its side chat's stored thread goes with it
      return body;
    }
    await wait(100);
    simStore(simLoad().filter(s => s.id !== id));
    return { ok: true };
  }
  async function apiMove(id, repoPath) {
    if (HAS_HOST) { const { body } = await window.__rpc('POST', '/code/sessions/move', { conv_id: id, repo_path: repoPath }); return body; }
    await wait(100);
    const list = simLoad();
    const m = list.find(s => s.id === id);
    if (m) { m.repo_path = repoPath; m.group_repo_path = repoPath; }
    simStore(list);
    return { ok: true, repo_path: repoPath, group_repo_path: repoPath };
  }

  // Shared by the "Move to workspace" modal's own confirm button (below)
  // AND workspace.js's header badge — real user feedback: the badge sits
  // right in the CURRENT conversation's own header and its tooltip says
  // "the workspace it's running in," so switching it was expected to
  // redirect the open conversation the same way "Move to workspace"
  // already does, not just set the default for the NEXT brand-new one.
  // One canonical place doing the actual move (backend call + local
  // session-list + active-cv sync) so both call sites can never drift.
  async function moveConvToWorkspace(convId, repoPath) {
    const r = await apiMove(convId, repoPath);
    if (r?.ok === false) return r;
    const resolvedPath = r.repo_path ?? repoPath;
    const existing = sessions.find(x => x.id === convId);
    if (existing) {
      existing.repo_path = resolvedPath;
      existing.group_repo_path = r.group_repo_path ?? repoPath;
    }
    const activeCv = window.__kryexActiveConv?.();
    if (activeCv && activeCv.convId === convId) activeCv.repoRoot = resolvedPath;
    render();
    return r;
  }
  // /code/sessions/move 404s for a conversation with nothing persisted to
  // disk yet (a brand-new, never-sent "New session") — exactly the case
  // where nothing needs moving anyway: its repoRoot is still empty (not
  // locked, per conv-store.js's own comment), so it already follows
  // whatever the badge says next time it resolves. workspace.js checks
  // this itself before ever calling moveConvToWorkspace.
  window.__kryexMoveConvToWorkspace = moveConvToWorkspace;

  /* ── State ─────────────────────────────────────────────────────────────
     Rename/delete happen in dedicated modals now (not inline row-swaps),
     so there's no per-row transient edit mode to preserve across renders. */
  let sessions = [];
  let activeId = null;
  // Sidebar's "Filter sessions…" box — client-side, over whatever's
  // currently loaded (same PAGE_SIZE/lazy-load data this sidebar already
  // works with, not a new server-side search). Was previously a fully
  // unwired decorative input — typing into it did nothing at all.
  let filterQuery = '';
  // Pagination — the backend now returns one page at a time (see apiList).
  // sessionsTotal/hasMore describe the SERVER's full history, not just what
  // we've fetched; loadingMore guards against a fast scroller firing two
  // overlapping fetches for the same next page.
  let sessionsTotal = 0;
  let hasMore = false;
  let loadingMore = false;
  // How many NORMAL paginated rows have been fetched so far — the offset
  // for the NEXT apiList call. Deliberately NOT sessions.length: `sessions`
  // can hold extra pinned/archived rows merged in from beyond the current
  // page (see refresh()/loadMore()'s own comments), and the backend's
  // `offset` means "position in the full time-sorted history" — using
  // sessions.length there would silently SKIP however many extra rows got
  // merged in, permanently losing that many conversations from the
  // "load more" sequence.
  let pageOffset = 0;

  // Live status per conv_id — 'running' | 'attention' | 'done' | 'error'.
  // Owned here (not stream.js) because it's purely presentational sidebar
  // state; stream.js just reports transitions as they happen in the SSE
  // stream. Survives across refresh() so a background conv's dot doesn't
  // vanish just because the session list re-fetched from disk.
  const statusById = new Map();
  const dotClass = (st) => ({ running: 'dot-run', attention: 'dot-attn', done: 'dot-ok', error: 'dot-err' }[st] || 'dot-idle');

  function patchDot(convId) {
    // In-place — never a full render(), which would blow away an open
    // kebab popover or an in-flight marquee animation on unrelated rows.
    const dot = $(`.sess-item[data-conv-id="${CSS.escape(convId)}"] .sess-dot`);
    if (!dot) return;
    const st = statusById.get(convId) || 'idle';
    dot.className = `sess-dot dot ${dotClass(st)}`;
  }

  window.__kryexSetSessionStatus = (convId, status) => {
    if (!convId) return;
    if (!status || status === 'idle') statusById.delete(convId);
    else statusById.set(convId, status);
    patchDot(convId);
    notifySessionsChanged();
  };

  // The home screen (home-dashboard.js) listens for this to refresh its
  // "Continue where you left off" cards live; it debounces on its side.
  function notifySessionsChanged() {
    window.dispatchEvent(new CustomEvent('kryex:sessions-changed'));
  }

  // A client-generated conv doesn't exist in the backend's session list
  // until its first turn persists — this gives it a row immediately so a
  // brand-new background session has somewhere to show its dot.
  window.__kryexUpsertSession = (convId, title, repoPath) => {
    if (!convId) return;
    const now = Math.floor(Date.now() / 1000);
    const existing = sessions.find(s => s.id === convId);
    if (existing) {
      existing.title = title || existing.title;
    } else {
      sessions.unshift({ id: convId, title: title || 'New session', timestamp: now, repo_path: repoPath || '', message_count: 0 });
    }
    render();
  };

  // Sidebar row is deliberately not created for an empty "New session" —
  // it only earns a place in the list on its FIRST actual send, and that
  // birth is shown, not just silently reflected: the row appears with its
  // title still blank, then types itself out character-by-character using
  // the user's own prompt text, so the sidebar visibly matches what just
  // happened in the composer instead of a row simply popping into being.
  window.__kryexAnimateNewSession = (convId, rawTitle, repoPath) => {
    if (!convId) return;
    const now = Math.floor(Date.now() / 1000);
    const title = rawTitle || 'New session';
    const existing = sessions.find(s => s.id === convId);
    if (existing) { existing.title = title; render(); return; }

    sessions.unshift({ id: convId, title, timestamp: now, repo_path: repoPath || '', message_count: 0 });
    render();

    const row = $(`.sess-item[data-conv-id="${CSS.escape(convId)}"]`);
    const titleEl = row?.querySelector('.sess-title');
    if (!row || !titleEl) return;

    row.classList.add('sess-item-new');
    typewriter(titleEl, title, () => {
      setTimeout(() => row.classList.remove('sess-item-new'), 700);
    });
  };

  // Reveals `text` into `el` one character at a time with a blinking caret.
  // Deliberately unhurried — this is the one moment the sidebar shows its
  // work, so it should read as a considered reveal, not a flicker. Clamped
  // at the top end purely so a very long first prompt doesn't make the
  // user sit through several seconds of typing.
  function typewriter(el, text, onDone) {
    el.textContent = '';
    const caret = document.createElement('span');
    caret.className = 'sess-type-caret';
    el.appendChild(caret);
    const duration = Math.min(2600, Math.max(900, text.length * 45));
    const stepMs = Math.max(28, duration / Math.max(1, text.length));
    let i = 0;
    const tick = () => {
      i++;
      el.textContent = text.slice(0, i);
      el.appendChild(caret);
      if (i < text.length) { setTimeout(tick, stepMs); }
      else { caret.remove(); onDone?.(); }
    };
    setTimeout(tick, stepMs);
  }

  window.__kryexSetActiveSession = (convId) => {
    activeId = convId;
    $$('.sess-item-main').forEach(b => b.classList.toggle('active', b.dataset.convId === convId));
  };

  async function refresh() {
    let page;
    try { page = await apiList(PAGE_SIZE, 0); } catch (e) { console.warn('[sessions] list failed', e); return; }
    const fresh = page.sessions;
    sessionsTotal = page.total;
    hasMore = page.hasMore;
    pageOffset = fresh.length;
    // Merge, don't replace. A conv synthesized locally via __kryexUpsertSession
    // (a brand-new session whose first turn hasn't persisted server-side yet)
    // isn't in the server's list — a naive overwrite here raced ahead of the
    // backend actually saving it and made the row (and its running/attention
    // dot) silently disappear the moment ANY refresh happened to land first.
    // Keep anything with a live status or that's currently active until the
    // server's own list catches up with it.
    const freshIds = new Set(fresh.map(s => s.id));
    const keep = sessions.filter(s => !freshIds.has(s.id) && (statusById.has(s.id) || s.id === activeId));
    // Pinned/Archived must be complete and visible regardless of
    // pagination — merge in any pinned/archived session not already
    // covered by `fresh`/`keep` above (a pinned session recent enough to
    // already be on page one would otherwise get duplicated here). See
    // apiList's own comment for why this rides along on every fetch.
    const coveredIds = new Set([...freshIds, ...keep.map(s => s.id)]);
    const pinnedArchivedExtra = (page.pinnedArchived || []).filter(s => !coveredIds.has(s.id));
    sessions = [...keep, ...fresh, ...pinnedArchivedExtra];
    // activeId is owned by stream.js now (via __kryexSetActiveSession) —
    // auto-selecting the newest row here would silently steer the
    // highlighted/dotted row away from whatever conv the user is actually
    // looking at.
    render();
  }
  window.__kryexReloadSessions = refresh;
  window.__kryexSessionRow = (convId) => sessions.find(s => s.id === convId) || null;
  // Real recent sessions for the command palette's "Session: ..." entries
  // (see prototype.js's openPalette) — was previously two hardcoded,
  // never-updated example rows baked into index.html's static markup.
  window.__kryexGetRecentSessions = (n = 2) =>
    sessions.slice().sort((a, b) => b.timestamp - a.timestamp).slice(0, n)
      .map(s => ({ convId: s.id, title: s.title || 'Untitled', repoPath: s.repo_path, timeAgo: timeAgo(s.timestamp) }));

  // Lazy-load the next page when the user actually scrolls near the bottom
  // of the sidebar — the whole point is to never fetch/fold more session
  // history than what's actually about to be looked at. Silently a no-op
  // once the server says there's nothing left (hasMore === false) or while
  // a fetch is already in flight (loadingMore).
  async function loadMore() {
    if (loadingMore || !hasMore) return;
    loadingMore = true;
    render();   // shows the "Loading more…" footer row immediately
    try {
      const page = await apiList(PAGE_SIZE, pageOffset);
      const existingIds = new Set(sessions.map(s => s.id));
      const appended = page.sessions.filter(s => !existingIds.has(s.id));
      // Same merge as refresh() — pinned/archived rides along on every
      // page fetch, so pick up anything not already present (e.g. newly
      // pinned/archived since the last load, or one this page's own
      // `appended` didn't happen to include).
      const pinnedArchivedExtra = (page.pinnedArchived || [])
        .filter(s => !existingIds.has(s.id) && !appended.some(a => a.id === s.id));
      sessions = [...sessions, ...appended, ...pinnedArchivedExtra];
      sessionsTotal = page.total;
      hasMore = page.hasMore;
      pageOffset += page.sessions.length;
    } catch (e) {
      console.warn('[sessions] load more failed', e);
      // Leave hasMore as-is — a transient failure shouldn't permanently
      // hide the rest of the user's history; the next scroll retries.
    } finally {
      loadingMore = false;
      render();
    }
  }

  /* ── Pin / Archive ──────────────────────────────────────────────────────
     Optimistic: the local row moves immediately, then the write is persisted.
     On failure the local flag is rolled back and the list re-rendered, so the
     sidebar can never end up disagreeing with disk. Keyed strictly by convId,
     so flagging one session never touches another. */
  async function setFlag(convId, patch) {
    const s = sessions.find(x => x.id === convId);
    if (!s) return;
    const before = { pinned: s.pinned, archived: s.archived, sandbox_keep: s.sandbox_keep };
    Object.assign(s, patch);
    render();
    if (!HAS_HOST) return;                       // prototype mode — local only
    try {
      const { body } = await window.__rpc('POST', '/code/sessions/flag', { conv_id: convId, ...patch });
      if (!body?.ok) throw new Error('flag rejected');
    } catch {
      Object.assign(s, before);
      render();
    }
  }

  // A language change re-renders the list so month group names are rebuilt (Today / Yesterday / Older are phrases).
  window.addEventListener('kryex:locale-changed', () => { try { render(); } catch { /* not ready yet */ } });
  function render() {
    notifySessionsChanged();
    const scroll = $('.session-scroll');
    if (!scroll) return;

    if (!sessions.length) {
      scroll.innerHTML = `<div class="empty-state" style="height:auto;padding:var(--s-6) var(--s-4)">
        <div class="glyph-lg"><svg class="ico ico-lg"><use href="#i-chat"/></svg></div>
        <h3 style="font-size:var(--fs-ui)">No sessions yet</h3>
        <p>Start a new session to see it here.</p>
      </div>`;
      return;
    }

    // Filtered against title only — matches what's actually visible in the
    // row (repo/group name isn't shown per-row, so filtering on it too
    // would surface matches the user can't see any reason for).
    const q = filterQuery;
    const shown = sessions.filter(showFilter);
    const visible = q ? shown.filter(s => (s.title || 'untitled').toLowerCase().includes(q)) : shown;
    paintViewBtn();
    if ((q || view.show !== 'all') && !visible.length) {
      const what = view.show === 'all' ? '' : ` among ${esc(showLabel(view.show).toLowerCase())}`;
      scroll.innerHTML = `<div class="empty-state" style="height:auto;padding:var(--s-6) var(--s-4)">
        <div class="glyph-lg"><svg class="ico ico-lg"><use href="#i-search"/></svg></div>
        <h3 style="font-size:var(--fs-ui)">No matching sessions</h3>
        <p>${q ? `Nothing found for "${esc(filterQuery)}"${what}.` : `No sessions${what} yet.`}</p>
        ${view.show !== 'all' ? `<button type="button" class="btn btn-ghost btn-sm sess-view-reset">Show all sessions</button>` : ''}
      </div>`;
      scroll.querySelector('.sess-view-reset')?.addEventListener('click', () => { view.show = 'all'; saveView(); render(); });
      if (hasMore && !loadingMore) loadMore();   // the matches may simply not be loaded yet
      return;
    }

    // Three tiers: Pinned always on top, then the normal per-repo groups,
    // then Archived tucked into a collapsed disclosure at the very bottom.
    // Archived is excluded from the repo groups entirely (not just sorted
    // down) — the whole point is that it stops competing for attention.
    const pinned   = visible.filter(s => s.pinned && !s.archived).sort(sortCmp);
    const archived = visible.filter(s => s.archived).sort(sortCmp);
    const rest     = visible.filter(s => !s.pinned && !s.archived).sort(sortCmp);

    const groups = new Map();
    for (const s of view.group === 'folder' ? rest : []) {
      // group_repo_path (falls back to repo_path for older sessions saved
      // before this field existed) — see code_agent.py's _save_conv_full
      // for why these can differ: repo_path stays the REAL path (a no-repo
      // conversation's own private sandbox folder, needed by the file-
      // viewer for reload reconstruction), while group_repo_path collapses
      // every internal Kryex-sandbox path to "" so no-repo conversations
      // group under one predictable "No workspace" bucket instead of one
      // stray group per conversation (each sandbox folder is named after
      // its own conv_id).
      //
      // A session never moved into a folder but working in one (a prompt with a path in it) groups under that
      // folder (work_path, worked out by the backend from the paths its tools used) instead of "No workspace".
      const repoPath = (s.group_repo_path ?? s.repo_path ?? '') || s.work_path || '';
      const key = repoName(repoPath);
      if (!groups.has(key)) groups.set(key, { repoPath, items: [] });
      groups.get(key).items.push(s);
    }
    // The other groupings: when it happened, where it came from, or one plain list.
    const altGroups = view.group === 'folder' ? [] : groupOther(rest);

    let html = '';
    if (pinned.length) {
      // Same collapsible sess-group-head/sess-group-toggle structure every
      // repo group already uses below (the "No workspace" one included) —
      // reused verbatim rather than a second, static-only header shape, so
      // the EXISTING $$('.sess-group-toggle')/collapsedGroups click
      // handler (further down) picks this up for free, no new JS needed.
      // Only real difference: the pin icon sits OUTSIDE the hover-gated
      // chevron treatment — always visible, since "this group is your
      // pinned sessions" is worth showing at a glance, unlike a plain
      // repo name's chevron (decoration until you're about to interact).
      const pinnedCollapsed = collapsedGroups.has(PINNED_GROUP_KEY);
      html += `<div class="sess-group${pinnedCollapsed ? ' collapsed' : ''}" data-group="${PINNED_GROUP_KEY}">
        <div class="sess-group-head">
          <button type="button" class="sess-group-toggle">
            <svg class="ico sess-group-pin-ico"><use href="#i-pin-tack"/></svg>
            <svg class="ico ico-xs sess-group-chev"><use href="#i-chevron-right"/></svg>
            <span class="sess-group-name">Pinned</span> <span class="count">${pinned.length}</span>
          </button>
        </div>
        <div class="sess-group-body">`;
      for (const s of pinned) html += rowHtml(s);
      html += `</div></div>`;
    }
    for (const g of altGroups) {
      if (g.flat) { html += `<div class="sess-group sess-group-flat">${g.items.map(rowHtml).join('')}</div>`; continue; }
      const collapsed = collapsedGroups.has(g.key);
      html += `<div class="sess-group${collapsed ? ' collapsed' : ''}" data-group="${esc(g.key)}">
        <div class="sess-group-head">
          <button type="button" class="sess-group-toggle">
            ${g.logo ? `<span class="sess-group-logo" data-p="${esc(g.provider)}">${g.logo}</span>` : ''}
            <svg class="ico ico-xs sess-group-chev"><use href="#i-chevron-right"/></svg>
            <span class="sess-group-name">${esc(g.name)}</span> <span class="count">${g.items.length}</span>
          </button>
        </div>
        <div class="sess-group-body">${g.items.map(rowHtml).join('')}</div></div>`;
    }
    for (const [name, { repoPath, items }] of groups) {
      const collapsed = collapsedGroups.has(name);
      // Only the "No workspace" group's sessions get auto-cleaned (see
      // code_agent.py's _cleanup_old_sandboxes) — the manage button (keep/
      // delete before that happens) only makes sense there. A real repo's
      // files live in the user's own project, never auto-deleted, so no
      // manage button for those groups.
      const isNoWorkspace = !repoPath;
      const manageBtn = isNoWorkspace
        ? `<button type="button" class="sess-group-manage" data-add-label="Clean up: keep the sessions you want; the rest are deleted after 30 days" aria-label="Clean up sessions">
             <svg class="ico ico-xs"><use href="#i-cleanup"/></svg>
           </button>`
        : '';
      html += `<div class="sess-group${collapsed ? ' collapsed' : ''}" data-group="${esc(name)}">
        <div class="sess-group-head">
          <button type="button" class="sess-group-toggle">
            <svg class="ico ico-xs sess-group-chev"><use href="#i-chevron-right"/></svg>
            <span class="sess-group-name">${esc(name)}</span> <span class="count">${items.length}</span>
          </button>
          ${manageBtn}
          <button type="button" class="sess-group-add" data-repo="${esc(repoPath)}"
                  data-add-label="New session in ${esc(name)}">
            <svg class="ico ico-xs"><use href="#i-plus"/></svg>
          </button>
        </div>
        <div class="sess-group-body">`;
      for (const s of items) html += rowHtml(s);
      html += `</div></div>`;
    }
    if (archived.length) {
      html += `<div class="sess-group sess-archive${archiveOpen ? ' open' : ''}">
        <button type="button" class="sess-group-label sess-archive-toggle">
          <svg class="ico ico-xs sess-archive-chev"><use href="#i-chevron-right"/></svg>
          Archived <span class="count">${archived.length}</span>
        </button>
        <div class="sess-archive-body">`;
      for (const s of archived) html += rowHtml(s);
      html += `</div></div>`;
    }
    if (loadingMore) {
      html += `<div class="sess-load-more"><span class="sess-load-spinner"></span> Loading more…</div>`;
    }
    scroll.innerHTML = html;
    bind(scroll);
    bindLazyLoad(scroll);
    // Filtering by source can leave too few rows to scroll, and lazy loading waits for a scroll: fetch on.
    if (view.show !== 'all' && hasMore && !loadingMore && scroll.scrollHeight <= scroll.clientHeight + 120) loadMore();
    scroll.querySelector('.sess-archive-toggle')?.addEventListener('click', (e) => {
      e.stopPropagation();
      archiveOpen = !archiveOpen;
      try { localStorage.setItem(ARCHIVE_OPEN_LS, archiveOpen ? '1' : '0'); } catch {}
      e.currentTarget.closest('.sess-archive')?.classList.toggle('open', archiveOpen);
    });
    $$('.sess-group-toggle', scroll).forEach(btn => btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const group = e.currentTarget.closest('.sess-group');
      const name = group?.dataset.group;
      if (!name) return;
      const collapsed = group.classList.toggle('collapsed');
      if (collapsed) collapsedGroups.add(name); else collapsedGroups.delete(name);
      saveCollapsedGroups();
    }));
    // "+" on a group header — start a new session scoped to THAT repo,
    // without disturbing the currently-active workspace for any OTHER
    // session that's already open. No-ops entirely in prototype mode
    // (__kryexSwitchWorkspace is only exposed by workspace.js under a real
    // Electron host — see that file's HAS_HOST guard) — the button still
    // renders there, matching every other host-only control in this file.
    $$('.sess-group-add', scroll).forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        hideGroupAddTip();
        const repo = e.currentTarget.dataset.repo || '';
        if (window.__kryexSwitchWorkspace) await window.__kryexSwitchWorkspace(repo);
        window.__kryexNewSession?.();
      });
      btn.addEventListener('mouseenter', (e) => showGroupAddTip(e.currentTarget));
      btn.addEventListener('mouseleave', hideGroupAddTip);
    });
    // "No workspace" group's manage/gear button — owned by sandbox.js
    // (keep/delete before the 30-day auto-clean), reuses this exact same
    // shared tooltip mechanism since it's the identical "button sitting
    // right at the sidebar's edge" shape.
    $$('.sess-group-manage', scroll).forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        hideGroupAddTip();
        window.__kryexOpenSandboxManage?.();
      });
      btn.addEventListener('mouseenter', (e) => showGroupAddTip(e.currentTarget));
      btn.addEventListener('mouseleave', hideGroupAddTip);
    });
  }

  /* ── Group / sort / show ───────────────────────────────────────────────
     The sliders button beside "Filter sessions…". Group by folder (default:
     a session's workspace, or the folder it worked in), by date, by where it
     came from (Kryex or an imported tool), or not at all; sort by recent
     activity or name; show everything, only sessions started here, or only
     imported ones (all, or one tool's). */
  const PROVIDER_ORDER = ['kryex_shared', 'claude_code', 'codex', 'gemini_cli', 'opencode'];
  const providerName = (p) => window.__kryexImportName?.(p) || p;
  function showFilter(s) {
    if (view.show === 'all') return true;
    if (view.show === 'kryex') return !s.imported_from;
    if (view.show === 'imported') return !!s.imported_from;
    return s.imported_from === view.show;
  }
  function showLabel(v) {
    return v === 'all' ? 'All sessions' : v === 'kryex' ? 'Started in Kryex' : v === 'imported' ? 'Imported sessions'
      : `From ${providerName(v)}`;
  }
  function sortCmp(a, b) {
    if (view.sort === 'name') {
      return (a.title || 'Untitled').localeCompare(b.title || 'Untitled', undefined, { sensitivity: 'base', numeric: true })
        || (b.timestamp - a.timestamp);
    }
    return (b.timestamp - a.timestamp) || String(a.id).localeCompare(String(b.id));
  }
  function dateBucket(ts) {
    if (!ts) return { key: 'older', name: 'Older', order: 1e12 };
    const d = new Date(ts * 1000);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const day = 86400000;
    const t = d.getTime(), t0 = today.getTime();
    if (t >= t0) return { key: 'today', name: 'Today', order: 0 };
    if (t >= t0 - day) return { key: 'yesterday', name: 'Yesterday', order: 1 };
    if (t >= t0 - 7 * day) return { key: 'week', name: 'Previous 7 days', order: 2 };
    if (t >= t0 - 30 * day) return { key: 'month', name: 'Previous 30 days', order: 3 };
    const sameYear = d.getFullYear() === today.getFullYear();
    return {
      key: `${d.getFullYear()}-${d.getMonth()}`,
      name: d.toLocaleDateString((() => { const L = window.__kryexI18n?.lang?.(); return L && !/^en(-|$)/.test(L) ? L : undefined; })(), sameYear ? { month: 'long' } : { month: 'long', year: 'numeric' }),
      order: 10 + (today.getFullYear() - d.getFullYear()) * 12 + (today.getMonth() - d.getMonth()),
    };
  }
  function groupOther(rest) {
    if (view.group === 'none') return rest.length ? [{ flat: true, items: rest }] : [];
    const by = new Map();
    for (const s of rest) {
      let g;
      if (view.group === 'date') {
        const b = dateBucket(s.timestamp);
        g = { key: `date:${b.key}`, name: b.name, order: b.order };
      } else {
        const p = s.imported_from || '';
        g = p
          ? { key: `src:${p}`, name: providerName(p), order: 1 + Math.max(0, PROVIDER_ORDER.indexOf(p)), provider: p, logo: window.__kryexImportLogo?.(p) || '' }
          : { key: 'src:kryex', name: 'Kryex', order: 0 };
      }
      if (!by.has(g.key)) by.set(g.key, { ...g, items: [] });
      by.get(g.key).items.push(s);
    }
    return [...by.values()].sort((a, b) => a.order - b.order);
  }

  const viewBtn = $('#sess-view-btn');
  function paintViewBtn() {
    const viewBtn = $('#sess-view-btn');   // looked up here: render() can run before the const below
    if (!viewBtn) return;
    const custom = view.group !== VIEW_DEFAULT.group || view.sort !== VIEW_DEFAULT.sort || view.show !== VIEW_DEFAULT.show;
    viewBtn.classList.toggle('custom', custom);
    viewBtn.setAttribute('aria-label', custom ? `Group, sort and filter (${showLabel(view.show)})` : 'Group, sort and filter');
  }
  function closeViewMenu() {
    $('#sess-view-menu')?.classList.remove('open');
    viewBtn?.classList.remove('open');
    viewBtn?.setAttribute('aria-expanded', 'false');
  }
  function openViewMenu() {
    const menu = $('#sess-view-menu');
    if (!menu || !viewBtn) return;
    if (menu.classList.contains('open')) { closeViewMenu(); return; }
    $$('.popover.open').forEach(p => p.classList.remove('open'));
    const check = '<svg class="ico ico-xs sv-check"><use href="#i-check"/></svg>';
    const item = (kind, value, label, icon = '') =>
      `<button type="button" class="pop-item sv-item${view[kind] === value ? ' on' : ''}" role="menuitemradio" aria-checked="${view[kind] === value}" data-kind="${kind}" data-value="${esc(value)}">
        <span class="sv-ico">${icon}</span><span class="sv-label">${esc(label)}</span>${check}</button>`;
    const ico = (id) => `<svg class="ico ico-sm"><use href="#${id}"/></svg>`;
    const providers = PROVIDER_ORDER.filter(p => sessions.some(s => s.imported_from === p));
    const anyImported = providers.length > 0;
    menu.innerHTML = `
      <div class="pop-section">Group by</div>
      ${item('group', 'folder', 'Folder', ico('i-folder'))}
      ${item('group', 'date', 'Date', ico('i-clock'))}
      ${anyImported ? item('group', 'source', 'Source', ico('i-download')) : ''}
      ${item('group', 'none', 'None', ico('i-list'))}
      <div class="pop-sep"></div>
      <div class="pop-section">Sort by</div>
      ${item('sort', 'recent', 'Recent activity', ico('i-activity'))}
      ${item('sort', 'name', 'Name', ico('i-pencil'))}
      <div class="pop-sep"></div>
      <div class="pop-section">Show</div>
      ${item('show', 'all', 'All sessions', ico('i-layers'))}
      ${item('show', 'kryex', 'Started in Kryex', ico('i-spark'))}
      ${anyImported ? item('show', 'imported', 'All imported and shared', ico('i-download')) : ''}
      ${providers.length ? `<div class="pop-section sv-sub">Imported from</div>` + providers.map(p =>
        item('show', p, providerName(p), `<span class="sv-logo" data-p="${esc(p)}">${window.__kryexImportLogo?.(p) || ''}</span>`)).join('') : ''}
      ${view.group !== 'folder' || view.sort !== 'recent' || view.show !== 'all' ? `<div class="pop-sep"></div>
      <button type="button" class="pop-item sv-reset" data-reset="1"><span class="sv-ico">${ico('i-undo')}</span><span class="sv-label">Reset to default</span></button>` : ''}`;
    menu.classList.add('open');
    viewBtn.classList.add('open');
    viewBtn.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(() => window.__kryexAnchorPopover?.(viewBtn, menu, { align: 'left', preferBelow: true }));
    $$('.sv-item', menu).forEach(b => b.addEventListener('click', (e) => {
      e.stopPropagation();
      view[b.dataset.kind] = b.dataset.value;
      saveView();
      closeViewMenu();
      render();
      $('.session-scroll')?.scrollTo?.({ top: 0 });
    }));
    menu.querySelector('.sv-reset')?.addEventListener('click', (e) => {
      e.stopPropagation();
      view = { ...VIEW_DEFAULT };
      saveView();
      closeViewMenu();
      render();
    });
  }
  viewBtn?.addEventListener('click', (e) => { e.stopPropagation(); openViewMenu(); });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#sess-view-menu') && !e.target.closest('#sess-view-btn')) closeViewMenu();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeViewMenu(); });
  paintViewBtn();

  // Shared tooltip for every .sess-group-add button — see that class's own
  // CSS comment for why this is a real fixed-position popover instead of
  // the generic [data-tip]::after (which is clipped by .session-scroll's
  // own overflow). One element, reused/repositioned per hover rather than
  // built fresh each time — same "single owner" discipline as every other
  // shared popover in this file.
  let groupAddTipTimer = null;
  function groupAddTipEl() {
    let el = $('#sess-group-add-tip');
    if (!el) {
      el = document.createElement('div');
      el.id = 'sess-group-add-tip';
      el.className = 'sess-group-add-tip';
      document.body.appendChild(el);
    }
    return el;
  }
  function showGroupAddTip(btn) {
    clearTimeout(groupAddTipTimer);
    const text = btn.dataset.addLabel;
    if (!text) return;
    groupAddTipTimer = setTimeout(() => {
      const el = groupAddTipEl();
      el.textContent = text;
      el.classList.add('show');
      // Measure after the text is in place (width depends on content) —
      // same "position after paint" discipline as every other popover
      // opened via anchorPopover in this app (see prototype.js's own
      // callers). align:'left' opens it RIGHTWARD from the button — away
      // from the session rows below, into the open canvas beside the
      // sidebar, which is the whole point (see the CSS comment on why
      // rightward is safe here but the generic tooltip's default isn't).
      requestAnimationFrame(() => window.__kryexAnchorPopover?.(btn, el, { align: 'left', preferBelow: true }));
    }, 350);   // same delay as the generic [data-tip] tooltip elsewhere
  }
  function hideGroupAddTip() {
    clearTimeout(groupAddTipTimer);
    $('#sess-group-add-tip')?.classList.remove('show');
  }

  /* ── Streaming rename ───────────────────────────────────────────────────
     An auto-title landing as an instant text swap reads like a glitch — the
     row you were looking at silently becomes different words. Revealing it
     word by word shows it being WRITTEN, which matches how the rest of the
     app streams and makes the rename feel deliberate.

     Purely cosmetic and self-contained: the store already holds the final
     title before this runs, so an interrupted animation (re-render, session
     switch, app close) can only ever cost the effect, never the title. */
  const titleAnims = new Map();   // convId -> interval id, so two renames never fight
  function streamTitle(convId, title) {
    const s = sessions.find(x => x.id === convId);
    if (s) s.title = title;                       // store is correct immediately
    const el = $(`.sess-item[data-conv-id="${CSS.escape(convId)}"] .sess-title`);
    if (!el) { render(); return; }                // row not on screen — nothing to animate
    clearInterval(titleAnims.get(convId));
    const words = String(title).split(/\s+/).filter(Boolean);
    if (!words.length) { render(); return; }
    let i = 0;
    el.classList.add('sess-title-writing');
    const id = setInterval(() => {
      i++;
      el.textContent = words.slice(0, i).join(' ');
      if (i >= words.length) {
        clearInterval(id);
        titleAnims.delete(convId);
        el.classList.remove('sess-title-writing');
      }
    }, 90);
    titleAnims.set(convId, id);
  }
  // stream.js calls this when an auto-title actually changed (never on a no-op).
  window.__kryexStreamSessionTitle = streamTitle;

  // Attached ONCE per .session-scroll element (survives every render() —
  // innerHTML replacement destroys child nodes, not the container or its
  // own listeners — guarded by a dataset flag so repeated render() calls
  // don't stack duplicate listeners). Fires loadMore() when the user
  // scrolls near the bottom, i.e. the actual point of lazy loading: never
  // fetch/fold session #31 onward until the user is actually about to see it.
  function bindLazyLoad(scroll) {
    if (scroll.dataset.lazyBound) return;
    scroll.dataset.lazyBound = '1';
    scroll.addEventListener('scroll', () => {
      const nearBottom = scroll.scrollTop + scroll.clientHeight >= scroll.scrollHeight - 120;
      if (nearBottom) loadMore();
    });
  }

  function rowHtml(s) {
    const st = statusById.get(s.id) || 'idle';
    return `<div class="sess-item" data-conv-id="${esc(s.id)}">
      <button class="sess-item-main${s.id === activeId ? ' active' : ''}" data-conv-id="${esc(s.id)}">
        <span class="sess-dot dot ${dotClass(st)}" data-status="${st}" title="${st === 'idle' ? '' : st}"></span>
        <!-- No per-row pin glyph anymore — a pinned session already lives
             under the "Pinned" section's own always-visible pin icon
             (see rowHtml's caller above), so repeating it on every single
             row underneath was redundant, not informative. -->
        <span class="sess-title-wrap"><span class="sess-title">${esc(s.title || 'Untitled')}</span></span>
        ${s.imported_from ? (window.__kryexImportBadge?.(s.imported_from) || '') : ''}
      </button>
      <button class="sess-item-kebab" data-conv-id="${esc(s.id)}" title="Session options">
        <svg class="ico ico-xs"><use href="#i-more-vert"/></svg>
      </button>
    </div>`;
  }

  function bind(scroll) {
    $$('.sess-item-main', scroll).forEach(btn => btn.addEventListener('click', () => {
      $$('.sess-item-main', scroll).forEach(x => x.classList.remove('active'));
      btn.classList.add('active');
      activeId = btn.dataset.convId;
      const s = sessions.find(x => x.id === activeId);
      const nameEl = $('.session-id .session-name');
      if (nameEl && s) { nameEl.textContent = s.title || 'Untitled'; $('.session-id').title = s.title || 'Untitled'; }
      window.dispatchEvent(new CustomEvent('kryex:session-selected', {
        detail: { convId: activeId, title: s?.title, repoPath: s?.repo_path },
      }));
    }));
    $$('.sess-item-kebab', scroll).forEach(btn => btn.addEventListener('click', (e) => {
      e.stopPropagation();
      openMenu(btn, btn.dataset.convId);
    }));
    $$('.sess-item', scroll).forEach(row => {
      row.addEventListener('mouseenter', () => startMarquee(row));
      row.addEventListener('mouseleave', () => stopMarquee(row));
    });
  }

  /* ── Marquee-on-hover — reveals a truncated title by scrolling it,
     instead of relying on "…" alone. Speed scales with how much is
     actually hidden so short overflow doesn't feel rushed and long titles
     don't take forever. */
  function startMarquee(row) {
    const wrap = row.querySelector('.sess-title-wrap');
    const title = row.querySelector('.sess-title');
    if (!wrap || !title) return;
    const overflow = title.scrollWidth - wrap.clientWidth;
    if (overflow <= 2) return;
    const dist = overflow + 10;
    title.style.transitionDuration = `${Math.min(6, Math.max(1.4, dist / 40))}s`;
    title.style.transform = `translateX(-${dist}px)`;
  }
  function stopMarquee(row) {
    const title = row.querySelector('.sess-title');
    if (!title) return;
    title.style.transitionDuration = '0.35s';
    title.style.transform = 'translateX(0)';
  }

  /* ── Kebab dropdown — one shared popover, anchored per click ─────────── */
  function closeMenu() {
    $('#sess-menu')?.classList.remove('open');
    $$('.sess-item-kebab.open').forEach(k => k.classList.remove('open'));
  }
  function openMenu(trigger, convId) {
    const menu = $('#sess-menu');
    if (!menu) return;
    const reopeningSame = menu.classList.contains('open') && menu.dataset.convId === convId;
    $$('.popover.open').forEach(p => p.classList.remove('open'));
    closeMenu();
    if (reopeningSame) return;

    menu.dataset.convId = convId;
    // Labels reflect the CURRENT state, so the menu reads as the action it
    // performs ("Unpin") rather than a toggle you have to reason about.
    const s = sessions.find(x => x.id === convId) || {};
    // "Keep this session" only makes sense for a NO-WORKSPACE session —
    // group_repo_path === '' is exactly how the sidebar itself already
    // recognizes one (see render()'s own grouping). A real-repo session's
    // files live in the user's own project and are never auto-cleaned, so
    // offering to "keep" it would be a meaningless, confusing toggle.
    const isNoWorkspace = !s.group_repo_path;
    const keepItem = isNoWorkspace
      ? `<button class="pop-item" data-action="sandbox_keep"><svg class="ico ico-sm"><use href="#i-shield"/></svg> ${s.sandbox_keep ? 'Un-keep (allow auto-delete)' : 'Keep this session'}</button>`
      : '';
    // "Project instructions" only makes sense for a session that actually
    // has a real repo behind it — same isNoWorkspace check "Keep this
    // session" uses above, just the opposite way (that one's FOR no-
    // workspace sessions, this one needs a real one). Real, reported gap:
    // reaching a session's own project instructions meant leaving it,
    // opening Settings, finding Memory, then finding that exact repo in
    // the catalog by hand — this jumps straight to that repo's editor.
    // Same established name as Settings > Memory > Project instructions
    // (not a new synonym) so it reads as the same feature, not a second one.
    const piItem = isNoWorkspace ? '' :
      `<button class="pop-item" data-action="project_instructions"><svg class="ico ico-sm"><use href="#i-agent-memory"/></svg> Project instructions</button>`;
    // Grouped into sections with a thin .pop-sep divider between each —
    // same divider class the other popovers in this app already use
    // (model menu, attachment menu, …), not a new one invented for this.
    // State toggles together, then the one organizational action, then
    // info/edit, then the single destructive action isolated at the
    // bottom — same "group by what the actions actually DO, danger last
    // and set apart" shape as the Claude Code reference, just with our
    // own actual menu items (never copied their exact item set/shortcuts,
    // only the section-divider idea). Every button keeps its existing
    // class/data-action/click wiring untouched — .pop-sep has no
    // data-action and isn't a .pop-item, so it's inert, never clickable,
    // never picked up by the $$('.pop-item', menu) binding below.
    menu.innerHTML = `
      <button class="pop-item" data-action="pin"><svg class="ico ico-sm"><use href="#i-pin-tack"/></svg> ${s.pinned ? 'Unpin' : 'Pin to top'}</button>
      <button class="pop-item" data-action="archive"><svg class="ico ico-sm"><use href="#i-box"/></svg> ${s.archived ? 'Unarchive' : 'Archive'}</button>
      ${keepItem}
      <div class="pop-sep"></div>
      <button class="pop-item" data-action="move"><svg class="ico ico-sm"><use href="#i-folder"/></svg> Move to workspace…</button>
      ${piItem}
      <div class="pop-sep"></div>
      <button class="pop-item" data-action="detail"><svg class="ico ico-sm"><use href="#i-file"/></svg> Detail</button>
      <button class="pop-item" data-action="rename"><svg class="ico ico-sm"><use href="#i-pencil"/></svg> Rename</button>
      <button class="pop-item" data-action="share"><svg class="ico ico-sm"><use href="#i-users"/></svg> Share…</button>
      <div class="pop-sep"></div>
      <button class="pop-item pop-item-danger" data-action="delete"><svg class="ico ico-sm"><use href="#i-trash"/></svg> Delete</button>`;
    menu.classList.add('open');
    trigger.classList.add('open');
    requestAnimationFrame(() => window.__kryexAnchorPopover?.(trigger, menu, { align: 'right', preferBelow: true }));

    $$('.pop-item', menu).forEach(item => item.addEventListener('click', (e) => {
      e.stopPropagation();
      closeMenu();
      const action = item.dataset.action;
      if (action === 'detail') openDetail(convId);
      else if (action === 'rename') beginRename(convId);
      else if (action === 'share') window.__kryexOpenSessionShare?.(convId);
      else if (action === 'delete') beginDelete(convId);
      else if (action === 'pin') setFlag(convId, { pinned: !s.pinned });
      // Archiving something pinned also unpins it — otherwise it would sit in
      // Archived while still claiming a Pinned slot it can no longer fill.
      else if (action === 'archive') setFlag(convId, s.archived
        ? { archived: false }
        : { archived: true, ...(s.pinned ? { pinned: false } : {}) });
      else if (action === 'sandbox_keep') setFlag(convId, { sandbox_keep: !s.sandbox_keep });
      else if (action === 'move') beginMove(convId);
      else if (action === 'project_instructions') {
        // repo_path (the REAL, un-collapsed path), not group_repo_path
        // (sandbox paths collapse to '' there for sidebar grouping only —
        // see _save_conv_full's own comment) — this needs the actual
        // on-disk repo to open its real editor against.
        window.__kryexOpenSettings?.('memory');
        window.__kryexOpenProjectInstructionsFor?.(s.repo_path);
      }
    }));
  }
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#sess-menu') && !e.target.closest('.sess-item-kebab')) closeMenu();
  });

  /* ── Detail modal ──────────────────────────────────────────────────── */
  function openDetail(convId) {
    const s = sessions.find(x => x.id === convId);
    const scrim = $('#sess-detail-scrim');
    if (!s || !scrim) return;
    $('#sess-detail-title').textContent = s.title || 'Untitled';
    $('#sess-detail-rows').innerHTML = `
      <div class="ctx-row"><span>Created</span><span class="spacer"></span><span class="num">${esc(fullDateTime(s.timestamp))}</span></div>
      <div class="ctx-row"><span>Workspace</span><span class="spacer"></span><span class="num">${esc(repoName(s.repo_path))}</span></div>
      <div class="ctx-row"><span>Path</span><span class="spacer"></span><span class="num mono" style="font-size:10.5px;word-break:break-all">${esc(s.repo_path || '—')}</span></div>
      <div class="ctx-row"><span>Messages</span><span class="spacer"></span><span class="num">${s.message_count ?? '—'}</span></div>
      <div class="ctx-row"><span>Session ID</span><span class="spacer"></span><span class="num mono" style="font-size:10.5px">${esc(s.id)}</span></div>`;
    scrim.classList.add('open');
  }
  $('#sess-detail-close')?.addEventListener('click', () => $('#sess-detail-scrim')?.classList.remove('open'));
  $('#sess-detail-scrim')?.addEventListener('click', (e) => { if (e.target.id === 'sess-detail-scrim') e.currentTarget.classList.remove('open'); });

  /* ── Rename modal ─────────────────────────────────────────────────── */
  function beginRename(convId) {
    const s = sessions.find(x => x.id === convId);
    const scrim = $('#sess-rename-scrim');
    if (!s || !scrim) return;
    const input = $('#sess-rename-input');
    const msg = $('#sess-rename-msg');
    input.value = s.title || '';
    msg.textContent = '';
    msg.className = 'sp-edit-msg';
    scrim.classList.add('open');
    requestAnimationFrame(() => { input.focus(); input.select(); });

    const close = () => { scrim.classList.remove('open'); cleanup(); };
    const save = async () => {
      const val = input.value.trim();
      if (!val) { msg.textContent = 'Title can\'t be empty.'; msg.classList.add('err'); return; }
      if (val === s.title) { close(); return; }
      const r = await apiRename(convId, val);
      if (r?.ok === false) { msg.textContent = r.error || 'Rename failed.'; msg.classList.add('err'); return; }
      s.title = val;
      render();
      close();
    };
    const onKeydown = (e) => {
      if (e.key === 'Enter') { e.preventDefault(); save(); }
      else if (e.key === 'Escape') { e.preventDefault(); close(); }
    };
    const onScrimClick = (e) => { if (e.target === scrim) close(); };
    const saveBtn = $('#sess-rename-save'), cancelBtn = $('#sess-rename-cancel');
    function cleanup() {
      input.removeEventListener('keydown', onKeydown);
      scrim.removeEventListener('click', onScrimClick);
      saveBtn.removeEventListener('click', save);
      cancelBtn.removeEventListener('click', close);
    }
    input.addEventListener('keydown', onKeydown);
    scrim.addEventListener('click', onScrimClick);
    saveBtn.addEventListener('click', save);
    cancelBtn.addEventListener('click', close);
  }

  /* ── Delete modal ─────────────────────────────────────────────────── */
  function beginDelete(convId) {
    const s = sessions.find(x => x.id === convId);
    const scrim = $('#sess-delete-scrim');
    if (!s || !scrim) return;
    $('#sess-delete-desc').innerHTML = `<strong>“${esc(s.title || 'This session')}”</strong> will be permanently deleted. This can't be undone.`;
    scrim.classList.add('open');

    const close = () => { scrim.classList.remove('open'); cleanup(); };
    const confirmBtn = $('#sess-delete-confirm'), cancelBtn = $('#sess-delete-cancel');
    const doDelete = async () => {
      confirmBtn.disabled = true;
      const r = await apiDelete(convId);
      confirmBtn.disabled = false;
      if (r?.ok === false) { console.warn('[sessions] delete rejected —', r.error); close(); return; }
      sessions = sessions.filter(x => x.id !== convId);
      if (activeId === convId) activeId = sessions[0]?.id || null;
      render();
      close();
    };
    const onKeydown = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
    const onScrimClick = (e) => { if (e.target === scrim) close(); };
    function cleanup() {
      document.removeEventListener('keydown', onKeydown);
      scrim.removeEventListener('click', onScrimClick);
      confirmBtn.removeEventListener('click', doDelete);
      cancelBtn.removeEventListener('click', close);
    }
    document.addEventListener('keydown', onKeydown);
    scrim.addEventListener('click', onScrimClick);
    confirmBtn.addEventListener('click', doDelete);
    cancelBtn.addEventListener('click', close);
  }

  /* ── Move-to-workspace modal ──────────────────────────────────────────
     Any session, any target — a known workspace already in use by some
     OTHER session, "No workspace", or a brand-new folder via the native
     picker. Updates take effect in real time: the row's own fields update
     immediately (no reload/refetch needed for the sidebar to regroup it),
     and if this happens to be the CURRENTLY OPEN conversation, its own
     live repo lock (cv.repoRoot — see stream.js) updates too, so its very
     next message actually goes to the new location. */
  function beginMove(convId) {
    const s = sessions.find(x => x.id === convId);
    const scrim = $('#move-workspace-scrim');
    const listEl = $('#move-workspace-list');
    const confirmBtn = $('#move-workspace-confirm'), cancelBtn = $('#move-workspace-cancel');
    const createBtn = $('#move-workspace-create-btn');
    if (!s || !scrim || !listEl) return;

    $('#move-workspace-desc').textContent = `Choose where "${s.title || 'this session'}" should live.`;

    const currentPath = s.group_repo_path ?? s.repo_path ?? '';
    // Every DISTINCT workspace already in use, keyed by its real path
    // ('' = No workspace) — minus this session's own current one, since
    // moving "to itself" is meaningless. Derived from the sidebar's own
    // already-loaded data; no extra round trip just to list what's known.
    const known = new Map();
    known.set('', 'No workspace');
    for (const other of sessions) {
      const p = other.group_repo_path ?? other.repo_path ?? '';
      if (!known.has(p)) known.set(p, repoName(p));
    }
    known.delete(currentPath);

    let selectedPath = null;   // null until a radio is picked or one's created

    function renderList() {
      listEl.innerHTML = [...known.entries()].map(([path, label]) => `
        <label class="move-workspace-row">
          <input type="radio" name="move-workspace-choice" value="${esc(path)}" ${selectedPath === path ? 'checked' : ''}>
          <span class="move-workspace-row-name">${esc(label)}</span>
        </label>`).join('') || `<div class="sandbox-manage-empty">No other workspaces yet.</div>`;
      $$('input[type="radio"]', listEl).forEach(r => r.addEventListener('change', () => {
        selectedPath = r.value;
        confirmBtn.disabled = false;
      }));
    }
    renderList();
    confirmBtn.disabled = true;
    scrim.classList.add('open');

    const close = () => { scrim.classList.remove('open'); cleanup(); };
    const onCreate = async () => {
      if (!window.kryex?.workspace?.pick) return;   // host-only, same as every other real-folder picker in this app
      const picked = await window.kryex.workspace.pick().catch(() => null);
      if (!picked) return;
      // A picked path that's actually the internal sandbox default
      // (Cancel fell back to it, or the user genuinely navigated into it)
      // is equivalent to "No workspace" — normalize the same way the
      // workspace badge itself does (see workspace.js's own helper).
      const last = picked.replace(/\\/g, '/').split('/').filter(Boolean).pop() || '';
      const normalized = last.toLowerCase() === 'kryex_local_session' ? '' : picked;
      if (!known.has(normalized)) known.set(normalized, repoName(normalized));
      selectedPath = normalized;
      renderList();
      confirmBtn.disabled = false;
    };
    const doMove = async () => {
      if (selectedPath === null) return;
      confirmBtn.disabled = true;
      const r = await moveConvToWorkspace(convId, selectedPath);
      confirmBtn.disabled = false;
      if (r?.ok === false) { console.warn('[sessions] move rejected —', r.error); return; }
      close();
    };
    const onKeydown = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
    const onScrimClick = (e) => { if (e.target === scrim) close(); };
    function cleanup() {
      document.removeEventListener('keydown', onKeydown);
      scrim.removeEventListener('click', onScrimClick);
      confirmBtn.removeEventListener('click', doMove);
      cancelBtn.removeEventListener('click', close);
      createBtn.removeEventListener('click', onCreate);
    }
    document.addEventListener('keydown', onKeydown);
    scrim.addEventListener('click', onScrimClick);
    confirmBtn.addEventListener('click', doMove);
    cancelBtn.addEventListener('click', close);
    createBtn.addEventListener('click', onCreate);
  }

  /* ── Filter sessions… ──────────────────────────────────────────────────
     Was a fully unwired decorative input — nothing anywhere listened for
     it, so typing into it did nothing at all. */
  $('#session-filter')?.addEventListener('input', (e) => {
    filterQuery = e.target.value.trim().toLowerCase();
    render();
  });

  /* ── Boot ──────────────────────────────────────────────────────────── */
  if (HAS_HOST) window.addEventListener('kryex:backend-ready', refresh);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', refresh);
  else refresh();
})();
