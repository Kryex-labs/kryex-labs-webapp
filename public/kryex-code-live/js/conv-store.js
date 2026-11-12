/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Conversation store (multi-session state container).

   Owns one ConvState per open conversation. `Store.active()` returns a
   LIVE reference — never copied in or out of a slot — which is the whole
   design: nothing can leak stale fields from one conversation into
   another because there is never a moment where a conversation's state
   exists anywhere other than its own slot in `convs`.

   Pure state — no DOM knowledge beyond holding a detached `.stream-inner`
   element per conversation (stream.js owns everything that happens to
   that element; this file never touches its contents). No SSE/event
   knowledge either — stream.js is the only thing that mutates a
   ConvState's fields.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const convs = new Map();     // convId -> ConvState
  let activeId = null;
  let seq = 0;

  function newConvId() {
    // Client-generated, real from the moment of creation — there is never
    // an identity-less window where a fresh conversation has no id to
    // route events by (unlike the old null-until-first-SSE-event model).
    if (window.crypto?.randomUUID) return 'c' + window.crypto.randomUUID().replace(/-/g, '');
    return 'c' + Date.now().toString(36) + (++seq).toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function makeInner() {
    const el = document.createElement('div');
    el.className = 'stream-inner';
    return el;
  }

  // The one canonical shape — every ConvState is created here, in full,
  // never as a partial default later merged into an existing object. That
  // is what prevents fields from silently reading `undefined` and letting
  // an old value bleed through on hydrate.
  const DRAFT_LS_PREFIX = 'kryexDraft:';
  function loadDraftLS(convId) {
    try { return localStorage.getItem(DRAFT_LS_PREFIX + convId) || ''; } catch { return ''; }
  }

  // Same pattern as the draft text above, for staged-but-unsent attachments
  // (files/folders/images/pasted snippets — see attachments.js's own big
  // comment on why every one of those is already plain, JSON-safe data:
  // images are base64 dataUrls, files/folders are path strings, snippets
  // are plain text — nothing here is ever a live File/Blob reference that
  // couldn't survive a stringify). Real, reported gap this closes: a file
  // or image attached but never sent used to live ONLY in memory — closing
  // the app (not just switching sessions, which already worked) silently
  // discarded it, with zero warning, exactly the way draftText itself
  // would if this same localStorage mirror didn't already exist for it.
  // The write side lives in attachments.js, right at its own mutation call
  // sites (addItems/removeItem/clearFor) — this is only the load side,
  // consulted once, at the same moment loadDraftLS is.
  const ATTACH_LS_PREFIX = 'kryexAttachments:';
  function loadAttachmentsLS(convId) {
    try {
      const raw = localStorage.getItem(ATTACH_LS_PREFIX + convId);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch { return []; }
  }

  // Last-used permission mode is still a useful DEFAULT for a brand-new
  // conversation (matches what the user usually picks) — it just stops
  // being a single LIVE value every open conv reads from once a conv
  // exists, which is what let one session's Bypass leak into another's.
  function loadDefaultPermModeLS() {
    try { return localStorage.getItem('kryexPermMode') || 'manual'; } catch { return 'manual'; }
  }

  // Each chat's own mode survives a restart (reopened chats used to come
  // back in whatever mode was used last, anywhere). Small capped map.
  const PERM_MAP_KEY = 'kryexConvPermModes';
  const PERM_MAP_MAX = 500;
  function loadConvPermMode(convId) {
    try { return (JSON.parse(localStorage.getItem(PERM_MAP_KEY) || '{}') || {})[convId] || ''; }
    catch { return ''; }
  }
  function rememberPermMode(convId, mode) {
    if (!convId || !mode) return;
    try {
      const map = JSON.parse(localStorage.getItem(PERM_MAP_KEY) || '{}') || {};
      delete map[convId];
      map[convId] = mode;                       // re-insert = most recent last
      const keys = Object.keys(map);
      for (const k of keys.slice(0, Math.max(0, keys.length - PERM_MAP_MAX))) delete map[k];
      localStorage.setItem(PERM_MAP_KEY, JSON.stringify(map));
    } catch {}
  }

  function create(opts = {}) {
    const convId = opts.convId || newConvId();
    const cv = {
      convId,
      claimed:  !!opts.claimed,      // true once it's known to exist on disk
      hydrated: !!opts.hydrated,     // true once history has been loaded/replayed into `inner`
      title:    opts.title || 'New session',

      // Unsent composer text — per-conv so switching sessions never carries
      // one conv's half-typed prompt into another's input box, and
      // localStorage-backed (keyed by convId) so a draft survives closing
      // and reopening the app entirely, not just switching tabs.
      draftText: opts.draftText ?? loadDraftLS(convId),

      // The model this conv's turns are actually locked to (mirrors the
      // backend's own per-conversation lock — see _run_agent's "Per-session
      // model lock" — this is just the frontend's copy so the picker/chip
      // can display the RIGHT session's model on switch instead of
      // whatever was last clicked anywhere in the app). Empty until the
      // conv's first turn runs (or a reload hydrates it from disk), at
      // which point it never drifts on its own again.
      modelId: opts.modelId || '',

      // This conv's OWN repo/workspace, locked in the exact same way as
      // modelId just above (same reasoning, same lifecycle): empty until
      // the conv's first turn actually sends (at which point stream.js
      // locks it to whatever was used) or a reload hydrates it from the
      // backend's own persisted repo_path — from then on it never drifts
      // just because the global workspace badge changes elsewhere. This is
      // what makes "Move to workspace" (sessions.js's kebab menu) a real,
      // sticky per-conversation choice instead of something the next badge
      // switch would silently undo. A brand-new, never-sent conv stays
      // empty here and keeps following the global badge, unchanged from
      // the app's original behavior.
      repoRoot: opts.repoRoot || '',

      // Independent per-conv permission-mode selection (manual/auto/bypass/
      // etc.) — a session that was set to Bypass must never silently apply
      // that to a DIFFERENT session just because it's the one now visible.
      permissionMode: opts.permissionMode || loadConvPermMode(convId) || loadDefaultPermModeLS(),

      // This conv's own Browser-pane tabs — [{id, url, title}] — and which
      // one was active. browser.js owns mutating these (on open/close/
      // navigate/switch) and persisting them to disk via POST /code/browser/
      // tabs; this is just the per-conv slot so switching sessions swaps in
      // the RIGHT tab set instead of one global tab strip bleeding across
      // every open conversation. Empty until hydrated from disk (see
      // renderHistoricalConv) or the conv's own first tab is opened.
      browserTabs: opts.browserTabs || [],
      browserActiveTabId: opts.browserActiveTabId || null,

      sidebarCreated: !!opts.sidebarCreated,   // true once this conv has a row in the sidebar —
                                                // stays false until its first prompt is actually
                                                // sent, so "+ New session" never litters the list
                                                // with empty, never-used entries

      sessionId: null,
      running:   false,
      startedAt: 0,
      timerHandle: null,
      liveCell:  null,               // the in-flight assistant cell, or null when idle

      ctxUsed:   0,
      ctxWindow: opts.ctxWindow || 200000,
      ctxWindowSource: '',

      messageQueue: [],              // { task, displayText }
      queueExpanded: false,
      queueEditIdx: -1,

      // { task, display }. No longer set by a mid-turn Revise: that feedback
      // now rides with the denial itself (see sendApproval/_denial_result_text)
      // so the running turn absorbs it, instead of being replayed here as a
      // second turn. Kept as a no-op so finishTurn's drain stays defensive.
      pendingRevise: null,
      sessionApprovedTools: new Set(),

      // File-viewer state, per conversation. The pane's tabs/active file
      // belong to a session the same way browserTabs do — without this they
      // were module-level in fileviewer.js and every session shared one set.
      fvTabs: null,          // Map<path, {repoRoot, content}>
      fvTabOrder: null,      // string[] — tab strip order
      fvActivePath: '',      // which tab this conversation was last showing
      // Files currently reverted in this conversation (shared truth for the
      // change banner and the viewer's revert/re-apply action).
      revertedFiles: null,   // Set<path>

      // Map<absolutePath, { kind: 'file'|'dir', repoRoot }> — every path this
      // conv's agent has read/edited/written/listed so far, feeding the
      // file-viewer's "View all files" tree. Keyed by the path already
      // resolved to absolute (via the tool call's OWN repo_root at the time
      // it happened, not whatever repo is active later — a session can
      // span more than one repo across its turns) so reopening a file after
      // switching workspaces still resolves correctly. `kind` distinguishes
      // a genuine file (read_file/edit_file/write_file) from a directory
      // (list_files/directory_tree) — without this a directory the agent
      // merely listed rendered as a bogus clickable "file" leaf in the tree.
      filesTouched: new Map(),

      // Map<rawPath-as-emitted, unified diff string> — the most recent
      // edit_file/write_file diff for each path this session, keyed by
      // whatever path string the tool call itself used (raw, not resolved
      // to absolute — file_diff events don't carry repo_root to resolve
      // against, so the file-viewer matches against this with the same
      // forgiving suffix comparison it already uses elsewhere). Feeds the
      // "this file was edited — view changes" banner in the viewer. Only
      // the latest edit's diff is kept per path (not a cumulative diff
      // across every edit this session) — still answers "what did the
      // agent just change here" without needing the file's original
      // pre-session content, which nothing tracks.
      fileDiffs: new Map(),

      // Attachments staged for the NEXT prompt this conv sends — files,
      // folders, images and pasted snippets, in the order the user added
      // them (attachments.js owns the shape). Per-conv for the same reason
      // draftText is: a file attached while looking at session A must never
      // silently ride along on a prompt sent from session B. Also
      // localStorage-backed like draftText (see loadAttachmentsLS above),
      // so an unsent attachment survives closing and reopening the app
      // entirely, not just switching tabs.
      pendingAttachments: opts.pendingAttachments ?? loadAttachmentsLS(convId),

      // [{ id, text }] — passages the user selected in THIS conversation's
      // transcript and hit Reply on, staged to ride along with the next
      // prompt as quoted context ("I'm asking about THIS part"). Per-conv
      // for exactly the same reason pendingAttachments is: a quote picked
      // while reading session A must never ride along on session B's next
      // send. chat-actions.js owns the shape and the chip strip; stream.js
      // consumes and clears them in sendTask.
      pendingQuotes: [],

      status: 'idle',                // 'idle' | 'running' | 'attention' | 'done' | 'error'
      pendingQuotaStrip: null,       // { message, modelId } — shown next time this conv activates

      stickToBottom: true,
      scrollTop: 0,

      // A refresh from disk (an automatic background update was saved to
      // this conversation) that couldn't run yet because a turn was
      // streaming, the history was still building, or the person was
      // typing -- stream.js's scheduleDiskRefresh retries it once idle and
      // never re-renders a streaming conversation.
      _diskRefreshPending: false,
      _diskRefreshing: false,

      inner: makeInner(),
      lastTouched: Date.now(),
    };
    convs.set(convId, cv);
    return cv;
  }

  function get(convId) { return convs.get(convId) || null; }

  function active() {
    if (activeId && convs.has(activeId)) return convs.get(activeId);
    // Bootstraps one on first use so callers never have to null-check —
    // in practice stream.js always creates the boot conv itself first,
    // but this keeps the store correct standalone too.
    const cv = create({ title: 'New session' });
    activeId = cv.convId;
    return cv;
  }

  function setActive(convId) {
    if (!convs.has(convId)) return;
    activeId = convId;
    convs.get(convId).lastTouched = Date.now();
  }

  function all() { return [...convs.values()]; }

  function anyRunning() { return all().some(c => c.running); }

  // Droppable = not running, not the active conv, nothing queued, and the
  // gate isn't open waiting on the user. Never evict a conversation the
  // user would lose real state by evicting.
  function evictable() {
    return all().filter(c =>
      c.convId !== activeId &&
      !c.running &&
      c.status !== 'attention' &&
      c.messageQueue.length === 0);
  }

  function drop(convId) {
    const cv = convs.get(convId);
    if (!cv) return false;
    if (cv.running || convId === activeId || cv.status === 'attention' || cv.messageQueue.length) return false;
    convs.delete(convId);
    return true;
  }

  window.__kryexConvStore = { create, get, active, setActive, all, anyRunning, evictable, drop, rememberPermMode };
})();
