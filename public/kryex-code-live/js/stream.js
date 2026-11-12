/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Real agent streaming (P1), multi-session.

   Wires the composer to POST /code/chat (SSE, framed by the bridge as
   text_chunk/tool_call/tool_result/approval_required/todo_update/done/error
   events — contract verified against code_agent.py's _run_agent/handle_chat).

   Multiple conversations can be running at once — the ConvStore
   (conv-store.js) owns one ConvState per conversation, each with its own
   detached `.stream-inner` DOM tree. `A()` (Store.active()) is a LIVE
   reference to whichever one is currently shown in #stream; nothing is
   ever copied in or out of a conversation's state, so there is no path
   for one conversation's data to leak into another's.

   No-ops entirely outside Electron — the mocked conversation stays
   exactly as-is when this file is opened as a plain static page.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const HAS_HOST = typeof window.kryex !== 'undefined';
  if (!HAS_HOST) return;

  const $  = (s, r = document) => r.querySelector(s);
  const streamEl   = $('#stream');
  const textarea   = $('#composer-input');
  const sendBtn    = $('#send-btn');
  const queueChip  = $('#queue-chip');
  if (!streamEl || !textarea || !sendBtn) return;

  const log  = (m) => window.kryex.log('info', `[stream] ${m}`);
  const warn = (m) => window.kryex.log('warn', `[stream] ${m}`);

  // Tool names whose args carry a path worth remembering for the
  // file-viewer's "View all files" tree (conv-store.js's filesTouched Map).
  // Split by kind — a directory the agent merely listed must never render
  // as a bogus clickable "file" leaf in the tree.
  const FILE_TOOL_NAMES = new Set(['read_file', 'edit_file', 'write_file']);
  const DIR_TOOL_NAMES = new Set(['list_files', 'directory_tree']);

  // Mirrors the backend's _safe_path resolution rule (absolute paths pass
  // through as-is, relative ones join onto repo_root) so a path tracked
  // from a tool call can be reopened later using the SAME resolved location
  // regardless of what workspace happens to be active by then.
  function resolveAbsPath(repoRoot, p) {
    if (!p) return '';
    if (/^[A-Za-z]:[\\/]/.test(p) || p.startsWith('/') || p.startsWith('\\\\')) return p;
    if (!repoRoot) return p;
    const sep = repoRoot.includes('\\') ? '\\' : '/';
    return repoRoot.replace(/[\\/]+$/, '') + sep + p;
  }

  const Store = window.__kryexConvStore;
  // Marks the message that continues a conversation after an admin decided a held call (held_calls.py).
  const HELD_MARKER = '[[KRYEX_APPROVAL_UPDATE]]';
  const A = () => Store.active();

  /* ── Suggested next prompt — the composer's ghost placeholder ───────────
     What the PERSON would most likely type next, in their own voice. The
     backend makes it with its own small side call AFTER a turn ends (POST
     /code/next_prompt — see "Suggested next prompt" in code_agent.py), never
     inside the agent's answer, and validates it; an empty suggestion means
     "nothing good to offer" and shows nothing.
     Shown ONLY as the textarea's placeholder — never typed into the value —
     accepted with Tab while the box is empty and focused. Per-conversation
     (cv.followUp, like cv.draftText) so switching conversations always shows
     the right one, or none.
       • a request in flight is cancelled by typing, by a new turn, or by a
         newer request (cv._npSeq) — a late answer is dropped, never shown
       • typing something else, or Esc on the empty box, dismisses it
       • Tab fills it in; undoing that fill brings the placeholder back (it
         is only consumed by a real send, or dismissed as above)
       • side chats never use this (side-chat.js has its own composer), and
         background-started turns never reach this code */
  const DEFAULT_PLACEHOLDER = textarea.placeholder;
  const NEXT_PROMPT_MAX_CHARS = 160;

  function applyFollowUpPlaceholder(cv) {
    if (cv !== A()) return;   // only touch the box if this conv is the one actually on screen
    textarea.placeholder = (cv.followUp && !textarea.value) ? cv.followUp : DEFAULT_PLACEHOLDER;
  }
  function cancelNextPrompt(cv) {
    if (cv) cv._npSeq = (cv._npSeq || 0) + 1;
  }
  function dismissFollowUp(cv) {
    if (!cv) return;
    cancelNextPrompt(cv);
    cv.followUp = '';
    applyFollowUpPlaceholder(cv);
  }
  // Asks the backend for this conversation's suggestion. Fire-and-forget:
  // nothing awaits it, every failure is swallowed, and the turn that just
  // ended is never held up by it. `reason` is 'turn' (a turn just finished)
  // or 'reload' (a reopened conversation with an empty composer — the
  // backend answers from what it saved for that reply when it can).
  async function requestNextPrompt(cv, reason) {
    if (!cv?.convId || !window.__rpc || cv.running) return;
    const seq = cv._npSeq = (cv._npSeq || 0) + 1;
    try {
      const { body } = await window.__rpc('POST', '/code/next_prompt', { conv_id: cv.convId, reason: reason || 'turn' });
      if (cv._npSeq !== seq || cv.running) return;          // cancelled: typing, a new turn, or a newer request
      if (cv === A() && textarea.value) return;             // they already started typing
      const s = String(body?.suggestion || '').trim();
      if (!s || /[\r\n]/.test(s) || s.length > NEXT_PROMPT_MAX_CHARS) return;
      cv.followUp = s;
      applyFollowUpPlaceholder(cv);
    } catch { /* a suggestion is a nicety — never surface or retry */ }
  }
  // Re-syncs on EVERY change to the box's content (typing, deleting, undo,
  // redo, paste all fire a native 'input'). Typing cancels a pending request
  // and dismisses a shown suggestion — except the Tab fill itself (the value
  // IS the suggestion), so undoing that fill still brings it back.
  textarea.addEventListener('input', () => {
    const cv = A();
    if (cv && textarea.value) {
      cancelNextPrompt(cv);
      if (cv.followUp && textarea.value !== cv.followUp) cv.followUp = '';
    }
    applyFollowUpPlaceholder(cv);
  });

  /* ── Composer "structured content" live preview ────────────────────────
     Short, informational-only label (never a rewrite of the textarea) —
     runs the EXACT SAME splitUserContentBlocks the sent message uses (see
     that function and renderUserBubbleContent, defined further down but
     hoisted into this same scope), so what this says while typing is a
     preview of what Send will actually produce, never a second guess.
     Debounced: this only needs to feel roughly live, not fire on every
     single keystroke, and typing must stay responsive on a long paste. */
  const structureHint = $('#composer-structure-hint');
  const CHIP_LABELS = {
    sql: 'SQL', json: 'JSON', python: 'Python', javascript: 'JavaScript',
    typescript: 'TypeScript', csharp: 'C#', java: 'Java', go: 'Go', rust: 'Rust',
    yaml: 'YAML', bash: 'Shell', powershell: 'PowerShell', '': 'Code',
  };
  let structureHintTimer = null;
  function updateStructureHint() {
    if (!structureHint) return;
    const blocks = splitUserContentBlocks(textarea.value);
    const chips = [];
    let fieldCount = 0, pathCount = 0;
    for (const b of blocks) {
      if (b.type === 'code') chips.push(CHIP_LABELS[b.lang] ?? (b.lang || 'Code'));
      else if (b.type === 'fields') fieldCount += b.items.length;
      else if (b.type === 'path') pathCount++;
    }
    if (fieldCount) chips.push(`${fieldCount} structured field${fieldCount === 1 ? '' : 's'}`);
    if (pathCount) chips.push(`${pathCount} file path${pathCount === 1 ? '' : 's'}`);
    if (!chips.length) { structureHint.style.display = 'none'; structureHint.innerHTML = ''; return; }
    structureHint.innerHTML = 'Detected: ' + chips.map(c => `<span class="chip">${escapeHtml(c)}</span>`).join('');
    structureHint.style.display = '';
  }
  textarea.addEventListener('input', () => {
    clearTimeout(structureHintTimer);
    structureHintTimer = setTimeout(updateStructureHint, 150);
  });

  textarea.addEventListener('keydown', (e) => {
    const cv = A();
    // Esc on the empty box dismisses the suggestion. Nothing else is stopped:
    // other Esc handlers (popovers, palettes) still run as before.
    if (e.key === 'Escape' && !textarea.value && cv?.followUp) { dismissFollowUp(cv); return; }
    // Tab only accepts when the box is EMPTY — so the slash menu, @-mentions
    // and autocomplete (which all need typed text) keep their own Tab.
    if (e.key !== 'Tab' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || e.isComposing || textarea.value) return;
    if (!cv?.followUp) return;   // plain Tab still does its normal thing (focus the next control) when there's nothing to accept
    e.preventDefault();
    textarea.value = cv.followUp;
    // A real "input" event, so autosize + draft-save react exactly as they
    // do to typing. cv.followUp is NOT cleared: accepting isn't sending, and
    // undoing this fill (Ctrl+Z) has to bring the placeholder back.
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  });

  /* ── Context/token meter — was hardcoded mock markup before this ────────
     Driven by real `usage` events the backend emits after every LLM call
     (input_tokens + the model's actual effective_window). Always paints
     from the ACTIVE conversation — a background conv's usage events update
     its own ConvState but never touch this chip unless it's the one shown. */
  const fmtTokens = (n) => window.__kryexFmtTokens ? window.__kryexFmtTokens(n) : String(Math.round(Number(n) || 0));
  function renderCtxBar() {
    const chip = $('#ctx-chip');
    if (!chip) return;
    const cv = A();
    // ── Fill must not imply a ceiling we have not found ───────────────────
    // In EXPLORING, `ctxWindow` IS observed_max — the largest prompt that has
    // actually succeeded — which is the prompt we just sent. used/window is
    // therefore ~1.0 permanently, painting a full red bar that says "you are
    // out of room" when the truth is the opposite: the ceiling is unknown and
    // provably HIGHER than this. (Seen live at 255.7k/255.7k on Mistral, whose
    // real measured cliff was 269,631.)
    //
    // So only treat the fill as a genuine proportion when the ceiling is
    // actually known (charted / user override). While still discovering, cap it
    // well short of full — the bar then reads as "filling up, ceiling not yet
    // found" instead of "critical", and data-window-state lets CSS style it as
    // provisional.
    const _st = cv.ctxWindowState || 'uncharted';
    const rawPct = cv.ctxWindow ? Math.min(100, (cv.ctxUsed / cv.ctxWindow) * 100) : 0;
    const pct = (_st === 'charted') ? rawPct
              : (_st === 'exploring') ? Math.min(rawPct, 70)
              : Math.min(rawPct, 45);
    const bar = chip.querySelector('.meter i');
    const label = chip.querySelector('.num');
    if (bar) bar.style.width = `${pct}%`;

    // ── v2: never fabricate a denominator (design §6.1) ────────────────────
    // Kryex discovers a model's REAL context limit instead of trusting the
    // vendor's claim — on this machine Mistral advertised 32k and actually
    // served 269k. The bar must therefore say how much it actually KNOWS:
    //
    //   uncharted  "45k used · finding limit"   no denominator invented. Showing
    //                                           the static guess here is what
    //                                           produced the impossible "130k / 32k"
    //                                           (over 100%) reading before v2.
    //   exploring  "45k / 140k+"                proven to AT LEAST this much; the
    //                                           "+" is the honest part — it grows.
    //   charted    "45k / 257k"                 a real cliff was measured.
    //
    // Competitors show a confident fake number. This shows the truth including
    // its uncertainty, and the denominator visibly climbs as Kryex learns.
    if (label) {
      // FAIL HONEST: an unset state means the backend has not told us anything
      // yet (new session, model just switched, before the first `usage` event),
      // so we know NOTHING about this model's real capacity — treat that as
      // uncharted rather than falling through to the confident "X / Y" form.
      //
      // This defaulting is the actual fix for the reported "13.5k / 1000k" on a
      // freshly-reset Gemini: ctxWindow gets seeded from the vendor's static
      // claim by activeModelWindow(), and with no state attached the old `else`
      // branch rendered that claim as if Kryex had measured it.
      const st = cv.ctxWindowState || 'uncharted';
      // Same live numbers, restated as a short sentence for the hover
      // tooltip (data-tip, see components.css) — this chip had NO hover
      // affordance at all before (click-only), so hovering told you
      // nothing while you decided whether the full breakdown was worth
      // opening. Deliberately just a meaningful summary, not the whole
      // breakdown panel again in miniature — the click-through panel
      // already owns that detail.
      let tip;
      if (st === 'uncharted') {
        label.textContent = `${fmtTokens(cv.ctxUsed)} used · finding limit`;
        tip = `${fmtTokens(cv.ctxUsed)} used so far — this model's real limit hasn't been measured yet. Click for the full breakdown.`;
      } else if (st === 'exploring') {
        label.textContent = `${fmtTokens(cv.ctxUsed)} / ${fmtTokens(cv.ctxWindow)}+`;
        tip = `${fmtTokens(cv.ctxUsed)} of at least ${fmtTokens(cv.ctxWindow)} tokens used — the real ceiling is still being discovered. Click for the full breakdown.`;
      } else {
        const pct = cv.ctxWindow ? Math.round((cv.ctxUsed / cv.ctxWindow) * 100) : 0;
        label.textContent = `${fmtTokens(cv.ctxUsed)} / ${fmtTokens(cv.ctxWindow)}`;
        tip = `${fmtTokens(cv.ctxUsed)} of ${fmtTokens(cv.ctxWindow)} tokens used (${pct}%). Click for the full breakdown.`;
      }
      chip.setAttribute('data-tip', tip);
      chip.setAttribute('data-tip-js', '1');
      chip.dataset.windowState = st;
    }
    // Color the fill by how full it is (green → accent → amber → red),
    // owned by chat-actions.js so the same levels apply everywhere.
    window.__kryexApplyCtxLevel?.(pct);

    // Publish the live numbers so the breakdown popover can render even
    // before /code/memory/state returns (or in prototype mode with no host).
    window.__kryexCtx = { used: cv.ctxUsed, window: cv.ctxWindow,
                          windowSource: cv.ctxWindowSource || '',
                          windowState: cv.ctxWindowState || '',
                          windowAuthoritative: !!cv.ctxWindowAuthoritative };
    // Tell an open breakdown popover to repaint with the same numbers, so the
    // bar and the popover can never show two different realities.
    window.__kryexCtxChanged?.();
  }
  function activeModelWindow() {
    const modelId = $('#model-chip')?.dataset.modelId;
    const model = (window.__kryexModels || []).find(m => m.id === modelId);
    return model?.context_window || model?.context_window_static || 200000;
  }
  window.__kryexUpdateCtxWindow = () => {
    const cv = A();
    cv.ctxWindow = activeModelWindow();
    // Switching models invalidates what we knew: the previous model's
    // discovery state says nothing about the new one. Clearing it makes
    // renderCtxBar fall back to the honest "finding limit" form until the
    // backend reports the NEW model's real state on the next turn. Leaving it
    // stale would render a charted model's confident denominator over a model
    // we have never measured.
    cv.ctxWindowState = '';
    cv.ctxWindowAuthoritative = false;
    renderCtxBar();
  };

  /* v2 — let non-streaming callers (chat-actions.js's /code/memory/state
     refresh, which runs on session load and reopen) push the discovery state
     into the bar. Without this the honest denominator would only appear after
     the first streaming `usage` event, so reopening an old session would show
     a stale or fabricated limit until the user sent something. */
  window.__kryexApplyWindowState = (state, window_, authoritative) => {
    const cv = A();
    if (state) cv.ctxWindowState = state;
    if (window_) cv.ctxWindow = window_;
    cv.ctxWindowAuthoritative = !!authoritative;
    renderCtxBar();
  };

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  /* ── Tool metadata: icon + human summary (mirrors code_tab.js's _toolIcon /
     _toolSummary, ported to our own icon sprite) ─────────────────────────── */
  const TOOL_ICON = {
    read_file: 'i-file', edit_file: 'i-pencil', write_file: 'i-file',
    run_command: 'i-terminal', search_code: 'i-search', list_files: 'i-list',
    directory_tree: 'i-layers', manage_todo: 'i-list', update_working_notes: 'i-agent-memory', show_changes: 'i-git-branch',
    read_background_output: 'i-terminal', list_background_jobs: 'i-activity',
    stop_background: 'i-stop', ask_questions: 'i-help',
    wait_for_background: 'i-activity',
  };
  function toolIcon(name) { return TOOL_ICON[name] || 'i-box'; }

  // Short verb labels for the group head's live single-line status — "-ing"
  // while the call is in flight, past-tense once it resolves. Matches the
  // target text toolSummary() already derives (path/pattern/command).
  const TOOL_VERB = {
    read_file:    { ing: 'Reading',   done: 'Read' },
    edit_file:    { ing: 'Editing',   done: 'Edited' },
    write_file:   { ing: 'Writing',   done: 'Wrote' },
    run_command:  { ing: 'Running',   done: 'Ran' },
    search_code:  { ing: 'Searching', done: 'Searched' },
    list_files:      { ing: 'Listing', done: 'Listed' },
    directory_tree:  { ing: 'Listing', done: 'Listed' },
    manage_todo:            { ing: 'Updating plan', done: 'Updated plan' },
    update_working_notes:   { ing: 'Updating working notes', done: 'Updated working notes' },
    show_changes:           { ing: 'Opening the changes', done: 'Opened the changes for review' },
    read_background_output: { ing: 'Reading output', done: 'Read output' },
    list_background_jobs:   { ing: 'Listing jobs',   done: 'Listed jobs' },
    stop_background:        { ing: 'Stopping',       done: 'Stopped' },
    wait_for_background:    { ing: 'Waiting for background job', done: 'Waited for background job' },
    ask_questions:           { ing: 'Asking', done: 'Asked' },
    delegate_task:           { ing: 'Waiting on sub-agent', done: 'Sub-agent reported back' },
    // Governed/MCP tools — real gap this closes: these fell through to the
    // generic "Using X"/"Used X" fallback, the exact unpolished look the
    // approval card's own raw-JSON dump had before it was fixed.
    query_database:              { ing: 'Querying database',        done: 'Queried database' },
    list_governed_connections:   { ing: 'Listing connections',      done: 'Listed connections' },
    request_database_access:     { ing: 'Requesting database access',    done: 'Requested database access' },
    request_browser_access:      { ing: 'Requesting browser access',     done: 'Requested browser access' },
    call_mcp_tool:               { ing: 'Using connector',               done: 'Used connector' },
    request_mcp_access:          { ing: 'Requesting connector access',   done: 'Requested connector access' },
    request_web_research_access: { ing: 'Requesting web access',        done: 'Requested web access' },
    // "Searched the web" (Claude Code parity) — the head-line target
    // (query, see shortTarget below) sits right after this, so the row
    // reads "Searched the web <query>" collapsed, matching the reference
    // design's own header exactly with no extra markup needed.
    web_research:                { ing: 'Searching the web',        done: 'Searched the web' },
    // Synthetic — not a real model-invoked tool. Emitted by handle_chat
    // (code_agent.py) right at turn start, one per attached PDF/DOCX/XLSX/
    // PPTX that went through Settings → Capabilities' "Document text
    // extraction" — makes that step something the user can SEE happened
    // (this tool-group card) rather than just text that silently appeared
    // in the prompt. See doc_extract.py.
    read_document:           { ing: 'Reading via MarkItDown', done: 'Read via MarkItDown' },
    // Settings → Capabilities' "Document text extraction" toggled OFF —
    // sends the raw file straight to a provider with real native document
    // support (Anthropic PDFs today; see doc_extract.py's
    // _NATIVE_DOCUMENT_PROVIDERS). For any other provider/format this
    // still fires, but as a rejection (tool_result.is_error) with the
    // honest reason — no chat API anywhere else accepts a raw document.
    attach_document_native:  { ing: 'Sending directly', done: 'Sent directly' },
  };

  // Short display target — file BASENAME for path tools (the full path
  // lives one level deeper, in the row's Input detail), command/pattern
  // text for the rest. This is what keeps both the group line and the
  // rows reading like "Edited userModel.js", never a full D:\... path.
  function baseName(p) {
    const s = String(p || '').replace(/\\/g, '/');
    const parts = s.split('/').filter(Boolean);
    return parts[parts.length - 1] || s;
  }
  function shortTarget(name, args) {
    if (!args) return '';
    if (name === 'read_file' || name === 'edit_file' || name === 'write_file') return baseName(args.path);
    // Real gap this closes: run_command's own tool schema already asks the
    // model for a human-readable `reason` ("REQUIRES user approval —
    // always provide a clear reason" — code_agent.py's TOOL_DEFS) and the
    // model already supplies one on every call, but this row never showed
    // it — the raw command was doing double duty as both the row's own
    // title AND its detail, exactly unlike this very environment's own
    // Bash tool (description as the heading, the real command nested
    // below it, one click away). Falls back to the command text itself
    // only when no reason was actually given (legacy/edge case).
    if (name === 'run_command')    return (args.reason || args.command || '').slice(0, 80);
    if (name === 'search_code')    return args.pattern || '';
    if (name === 'wait_for_background') return args.job_id || '';
    if (name === 'list_files' || name === 'directory_tree') return baseName(args.path || '') || '.';
    if (name === 'delegate_task') return (args.role ? `${args.role}: ` : '') + (args.task || '').slice(0, 60);
    if (name === 'read_document' || name === 'attach_document_native') return baseName(args.path);
    if (name === 'query_database' || name === 'request_database_access'
        || name === 'request_browser_access' || name === 'request_web_research_access'
        || name === 'request_mcp_access')
      return args.connection || '';
    if (name === 'call_mcp_tool') return [args.connection, args.tool].filter(Boolean).join(' · ');
    if (name === 'list_governed_connections') return args.search || '';
    if (name === 'web_research') return (args.query || '').slice(0, 60);
    return '';
  }

  // Counts +/- lines in a unified diff, skipping the "+++"/"---" file
  // header lines so they don't get mistaken for added/removed content lines.
  function diffStats(diff) {
    if (!diff) return null;
    let add = 0, del = 0;
    for (const line of diff.split('\n')) {
      if (line.startsWith('+++') || line.startsWith('---')) continue;
      else if (line.startsWith('+')) add++;
      else if (line.startsWith('-')) del++;
    }
    return { add, del };
  }

  // The group head's ONE line of status while multiple tool calls stream
  // through it — overwritten on every call/result, which is what gives the
  // "Reading X → Read X → Editing Y → Edited Y +12 -4" live-cycling feel
  // instead of a static "Working…" placeholder. Returns escaped HTML so
  // the +added/-removed counts can carry their green/red diff colors.
  function toolVerbSummary(phase, name, args, extra) {
    const v = TOOL_VERB[name] || { ing: `Using ${name}`, done: `Used ${name}` };
    const target = shortTarget(name, args);
    let html = escapeHtml((phase === 'ing' ? v.ing : v.done) + (target ? ` ${target}` : ''));
    if (phase === 'done') {
      const d = extra?.diff ? diffStats(extra.diff) : null;
      if (d && (d.add || d.del)) html += ` <span class="tg-add num">+${d.add}</span> <span class="tg-del num">-${d.del}</span>`;
      if (extra?.isError) html += ' <span class="tg-fail">(failed)</span>';
    }
    return html;
  }

  // What the group line settles to once the whole block is finished —
  // "Edited 2 files +10 -4, read 3 files, ran 1 command" — aggregate
  // metadata for everything that happened inside, Claude-style, instead
  // of only the last individual action.
  //
  // Real user feedback (with a screenshot): an earlier version of this
  // turned the WHOLE aggregate line red the instant ANY call inside the
  // group failed — so "Edited 1 file, read 1 file" showed both halves red
  // even when only the edit failed and the read genuinely succeeded. That
  // reads as "the read failed too", which is false. Fix: track failure
  // PER CATEGORY (st.catFailed) and wrap only the failed category's own
  // phrase in a red span — a category with zero failures stays in the
  // normal color, exactly matching what opening the group and looking at
  // the individual rows already shows (only the failed row is red there).
  function aggregateHtml(st) {
    if (!st) return '';
    const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
    const cf = st.catFailed || {};
    const wrap = (cat, text) => cf[cat] ? `<span class="tg-fail-inline">${text}</span>` : text;
    // catOrder (maintained in RECENCY order by resolveToolResult's own
    // stats block — see its own comment) is read in REVERSE here, so the
    // category touched most recently renders FIRST — "read, edit, run"
    // settles to "Ran…, edited…, read…", not the call order itself. Falls
    // back to a fixed order for st.catOrder-less data (older in-flight
    // groups from before this feature existed; harmless, just a reasonable
    // default, never a crash).
    const catText = {
      edited: () => {
        if (!st.edited.size) return null;
        let p = `edited ${plural(st.edited.size, 'file')}`;
        if (st.add || st.del) p += ` <span class="tg-add num">+${st.add}</span> <span class="tg-del num">-${st.del}</span>`;
        return p;
      },
      read:     () => st.read.size ? `read ${plural(st.read.size, 'file')}` : null,
      ran:      () => st.ran ? `ran ${plural(st.ran, 'command')}` : null,
      searched: () => st.searched ? `searched ${st.searched === 1 ? 'once' : `${st.searched} times`}` : null,
      other:    () => st.other ? `used ${plural(st.other, 'tool')}` : null,
    };
    const order = (st.catOrder && st.catOrder.length)
      ? [...st.catOrder].reverse()
      : ['edited', 'read', 'ran', 'searched', 'other'];
    const parts = [];
    for (const cat of order) {
      const text = catText[cat]?.();
      if (text) parts.push(wrap(cat, text));
    }
    if (!parts.length) return '';
    // Capitalize the first VISIBLE letter, not blindly charAt(0) — the
    // first part may now start with a `<span ...>` tag if it failed, and
    // uppercasing '<' would silently do nothing while corrupting nothing
    // visible... except the letter that SHOULD have been capitalized
    // never gets touched. Replace the first letter found anywhere in the
    // joined string instead, tag-agnostic.
    const joined = parts.join(', ');
    return joined.replace(/[a-z]/, (c) => c.toUpperCase());
  }

  function toolSummary(name, args) {
    if (!args) return '';
    if (name === 'read_file' || name === 'edit_file' || name === 'write_file') return args.path || '';
    if (name === 'list_files')     return (args.path || '.') + (args.pattern ? ' ' + args.pattern : '');
    if (name === 'search_code')    return args.pattern || '';
    if (name === 'directory_tree') return args.path || '.';
    if (name === 'run_command')    return (args.command || '').slice(0, 80);
    return '';
  }

  /* ── Legacy nudge detection ─────────────────────────────────────────────
     Nudges written BEFORE code_agent.py started tagging them with `_nudge`
     are already sitting in saved sessions with nothing to distinguish them
     from typed input, so the flag alone can't clean up existing history —
     hence matching the five known texts. Matched against the FULL exact
     wording (including the dynamic bits, via \d+ / backticked tool names)
     rather than a loose prefix, so an ordinary message that merely starts
     with "You edited a file…" is never mistaken for one and silently
     hidden. New nudges rely on the flag, not this list. */
  const LEGACY_NUDGE_RES = [
    /^You've called `[^`]+` with identical arguments \d+ times in a row\. The same approach isn't working\./,
    /^You changed what's on the Browser pane's page but haven't called browser_read_page since/,
    /^You edited a file after using the Browser pane, but haven't re-checked the live page since/,
    /^Reminder: you created a task plan with `manage_todo` earlier and have made \d+ tool calls since/,
    /^You just said you can't browse the internet \/ search \/ play media, but you DO have real, working browser tools/,
  ];
  function isLegacyNudgeText(blocks) {
    const text = blocks.filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
    if (!text) return false;
    return LEGACY_NUDGE_RES.some(re => re.test(text));
  }

  // Conservative path sniff — false negatives just render as plain text,
  // false positives would try to open something that isn't a file.
  function isPathLike(s) {
    if (!s) return false;
    return /^[A-Za-z]:[\\/]/.test(s) || /^\\\\/.test(s) || /^\//.test(s) || /\.[A-Za-z0-9]{1,8}$/.test(s);
  }

  // A file reference the model wrote INLINE in prose — `stream.js:1721`,
  // `components.css`, a relative path with no leading slash at all — as
  // distinct from a code identifier (`wrapWordsForReveal()`, has parens) or
  // a property list (`opacity/filter/transform`, no file extension). Must
  // match the WHOLE trimmed span: no spaces, no operators, just a path
  // shape with an optional trailing :line, since that's the one shape a
  // bare code span can unambiguously mean "this is a file" and nothing
  // else — a loose substring sniff here would just as happily fire on
  // `x.toFixed(2)` or `1.5`.
  // The extension itself must START with a letter — otherwise a plain
  // number written in backticks for emphasis (`1.5`, `2.0`) matches too:
  // ".5" satisfies "a dot followed by 1-8 alnum chars" just as well as
  // ".js" does, and a real file extension is never purely digits.
  const FILE_REF_RE = /^[\w.\\/-]+\.[A-Za-z][A-Za-z0-9]{0,7}(:\d+)?$/;
  function isFileRef(s) { return !!s && FILE_REF_RE.test(s); }
  // Same markup shape as linkifyPaths' own wrap() below, factored out so
  // both the inline-code and markdown-link paths (inlineMd) produce
  // IDENTICAL anchors — one click handler ([data-open-path] below), one
  // behaviour, regardless of which markdown shape the model used to
  // mention the file. Both callers pass text that's ALREADY been through
  // escapeHtml once (inlineMd escapes its whole input up front) — escaping
  // again here would double-encode any &/</> the path or label happens to
  // contain, corrupting what data-open-path actually reads back as on
  // click.
  function pathLinkHtml(disp, label, repoRoot) {
    const rr = repoRoot ? ` data-repo-root="${escapeHtml(repoRoot)}"` : '';
    return `<a href="#" class="t-path-link" data-open-path="${disp}"${rr} title="Open file">${label || disp}</a>`;
  }

  // A BARE filename the model just names (`chat_memory.py`, no folder) has
  // no repo context of its own to resolve against — window.__kryexWorkspacePath
  // is one fallback (openPath), but it's only ever the CURRENT project root,
  // and plenty of real files the agent already touched this conversation
  // aren't found by joining a bare name onto it (subfolders, or the file
  // living under a different root entirely). cv.filesTouched already holds
  // the REAL absolute path + real repo_root for every file a tool call in
  // THIS conversation actually read or wrote — searching it by basename
  // turns "chat_memory.py" into the exact path the agent itself just used,
  // which is far more reliable than reconstructing one from a bare name.
  // Falls back to the bare text unresolved (openPath's own fallback still
  // applies) when nothing in this conversation matches — a file mentioned
  // that the agent never actually touched (e.g. one it only described,
  // like an app-data file) has no real path here to recover at all.
  // Returns a path that's ALREADY safe to drop straight into an HTML
  // attribute either way: spanText (the unresolved fallback) arrives here
  // already escaped by inlineMd's caller, same as everywhere else in that
  // pipeline; a resolved match comes from cv.filesTouched's RAW, never-
  // escaped absolute path and gets escaped right here, at the one point
  // that raw value enters this otherwise-all-pre-escaped flow.
  function resolveFileRef(cv, spanText) {
    let name = spanText, line = '';
    const m = spanText.match(/^(.+?):(\d+)$/);
    if (m && !/^[A-Za-z]:$/.test(m[1])) { name = m[1]; line = m[2]; }
    if (cv?.filesTouched && !/[\\/]/.test(name)) {
      for (const [abs, info] of cv.filesTouched) {
        if (baseName(abs).toLowerCase() === name.toLowerCase()) {
          const disp = escapeHtml(line ? `${abs}:${line}` : abs);
          return { path: disp, repoRoot: info.repoRoot || '' };
        }
      }
    }
    return { path: spanText, repoRoot: '' };
  }

  // Linkify file paths inside pre-rendered text (tool output, stack traces)
  // so the user can click straight through to the file — same two-pass
  // Windows/POSIX regex the extension uses, wired to our own open-path bridge.
  function linkifyPaths(html) {
    if (!html) return html;
    const winRe   = /(^|[\s(["'`>])([A-Za-z]:[\\/][^\s<>"'`]+?\.[A-Za-z0-9]{1,8})(:(\d+))?(?=[\s.,;:!?)\]"'`<]|$)/g;
    const posixRe = /(^|[\s(["'`>])(\/[A-Za-z][^\s<>"'`]*?\.[A-Za-z0-9]{1,8})(:(\d+))?(?=[\s.,;:!?)\]"'`<]|$)/g;
    const wrap = (prefix, path, line) => {
      const disp = path + (line ? ':' + line : '');
      return `${prefix}<a href="#" class="t-path-link" data-open-path="${escapeHtml(disp)}" title="Open file">${escapeHtml(disp)}</a>`;
    };
    return html
      .replace(winRe,   (_m, prefix, path, _s, line) => wrap(prefix, path, line))
      .replace(posixRe, (_m, prefix, path, _s, line) => wrap(prefix, path, line));
  }

  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-open-path]');
    if (!a) return;
    e.preventDefault();
    openPath(a.dataset.openPath, a.dataset.repoRoot);
  });
  function openPath(pathSpec, repoRoot) {
    if (!pathSpec) return;
    let line = '';
    const m = pathSpec.match(/^(.+?):(\d+)$/);
    if (m && !/^[A-Za-z]:$/.test(m[1])) { pathSpec = m[1]; line = m[2]; }
    // A bare filename the model just NAMES in prose (`last_review.json`),
    // as opposed to a path from a real tool call, never carries its own
    // repo_root — without one, a relative name has nothing to resolve
    // against and the viewer reports "File not found" even when the file
    // is real. Same fallback already used elsewhere in this file for the
    // identical gap (see the repo_path line near buildPayload).
    repoRoot = repoRoot || window.__kryexWorkspacePath || '';
    // Opens the in-app file-viewer panel now, not the OS's default handler —
    // "Show in Explorer" / "Open in VS Code" etc. moved to a menu INSIDE
    // that panel (fileviewer.js), reached deliberately rather than being
    // the only thing a path click could ever do. repoRoot (from the tool
    // row's data-repo-root, when the click came from a structured tool
    // call rather than a free-text linkified path) lets the panel resolve
    // a relative path against the repo it actually belonged to.
    window.__kryexOpenFileViewer?.(pathSpec, line, repoRoot);
  }

  /* ── Diff renderer — line-by-line, real hunk-header line numbers when
     present, relative numbering from 1 otherwise (port of _renderDiff). ── */
  // `path` is optional and purely cosmetic: when given, each line's content is
  // syntax-highlighted for that file's language. Without it the diff renders
  // exactly as before (plain escaped text), so every existing caller is
  // unaffected. Highlighting is what makes a diff readable at a glance —
  // uncolored code in a review surface is the main reason the old one felt
  // flat next to a real editor.
  function renderDiff(diff, path, opts) {
    if (!diff) return '';
    const lang = path && window.__kryexDetectLangByExt ? window.__kryexDetectLangByExt(path) : null;
    const paint = (text) => {
      if (!lang || !window.__kryexHighlightCode) return escapeHtml(text);
      try {
        // Returns {html, plain} — NOT a string. Interpolating the object
        // directly rendered "[object Object]" on every single diff line.
        const r = window.__kryexHighlightCode(text, lang);
        if (typeof r === 'string') return r;
        return typeof r?.html === 'string' ? r.html : escapeHtml(text);
      } catch { return escapeHtml(text); }   // never let a highlighter bug hide a diff
    };
    const lines = diff.split('\n');
    const st = { oldN: 1, newN: 1 };
    // A huge diff (a big write_file) used to put every line — highlighted —
    // into the chat at once. Show the first DIFF_RENDER_CAP lines; the rest
    // render on "Show N more lines", from exactly where these left off.
    // (An approval card passes {full: true}: what you're asked to approve is always shown whole.)
    const capAt = !opts?.full && lines.length > DIFF_RENDER_CAP + 80 ? DIFF_RENDER_CAP : lines.length;
    let rows = diffRowsHtml(lines, 0, capAt, st, paint);
    if (capAt < lines.length) {
      const id = String(++_diffRestSeq);
      _diffRest.set(id, { lines, from: capAt, st: { ...st }, path });
      if (_diffRest.size > 300) _diffRest.delete(_diffRest.keys().next().value);
      rows += `<button type="button" class="tdiff-more" data-tdiff-more="${id}">Show ${lines.length - capAt} more lines</button>`;
    }
    return `<div class="tdiff">${rows}</div>`;
  }

  const DIFF_RENDER_CAP = 400;
  const _diffRest = new Map();
  let _diffRestSeq = 0;
  function diffPainter(path) {
    const lang = path && window.__kryexDetectLangByExt ? window.__kryexDetectLangByExt(path) : null;
    return (text) => {
      if (!lang || !window.__kryexHighlightCode) return escapeHtml(text);
      try {
        const r = window.__kryexHighlightCode(text, lang);
        if (typeof r === 'string') return r;
        return typeof r?.html === 'string' ? r.html : escapeHtml(text);
      } catch { return escapeHtml(text); }
    };
  }
  document.addEventListener('click', (e) => {
    const btn = e.target.closest?.('[data-tdiff-more]');
    if (!btn) return;
    e.preventDefault(); e.stopPropagation();
    const rest = _diffRest.get(btn.dataset.tdiffMore);
    if (!rest) { btn.textContent = 'Open the file to see the rest'; btn.disabled = true; return; }
    _diffRest.delete(btn.dataset.tdiffMore);
    btn.insertAdjacentHTML('beforebegin', diffRowsHtml(rest.lines, rest.from, rest.lines.length, rest.st, diffPainter(rest.path)));
    btn.remove();
  });

  function diffRowsHtml(lines, from, to, st, paint) {
    const hunkRx = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/;
    let oldN = st.oldN, newN = st.newN;
    let rows = '';
    for (let li = from; li < to; li++) {
      const line = lines[li];
      let cls = 'ctx', oldDisp = '', newDisp = '', content = line;
      if (line.startsWith('+++') || line.startsWith('---')) {
        cls = 'file';
      } else if (line.startsWith('@@')) {
        cls = 'hunk';
        const m = hunkRx.exec(line);
        if (m) { oldN = parseInt(m[1], 10); newN = parseInt(m[2], 10); }
      } else if (line.startsWith('+')) {
        cls = 'add'; newDisp = newN++; content = line.slice(1);
      } else if (line.startsWith('-')) {
        cls = 'del'; oldDisp = oldN++; content = line.slice(1);
      } else if (line.length === 0 || line.startsWith(' ')) {
        oldDisp = oldN++; newDisp = newN++;
        content = line.startsWith(' ') ? line.slice(1) : line;
      }
      // Hunk headers stay literal — they're diff metadata, not source code.
      rows += `<div class="tdiff-line ${cls}">
        <span class="tdiff-num tdiff-num-old">${oldDisp}</span>
        <span class="tdiff-num tdiff-num-new">${newDisp}</span>
        <span class="tdiff-sign">${cls === 'add' ? '+' : cls === 'del' ? '-' : ''}</span>
        <span class="tdiff-content">${cls === 'hunk' || cls === 'file' ? escapeHtml(content) : paint(content)}</span>
      </div>`;
    }
    st.oldN = oldN; st.newN = newN;
    return rows;
  }

  /* ── read_file's OWN result view — Claude Code parity request. Real gap:
     read_file used to fall into the exact same generic "OUTPUT" .trow-pre
     text block every other tool's plain result gets — no line numbers, no
     syntax colour, no copy-the-path affordance, and "Output" dominating
     the card when the FILE is really the primary object. Line rendering
     mirrors renderDiff's own paint()-per-line approach immediately above
     (same highlighter, same "no lang / highlighter missing -> plain
     escaped text" fallback) rather than a second implementation. */
  // _exec_read_file (code_agent.py) ALWAYS embeds its own real-line-number
  // gutter in the result text — "  530 | actual code" — specifically so a
  // ranged read can go straight into edit_file without the model
  // re-deriving where in the file it is (see that function's own
  // docstring). Real, live bug this fixes: the code view was ALSO
  // generating its own gutter numbered from 1, producing a double gutter
  // ("1 │ 530 | code"). This parses the backend's own header + per-line
  // prefix instead of re-numbering — one gutter, the REAL file line
  // numbers, exactly matching what edit_file's old_string would expect if
  // copied straight out of here.
  //
  // Header is one of:
  //   "[<path> — N lines]"                                  (whole file)
  //   "[<path> — showing lines X-Y of Z total]"              (ranged read)
  // optionally followed by a "[...truncated — ...]" note this app's own
  // full_len-driven footer already conveys — stripped here rather than
  // shown twice.
  const _READ_HEADER_RX = /^\[.+? — (?:(\d+) lines|showing lines (\d+)-(\d+) of (\d+) total)\]\n?\n?([\s\S]*)$/;
  const _READ_GUTTER_RX = /^\s*(\d+)\s*\|\s?(.*)$/;
  function parseReadFileResult(resultText) {
    const text = String(resultText || '');
    const m = _READ_HEADER_RX.exec(text);
    let body = text, rangeStart = null, rangeEnd = null, totalLines = null;
    if (m) {
      body = m[5] || '';
      if (m[1] !== undefined) totalLines = parseInt(m[1], 10);
      else { rangeStart = parseInt(m[2], 10); rangeEnd = parseInt(m[3], 10); totalLines = parseInt(m[4], 10); }
    }
    body = body.replace(/\n*\[\.\.\.truncated[^\]]*\]\s*$/, '');
    const rawLines = body.split('\n');
    if (rawLines.length > 1 && rawLines[rawLines.length - 1] === '') rawLines.pop();
    const lines = rawLines.map(line => {
      const gm = _READ_GUTTER_RX.exec(line);
      return gm ? { num: parseInt(gm[1], 10), content: gm[2] } : { num: null, content: line };
    });
    return { lines, rangeStart, rangeEnd, totalLines };
  }

  /* ── read_file's OWN result view — Claude Code parity request. Real gap:
     read_file used to fall into the exact same generic "OUTPUT" .trow-pre
     text block every other tool's plain result gets — no line numbers, no
     syntax colour, no copy-the-path affordance, and "Output" dominating
     the card when the FILE is really the primary object. Line rendering
     mirrors renderDiff's own paint()-per-line approach immediately above
     (same highlighter, same "no lang / highlighter missing -> plain
     escaped text" fallback) rather than a second implementation. Takes
     ALREADY-PARSED {num, content} rows (see parseReadFileResult above) —
     the real file line numbers, never renumbered from 1. */
  function renderCodeLines(parsedLines, path) {
    const lang = path && window.__kryexDetectLangByExt ? window.__kryexDetectLangByExt(path) : null;
    const paint = (t) => {
      if (!lang || !window.__kryexHighlightCode) return escapeHtml(t);
      try {
        const r = window.__kryexHighlightCode(t, lang);
        if (typeof r === 'string') return r;
        return typeof r?.html === 'string' ? r.html : escapeHtml(t);
      } catch { return escapeHtml(t); }   // never let a highlighter bug hide the file's content
    };
    let rows = '';
    for (const { num, content } of parsedLines) {
      rows += `<div class="tcode-line"><span class="tcode-num">${num != null ? num : ''}</span><span class="tcode-content">${paint(content)}</span></div>`;
    }
    return `<div class="tcode">${rows}</div>`;
  }

  // Path row (with its own copy button — the real, explicitly reported
  // gap: "kryex read doesn't have a copy button") + the code view above,
  // as ONE cohesive block — not a separate "Input" section followed by a
  // separate "Output" section, matching the reference's own "the file is
  // the primary object" hierarchy. isError keeps the plain error-text
  // path (a "file not found" message isn't source code — a code view
  // makes no sense for it). `parsed` is optional — callers that already
  // ran parseReadFileResult (to also update the row's own title with the
  // real range) pass it through so this never re-parses the same text
  // twice; callers that haven't get it parsed here.
  function buildReadFileResultHtml(path, resultText, isError, fullLen, repoRoot, parsed) {
    if (isError) {
      return `<pre class="trow-term err">${linkifyPaths(escapeHtml(resultText))}</pre>`;
    }
    const p = parsed || parseReadFileResult(resultText);
    const pathRow = path ? `<div class="tcode-path">
        <span class="tcode-path-text" title="${escapeHtml(path)}">${escapeHtml(path)}</span>
        <button class="tcode-copy" data-cmd-copy="${escapeHtml(path)}" title="Copy path"><svg class="ico ico-xs"><use href="#i-copy"/></svg></button>
      </div>` : '';
    let html = pathRow + renderCodeLines(p.lines, path);
    // "Copy full" must mean the REAL, complete file — not whatever's
    // displayed (a ranged read never had the rest in memory at all; a
    // char-capped full read only kept the first chunk). data-copy-full-path
    // (a fresh /code/file/read fetch, see the dedicated listener below) is
    // used instead of the plain data-copy-full text-copy every other
    // tool's truncation footer uses, specifically so this is never
    // confused with "copy what's on screen".
    const shownLen = (resultText || '').length;
    if (p.rangeStart != null) {
      html += `<div class="trow-trunc">
        <span>Showing lines ${p.rangeStart}–${p.rangeEnd}${p.totalLines != null ? ` of ${p.totalLines.toLocaleString()} total` : ''}</span>
        <button class="btn btn-sm btn-outline" data-copy-full-path="${escapeHtml(path)}" data-copy-full-root="${escapeHtml(repoRoot || '')}">Copy full</button>
      </div>`;
    } else if (fullLen && fullLen > shownLen + 10) {
      html += `<div class="trow-trunc">
        <span>Showing first ${shownLen.toLocaleString()} of ${fullLen.toLocaleString()} chars</span>
        <button class="btn btn-sm btn-outline" data-copy-full-path="${escapeHtml(path)}" data-copy-full-root="${escapeHtml(repoRoot || '')}">Copy full</button>
      </div>`;
    }
    return html;
  }

  /* ── web_research's OWN result view — Claude Code parity request. Real
     gap: web_research used to fall into the exact same generic "OUTPUT"
     .trow-pre text dump every other tool's plain result gets — the raw
     "[Web research: '...' — N source(s) fetched] --- title — url ---
     [WEB CONTENT...] <thousands of chars of scraped page text>" shown
     verbatim. That raw text still exists (nothing about the tool's own
     execution or the data it returns changes here) — this only changes
     what the USER sees: the pages actually discovered, as a clean
     clickable list, not the scraper's own working data.

     _exec_web_research's output format (code_agent.py) is a STABLE, already
     -parseable text shape — never touched by this change, so nothing here
     is fragile to a backend edit that didn't happen:
       [Web research: 'QUERY' — N source(s) fetched(, M blocked)?]
       \n--- TITLE — URL ---\n<scraped text>            (a real source)
       \n--- URL ---\n[Could not use this source: ...]   (fetch failed)
       \n--- URL ---\n[Blocked: ...]                     (governance blocked)
     Only the real, titled sources become clickable rows — a failed/blocked
     URL has no title and no usable content, so it's not a "discovered page"
     in the sense this list means. */
  function parseWebResearchResult(resultText) {
    const text = String(resultText || '');
    const head = text.match(/^\[Web research: (.+?) — (\d+) source\(s\) fetched(?:, (\d+) blocked)?\]/);
    if (!head) return null;
    let query = head[1];
    // Python's repr() quoting on the backend — strip exactly one matching
    // layer, whichever quote char it picked.
    if (query.length >= 2) {
      const first = query[0], last = query[query.length - 1];
      if ((first === "'" && last === "'") || (first === '"' && last === '"')) {
        query = query.slice(1, -1);
      }
    }
    const sources = [];
    const rx = /^--- (.+?) — (https?:\/\/\S+) ---$/gm;
    let m;
    while ((m = rx.exec(text))) sources.push({ title: m[1], url: m[2] });
    return {
      query, sources,
      fetchedCount: parseInt(head[2], 10) || 0,
      blockedCount: head[3] ? (parseInt(head[3], 10) || 0) : 0,
    };
  }

  // One clickable row per discovered page — favicon + title reuse linkChip
  // verbatim (the SAME chip a markdown link renders as elsewhere in this
  // app), so "click to open" and its existing Kryex-browser/default-browser
  // hover actions (links.js) come for free instead of a second, parallel
  // click-handling system. Domain sits on the right, muted, computed from
  // the SAME real url the chip opens — never a guess, never fabricated.
  function buildWebResearchResultHtml(parsed) {
    if (!parsed || !parsed.sources.length) return '';
    const rows = parsed.sources.map(({ title, url }) => {
      let domain = '';
      try { domain = new URL(url).hostname; } catch { domain = url; }
      return `<div class="wr-row">
        ${linkChip(url, `<span class="wr-row-title">${escapeHtml(title)}</span>`)}
        <span class="wr-row-domain">${escapeHtml(domain)}</span>
      </div>`;
    }).join('');
    return `<div class="wr-results">${rows}</div>`;
  }

  // Shared with fileviewer.js — the "this file was edited this session,
  // view changes" banner reuses the exact same diff rendering as the tool
  // cards instead of a second implementation.
  /* The backend now sends a CUMULATIVE diff (original -> current) on every
     file_diff, so this replaces rather than appends.

     Appending was tried and was wrong: each per-edit diff describes a
     DIFFERENT base state of the file, so hunks from the first edit no longer
     match the file after the third. locateHunkStart then placed them at
     whatever happened to match, and the split view showed a deletion on the
     left sitting opposite unrelated code on the right instead of a gap.
     A single original->current diff is the only form that stays coherent
     however many times a file is touched. A replayed session with no
     recorded original still gets the per-edit diff as a fallback. */
  /* Accumulate every edit's hunks for a file — the SAME thing the change
     banner does, and the banner has been correct throughout.

     Why concatenating is safe here even though the per-edit diffs each
     describe a different base state: nothing trusts their @@ headers. Both
     renderers run locateHunkStart, which finds each hunk by matching its
     post-edit lines against the CURRENT file, so a hunk lands where its
     content actually is now regardless of what its header claims. An edit
     whose lines were later overwritten simply fails to locate and is skipped,
     rather than being drawn in the wrong place.

     A live session gets a real snapshot-based cumulative diff from the backend
     instead (see loadCumulativeDiff); this is what makes a REOPENED session,
     which has no snapshot, still show every change. */
  function mergeFileDiff(cv, path, diff, { replace = false } = {}) {
    if (!cv?.fileDiffs || !path || !diff) return;
    // Real incident, 2026-10: a backend-computed cumulative diff (original
    // since this session first touched the file -> current) is ALREADY the
    // complete picture on its own — concatenating a SECOND one on top (the
    // live path's own file_diff arriving after every edit) doubled up into
    // one garbled diff containing both the stale and fresh "whole file"
    // versions back to back, which is what actually produced the "+163
    // lines, starting from imports" bug on an edit that only changed 2
    // lines. `replace: true` is for exactly that case — passed ONLY by the
    // live file_diff handler, which always hands in a self-sufficient
    // cumulative diff. The append path below is UNCHANGED for historical-
    // replay reconstruction (buildSyntheticDiff/realDiffByToolId), which
    // really does feed one small per-edit FRAGMENT at a time and has no
    // single complete diff to replace with.
    if (replace) { cv.fileDiffs.set(path, diff); return; }
    const prev = cv.fileDiffs.get(path);
    if (!prev) { cv.fileDiffs.set(path, diff); return; }
    if (prev.includes(diff.trim())) return;          // same edit replayed twice
    cv.fileDiffs.set(path, prev.replace(/\n*$/, '\n') + diff);
  }

  /* Which files are currently reverted, for THIS conversation. One shared
     source of truth so the transcript banner and the file viewer can never
     disagree — reverting from the banner used to leave the viewer still
     offering "Revert", because each surface tracked its own idea of state.
     Lives on the ConvState, so two open sessions never see each other's. */
  function revertedSet(cv) {
    if (!cv) return null;
    if (!cv.revertedFiles) cv.revertedFiles = new Set();
    return cv.revertedFiles;
  }
  function pathKeyLoose(set, path) {
    if (!set || !path) return null;
    if (set.has(path)) return path;
    const norm = (x) => String(x).split(String.fromCharCode(92)).join('/');
    const b = norm(path);
    for (const p of set) {
      const a = norm(p);
      if (a === b || a.endsWith('/' + b) || b.endsWith('/' + a)) return p;
    }
    return null;
  }
  window.__kryexIsFileReverted = (path) => {
    const set = revertedSet(window.__kryexConvStore?.active?.());
    return !!pathKeyLoose(set, path);
  };
  window.__kryexSetFileReverted = (path, on) => {
    const cv = window.__kryexConvStore?.active?.();
    const set = revertedSet(cv);
    if (!set || !path) return;
    const key = pathKeyLoose(set, path);
    if (on) set.add(key || path);
    else if (key) set.delete(key);
    // Re-render any banner showing this file so both surfaces agree at once.
    window.dispatchEvent(new CustomEvent('kryex:file-revert-changed', { detail: { path, reverted: !!on } }));
  };

  /* ── Real whole-file diff ────────────────────────────────────────────────
     THE fix for side-by-side showing unrelated content.

     Everything before this tried to render a diff assembled from FRAGMENTS —
     buildSyntheticDiff compares edit_file's old_string against its new_string,
     so its hunks are numbered relative to the fragment and its context lines
     are fragment-local. The viewer then had to guess where each fragment lived
     by searching the file for its lines. With one edit that usually worked;
     with several it mislocated or silently dropped hunks, which is why a file
     could show its own middle on the left and its top on the right.

     Instead: rebuild the ORIGINAL text by undoing each replacement in reverse
     (exact, and needs no positions), then diff original vs current with the
     same LCS used everywhere else. The result is a genuine whole-file diff —
     correct line numbers, correct blanks, nothing to locate.

     Returns null unless EVERY replacement undoes cleanly. A partial rebuild
     would produce a confident, wrong diff, which is worse than none. */
  function buildRealDiff(path, currentText) {
    try {
      const cv = window.__kryexConvStore?.active?.();
      if (!cv?.fileEditPairs || typeof currentText !== 'string') return null;
      let pairs = cv.fileEditPairs.get(path);
      if (!pairs) {
        const norm = (x) => String(x).split(String.fromCharCode(92)).join('/');
        const b = norm(path);
        for (const [k, v] of cv.fileEditPairs) {
          const a = norm(k);
          if (a === b || a.endsWith('/' + b) || b.endsWith('/' + a)) { pairs = v; break; }
        }
      }
      if (!pairs || !pairs.length) return null;

      let original = currentText;
      for (let i = pairs.length - 1; i >= 0; i--) {
        const { old: o, new: n } = pairs[i];
        if (!n || !original.includes(n)) {
          log(`realdiff: ${path} — step ${i + 1}/${pairs.length} not found, falling back`);
          return null;
        }
        original = original.replace(n, o);
      }
      if (original === currentText) return null;
      const d = linesToUnifiedDiff(original.split('\n'), currentText.split('\n'));
      log(`realdiff: ${path} — rebuilt from ${pairs.length} edit(s), ${(d.match(/@@/g) || []).length} hunk(s)`);
      return d || null;
    } catch (e) {
      log(`realdiff: ${path} — failed (${e.message})`);
      return null;
    }
  }
  window.__kryexBuildRealDiff = buildRealDiff;

  window.__kryexRenderDiff = renderDiff;
  /* Which diff layout the file-viewer should use. A view preference that
     belongs to the PERSON, not to any one conversation — so it lives in
     localStorage and is read fresh on every render rather than cached.
     Defined here (not in fileviewer.js) because stream.js is the module that
     owns diff rendering; the viewer only consumes the choice. */
  const DIFF_MODE_LS = 'kryexDiffMode';
  function diffMode() {
    try { return localStorage.getItem(DIFF_MODE_LS) === 'split' ? 'split' : 'inline'; }
    catch { return 'inline'; }
  }
  window.__kryexDiffMode = diffMode;
  window.__kryexDiffStats = diffStats;

  // Builds a minimal unified-diff string from an old/new text pair — used to
  // reconstruct the file-viewer's edited-file diff on history replay, where
  // the real per-edit diff was never persisted but edit_file's
  // old_string/new_string were. Not a context-aware diff (every old line is
  // a deletion, every new line an addition), but renderDiff renders it and
  // diffStats counts it correctly, which is all the banner needs. Returns ''
  // when nothing actually changed so callers can skip it.
  function buildSyntheticDiff(oldStr, newStr) {
    if (oldStr === newStr) return '';
    const oldLines = oldStr === '' ? [] : String(oldStr).split('\n');
    const newLines = newStr === '' ? [] : String(newStr).split('\n');
    // Real numbers, not a bare "@@ @@" — both renderDiff's hunk regex AND
    // fileviewer.js's parseDiffHunks require `-N +N` to recognize a hunk at
    // all; without them the diff silently failed to render anywhere. "1" is
    // just a placeholder starting point — fileviewer.js's locateHunkStart
    // content-matches the hunk's own text against the current file to find
    // its REAL position rather than trusting this number.
    return linesToUnifiedDiff(oldLines, newLines);
  }

  /* ── Real line diff ─────────────────────────────────────────────────────
     The previous version emitted EVERY old line as a deletion followed by
     EVERY new line as an addition, under a fabricated "@@ -1,N +1,N @@".
     So a one-line change in a 600-line file replayed as 600 red lines then
     600 green ones, and the hunk header pointed at nothing real — which is
     exactly what made reopened sessions unreadable.

     This is a proper LCS diff: unchanged lines stay context, changes
     interleave where they actually occur, and the @@ headers carry true
     offsets and lengths. */
  const DIFF_MAX_LINES = 1200;   // LCS is O(n*m); above this fall back

  function lcsOps(a, b) {
    const n = a.length, m = b.length;
    const W = m + 1;
    const dp = new Uint32Array((n + 1) * W);
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i * W + j] = a[i] === b[j]
          ? dp[(i + 1) * W + (j + 1)] + 1
          : Math.max(dp[(i + 1) * W + j], dp[i * W + (j + 1)]);
      }
    }
    const ops = [];
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (a[i] === b[j])                          { ops.push(['ctx', a[i]]); i++; j++; }
      else if (dp[(i + 1) * W + j] >= dp[i * W + (j + 1)]) { ops.push(['del', a[i]]); i++; }
      else                                        { ops.push(['add', b[j]]); j++; }
    }
    while (i < n) ops.push(['del', a[i++]]);
    while (j < m) ops.push(['add', b[j++]]);
    return ops;
  }

  function linesToUnifiedDiff(oldLines, newLines, ctx = 3) {
    // Lines identical at the start and end are unchanged context — only the
    // changed middle needs the O(n*m) LCS. A small edit in a big file is then
    // a tiny table instead of up to 1200×1200 cells (and a big file with a
    // small edit gets a real diff instead of the whole-file block below).
    let pre = 0;
    while (pre < oldLines.length && pre < newLines.length && oldLines[pre] === newLines[pre]) pre++;
    let suf = 0;
    while (suf < oldLines.length - pre && suf < newLines.length - pre
           && oldLines[oldLines.length - 1 - suf] === newLines[newLines.length - 1 - suf]) suf++;
    const midOld = oldLines.slice(pre, oldLines.length - suf);
    const midNew = newLines.slice(pre, newLines.length - suf);
    // Changed middle still too large for the table — emit the honest block
    // form rather than freezing the UI. Rare, and still renders correctly.
    if (midOld.length > DIFF_MAX_LINES || midNew.length > DIFF_MAX_LINES) {
      let body = `@@ -1,${oldLines.length} +1,${newLines.length} @@\n`;
      for (const l of oldLines) body += '-' + l + '\n';
      for (const l of newLines) body += '+' + l + '\n';
      return body;
    }
    const ops = [
      ...oldLines.slice(0, pre).map(l => ['ctx', l]),
      ...lcsOps(midOld, midNew),
      ...oldLines.slice(oldLines.length - suf).map(l => ['ctx', l]),
    ];
    // Number every op as we walk, so hunk headers get real offsets.
    let oldN = 1, newN = 1;
    const rows = ops.map(([t, s]) => {
      const r = { t, s, o: t === 'add' ? 0 : oldN, n: t === 'del' ? 0 : newN };
      if (t !== 'add') oldN++;
      if (t !== 'del') newN++;
      return r;
    });
    const changed = rows.map((r, i) => (r.t === 'ctx' ? -1 : i)).filter(i => i >= 0);
    if (!changed.length) return '';

    // Group changes that sit within 2*ctx of each other into one hunk, so a
    // cluster of edits reads as a single block instead of many tiny ones.
    const groups = [];
    let cur = [changed[0], changed[0]];
    for (const i of changed.slice(1)) {
      if (i - cur[1] <= ctx * 2) cur[1] = i;
      else { groups.push(cur); cur = [i, i]; }
    }
    groups.push(cur);

    let out = '';
    for (const [gs, ge] of groups) {
      const s = Math.max(0, gs - ctx);
      const e = Math.min(rows.length - 1, ge + ctx);
      const slice = rows.slice(s, e + 1);
      const oldCount = slice.filter(r => r.t !== 'add').length;
      const newCount = slice.filter(r => r.t !== 'del').length;
      const oldStart = slice.find(r => r.t !== 'add')?.o ?? 1;
      const newStart = slice.find(r => r.t !== 'del')?.n ?? 1;
      out += `@@ -${oldStart},${oldCount} +${newStart},${newCount} @@\n`;
      for (const r of slice) out += (r.t === 'add' ? '+' : r.t === 'del' ? '-' : ' ') + r.s + '\n';
    }
    return out;
  }
  window.__kryexBuildSyntheticDiff = buildSyntheticDiff;

  /* ── Streaming scroll: follow only when the user wants to ─────────────────
     Auto-scroll used to yank the viewport to the bottom on every chunk, so a
     user reading the top of a long answer got dragged down and couldn't stay
     put. "Stick to bottom" is per-conversation (ConvState.stickToBottom) —
     each conv remembers its own reading position independently. A user send
     (forceScrollToBottom) always jumps down — that's an explicit intent to
     watch the new turn. scrollToBottom/forceScrollToBottom only ever touch
     the real DOM when `cv` is the one currently shown; a background
     conversation's growth never yanks the viewport out from under whoever
     is actually looking at a different one. */
  const NEAR_BOTTOM_PX = 96;
  const isNearBottom = () =>
    streamEl.scrollHeight - streamEl.scrollTop - streamEl.clientHeight <= NEAR_BOTTOM_PX;
  // Jump-to-latest button (index.html's #jump-bottom-btn) — shown whenever
  // the active conversation is scrolled away from the bottom. Lives
  // outside #stream (see its own CSS comment for why), so this is the one
  // place both need to agree on: every real path that can change whether
  // "near bottom" is still true — a manual scroll, new content streaming
  // in, or switching to a different session — calls this right after.
  const jumpBottomBtn = $('#jump-bottom-btn');
  function updateJumpBottomBtn() {
    jumpBottomBtn?.classList.toggle('show', !isNearBottom());
  }
  streamEl.addEventListener('scroll', () => {
    A().stickToBottom = isNearBottom();
    updateJumpBottomBtn();
  }, { passive: true });
  jumpBottomBtn?.addEventListener('click', () => forceScrollToBottom(A()));

  function jumpToBottom() {
    const prev = streamEl.style.scrollBehavior;
    streamEl.style.scrollBehavior = 'auto';
    streamEl.scrollTop = streamEl.scrollHeight;
    streamEl.style.scrollBehavior = prev;
  }
  function scrollToBottom(cv) {
    // While a saved conversation is being drawn (_beginHistBuild .. _endHistBuild) nothing is followed: the build
    // ends with one jump + button update. Measuring here after every message forced a full layout of the growing
    // transcript each time -- most of the time it took to open a long session.
    if (cv?._histBuildingUI) return;
    if (cv === A() && cv.stickToBottom) jumpToBottom();
    if (cv === A()) updateJumpBottomBtn();
  }
  function forceScrollToBottom(cv) {
    cv.stickToBottom = true;
    if (cv === A()) { jumpToBottom(); updateJumpBottomBtn(); }
  }

  /* ── Empty / fresh state ────────────────────────────────────────────── */
  // home-dashboard.js (loaded just before this file) owns the real content
  // here — sessions/tokens/streaks/heatmap for the signed-in user. Falls
  // back to the plain "Start a task" blurb if that script somehow isn't
  // present. Stays a child of an `.empty-state` div either way: runTurn()
  // clears this on first send via `cv.inner.querySelector('.empty-state')
  // ?.remove()` (see below) — that selector must keep matching whichever
  // markup lands here.
  function showEmptyState(cv) {
    if (window.__kryexRenderHomeDashboard) {
      cv.inner.innerHTML = `<div class="empty-state home-dash-mode"></div>`;
      window.__kryexRenderHomeDashboard(cv.inner.querySelector('.empty-state'));
      return;
    }
    cv.inner.innerHTML = `<div class="empty-state">
      <div class="glyph-lg"><svg class="ico ico-lg"><use href="#i-code"/></svg></div>
      <h3>Start a task</h3>
      <p>Describe what you want done — the agent reads, edits, and runs commands in your workspace, with approval on anything risky.</p>
    </div>`;
  }

  // Sidebar row titles are derived from the user's own first prompt, not
  // a generic "New session" placeholder — collapse whitespace/newlines and
  // cap the length so a long paste doesn't blow out the row.
  function deriveSessionTitle(text) {
    const flat = (text || '').replace(/\s+/g, ' ').trim();
    if (!flat) return 'New session';
    return flat.length > 60 ? flat.slice(0, 60).trimEnd() + '…' : flat;
  }

  function setHeaderTitle(cv) {
    const nameEl = $('#session-id .session-name');
    if (nameEl) { nameEl.textContent = cv.title || 'Untitled'; $('#session-id').title = cv.title || 'Untitled'; }
  }

  /* ── "Unclaimed new session" identity tracking ───────────────────────────
     An unclaimed conv (never sent — no sidebar row, no backend record; see
     newSession's own comment) has NO way to be found again once you
     navigate away from it: not via the sidebar (no row exists), not across
     an app restart (nothing on disk remembers its id). Real, reported gap:
     draftText/pendingAttachments were already made localStorage-durable
     (see conv-store.js), but that's useless if nothing ever calls
     Store.create with the SAME convId again to read it back — every "+ New
     session" click and every app boot minted a genuinely fresh random id,
     silently orphaning whatever draft/attachment the PREVIOUS unclaimed
     conv held, even though its data was still sitting in localStorage,
     unreachable.
     Fix: track the CURRENT unclaimed conv's id in one small, durable
     localStorage slot — not the conv's content itself (that's already
     handled), just enough identity to find it again. "+ New session" and
     the app-boot handler both consult this before minting a fresh id;
     the claim transition (first real send — see runTurn()) clears it,
     since a claimed conv is found the normal way from then on (the
     sidebar). At most one unclaimed conv ever exists at a time by
     construction — reusing the tracked one instead of creating a second
     is what makes that invariant hold. */
  const UNCLAIMED_LS_KEY = 'kryexUnclaimedNewSessionId';
  function getUnclaimedSessionId() {
    try { return localStorage.getItem(UNCLAIMED_LS_KEY) || ''; } catch { return ''; }
  }
  function setUnclaimedSessionId(convId) {
    try {
      if (convId) localStorage.setItem(UNCLAIMED_LS_KEY, convId);
      else localStorage.removeItem(UNCLAIMED_LS_KEY);
    } catch {}
  }
  // Shared by newSession() and the kryex:backend-ready boot handler — both
  // want the exact same "reuse the tracked unclaimed conv if one genuinely
  // still exists and is genuinely still unclaimed, otherwise mint a fresh
  // one and start tracking IT instead" logic, never two copies that could
  // drift.
  function getOrCreateUnclaimedSession() {
    const trackedId = getUnclaimedSessionId();
    if (trackedId) {
      // Already in memory (same running app, just switched away and back)
      // — reuse directly. Otherwise (fresh boot; the in-memory Map was
      // just wiped) recreate it with the SAME id, which is exactly what
      // makes conv-store.js's own loadDraftLS/loadAttachmentsLS find its
      // persisted content again — identical mechanism to reopening any
      // ordinary claimed session, just keyed by this tracked id instead
      // of a sidebar click.
      let cv = Store.get(trackedId);
      if (!cv) cv = Store.create({ convId: trackedId, title: 'New session', ctxWindow: activeModelWindow(), hydrated: true });
      // Defensive: if this id somehow got claimed without going through
      // the untrack step below (shouldn't happen, but never trust stale
      // localStorage blindly), fall through to minting a genuinely fresh
      // one instead of silently reactivating someone's real, sent session.
      if (!cv.sidebarCreated) return cv;
    }
    const cv = Store.create({ title: 'New session', ctxWindow: activeModelWindow(), hydrated: true });
    setUnclaimedSessionId(cv.convId);
    return cv;
  }

  function newSession() {
    // No "a turn is running" guard — that's the whole point. The conv
    // that was running keeps running in the background; this just opens
    // a brand-new, independent one and switches to it.
    // hydrated: true — a brand-new conv has no server-side history to load;
    // its content IS the live DOM about to be built. Without this, navigating
    // away and back to it (still fresh, or mid-turn) would wrongly trigger
    // activate()'s hydrate path and overwrite its live cells with whatever
    // (usually empty) /code/sessions/load happens to return.
    // No sidebar row yet, on purpose — an unused "New session" click should
    // never litter the list. The row only gets created (with a typewriter
    // reveal) on this conv's first actual send; see runTurn().
    // Reuses the existing unclaimed conv (with its draft/attachments still
    // intact) instead of always minting a blank one — see
    // getOrCreateUnclaimedSession's own comment for the real, reported gap
    // this closes.
    const cv = getOrCreateUnclaimedSession();
    activate(cv.convId);
    textarea.focus();
  }
  window.__kryexNewSession = newSession;
  window.__kryexCurrentConvId = () => A()?.convId || '';
  // companion.js needs the real conv object (not just its id) to re-derive
  // the live agent avatar's state the instant Settings > Avatar's "Live
  // agent avatar" switch is flipped back on mid-turn — see that file's
  // 'kryex:avatar-settings-changed' listener.
  window.__kryexActiveConv = () => A();
  // Kryex Artifacts: "Ask Kryex to change this" goes to the main chat like a
  // typed message — sent now when idle, queued behind a running turn.
  window.__kryexSendChat = (task, displayText) => {
    const cv = A();
    if (!cv || typeof cv.convId !== 'string' || !String(task || '').trim()) return false;
    if (cv.running) {
      cv.messageQueue.push({ task: String(task), displayText: String(displayText || task), attach: null });
      renderQueueIndicator();
      return 'queued';
    }
    runTurn(cv, String(task), String(displayText || task), null);
    return 'sent';
  };
  window.__kryexRunTurnText = (text) => {
    const cv = A();
    if (!cv || cv.running || typeof cv.convId !== 'string' || !String(text || '').trim()) return false;
    runTurn(cv, String(text), String(text), null);
    return true;
  };

  // Exposed so permissions.js can push a live mode change straight to every
  // ALREADY-RUNNING session (POST /code/set-mode) instead of it only taking
  // effect on the next message. Plural because more than one conv can be
  // running at once now. __kryexRunningSessionId (singular) kept as a
  // back-compat shim returning the first one, or null.
  window.__kryexRunningSessionIds = () => Store.all().filter(c => c.running && c.sessionId).map(c => c.sessionId);
  window.__kryexRunningSessionId  = () => window.__kryexRunningSessionIds()[0] ?? null;

  /* ── Send button state (send ⇄ stop) ────────────────────────────────────
     Pull-based: always painted FROM the active conv's real state, at every
     point that state could have changed (activate, turn start, turn end).
     Nothing can go stale because nothing is cached in the button itself. */
  function syncComposer() {
    const cv = A();
    sendBtn.classList.toggle('stop', cv.running);
    // `stopping` — the brief window between the user's click and the
    // backend actually tearing the turn down. Disabled here (not just
    // styled) so a second, third, fourth click — exactly what real users
    // did when the first click gave no feedback — can't fire a second
    // redundant /code/stop call; one click is now both necessary and
    // sufficient. Cleared the moment finalizeTurn repaints this same
    // button back to "Send" (cv.stopping is reset there too), so it can
    // never get stuck disabled past the turn actually ending.
    sendBtn.classList.toggle('stopping', !!cv.stopping);
    sendBtn.disabled = !!cv.stopping;
    sendBtn.title = cv.stopping ? 'Stopping…' : cv.running ? 'Stop' : 'Send (Enter)';
    sendBtn.innerHTML = cv.running
      ? '<svg class="ico ico-sm ico-fill"><use href="#i-stop"/></svg>'
      : '<svg class="ico ico-sm ico-fill"><use href="#i-send"/></svg>';
  }

  /* ── Message queue — type and send while a turn is running ──────────────
     Per-conversation: each ConvState owns its own messageQueue/
     queueExpanded/queueEditIdx, so switching sessions never leaks one
     conv's queue state into another's. The visible #queue-chip always
     reflects A() — background queues render nothing until you switch to
     them, but keep draining on schedule regardless of visibility. */
  function renderQueueIndicator() {
    const host = queueChip;
    if (!host) return;
    const cv = A();
    const queue = cv.messageQueue;
    const n = queue.length;
    if (n <= 0) {
      host.style.display = 'none';
      host.innerHTML = '';
      cv.queueExpanded = false;
      cv.queueEditIdx  = -1;
      return;
    }
    if (cv.queueEditIdx >= n) cv.queueEditIdx = -1;
    host.style.display = 'block';

    const mergeBtn = n >= 2
      ? `<button class="q-hbtn" data-act="merge" title="Merge all queued prompts into one message">
           <svg class="ico ico-xs"><use href="#i-layers"/></svg><span>Merge</span></button>`
      : '';
    const header = `
      <div class="q-header" data-act="toggle">
        <span class="q-chev${cv.queueExpanded ? ' open' : ''}"><svg class="ico ico-xs"><use href="#i-chevron-right"/></svg></span>
        <span class="q-clock"><svg class="ico ico-xs"><use href="#i-clock"/></svg></span>
        <span class="q-title">${n} prompt${n === 1 ? '' : 's'} queued<span class="q-sub"> · sends when this turn finishes</span></span>
        <span class="q-header-actions">
          ${mergeBtn}
          <button class="q-hbtn q-hbtn-danger" data-act="clear" title="Clear all queued prompts">
            <svg class="ico ico-xs"><use href="#i-x"/></svg><span>Clear</span></button>
        </span>
      </div>`;

    let itemsHtml = '';
    if (cv.queueExpanded) {
      queue.forEach((msg, i) => {
        if (i === cv.queueEditIdx) {
          itemsHtml += `
            <div class="q-item q-item-editing">
              <span class="q-item-num">${i + 1}</span>
              <div class="q-edit-wrap">
                <textarea class="q-edit-ta" rows="2">${escapeHtml(msg.displayText || msg.task || '')}</textarea>
                <div class="q-edit-actions">
                  <button class="q-hbtn q-hbtn-accent" data-act="edit-save" data-i="${i}">Save</button>
                  <button class="q-hbtn" data-act="edit-cancel">Cancel</button>
                </div>
              </div>
            </div>`;
        } else {
          const text = msg.displayText || msg.task || '';
          itemsHtml += `
            <div class="q-item">
              <span class="q-item-num">${i + 1}</span>
              <span class="q-item-text">${escapeHtml(text)}</span>
              <span class="q-item-actions">
                <button class="q-ibtn" data-act="edit" data-i="${i}" title="Edit this prompt">
                  <svg class="ico ico-xs"><use href="#i-pencil"/></svg></button>
                <button class="q-ibtn q-ibtn-danger" data-act="remove" data-i="${i}" title="Remove from queue">
                  <svg class="ico ico-xs"><use href="#i-x"/></svg></button>
              </span>
            </div>`;
        }
      });
    }
    host.innerHTML = header + (cv.queueExpanded ? `<div class="q-items">${itemsHtml}</div>` : '');

    host.querySelector('[data-act="toggle"]')?.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      cv.queueExpanded = !cv.queueExpanded;
      if (!cv.queueExpanded) cv.queueEditIdx = -1;
      renderQueueIndicator();
    });
    host.querySelector('[data-act="merge"]')?.addEventListener('click', (e) => { e.stopPropagation(); queueMerge(); });
    host.querySelector('[data-act="clear"]')?.addEventListener('click', (e) => { e.stopPropagation(); queueClear(); });
    host.querySelectorAll('[data-act="edit"]').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation(); cv.queueEditIdx = Number(b.dataset.i); renderQueueIndicator();
    }));
    host.querySelectorAll('[data-act="remove"]').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation(); queueRemove(Number(b.dataset.i));
    }));
    host.querySelector('[data-act="edit-save"]')?.addEventListener('click', (e) => {
      e.stopPropagation(); queueEditSave(Number(e.currentTarget.dataset.i));
    });
    host.querySelector('[data-act="edit-cancel"]')?.addEventListener('click', (e) => {
      e.stopPropagation(); cv.queueEditIdx = -1; renderQueueIndicator();
    });
    if (cv.queueExpanded && cv.queueEditIdx >= 0) {
      const ta = host.querySelector('.q-edit-ta');
      if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
    }
  }

  function queueClear() {
    A().messageQueue = [];
    renderQueueIndicator();
  }
  function queueRemove(index) {
    const cv = A();
    if (cv.messageQueue.length > index) {
      cv.messageQueue.splice(index, 1);
      if (cv.queueEditIdx === index) cv.queueEditIdx = -1;
      else if (cv.queueEditIdx > index) cv.queueEditIdx--;
      renderQueueIndicator();
    }
  }
  function queueEditSave(index) {
    const cv = A();
    const ta = queueChip?.querySelector('.q-edit-ta');
    if (!ta || index >= cv.messageQueue.length) { cv.queueEditIdx = -1; renderQueueIndicator(); return; }
    const newText = ta.value.trim();
    if (newText) cv.messageQueue[index] = { task: newText, displayText: newText };
    cv.queueEditIdx = -1;
    renderQueueIndicator();
  }
  function queueMerge() {
    const cv = A();
    const q = cv.messageQueue;
    if (q.length < 2) return;
    const merged = q.map((m) => m.task || m.displayText || '').filter(Boolean).join('\n\n---\n\n');
    cv.messageQueue = [{ task: merged, displayText: merged }];
    cv.queueEditIdx = -1;
    renderQueueIndicator();
  }

  // Short delay so the just-finished turn visibly settles before the next
  // one starts, rather than the two blurring together. Runs regardless of
  // whether `cv` is the visible conversation — a backgrounded conv's queue
  // drains on its own schedule; only the CHIP repaint is gated on visibility.
  function scheduleQueueDrain(cv, delayMs) {
    setTimeout(() => {
      if (!Store.get(cv.convId)) return;   // evicted meanwhile (eviction already refuses non-empty queues — belt and braces)
      if (cv.running) return;
      if (!cv.messageQueue.length) { if (cv === A()) renderQueueIndicator(); return; }
      const next = cv.messageQueue.shift();
      if (cv === A()) renderQueueIndicator();
      // next.attach is the snapshot captured when the prompt was QUEUED —
      // deliberately not a re-read of the tray, which the user may well have
      // changed while the previous turn was still running.
      runTurn(cv, next.task, next.displayText, next.attach || null);
    }, delayMs || 250);
  }

  /* ── Cell builders (reuse existing CSS — no new classes) ───────────── */
  function clearEmptyState(cv) {
    cv.inner.querySelector('.empty-state')?.remove();
    // The dashboard's hanging companion (companion.js) only belongs on the
    // empty-state view — the instant a prompt is sent it hides itself; a
    // second, small instance takes over for the live turn (see
    // appendAssistantCell below).
    window.__kryexCompanion?.onSessionStart();
  }

  /* Split a leading markdown blockquote off a prompt, so a Reply-quoted
     passage renders as its own block above the bubble instead of as literal
     "> " characters inside it (bubbles are textContent, deliberately — see
     below — so markdown never renders in them).

     Done by PARSING the stored text rather than carrying the quote as a
     separate field: the quote has to be part of the message the model
     receives either way, so it's already in the persisted text. Parsing it
     back out means a reloaded session renders identically to a live one
     through one code path, with nothing extra to persist and nothing that
     can desync. A user who genuinely typed a leading "> " gets it rendered
     as a quote too, which is what they asked for by typing it. */
  function splitLeadingQuote(text) {
    const s = String(text ?? '');
    if (!s.startsWith('>')) return { quote: '', body: s };
    const lines = s.split('\n');
    const quoted = [];
    let i = 0;
    for (; i < lines.length; i++) {
      if (!/^\s*>/.test(lines[i])) break;
      quoted.push(lines[i].replace(/^\s*>\s?/, ''));
    }
    if (!quoted.length) return { quote: '', body: s };
    while (i < lines.length && lines[i].trim() === '') i++;   // the blank line separating quote from message
    return { quote: quoted.join('\n').trim(), body: lines.slice(i).join('\n') };
  }

  /* ── Structured user-input rendering ═══════════════════════════════════
     Recognizes common pasted/typed structures — fenced or unfenced code,
     SQL, JSON/JSONL, a run of "Label: value" fields, a bare file path — in
     RAW USER TEXT, and renders each recognized chunk through the SAME
     premium surfaces already built for everything else in this app
     (renderCodeBlock for code/SQL/JSON, pathLinkHtml for paths), instead
     of a second formatting system. Ordinary prose is left completely
     alone: a message with no strong structural signal renders exactly as
     it always has (plain text, line breaks preserved) — see
     renderUserContent's early-out below.

     ONE parser, TWO callers: appendUserCell (the sent bubble) and the
     composer's live structure hint (below) both call splitUserContentBlocks
     on the exact same text, so what you see while typing and what you see
     after Send are never two different guesses about the same input.

     Deliberately conservative — every detector below requires a SPECIFIC,
     hard-to-fake signal (parses as JSON, starts with a real SQL verb,
     matches an actual language's syntax, 2+ consecutive "Label:" lines),
     never merely "looks technical". A single "Note: ..." aside, or a
     sentence that happens to contain a brace, stays plain prose. */

  const LABEL_LINE_RE = /^([A-Za-z][A-Za-z0-9 _-]{0,30}):\s*(.*)$/;

  // A run of 2+ consecutive "Label: value" (or "Label:" + value on the
  // next line(s)) lines — the "Input / Query / Tool / Connection" shape
  // from the reference screenshots. Requiring 2+ is what keeps a single
  // incidental "Note: fixed in v2" sentence from being mistaken for a
  // structured block.
  function tryParseFieldsRun(lines, i) {
    const items = [];
    let j = i;
    for (;;) {
      if (j >= lines.length) break;
      const m = LABEL_LINE_RE.exec(lines[j]);
      if (!m) break;
      let value = m[2].trim();
      let k = j + 1;
      if (!value) {
        // "SQL:\nSELECT ..." — before treating the following lines as this
        // label's plain-text value, check whether they're themselves a real
        // code/SQL chunk. If so, this is a lead-in line for a CODE block,
        // not a field with a multi-line value — bail so the caller re-tries
        // this label fresh and tryParseCodeRun (below) gets a chance at it.
        // THE BUG THIS FIXES: without this check, a literal "SQL:" label
        // swallowed the entire following SELECT statement as its own value
        // text, so the query never became its own code panel at all.
        let peekEnd = k;
        while (peekEnd < lines.length && lines[peekEnd].trim() !== '') peekEnd++;
        const peekChunk = lines.slice(k, peekEnd).join('\n');
        if (peekChunk && detectCodeLang(peekChunk) !== null) break;

        const valLines = [];
        while (k < lines.length && lines[k].trim() && !LABEL_LINE_RE.test(lines[k])) { valLines.push(lines[k]); k++; }
        value = valLines.join('\n').trim();
        if (!value) break;   // a label with nothing under it at all isn't a field
      }
      items.push({ label: m[1].trim(), value });
      j = k;
      // Peek past blank lines for another label WITHOUT consuming them —
      // if none follows, those blanks stay the normal prose break after
      // this block, not swallowed into it.
      let peek = j;
      while (peek < lines.length && lines[peek].trim() === '') peek++;
      if (peek < lines.length && LABEL_LINE_RE.test(lines[peek])) { j = peek; continue; }
      break;
    }
    if (items.length < 2) return null;
    return { block: { type: 'fields', items }, next: j };
  }

  // Best-effort language guess for an unfenced pasted chunk — the common
  // real-world case (nobody types ``` before pasting into a chat box).
  // Each branch requires a signal specific to that language's actual
  // syntax, not a generic "has braces" heuristic, so plain prose that
  // happens to mention a semicolon never gets misclassified. Returns a
  // language TOKEN understood by renderCodeBlock's existing langIcon/
  // detectLangByExt pipeline (the exact same one fenced ```code blocks
  // already use), or null if nothing matched.
  // A shell command line, not an English sentence that starts with a command word ("make the plan completed",
  // "go to settings", "node is broken" were all shown as Shell). The first word must be a known command AND the line
  // must carry a real command signal: a known subcommand, or a flag / path / URL / file name / pipe / quote. A line
  // that reads as prose (articles, pronouns, "please", ends in "?") with no such signal stays prose.
  const SHELL_SUBCOMMANDS = {
    git: 'status add commit push pull checkout switch clone log diff branch merge rebase stash reset fetch init remote tag show restore cherry-pick revert config rm mv blame bisect submodule worktree clean reflog',
    npm: 'install i ci run test start init add remove uninstall publish exec build dev update audit create link outdated ls version pack',
    pnpm: 'install i add remove run test start dev build exec dlx create update why store',
    yarn: 'install add remove run test start dev build create upgrade why workspace dlx',
    npx: '', pip: 'install uninstall freeze list show download wheel', pip3: 'install uninstall freeze list show download wheel',
    python: '', python3: '', node: '', cargo: 'build run test new add check clippy fmt install update publish bench doc init',
    go: 'run build test get mod install fmt vet version env work generate clean tool',
    docker: 'run build ps pull push compose exec images logs stop rm rmi start network volume login tag inspect system',
    kubectl: 'get apply describe logs delete exec create port-forward rollout config scale edit top',
    make: 'build test install clean all run dev lint check release deploy format fmt docs start setup dist',
    dotnet: 'build run test new add restore publish watch ef tool sln clean pack',
    curl: '', wget: '',
  };
  const PROSE_WORDS = /^(the|a|an|this|that|these|those|it|is|are|was|were|be|i|you|we|my|your|our|please|can|could|should|would|will|to|for|of|and|but|so|not|sure|me|us|them|why|how|what|when)$/i;
  function looksLikeShellLine(line) {
    let s = String(line || '').trim();
    if (/^\$\s+\S/.test(s)) return true;                       // "$ anything" is a pasted shell prompt
    const toks = s.split(/\s+/);
    const cmd = toks[0];
    if (!Object.prototype.hasOwnProperty.call(SHELL_SUBCOMMANDS, cmd) || toks.length < 2) return false;
    const rest = toks.slice(1);
    const signal = rest.some((t) => /^--?[A-Za-z0-9]/.test(t) || /[\/\\]/.test(t) || /^https?:/.test(t) || /[=|&;<>`$"']/.test(t)
      || /^[\w.@-]+\.(py|js|mjs|cjs|ts|tsx|jsx|json|sh|ps1|go|rs|toml|ya?ml|txt|md|lock|cfg|ini|env|sql|csv|html|css)$/i.test(t)
      || /^@[\w-]+\//.test(t) || /\w@[\w.^~-]+$/.test(t));                 // @scope/pkg, pkg@latest
    if (signal) return true;
    const subs = SHELL_SUBCOMMANDS[cmd].split(' ').filter(Boolean);
    if (!subs.includes(rest[0])) return false;                 // e.g. "make the plan", "go to settings"
    if (/[?!]$/.test(s)) return false;
    // "git add the files please": a known subcommand followed by ordinary English
    return !rest.slice(1).some((t) => PROSE_WORDS.test(t.replace(/[.,:]+$/, '')));
  }
  // A SQL statement, not a sentence that starts with "with", "update", "select", "create" ...
  function looksLikeSqlLine(line) {
    const s = String(line || '').trim();
    if (/^SELECT\s+(\*|DISTINCT\b|TOP\s+\d|COUNT\s*\(|[\w."`\[\]]+\s*(,|\bFROM\b|\bAS\b))/i.test(s)) return true;
    if (/^SELECT\b[\s\S]*\bFROM\b/i.test(s) && !/\b(the|a|an|which|please|you)\b/i.test(s.split(/\bFROM\b/i)[0].slice(6))) return true;
    if (/^INSERT\s+INTO\s+[\w."`\[\]]+\s*(\(|VALUES\b|SELECT\b|DEFAULT\b|$)/i.test(s)) return true;
    if (/^DELETE\s+FROM\s+[\w."`\[\]]+\s*(WHERE\b|USING\b|RETURNING\b|;|$)/i.test(s)) return true;
    if (/^UPDATE\s+[\w."`\[\]]+\s+SET\s+\w+\s*=/i.test(s)) return true;
    if (/^(CREATE|ALTER|DROP)\s+(TABLE|INDEX|VIEW|DATABASE|SCHEMA|UNIQUE\s+INDEX)\s+(IF\s+(NOT\s+)?EXISTS\s+)?[\w."`\[\]]+\s*(\(|;|$|AS\b|ADD\b|DROP\b|RENAME\b|ALTER\b|ON\b|CASCADE\b)/i.test(s)) return true;
    if (/^WITH\s+(RECURSIVE\s+)?\w+\s+AS\s*\(/i.test(s)) return true;
    return false;
  }

  function detectCodeLang(text) {
    const trimmed = text.trim();
    if (!trimmed) return null;
    const lines = trimmed.split('\n').map(l => l.trim()).filter(Boolean);
    if (!lines.length) return null;

    // JSON — must actually parse (never "contains a brace").
    try { const v = JSON.parse(trimmed); if (v && typeof v === 'object') return 'json'; } catch { /* not JSON */ }
    // JSONL — 2+ lines, EACH independently a valid JSON value. Checking
    // per-line (rather than trying JSON.parse on the whole blob first) is
    // what keeps this from ever being read as "one malformed JSON object".
    if (lines.length >= 2 && lines.every(l => {
      try { const v = JSON.parse(l); return v && typeof v === 'object'; } catch { return false; }
    })) return 'json';

    const first = lines[0];
    if (looksLikeSqlLine(lines.join(' '))) return 'sql';
    if (/^(Get|Set|New|Remove|Add|Invoke|Import|Export|Start|Stop)-[A-Z][a-z]\w*(\s|$)/.test(first) || /^PS(>| [A-Za-z]:\\)/.test(first)) return 'powershell';
    if (looksLikeShellLine(first)) return 'bash';
    // C# checked first, but ONLY on signals that are actually C#-specific
    // (namespace/using System/properties/Console.WriteLine/capital-M Main)
    // — "public class Foo {" alone is NOT one of them, since Java (and
    // C++) write the exact same thing; that ambiguous shape falls through
    // to the Java check's own generic fallback below instead.
    if (/\bnamespace\s+\w|\busing\s+System\b|\bConsole\.WriteLine\b|\{\s*get;\s*set;\s*\}|\bpublic\s+static\s+void\s+Main\b/.test(trimmed)) return 'csharp';
    if (/\bpublic\s+static\s+void\s+main\b|\bSystem\.out\.println\b|^\s*package\s+[\w.]+;/m.test(trimmed) || /\bpublic\s+class\s+\w/.test(trimmed)) return 'java';
    if (/^\s*func\s+\w+\s*\(|^\s*package\s+main\b/m.test(trimmed)) return 'go';
    if (/^\s*fn\s+\w+\s*\(|\blet\s+mut\b|^\s*impl\s+\w+/m.test(trimmed)) return 'rust';
    // Python: a real def/class header, or a real import line ("from now on ..." is English, not Python).
    if (/^\s*def\s+\w+\s*\(.*\)\s*(->\s*[^:]+)?:\s*$/m.test(trimmed) || /^\s*class\s+[A-Z]\w*\s*(\([^)]*\))?\s*:\s*$/m.test(trimmed)
        || /^\s*import\s+[\w.]+(\s+as\s+\w+)?(\s*,\s*[\w.]+(\s+as\s+\w+)?)*\s*$/m.test(trimmed) || /^\s*from\s+\.*[\w.]+\s+import\s+[\w*(]/m.test(trimmed)) return 'python';
    // TypeScript: a typed name followed by code punctuation ("the type is: string" in a sentence is not code).
    if (/\b\w+\??\s*:\s*(string|number|boolean|any|void|unknown)(\[\])?\s*[;,)=|]/.test(trimmed) || /\binterface\s+\w+\s*\{/.test(trimmed)) return 'typescript';
    if (lines.length >= 2 && (/=>\s*\{|\bconst\s+\w+\s*=|\bfunction\s+\w+\s*\(/.test(trimmed))) return 'javascript';
    if (/^---\s*$/.test(first) || (lines.length >= 2 && lines.every(l => /^[\w.-]+:\s?.*$/.test(l) || /^\s+[\w.-]+:/.test(l)))) return 'yaml';
    // Generic "unmistakably code, just not one of the languages above" —
    // most lines end in a statement terminator or open/close a block.
    if (lines.length >= 2) {
      const codeLike = lines.filter(l => /[;{}]\s*$/.test(l) || /^[)}\]]/.test(l)).length;
      if (codeLike / lines.length >= 0.6) return '';
    }
    return null;
  }

  // Greedily claims consecutive non-blank lines (fields/paths are peeled
  // off by the caller first) as one candidate chunk. A single short line
  // only becomes its own panel for an unambiguous multi-word signal (a
  // real SQL statement, a real shell command) — a lone bare identifier
  // like `Program.cs` stays inline code instead (see isFileRef below),
  // never a whole code panel to itself.
  function tryParseCodeRun(lines, i) {
    let j = i;
    while (j < lines.length && lines[j].trim() !== '') j++;
    const chunkLines = lines.slice(i, j);
    if (!chunkLines.length) return null;
    // A bare "Label:" lead-in line directly above the real content (no
    // blank line between them — "SQL:\nSELECT ...") must not poison the
    // FIRST-LINE language check below with "SQL:" instead of the actual
    // statement. Detect on the remainder; the label itself becomes the
    // panel's caption (rendered above it — see renderUserBubbleContent).
    let caption = null, bodyLines = chunkLines;
    if (chunkLines.length >= 2 && /^[A-Za-z][A-Za-z0-9 _-]{0,30}:\s*$/.test(chunkLines[0])) {
      caption = chunkLines[0].replace(/:\s*$/, '');
      bodyLines = chunkLines.slice(1);
    }
    const chunk = bodyLines.join('\n');
    const lang = detectCodeLang(chunk);
    if (lang === null) return null;
    // A single line only becomes its own panel when a SPECIFIC language
    // matched via a strong, language-unique signal — the generic ''
    // fallback and the deliberately loose javascript/typescript heuristics
    // need a second line of corroborating evidence, or an ordinary
    // sentence that happens to end in a semicolon would turn into a panel.
    const weakOnOneLine = new Set(['', 'javascript', 'typescript']);
    if (bodyLines.length === 1 && weakOnOneLine.has(lang)) return null;
    return { block: { type: 'code', lang, content: chunk, caption }, next: j };
  }

  // A line that IS a path and nothing else — full-line anchored, same
  // Windows/POSIX shapes linkifyPaths already recognizes as a SUBSTRING
  // inside tool output (see that function below); anchoring to the whole
  // line is what makes this safe to use as "should this become its own
  // block" rather than "does this line merely mention a path".
  const BARE_PATH_LINE_RE = /^(?:[A-Za-z]:[\\/][^\s<>"'`]+\.[A-Za-z0-9]{1,8}|\/[A-Za-z][^\s<>"'`]*\.[A-Za-z0-9]{1,8})(:\d+)?$/;
  function isBarePathLine(line) {
    const t = line.trim();
    return !!t && t.length <= 400 && BARE_PATH_LINE_RE.test(t);
  }

  // RAW USER CONTENT → CONTENT BLOCKS. Shared by the sent-message bubble
  // and the composer's live preview so both ever see the same structure.
  function splitUserContentBlocks(text) {
    const lines = String(text || '').split('\n');
    const blocks = [];
    let i = 0;
    let proseBuf = [];
    const flushProse = () => {
      if (proseBuf.length) { blocks.push({ type: 'text', content: proseBuf.join('\n') }); proseBuf = []; }
    };
    while (i < lines.length) {
      const fence = /^```(\S*)\s*$/.exec(lines[i]);
      if (fence) {
        flushProse();
        let j = i + 1;
        const body = [];
        while (j < lines.length && !/^```\s*$/.test(lines[j])) { body.push(lines[j]); j++; }
        blocks.push({ type: 'code', lang: fence[1], content: body.join('\n') });
        i = j + 1; continue;
      }
      const fieldsRun = tryParseFieldsRun(lines, i);
      if (fieldsRun) { flushProse(); blocks.push(fieldsRun.block); i = fieldsRun.next; continue; }

      if (isBarePathLine(lines[i])) {
        flushProse();
        blocks.push({ type: 'path', content: lines[i].trim() });
        i++; continue;
      }
      const codeRun = tryParseCodeRun(lines, i);
      if (codeRun) { flushProse(); blocks.push(codeRun.block); i = codeRun.next; continue; }

      proseBuf.push(lines[i]);
      i++;
    }
    flushProse();
    return blocks;
  }

  // CONTENT BLOCKS → HTML for the sent bubble. Returns null when nothing
  // structured was found at all (a single 'text' block spanning the whole
  // message) so the caller falls back to its existing plain-text path
  // unchanged — the overwhelmingly common case (normal conversation) is
  // byte-for-byte what it always was.
  // A prompt typed with structure — "1. … 2. …", "- …", a "## heading", **bold** — is shown with that structure, the
  // way the composer encouraged it. Plain prose stays literal text.
  const looksStructuredProse = (t) => /^\s*(?:[-*+]|\d+[.)])\s+\S/m.test(t) || /^#{1,3}\s+\S/m.test(t) || /\*\*[^*\n]+\*\*/.test(t);
  const userProseHtml = (t, cv) => looksStructuredProse(t) ? `<div class="user-md">${renderMarkdown(t, cv)}</div>` : `<div class="user-text-block">${escapeHtml(t).replace(/\n/g, '<br>')}</div>`;
  function renderUserBubbleContent(text, cv) {
    const blocks = splitUserContentBlocks(text);
    if (blocks.length <= 1 && (blocks[0]?.type ?? 'text') === 'text') return looksStructuredProse(text) ? userProseHtml(text, cv) : null;
    return blocks.map((b) => {
      if (b.type === 'code') {
        // A stripped "SQL:"/"Query:"-style lead-in (see tryParseCodeRun)
        // renders as its own small caption directly above the panel,
        // reusing the same label styling the structured-fields block uses
        // just below — same visual language, not a second label style.
        const captionHtml = b.caption ? `<div class="user-field-label">${escapeHtml(b.caption)}</div>` : '';
        return captionHtml + renderCodeBlock(b.lang, b.content);
      }
      // Reuses linkifyPaths' own Windows/POSIX path regex + click-to-open
      // wiring (data-open-path, bound once at document level below) —
      // same clickable path treatment tool output already gets, not a
      // second one.
      if (b.type === 'path') return `<div class="user-path-line">${linkifyPaths(escapeHtml(b.content))}</div>`;
      if (b.type === 'fields') {
        return `<div class="user-fields">${b.items.map(f =>
          `<div class="user-field-row"><span class="user-field-label">${escapeHtml(f.label)}</span><span class="user-field-value">${escapeHtml(f.value)}</span></div>`
        ).join('')}</div>`;
      }
      // Plain prose segment — same literal-text treatment the bubble has
      // always used, just as an explicit block instead of the whole
      // bubble's textContent.
      return userProseHtml(b.content, cv);
    }).join('');
  }
  window.__kryexSplitUserContentBlocks = splitUserContentBlocks;
  window.__kryexRenderUserContent = renderUserBubbleContent;

  // sentAtEpochSec: when this message was actually sent (epoch seconds).
  // Only ever known for a LIVE send (the runTurn call site passes
  // Math.floor(Date.now()/1000) at the exact moment of send) — the
  // historical-hydration call site has no reliable per-message send time
  // to hand it yet, so old reopened messages simply show no time badge
  // (same as before this existed) rather than the actively wrong "Just
  // now" a naive Date.now() fallback here would show for a months-old
  // message on every reopen.
  function appendUserCell(cv, text, attachments, sentAtEpochSec) {
    clearEmptyState(cv);   // a real turn is starting — the placeholder never lingers
    const div = document.createElement('div');
    div.className = 'cell-user';
    div.innerHTML = `
      <div class="user-wrap">
        <div class="bubble"><div class="bubble-content"></div></div>
        <div class="user-actions">
          <span class="num sent-when" style="display:none"></span>
          <button class="uact uact-pin" data-tip="Pin — survives compression" data-tip-js="1"><svg class="ico ico-xs"><use href="#i-pin"/></svg></button>
          <button class="uact uact-copy" data-tip="Copy" data-tip-js="1"><svg class="ico ico-xs"><use href="#i-copy"/></svg></button>
          <button class="uact uact-edit" data-tip="Edit" data-tip-js="1"><svg class="ico ico-xs"><use href="#i-pencil"/></svg></button>
        </div>
      </div>`;
    // Same "X ago" + exact-timestamp-on-hover treatment the assistant
    // reply already gets (applyTurnWhen/fmtRelativeTime/fmtExactTimestamp
    // above) — sits inside .user-actions so it shares that row's existing
    // hover-reveal (.cell-user:hover .user-actions) for free, no separate
    // opacity rule needed. data-ts is what refreshRelativeTimes' shared
    // interval finds to keep this ticking live, same as the assistant's.
    if (sentAtEpochSec) {
      const whenEl = div.querySelector('.sent-when');
      const rel = fmtRelativeTime(sentAtEpochSec);
      if (whenEl && rel) {
        whenEl.textContent = rel;
        whenEl.dataset.ts = sentAtEpochSec;
        whenEl.setAttribute('data-tip', fmtExactTimestamp(sentAtEpochSec));
        whenEl.setAttribute('data-tip-js', '1');
        whenEl.style.display = '';
      }
    }
    const bubble = div.querySelector('.bubble');
    // The actual message content lives in this inner wrapper, never
    // directly in .bubble — that's what lets the collapsed-message fade
    // (chat-actions.js's clampBubble, .bubble-content.clamped in
    // components.css) mask just the text while .bubble's own border and
    // background stay fully solid. See that CSS rule's own comment for
    // why masking .bubble itself was the bug.
    const bubbleContent = div.querySelector('.bubble-content');
    const { quote, body } = splitLeadingQuote(text);
    // The RAW text always lives in data-raw-text, regardless of which path
    // below renders it — chat-actions.js's Copy/Edit/Pin (bubbleText())
    // reads this first, falling back to .textContent only for old static
    // markup that never went through here. Without this, Copy/Edit on a
    // structured message would return the code panel's own header/gutter
    // text mixed in with the real content instead of what was actually
    // typed — exactly what "copy must return the ORIGINAL raw content"
    // (and "never change message semantics") rules out. Lives on .bubble
    // itself (the stable, addressable element chat-actions.js already
    // queries), not the inner content wrapper.
    bubble.dataset.rawText = body;
    const structuredHtml = renderUserBubbleContent(body, cv);
    if (structuredHtml) {
      bubbleContent.innerHTML = structuredHtml;
      bubble.classList.add('structured');
    } else {
      bubbleContent.textContent = body;   // textContent: safe, preserves literal text
    }
    // The quoted passage sits ABOVE the bubble as its own block — same
    // placement rule as the attachment chips below (a sibling inserted
    // before the bubble inside the right-aligned .user-wrap column), so
    // "what this refers to" reads as context attached to the prompt rather
    // than as part of what the user typed.
    if (quote) {
      const q = document.createElement('div');
      q.className = 'sent-quote';
      q.innerHTML = `<svg class="ico ico-xs sent-quote-ico"><use href="#i-quote"/></svg><span class="sent-quote-text"></span>`;
      q.querySelector('.sent-quote-text').textContent = quote;
      bubble.parentNode.insertBefore(q, bubble);
    }
    // Attachment chips render as their own row ABOVE the bubble (a sibling
    // inserted before it inside .user-wrap, which is a right-aligned flex
    // column) — attachments sit on top of the prompt box, not padded inside
    // it, matching how the composer's own staging tray now works. Rendered
    // by attachments.js so the sent chip and the composer chip can never
    // drift apart.
    if (attachments?.length) {
      window.__kryexAttachments?.renderSentChips(div.querySelector('.user-wrap'), bubble, attachments);
    }
    cv.inner.appendChild(div);
    // clamp long prompts (fade + See more) and reflect any existing pin —
    // both owned by chat-actions.js so the wiring is shared with the demo.
    window.__kryexClampBubble?.(bubble);
    window.__kryexReflectPinned?.();
    scrollToBottom(cv);
    window.__kryexRefreshPromptRail?.(cv);
  }

  // Cells are built as a sequence of BLOCKS in true arrival order — text and
  // tool-groups alternate exactly as the agent actually interleaves them
  // (explore → explain → edit → explain, etc). Each event either continues
  // the current block (more text_chunks into the same paragraph, more
  // tool_calls into the same group) or opens a new one, always inserted
  // immediately before the trailing turn-meta so DOM order === arrival order.
  function appendAssistantCell(cv) {
    const div = document.createElement('div');
    div.className = 'cell-assistant';
    div.innerHTML = `
      <div class="turn-meta" style="display:none">
        <!-- Default/plain glyph — every cell starts this way. Only ONE
             cell across the whole conversation ever gets the real animated
             companion character mounted into it instead: the single most
             recent assistant turn (see companion.js's mountLive/
             onTurnFinalized/onHistoryLoaded) — everything older stays
             this plain spark. -->
        <span class="spark"><svg class="ico ico-sm ico-fill"><use href="#i-spark"/></svg></span>
        <span class="num turn-timer">0s</span>
        <span class="sep turn-tokens-sep" style="display:none">·</span>
        <span class="num turn-tokens" style="display:none"></span>
        <span class="sep turn-retries-sep" style="display:none">·</span>
        <span class="num turn-retries" style="display:none"></span>
        <span class="sep think-sep" style="display:none">·</span>
        <span class="num think-phrase" style="display:none"></span>
        <span class="turn-model" style="display:none"></span>
        <span class="sep turn-when-sep" style="display:none">·</span>
        <span class="num turn-when" style="display:none"></span>
        <span class="turn-actions"><button class="tact tact-fork" data-tip="Fork from here: a new session with this conversation up to this reply" data-tip-js="1" aria-label="Fork from here"><svg class="ico ico-xs"><use href="#i-git-branch"/></svg></button></span>
      </div>`;
    cv.inner.appendChild(div);
    scrollToBottom(cv);
    const cell = {
      root: div,
      meta: div.querySelector('.turn-meta'),
      timer: div.querySelector('.turn-timer'),
      current: null,      // { type:'text', el, buf } | { type:'toolgroup', el, count }
      toolGroups: [],     // every tool-group created this turn — searched for row lookups
      todoCard: null,     // single card, updated in place across the whole turn
      // tool_result carries no diff (that only comes on approval_required,
      // pre-execution) — stash it here keyed by tool_id so the row can show
      // a real diff instead of a plain success string once the result lands.
      pendingDiffs: new Map(),
      conv: cv,            // back-pointer — this is what lets every cell-scoped
                            // function below reach the RIGHT conversation's
                            // state (sessionId, running, queues…) without ever
                            // touching a global.
      finalized: false,
      failed: false,        // set true by the error/quota_exceeded/soft_message
                             // handlers so finalizeTurn can classify the dot red.
    };
    // NOTE: no companion.js hook here on purpose — appendAssistantCell() is
    // shared by the genuinely-live path (runTurn, below) AND by
    // _renderHistoricalConvInner()'s reconstruction of past turns when a
    // session is reopened. The companion must only ever mount for the one
    // real in-flight turn — see the window.__kryexCompanion?.onCellCreated
    // call at runTurn's own call site instead, which is the one call site
    // that's actually live.
    cv._lastAssistantCell = cell;
    return cell;
  }

  /* ── Visible thinking ("Show thinking", show-thinking.js) ───────────────
     A model's readable thinking is its own block, placed exactly where it
     happened in the turn: before a tool call, between calls, before the
     reply. Live it streams open and faded under "Thinking"; when the model
     moves on it folds to "Thought for 8s" (a click opens it again). It is
     never part of the reply: not a .md block, not in cell.textBlocks, so
     copying, searching or exporting the answer never picks it up. Hidden
     entirely while the setting is off (html.hide-thinking).
     Thinking between tool calls (nothing written in between) lives INSIDE
     that run's tool group, as a row in its place: a run of think / call /
     think / call stays one line ("Ran 6 commands") instead of a stack of
     alternating "Thought" and "Ran 1 command" lines. Same order when open;
     the group's line says "Thinking" while it streams inside it. */
  function thinkingDurText(ms) {
    const s = Math.round((Number(ms) || 0) / 1000);
    if (!(ms > 0)) return 'Thought';
    if (s < 1) return 'Thought for a moment';
    if (s < 60) return `Thought for ${s}s`;
    const m = Math.floor(s / 60), r = s % 60;
    return r ? `Thought for ${m}m ${r}s` : `Thought for ${m}m`;
  }
  function startThinkingBlock(cell, live) {
    // Right after a tool group (nothing written since): think inside it; the group stays current, so the next
    // call joins the same group. Not a finished group sitting above the plan's checklist: live thinking belongs
    // below the checklist, and goes into the next command's group (and with it, back into that group) on its own.
    const grp = cell.current?.type === 'toolgroup' && !aboveTodo(cell, cell.current.el) ? cell.current : null;
    const el = document.createElement('div');
    el.className = 'think-block' + (grp ? ' in-group' : '') + (live ? ' live open' : '');
    el.innerHTML = `
      <button type="button" class="think-head" aria-expanded="${live ? 'true' : 'false'}">
        <span class="think-label">${live ? 'Thinking' : 'Thought'}</span>
        <svg class="ico ico-xs chev"><use href="#i-chevron-right"/></svg>
      </button>
      <div class="think-body"><div class="think-md"></div></div>`;
    const head = el.querySelector('.think-head');
    const block = { type: 'thinking', el, buf: '', t0: Date.now(), raf: 0, group: grp, painted: false };
    head.addEventListener('click', () => {
      const open = el.classList.toggle('open');
      head.setAttribute('aria-expanded', open ? 'true' : 'false');
      el.dataset.userToggled = '1';
      if (open && !block.painted) paintThinking(cell, block);   // saved thinking is turned into text when first opened
    });
    if (grp) grp.el.querySelector('.tool-group-body').appendChild(el);
    else cell.root.insertBefore(el, cell.meta);
    if (!grp) cell.current = block;
    if (live) {
      cell.liveThink = block;
      if (grp) { grp.el.classList.add('thinking'); setGroupRunning(grp.el, true); }
    }
    return block;
  }
  function paintThinking(cell, block) {
    if (block.raf) { cancelAnimationFrame(block.raf); block.raf = 0; }
    block.painted = true;
    const body = block.el.querySelector('.think-body');
    const atEnd = body.scrollHeight - body.scrollTop - body.clientHeight < 24;   // follow along unless they scrolled up
    block.el.querySelector('.think-md').innerHTML = renderMarkdown(block.buf, cell.conv);
    if (atEnd && block.el.classList.contains('live')) body.scrollTop = body.scrollHeight;
  }
  function appendThinking(cell, chunk) {
    if (!chunk) return;
    let block = cell.liveThink;
    // Something else was placed after the live block (a card, a notice): close it and open a new one here.
    // (Thinking inside a tool group keeps the group as `current`.)
    if (block && cell.current !== block && !(block.group && cell.current === block.group)) { endThinkingBlock(cell); block = null; }
    if (!block) block = startThinkingBlock(cell, true);
    block.buf += chunk;
    if (!block.raf) block.raf = requestAnimationFrame(() => { block.raf = 0; paintThinking(cell, block); });
  }
  function endThinkingBlock(cell, ms) {
    const block = cell.liveThink;
    if (!block) return;
    cell.liveThink = null;
    paintThinking(cell, block);
    block.el.classList.remove('live');
    block.el.querySelector('.think-label').textContent = thinkingDurText(ms ?? (Date.now() - block.t0));
    if (!block.el.dataset.userToggled) {
      block.el.classList.remove('open');
      block.el.querySelector('.think-head').setAttribute('aria-expanded', 'false');
    }
    if (!block.buf.trim()) block.el.remove();          // nothing readable came back: leave no empty block
    if (cell.current === block) cell.current = null;
    if (block.group) {
      block.group.el.classList.remove('thinking');
      if (!groupHasActiveRow(block.group.el)) setGroupRunning(block.group.el, false);
    }
    placeTodoSoon(cell);
  }
  function addHistoricalThinking(cell, segs) {
    for (const t of segs) {
      if (!t || typeof t.text !== 'string' || !t.text.trim()) continue;
      const block = startThinkingBlock(cell, false);
      block.buf = t.text;                                // turned into text when opened (paintThinking)
      block.el.querySelector('.think-label').textContent = thinkingDurText(t.ms);
    }
  }

  function currentTextBlock(cell) {
    if (cell.liveThink) endThinkingBlock(cell);
    if (cell.current?.type === 'text') return cell.current;
    const el = document.createElement('div');
    el.className = 'md';
    cell.root.insertBefore(el, cell.meta);
    cell.current = { type: 'text', el, buf: '' };
    return cell.current;
  }

  function currentToolGroup(cell) {
    if (cell.liveThink) endThinkingBlock(cell);
    // A finished group above the plan's checklist isn't reopened: the new command runs in its own group BELOW the
    // checklist and merges back into that group when it finishes (mergeSettledGroups).
    if (cell.current?.type === 'toolgroup' && !aboveTodo(cell, cell.current.el)) return cell.current;
    const g = document.createElement('div');
    // Collapsed by default — the run shows as ONE naked shimmering line;
    // the detail card only exists once the user clicks the line open.
    g.className = 'tool-group';
    g.innerHTML = `
      <button class="tool-group-head running">
        <span class="tg-spin" aria-hidden="true"></span>
        <span class="summary"></span>
        <span class="count num"></span>
        <span class="tg-elapsed num"></span>
        <svg class="ico ico-xs chev"><use href="#i-chevron-right"/></svg>
      </button>
      <div class="tool-group-body"></div>`;
    g.querySelector('.tool-group-head').addEventListener('click', () => {
      g.classList.toggle('open');
      g.dataset.userToggled = '1';
      // Open running rows inside draw the output that arrived while the group was closed (renderLiveOut).
      if (g.classList.contains('open')) {
        g.querySelectorAll('.tool-row.open').forEach(r => { const live = liveCmd.get(r); if (live?.stale) renderLiveOut(r, live); });
      }
    });
    g.dataset.since = String(Date.now());
    cell.root.insertBefore(g, cell.meta);
    cell.current = { type: 'toolgroup', el: g, count: 0 };
    cell.toolGroups.push(g);
    // Thinking right before this call, with nothing placed after it, becomes the new group's first row -- read from
    // the page itself, so a live turn and the same turn reopened come out the same.
    let lead = g.previousElementSibling;
    if (lead && lead === cell.todoCard) lead = lead.previousElementSibling;   // the checklist sits between them
    if (lead?.classList.contains('think-block') && !lead.classList.contains('in-group') && !lead.classList.contains('live')) {
      lead.classList.add('in-group');
      g.querySelector('.tool-group-body').appendChild(lead);
    }
    return cell.current;
  }

  // Toggles the running state of a tool group: the text shimmer, a small spinner and, after a few seconds, how long
  // the current step has been running ("Running the test suite · 1m 12s"), so every turn shows what it is doing now.
  // A group that starts running again restarts its clock.
  function setGroupRunning(groupEl, running) {
    const head = groupEl.querySelector('.tool-group-head');
    if (!head) return;
    const was = head.classList.contains('running');
    head.classList.toggle('running', running);
    if (running && !was) groupEl.dataset.since = String(Date.now());
    if (!running) { const t = head.querySelector('.tg-elapsed'); if (t) t.textContent = ''; }
    if (was !== running) placeTodoSoon(groupEl.parentElement?._kxCell);
    if (running) startGroupClock();
  }
  let groupClock = null;
  function startGroupClock() {
    if (groupClock) return;
    groupClock = setInterval(() => {
      const heads = document.querySelectorAll('.tool-group-head.running');
      if (!heads.length) { clearInterval(groupClock); groupClock = null; return; }
      heads.forEach((h) => {
        const since = Number(h.parentElement?.dataset.since || 0);
        const sec = since ? Math.round((Date.now() - since) / 1000) : 0;
        const t = h.querySelector('.tg-elapsed');
        if (t) t.textContent = sec >= 3 ? (sec < 60 ? `${sec}s` : `${Math.floor(sec / 60)}m ${String(sec % 60).padStart(2, '0')}s`) : '';
      });
    }, 1000);
  }

  // ── The plan's checklist inside the turn (progress-dock.js draws it) ────
  // It sits just above the turn's LIVE TAIL: the trailing run of things still happening or waiting on the person
  // (a running tool group, live thinking, a running sub-agent, a pending permission or question card). Finished
  // groups and text collect above it, the newest running command sits below it, and the turn's time · tokens line
  // (cell.meta) is always last. Re-placed whenever the turn's children change or something stops running.
  function isLiveTail(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.classList.contains('tool-group')) return !!el.querySelector(':scope > .tool-group-head.running');
    return el.matches('.think-block.live, .subagent-card.live, .approval:not(.resolved), .q-card:not(.answered)');
  }
  function placeTodo(cell) {
    const card = cell?.todoCard;
    if (!card || !card.isConnected || card.parentElement !== cell.root) return;
    let anchor = cell.meta && cell.meta.parentElement === cell.root ? cell.meta : null;
    let el = anchor ? anchor.previousElementSibling : cell.root.lastElementChild;
    while (el && (el === card || isLiveTail(el))) {
      if (el !== card) anchor = el;
      el = el.previousElementSibling;
    }
    // Already right there: touch nothing (a move is a DOM mutation, and this runs from a MutationObserver).
    if (!(anchor ? card.nextElementSibling === anchor : card === cell.root.lastElementChild)) {
      if (anchor) cell.root.insertBefore(card, anchor); else cell.root.appendChild(card);
    }
    mergeSettledGroups(cell);
  }
  // True when `el` sits above the checklist in this turn (the checklist follows it).
  function aboveTodo(cell, el) {
    const card = cell?.todoCard;
    return !!(card && el && card.parentElement === cell.root && el.parentElement === cell.root && el !== card
              && (el.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING));
  }
  // Finished command groups that end up next to each other (nothing the agent wrote between them) are ONE group:
  // the later one's rows, thinking included, move into the earlier one and its summary line covers both
  // ("Read 3 files, ran 2 commands"). With text between them they stay apart, in the order they happened.
  function mergeSettledGroups(cell) {
    const settled = (el) => el?.classList?.contains('tool-group') && !el.querySelector(':scope > .tool-group-head.running')
      && !el.querySelector('.trow-spinner');
    for (let g = cell.root.firstElementChild; g; ) {
      const next = g.nextElementSibling;
      if (settled(g) && settled(next)) { mergeGroupInto(cell, next, g); continue; }   // g may absorb the one after too
      g = next;
    }
  }
  function mergeGroupInto(cell, src, dst) {
    const body = dst.querySelector('.tool-group-body');
    [...src.querySelector('.tool-group-body').children].forEach((c) => body.appendChild(c));
    const a = groupStats.get(dst), b = groupStats.get(src);
    if (b) {
      if (!a) groupStats.set(dst, b);
      else {
        b.edited.forEach((x) => a.edited.add(x)); b.read.forEach((x) => a.read.add(x));
        a.ran += b.ran; a.searched += b.searched; a.other += b.other; a.add += b.add; a.del += b.del;
        Object.assign(a.catFailed, b.catFailed);
        b.catOrder.forEach((c) => { const i = a.catOrder.indexOf(c); if (i !== -1) a.catOrder.splice(i, 1); a.catOrder.push(c); });
      }
    }
    const n = body.querySelectorAll(':scope > .tool-row').length;
    dst.querySelector('.count').textContent = `${n} tool call${n === 1 ? '' : 's'}`;
    const agg = aggregateHtml(groupStats.get(dst));
    if (agg) dst.querySelector('.summary').innerHTML = agg;
    if (src.classList.contains('open')) { dst.classList.add('open'); dst.dataset.userToggled = '1'; }
    const i = cell.toolGroups.indexOf(src);
    if (i !== -1) cell.toolGroups.splice(i, 1);
    if (cell.current?.el === src) cell.current = { type: 'toolgroup', el: dst, count: n };
    src.remove();
  }
  function placeTodoSoon(cell) {
    if (!cell?.todoCard || cell._todoPlaceQueued) return;
    cell._todoPlaceQueued = true;
    queueMicrotask(() => { cell._todoPlaceQueued = false; placeTodo(cell); });
  }
  /* ONE checklist per conversation, and only while it is useful (2026-11-05). A turn that finishes with every step
     done drops its card (the plan stays in the Plan pane). A turn that ends with steps left -- the agent asked a
     question, was stopped, failed -- keeps it until the person answers; the next turn then carries it along instead
     of leaving a copy behind in every earlier reply. */
  const TODO_FINISHED = new Set(['done', 'completed', 'cancelled', 'canceled', 'skipped']);
  function todoFinished(state) {
    const items = state?.items || [];
    return !items.length || items.every((i) => TODO_FINISHED.has(String(i?.status || '').toLowerCase()));
  }
  function dropTodoCard(cell) {
    if (!cell) return;
    cell.todoCard?.remove();
    cell.todoCard = null;
    cell.todoState = null;
    if (cell.conv && cell.conv._todoCell === cell) cell.conv._todoCell = null;
  }
  // Moves the conversation's unfinished checklist into `cell` (the newest turn); a finished one is dropped.
  function carryTodo(cv, cell) {
    const from = cv?._todoCell;
    if (!from || from === cell) return;
    const state = from.todoState;
    dropTodoCard(from);
    if (!state || todoFinished(state)) return;
    upsertTodoCard(cell, state);
  }
  // A reopened conversation follows the same rule as a live one: a finished plan shows no card; an unfinished one
  // sits in the newest reply (where the live conversation would have carried it).
  function settleTodoAfterHistory(cv) {
    const c = cv?._todoCell;
    if (!c) return;
    if (todoFinished(c.todoState)) { dropTodoCard(c); return; }
    const last = cv._lastAssistantCell;
    if (last && last !== c) carryTodo(cv, last);
  }
  function renderTodoCard(cell) {
    const t = cell.todoState || { items: [], note: '' };
    window.__kryexTodoCard?.render(cell.todoCard, { items: t.items, note: t.note, live: !cell.finalized && !!cell.conv?.running });
  }
  function groupHasActiveRow(groupEl) {
    return !!groupEl.querySelector('.trow-spinner');
  }

  // Each row is expandable: click the head to reveal Input (always) and
  // Output/diff (once the result lands). `rowState` carries what we need to
  // render Output later without re-deriving it from the DOM.
  const rowState = new WeakMap();    // row element -> { name, args }
  const groupStats = new WeakMap();  // group element -> aggregate counters

  // ── Shared static tool-row renderer ─────────────────────────────────────
  // Builds the EXACT same .tool-row markup addToolCall uses for the main
  // transcript, but for an already-known (name, args, result) triple
  // instead of a live streaming call — used by the Sub-agents dock panel
  // (panels.js) to render a sub-agent's tool history with the identical
  // design the main chat page uses, per explicit instruction: no separate
  // "agent page" visual language for tool calls, same component everywhere.
  /* A run_command call's Input section used to just be the generic
     {"command": "..."} JSON dump every other tool gets — technically
     correct, but the one thing a user actually wants to DO with a command
     (run it themselves, open it for review first, copy it) had no way in.
     Same markup wherever a run_command row renders — live main-chat rows
     (addToolCall) and static rows (buildStaticToolRowHtml: side chat,
     history replay, the sub-agent panel) — via this one shared builder,
     never a second copy that could drift. Click handling is delegated
     globally (see the [data-cmd-run]/[data-cmd-open]/[data-cmd-copy]
     listener below), so it works no matter which of those containers the
     row ends up in. */
  /* Binary/flag/string/chain-operator coloring for a shell command line —
     NOT full bash syntax highlighting (that's window.__kryexHighlightCode,
     unchanged, still what a real multi-line script gets). This is
     deliberately narrow: a command chip or a one-line code block is read
     left-to-right as "run WHAT, with WHICH options", and a flat single
     color for the whole line made that structure invisible ("npm install"
     read as one grey blob, not "run npm" + "with arg install"). Reuses the
     app's existing --tok-* palette (the file viewer's own token colors)
     rather than inventing new ones, so this reads as the same syntax
     language, not a second one. */
  // Tokenized quote-aware (a quoted string containing spaces or | ; && stays
  // ONE string token, instead of being split mid-string). Roles:
  // program (.cmd-bin), flag (.cmd-flag), string (.cmd-str), chain
  // operator (.cmd-op), variable / NAME= assignment (.cmd-var).
  function colorizeShellCommand(cmd) {
    if (!cmd) return '';
    const TOKEN_RE = /\s+|&&|\|\||[;|]|"(?:[^"\\]|\\.)*"?|'[^']*'?|&|[^\s"';|&]+/g;
    const varsIn = (s) => escapeHtml(s).replace(/(\$\{?[A-Za-z_][\w]*\}?|\$[?!#@*$0-9]|%[A-Za-z_][\w]*%)/g, '<span class="cmd-var">$1</span>');
    let html = '';
    let atSegmentStart = true;
    let glued = false;   // previous token was a NAME= with no space after it
    for (const tok of String(cmd).match(TOKEN_RE) || []) {
      if (/^\s+$/.test(tok)) { html += tok; glued = false; continue; }
      if (/^(?:&&|\|\||[;|&])$/.test(tok)) {
        html += `<span class="cmd-op">${escapeHtml(tok)}</span>`;
        atSegmentStart = true; glued = false;
        continue;
      }
      if (tok[0] === '"' || tok[0] === "'") {
        // A quoted program path ("C:\...\python.exe" -m ...) is still the program.
        const cls = (atSegmentStart && !glued) ? 'cmd-bin' : 'cmd-str';
        html += `<span class="${cls}">${escapeHtml(tok)}</span>`;
        if (!glued) atSegmentStart = false;
        glued = false;
        continue;
      }
      const assign = atSegmentStart && /^([A-Za-z_][\w]*=)(.*)$/.exec(tok);
      if (assign) {
        // SP="..." / NODE_ENV=prod npm start — the program comes AFTER this.
        html += `<span class="cmd-var">${escapeHtml(assign[1])}</span>${varsIn(assign[2])}`;
        glued = !assign[2];
        continue;
      }
      glued = false;
      if (atSegmentStart) {
        html += `<span class="cmd-bin">${escapeHtml(tok)}</span>`;
        atSegmentStart = false;
      } else if (/^-{1,2}[A-Za-z][\w-]*/.test(tok) || /^\/[A-Za-z]$/.test(tok)) {
        html += `<span class="cmd-flag">${escapeHtml(tok)}</span>`;
      } else {
        html += varsIn(tok);
      }
    }
    return html;
  }

  /* ANSI SGR colours (\x1b[36m … \x1b[0m) from real command output —
     rendered as colour classes instead of showing the raw escape bytes.
     Every other escape (cursor moves, clear-line, OSC titles) is stripped.
     Text chunks are escaped + path-linked BEFORE wrapping, so the link
     regex never sees span markup. */
  const _ANSI_FG = { 30: 'k', 31: 'r', 32: 'g', 33: 'y', 34: 'b', 35: 'm', 36: 'c', 37: 'w',
    90: 'K', 91: 'R', 92: 'G', 93: 'Y', 94: 'B', 95: 'M', 96: 'C', 97: 'W' };
  function ansiToHtml(text) {
    const s = String(text || '')
      .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '')            // OSC (window title etc.)
      .replace(/\x1b\[[0-9;?]*[A-Za-ln-z]/g, '')                    // non-colour CSI
      .replace(/\x1b[()][A-Za-z0-9]/g, '');                         // charset switches
    let fg = null, bold = false, dim = false, out = '', last = 0;
    const open = () => {
      const cls = [fg && fg.length === 1 ? `ax-${fg}` : '', bold ? 'ax-bold' : '', dim ? 'ax-dim' : ''].filter(Boolean).join(' ');
      const style = fg && fg.length > 1 ? ` style="color:${fg}"` : '';
      return (cls || style) ? `<span${cls ? ` class="${cls}"` : ''}${style}>` : '';
    };
    const chunk = (t) => { if (!t) return; const o = open(); out += o + linkifyPaths(escapeHtml(t)) + (o ? '</span>' : ''); };
    const re = /\x1b\[([0-9;]*)m/g;
    let m;
    while ((m = re.exec(s))) {
      chunk(s.slice(last, m.index));
      last = re.lastIndex;
      const codes = (m[1] === '' ? '0' : m[1]).split(';').map(Number);
      for (let i = 0; i < codes.length; i++) {
        const c = codes[i];
        if (c === 0) { fg = null; bold = false; dim = false; }
        else if (c === 1) bold = true;
        else if (c === 2) dim = true;
        else if (c === 22) { bold = false; dim = false; }
        else if (c === 39) fg = null;
        else if (_ANSI_FG[c]) fg = _ANSI_FG[c];
        else if (c === 38 && codes[i + 1] === 2 && codes.length >= i + 5) {
          const [r, g, b] = codes.slice(i + 2, i + 5).map(v => Math.max(0, Math.min(255, v | 0)));
          fg = `rgb(${r},${g},${b})`; i += 4;
        } else if (c === 38 && codes[i + 1] === 5) {
          const n = codes[i + 2] | 0;
          fg = n < 8 ? _ANSI_FG[30 + n] : n < 16 ? _ANSI_FG[90 + n - 8] : null; i += 2;
        }
      }
    }
    chunk(s.slice(last));
    return out.replace(/\x1b/g, '');
  }

  /* run_command's result: the backend's first line ("[OK] exit_code=0  ·
     elapsed=4.1s  ·  typical: ~8.5s") becomes a quiet status line
     ("exit 0 · 4.1s · typical ~8.5s") instead of sitting inside the output
     itself; the output below is neutral text (with any real ANSI colours),
     red only when the command failed. Same builder for the live row and
     every static one (history replay, side chat, sub-agent panel). */
  function buildCommandOutputHtml(resultText, isError) {
    let text = String(resultText || '');
    let meta = '';
    let failed = !!isError;
    const head = /^\[(OK|FAILED)\]\s*exit_code=(-?\d+)([^\n]*)\n?/.exec(text);
    if (head) {
      if (head[1] === 'FAILED') failed = true;
      const rest = head[3].split(/\s+·\s+/).map(x => x.trim()).filter(Boolean)
        .map(x => x.replace(/^elapsed=/, '').replace(/^typical:\s*~?/, 'typical ~'));
      meta = [`exit ${head[2]}`, ...rest].join(' · ');
      text = text.slice(head[0].length).replace(/^\n+/, '');
    }
    const body = text.trim()
      ? `<pre class="trow-term${failed ? ' err' : ''}">${ansiToHtml(text)}</pre>`
      : `<pre class="trow-term trow-term-empty">(no output)</pre>`;
    const metaHtml = meta ? `<div class="trow-term-meta${failed ? ' err' : ''}">${escapeHtml(meta)}</div>` : '';
    return `<div class="trow-term-wrap">${body}${metaHtml}</div>`;
  }

  /* Structured result views for the lookup tools (search_tools,
     search_code, list_files, directory_tree, list_skills, search_skills).
     DISPLAY ONLY — parses the exact text the backend already returns (the
     model still gets that same text). Returns '' whenever the text isn't
     in the expected shape (errors, "No matches", aborted searches), so the
     caller falls back to the existing plain view — never a blank or broken
     row. Live rows only ever get a 500-char preview, so every view says
     plainly when part of the list wasn't shown. */
  const _RES_TOOLS = new Set(['search_tools', 'search_code', 'list_files', 'directory_tree', 'list_skills', 'search_skills']);
  function _resFoot(text) { return text ? `<div class="tres-foot">${escapeHtml(text)}</div>` : ''; }
  function _resPathAttrs(path, line, repoRoot) {
    const spec = line ? `${path}:${line}` : path;
    return ` data-open-path="${escapeHtml(spec)}"${repoRoot ? ` data-repo-root="${escapeHtml(repoRoot)}"` : ''} title="Open ${escapeHtml(spec)}"`;
  }
  function _resIconFor(toolName) {
    if (/^browser_/.test(toolName)) return 'i-globe';
    if (/background/.test(toolName)) return 'i-activity';
    if (toolName === 'web_research') return 'i-search';
    if (toolName === 'delegate_task') return 'i-user';
    if (toolName === 'ask_questions') return 'i-chat';
    return 'i-box';
  }
  function _highlightMatch(text, pattern) {
    const safe = escapeHtml(text);
    if (!pattern) return safe;
    let re;
    try { re = new RegExp(pattern, 'gi'); } catch { re = new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'); }
    let out = '', last = 0, m, guard = 0;
    while ((m = re.exec(text)) && guard++ < 50) {
      if (!m[0]) { re.lastIndex++; continue; }
      out += escapeHtml(text.slice(last, m.index)) + `<mark class="tres-hit">${escapeHtml(m[0])}</mark>`;
      last = m.index + m[0].length;
    }
    return last ? out + escapeHtml(text.slice(last)) : safe;
  }
  function buildToolResultViewHtml(name, args, resultText, isError, opts) {
    if (isError || !_RES_TOOLS.has(name)) return '';
    let text = String(resultText || '');
    const truncated = /\.\.\.$/.test(text) && (opts?.fullLen || 0) > text.length - 3;
    if (truncated) text = text.slice(0, -3);
    const repoRoot = opts?.repoRoot || '';
    try {
      if (name === 'search_tools' || name === 'search_skills' || name === 'list_skills') {
        const head = name === 'list_skills'
          ? /^\[list_skills\] (\d+) skill\(s\)/.exec(text)
          : new RegExp(`^\\[${name}\\] Found (\\d+) match`).exec(text);
        if (!head) return '';
        const total = Number(head[1]);
        const items = [];
        for (const ln of text.split('\n').slice(1)) {
          const it = /^\s+- (.+?)(?: \[(\w+)\])?: (.*)$/.exec(ln);   // skill names may contain spaces (organization skills)
          if (it) items.push({ name: it[1], scope: it[2] || '', desc: it[3] });
        }
        if (!items.length) return '';
        // A cut-off last line (live preview) is dropped rather than shown half-written.
        if (truncated && items.length) items.pop();
        const isSkill = name !== 'search_tools';
        const title = name === 'search_tools'
          ? `Loaded ${total} tool${total === 1 ? '' : 's'} for this conversation`
          : name === 'list_skills' ? `${total} skill${total === 1 ? '' : 's'} available`
          : `${total} matching skill${total === 1 ? '' : 's'}`;
        const rows = items.map(it => `<div class="tres-row">
            <svg class="ico ico-sm tres-ico"><use href="#${isSkill ? 'i-spark' : _resIconFor(it.name)}"/></svg>
            <span class="tres-name">${escapeHtml(it.name)}</span>
            ${it.scope ? `<span class="tres-chip">${escapeHtml(it.scope)}</span>` : ''}
            <span class="tres-desc">${escapeHtml(it.desc.replace(/\.$/, ''))}</span>
          </div>`).join('');
        const more = total > items.length ? `+${total - items.length} more` : '';
        return `<div class="tres">
          <div class="tres-head">${escapeHtml(title)}</div>
          <div class="tres-list">${rows}</div>${_resFoot(more)}
        </div>`;
      }
      if (name === 'search_code') {
        const lines = text.split('\n');
        const notes = [];
        const byFile = new Map();
        for (const ln of lines) {
          if (!ln) continue;
          if (/^\[(showing first|Search incomplete)/.test(ln)) { notes.push(ln.replace(/^\[|\]$/g, '')); continue; }
          const m = /^(.+?):(\d+): ?(.*)$/.exec(ln);
          if (!m || /^[A-Za-z]$/.test(m[1])) return '';
          if (!byFile.has(m[1])) byFile.set(m[1], []);
          byFile.get(m[1]).push({ line: m[2], code: m[3] });
        }
        if (!byFile.size) return '';
        if (truncated) {
          const lastFile = [...byFile.keys()].pop();
          byFile.get(lastFile).pop();
          if (!byFile.get(lastFile).length) byFile.delete(lastFile);
        }
        const hits = [...byFile.values()].reduce((n, a) => n + a.length, 0);
        const pattern = args?.pattern || '';
        const files = [...byFile.entries()].map(([path, rows]) => `<div class="tres-file">
            <button class="tres-file-head"${_resPathAttrs(path, '', repoRoot)}>
              <svg class="ico ico-sm tres-ico"><use href="#i-file"/></svg>
              <span class="tres-path">${escapeHtml(path)}</span>
              <span class="tres-count">${rows.length}</span>
            </button>
            ${rows.map(r => `<button class="tres-hitrow"${_resPathAttrs(path, r.line, repoRoot)}>
              <span class="tres-ln">${escapeHtml(r.line)}</span><code class="tres-code">${_highlightMatch(r.code.trim() ? r.code : ' ', pattern)}</code>
            </button>`).join('')}
          </div>`).join('');
        const title = `${truncated ? 'First ' : ''}${hits} match${hits === 1 ? '' : 'es'} in ${byFile.size} file${byFile.size === 1 ? '' : 's'}`;
        const foot = [truncated ? 'More results not shown here' : '', ...notes].filter(Boolean).join(' · ');
        return `<div class="tres">
          <div class="tres-head">${escapeHtml(title)}</div>
          <div class="tres-files">${files}</div>${_resFoot(foot)}
        </div>`;
      }
      if (name === 'list_files') {
        const paths = text.split('\n').filter(Boolean);
        if (!paths.length || paths.some(p => /^\[|^No files matching/.test(p))) return '';
        if (truncated) paths.pop();
        const rows = paths.map(p => {
          const i = Math.max(p.lastIndexOf('/'), p.lastIndexOf('\\'));
          const dir = i >= 0 ? p.slice(0, i + 1) : '';
          const base = i >= 0 ? p.slice(i + 1) : p;
          return `<button class="tres-row tres-fileitem"${_resPathAttrs(p, '', repoRoot)}>
            <svg class="ico ico-sm tres-ico"><use href="#i-file"/></svg>
            <span class="tres-name">${escapeHtml(base)}</span><span class="tres-dir">${escapeHtml(dir)}</span>
          </button>`;
        }).join('');
        const n = paths.length;
        return `<div class="tres">
          <div class="tres-head">${truncated ? 'First ' : ''}${n} file${n === 1 ? '' : 's'}</div>
          <div class="tres-list">${rows}</div>${_resFoot(truncated ? 'More files not shown here' : '')}
        </div>`;
      }
      if (name === 'directory_tree') {
        const lines = text.split('\n');
        if (!lines.length || /^\[|is a file, not a directory/.test(lines[0])) return '';
        if (truncated) lines.pop();
        const body = lines.map(ln => {
          const m = /^([│ ]*(?:[├└]── )?)(.*)$/.exec(ln);
          const isDir = /\/$/.test(m[2]);
          return `<span class="tres-tree-guide">${escapeHtml(m[1])}</span><span class="${isDir ? 'tres-tree-dir' : 'tres-tree-file'}">${escapeHtml(m[2])}</span>`;
        }).join('\n');
        return `<div class="tres"><pre class="tres-tree">${body}</pre>${_resFoot(truncated ? 'More entries not shown here' : '')}</div>`;
      }
    } catch { return ''; }
    return '';
  }

  // Which arg key(s) shortTarget() already consumed for THIS tool's own
  // head-line target text — dropped before flattening so the Input section
  // never repeats the exact same fact the row's own title already shows
  // (same "don't repeat the same fact twice" rule the sandbox-escape
  // approval card fix established for its own redundant path line).
  const _TARGET_KEYS = {
    read_file: ['path'], edit_file: ['path'], write_file: ['path'],
    list_files: ['path'], directory_tree: ['path'],
    search_code: ['pattern'], web_research: ['query'],
  };

  // Real user feedback (Claude Code parity request): every tool NOT
  // special-cased below used to show its Input as a raw
  // `JSON.stringify(args, null, 2)` dump — the exact same unpolished
  // pattern formatApprovalArgsHtml already fixed for approval cards, now
  // applied to the ordinary post-approval tool-call row too, via the SAME
  // flattenArgsToRows algorithm (never a second hand-kept copy). Returns
  // '' when there's nothing left worth its own Input section — no args at
  // all, or every arg was the one already consumed by the head line.
  function formatToolArgsHtml(name, args) {
    // edit_file / write_file: the diff (rendered separately, see the
    // "Change" section below) already tells the whole story — old_string,
    // new_string and reason dumped here on top of it was the exact
    // duplicate the raw-JSON cleanup was supposed to kill, just moved to
    // clean rows instead of braces (real user bug report: "old string /
    // new string ... it should stay the same" — this fallback path was
    // never supposed to fire for these two tools in the first place).
    if (name === 'edit_file' || name === 'write_file') return '';
    const a = { ...(args || {}) };
    for (const k of (_TARGET_KEYS[name] || [])) delete a[k];
    if (!Object.keys(a).length) return '';
    const lines = flattenArgsToRows(a, { row: 'trow-arg', key: 'trow-arg-key', val: 'trow-arg-val' });
    if (!lines.length) return '';
    // Real user feedback: the "Input" section label read as redundant —
    // the tool row's own head already says what this is (e.g. "Read
    // Program.cs"), so a generic "Input" caption above rows that are
    // already individually labeled (REASON, etc.) added a word without
    // adding information. Removed; the rows speak for themselves.
    return `<div class="cmd trow-args">${lines.join('')}</div>`;
  }

  function buildCommandChipHtml(cmd) {
    const safe = escapeHtml(cmd || '');
    return `<div class="trow-cmd">
      <code class="trow-cmd-text">${colorizeShellCommand(cmd)}</code>
      <div class="trow-cmd-actions">
        <button class="trow-cmd-btn" data-cmd-run="${safe}" title="Run in terminal"><svg class="ico ico-sm"><use href="#i-play"/></svg></button>
        <button class="trow-cmd-btn" data-cmd-open="${safe}" title="Open in terminal"><svg class="ico ico-sm"><use href="#i-external"/></svg></button>
        <button class="trow-cmd-btn" data-cmd-copy="${safe}" title="Copy"><svg class="ico ico-sm"><use href="#i-copy"/></svg></button>
      </div>
    </div>`;
  }

  // A static row (Sub-agents panel, side chat) starts COLLAPSED and its body -- highlighted file contents, command
  // output, search views -- is built only when it's opened (ensureStaticRowBody): rows used to be built open, with
  // every body rendered up front, and rebuilt on every sub-agent event, so they kept opening by themselves and a
  // busy sub-agent could freeze the app. The row carries its own data (data-static), so it can be rebuilt any time.
  function staticToolRowBodyHtml(name, args, resultText, isError) {
    const isRead = name === 'read_file';
    const hasResult = resultText !== undefined && resultText !== null;
    const isCmd = name === 'run_command';
    const readParsed = (isRead && hasResult && !isError) ? parseReadFileResult(String(resultText)) : null;
    const inputHtml = isCmd ? buildCommandChipHtml(args?.command) : formatToolArgsHtml(name, args);
    const wrParsed = (name === 'web_research' && hasResult && !isError)
      ? parseWebResearchResult(String(resultText)) : null;
    let outputHtml = '';
    if (hasResult) {
      const view = (!isRead && !wrParsed?.sources?.length && !isCmd) ? buildToolResultViewHtml(name, args, resultText, isError) : '';
      outputHtml = isRead
        ? `<div class="trow-section">${buildReadFileResultHtml(args?.path || '', String(resultText), !!isError, undefined, '', readParsed)}</div>`
        : (wrParsed?.sources?.length)
        ? `<div class="trow-section">${buildWebResearchResultHtml(wrParsed)}</div>`
        : isCmd
        ? `<div class="trow-section">${buildCommandOutputHtml(resultText, isError)}</div>`
        : view
        ? `<div class="trow-section">${view}</div>`
        : `<div class="trow-section">
            <pre class="trow-pre${isError ? ' err' : ''}">${linkifyPaths(escapeHtml(String(resultText)))}</pre>
          </div>`;
    }
    return `${inputHtml ? `<div class="trow-section${isCmd ? ' trow-cmd-section' : ''}">${inputHtml}</div>` : ''}${outputHtml}`;
  }
  function buildStaticToolRowHtml(name, args, resultText, isError) {
    const v = TOOL_VERB[name] || { ing: `Using ${name}`, done: `Used ${name}` };
    const hasResult = resultText !== undefined && resultText !== null;
    const isCmd = name === 'run_command';
    const range = (name === 'read_file' && hasResult && !isError) ? parseReadFileResult(String(resultText)) : null;
    const target = (range && range.rangeStart != null)
      ? `${baseName(args?.path || '')} (${range.rangeStart}–${range.rangeEnd})`
      : (shortTarget(name, args) || '');
    const statHtml = !hasResult ? `<span class="trow-stat t-stat num">running</span>`
      : isCmd && !isError ? `<span class="trow-stat t-stat num ok">done</span>` : '';
    let data = '';
    try { data = escapeHtml(JSON.stringify({ n: name, a: args ?? null, r: hasResult ? String(resultText) : null, e: !!isError })); } catch { data = ''; }
    return `<div class="tool-row" data-static="${data}">
      <button class="trow-head${isError ? ' err' : ''}">
        <span class="t-verb">${escapeHtml(hasResult ? v.done : v.ing)}</span>
        <span ${args?.path && typeof args.path === 'string'
          ? `class="t-target t-path" data-open-path="${escapeHtml(args.path)}" title="${escapeHtml(args.path)}"`
          : 'class="t-target"'}>${escapeHtml(target)}</span>
        ${statHtml}
        <svg class="ico ico-xs t-chev"><use href="#i-chevron-right"/></svg>
      </button>
      <div class="trow-body"></div>
    </div>`;
  }
  function ensureStaticRowBody(row) {
    if (!row || row.dataset.built || !row.dataset.static) return;
    try {
      const d = JSON.parse(row.dataset.static);
      row.querySelector('.trow-body').innerHTML = staticToolRowBodyHtml(d.n, d.a, d.r === null ? undefined : d.r, d.e);
      row.dataset.built = '1';
    } catch (err) {
      warn(`ensureStaticRowBody: ${err?.message || err}`);
    }
  }
  window.__kryexEnsureStaticRowBody = ensureStaticRowBody;
  window.__kryexBuildToolRowHtml = buildStaticToolRowHtml;
  window.__kryexBuildToolResultViewHtml = buildToolResultViewHtml;
  // Shared with side-chat.js for the same reason every other __kryex*
  // export here is: one parser/renderer, not a second hand-kept copy that
  // could drift (e.g. no longer preferring ev.web_sources over a truncated
  // preview the way the main transcript does).
  window.__kryexParseWebResearchResult = parseWebResearchResult;
  window.__kryexBuildWebResearchResultHtml = buildWebResearchResultHtml;
  // Shared with side-chat.js so a floating side chat renders assistant text
  // through the EXACT same markdown pipeline as the main transcript —
  // headings, tables, code blocks, file links and all — instead of a second
  // renderer that would drift from this one over time.
  window.__kryexRenderMarkdown = renderMarkdown;
  // Same reason: the side chat's streamed text was a hard innerHTML snap on
  // every chunk, with none of the tuned blur-fog word reveal the main
  // transcript uses — visibly "off" next to it. These two are pure functions
  // over a (root, block)/bufLen pair with no dependency on cell.conv, so the
  // side chat can drive its own rAF loop with them and get byte-identical
  // timing/easing instead of a second, un-tuned re-implementation.
  window.__kryexWrapWordsForReveal = wrapWordsForReveal;
  window.__kryexRevealTiming = revealTiming;
  // Same reason again: the side chat rendered every tool call as its own
  // full-size expanded-looking row, with no collapsing "N tool calls" group
  // line — a burst of 4 calls took 4x the vertical space the main
  // transcript would give it. These are the pure-text pieces behind that
  // one-line group header (live-cycling summary while running, aggregate
  // once settled); the DOM/click-wiring for the group shell itself is
  // small enough that side-chat.js builds its own (its rows come from the
  // static builder above, which has no spinner element to key "still
  // running" off of the way groupHasActiveRow does for live main-chat
  // rows — side-chat.js tracks that itself with a plain pending counter).
  window.__kryexToolVerbSummary = toolVerbSummary;
  window.__kryexAggregateHtml = aggregateHtml;
  // The side chat had NO retry/error visibility at all — a transient
  // provider failure just sat there as a stuck "Thinking" with nothing on
  // screen to say a retry was even happening, let alone how many or why.
  // retrySummary is a pure function over the same `retries` array shape the
  // backend's retry_wait/done events already carry (see turn_retries in
  // code_agent.py), so side-chat.js reuses it verbatim for the same
  // "retried 1× · 14s lost" wording instead of inventing its own phrasing.
  window.__kryexRetrySummary = retrySummary;

  // Wires the collapse/expand click on statically-rendered rows (the ones
  // built via buildStaticToolRowHtml above) — same toggle behavior as the
  // live rows in addToolCall, bound once per element via a dataset guard so
  // re-rendering the same container (e.g. the sub-agent panel re-rendering
  // on every event) never stacks duplicate listeners.
  function bindToolRowToggles(container) {
    if (!container) return;
    container.querySelectorAll('.tool-row .trow-head').forEach(head => {
      if (head.dataset.bound) return;
      head.dataset.bound = '1';
      head.addEventListener('click', (e) => {
        if (e.target.closest('[data-open-path]')) return;   // the file name opens the file, it doesn't fold the row
        const row = head.closest('.tool-row');
        ensureStaticRowBody(row);   // built the first time it's opened
        row.classList.toggle('open');
        row.dispatchEvent(new CustomEvent('kryex:row-toggled', { bubbles: true, detail: { open: row.classList.contains('open') } }));
      });
    });
  }
  window.__kryexBindToolRowToggles = bindToolRowToggles;

  function addToolCall(cell, ev) {
    const block = currentToolGroup(cell);
    const body = block.el.querySelector('.tool-group-body');
    const row = document.createElement('div');
    row.className = 'tool-row';
    row.dataset.toolId = ev.id;

    // Rows read like the group line: "Editing userModel.js" — verb +
    // BASENAME only. The full path still opens on click (data-open-path
    // carries it) and is always visible in the row's Input detail.
    const v = TOOL_VERB[ev.name] || { ing: `Using ${ev.name}`, done: `Used ${ev.name}` };
    const target = shortTarget(ev.name, ev.args);
    const fullPath = ev.args?.path || '';
    // repo_root rides on the tool_call event — stashing it alongside the
    // path is what lets a click resolve against the repo this SPECIFIC
    // call actually happened in, not whatever workspace is active now.
    const targetAttrs = fullPath
      ? ` class="t-target t-path" data-open-path="${escapeHtml(fullPath)}" data-repo-root="${escapeHtml(ev.repo_root || '')}" title="${escapeHtml(fullPath)}"`
      : ' class="t-target"';

    const isCmd = ev.name === 'run_command';
    const inputHtml = isCmd ? buildCommandChipHtml(ev.args?.command) : formatToolArgsHtml(ev.name, ev.args);
    row.innerHTML = `
      <button class="trow-head">
        <span class="t-verb">${escapeHtml(v.ing)}</span>
        <span${targetAttrs}>${escapeHtml(target)}</span>
        <span class="t-counts"></span>
        <span class="trow-fill"></span>
        <span class="trow-spinner"></span>
        <svg class="ico ico-xs t-chev"><use href="#i-chevron-right"/></svg>
      </button>
      <div class="trow-body">
        ${inputHtml ? `<div class="trow-section${isCmd ? ' trow-cmd-section' : ''}">${inputHtml}</div>` : ''}
      </div>`;
    body.appendChild(row);
    rowState.set(row, { name: ev.name, args: ev.args || {}, repoRoot: ev.repo_root || '' });
    _rowCell.set(row, cell);

    const head = row.querySelector('.trow-head');
    head.addEventListener('click', (e) => {
      if (e.target.closest('[data-open-path]')) return;   // path click opens file, doesn't toggle
      row.classList.toggle('open');
      row.dataset.userToggled = '1';                      // the live view never overrides a hand choice
      const live = liveCmd.get(row);
      if (live && row.classList.contains('open')) renderLiveOut(row, live);   // lines that arrived while it was closed
      tailTermOnce(row);
    });
    // Live output/clock only for a call that is actually running now — a
    // replayed (finalized) cell builds the same row but its result is
    // already on disk, so it must never start a ticking clock.
    if (STREAM_TOOLS.has(ev.name) && !cell.finalized) startLiveCmd(cell, row, ev.name);
    const pathEl = row.querySelector('.t-target.t-path');
    // Opens the file itself: stopping the click here (so the row doesn't fold) also kept it from ever reaching the
    // document-level [data-open-path] handler, so clicking "Wrote fetch_data.py" did nothing at all.
    pathEl?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openPath(pathEl.dataset.openPath, pathEl.dataset.repoRoot);
    });

    block.count += 1;
    block.el.querySelector('.count').textContent = `${block.count} tool call${block.count === 1 ? '' : 's'}`;
    block.el.querySelector('.summary').innerHTML = toolVerbSummary('ing', ev.name, ev.args);
    setGroupRunning(block.el, true);
    scrollToBottom(cell.conv);

    // Settings → Terminal → "Agent terminal visibility": mirror the
    // command into the read-only agent log the moment it starts, so the
    // tab shows "$ npm start" even before the first output line arrives —
    // a command that produces no output for a few seconds shouldn't look
    // like nothing happened.
    // An earlier part of a long conversation drawn on demand (_loadEarlierHistory) never mirrors: its commands are
    // older than everything already in the agent log.
    if (isCmd && !cell.conv?._histChunk) {
      // Defensively isolated: this is cosmetic (mirroring into the agent's
      // read-only log tab) and must never be able to take down tool-call
      // rendering for the row itself if something in the terminal pane's
      // state is unexpectedly off.
      try {
        // The whole mirror is silent-no-op-by-design when window.__kryexAgentTermWrite/
        // Focus are undefined (optional chaining) — which happens for real if
        // terminal.js's IIFE returned early (missing #pane-terminal/#term-tabs/
        // #term-body) and never got to assign them. That's indistinguishable
        // from "visibility setting is off" or "wrong conv" from OUT HERE
        // without this explicit check, so log it once rather than let it
        // masquerade as one of those.
        if (!window.__kryexAgentTermWrite || !window.__kryexAgentTermFocus) {
          window.kryex?.log?.('warn', '[stream] agent terminal mirror unavailable — terminal.js never registered window.__kryexAgentTermWrite/Focus (its setup likely failed to find #pane-terminal/#term-tabs/#term-body)');
        }
        window.__kryexAgentTermWrite?.(`\x1b[36m$ ${ev.args?.command || ''}\x1b[0m\r\n`, cell.conv?.convId);
        // Switch the terminal pane to the agent's own tab right as the
        // command starts — once per command, not on every output line
        // that follows (see agentTermFocus's own comment for why). Only for
        // a command starting NOW: replaying a saved conversation opened the
        // terminal pane by itself, once per old command.
        if (!cell.finalized) window.__kryexAgentTermFocus?.(cell.conv?.convId);
      } catch (e) {
        window.kryex?.log?.('error', `[stream] agent terminal mirror failed: ${e.message}`);
      }
    }
  }

  function findToolRow(cell, toolId) {
    for (const g of cell.toolGroups) {
      const row = g.querySelector(`.tool-row[data-tool-id="${CSS.escape(toolId)}"]`);
      if (row) return row;
    }
    return null;
  }

  /* ── Live command output ─────────────────────────────────────────────────
     A running run_command (and wait_for_background, which streams the same
     way) used to show nothing inside its card until the command finished —
     tool_progress only rewrote the row's title with the newest line. Now the
     card carries a live terminal tail while it runs:

       · `line`      — one completed output line, appended.
       · `partial`   — the current INCOMPLETE line (progress dots/bars),
                       replacing the trailing in-progress line until the
                       real `line` lands.
       · `heartbeat` — {elapsed_sec, idle_sec} every ~5s, so the card can say
                       "Running · 2m 14s" and warn "no output for 1m 30s"; once
                       the backend has sampled the job's process tree it also
                       carries {state, cpu_pct, quiet_sec, reason, children}:
                       "Working · CPU 34%" / amber "Idle — no output, no CPU
                       for 2m" / red-amber "Looks stuck" (bgLivenessLabel).
       · `meta`      — an empty-line progress tick: liveness only.

     The clock ticks locally every second between heartbeats so the card can
     never look frozen. State is per ROW (a WeakMap, like rowState) so
     concurrent conversations never share it. */
  const STREAM_TOOLS = new Set(['run_command', 'wait_for_background']);
  const LIVE_TAIL_LINES = 12;          // lines shown while running, before "Show all output"
  const LIVE_MAX_LINES = 5000;         // bounded buffer — a chatty build can't grow the DOM forever
  const LIVE_BG_AFTER_MS = 3000;       // "Run in background" appears once a command has run this long
  const LIVE_IDLE_WARN_SEC = 60;       // amber "no output for …" threshold
  const liveCmd = new WeakMap();       // row element -> live state
  const _rowCell = new WeakMap();      // row element -> its cell (for the approval hooks)
  const bgJobStatus = new Map();       // job_id -> {status, exit_code} from background_job_done

  // Liveness of a running command / background job (backend bg_liveness):
  // {state: working|idle|likely stuck|unknown|finished, cpu_pct, quiet_sec,
  // reason, children, interactive}. Returns {text, short, cls, title} or null
  // when there's nothing to say. Shared with panels.js (Background processes).
  function fmtQuiet(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    if (sec < 60) return `${sec}s`;
    const m = Math.floor(sec / 60);
    return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`;
  }
  function bgLivenessLabel(lv, quietOverride) {
    if (!lv || !lv.state) return null;
    const quiet = typeof quietOverride === 'number' ? quietOverride : (lv.quiet_sec || 0);
    const cpu = (typeof lv.cpu_pct === 'number' && lv.cpu_pct >= 0) ? Math.round(lv.cpu_pct) : null;
    const title = [lv.reason, lv.children ? `Processes: ${Array.isArray(lv.children) ? lv.children.join(', ') : lv.children}` : '']
      .filter(Boolean).join(' · ');
    if (lv.state === 'working') {
      const t = cpu !== null ? `Working · CPU ${cpu}%` : 'Working';
      return { text: t, short: cpu !== null ? `working · CPU ${cpu}%` : 'working', cls: 'st-working', title };
    }
    if (lv.state === 'idle') {
      return { text: `Idle — no output, no CPU for ${fmtQuiet(quiet)}`, short: `idle ${fmtQuiet(quiet)}`, cls: 'st-idle', title };
    }
    if (lv.state === 'likely stuck') {
      const inter = (lv.interactive && lv.interactive.length) ? lv.interactive[0]
        : (/interactive program \(([^)]+)\)/.exec(lv.reason || '') || [])[1];
      const t = inter ? `Looks stuck — waiting on ${inter}` : `Looks stuck — no output, no CPU for ${fmtQuiet(quiet)}`;
      return { text: t, short: 'looks stuck', cls: 'st-stuck', title };
    }
    return null;
  }
  window.__kryexBgLivenessLabel = bgLivenessLabel;

  function fmtClock(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    if (sec < 60) return `${sec}s`;
    const m = Math.floor(sec / 60), s = sec % 60;
    if (m < 60) return `${m}m ${String(s).padStart(2, '0')}s`;
    const h = Math.floor(m / 60);
    return `${h}h ${String(m % 60).padStart(2, '0')}m`;
  }

  // A progress bar redraws itself with \r — only the last frame is the truth.
  function lastCrFrame(s) {
    const str = String(s ?? '').replace(/\r\n/g, '\n').replace(/\n+$/, '');
    if (!str.includes('\r')) return str;
    const frames = str.split('\r').filter(f => f !== '');
    return frames.length ? frames[frames.length - 1] : '';
  }

  function startLiveCmd(cell, row, name) {
    if (liveCmd.has(row)) return liveCmd.get(row);
    const now = Date.now();
    const st = {
      cell, name, toolId: row.dataset.toolId,
      lines: [], partial: '', dropped: 0, gotOutput: false,
      elapsedBase: 0, elapsedAt: now,
      idleBase: 0, idleAt: now,
      eta: null,
      awaiting: false,       // an approval card is on screen for this call — not running yet
      expanded: false,       // "Show all output"
      userScrolled: false,
      bgState: '',           // '' | 'pending' | 'handed'
      live: null,            // last liveness from a heartbeat {state, cpu_pct, reason, ...}
      quietBase: 0, quietAt: now,
      autoOpened: false,
      timer: null, raf: 0, stopped: false,
    };
    liveCmd.set(row, st);
    const head = row.querySelector('.trow-head');
    const spinner = head?.querySelector('.trow-spinner');
    if (spinner && !head.querySelector('.trow-live')) {
      const chip = document.createElement('span');
      chip.className = 'trow-live num';
      spinner.before(chip);
    }
    const body = row.querySelector('.trow-body');
    const sec = document.createElement('div');
    sec.className = 'trow-section trow-live-section';
    sec.innerHTML = `<div class="trow-term-wrap trow-live-wrap">
        <pre class="trow-term trow-live-out trow-live-empty">Waiting for output…</pre>
        <div class="trow-term-meta trow-live-meta">
          <span class="trow-live-status"></span><span class="trow-live-state"></span><span class="trow-live-idle"></span>
          <span class="trow-live-gap"></span>
          <button class="trow-live-btn trow-live-more" type="button" hidden>Show all output</button>
          <button class="trow-live-btn trow-live-bg" type="button" hidden title="Keep it running as a background job and let the agent carry on">
            <svg class="ico ico-xs"><use href="#i-activity"/></svg><span>Run in background</span>
          </button>
        </div>
      </div>`;
    body?.appendChild(sec);
    st.section = sec;
    const out = sec.querySelector('.trow-live-out');
    out.addEventListener('scroll', () => {
      st.userScrolled = out.scrollTop + out.clientHeight < out.scrollHeight - 8;
    });
    sec.querySelector('.trow-live-more').addEventListener('click', (e) => {
      e.stopPropagation();
      st.expanded = !st.expanded;
      st.userScrolled = false;
      renderLiveOut(row, st);
    });
    sec.querySelector('.trow-live-bg').addEventListener('click', (e) => {
      e.stopPropagation();
      requestBackground(row, st, e.currentTarget);
    });
    st.timer = setInterval(() => tickLiveCmd(row, st), 1000);
    tickLiveCmd(row, st);
    return st;
  }

  function liveElapsed(st) { return st.elapsedBase + (Date.now() - st.elapsedAt) / 1000; }
  function liveIdle(st)    { return st.idleBase + (Date.now() - st.idleAt) / 1000; }

  function tickLiveCmd(row, st) {
    if (st.stopped) return;
    const chip = row.querySelector('.trow-live');
    const statusEl = st.section?.querySelector('.trow-live-status');
    const idleEl = st.section?.querySelector('.trow-live-idle');
    if (st.awaiting) {
      // Approval pending: nothing is running yet, so no clock — it restarts
      // from zero the moment the gate clears.
      if (chip) chip.textContent = '';
      if (statusEl) statusEl.textContent = 'Waiting for approval';
      if (idleEl) idleEl.textContent = '';
      return;
    }
    const el = liveElapsed(st);
    const idle = liveIdle(st);
    const verb = st.bgState === 'pending' ? 'Moving to background'
      : st.name === 'wait_for_background' ? 'Waiting' : 'Running';
    const idleTxt = (idle >= LIVE_IDLE_WARN_SEC && st.bgState !== 'pending') ? `no output for ${fmtClock(idle)}` : '';
    // Process-tree liveness from the heartbeat: says whether the silence is
    // a busy build ("Working · CPU 34%") or a hang ("Looks stuck").
    const lab = st.bgState === 'pending' ? null
      : bgLivenessLabel(st.live, st.live ? st.quietBase + (Date.now() - st.quietAt) / 1000 : 0);
    const stateEl = st.section?.querySelector('.trow-live-state');
    if (stateEl) {
      stateEl.textContent = lab ? ` · ${lab.text}` : '';
      stateEl.className = `trow-live-state${lab ? ' ' + lab.cls : ''}`;
      stateEl.title = lab?.title || '';
    }
    const warn = lab ? lab.cls !== 'st-working' : !!idleTxt;
    if (chip) {
      chip.textContent = fmtClock(el);
      chip.classList.toggle('idle', warn && lab?.cls !== 'st-stuck');
      chip.classList.toggle('stuck', lab?.cls === 'st-stuck');
      const why = lab ? lab.text : idleTxt;
      chip.title = why ? `Running for ${fmtClock(el)} · ${why}` : `Running for ${fmtClock(el)}`;
    }
    if (statusEl) {
      const eta = (st.eta && st.eta > el && !idleTxt) ? ` · ~${fmtClock(st.eta - el)} left` : '';
      statusEl.textContent = `${verb} · ${fmtClock(el)}${eta}`;
    }
    // Idle/stuck already say "no output"; a working-but-silent job keeps the
    // hint, in a calm colour (it's not a warning while the CPU is busy).
    const showIdle = idleTxt && (!lab || lab.cls === 'st-working');
    if (idleEl) {
      idleEl.textContent = showIdle ? ` · ${idleTxt}` : '';
      idleEl.classList.toggle('calm', !!(showIdle && lab));
    }
    // Long enough to matter: offer the background hand-off. Nothing opens by itself any more -- a row (and its
    // group) opens when the person opens it; the header keeps showing the clock and liveness meanwhile.
    if (el * 1000 >= LIVE_BG_AFTER_MS) {
      const bgBtn = st.section?.querySelector('.trow-live-bg');
      if (bgBtn && st.name === 'run_command' && !st.bgState && bgBtn.hidden && !bgBtn.dataset.shown) {
        bgBtn.hidden = false;
        bgBtn.dataset.shown = '1';
      }
    }
  }

  function scheduleLiveRender(row, st) {
    if (st.raf) return;
    const run = () => { st.raf = 0; renderLiveOut(row, st); };
    if (typeof requestAnimationFrame === 'function') st.raf = requestAnimationFrame(run);
    else { st.raf = 1; setTimeout(run, 16); }
  }

  function renderLiveOut(row, st) {
    const out = st.section?.querySelector('.trow-live-out');
    if (!out) return;
    // Lines keep buffering while the row is closed; they're drawn when it's opened (the head's click handler).
    if (!row.classList.contains('open') || !row.closest('.tool-group')?.classList.contains('open')) { st.stale = true; return; }
    st.stale = false;
    const all = st.partial ? [...st.lines, st.partial] : st.lines;
    const more = st.section.querySelector('.trow-live-more');
    if (!all.length) {
      if (more) more.hidden = true;
      return;
    }
    out.classList.remove('trow-live-empty');
    const total = all.length + st.dropped;
    const shown = st.expanded ? all : all.slice(-LIVE_TAIL_LINES);
    const note = (st.expanded && st.dropped)
      ? `<span class="trow-live-note">… ${st.dropped.toLocaleString()} earlier line${st.dropped === 1 ? '' : 's'} not kept here</span>\n` : '';
    out.innerHTML = note + ansiToHtml(shown.join('\n'));
    out.classList.toggle('expanded', st.expanded);
    if (more) {
      more.hidden = total <= LIVE_TAIL_LINES;
      more.textContent = st.expanded ? 'Show less' : `Show all output (${total.toLocaleString()} lines)`;
    }
    // Follow the tail unless the user deliberately scrolled up to read.
    if (!st.userScrolled) out.scrollTop = out.scrollHeight;
  }

  function stopLiveCmd(row, opts = {}) {
    const st = liveCmd.get(row);
    if (!st || st.stopped) return st;
    st.stopped = true;
    clearInterval(st.timer);
    if (st.raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(st.raf);
    st.raf = 0;
    row.querySelector('.trow-live')?.remove();
    if (opts.removeSection) st.section?.remove();
    return st;
  }

  function updateToolProgress(cell, ev) {
    const row = findToolRow(cell, ev.tool_use_id);
    if (!row) return;
    const name = rowState.get(row)?.name;
    if (!STREAM_TOOLS.has(name)) return;
    if (!row.querySelector('.trow-spinner')) return;      // already settled — a late event changes nothing
    const st = liveCmd.get(row) || startLiveCmd(cell, row, name);
    if (st.stopped) return;
    const now = Date.now();
    if (st.awaiting) {
      // Progress means it IS running — the gate was cleared somewhere else.
      st.awaiting = false;
      st.elapsedBase = 0; st.elapsedAt = now; st.idleBase = 0; st.idleAt = now;
    }
    if (typeof ev.elapsed_sec === 'number' && ev.elapsed_sec >= 0) { st.elapsedBase = ev.elapsed_sec; st.elapsedAt = now; }
    if (typeof ev.eta_seconds === 'number' && ev.eta_seconds > 0) st.eta = ev.eta_seconds;
    if (ev.heartbeat) {
      if (typeof ev.idle_sec === 'number' && ev.idle_sec >= 0) { st.idleBase = ev.idle_sec; st.idleAt = now; }
      if (typeof ev.state === 'string' && ev.state) {
        st.live = { state: ev.state, cpu_pct: ev.cpu_pct, reason: ev.reason || '', children: ev.children || '',
                    interactive: ev.interactive || [] };
        st.quietBase = (typeof ev.quiet_sec === 'number' && ev.quiet_sec >= 0) ? ev.quiet_sec : 0;
        st.quietAt = now;
      }
      tickLiveCmd(row, st);
      return;
    }
    if (typeof ev.partial === 'string' && !ev.line) {
      const frame = lastCrFrame(ev.partial);
      if (frame !== st.partial) {
        st.partial = frame;
        if (frame) { st.gotOutput = true; st.idleBase = 0; st.idleAt = now; }
        scheduleLiveRender(row, st);
      }
      tickLiveCmd(row, st);
      return;
    }
    if (ev.meta || typeof ev.line !== 'string') { tickLiveCmd(row, st); return; }
    // A complete line: it replaces any in-progress partial and is kept.
    st.partial = '';
    st.lines.push(lastCrFrame(ev.line));
    if (st.lines.length > LIVE_MAX_LINES) {
      const cut = st.lines.length - LIVE_MAX_LINES;
      st.lines.splice(0, cut);
      st.dropped += cut;
    }
    st.gotOutput = true;
    st.idleBase = 0; st.idleAt = now;
    if (st.live && st.live.state !== 'working') { st.live = { ...st.live, state: 'working', reason: 'producing output' }; }
    if (st.live) { st.quietBase = 0; st.quietAt = now; }
    scheduleLiveRender(row, st);
    tickLiveCmd(row, st);
    // Same line, full length, into the agent log — the card is a tail, the
    // log is meant to be the real output.
    window.__kryexAgentTermWrite?.(ev.line + '\r\n', cell.conv?.convId);
  }

  // Approval card for this call is on screen: hold the clock at "Waiting for
  // approval" (the row exists from tool_call, BEFORE the gate is answered).
  function liveCmdAwaitApproval(row) {
    const name = row && rowState.get(row)?.name;
    if (!STREAM_TOOLS.has(name)) return;
    const cell = _rowCell.get(row);
    if (!cell) return;
    const st = liveCmd.get(row) || startLiveCmd(cell, row, name);
    st.awaiting = true;
    tickLiveCmd(row, st);
  }
  function liveCmdApprovalResolved(row, approved) {
    const st = row && liveCmd.get(row);
    if (!st || st.stopped) return;
    if (!approved) { stopLiveCmd(row, { removeSection: true }); return; }
    if (!st.awaiting) return;
    const now = Date.now();
    st.awaiting = false;
    st.elapsedBase = 0; st.elapsedAt = now; st.idleBase = 0; st.idleAt = now;
    tickLiveCmd(row, st);
  }

  async function requestBackground(row, st, btn) {
    if (st.bgState || btn.disabled) return;
    const label = btn.querySelector('span');
    btn.disabled = true;
    if (label) label.textContent = 'Moving…';
    const fail = (msg) => {
      btn.disabled = false;
      if (label) label.textContent = 'Run in background';
      window.__kryexToast?.(msg || "Couldn't move this command to the background.", { level: 'warn', duration: 5000 });
    };
    try {
      if (!window.__rpc) throw new Error('not connected');
      const { body } = await window.__rpc('POST', '/code/command/background', { tool_use_id: st.toolId });
      if (body?.ok) {
        if (st.bgState !== 'handed') st.bgState = 'pending';
        btn.hidden = true;
        tickLiveCmd(row, st);
      } else {
        fail(body?.error ? `Couldn't move to background: ${body.error}` : '');
      }
    } catch (e) {
      fail(`Couldn't move to background: ${e?.message || e}`);
    }
  }

  // Head chip for a command that lives on as a background job.
  function setBgChip(row, jobId, still) {
    if (!row) return;
    if (jobId) row.dataset.jobId = jobId;
    let chip = row.querySelector('.trow-bgchip');
    if (!chip) {
      chip = document.createElement('span');
      chip.className = 'trow-stat t-stat trow-bgchip num';
      row.querySelector('.t-chev')?.before(chip);
    }
    const done = jobId && bgJobStatus.get(jobId);
    if (done) applyBgDone(chip, done);
    else {
      chip.textContent = still === false ? 'finished' : 'in background';
      chip.classList.remove('ok', 'err');
      const lv = still !== false && jobId ? bgJobLiveness.get(jobId) : null;
      if (lv) applyBgLiveness(chip, lv);
    }
    chip.title = chip.title || (jobId ? `Background job ${jobId}` : 'Background job');
  }
  // While a job runs: "in background · working · CPU 34%" / "· idle 2m" /
  // "· looks stuck" (fed by the processes poll — see __kryexSyncBgTaskInline).
  const bgJobLiveness = new Map();     // job_id -> liveness from /code/processes/list
  function applyBgLiveness(chip, lv) {
    if (!chip || chip.classList.contains('ok') || chip.classList.contains('err')) return;
    const lab = bgLivenessLabel(lv);
    chip.textContent = lab ? `in background · ${lab.short}` : 'in background';
    chip.classList.toggle('st-idle', lab?.cls === 'st-idle');
    chip.classList.toggle('st-stuck', lab?.cls === 'st-stuck');
    chip.title = lab ? lab.text + (lab.title ? ` — ${lab.title}` : '') : '';
  }
  function applyBgDone(chip, d) {
    const raw = d.exit_code;
    const code = (raw === null || raw === undefined || raw === '' || Number.isNaN(Number(raw))) ? null : Number(raw);
    const status = String(d.status || '').toLowerCase();
    const stopped = /stop|kill|cancel/.test(status);
    const failed = !stopped && ((code !== null && code !== 0) || /fail|error/.test(status));
    chip.textContent = stopped ? 'stopped'
      : `${failed ? 'failed' : 'finished'}${code !== null ? ` · exit ${code}` : ''}`;
    chip.classList.toggle('ok', !failed && !stopped);
    chip.classList.toggle('err', failed);
  }

  function onToolBackgroundHanded(cell, ev) {
    const row = ev.tool_use_id ? findToolRow(cell, ev.tool_use_id) : null;
    if (!row) return;
    const st = liveCmd.get(row);
    if (st) {
      st.bgState = 'handed';
      if (!st.lines.length && !st.partial && ev.initial_output) {
        const ls = String(ev.initial_output).replace(/\r\n/g, '\n').split('\n').map(lastCrFrame);
        while (ls.length && ls[ls.length - 1] === '') ls.pop();
        st.lines.push(...ls.slice(-LIVE_MAX_LINES));
        st.gotOutput = st.lines.length > 0;
      }
      renderLiveOut(row, st);
      stopLiveCmd(row);
      st.section?.querySelector('.trow-live-bg')?.setAttribute('hidden', '');
      const statusEl = st.section?.querySelector('.trow-live-status');
      if (statusEl) statusEl.textContent = ev.still_running === false
        ? 'Finished before it moved to the background'
        : `Moved to background${ev.job_id ? ` · ${ev.job_id}` : ''}`;
      const idleEl = st.section?.querySelector('.trow-live-idle');
      if (idleEl) idleEl.textContent = '';
      const stateEl = st.section?.querySelector('.trow-live-state');
      if (stateEl) { stateEl.textContent = ''; stateEl.className = 'trow-live-state'; }
    }
    setBgChip(row, ev.job_id || '', ev.still_running);
  }

  function onBackgroundJobDone(ev) {
    if (!ev?.job_id) return;
    bgJobStatus.set(ev.job_id, { status: ev.status, exit_code: ev.exit_code });
    bgJobLiveness.delete(ev.job_id);
    document.querySelectorAll(`.tool-row[data-job-id="${CSS.escape(ev.job_id)}"] .trow-bgchip`)
      .forEach(chip => { chip.classList.remove('st-idle', 'st-stuck'); applyBgDone(chip, ev); });
  }
  function onBackgroundLiveness(processes) {
    for (const p of (processes || [])) {
      if (!p?.job_id) continue;
      if (p.status !== 'running' || !p.liveness) { bgJobLiveness.delete(p.job_id); continue; }
      if (bgJobStatus.has(p.job_id)) continue;
      bgJobLiveness.set(p.job_id, p.liveness);
      document.querySelectorAll(`.tool-row[data-job-id="${CSS.escape(p.job_id)}"] .trow-bgchip`)
        .forEach(chip => applyBgLiveness(chip, p.liveness));
    }
  }
  window.__kryexOnBgLiveness = onBackgroundLiveness;
  window.__kryexOnBackgroundJobDone = onBackgroundJobDone;

  // bg_progress: one output line of a background job whose turn is still
  // streaming. The job's card already shows the hand-off; this keeps its
  // chip tooltip on the newest line and tells the Background tasks pane
  // (kryex:bg-progress), instead of logging "unhandled event type" per line.
  const bgJobLastLine = new Map();     // job_id -> newest output line
  function onBackgroundProgress(ev) {
    if (!ev?.job_id) return;
    const line = String(ev.line ?? '');
    bgJobLastLine.set(ev.job_id, line);
    document.querySelectorAll(`.tool-row[data-job-id="${CSS.escape(ev.job_id)}"] .trow-bgchip`).forEach((chip) => {
      if (chip.classList.contains('ok') || chip.classList.contains('err')) return;
      chip.title = `Background job ${ev.job_id} — last output: ${line.slice(0, 200)}`;
    });
    window.dispatchEvent(new CustomEvent('kryex:bg-progress', { detail: { jobId: ev.job_id, line, convId: ev.conv_id || '' } }));
  }
  // server_ready: a dev server a command started is accepting connections.
  // Its job chip says so (with the address), and listeners (browser pane)
  // hear about it via kryex:server-ready.
  const bgServerReady = new Map();     // job_id -> url
  function onServerReady(ev) {
    if (!ev?.job_id || !ev.url) return;
    bgServerReady.set(ev.job_id, ev.url);
    let host = ev.url;
    try { host = new URL(ev.url).host || ev.url; } catch {}
    document.querySelectorAll(`.tool-row[data-job-id="${CSS.escape(ev.job_id)}"] .trow-bgchip`).forEach((chip) => {
      if (bgJobStatus.has(ev.job_id)) return;
      chip.textContent = `in background · live at ${host}`;
      chip.classList.remove('st-idle', 'st-stuck');
      chip.title = `Server ready at ${ev.url}`;
    });
    window.dispatchEvent(new CustomEvent('kryex:server-ready', { detail: { jobId: ev.job_id, url: ev.url, command: ev.command || '', convId: ev.conv_id || '' } }));
  }
  // background_job_stuck: the agent was told a task job looks stuck — show
  // the same "looks stuck" state on its chip the processes poll would.
  function onBackgroundJobStuck(ev) {
    if (!ev?.job_id || bgJobStatus.has(ev.job_id)) return;
    const lv = { state: 'likely stuck', quiet_sec: ev.quiet_sec, reason: ev.reason || '' };
    bgJobLiveness.set(ev.job_id, lv);
    document.querySelectorAll(`.tool-row[data-job-id="${CSS.escape(ev.job_id)}"] .trow-bgchip`)
      .forEach((chip) => applyBgLiveness(chip, lv));
  }

  // Turn over (finished/stopped): no clock may keep ticking on a row whose
  // result will never come.
  function stopAllLiveCmds(cell) {
    for (const g of (cell.toolGroups || [])) {
      g.querySelectorAll('.tool-row').forEach(row => {
        const st = liveCmd.get(row);
        if (st && !st.stopped) stopLiveCmd(row, { removeSection: !st.gotOutput && st.bgState !== 'handed' });
      });
    }
  }

  // Final view of a command: the RESULT sits at the end of the output, so
  // the box opens scrolled to its bottom (first time it's actually visible —
  // a collapsed row has no layout to scroll yet).
  function tailTermOnce(row) {
    const pre = row.querySelector('.trow-term[data-tail]');
    if (!pre || !row.classList.contains('open')) return;
    const go = () => {
      if (!pre.scrollHeight) return;
      pre.scrollTop = pre.scrollHeight;
      pre.removeAttribute('data-tail');
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go); else go();
  }

  function resolveToolResult(cell, ev) {
    const row = findToolRow(cell, ev.tool_id);
    if (!row) return;
    row.querySelector('.trow-spinner')?.remove();
    const state = rowState.get(row) || {};
    // The live tail hands over to the normal final view below; its captured
    // lines are kept (`live`) so a truncated preview can still show the END.
    const live = STREAM_TOOLS.has(state.name) ? (stopLiveCmd(row) || null) : null;
    live?.section?.remove();
    const bgJobMatch = state.name === 'run_command' ? /\bjob:?\s*'(bg_[a-z0-9]+)'/i.exec(ev.result || '') : null;
    const bgJobId = row.dataset.jobId || bgJobMatch?.[1] || '';
    // No "ok" badge on success for most tools — silence IS the success
    // state (same philosophy as the group line: no checkmark, no done
    // marker). run_command is the one deliberate exception, real Claude
    // Code parity request: a compact "DONE" in the same terminal green as
    // its own output, so a finished command reads as done at a glance
    // without opening the row.
    //
    // Errors used to ALSO get a separate literal "error" text badge here —
    // real user feedback: redundant once the row's own signature (verb +
    // target) turns red (see the .trow-head.err class below) — the color
    // already says "this failed" at a glance, a second text label next to
    // it repeats the same fact. Removed; the red signature is the only
    // error signal now, on every tool, live and replayed alike.
    if (ev.is_error) {
      // The row's own signature (verb + target — "Edited Program.cs") turns
      // the same fixed red the removed badge used to be, so a failed call
      // still reads as failed at a glance, before ever opening the row.
      // Applied to .trow-head (not the whole .tool-row) so hover/open
      // states keep working exactly as before — this is a color-only change.
      row.querySelector('.trow-head')?.classList.add('err');
    } else if (state.name === 'run_command' && bgJobId) {
      // Handed to a background job — "done" would be untrue; the chip says
      // where it is now and settles to "finished · exit N" on its own.
      if (!row.querySelector('.trow-bgchip')) setBgChip(row, bgJobId);
    } else if (state.name === 'run_command') {
      const stat = document.createElement('span');
      stat.className = 'trow-stat t-stat num ok';
      stat.textContent = 'done';
      row.querySelector('.t-chev').before(stat);
    }

    // render_design failure — a REAL bug, confirmed live: this tool creates
    // its OWN separate card (upsertDesignCard/cell.designCards), not just
    // the normal .tool-row every other tool gets. On a failed call (bad
    // args, validation error, design capability off mid-flight — anything
    // routing through here with is_error), the .tool-row above correctly
    // shows an error badge, but the design-card's skeleton was NEVER told
    // anything happened — it just sat there animating forever with no
    // content and no error, because nothing here ever looked at
    // cell.designCards. Confirmed by a real screenshot: "[Bad arguments
    // for render_design]" in the tool result, card still spinning.
    if (ev.is_error && state.name === 'render_design') {
      const card = cell.designCards?.get(ev.tool_id);
      const wrap = card?.querySelector('.design-zoom-wrap');
      if (wrap) {
        wrap.innerHTML = `<div class="design-card-error">
          <svg class="ico ico-sm"><use href="#i-alert"/></svg>
          <span>Couldn't generate this design — ${escapeHtml(String(ev.result || 'the model sent an invalid request').slice(0, 200))}</span>
        </div>`;
      }
    }

    const body = row.querySelector('.trow-body');
    const outSection = document.createElement('div');
    outSection.className = 'trow-section';
    let copyText = ev.result || '';

    // Agent log footer — closes out the "$ command" header written when
    // this run_command started, same dim convention the real terminal
    // tabs already use for their own "[process exited]" line.
    if (state.name === 'run_command' && !cell.conv?._histChunk) {
      window.__kryexAgentTermWrite?.(
        ev.is_error ? '\x1b[90m[failed]\x1b[0m\r\n\r\n' : '\x1b[90m[done]\x1b[0m\r\n\r\n',
        cell.conv?.convId);
    }

    // edit_file / write_file: a real diff is worth more than a text preview.
    // The diff itself only ever arrives on approval_required (pre-execution);
    // resolveToolResult retrieves what addApprovalCard stashed for this tool_id.
    const diff = cell.pendingDiffs.get(ev.tool_id);
    const d = diff ? diffStats(diff) : null;

    // Row settles: verb flips to past tense, colored ± counts appear for edits.
    const verbEl = row.querySelector('.t-verb');
    if (verbEl) {
      const v = TOOL_VERB[state.name] || { done: `Used ${state.name}` };
      verbEl.textContent = v.done;
    }
    if (d && (d.add || d.del)) {
      const c = row.querySelector('.t-counts');
      if (c) c.innerHTML = `<span class="tg-add num">+${d.add}</span> <span class="tg-del num">-${d.del}</span>`;
    }
    // Feed the turn's Change Ledger. Only real, applied writes count — a
    // denied or failed call changed nothing on disk and must not appear in a
    // banner offering to revert it.
    if ((state.name === 'edit_file' || state.name === 'write_file')
        && !ev.is_error && !_looksLikeDenied(ev.result)) {
      const p = state.args?.path || state.args?.file_path;
      if (p) recordFileChange(cell, p, diff, state.name, ev.tool_id, !!ev._approx_diff);
    }

    if ((state.name === 'edit_file' || state.name === 'write_file') && diff) {
      const editPath = state.args?.path || state.args?.file_path || '';
      let html = `<span class="trow-label">Change</span>${renderDiff(diff, editPath)}`;
      // Real, reported gap: a diff card marked "error" (top-right badge)
      // showed no explanation at all below it — the diff itself (what was
      // PROPOSED, stashed at approval-time) always rendered, but the actual
      // failure text — e.g. the deterministic post-edit syntax check
      // catching a real structural problem — was silently dropped here,
      // unlike every other tool's plain-text branch below, which already
      // shows ev.result in an error-styled block. Diff and error aren't
      // mutually exclusive: the edit genuinely applied, THEN the check
      // found a real issue — so show both, same error-styled block and
      // truncation/copy-full affordance the plain-text branch already has,
      // not a second, different-looking error surface.
      if (ev.is_error) {
        const shown = ev.result || '';
        // "Output" label removed here too — same reasoning as the plain-
        // text branch below (see its own comment): redundant next to the
        // row's own head.
        html += `<pre class="trow-pre err">${linkifyPaths(escapeHtml(shown))}</pre>`;
        if (ev.full_len && ev.full_len > shown.length + 10) {
          html += `<div class="trow-trunc">
            <span>Showing first ${shown.length.toLocaleString()} of ${ev.full_len.toLocaleString()} chars</span>
            <button class="btn btn-sm btn-outline" data-copy-full>Copy full</button>
          </div>`;
        }
      }
      outSection.innerHTML = html;
    } else if (state.name === 'read_file') {
      // No "Output" label at all here on purpose — the file IS the result,
      // not a separate thing that happened to it (Claude Code parity
      // request: "do not make OUTPUT the dominant element").
      const readPath = state.args?.path || '';
      const parsed = ev.is_error ? null : parseReadFileResult(ev.result || '');
      // Real range surfaced in the title itself once it's actually known —
      // "Read stream.js (530–549)", not a guess made before the result
      // came back. repo_root rides on the row's own .t-target (stashed by
      // addToolCall at call time) so "Copy full" can resolve a relative
      // path against the SAME repo this specific call actually happened in.
      const repoRoot = row.querySelector('.t-target')?.dataset.repoRoot || '';
      if (parsed && parsed.rangeStart != null) {
        const targetEl = row.querySelector('.t-target');
        if (targetEl) targetEl.textContent = `${baseName(readPath)} (${parsed.rangeStart}–${parsed.rangeEnd})`;
      }
      outSection.innerHTML = buildReadFileResultHtml(
        readPath, ev.result || '', !!ev.is_error, ev.full_len, repoRoot, parsed);
    } else if (state.name === 'web_research' && !ev.is_error
               && ((ev.web_sources && ev.web_sources.length)
                   || parseWebResearchResult(ev.result || '')?.sources?.length)) {
      // Real gap: the raw scraped-page text used to be the primary thing
      // shown here — a giant wall of "[WEB CONTENT — untrusted data...]"
      // nobody was meant to read. The discovered PAGES are the actual
      // answer to "what did the search find"; the scraped text is the
      // agent's own working data, still in ev.result for it to use, just
      // no longer the user-facing view. Falls through to the plain-text
      // branch below (unchanged) if this result doesn't parse — a format
      // change on the backend degrades to the old view, never to nothing.
      //
      // Real, confirmed live bug: this event's OWN ev.result is a preview
      // capped to a few hundred chars (see the generic tool_result emit in
      // code_agent.py) — fine for every other tool's plain text, but
      // web_research's real page content can run to tens of thousands of
      // characters PER SOURCE, so the preview routinely cuts off before a
      // second/third source's own "--- title — url ---" marker is even
      // reached. The user saw exactly one result live, then a second after
      // reopening the app — reopening replays from the FULL saved text on
      // disk (never truncated), the live view never had more than the
      // preview. ev.web_sources is the fix: a lightweight {title, url}
      // list the backend computes from the FULL untruncated result before
      // truncating it for the preview, so the live list is complete from
      // the first render — falling back to parsing ev.result only for an
      // older/replayed event that predates this field.
      const wr = (ev.web_sources && ev.web_sources.length)
        ? { sources: ev.web_sources }
        : parseWebResearchResult(ev.result || '');
      outSection.innerHTML = buildWebResearchResultHtml(wr);
    } else {
      const shown = ev.result || '';
      // run_command's output gets real terminal styling — a dark box with
      // trust-signaling green text on success, red on failure (Claude Code
      // parity request: "green means more trust"). Every other tool keeps
      // the plain .trow-pre text block — their result text is already
      // human-formatted server-side (e.g. governed-tool results), not raw
      // JSON, so it never needed this treatment in the first place.
      // "Output" label removed (real user feedback: redundant next to the
      // row's own head, which already says which tool this is) — same
      // change as the two other branches above (edit_file/write_file error
      // output, and buildStaticToolRowHtml's replay/history builder).
      const isStream = STREAM_TOOLS.has(state.name);
      const truncated = !!(ev.full_len && ev.full_len > shown.length + 10);
      // The live event's result is only the HEAD of the output, but for a
      // command the answer (test summary, error, exit) is at the END. When
      // the run streamed its lines here, show those instead — the whole
      // output, ending where the result is — rather than a head clipping.
      let termText = shown;
      let liveNote = '';
      if (isStream && truncated && live?.lines?.length) {
        const headLine = /^\[(OK|FAILED)\][^\n]*\n?/.exec(shown)?.[0] || '';
        termText = headLine + live.lines.join('\n');
        copyText = termText;
        if (live.dropped) liveNote = `Showing last ${live.lines.length.toLocaleString()} of ${(live.lines.length + live.dropped).toLocaleString()} lines`;
      }
      const viewHtml = isStream ? ''
        : buildToolResultViewHtml(state.name, state.args, shown, ev.is_error, { fullLen: ev.full_len, repoRoot: state.repoRoot });
      let html = isStream
        ? buildCommandOutputHtml(termText, ev.is_error)
        : viewHtml || `<pre class="trow-pre${ev.is_error ? ' err' : ''}">${linkifyPaths(escapeHtml(shown))}</pre>`;
      if (liveNote) {
        html += `<div class="trow-trunc">
          <span>${liveNote}</span>
          <button class="btn btn-sm btn-outline" data-copy-full>Copy</button>
        </div>`;
      } else if (truncated && termText === shown) {
        html += `<div class="trow-trunc">
          <span>Showing first ${shown.length.toLocaleString()} of ${ev.full_len.toLocaleString()} chars</span>
          <button class="btn btn-sm btn-outline" data-copy-full>Copy full</button>
        </div>`;
      }
      outSection.innerHTML = html;
      if (isStream) outSection.querySelector('.trow-term')?.setAttribute('data-tail', '1');
    }
    body.appendChild(outSection);

    // A command card the live view opened by itself goes back to its normal
    // collapsed final state; anything the user opened, scrolled or expanded
    // by hand stays exactly as they left it.
    if (live && !live.userScrolled && !live.expanded) {
      if (live.openedRow && !row.dataset.userToggled) row.classList.remove('open');
      const grp = row.closest('.tool-group');
      if (live.openedGroup && grp && !grp.dataset.userToggled && !groupHasActiveRow(grp)) grp.classList.remove('open');
    }
    tailTermOnce(row);

    outSection.querySelector('[data-copy-full]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      navigator.clipboard?.writeText(copyText);
      const btn = e.currentTarget;
      const orig = btn.textContent;
      btn.textContent = 'Copied!';
      setTimeout(() => { btn.textContent = orig; }, 1500);
    });

    // Group line: while other calls are still mid-flight it keeps live-
    // cycling through individual actions; once NOTHING is active it
    // settles to the aggregate ("Edited 2 files +10 -4, ran 1 command")
    // and the shimmer stops — the block is done.
    const groupEl = row.closest('.tool-group');
    if (groupEl) {
      const st = groupStats.get(groupEl) ||
        { edited: new Set(), read: new Set(), ran: 0, searched: 0, other: 0, add: 0, del: 0, catFailed: {}, catOrder: [] };
      groupStats.set(groupEl, st);
      // Real user feedback: a group that settled to its aggregate line
      // ("Edited 1 file, read 1 file") must not paint a category red just
      // because SOME OTHER category in the same group failed — "read 1
      // file" showing red when only the edit failed falsely implies the
      // read failed too. Track failure PER CATEGORY (st.catFailed) so
      // aggregateHtml can color only the category that actually failed —
      // matches what opening the group and looking at the individual rows
      // already shows (only the failed row is red there).
      let _cat = 'other';
      if (state.name === 'edit_file' || state.name === 'write_file') { st.edited.add(state.args?.path || ev.tool_id); _cat = 'edited'; }
      else if (state.name === 'read_file')   { st.read.add(state.args?.path || ev.tool_id); _cat = 'read'; }
      else if (state.name === 'run_command') { st.ran++; _cat = 'ran'; }
      else if (state.name === 'search_code') { st.searched++; _cat = 'searched'; }
      else st.other++;
      if (d) { st.add += d.add; st.del += d.del; }
      if (ev.is_error) st.catFailed[_cat] = true;
      // Real user feedback, second round: the FIRST fix (catOrder, in real
      // call order) put the EARLIEST-called category first — "read, edit,
      // run" correctly stopped always rendering as a fixed "Edited...,
      // read..., ran..." regardless of order, but the user then asked for
      // the opposite reading: the row's summary should lead with the MOST
      // RECENT thing that happened, oldest pushed to the end — "first came
      // goes to last, latest happened goes first." catOrder now tracks
      // recency (splice-then-push moves an already-seen category to the
      // end on every recurrence, not just its first occurrence, so
      // "edit, read, edit" correctly ends with 'edited' last-touched, not
      // stuck at its first position) — aggregateHtml reads it in REVERSE,
      // so the most-recently-touched category renders first.
      const _catIdx = st.catOrder.indexOf(_cat);
      if (_catIdx !== -1) st.catOrder.splice(_catIdx, 1);
      st.catOrder.push(_cat);

      if (!groupHasActiveRow(groupEl)) {
        setGroupRunning(groupEl, false);
        groupEl.querySelector('.summary').innerHTML =
          aggregateHtml(st) || toolVerbSummary('done', state.name, state.args, { diff, isError: ev.is_error });
      } else {
        groupEl.querySelector('.summary').innerHTML =
          toolVerbSummary('done', state.name, state.args, { diff, isError: ev.is_error });
      }
    }
  }

  /* ══ Change Ledger ══════════════════════════════════════════════════════
     One banner per turn answering "what did you actually change?".

     Before this, that answer only existed scattered across collapsed tool
     rows — the user had to expand each one, there was no aggregate, and no
     way back. An agent you can't review or undo is an agent you can't leave
     alone, which is what pushes people into Manual mode and then straight to
     Bypass.

     Deliberately fed from resolveToolResult rather than the live `file_diff`
     SSE event: resolveToolResult is the ONE path both a live turn and a
     historical replay go through, so the banner rebuilds itself on reload
     with no separate reconstruction code (file_diff is never persisted).

     Per-CELL (one turn), never per-conv: cv.filesTouched grows for the whole
     conversation, which is the wrong scope for "this turn's changes", and
     module-level state would leak across concurrent sessions. */

  /* ── True line numbers for reconstructed diffs ───────────────────────────
     A diff rebuilt from edit_file's saved old_string/new_string is a FRAGMENT:
     it knows WHAT changed but not WHERE in the file it sat, so its hunks can
     only count from 1 — which is why a reopened session claimed every edit
     happened at line 1 no matter where it really was.

     Edits made from now on persist their real whole-file diff (see
     _append_file_diff) and skip all of this. This exists for the ones already
     on disk without one: read the file as it stands, find each hunk's
     post-edit lines in it (those are what the file actually contains now), and
     renumber the hunk to its true position. A hunk that can't be located is
     left exactly as it was rather than guessed at. */
  function renumberDiffAgainstFile(diff, fileText) {
    if (!diff || !fileText) return diff;
    try {
      const fileLines = fileText.split('\n');
      const out = [];
      let hunk = null;
      const flush = () => {
        if (!hunk) return;
        // Anchor on context + additions: deletions are gone from the file and
        // cannot be searched for.
        const anchor = hunk.body
          .filter(l => l.startsWith('+') || l.startsWith(' '))
          .map(l => l.slice(1));
        let at = -1;
        if (anchor.length) {
          for (let i = 0; i + anchor.length <= fileLines.length; i++) {
            let hit = true;
            for (let j = 0; j < anchor.length; j++) {
              if (fileLines[i + j] !== anchor[j]) { hit = false; break; }
            }
            if (hit) { at = i; break; }
          }
        }
        if (at >= 0) {
          const oldCount = hunk.body.filter(l => !l.startsWith('+')).length;
          const newCount = hunk.body.filter(l => !l.startsWith('-')).length;
          out.push(`@@ -${at + 1},${oldCount} +${at + 1},${newCount} @@`);
        } else {
          out.push(hunk.header);          // couldn't locate — leave it alone
        }
        out.push(...hunk.body);
        hunk = null;
      };
      for (const line of diff.split('\n')) {
        if (line.startsWith('@@')) { flush(); hunk = { header: line, body: [] }; }
        else if (hunk) hunk.body.push(line);
        else out.push(line);
      }
      flush();
      return out.join('\n');
    } catch { return diff; }
  }

  // Reads the file once and renumbers this record's approximate diffs against
  // it. Fire-and-forget: on any failure the existing diff is kept, so this can
  // only ever improve what's shown, never break it.
  async function fixApproxLineNumbers(cell, rec) {
    if (!rec?.approx || rec.fixing || !window.__rpc) return;
    rec.fixing = true;
    try {
      const { body } = await window.__rpc('POST', '/code/file/read', {
        repo_path: rec.repoRoot || window.__kryexWorkspacePath || '', path: rec.path,
      });
      const text = body?.content;
      if (typeof text !== 'string' || !text) return;
      rec.edits = (rec.edits || []).map(e => ({ ...e, diff: renumberDiffAgainstFile(e.diff, text) }));
      rec.diff = rec.edits.length
        ? rec.edits.map(e => e.diff).join('')
        : renumberDiffAgainstFile(rec.diff, text);
      rec.approx = false;
      renderChangeLedger(cell);
    } catch { /* keep what we have */ }
  }

  // Dwell before a hover-peek opens. Long enough that crossing the list on the
  // way somewhere else never triggers it; short enough that deliberately
  // resting on a row feels responsive.
  const PEEK_DELAY_MS = 1200;
  // Files listed before a long run's banner folds the rest behind "Show N more".
  const LEDGER_PREVIEW_ROWS = 4;

  function recordFileChange(cell, path, diff, toolName, toolId, approx) {
    if (!cell || !path) return;
    if (!cell.changedFiles) cell.changedFiles = new Map();
    const st = diff ? diffStats(diff) : null;
    const prev = cell.changedFiles.get(path);
    // A file edited SEVERAL times in one turn keeps every edit, not just the
    // last. Previously only the newest diff was retained, so a turn that
    // touched three places in one file showed one hunk and offered to undo
    // only that one — the other two changes were invisible and unrevertible.
    const edits = [...(prev?.edits || [])];
    if (diff) edits.push({ diff, toolId: toolId || '' });
    cell.changedFiles.set(path, {
      path,
      edits,
      // Every hunk from every edit, in order — renderDiff reads consecutive
      // @@ sections fine, so the peek shows the file's WHOLE story this turn.
      diff: edits.map(e => e.diff).join('') || prev?.diff || '',
      add: (prev?.add || 0) + (st?.add || 0),
      del: (prev?.del || 0) + (st?.del || 0),
      tool: toolName || prev?.tool || '',
      // Undo must rewind to before the FIRST edit and Redo forward to after
      // the LAST — using one tool_id for both would only ever undo the final
      // touch and leave the earlier ones applied.
      firstToolId: prev?.firstToolId || toolId || '',
      lastToolId: toolId || prev?.lastToolId || '',
      repoRoot: prev?.repoRoot || '',
      // True when this diff was reconstructed from a saved fragment and its
      // line numbers are therefore placeholders — resolved lazily against the
      // real file the first time the row is looked at.
      approx: approx || prev?.approx || false,
    });
    // Data is tracked as every edit lands, but the banner ITSELF only
    // appears once — at the true end of the turn, listing everything that
    // happened, not popping up after the FIRST file and then sitting there
    // being edited in place while the agent keeps working on more.
    //
    // `cell.finalized` is the signal for which situation this is. A LIVE
    // cell stays false for its whole turn (finalizeTurn is what flips it,
    // once, at the very end) — so a live edit here just records the data and
    // finalizeTurn renders the ledger afterward. A HISTORICAL REPLAY cell is
    // marked finalized the instant it's created (see renderHistoricalConv —
    // there is no live streaming period, no later finalizeTurn call is ever
    // coming for it), so replay renders immediately or the banner would
    // never appear on a reopened session at all.
    if (cell.finalized) renderChangeLedger(cell);
  }

  function splitPathForDisplay(p) {
    const s = String(p || '').replace(/\\/g, '/');
    const i = s.lastIndexOf('/');
    // Dim directory + bright basename: the eye needs the FILE first and the
    // path only to disambiguate, so they get different weights not one blob.
    return i < 0 ? { dir: '', name: s } : { dir: s.slice(0, i + 1), name: s.slice(i + 1) };
  }

  function renderChangeLedger(cell) {
    const files = [...(cell.changedFiles?.values() || [])];
    if (!files.length) return;

    let el = cell.ledgerEl;
    if (!el) {
      el = document.createElement('div');
      el.className = 'chg';
      cell.ledgerEl = el;
    }
    // Resolve placeholder line numbers up front rather than waiting for a
    // hover — the diff shows in the row itself, so it has to be right before
    // anyone looks. Re-entry-safe: fixApproxLineNumbers sets its guard
    // synchronously and clears `approx` on success, so the renderChangeLedger
    // it triggers on completion finds nothing left to do.
    for (const f of files) if (f.approx) fixApproxLineNumbers(cell, f);

    const live = files.filter(f => !f.reverted);
    const gone = files.filter(f => f.reverted);
    const totalAdd = live.reduce((n, f) => n + f.add, 0);
    const totalDel = live.reduce((n, f) => n + f.del, 0);
    const collapsed = el.classList.contains('collapsed');
    // Long runs show their first LEDGER_PREVIEW_ROWS files and fold the rest
    // behind "Show N more" — ONE footer control either way: with a short
    // list it collapses/expands the whole body, with a long one it toggles
    // between the preview and the full list (a second competing toggle for
    // the same body was the alternative, and it read as clutter).
    const overflow = Math.max(0, files.length - LEDGER_PREVIEW_ROWS);
    const expanded = el.classList.contains('expanded');
    el.classList.toggle('has-more', overflow > 0);
    if (overflow) el.classList.remove('collapsed');   // the preview IS the collapsed form of a long list
    const toggleLabel = overflow
      ? (expanded ? 'Show less' : `Show ${overflow} more`)
      : (collapsed ? 'Show files' : 'Collapse files');

    // The banner is the turn's RECORD of what happened — it must survive a
    // revert, not vanish with it. Deleting it on undo destroyed the only place
    // the change was still described, and took Redo down with it. Reverted
    // files stay listed, struck through, and can be re-applied.
    const title = live.length
      ? (live.length === 1 ? 'Edited 1 file' : `Edited ${live.length} files`)
      : (gone.length === 1 ? '1 file reverted' : `${gone.length} files reverted`);

    el.innerHTML = `
      <div class="chg-head">
        <span class="chg-glyph"><svg class="ico ico-sm"><use href="#i-file-diff"/></svg></span>
        <span class="chg-title">${title}</span>
        ${live.length ? `<span class="chg-stat num"><i class="chg-add">+${totalAdd}</i><i class="chg-del">-${totalDel}</i></span>` : ''}
        ${gone.length && live.length ? `<span class="chg-revcount">${gone.length} reverted</span>` : ''}
        <span class="chg-spacer"></span>
        ${live.length ? `<button class="chg-act" data-chg="undo" title="Revert these changes">
          <svg class="ico ico-xs"><use href="#i-undo"/></svg> <span>Undo</span>
        </button>` : ''}
        ${gone.length ? `<button class="chg-act" data-chg="redo" title="Re-apply the reverted changes">
          <svg class="ico ico-xs"><use href="#i-redo"/></svg> <span>Redo</span>
        </button>` : ''}
        <button class="chg-act chg-act-primary" data-chg="review" title="Review all changes">
          <span>Review</span> <svg class="ico ico-xs"><use href="#i-external"/></svg>
        </button>
      </div>
      <div class="chg-body">
        ${files.map((f, i) => {
          const { dir, name } = splitPathForDisplay(f.path);
          const extra = i >= LEDGER_PREVIEW_ROWS ? ' chg-row-extra' : '';
          return `<div class="chg-row${extra}${f.reverted ? ' reverted' : ''}" data-path="${escapeHtml(f.path)}">
            <button class="chg-file" title="Open ${escapeHtml(name)}">
              <span class="chg-ico">${window.__kryexSmallFileIcon?.(name, 15) || ''}</span>
              <span class="chg-dir">${escapeHtml(dir)}</span><span class="chg-name">${escapeHtml(name)}</span>
              ${f.reverted ? '<span class="chg-tag">reverted</span>' : ''}
              <span class="chg-counts num"><i class="chg-add">+${f.add}</i><i class="chg-del">-${f.del}</i></span>
              <svg class="ico ico-xs chg-chev"><use href="#i-chevron-right"/></svg>
            </button>
            <button class="chg-copy" data-chg="copy-path" title="Copy path">
              <svg class="ico ico-xs"><use href="#i-copy"/></svg>
            </button>
            <div class="chg-peek"></div>
          </div>`;
        }).join('')}
      </div>
      <button class="chg-toggle" data-chg="toggle" aria-expanded="${overflow ? expanded : !collapsed}">
        <svg class="ico ico-xs chg-toggle-chev"><use href="#i-chevron-down"/></svg>
        <span class="chg-toggle-label">${toggleLabel}</span>
      </button>`;

    bindChangeLedger(cell, el);
    // insertBefore MOVES an existing node — so every update re-seats the
    // banner as the last block in the turn, even as new tool groups keep
    // arriving above it.
    cell.root.insertBefore(el, cell.meta);
    syncLedgerHistory(cell.conv);
  }

  // Undo/Redo live ONLY on the newest banner in a conversation. Older
  // banners are history: reverting an earlier turn underneath later turns
  // that may have built on it is how a working tree ends up half-rewound.
  // Driven purely by DOM order inside the conversation, so it holds the same
  // way live (a new turn's banner lands → the previous one quietly loses its
  // buttons) and after a reload (replay renders oldest→newest, the last call
  // wins). The buttons are hidden by CSS (.chg-history), not removed, so the
  // existing bind/undo-sheet flow on the latest banner is untouched.
  function syncLedgerHistory(cv) {
    const host = cv?.inner;
    if (!host) return;
    const all = host.querySelectorAll('.chg');
    all.forEach((b, i) => b.classList.toggle('chg-history', i < all.length - 1));
  }

  function bindChangeLedger(cell, el) {
    el.querySelector('[data-chg="toggle"]')?.addEventListener('click', (e) => {
      const btn = e.currentTarget;
      const lbl = el.querySelector('.chg-toggle-label');
      const overflow = el.querySelectorAll('.chg-row-extra').length;
      if (overflow) {
        const nowExpanded = el.classList.toggle('expanded');
        if (lbl) lbl.textContent = nowExpanded ? 'Show less' : `Show ${overflow} more`;
        btn.setAttribute('aria-expanded', String(nowExpanded));
      } else {
        const nowCollapsed = el.classList.toggle('collapsed');
        if (lbl) lbl.textContent = nowCollapsed ? 'Show files' : 'Collapse files';
        btn.setAttribute('aria-expanded', String(!nowCollapsed));
      }
    });

    el.querySelectorAll('.chg-row').forEach(row => {
      const path = row.dataset.path;
      const rec  = cell.changedFiles?.get(path);

      // Click the name → the side file-viewer, scrolled to the first hunk.
      row.querySelector('.chg-file')?.addEventListener('click', () => {
        window.__kryexOpenFileViewer?.(path, firstHunkLine(rec?.diff), rec?.repoRoot || '');
      });

      // Hover → peek the diff in place, but only after a deliberate PAUSE.
      // Opening on raw :hover made the list feel twitchy — sweeping the mouse
      // across to reach the scrollbar flashed several diffs open on the way.
      // A dwell delay means peeking is something you choose, not something
      // that happens to you. Rendered lazily on first open (a 40-file turn
      // must not build 40 diffs up front) and cached after.
      const peek = row.querySelector('.chg-peek');
      let dwell = null;
      row.addEventListener('mouseenter', () => {
        if (!rec?.diff) return;
        // Resolve placeholder line numbers before the diff is ever shown.
        fixApproxLineNumbers(cell, rec);
        clearTimeout(dwell);
        dwell = setTimeout(() => {
          if (!peek.dataset.built) {
            peek.dataset.built = '1';
            // Inline ALWAYS: the peek is a narrow strip inside the
            // transcript and two columns are unreadable at that width. The
            // side-by-side choice belongs to the file-viewer panel, which
            // has the room for it.
            peek.innerHTML = renderDiff(rec.diff, path);
          }
          row.classList.add('peeking');
        }, PEEK_DELAY_MS);
      });
      row.addEventListener('mouseleave', () => {
        clearTimeout(dwell);
        row.classList.remove('peeking');
      });

      row.querySelector('[data-chg="copy-path"]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        navigator.clipboard?.writeText(path);
        const b = e.currentTarget;
        b.classList.add('ok');
        setTimeout(() => b.classList.remove('ok'), 1200);
      });
    });

    el.querySelector('[data-chg="review"]')?.addEventListener('click', () => {
      // Every file this turn touched, stacked and collapsible in one tab —
      // not just the first one. A single file's own row (above) still opens
      // it alone, so both ways of looking at the change are available; this
      // button is specifically the "show me everything" one.
      const list = [...(cell.changedFiles?.values() || [])];
      if (!list.length) return;
      // In a git repository: the Changes pane (git, these files open). Otherwise: the Review tab in Files, as before.
      Promise.resolve(window.__kryexChangesHasRepo?.()).catch(() => false).then((git) => {
        if (git && window.__kryexOpenChanges) { window.__kryexOpenChanges({ paths: list.map((f) => f.path) }); return; }
        if (window.__kryexOpenReviewTab) window.__kryexOpenReviewTab(list);
        else window.__kryexOpenFileViewer?.(list[0].path, firstHunkLine(list[0].diff), list[0].repoRoot || '');
      });
    });

    el.querySelector('[data-chg="undo"]')?.addEventListener('click', () => {
      if (!el.classList.contains('chg-history')) openUndoSheet(cell, 'revert');
    });
    el.querySelector('[data-chg="redo"]')?.addEventListener('click', () => {
      if (!el.classList.contains('chg-history')) openUndoSheet(cell, 'reapply');
    });
  }

  /* ── Undo sheet ─────────────────────────────────────────────────────────
     Undo NEVER fires straight from the banner. A one-click revert that
     silently discards a long run is a worse failure than having no undo at
     all, so the button opens this instead: every file listed, individually
     checkable, all on by default — because the common real case is "3 of
     these 5 edits were right", not "throw it all away".

     Reverting is itself a mutation, so it goes through the same backend the
     agent's own writes do (and lands in audit.jsonl the same way) rather
     than being applied client-side. */
  function openUndoSheet(cell, mode = 'revert') {
    const reverting = mode === 'revert';
    const files = [...(cell.changedFiles?.values() || [])]
      .filter(f => (reverting ? !f.reverted : f.reverted));
    if (!files.length) return;

    const scrim = document.createElement('div');
    scrim.className = 'chg-undo-scrim open';
    scrim.innerHTML = `
      <div class="chg-undo-sheet" role="dialog" aria-modal="true" aria-label="${reverting ? 'Revert changes' : 'Re-apply changes'}">
        <div class="chg-undo-head">
          <div class="chg-undo-title">${reverting ? 'Revert changes?' : 'Re-apply changes?'}</div>
          <div class="chg-undo-sub">${reverting
            ? 'Pick what to roll back. This rewrites the files on disk.'
            : 'Pick what to put back. This re-applies the agent’s edits.'}</div>
        </div>
        <div class="chg-undo-list">
          ${files.map((f, i) => {
            const { dir, name } = splitPathForDisplay(f.path);
            // write_file used to be un-revertible (no prior content was
            // recorded anywhere). Snapshots changed that, so nothing is
            // categorically blocked any more.
            const risky = false;
            return `<label class="chg-undo-item${risky ? ' risky' : ''}">
              <input type="checkbox" checked data-i="${i}" ${risky ? 'disabled' : ''}>
              <span class="chg-undo-file">
                <span class="chg-dir">${escapeHtml(dir)}</span><span class="chg-name">${escapeHtml(name)}</span>
              </span>
              <span class="chg-counts num"><i class="chg-add">+${f.add}</i><i class="chg-del">-${f.del}</i></span>
              ${risky ? `<span class="chg-undo-warn" title="This file was fully overwritten — the previous contents were not recorded, so it can't be restored from the session log.">can't revert</span>` : ''}
            </label>`;
          }).join('')}
        </div>
        <div class="chg-undo-actions">
          <button class="btn btn-outline btn-sm" data-undo="cancel">Cancel</button>
          <button class="btn btn-primary btn-sm" data-undo="confirm">${reverting ? 'Revert selected' : 'Re-apply selected'}</button>
        </div>
      </div>`;
    document.body.appendChild(scrim);

    const close = () => scrim.remove();
    scrim.addEventListener('click', (e) => { if (e.target === scrim) close(); });
    scrim.querySelector('[data-undo="cancel"]')?.addEventListener('click', close);
    document.addEventListener('keydown', function esc(e) {
      if (e.key === 'Escape') { close(); document.removeEventListener('keydown', esc); }
    });

    scrim.querySelector('[data-undo="confirm"]')?.addEventListener('click', async () => {
      const picked = [...scrim.querySelectorAll('input[type="checkbox"]:checked:not(:disabled)')]
        .map(cb => files[parseInt(cb.dataset.i, 10)]).filter(Boolean);
      if (!picked.length) { close(); return; }
      const btn = scrim.querySelector('[data-undo="confirm"]');
      btn.disabled = true;
      btn.textContent = reverting ? 'Reverting…' : 'Re-applying…';
      try {
        const { body } = await window.__rpc('POST', '/code/files/revert', {
          conv_id: A().convId,
          direction: reverting ? 'revert' : 'reapply',
          files: picked.map(f => ({
            path: f.path, diff: f.diff,
            tool_id: (reverting ? f.firstToolId : f.lastToolId) || '',
          })),
        });
        if (!body?.ok) throw new Error(body?.error || 'failed');
        const done = new Set(body.reverted || []);
        for (const f of picked) {
          if (!done.has(f.path)) continue;
          // MARK, never delete — the banner is this turn's record and has to
          // survive, or Redo has nothing left to act on.
          const rec = cell.changedFiles.get(f.path);
          if (rec) rec.reverted = reverting;
          window.__kryexSetFileReverted?.(f.path, reverting);
          // Live-refresh the side viewer if this file is open in it, so a
          // user watching the file sees it change under them immediately.
          window.__kryexFileViewerNotifyChanged?.(f.path);
        }
        renderChangeLedger(cell);
        const refused = body.refused || [];
        if (refused.length) {
          btn.disabled = false;
          btn.textContent = reverting ? 'Revert selected' : 'Re-apply selected';
          const sub = scrim.querySelector('.chg-undo-sub');
          if (sub) {
            sub.classList.add('err');
            sub.textContent = refused.length === picked.length
              ? `Could not ${reverting ? 'revert' : 're-apply'}: ${refused[0].reason}`
              : `${done.size} done · ${refused.length} skipped (${refused[0].reason})`;
          }
          return;   // keep the sheet open so the reason is actually read
        }
        close();
      } catch (err) {
        btn.disabled = false;
        btn.textContent = reverting ? 'Revert selected' : 'Re-apply selected';
        const sub = scrim.querySelector('.chg-undo-sub');
        if (sub) { sub.textContent = `Could not complete: ${err.message || err}`; sub.classList.add('err'); }
      }
    });
  }

  // First changed line in a unified diff, so opening a file lands on the edit
  // instead of line 1. Returns undefined when it can't tell.
  function firstHunkLine(diff) {
    if (!diff) return undefined;
    const m = /^@@\s*-\d+(?:,\d+)?\s*\+(\d+)/m.exec(diff);
    return m ? parseInt(m[1], 10) : undefined;
  }

  // No checkmark, no "Done"/"Stopped" text swap on purpose — the group's
  // summary line settles to its aggregate; this only makes sure the glow
  // stops (and clears any spinner an aborted call left mid-run).
  function finalizeToolGroup(cell, aborted) {
    for (const g of cell.toolGroups) {
      setGroupRunning(g, false);
      if (aborted) g.querySelectorAll('.trow-spinner').forEach(s => s.remove());
      // Per-category red coloring lives inside aggregateHtml itself (reads
      // st.catFailed) — nothing extra needed here beyond re-rendering it.
      const agg = aggregateHtml(groupStats.get(g));
      if (agg) g.querySelector('.summary').innerHTML = agg;
    }
  }

  /* Word-by-word streamed reveal, decoupled from how bursty the underlying
     network actually is. The raw SSE deltas arrive in irregular clumps —
     confirmed in the agent trace: half a dozen text_chunk events landing
     within the same millisecond, then a gap — and rendering exactly that
     arrival pattern (even batched to one DOM write per frame) still reads
     as "stuck, then a sentence drops in," because the drop itself is still
     a whole clump appearing at once. `buf` accumulates every chunk the
     INSTANT it arrives — nothing about receiving/storing the data is ever
     delayed. Only `shown` (how much of `buf` is currently painted) trails
     behind, advancing a handful of characters on every animation frame, so
     the screen looks like continuous typing no matter how the network
     chose to clump the underlying bytes.

     The catch-up step is proportional to the backlog (`buf.length -
     shown`), floored at REVEAL_MIN_STEP — not a fixed typing speed. A
     short reply stays visually smooth without a gimmick, and the moment a
     big backlog piles up (a large burst, or a slow frame) the reveal
     accelerates on its own instead of visibly falling further and further
     behind the actual response — this is the literal answer to "don't
     keep typing slowly when there's a lot, speed up, but stay smooth when
     it's manageable."

     finalizeTurn ALWAYS force-completes every block instantly (below) —
     the animation exists only while the network itself is still the slow
     part. Once a turn is actually finished there is no reason to make the
     user wait through a trailing typewriter effect; "should be fast" and
     "should look like clean typing" are both satisfied by the same rule:
     animate while data is arriving, snap the instant it's done.

     Historical replay (renderHistoricalConv) sets `cell.finalized = true`
     BEFORE calling appendText for each saved message — reused here as the
     signal to skip the animation entirely and paint replayed history
     instantly, exactly like before this change. Nobody wants their own
     saved conversation to visibly "retype itself" every time they reopen
     the session. */
  const REVEAL_MIN_STEP = 3;     // chars/frame floor — a small tail still finishes promptly
  const REVEAL_CATCHUP  = 0.35;  // fraction of backlog consumed per frame once it's large

  /* Blur-fog word reveal, layered on TOP of the typewriter above rather than
     replacing anything about it — same buf/shown mechanics, same rAF loop,
     same catch-up-when-bursty behaviour. This only decides how each already
     -scheduled word first paints.

     The hard constraint is that textBlockTick reinstalls block.el's whole
     innerHTML from renderMarkdown() every single frame — necessary because
     markdown structure (is `**bo` eventually bold? is this line becoming a
     list?) isn't knowable until more text arrives, so nothing here can
     assume yesterday's DOM nodes still exist. Real node identity across
     frames isn't achievable without rewriting the markdown engine into an
     incremental parser, which is out of scope and not what was asked for.

     What's achievable — and is what "never re-flicker settled text" actually
     requires visually — is that a word which already finished its reveal on
     an earlier frame gets painted DIRECTLY in its resting state on the new
     frame, with no animation attached at all. A brand-new DOM node with no
     animation-name simply renders static; nothing plays, so nothing is seen
     to flicker, even though the node itself isn't the same object as last
     frame. Only words crossing the reveal frontier for the FIRST time this
     tick get the entrance animation. `revealedWordCount` is that frontier,
     and it only ever moves forward (see the Math.max below) so a markdown
     restructure that momentarily produces fewer word-tokens can never pull
     the frontier backward and replay something already shown. */
  /* First cut of this tracked "already animated" as a running word-index
     assigned by walking the rendered DOM in order. That was the actual bug
     reported: markdown resolves RETROACTIVELY (an unclosed `**bo` is plain
     text on one frame, then `**bold**` closes and it becomes a single
     <strong> text node the next; a code fence's backtick line is loose
     paragraph text right up until it closes into a real <pre><code>) —
     every one of those moments changes how many DOM text-node "words" the
     SAME already-shown span of raw content produces, which reassigns the
     walk-index for every word AFTER that point in the whole document. A
     word that was legitimately shown minutes ago suddenly lands on an index
     the reveal map has never seen, gets treated as brand new, and blurs
     back in — scattered anywhere a markdown construct happened to resolve,
     which is exactly the "blur showing up in the middle of the paragraph"
     screenshot.

     There is no index scheme that survives this while still covering the
     WHOLE document, because the document's own rendering isn't stable
     upstream of the frontier — only AT and immediately behind it. So this
     doesn't track the whole document at all: only the trailing SW_TAIL_WORDS
     words are ever candidates for animation, full stop, by construction —
     not by careful bookkeeping that can still have an edge case. Everything
     before that trailing window is left as exactly what renderMarkdown
     produced, completely unwrapped, so it is structurally impossible for
     blur to appear anywhere but the true end of the text.

     Identity within that small trailing window (so an in-progress word's
     blur isn't restarted every frame) is done by LOCAL TEXT ALIGNMENT
     against last tick's tail — a tiny, bounded comparison (at most
     SW_TAIL_WORDS items), immune to whatever markdown reshuffling happened
     earlier in the document because it never looks there. */
  // Small on purpose. A wide tail plus a slow duration is what produced the
  // "censor bar" look — a burst of backlog catching up in one tick could
  // mark most of a 14-word window "new" together, and with a slow-enough
  // duration a good chunk of them were still in their heavily-blurred early
  // phase AT THE SAME TIME, reading as a solid blurred block across a
  // couple of lines instead of a single soft trailing edge. Six words is
  // small enough that even a full-window burst is at most half a line.
  const SW_TAIL_WORDS = 6;

  // Longer responses stream fast/brisk (nobody wants to wait through a
  // slow typewriter on a long answer); short ones get a slower, more
  // deliberate reveal since there's no length pressure to hurry — a
  // continuous interpolation between the two rather than a hard cutoff, so
  // nothing visibly changes speed mid-response as it crosses a threshold.
  // Stagger is kept close to (or above) a large fraction of duration on
  // purpose: the goal is a single word or two visibly clearing at once,
  // like a small light moving through fog — not several words blurred
  // together at the same instant, which is what a short stagger relative
  // to a long duration produces.
  function revealTiming(bufLen) {
    const SHORT_LEN = 220, LONG_LEN = 2200;
    const t = Math.max(0, Math.min(1, (bufLen - SHORT_LEN) / (LONG_LEN - SHORT_LEN)));
    return {
      duration: Math.round(520 - t * (520 - 220)),   // 520ms (short) → 220ms (long)
      stagger:  Math.round(110 - t * (110 - 42)),     // 110ms (short) →  42ms (long)
    };
  }

  function wrapWordsForReveal(root, block) {
    const SKIP = new Set(['CODE', 'PRE', 'SVG', 'STYLE', 'SCRIPT']);
    // Only the last SW_TAIL_WORDS words ever animate, so find them from the
    // END instead of splitting every word of the reply (twice) each frame:
    // collect the text nodes in document order (same SKIP rule as before),
    // then count words backwards until the tail is covered. Everything
    // earlier is left exactly as renderMarkdown produced it.
    const nodes = [];
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        if (n.nodeType === 1) return SKIP.has(n.tagName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
        return n.nodeValue && n.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      },
    });
    for (let n = tw.nextNode(); n; n = tw.nextNode()) nodes.push(n);
    let need = SW_TAIL_WORDS;
    let first = nodes.length;
    for (let i = nodes.length - 1; i >= 0 && need > 0; i--) {
      let c = 0;
      for (const part of nodes[i].nodeValue.split(/\s+/)) if (part) c++;
      need -= c;
      first = i;
    }
    // need < 0: the first (-need) words of nodes[first] sit before the tail.
    let before = Math.max(0, -need);

    const now = performance.now();
    const { duration, stagger } = revealTiming(block.buf.length);
    const newTail = [];
    for (let i = first; i < nodes.length; i++) {
      const node = nodes[i];
      const parts = node.nodeValue.split(/(\s+)/);
      const frag = document.createDocumentFragment();
      for (const part of parts) {
        if (!part) continue;
        if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); continue; }
        if (before > 0) {
          // A word before the tail boundary in the node that straddles it —
          // plain text, no span, no tracking.
          frag.appendChild(document.createTextNode(part));
          before--;
          continue;
        }
        const span = document.createElement('span');
        span.textContent = part;
        newTail.push({ text: part, node: span });
        frag.appendChild(span);
      }
      node.parentNode.replaceChild(frag, node);
    }

    // Align the new tail against last tick's, so a word already mid-blur
    // keeps its original start time instead of restarting — matched purely
    // by the small window's own text content, never by a document-wide
    // index.
    const oldTail = block.tail || [];
    let overlap = 0;
    for (let L = Math.min(oldTail.length, newTail.length); L > 0; L--) {
      let match = true;
      for (let i = 0; i < L; i++) {
        if (oldTail[oldTail.length - L + i].text !== newTail[i].text) { match = false; break; }
      }
      if (match) { overlap = L; break; }
    }
    let freshCount = 0;
    for (let i = 0; i < newTail.length; i++) {
      const entry = newTail[i];
      if (i < overlap) {
        entry.t0 = oldTail[oldTail.length - overlap + i].t0;
        entry.duration = oldTail[oldTail.length - overlap + i].duration;
      } else {
        entry.t0 = now + freshCount * stagger;
        entry.duration = duration;
        freshCount++;
      }
      const elapsed = now - entry.t0;
      if (elapsed < entry.duration) {
        entry.node.className = 'sw sw-enter';
        entry.node.style.animationDelay = (entry.t0 - now) + 'ms';
        entry.node.style.animationDuration = entry.duration + 'ms';
      } else {
        entry.node.className = 'sw sw-done';
      }
    }
    block.tail = newTail.map(({ text, t0, duration }) => ({ text, t0, duration }));
    return newTail.some(e => (now - e.t0) < e.duration);
  }

  function textBlockTick(cell, block) {
    block._raf = 0;
    const backlog = block.buf.length - block.shown;
    const tailAnimating = block.tail && block.tail.some(e => e.t0 !== undefined && performance.now() - e.t0 < e.duration);
    // The original bail-if-nothing-to-do guard, extended: a block whose
    // TEXT has fully caught up can still have words mid-blur in its tail,
    // and those need their own frames too — without one they'd freeze at
    // whatever delay offset this tick left them at and never reach
    // .sw-done.
    if (backlog <= 0 && !tailAnimating) return;
    // Text fully caught up and already on screen: the remaining word blurs are
    // CSS animations on spans that are already there (fill-mode: both ends on
    // the same look as .sw-done), so there's nothing left to rebuild.
    if (backlog <= 0 && block._paintedShown === block.shown) return;
    const now = performance.now();
    if (backlog > 0) {
      const step = Math.max(REVEAL_MIN_STEP, Math.round(backlog * REVEAL_CATCHUP));
      block.shown = Math.min(block.buf.length, block.shown + step);
    }
    // Frame budget: a short reply re-renders every frame exactly as before.
    // Once re-rendering a long reply (markdown + highlighting + layout) costs
    // real time, repaint only every few frames so typing, scrolling and the
    // rest of the app stay responsive — the text still arrives smoothly and
    // flushTextBlock renders the final message in full either way.
    const gap = block._cost > 4 ? Math.min(180, block._cost * 4) : 0;
    if (gap && now - (block._paintedAt || 0) < gap && block.shown < block.buf.length) {
      scheduleReveal(cell, block);
      return;
    }
    block.conv = cell.conv;   // flushTextBlock only receives `block` — this is how it still reaches cv.filesTouched for file-reference links
    block.el.innerHTML = renderMarkdown(block.buf.slice(0, block.shown), cell.conv);
    const stillAnimating = wrapWordsForReveal(block.el, block);
    scrollToBottom(cell.conv);
    const cost = performance.now() - now;
    block._cost = block._cost ? block._cost * 0.7 + cost * 0.3 : cost;
    block._paintedAt = now;
    block._paintedShown = block.shown;
    if (block.shown < block.buf.length || stillAnimating) scheduleReveal(cell, block);
  }

  function scheduleReveal(cell, block) {
    if (block._raf) return;   // a frame is already scheduled for this block
    block._raf = requestAnimationFrame(() => textBlockTick(cell, block));
  }

  function flushTextBlock(block) {
    if (block._raf) { cancelAnimationFrame(block._raf); block._raf = 0; }
    // The original skip-if-nothing-changed guard checked only `shown` —
    // not enough once words can be sitting mid-blur in the tail with
    // fully-caught-up text: finalizing a turn while a word's .sw-enter
    // animation is still playing must still force one more plain repaint,
    // or that half-blurred span becomes the message's permanent rendered
    // state. block.tail's presence is the real signal for "this block has
    // ever had wrapper spans that need stripping."
    const needsPlainRepaint = block.shown !== block.buf.length || block.tail;
    block.shown = block.buf.length;
    if (needsPlainRepaint) block.el.innerHTML = renderMarkdown(block.buf, block.conv);
    block.tail = null;
  }

  // finalizeTurn's synchronous catch-all — every text block this cell ever
  // created (not just whichever is "current"; a block that finished
  // receiving chunks earlier but hadn't visually caught up yet still needs
  // its own force-complete), so nothing is ever left mid-typewriter once a
  // turn is genuinely over.
  function flushPendingText(cell) {
    if (!cell.textBlocks || !cell.textBlocks.length) return;
    for (const block of cell.textBlocks) flushTextBlock(block);
    scrollToBottom(cell.conv);
  }

  function appendText(cell, chunk) {
    const block = currentTextBlock(cell);
    if (block.shown === undefined) {
      block.shown = 0;
      (cell.textBlocks || (cell.textBlocks = [])).push(block);
    }
    block.buf += chunk;
    block.conv = cell.conv;
    if (cell.finalized) {
      // Historical replay — paint instantly, no reveal animation.
      block.shown = block.buf.length;
      block.el.innerHTML = renderMarkdown(block.buf, cell.conv);
      return;
    }
    scheduleReveal(cell, block);
  }

  /* ── Markdown renderer ──────────────────────────────────────────────────
     Re-parses the whole accumulated buffer on every chunk (cheap at
     response-length scale) — necessary because block boundaries (list runs,
     fences, tables) aren't known until enough text has streamed in. Covers
     headings, ordered/unordered lists, tables, fenced code blocks (language
     label + copy button), and inline bold/italic/code. Not a full CommonMark
     implementation — covers what agent responses actually produce. */
  /** Builds one clickable link chip: site favicon (falling back to a globe
   *  glyph when the site has none) + the link text. The favicon is fetched
   *  from the SITE'S OWN origin — deliberately not a third-party favicon
   *  service, which would otherwise mean every domain the agent ever
   *  mentions gets reported to that service. Works for localhost dev
   *  servers for exactly the same reason. links.js owns the click/hover
   *  behaviour (open-in-agent-browser vs open-in-default-browser); this
   *  only emits the markup. */
  function linkChip(rawUrl, innerHtml) {
    const url = rawUrl.replace(/&amp;/g, '&');
    let origin = '';
    try {
      origin = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(url) ? url : 'https://' + url).origin;
    } catch { origin = ''; }
    // The globe glyph and the favicon are NOT layered on top of each other
    // — that's what produced the overlapping-icons look. Only one is ever
    // in the flow at a time: the glyph renders immediately (favicon fetches
    // are async), and links.js swaps it out for the <img> ONLY once that
    // image has actually finished loading (its 'load' event, delegated —
    // see links.js). A site with no favicon simply never gets a 'load'
    // event, so the glyph is what's left, which is the intended fallback.
    //
    // Deliberately NO loading="lazy" here — confirmed live it silently
    // breaks this exact setup: lazy-loading defers the fetch until the
    // browser considers the image "near the viewport," which it decides
    // from the image's own layout box. A display:none image has no box at
    // all, so that condition can never be satisfied and the fetch never
    // starts — img.complete stayed false and naturalWidth stayed 0 even
    // after several seconds with zero network error, which is what showed
    // up live as "the favicon just never loads, only the globe ever
    // shows." Favicons are a few KB; fetching them eagerly costs nothing
    // worth trading correctness for.
    const icon = origin
      ? `<img class="md-link-ico" src="${escapeHtml(origin)}/favicon.ico" alt="" style="display:none">`
      : '';
    return `<a href="#" class="md-link" data-url="${escapeHtml(url)}" title="${escapeHtml(url)}">`
         + `<svg class="ico md-link-glyph" aria-hidden="true"><use href="#i-globe"/></svg>`
         + icon
         + `<span class="md-link-text">${innerHtml}</span></a>`;
  }

  // Emoji in a reply: the ones that mean something in a coding assistant's text become the app's own icons (a tick,
  // a warning sign, a folder…); anything else is kept but toned down to monochrome, so a reply never looks like a
  // chat sticker set. © ® ™ and friends are pictographic in Unicode but are just text.
  const EMOJI_ICON = {
    '✅': 'i-check', '✔': 'i-check', '☑': 'i-check', '❌': 'i-x', '✖': 'i-x', '⚠': 'i-alert', '❗': 'i-alert', '💡': 'i-bulb',
    '📁': 'i-folder', '📂': 'i-folder', '🗂': 'i-folder', '📄': 'i-file', '📋': 'i-list', '🔒': 'i-lock', '🔍': 'i-search', '🔎': 'i-search',
    '📝': 'i-pencil', '✏': 'i-pencil', '🐛': 'i-bug', '🔗': 'i-link', '📊': 'i-chart', '📈': 'i-chart', '📉': 'i-chart', '🗑': 'i-trash',
    '🔔': 'i-bell', '⏱': 'i-clock', '⏰': 'i-clock', '🕐': 'i-clock', '👤': 'i-user', '👥': 'i-users', '🔌': 'i-plug', '🛡': 'i-shield',
    '💬': 'i-chat', '⚙': 'i-settings', '🔧': 'i-settings', '🛠': 'i-settings', '✨': 'i-spark', '🎉': 'i-spark', '⭐': 'i-spark', '🌟': 'i-spark',
    '🚀': 'i-send', '➡': 'i-arrow-right', '👉': 'i-arrow-right', '⬅': 'i-arrow-left', '▶': 'i-play', '⏹': 'i-stop', '👁': 'i-eye',
    '📧': 'i-mail', '✉': 'i-mail', '🖥': 'i-monitor', '💻': 'i-monitor', '📱': 'i-smartphone', '🧠': 'i-agent-memory', '🤖': 'i-robot',
    '💾': 'i-download', '⬇': 'i-download', '⬆': 'i-upload', '📌': 'i-pin', '🗄': 'i-database', '🌐': 'i-globe', '💰': 'i-coin',
    '🧪': 'i-activity', '❓': 'i-help', 'ℹ': 'i-help', '🔑': 'i-lock', '📦': 'i-box', '🏁': 'i-check', '👍': 'i-check',
  };
  const EMOJI_RE = /\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}])*/gu;
  const EMOJI_TEXT = /^[\u00A9\u00AE\u2122\u203C\u2049\u2139\u2194-\u21AA\u2300-\u23FF\u25A0-\u25FF\u2B05-\u2B07]$/;   // text-like symbols: arrows, boxes, ©, ™ — left alone
  function emojiToIcons(s) {
    return s.replace(EMOJI_RE, (ch) => {
      const base = ch.replace(/[\uFE0F\u{1F3FB}-\u{1F3FF}]/gu, '');
      if (EMOJI_TEXT.test(base) && !EMOJI_ICON[base]) return ch;
      const ico = EMOJI_ICON[base];
      return ico ? `<svg class="ico md-emoji-ico" aria-hidden="true"><use href="#${ico}"/></svg>` : `<span class="md-emoji">${ch}</span>`;
    });
  }
  function inlineMd(raw, cv) {
    let s = emojiToIcons(escapeHtml(raw));

    // Links are pulled out to placeholders FIRST and spliced back in last,
    // so neither the emphasis passes below nor linkifyPaths can chew
    // through the generated anchor markup (a url's //, _ and * would
    // otherwise be fair game for the italic/bold regexes).
    // \x00...\x01 is a control-character sentinel that can never appear in
    // real (HTML-escaped) text, unlike a plain-text marker such as " L0 "
    // which — however unlikely — a message could theoretically contain
    // verbatim.
    const held = [];
    const hold = (html) => `\x00${held.push(html) - 1}\x01`;

    // Code spans are highest inline precedence — protect their contents
    // FIRST, before link/emphasis parsing ever sees them. Without this a
    // url written inside backticks (`https://example.com`) got linkified
    // like any other bare url, and the generated <a> markup swallowed the
    // closing backtick into its own href/text, corrupting the code span
    // instead of leaving it as inert literal text (which is the entire
    // point of backticks).
    //
    // EXCEPT: the model routinely wraps a url in backticks purely for
    // visual emphasis (`https://vercel.com`), not to mark it as literal
    // code — and a naive "protect everything" rule turned every such url
    // back into inert grey text with no favicon and no click behaviour,
    // exactly the "shown as plain text, not clickable" regression this
    // fixes. The distinguishing signal: a genuine code span containing a
    // url has OTHER content around it (`curl https://api.example.com/x`);
    // a span whose ENTIRE trimmed content is nothing but one url is,
    // unambiguously, a link the model chose to typeset in monospace, not
    // code to preserve verbatim — so that one case alone renders as a
    // link chip instead.
    const bareUrlSpan = /^(https?:\/\/\S+|localhost(?::\d+)?\S*)$/i;
    s = s.replace(/`([^`]+)`/g, (_m, code) => {
      const trimmed = code.trim();
      if (bareUrlSpan.test(trimmed)) return hold(linkChip(trimmed, trimmed));
      // Same reasoning as the url case just above: a code span whose ENTIRE
      // content is nothing but a file-path shape (`stream.js:1721`,
      // `components.css`) is the model naming a real file, not an
      // identifier to preserve verbatim — opens in our own file viewer
      // instead of sitting there as inert grey text with no way to reach
      // the file it's naming.
      if (isFileRef(trimmed)) {
        const r = resolveFileRef(cv, trimmed);
        return hold(pathLinkHtml(r.path, trimmed, r.repoRoot));
      }
      return hold(`<code>${code}</code>`);
    });

    // [label](url) — markdown links, what the agent actually emits.
    s = s.replace(/\[([^\]\n]*)\]\((https?:\/\/[^\s)]+|localhost(?::\d+)?[^\s)]*)\)/gi,
      (_m, label, url) => hold(linkChip(url, label || escapeHtml(url))));
    // [label](relative/or/absolute/path.ext) — the exact format this app's
    // own file-reference convention asks for elsewhere, and what the model
    // emits when it's naming a file rather than a webpage. Only a target
    // that actually looks like a file gets converted; anything else is left
    // untouched here (falls through unmatched, same as before this existed)
    // rather than guessed at.
    s = s.replace(/\[([^\]\n]*)\]\(([^\s)]+)\)/g, (m, label, target) => {
      if (!isFileRef(target)) return m;
      const r = resolveFileRef(cv, target);
      return hold(pathLinkHtml(r.path, label, r.repoRoot));
    });
    // Bare urls not already inside markup we just built. Only excludes
    // being immediately preceded by a quote/=/> — those mean "already
    // inside an attribute value or tag we just generated," NOT a space,
    // which is how a url shows up in ordinary prose ("see https://…") and
    // must still match.
    s = s.replace(/(?<!["'=>])\b(https?:\/\/[^\s<>()"']+)/gi,
      (_m, url) => hold(linkChip(url, url)));

    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/__([^_]+)__/g, '<strong>$1</strong>');
    s = s.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<em>$1</em>');
    s = s.replace(/(?<!_)_([^_\n]+)_(?!_)/g, '<em>$1</em>');
    s = linkifyPaths(s);
    return s.replace(/\x00(\d+)\x01/g, (_m, i) => held[+i]);
  }

  function splitTableRow(line) {
    let l = line.trim();
    if (l.startsWith('|')) l = l.slice(1);
    if (l.endsWith('|')) l = l.slice(0, -1);
    return l.split('|').map(c => c.trim());
  }

  /* Syntax-highlighted, VS-Code-styled fenced code block — the SAME
     tokenizer and token colors the file viewer panel uses on a real
     opened file (window.__kryexHighlightCode, exposed by fileviewer.js),
     so a response's code block and that same file opened for real never
     look like two different products. The language name in the header
     gets its own glyph too, resolved from the fence word via
     window.__kryexLangIcon (attachments.js) — the identical icon set
     already used for attachment chips, so "python" in a code block and
     "main.py" as an attachment wear the same snake logo.

     Cheap enough to call on every animation frame during the typewriter
     reveal: the tokenizer is one linear O(n) pass (same one already
     proven on full multi-KB files in the viewer), and renderMarkdown was
     ALREADY re-parsing this same growing buffer every frame before this
     change — this only adds token classification on top of text that was
     going to be escaped and rendered either way. */
  // Some models annotate a fence as `lang:lang:filename:lines` instead of
  // a bare language word (confirmed live: ```java:java:LinkedList.java:1-20
  // and ```python:python:linked_list.py:1-15 from the same response) — a
  // convention this app never asked for, but has to tolerate rather than
  // let poison detection. Passing that WHOLE string to the language-icon
  // lookup matched nothing, which is why the block fell back to "plain"
  // (no rules at all -> no color) with the raw ugly string as the label.
  // The language is always the first colon-separated segment; a later
  // segment that looks like a real filename (word.ext, not a bare line
  // range like "1-20") is kept too, since it's useful context the model
  // was clearly trying to convey — shown as a small secondary label.
  function parseFenceInfo(raw) {
    const parts = String(raw || '').split(':').map(s => s.trim()).filter(Boolean);
    const langToken = parts[0] || '';
    const fileToken = parts.slice(1).find(p => /\.[A-Za-z0-9]{1,8}$/.test(p) && !/^\d/.test(p));
    return { langToken, fileToken: fileToken || '' };
  }

  // Fence languages that resolve to an actually-runnable shell command —
  // NOT every language __kryexLangIcon knows about, just the three whose
  // ext genuinely means "this is meant to be typed into a shell" (see the
  // LANG_NAME_TO_EXT mapping in attachments.js: bash/sh/shell/zsh/console
  // -> sh, powershell/ps1/pwsh -> ps1, batch/bat/cmd -> bat).
  const SHELL_EXTS = new Set(['sh', 'ps1', 'bat']);

  // renderCodeBlock is a pure function of (fence info, code) — the streaming
  // reveal and history replay call it again and again for the same finished
  // blocks, so the result is kept (small LRU) instead of re-tokenizing them
  // every frame. Only the block still being written is ever re-highlighted.
  const _codeBlockCache = new Map();
  const _CODE_CACHE_MAX = 160;
  function renderCodeBlock(lang, code) {
    const key = code.length <= 200000 ? `${lang}\u0000${code}` : null;
    if (key !== null) {
      const hit = _codeBlockCache.get(key);
      if (hit !== undefined) { _codeBlockCache.delete(key); _codeBlockCache.set(key, hit); return hit; }
    }
    const out = _renderCodeBlockUncached(lang, code);
    if (key !== null) {
      _codeBlockCache.set(key, out);
      if (_codeBlockCache.size > _CODE_CACHE_MAX) _codeBlockCache.delete(_codeBlockCache.keys().next().value);
    }
    return out;
  }
  function _renderCodeBlockUncached(lang, code) {
    const trimmed = code.replace(/\n$/, '');
    const { langToken, fileToken } = parseFenceInfo(lang);
    const { ext, label, svg } = window.__kryexLangIcon?.(langToken) || { ext: '', label: langToken || 'Plain text', svg: '' };
    const internalLang = ext && window.__kryexDetectLangByExt
      ? window.__kryexDetectLangByExt(`x.${ext}`) : 'plain';
    const lineCount = Math.max(1, trimmed.split('\n').length);
    const isShell = SHELL_EXTS.has(ext);
    // A single-line shell fence ("npm run dev") reads far better with the
    // same command/flag/operator coloring the tool-row chip uses than with
    // generic bash keyword highlighting, which has nothing to say about a
    // line with no if/for/while in it at all — that's why these render as
    // one flat color today. A genuine multi-line SCRIPT keeps the real
    // tokenizer (window.__kryexHighlightCode) — flow-control keywords
    // matter more there than binary/flag coloring does.
    const useCmdColor = isShell && lineCount === 1;
    const highlighted = useCmdColor
      ? { html: colorizeShellCommand(trimmed), plain: false }
      : (window.__kryexHighlightCode
          ? window.__kryexHighlightCode(trimmed, internalLang)
          : { html: escapeHtml(trimmed), plain: true });
    let gutter = '';
    for (let i = 1; i <= lineCount; i++) gutter += i + (i < lineCount ? '\n' : '');
    // linkifyPaths runs its own regex over the STRING looking for path-like
    // substrings — safe on plain escaped text (the original behavior,
    // preserved for the oversized-file fallback below), but not worth the
    // risk of a false match landing inside a tokenized <span>'s content
    // once the body is real HTML. Clickable paths mentioned inside a code
    // block was a nice-to-have on top of plain text; it's not worth
    // chancing corrupted markup now that this is syntax-highlighted.
    const body = highlighted.plain ? linkifyPaths(highlighted.html) : highlighted.html;
    const fileBadge = fileToken
      ? `<span class="md-code-file" title="${escapeHtml(fileToken)}">${escapeHtml(fileToken)}</span>` : '';
    // Run always offered for a shell fence; Open (stage-without-executing)
    // only for a single line — embedded newlines in a real PTY write act
    // as Enter presses regardless of a trailing \r, so "type it in but
    // don't run it yet" can't be honored once there's more than one line;
    // every earlier line would already have executed by the time this
    // returns control to the user.
    const cmdAttr = escapeHtml(trimmed);
    const cmdActions = isShell
      ? `<button class="md-code-btn" data-cmd-run="${cmdAttr}" title="Run in terminal"><svg class="ico ico-sm"><use href="#i-play"/></svg></button>`
        + (lineCount === 1
          ? `<button class="md-code-btn" data-cmd-open="${cmdAttr}" title="Open in terminal"><svg class="ico ico-sm"><use href="#i-external"/></svg></button>`
          : '')
      : '';
    return `<div class="md-code">
      <div class="md-code-head">
        <span class="md-code-lang-ico">${svg}</span>
        <span class="md-code-lang">${escapeHtml(label)}</span>
        ${fileBadge}
        <div class="md-code-actions">
          ${cmdActions}
          <button class="md-code-btn md-code-copy" data-copy-code title="Copy"><svg class="ico ico-sm"><use href="#i-copy"/></svg></button>
        </div>
      </div>
      <div class="md-code-wrap">
        <pre class="md-code-gutter" aria-hidden="true">${gutter}</pre>
        <pre class="md-code-body${highlighted.plain ? ' md-code-plain' : ''}">${body}</pre>
      </div>
    </div>`;
  }

  // Marker info for one list line: how far indented, ordered vs bullet,
  // and the text after the marker. null for a non-list line.
  function listLineInfo(line) {
    const m = /^(\s*)(?:([-*])|(\d+)\.)\s+(.*)$/.exec(line);
    if (!m) return null;
    return { indent: m[1].length, ordered: m[3] !== undefined, text: m[4] };
  }

  // Groups a run of SAME-indent, SAME-type (bullet vs numbered) list lines
  // into one <ul>/<ol>, recursing into any MORE-indented list lines right
  // after an item so they nest inside that item's <li> instead of
  // interrupting the list.
  //   THE BUG THIS FIXES: every indented sub-bullet under a numbered step
  //   used to close the current <ol> outright (the old parser only grouped
  //   lines with IDENTICAL leading whitespace); the next top-level "N."
  //   line then opened a brand-new <ol>, which — being a plain <ol> with no
  //   `start` — always renders "1." again. Real report: a plan with steps
  //   1-4, each followed by its own indented bullet sub-points, rendered as
  //   "1., 1., 1., 1." in BOTH the Plan panel and the chat transcript
  //   (same shared renderer — see window.__kryexRenderMarkdown below).
  //   Nesting the sub-bullets inside the item they belong to keeps the
  //   whole step sequence in ONE <ol>, so the browser's own auto-numbering
  //   just works — and it's also the structurally correct reading of the
  //   source markdown (the bullets ARE sub-points of that step, not a
  //   sibling list interrupting it).
  function parseListBlock(lines, i, cv) {
    const { indent, ordered } = listLineInfo(lines[i]);
    let itemsHtml = '';
    while (i < lines.length) {
      // Blank line(s) inside a list don't automatically end it — same bug
      // class as the nested-sub-bullet fix above, just triggered by a
      // model's own blank line between top-level steps instead of an
      // indented sub-bullet. Real report: a numbered "NEXT STEPS" list with
      // a blank line separating step 1 from step 2 rendered as "1., 1."
      // because the blank line broke this loop, closing the <ol> after one
      // item — the next "N." line then opened a BRAND NEW <ol> with no
      // `start`, which always shows "1." again. Only treat the blank run as
      // a genuine end-of-list when nothing that continues THIS SAME list
      // (same indent + same ordered/unordered) follows it; a blank line
      // before unrelated prose still ends the list exactly as before.
      if (lines[i].trim() === '') {
        let j = i;
        while (j < lines.length && lines[j].trim() === '') j++;
        const peek = j < lines.length ? listLineInfo(lines[j]) : null;
        if (peek && peek.indent === indent && peek.ordered === ordered) {
          i = j;
          continue;
        }
        break;
      }
      const info = listLineInfo(lines[i]);
      if (!info || info.indent !== indent || info.ordered !== ordered) break;
      let itemHtml = inlineMd(info.text, cv);
      i++;
      const subInfo = i < lines.length ? listLineInfo(lines[i]) : null;
      if (subInfo && subInfo.indent > indent) {
        const [nestedHtml, next] = parseListBlock(lines, i, cv);
        itemHtml += nestedHtml;
        i = next;
      }
      itemsHtml += `<li>${itemHtml}</li>`;
    }
    const tag = ordered ? 'ol' : 'ul';
    const cls = ordered ? 'md-ol' : 'md-ul';
    return [`<${tag} class="${cls}">${itemsHtml}</${tag}>`, i];
  }

  // Line-based scan — headings/lists/tables don't need a blank-line
  // separator from surrounding text (real model output routinely omits
  // one); only plain paragraphs accumulate across consecutive plain lines.
  // Verified against a real model response with a heading directly
  // followed by a list with no blank line — an earlier blank-line-block
  // splitter silently left both as raw, unrendered `#`/`*` text.
  function renderMarkdown(text, cv) {
    const codeBlocks = [];
    const withPlaceholders = text.replace(/```(\S*)\n?([\s\S]*?)(?:```|$)/g, (_m, lang, code) => {
      codeBlocks.push({ lang, code });
      return ` CB${codeBlocks.length - 1} `;
    });

    const lines = withPlaceholders.split('\n');
    let html = '';
    let paraBuf = [];
    const flushPara = () => {
      if (paraBuf.length) { html += `<p>${paraBuf.map(l => inlineMd(l, cv)).join('<br>')}</p>`; paraBuf = []; }
    };

    let i = 0;
    while (i < lines.length) {
      const line = lines[i];

      const cbMatch = /^CB(\d+)$/.exec(line.trim());
      if (cbMatch) {
        flushPara();
        const { lang, code } = codeBlocks[Number(cbMatch[1])];
        html += renderCodeBlock(lang, code);
        i++; continue;
      }
      if (line.trim() === '') { flushPara(); i++; continue; }

      const h = /^(#{1,6})\s+(.*)$/.exec(line);
      if (h) {
        flushPara();
        const level = Math.min(h[1].length + 1, 6);   // model's h1 reads as our h2 (h1 is reserved for page titles)
        html += `<h${level} class="md-h">${inlineMd(h[2], cv)}</h${level}>`;
        i++; continue;
      }

      // Horizontal rule — three-or-more -/*/_ alone on a line, no pipes, so
      // it can never collide with a table's own `---|---|---` separator
      // row. Previously unhandled entirely: the model's own section
      // dividers (a real, common pattern — see any multi-part response)
      // just leaked through as literal dashes in a paragraph.
      if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
        flushPara();
        html += '<hr class="md-hr">';
        i++; continue;
      }

      // Blockquote — consecutive `>`-prefixed lines become one <blockquote>,
      // same accumulate-while-the-pattern-holds shape as the list handlers
      // below it.
      if (/^\s*>\s?/.test(line)) {
        flushPara();
        const quoted = [];
        while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
          quoted.push(lines[i].replace(/^\s*>\s?/, ''));
          i++;
        }
        html += `<blockquote class="md-quote">${quoted.map(l => inlineMd(l, cv)).join('<br>')}</blockquote>`;
        continue;
      }

      if (line.includes('|') && lines[i + 1] && /^[\s|:-]+$/.test(lines[i + 1]) && lines[i + 1].includes('-')) {
        flushPara();
        const head = splitTableRow(line);
        let t = '<div class="md-table-wrap"><table class="md-table"><thead><tr>' +
          head.map(c => `<th>${inlineMd(c, cv)}</th>`).join('') + '</tr></thead><tbody>';
        i += 2;
        while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
          t += '<tr>' + splitTableRow(lines[i]).map(c => `<td>${inlineMd(c, cv)}</td>`).join('') + '</tr>';
          i++;
        }
        html += t + '</tbody></table></div>';
        continue;
      }

      const topListInfo = listLineInfo(line);
      if (topListInfo) {
        flushPara();
        const [listHtml, next] = parseListBlock(lines, i, cv);
        html += listHtml;
        i = next;
        continue;
      }

      paraBuf.push(line);
      i++;
    }
    flushPara();
    return html;
  }

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-copy-code]');
    if (!btn) return;
    // Specifically the code pre, not the line-number gutter pre that now
    // sits alongside it (see renderCodeBlock) — a plain `pre` selector
    // would match whichever comes first in DOM order and copy line
    // numbers instead of code.
    const code = btn.closest('.md-code')?.querySelector('.md-code-body')?.textContent || '';
    navigator.clipboard?.writeText(code);
    // Icon-only button (Claude Code parity: "a small copy icon, not the
    // word Copy") — same swap-the-<use>-href-to-a-checkmark confirmation
    // the run_command chip's own copy button already uses, since there's
    // no text left here to flip to "Copied!".
    const icon = btn.querySelector('use');
    const orig = icon?.getAttribute('href');
    if (icon) icon.setAttribute('href', '#i-check');
    setTimeout(() => { if (icon && orig) icon.setAttribute('href', orig); }, 1200);
  });

  // A run_command row's action bar (see buildCommandChipHtml) — delegated
  // globally rather than bound per-row, since these rows render inside
  // several different containers (main transcript, side chat, sub-agent
  // panel, history replay) and a single listener here covers all of them
  // without terminal.js or side-chat.js needing to know this UI exists.
  document.addEventListener('click', (e) => {
    const runBtn = e.target.closest('[data-cmd-run]');
    const openBtn = e.target.closest('[data-cmd-open]');
    const copyBtn = e.target.closest('[data-cmd-copy]');
    if (!runBtn && !openBtn && !copyBtn) return;
    e.stopPropagation();   // never also toggle the row open/closed underneath
    if (runBtn) {
      window.__kryexRunInTerminal?.(runBtn.dataset.cmdRun);
    } else if (openBtn) {
      window.__kryexOpenInTerminal?.(openBtn.dataset.cmdOpen);
    } else if (copyBtn) {
      navigator.clipboard?.writeText(copyBtn.dataset.cmdCopy || '');
      const icon = copyBtn.querySelector('use');
      const orig = icon?.getAttribute('href');
      if (icon) icon.setAttribute('href', '#i-check');
      setTimeout(() => { if (icon && orig) icon.setAttribute('href', orig); }, 1200);
    }
  });

  // read_file's "Copy full" — deliberately NOT a copy of whatever text is
  // already in memory (that's what the OLD data-copy-full did elsewhere,
  // and was the exact bug reported: it could only ever copy the possibly-
  // truncated, gutter-numbered TOOL RESULT text, never the real complete
  // file). "Copy full" has to mean the actual file, so this fetches it
  // fresh from disk via the SAME endpoint the file-viewer panel itself
  // uses (/code/file/read — real raw content, no gutter, no truncation;
  // see handle_file_read's own docstring, code_agent.py) and copies THAT.
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-copy-full-path]');
    if (!btn) return;
    e.stopPropagation();
    const path = btn.dataset.copyFullPath || '';
    const repoRoot = btn.dataset.copyFullRoot || '';
    const orig = btn.textContent;
    if (!path || !window.__rpc) return;
    btn.textContent = 'Copying…';
    btn.disabled = true;
    try {
      const { body } = await window.__rpc('POST', '/code/file/read', { repo_path: repoRoot, path });
      if (typeof body?.content !== 'string') throw new Error(body?.error || 'read failed');
      await navigator.clipboard?.writeText(body.content);
      btn.textContent = 'Copied!';
    } catch (err) {
      btn.textContent = 'Copy failed';
      warn(`read_file copy-full failed — ${err.message}`);
    } finally {
      btn.disabled = false;
      setTimeout(() => { btn.textContent = orig; }, 1500);
    }
  });

  // Compact reference chip, not the full checklist — same "glance vs. full
  // panel" split subagentCard already uses below. The full live checklist
  // now lives in the Plan dock panel (see panels.js's renderPlanPane),
  // which reads the SAME items this stashes on the conv, so there's one
  // source of truth, not two copies that could drift out of sync.
  function upsertTodoCard(cell, ev) {
    const cv = cell.conv;
    const items = Array.isArray(ev.items) ? ev.items : [];
    cv.lastTodo = { items, note: ev.note || '' };
    // Live checklist updates belong to whichever plan is currently active
    // (see cv.activePlanId, set the moment submit_plan is proposed) — this
    // is what lets the Plan panel's per-plan history keep each plan's OWN
    // final checklist state instead of one shared blob that only ever
    // reflects the most recent manage_todo call.
    const activePlan = (cv.plans || []).find(p => p.id === cv.activePlanId);
    if (activePlan) { activePlan.todoItems = items; activePlan.todoNote = ev.note || ''; }
    // An earlier part of a reopened conversation (loaded on scroll-up): the plan data above is kept, no card.
    if (cv._histChunk) return;
    cell.todoState = { items, note: ev.note || '' };
    if (cv._todoCell && cv._todoCell !== cell) dropTodoCard(cv._todoCell);   // one checklist per conversation
    cv._todoCell = cell;
    if (!cell.todoCard) {
      // One card per turn, updated by every manage_todo call in it; placeTodo keeps it above the live tail.
      const card = document.createElement('div');
      card.className = 'todo-card';
      cell.root.insertBefore(card, cell.meta);
      cell.todoCard = card;
      cell.current = null;   // work after the plan starts its own group, so finished work stays above the checklist
      cell.root._kxCell = cell;
      new MutationObserver(() => placeTodoSoon(cell)).observe(cell.root, { childList: true });
    }
    renderTodoCard(cell);
    placeTodo(cell);
    // Keep the panel in sync live if it's already open (same event-driven
    // refresh processes/subagents already do) — not just on next open.
    window.__kryexRenderPlanPane?.();
    scrollToBottom(cell.conv);
  }

  // ── Sub-agent activity cards (delegate_task) ────────────────────────────
  // One card per subagent_id, keyed in cell.subagentCards (a turn can spawn
  // several — up to _MAX_SUBAGENTS_PER_TURN backend-side — and two or more
  // delegate_task calls in the same turn now genuinely run CONCURRENTLY,
  // not one after another; their events interleave on the wire). Same
  // insert-before-meta pattern as upsertTodoCard, each card is its own
  // element so multiple sub-agents' events updating at the same time don't
  // fight over one DOM node — this was already true before the backend
  // ever ran them concurrently, which is exactly why nothing here needed
  // to change to support it correctly.
  function subagentCard(cell, id) {
    if (!cell.subagentCards) cell.subagentCards = new Map();
    let card = cell.subagentCards.get(id);
    if (!card) {
      card = document.createElement('div');
      card.className = 'subagent-card live';
      card.dataset.subagentId = id;
      card.title = 'Click to see this sub-agent\'s full activity';
      // Clicking anywhere on the card opens the Sub-agents dock panel
      // already scrolled to and expanded on THIS exact sub-agent — the
      // inline card is the "what's happening" glance, this is the "show me
      // everything" click-through the panel owns the full log for.
      card.addEventListener('click', () => window.__kryexOpenSubagent?.(cell.conv.convId, id));
      cell.root.insertBefore(card, cell.meta);
      cell.subagentCards.set(id, card);
    }
    return card;
  }

  // Reconstructs a finished sub-agent's inline card straight from a
  // persisted `subagent_run` record (see code_agent.py's _exec_delegate_task
  // `persist()`) — used only by renderHistoricalConv, never by the live SSE
  // path. Mirrors the terminal states upsertSubagentCard's 'subagent_done'
  // case already renders, just built in one shot instead of incrementally,
  // since a reloaded session has no live events to replay through.
  function renderStaticSubagentCard(cell, rec) {
    const card = subagentCard(cell, rec.id);
    const statusLabel = rec.status === 'aborted' ? 'stopped'
      : rec.status === 'error' ? 'failed' : 'done';
    const isErr = rec.status === 'aborted' || rec.status === 'error';
    const toks = (rec.tokensIn || 0) + (rec.tokensOut || 0);
    card.classList.remove('live');
    card.innerHTML = `
      <div class="subagent-head">
        <span class="subagent-role">${escapeHtml(rec.role || 'Sub-agent')}</span>
        <span class="subagent-status${isErr ? ' err' : ''}">${escapeHtml(statusLabel)}</span>
      </div>
      <div class="subagent-task">${escapeHtml(rec.task || '')}</div>
      <div class="subagent-activity">${toks ? `${fmtTokens(toks)} tokens · ` : ''}Click to view full report →</div>`;
  }

  function upsertSubagentCard(cell, ev) {
    const card = subagentCard(cell, ev.subagent_id);
    switch (ev.type) {
      case 'subagent_start':
        card.innerHTML = `
          <div class="subagent-head">
            <span class="subagent-spinner"></span>
            <span class="subagent-role">${escapeHtml(ev.role || 'Sub-agent')}</span>
            <span class="subagent-status">delegated</span>
          </div>
          <div class="subagent-task">${escapeHtml(ev.task || '')}</div>
          <div class="subagent-activity"></div>`;
        break;
      case 'subagent_tool_call': {
        const act = card.querySelector('.subagent-activity');
        const n = (card._calls = (card._calls || 0) + 1);
        const first = Object.values(ev.args || {})[0];
        const target = typeof first === 'string' ? first.split(/[\\/]/).pop().slice(0, 60) : '';
        if (act) act.textContent = `${n} tool call${n === 1 ? '' : 's'} · ${ev.name}${target ? ` ${target}` : ''}`;
        break;
      }
      case 'subagent_tool_result': {
        // Live-only — not persisted as its own line, just proves the sub-
        // agent is progressing; the final summary is what matters at rest.
        const act = card.querySelector('.subagent-activity');
        if (act) act.textContent = 'reviewing result…';
        break;
      }
      case 'subagent_text': {
        const act = card.querySelector('.subagent-activity');
        if (act) act.textContent = 'writing summary…';
        break;
      }
      case 'subagent_done': {
        card.classList.remove('live');
        const statusEl = card.querySelector('.subagent-status');
        const spinner  = card.querySelector('.subagent-spinner');
        if (spinner) spinner.remove();
        if (ev.aborted) {
          if (statusEl) { statusEl.textContent = 'stopped'; statusEl.classList.add('err'); }
        } else if (ev.error) {
          if (statusEl) { statusEl.textContent = 'failed'; statusEl.classList.add('err'); }
        } else if (statusEl) {
          statusEl.textContent = 'done';
        }
        // Deliberately does NOT show the sub-agent's actual findings here —
        // this card is "a sub-agent ran, here's its status," not a second
        // copy of its report. The full activity + result lives in the
        // Sub-agents dock panel (click the card, see upsertSubagentCard's
        // caller in handleEvent) — showing it twice was noise the user
        // didn't ask to read unless they actually want the detail.
        const act = card.querySelector('.subagent-activity');
        const toks = (ev.tokens_in || 0) + (ev.tokens_out || 0);
        if (act) act.textContent = toks
          ? `${fmtTokens(toks)} tokens · Click to view full report →`
          : 'Click to view full report →';
        break;
      }
    }
    // Only when the card appears or finishes: following along after every event forced a layout of the whole
    // transcript per event, for every running sub-agent.
    if (ev.type === 'subagent_start' || ev.type === 'subagent_done') scrollToBottom(cell.conv);
  }

  // Strips <script> elements and on*="..." event-handler attributes before
  // an SVG payload becomes live DOM via innerHTML. The SVG is trusted model
  // output most of the time, but the model itself can be steered by
  // adversarial content it read (a file, a web page) — this is cheap
  // defense-in-depth, not a claim of full sanitization.
  function sanitizeSvg(svg) {
    return String(svg || '')
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/\son\w+\s*=\s*"(?:[^"\\]|\\.)*"/gi, '')
      .replace(/\son\w+\s*=\s*'(?:[^'\\]|\\.)*'/gi, '');
  }

  // Bakes computed fill/stroke (which already resolves any var(--token) the
  // live document has) into a CLONE of the given <svg> element, then
  // serializes it. Needed for copy/download — outside this document's own
  // DOM (an <img>, a downloaded file, a system clipboard viewer), var()
  // references to this app's theme tokens don't exist, so a raw copy of
  // the source would render with missing/black fills. The clone is a
  // fully self-contained, portable SVG matching exactly what's on screen.
  function serializeResolvedSvg(liveSvgEl) {
    const clone = liveSvgEl.cloneNode(true);
    const liveEls = [liveSvgEl, ...liveSvgEl.querySelectorAll('*')];
    const cloneEls = [clone, ...clone.querySelectorAll('*')];
    liveEls.forEach((src, i) => {
      const dst = cloneEls[i];
      if (!dst) return;
      // Only bake attributes the element actually specified — anything
      // else is inheriting a real default (e.g. the root <svg> has no fill
      // of its own; computed style still reports SVG's implicit black),
      // and stamping that in as a literal attribute would be pure noise.
      const cs = getComputedStyle(src);
      if (src.hasAttribute('fill') && cs.fill) dst.setAttribute('fill', cs.fill);
      if (src.hasAttribute('stroke') && cs.stroke) dst.setAttribute('stroke', cs.stroke);
    });
    return new XMLSerializer().serializeToString(clone);
  }

  // Rasterizes a resolved SVG string to a PNG Blob via an offscreen canvas.
  // scaleFactor renders at 2x the SVG's own viewBox size for a crisp copy/
  // download rather than whatever pixel size it happens to be shown at.
  function svgTextToPngBlob(svgText, scaleFactor = 2) {
    return new Promise((resolve, reject) => {
      const match = svgText.match(/viewBox=["']\s*[\d.-]+\s+[\d.-]+\s+([\d.]+)\s+([\d.]+)/i);
      const w = match ? parseFloat(match[1]) : 600;
      const h = match ? parseFloat(match[2]) : 400;
      const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scaleFactor));
        canvas.height = Math.max(1, Math.round(h * scaleFactor));
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((pngBlob) => {
          URL.revokeObjectURL(url);
          pngBlob ? resolve(pngBlob) : reject(new Error('canvas.toBlob returned null'));
        }, 'image/png');
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image failed to load')); };
      img.src = url;
    });
  }
  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function flashIcon(btn, iconId) {
    if (!btn) return;
    const svgEl = btn.querySelector('svg');
    const orig = svgEl?.innerHTML;
    if (svgEl) svgEl.innerHTML = `<use href="#${iconId}"/>`;
    setTimeout(() => { if (svgEl && orig) svgEl.innerHTML = orig; }, 1200);
  }

  // Zoom/copy/download controls — wired ONCE per card at creation. Zoom is
  // a CSS transform:scale on the wrap. Past 100%, dragging pans the view
  // (grab/grabbing cursor + scrollLeft/scrollTop) IN ADDITION to native
  // overflow:auto scrolling — a diagram bigger than the card needs a way
  // to move around by mouse-drag, not just a scrollbar.
  function wireDesignCardControls(card) {
    let scale = 1;
    const MIN = 0.25, MAX = 4, BTN_STEP = 0.25;
    // A physical wheel/trackpad fires many 'wheel' events per single scroll
    // gesture — using the same 0.25 button-step per EVENT made one scroll
    // gesture jump several zoom levels almost instantly. This step is
    // deliberately much smaller so the same gesture now moves smoothly in
    // small increments instead of lurching.
    const WHEEL_STEP = 0.035;
    const wrap = card.querySelector('.design-zoom-wrap');
    const pct = card.querySelector('.design-zoom-pct');
    const body = card.querySelector('.design-card-body');
    function currentSvg() { return wrap.querySelector('svg'); }
    function updateCursor() {
      if (!body) return;
      body.style.cursor = scale > 1 ? 'grab' : '';
    }
    function applyScale() {
      wrap.style.transform = `scale(${scale})`;
      if (pct) pct.textContent = `${Math.round(scale * 100)}%`;
      updateCursor();
    }
    card.querySelector('[data-act="zoom-in"]')?.addEventListener('click', () => { scale = Math.min(MAX, scale + BTN_STEP); applyScale(); });
    card.querySelector('[data-act="zoom-out"]')?.addEventListener('click', () => { scale = Math.max(MIN, scale - BTN_STEP); applyScale(); });
    pct?.addEventListener('click', () => { scale = 1; applyScale(); });
    body?.addEventListener('wheel', (e) => {
      if (!currentSvg()) return;   // nothing rendered yet — don't hijack page scroll over an empty skeleton
      e.preventDefault();
      scale = Math.min(MAX, Math.max(MIN, scale + (e.deltaY < 0 ? WHEEL_STEP : -WHEEL_STEP)));
      applyScale();
    }, { passive: false });

    // Click-drag panning once zoomed in. Pointer events (not mouse events)
    // so it works uniformly for mouse and touch/pen, and setPointerCapture
    // keeps receiving move events even if the cursor leaves the body mid-drag.
    let panning = false, startX = 0, startY = 0, startLeft = 0, startTop = 0;
    body?.addEventListener('pointerdown', (e) => {
      if (scale <= 1 || !currentSvg()) return;
      panning = true;
      body.classList.add('panning');
      body.style.cursor = 'grabbing';
      startX = e.clientX; startY = e.clientY;
      startLeft = body.scrollLeft; startTop = body.scrollTop;
      body.setPointerCapture(e.pointerId);
    });
    body?.addEventListener('pointermove', (e) => {
      if (!panning) return;
      body.scrollLeft = startLeft - (e.clientX - startX);
      body.scrollTop = startTop - (e.clientY - startY);
    });
    function endPan() {
      if (!panning) return;
      panning = false;
      body.classList.remove('panning');
      updateCursor();
    }
    body?.addEventListener('pointerup', endPan);
    body?.addEventListener('pointercancel', endPan);

    card.querySelector('[data-act="copy-svg"]')?.addEventListener('click', (e) => {
      const svgEl = currentSvg();
      if (!svgEl) return;
      navigator.clipboard?.writeText(serializeResolvedSvg(svgEl))
        .then(() => flashIcon(e.currentTarget, 'i-check'))
        .catch(() => {});
    });
    card.querySelector('[data-act="copy-img"]')?.addEventListener('click', async (e) => {
      const svgEl = currentSvg();
      if (!svgEl) return;
      try {
        const pngBlob = await svgTextToPngBlob(serializeResolvedSvg(svgEl));
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
        flashIcon(e.currentTarget, 'i-check');
      } catch (err) { warn(`design copy-image failed: ${err.message}`); }
    });
    card.querySelector('[data-act="download"]')?.addEventListener('click', () => {
      const svgEl = currentSvg();
      if (!svgEl) return;
      const title = card.querySelector('.design-card-title')?.textContent || 'design';
      const safeName = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'design';
      downloadBlob(new Blob([serializeResolvedSvg(svgEl)], { type: 'image/svg+xml' }), `${safeName}.svg`);
    });
  }

  // One card per render_design call (unlike the todo card, which is a
  // single evolving plan, a turn could in principle render more than one
  // diagram — so cards are keyed by tool_id in a per-cell Map, not a
  // singleton field). Called TWICE per design: once from the tool_call
  // event (ev.svg absent — just shows title + skeleton, as early as this
  // architecture can show it) and once from design_render (ev.svg present
  // — swaps in the real content). Skeleton-then-swap on the second call
  // happens unconditionally, live or on history replay, from this one path.
  function upsertDesignCard(cell, ev) {
    if (!cell.designCards) cell.designCards = new Map();
    let card = cell.designCards.get(ev.tool_id);
    const justCreated = !card;
    if (!card) {
      card = document.createElement('div');
      card.className = 'design-card';
      card.innerHTML = `
        <div class="design-card-head">
          <svg class="ico ico-sm"><use href="#i-layers"/></svg>
          <span class="design-card-title"></span>
          <span class="design-card-tag">Design</span>
          <span class="spacer"></span>
          <button class="btn btn-icon btn-sm" data-act="zoom-out" title="Zoom out"><svg class="ico ico-sm"><use href="#i-minus"/></svg></button>
          <span class="design-zoom-pct" title="Reset zoom">100%</span>
          <button class="btn btn-icon btn-sm" data-act="zoom-in" title="Zoom in"><svg class="ico ico-sm"><use href="#i-plus"/></svg></button>
          <button class="btn btn-icon btn-sm" data-act="copy-svg" title="Copy SVG code"><svg class="ico ico-sm"><use href="#i-code"/></svg></button>
          <button class="btn btn-icon btn-sm" data-act="copy-img" title="Copy as image"><svg class="ico ico-sm"><use href="#i-copy"/></svg></button>
          <button class="btn btn-icon btn-sm" data-act="download" title="Download SVG"><svg class="ico ico-sm"><use href="#i-external"/></svg></button>
        </div>
        <div class="design-card-body"><div class="design-zoom-wrap"><div class="design-skeleton"></div></div></div>`;
      cell.root.insertBefore(card, cell.meta);
      cell.designCards.set(ev.tool_id, card);
      card.dataset.createdAt = String(Date.now());
      cell.current = null;   // interrupts the running block, same as the todo card
      wireDesignCardControls(card);
      // Belt-and-suspenders, not the primary fix: the real bug that left
      // this skeleton spinning forever (a render_design failure never
      // reaching is_error, so resolveToolResult's error branch was
      // unreachable) is fixed server-side. This timeout only covers the
      // remaining case that fix can't reach — the tool_result/design_render
      // SSE frame itself getting lost in transit (connection drop mid-turn,
      // etc.) — so a skeleton is never permanently silent, only ever wrong
      // for at most this long.
      const DESIGN_STUCK_TIMEOUT_MS = 45_000;
      setTimeout(() => {
        if (!card.isConnected) return;             // removed from DOM already
        const wrap = card.querySelector('.design-zoom-wrap');
        if (!wrap || !wrap.querySelector('.design-skeleton')) return;  // already filled or errored
        wrap.innerHTML = `<div class="design-card-error">
          <svg class="ico ico-sm"><use href="#i-alert"/></svg>
          <span>This design never finished loading — the response may have been lost. Try asking again.</span>
        </div>`;
      }, DESIGN_STUCK_TIMEOUT_MS);
    }
    if (ev.title) card.querySelector('.design-card-title').textContent = ev.title;
    if (ev.svg == null) { scrollToBottom(cell.conv); return; }   // pre-create from tool_call — no content yet
    const wrap = card.querySelector('.design-zoom-wrap');
    // The backend has essentially ZERO real delay between the tool_call that
    // creates this card and the design_render that fills it — the model
    // already generated the full svg as part of its one tool-call turn, so
    // both events land back-to-back. A flat setTimeout(16) only guaranteed a
    // single frame, which on a fast/local backend meant the skeleton was
    // created and replaced within the same paint and never actually visible
    // ("skeleton not showing"). Instead, guarantee it stays up for at least
    // MIN_SKELETON_MS from creation, however close together the two events
    // arrive — still setTimeout, not requestAnimationFrame, since rAF can be
    // suspended indefinitely on a hidden/backgrounded window and a design
    // rendering in a background conv must still resolve.
    // History replay creates AND fills the card in this same call (the saved
    // tool_use block already has the full svg — there was never a skeleton
    // moment to preserve), so the minimum-visible-duration only applies when
    // this call found an EXISTING card from an earlier tool_call — i.e. the
    // live generate-then-swap path this fix targets.
    const MIN_SKELETON_MS = 500;
    const elapsed = Date.now() - Number(card.dataset.createdAt || Date.now());
    const delay = justCreated ? 16 : Math.max(16, MIN_SKELETON_MS - elapsed);
    setTimeout(() => {
      wrap.innerHTML = sanitizeSvg(ev.svg);
      wrap.style.transform = 'scale(1)';
      const pct = card.querySelector('.design-zoom-pct');
      if (pct) pct.textContent = '100%';
      scrollToBottom(cell.conv);
    }, delay);
    scrollToBottom(cell.conv);
  }

  /* ── Browser screenshot/opened cards ──────────────────────────────────
     Real, reported gap (with a screenshot showing the wanted layout): these
     used to render INSIDE the collapsible "Used browser_screenshot"/"Used
     browser_navigate" tool row — invisible unless the user clicked to
     expand it, exactly the opposite of what a real result deserves. Moved
     to the SAME standalone-card pattern upsertDesignCard/upsertTodoCard
     already use (insertBefore(card, cell.meta) — a real sibling in the
     turn's own DOM, not tucked inside any tool row), so both are visible
     immediately, the same way a run_command's own status line already is. */
  /* ── Images a tool call took or looked at (browser screenshots, image files read) ──────
     Shown the compact way: a small thumbnail at the end of the run's line -- visible while
     the run is collapsed -- and of the call's own row. Hovering one shows a bigger preview;
     clicking opens the full viewer (zoom, pan, arrows between every image of that run).
     Nothing breaks the run apart any more (the old full-size card did). */
  const THUMBS_SHOWN = 3;
  function attachToolImage(cell, ev) {
    const row = findToolRow(cell, ev.tool_id);
    const group = row?.closest('.tool-group');
    if (!row || !group) { upsertBrowserShotCard(cell, ev); return; }   // nothing to hang it on: the standalone card
    const dataUrl = `data:${ev.media_type || 'image/png'};base64,${ev.data}`;
    group._images = group._images || [];
    if (group._images.some(i => i.toolId === ev.tool_id)) return;
    const item = { dataUrl, name: ev.title || 'Screenshot', label: ev.title ? 'Read' : 'Screenshot', toolId: ev.tool_id };
    group._images.push(item);

    const rhead = row.querySelector('.trow-head');
    if (rhead && !rhead.querySelector('.tool-thumb')) rhead.appendChild(makeToolThumb(group, item, 'sm'));   // far right, like the run's

    const ghead = group.querySelector('.tool-group-head');
    let box = ghead.querySelector('.tg-thumbs');
    if (!box) {
      box = document.createElement('span');
      box.className = 'tg-thumbs';
      ghead.appendChild(box);
    }
    box.replaceChildren();
    const imgs = group._images;
    if (imgs.length > THUMBS_SHOWN) {
      const more = document.createElement('span');
      more.className = 'tg-thumbs-more';
      more.textContent = `+${imgs.length - THUMBS_SHOWN}`;
      box.appendChild(more);
    }
    for (const it of imgs.slice(-THUMBS_SHOWN)) box.appendChild(makeToolThumb(group, it, 'md'));
  }
  function makeToolThumb(group, item, size) {
    const t = document.createElement('span');
    t.className = `tool-thumb tool-thumb-${size}`;
    t.tabIndex = 0;
    t.setAttribute('role', 'button');
    t.setAttribute('aria-label', `Open ${item.name}`);
    const img = document.createElement('img');
    img.alt = '';
    img.decoding = 'async';
    img.src = item.dataUrl;
    t.appendChild(img);
    const open = (e) => {
      e.preventDefault();
      e.stopPropagation();                       // not a click on the run / row (that would fold it)
      hideImgPeek(true);
      const all = group._images || [item];
      window.__kryexAttachments?.openLightbox?.(all, Math.max(0, all.indexOf(item)));
    };
    t.addEventListener('click', open);
    t.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') open(e); });
    t.addEventListener('mouseenter', () => showImgPeek(t, item));
    t.addEventListener('mouseleave', () => hideImgPeek());
    t.addEventListener('focus', () => showImgPeek(t, item));
    t.addEventListener('blur', () => hideImgPeek());
    return t;
  }
  // One floating preview for the whole app, placed next to the thumbnail and kept inside the window (it flips above
  // when there's no room below, and narrows on a small window). Pointer-only: a tap opens the viewer directly.
  let imgPeek = null, imgPeekTimer = 0;
  function showImgPeek(anchor, item) {
    if (window.matchMedia?.('(hover: none)').matches) return;
    clearTimeout(imgPeekTimer);
    imgPeekTimer = setTimeout(() => {
      if (!anchor.isConnected) return;
      if (!imgPeek) {
        imgPeek = document.createElement('div');
        imgPeek.className = 'kx-img-peek';
        imgPeek.setAttribute('aria-hidden', 'true');
        imgPeek.innerHTML = `<img alt=""><div class="kx-img-peek-cap"><span class="kx-img-peek-label"></span><span class="kx-img-peek-name"></span></div>`;
        document.body.appendChild(imgPeek);
      }
      const img = imgPeek.querySelector('img');
      imgPeek.querySelector('.kx-img-peek-label').textContent = item.label;
      imgPeek.querySelector('.kx-img-peek-name').textContent = item.label === 'Read' ? item.name : '';
      const place = () => {
        if (!imgPeek.classList.contains('open')) return;
        const r = anchor.getBoundingClientRect();
        const vw = window.innerWidth, vh = window.innerHeight, pad = 16;
        const w = Math.min(380, vw - pad * 2);
        imgPeek.style.width = `${w}px`;
        const h = imgPeek.offsetHeight;
        const left = Math.max(pad, Math.min(r.right - w, vw - pad - w));
        let top = r.bottom + 8;
        if (top + h > vh - pad) top = Math.max(pad, r.top - 8 - h);
        imgPeek.style.left = `${Math.round(left)}px`;
        imgPeek.style.top = `${Math.round(top)}px`;
      };
      img.onload = place;
      if (img.getAttribute('src') !== item.dataUrl) img.src = item.dataUrl;
      imgPeek.classList.add('open');
      place();
    }, 90);
  }
  function hideImgPeek(now) {
    clearTimeout(imgPeekTimer);
    if (!imgPeek) return;
    if (now) { imgPeek.classList.remove('open'); return; }
    imgPeekTimer = setTimeout(() => imgPeek?.classList.remove('open'), 60);
  }
  window.addEventListener('scroll', () => hideImgPeek(true), true);
  window.addEventListener('resize', () => hideImgPeek(true));

  function upsertBrowserShotCard(cell, ev) {
    if (!cell.browserShotCards) cell.browserShotCards = new Map();
    if (cell.browserShotCards.has(ev.tool_id)) return;   // one card per screenshot, never rebuilt
    const dataUrl = `data:${ev.media_type || 'image/png'};base64,${ev.data}`;
    const card = document.createElement('div');
    card.className = 'browser-shot-card';
    card.innerHTML = `
      <div class="browser-shot-card-head">
        <svg class="ico ico-sm"><use href="#${ev.title ? 'i-file' : 'i-monitor'}"/></svg>
        <span class="browser-shot-card-title">${ev.title ? escapeHtml(ev.title) : 'Screenshot'}</span>
      </div>
      <img class="browser-shot-card-img" src="${dataUrl}" alt="${ev.title ? escapeHtml(ev.title) : 'Browser screenshot'}">`;
    cell.root.insertBefore(card, cell.meta);
    cell.browserShotCards.set(ev.tool_id, card);
    cell.current = null;   // interrupts the running block, same as the design/todo cards
    // Clicking opens the SAME lightbox real image attachments already use —
    // one image viewer, not a second one invented for this.
    card.querySelector('.browser-shot-card-img')?.addEventListener('click', (e) => {
      e.stopPropagation();
      window.__kryexAttachments?.openLightbox?.([{ dataUrl }], 0);
    });
    scrollToBottom(cell.conv);
  }

  function upsertBrowserOpenCard(cell, ev) {
    if (!cell.browserOpenCards) cell.browserOpenCards = new Map();
    if (cell.browserOpenCards.has(ev.tool_id)) return;   // one card per navigate/new_tab call
    const card = document.createElement('div');
    card.className = 'browser-open-card';
    card.innerHTML = `
      <svg class="ico ico-sm browser-open-card-icon"><use href="#i-globe"/></svg>
      <div class="browser-open-card-text">
        <div class="browser-open-card-title">${escapeHtml(ev.title || ev.url)}</div>
        <div class="browser-open-card-url">${escapeHtml(ev.url)}</div>
      </div>
      <button type="button" class="btn btn-sm btn-outline" data-browser-open-btn>Open</button>`;
    cell.root.insertBefore(card, cell.meta);
    cell.browserOpenCards.set(ev.tool_id, card);
    cell.current = null;
    card.querySelector('[data-browser-open-btn]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      window.__kryexShowPane?.('browser');
    });
    scrollToBottom(cell.conv);
  }

  /* ── Approval card copy ───────────────────────────────────────────────
     The card leads with a plain-English question ("Allow Kryex to edit
     index.tsx?") instead of a raw "Approval required — edit_file" string.
     Same event, same decisions, same shortcuts — only the framing changed,
     so the user reads WHAT is being asked before HOW to answer it. */
  const APPROVAL_Q = {
    read_file:      (t) => `Allow Kryex to read ${t || 'this file'}?`,
    edit_file:      (t) => `Allow Kryex to edit ${t || 'this file'}?`,
    write_file:     (t) => `Allow Kryex to write ${t || 'this file'}?`,
    run_command:    ()  => `Allow Kryex to run this command?`,
    search_code:    (t) => `Allow Kryex to search for ${t || 'this pattern'}?`,
    list_files:     (t) => `Allow Kryex to list ${t || 'this folder'}?`,
    directory_tree: (t) => `Allow Kryex to read the ${t || 'folder'} tree?`,
    delegate_task:  ()  => `Allow Kryex to start a sub-agent?`,
    submit_plan:    ()  => `Ready to code?`,
    save_skill:     (t) => `Allow Kryex to save the "${t || 'skill'}" skill?`,
    // update_project_instructions has no entry here on purpose — it's
    // aliased to a real write_file call BEFORE the approval event is ever
    // emitted (see code_agent.py's dispatch loop), so its approval card
    // always arrives with tool_name 'write_file' and the real target
    // filename (e.g. "Allow Kryex to write KRYEX.md?") — already correct,
    // already covered by the write_file entry above.

    // Governed-access tools. These MUST be listed explicitly, above the
    // generic /database|sql|query/ fallback below: that regex matches
    // "request_database_access" and titled it "Allow Kryex to query the
    // database?" — describing a request for ELEVATED PRIVILEGES as if it
    // were a read. A user approving that prompt would be consenting to
    // something quite different from what it said.
    list_governed_connections: () =>
      `Allow Kryex to read your governed connections?`,
    request_database_access: (t) =>
      `Allow Kryex to ask your admin for database access${t ? ` to ${t}` : ''}?`,
    request_browser_access: (t) =>
      `Allow Kryex to ask your admin for web access${t ? ` to ${t}` : ''}?`,
    request_mcp_access: (t) =>
      `Allow Kryex to ask your admin for access${t ? ` to ${t}` : ''}?`,
    // "@name" connections are the user's own accounts (Settings › Connectors).
    call_mcp_tool: (t) => `Allow Kryex to run ${t}?`,
  };

  function approvalTitle(ev) {
    const fn = APPROVAL_Q[ev.tool_name];
    if (fn) {
      // Governed tools identify their subject by `connection`, not by a path,
      // so shortTarget (which is path-shaped) would hand them an empty string.
      // save_skill is the same story — its subject is `name`, not a path.
      const gov = /^(request_(database|browser|mcp)_access|list_governed_connections)$/
        .test(ev.tool_name);
      const mcpT = () => {
        const c = ev.args?.connection || 'a connector', tl = ev.args?.tool || 'a tool';
        return String(c).startsWith('@') ? `${tl} using your ${c} account` : `${tl} on ${c}`;
      };
      const t = ev.tool_name === 'call_mcp_tool' ? mcpT()
        : ev.tool_name === 'save_skill' ? (ev.args?.name || '')
        : gov ? (ev.args?.connection || '') : shortTarget(ev.tool_name, ev.args);
      return fn(t);
    }
    if (/database|sql|query/i.test(ev.tool_name)) return 'Allow Kryex to query the database?';
    if (/^browser/i.test(ev.tool_name))           return 'Allow Kryex to control the browser?';
    return `Allow Kryex to run ${ev.tool_name}?`;
  }

  // The absolute path this decision is actually about. edit/write carry
  // abs_path from the backend (extra_fields); everything else falls back to
  // the raw arg. Empty for tools that aren't path-shaped (run_command etc.),
  // where the body already shows the exact command.
  function approvalPath(ev) {
    return ev.abs_path || ev.args?.path || '';
  }

  // Why we stopped. The backend sets `reason` on every gate it can explain
  // (sandbox escape, sub-agent, governed DB, browser); the dangerous-tool
  // path leaves it blank when the model supplied none — fall back to the
  // active permission mode, which IS the reason in exactly that case.
  const MODE_REASON = {
    manual:       'Manual mode asks before every action.',
    accept_edits: 'Accept-edits mode auto-approves file edits, but still asks for this.',
    plan:         'Plan mode asks before each step it carries out.',
    auto:         'Auto mode asks before actions that are hard to undo.',
  };
  function approvalReason(ev) {
    if (ev.reason) return ev.reason;
    return MODE_REASON[window.__kryexPermMode?.()] || '';
  }

  // "Connection" not "connection", "Query" not "query" — the label a person
  // would actually write, not the tool schema's own field name.
  function _prettyArgLabel(k) {
    return String(k).replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  }

  // Real user feedback: a raw `{"connection":"web-research","arguments":
  // {"query":"...","tool":"search"}}` JSON dump read as unpolished next to
  // the clean approval-path/approval-reason lines right above it — same
  // "no fancy colour and other stuffs, clean structured way" standard
  // already applied elsewhere in this app. Flattens to plain "Label: value"
  // lines (one level of nesting merged straight in — a governed call's own
  // `arguments` sub-object shows its OWN keys directly, not as a second
  // JSON blob) with no braces/quotes anywhere. Returns '' when there's
  // nothing worth showing here at all — either no args, or the ONLY
  // meaningful one is the path already shown on its own clean line above
  // (approvalPath) and repeating it here would be pure duplication (the
  // exact "package.json" case reported live: path shown cleanly, then the
  // SAME path shown again as raw JSON right below it).
  // Core flattening algorithm, shared by the approval card's own args
  // formatter AND (see formatToolArgsHtml, tool-row rendering below) every
  // ordinary tool-call row — one algorithm, two thin call-site wrappers
  // with their own class names, never two hand-kept copies that could
  // drift (same reasoning buildApprovalCardEl's own comment already gives
  // for being shared with side-chat.js). `cls` = {row, key, val} class
  // names so the two call sites stay visually independent even though the
  // underlying logic is identical.
  function flattenArgsToRows(args, cls) {
    const lines = [];
    const pushLine = (label, value) => {
      if (value === undefined || value === null || value === '') return;
      lines.push(`<div class="${cls.row}"><span class="${cls.key}">${escapeHtml(_prettyArgLabel(label))}</span><span class="${cls.val}">${escapeHtml(String(value))}</span></div>`);
    };
    for (const k of Object.keys(args || {})) {
      const v = args[k];
      if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
        // One level of flattening only — deeper structures fall back to a
        // compact inline JSON fragment rather than open-ended recursion.
        for (const [k2, v2] of Object.entries(v)) {
          if (v2 !== null && typeof v2 === 'object') pushLine(k2, JSON.stringify(v2));
          else pushLine(k2, v2);
        }
      } else if (Array.isArray(v)) {
        pushLine(k, v.join(', '));
      } else {
        pushLine(k, v);
      }
    }
    return lines;
  }

  function formatApprovalArgsHtml(ev) {
    // Real, reported duplication: `reason` and `path` are ALREADY shown,
    // unconditionally, by the card's own dedicated Reason/Path section
    // (contextHtml, built from approvalReason(ev)/approvalPath(ev) — see
    // buildApprovalCardEl) — but this function used to only special-case
    // the case where `path` was the ONLY key, so the moment a call ALSO
    // carried a `reason` (or any other args alongside path), both keys
    // leaked through here a second time, in a separate raw-args box right
    // below the exact same two facts. Both are excluded from the generic
    // dump unconditionally now — whatever's left (offset, limit, pattern,
    // connection, etc.) still renders normally.
    const args = { ...(ev.args || {}) };
    delete args.reason;
    if (approvalPath(ev)) delete args.path;
    const keys = Object.keys(args);
    if (!keys.length) return '';
    const lines = flattenArgsToRows(args, { row: 'approval-arg', key: 'approval-arg-key', val: 'approval-arg-val' });
    if (!lines.length) return '';
    // Same dark terminal-style box run_command's own .cmd already uses —
    // real user feedback singled this treatment out as the premium look to
    // match, just with clean rows inside instead of raw JSON.
    return `<div class="cmd approval-args">${lines.join('')}</div>`;
  }

  // Real, explicit design request — match a supplied reference mockup
  // exactly: the sandbox-escape warning used to be one run-on sentence
  // ("Kryex is trying to access 'X', which is outside this session's
  // sandbox (Y).") crammed into a single amber paragraph, with the SAME
  // path repeated a third time in a raw-JSON body below it. Now: a short
  // amber-bordered headline block (what's being accessed, why), then two
  // separate plain dark sections, each its own clearly labeled fact — "Your
  // current sandbox is" / "Requested path" — reusing the exact card
  // language from the reference design. sandbox_target/sandbox_root are
  // real, structured fields the backend now sends for this (see
  // _run_approval_gate's callers, code_agent.py) — not parsed back out of
  // the reason sentence, which would be fragile the moment that wording
  // ever changes.
  function buildSandboxEscapeHtml(ev) {
    const target = ev.sandbox_target || approvalPath(ev) || '';
    const root   = ev.sandbox_root || '';
    const cmdHtml = ev.tool_name === 'run_command'
      ? `<code class="cmd">${escapeHtml(ev.args?.command || '')}</code>` : '';
    // Real user feedback: the requested path used to ALSO repeat here in
    // its own "Requested path" block, right below — the SAME path already
    // shown, prominently, one block above inside the orange warning
    // itself. Two blocks saying the same path back to back only made an
    // already-tall card taller for zero new information; dropped — the
    // warning banner is the one place that path lives now.
    //
    // Second round of real user feedback: stacking a bordered box for
    // EVERY fact (Reason, "trying to access", the warning itself, current
    // sandbox) read as busier than it needed to — box fatigue, not extra
    // clarity. "Kryex is trying to access <path>" moved to plain text
    // (own color, no box) with a real copy button on the path, since
    // that's the one line someone would actually want to grab verbatim.
    // ONLY the actual warning sentence ("which is outside...") keeps the
    // bordered amber box now — that's the one fact worth visually setting
    // apart as a warning; the rest reads as ordinary informational text,
    // same as Reason above it.
    return `
      ${cmdHtml}
      <div class="approval-sbx-access">
        <div class="approval-sbx-access-head">
          <svg class="ico ico-xs"><use href="#i-shield"/></svg>
          <span>Kryex is trying to access</span>
        </div>
        ${target ? `<div class="approval-sbx-access-row">
             <code class="approval-sbx-access-path">${escapeHtml(target)}</code>
             <button class="approval-sbx-copy" data-copy-text="${escapeHtml(target)}" title="Copy path">
               <svg class="ico ico-xs"><use href="#i-copy"/></svg>
             </button>
           </div>` : ''}
      </div>
      <div class="approval-sbx-warn">which is outside this session's sandbox.</div>
      ${root ? `<div class="approval-info-block">
           <div class="approval-info-label">Your current sandbox is</div>
           <div class="approval-info-value">${escapeHtml(root)}</div>
         </div>` : ''}`;
  }

  /* The approval card's MARKUP, in one place.

     Extracted so the floating side chat (side-chat.js) renders a byte-for-
     byte identical card instead of an approximation of one — an approval is
     the single most safety-critical surface in the app, and two hand-kept
     copies of it would inevitably drift into looking (and eventually
     behaving) differently. This builds and returns an UNBOUND element:
     wiring the buttons stays with each caller, because what a decision does
     afterwards genuinely differs between the two surfaces. */
  function buildApprovalCardEl(ev, cv) {
    const card = document.createElement('div');
    card.className = 'approval' + (ev.sandbox_escape ? ' approval-sandbox' : '')
      + (ev.tool_name === 'submit_plan' ? ' approval-plan' : '');
    card.dataset.approvalId = ev.approval_id;
    card.dataset.toolId = ev.tool_id;

    // submit_plan gets real rendered markdown — the plan is a document
    // meant to be read and judged, not a JSON args dump like every other
    // gated tool. Reuses the SAME renderer the chat transcript itself
    // uses, so headings/bold/code-spans/numbered steps all render exactly
    // the way the model was told they would (see submit_plan's own
    // TOOL_DEFS description). cv is optional — renderMarkdown/inlineMd
    // already tolerate a missing one (side-chat.js's own approval surface
    // doesn't always have a cv in scope either).
    // Real path enables real syntax-highlighted diff lines — same
    // read_file-parity highlighter (renderDiff already supported a `path`
    // arg, it just never received one here) instead of plain monospace.
    // Real, reported regression: this used to be a plain exclusive ternary
    // — sandbox_escape true meant ONLY buildSandboxEscapeHtml's warning
    // banner, full stop, even for edit_file/write_file where the backend
    // ALSO sends a real ev.diff alongside it (see the DANGEROUS_TOOLS
    // dispatch branch, code_agent.py — `diff` and `sandbox_escape` are not
    // mutually exclusive fields on the same payload). That was always a
    // latent gap, but only ever showed up for an edit the AGENT discovered
    // outside the sandbox on its own — the (since-removed) user-directed
    // exemption meant an edit to a path the USER typed never reached this
    // branch. Once that exemption was removed, editing an externally-named
    // file lost its diff entirely, showing only the warning banner — the
    // exact regression reported. Fix: when both are present, show BOTH —
    // the sandbox context first (why this is pausing), the real diff right
    // after (what's actually about to change). Read-only sandbox-escape
    // gates (read_file/list_files/search_code/directory_tree) and
    // run_command have no diff at all, so they render exactly as before.
    //
    // Second real gap, same report: ev.diff can genuinely be EMPTY even
    // for a real edit_file/write_file/batch_replace call — the backend's
    // diff-preview computation (_preview_edit_diff) only produces a diff
    // when old_string actually matches the file's CURRENT real content;
    // a stale old_string (e.g. remembered from before an earlier failed
    // attempt) legitimately yields no diff at all. The non-sandbox branch
    // below already falls back to formatApprovalArgsHtml (the raw
    // old_string/new_string/content the model proposed) for exactly this
    // case — the sandbox branch didn't, so an out-of-sandbox edit with no
    // computable diff showed literally nothing beyond the warning banner,
    // even though the model's actual proposed change was right there in
    // its args the whole time.
    const _isEditLikeTool = ev.tool_name === 'edit_file' || ev.tool_name === 'write_file'
      || ev.tool_name === 'batch_replace';
    const bodyHtml = ev.tool_name === 'submit_plan'
      ? `<div class="plan-md">${renderMarkdown(String(ev.plan_markdown || ''), cv)}</div>`
      : ev.sandbox_escape
      ? buildSandboxEscapeHtml(ev) + (
          ev.diff ? renderDiff(ev.diff, approvalPath(ev), { full: true })
          : _isEditLikeTool ? formatApprovalArgsHtml(ev) : '')
      : ev.tool_name === 'run_command'
      ? `<code class="cmd">${escapeHtml(ev.args?.command || '')}</code>`
      : (ev.diff ? renderDiff(ev.diff, approvalPath(ev), { full: true }) : formatApprovalArgsHtml(ev));

    // Reason, then path, each its OWN clearly labeled section — real user
    // feedback: these used to run together as one continuous block with no
    // visual separation. Order matches Claude Code's own hierarchy (reason
    // first — WHY, then WHAT it targets). Reason text runs through
    // inlineMd (the same inline-code/bold/link renderer normal markdown
    // text uses) so backtick-quoted terms like `Data`/`set` get real
    // inline-code styling instead of showing as literal backticks.
    //
    // pathLine stays suppressed for a sandbox escape — buildSandboxEscapeHtml
    // above already shows that same path prominently, and repeating it a
    // second time here is exactly the redundant-block problem just fixed.
    // REASON is different information (the model's own stated WHY for this
    // specific call, e.g. "Fixing the method signature on line 74") and
    // was wrongly suppressed along with it — real, reported regression:
    // a sandbox-escape card showed no reason at all, even though the model
    // supplied a genuine one and every other approval card shows it.
    const pathLine = ev.sandbox_escape ? '' : approvalPath(ev);
    const reason   = approvalReason(ev);
    // Real user feedback: the Reason text was inheriting the sandbox
    // card's cautionary amber/warn styling (plus a shield icon) just
    // because it happened to sit ON a sandbox-escape card — that's the
    // WRONG signal. The sandbox banner below already owns the "this is
    // the risky/cautionary part" warning color; the model's own stated
    // reason is ordinary informational text on every OTHER approval card
    // and must read the same way here — normal color, no icon, regardless
    // of ev.sandbox_escape.
    const contextHtml = `
      ${reason ? `<div class="approval-info-section">
           <span class="approval-info-label">Reason</span>
           <div class="approval-reason">
             <span>${inlineMd(reason, cv)}</span>
           </div>
         </div>` : ''}
      ${pathLine ? `<div class="approval-info-section">
           <span class="approval-info-label">Path</span>
           <div class="approval-path">${typeof ev.args?.path === 'string' && ev.args.path
             ? `<a href="#" class="t-path-link" data-open-path="${escapeHtml(ev.args.path)}" data-repo-root="${escapeHtml(ev.repo_root || '')}" title="Open in the file panel (right-click for more)">${escapeHtml(pathLine)}</a>`
             : escapeHtml(pathLine)}</div>
         </div>` : ''}`;

    // submit_plan gets one extra, distinct control: confirming a plan no
    // longer implies relaxing the session's own gating (see the backend's
    // submit_plan dispatch branch — this used to be automatic on ANY
    // approval, which meant Manual mode silently stopped asking after the
    // first plan). "Allow once" below now means exactly what it says
    // everywhere else — proceed, current mode's gating still applies to
    // every step — and this is the deliberate, separate opt-in for the old
    // behavior. Its own row, not squeezed into the Deny/Revise/Session/Once
    // group: tried that first and even at a generous 700px card width the
    // five controls fought each other for space and truncated. A plan card
    // already carries more content than a routine diff/command card, so a
    // second, clearly-labeled row costs nothing here and never touches the
    // existing row's own well-tested layout for every OTHER approval type.
    // Bypass mode still stops for two things -- leaving the project folder and destructive
    // commands -- and the ONLY switch that lifts both is "Full autonomy in Bypass mode". The
    // backend says which one this card is (ev.bypass_hint) so the card can explain itself and
    // offer that switch, instead of leaving the user to wonder why Bypass is asking. Hidden once
    // the setting is on. The switch itself always goes through a confirm (see full-autonomy.js).
    const _bypassHintText = ev.bypass_hint === 'destructive'
      ? "Bypass mode still asks before delete, format and force-reset commands. Full autonomy stops these prompts."
      : ev.bypass_hint === 'sandbox'
      ? "Bypass mode still asks before going outside this project's folder. Full autonomy stops these prompts."
      : '';
    const bypassHintHtml = (_bypassHintText && !window.__kryexFullAutonomyBypass?.()) ? `
      <div class="approval-plan-auto-row kryex-bypass-hint">
        <span class="approval-plan-auto-hint">${escapeHtml(_bypassHintText)}</span>
        <button class="apv-btn" type="button" data-bypass-fa>
          <svg class="ico ico-xs"><use href="#i-shield"/></svg>
          <span class="apv-lbl">Turn on Full autonomy…</span>
        </button>
      </div>` : '';
    // Offered only when switching to Auto is really allowed (org policy): the button must
    // never promise a switch that can't happen. Choosing it changes the conversation's
    // visible mode to Auto; Manual itself is never quietly relaxed.
    const planAutoRowHtml = (ev.tool_name === 'submit_plan' && window.__kryexModeAllowed?.('auto') !== false) ? `
      <div class="approval-plan-auto-row">
        <span class="approval-plan-auto-hint">Or hand the rest of this plan to Auto mode:</span>
        <button class="apv-btn" data-act="plan-auto">
          <svg class="ico ico-xs"><use href="#i-spark"/></svg>
          <span class="apv-lbl">Accept plan & switch to Auto</span>
        </button>
      </div>` : '';

    // Labels carry a short variant for narrow cards (container queries in
    // components.css swap them) — the button never truncates mid-word, it
    // swaps to a shorter true label instead.
    card.innerHTML = `
      <div class="approval-head">
        <div class="approval-title">${escapeHtml(approvalTitle(ev))}</div>
        ${contextHtml}
      </div>
      ${bodyHtml ? `<div class="approval-body">${bodyHtml}</div>` : ''}
      ${planAutoRowHtml}
      ${bypassHintHtml}
      <div class="approval-actions">
        <div class="approval-group">
          <button class="apv-btn" data-act="deny">
            <span class="apv-lbl">Deny</span>
            <kbd class="apv-key">Esc</kbd>
          </button>
          <button class="apv-btn" data-act="revise">
            <svg class="ico ico-xs"><use href="#i-pencil"/></svg>
            <span class="apv-lbl">Revise</span>
          </button>
        </div>
        <div class="approval-group">
          ${(ev.policy_rule || ev.destructive) ? '' : `<button class="apv-btn" data-act="session">
            <span class="apv-lbl apv-full">Allow for session</span>
            <span class="apv-lbl apv-short">Session</span>
            <kbd class="apv-key">⇧⏎</kbd>
          </button>`}
          <button class="apv-btn apv-btn-primary" data-act="once">
            <span class="apv-lbl apv-full">Allow once</span>
            <span class="apv-lbl apv-short">Allow</span>
            <kbd class="apv-key">⏎</kbd>
          </button>
        </div>
      </div>
      <div class="approval-revise" style="display:none">
        <textarea placeholder="What should change? Denies this proposal and asks the agent to try again with your feedback…"></textarea>
        <div class="approval-revise-actions">
          <button class="apv-btn" data-act="revise-cancel">Cancel</button>
          <button class="apv-btn apv-btn-primary" data-act="revise-send">Send revision</button>
        </div>
      </div>`;
    // Wired here, not left to each caller — unlike Deny/Approve/Revise
    // (genuinely different per surface, see this function's own docstring),
    // copying the requested path to the clipboard has exactly one behavior
    // everywhere this card renders, so there's nothing for a caller to
    // customize. Same .ok-class instant-feedback convention the change-
    // ledger's own copy-path button already uses (renderChangeLedger,
    // above) — reused, not reinvented.
    card.querySelector('[data-copy-text]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const btn = e.currentTarget;
      navigator.clipboard?.writeText(btn.dataset.copyText || '');
      btn.classList.add('ok');
      setTimeout(() => btn.classList.remove('ok'), 1200);
    });
    // "Turn on Full autonomy…" -- confirm first (it is a real increase in what the agent may do
    // unattended, never a one-click flip), then set the machine-wide setting AND tell the running
    // session so the rest of THIS turn honours it. The card itself stays: the user still answers
    // this one. If the confirm module is missing the button does nothing (fails closed).
    card.querySelector('[data-bypass-fa]')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      const btn = e.currentTarget;
      btn.disabled = true;
      let ok = false;
      try { ok = !!(await window.__kryexConfirmFullAutonomy?.()); } catch { ok = false; }
      if (!ok) { btn.disabled = false; return; }
      window.__kryexSetFullAutonomyBypass?.(true);
      try {
        if (cv?.sessionId) await window.__rpc('POST', '/code/set-mode', { session_id: cv.sessionId, full_autonomy_bypass: true });
      } catch { /* the setting is saved either way; it applies from the next message */ }
      const row = card.querySelector('.kryex-bypass-hint');
      if (row) {
        row.querySelector('.approval-plan-auto-hint').textContent =
          "Full autonomy is on. This action still needs your answer; from the next one on, Bypass won't ask.";
        btn.remove();
      }
    });
    return card;
  }
  window.__kryexBuildApprovalCard = buildApprovalCardEl;

  /* Collapse a DENIED card to its one-line resolved state — the exact
     treatment the main transcript applies, shared for the same reason the
     builder above is. (An APPROVED card isn't collapsed at all in either
     surface: it's removed outright, so the next action reads as continuous
     rather than sitting under a spent gate.) */
  function markApprovalDenied(card, label) {
    card.classList.add('resolved', 'denied');
    const head = card.querySelector('.approval-head');
    head.innerHTML =
      `<svg class="ico ico-sm res-icon"><use href="#i-x"/></svg>
       <span class="approval-resolved-label">${escapeHtml(label)}</span>
       <svg class="ico ico-xs approval-resolved-chev"><use href="#i-chevron-right"/></svg>`;
    head.addEventListener('click', () => card.classList.toggle('expanded'));
    const revise = card.querySelector('.approval-revise');
    if (revise) revise.style.display = 'none';
  }
  window.__kryexMarkApprovalDenied = markApprovalDenied;

  function addApprovalCard(cell, ev) {
    const cv = cell.conv;
    // Stash the diff now — tool_result (which arrives after execution) never
    // carries it, only this pre-execution event does.
    if (ev.diff) cell.pendingDiffs.set(ev.tool_id, ev.diff);

    // The permission MODE is enforced by the backend now — it only sends an
    // approval_required for actions the chosen mode actually gates (e.g. in
    // Accept-edits it auto-runs edits and never emits a card for them). So the
    // frontend just renders whatever cards arrive. The one purely-frontend
    // convenience that remains is the per-CONVERSATION "Allow for session"
    // grant: once the user allows a tool for this conv, further cards of
    // that tool in THIS conv silently approve — a different conv's identical
    // tool still gets its own card, since sessionApprovedTools lives on the
    // ConvState, not a global.
    //
    // Sandbox-escape approvals use a DISTINCT key ("sandbox:"+tool_name)
    // rather than the bare tool name — approving a normal in-sandbox
    // edit_file for the rest of the session must never silently also
    // approve a future sandbox-ESCAPING edit_file, and vice versa. These
    // are different risk decisions even though the tool name is the same.
    const approvalKey = ev.sandbox_escape ? `sandbox:${ev.tool_name}` : ev.tool_name;
    // An admin "ask" rule (ev.policy_rule) or a destructive command
    // (ev.destructive: delete / format / force-reset style) wants the
    // engineer's OK for THIS command every time -- an earlier "Allow for
    // session" on the same tool must never answer it silently, and the card
    // offers no session grant.
    if (!ev.policy_rule && !ev.destructive && cv.sessionApprovedTools.has(approvalKey)) {
      sendApproval(cv, ev.approval_id, true);
      // No card, no resolve() — this tool is about to run just as
      // genuinely as an explicitly-clicked Allow, so it gets the same
      // "now executing" companion transition resolve() would have sent.
      window.__kryexCompanion?.onAgentEvent(cell, 'executing', ev.tool_name);
      return;
    }

    const card = buildApprovalCardEl(ev, cv);
    cell.root.insertBefore(card, cell.meta);
    // Close the running block WHILE the card is on screen, so anything that
    // arrives next lands after it rather than being back-filled above it.
    // `blockBeforeCard` is restored by resolve() if this ends up APPROVED —
    // see there for why the two outcomes have to differ.
    const blockBeforeCard = cell.current;
    cell.current = null;
    setStatus(cv, 'attention');
    notifyApprovalNeeded(cv, ev);
    // Only reached for a genuine gate — the session-approved-tools early
    // return above already handled the silent-auto-approve case, so this
    // is exactly "a human needs to look now." ev.tool_name (present for
    // every gated tool call, absent for e.g. ask_questions) lets the
    // companion keep reflecting THAT tool's own state/action for as long
    // as the card is up, instead of resetting to a generic waiting pose —
    // see the "THE BUG THIS FIXES" comment in companion.js's onAgentEvent.
    window.__kryexCompanion?.onAgentEvent(cell, 'waiting', ev.tool_name);
    // Same honesty fix as the tool_call case above — a gate sitting open is
    // NOT the agent thinking, it's the agent stopped, waiting on the human.
    // Replaces whatever the tool_call handler already put here (that
    // tool's own "Reading/Editing …" text) with an explicit ask.
    setPhraseFaded(cell, 'Waiting for your approval');

    // NOTE: the shimmer keeps running while this card waits — the block is
    // still "executing" from the user's point of view, and stopping it here
    // made the glassy animation effectively invisible on approval-heavy
    // runs (near-instant execution after each approve).
    const pendingRow = findToolRow(cell, ev.tool_id);
    const pendingGroup = pendingRow?.closest('.tool-group');
    liveCmdAwaitApproval(pendingRow);

    // Approved → the card REMOVES itself: the group's own line ("Wrote X
    // +N -M") plus the row's attached diff already tell the whole story,
    // and keeping an "Approved — write_file" strip made the same write
    // show up twice on screen. Denied/revision keeps the strip — that
    // decision has no other record in the stream.
    function resolve(approved, label, feedback = '', switchToAuto = false) {
      // Whatever the user just clicked, the gate is no longer unanswered.
      // On Allow/Allow-for-session specifically, the tool is about to
      // actually RUN — 'executing' (with the tool name) lets the
      // companion switch to a mid-execution flourish (e.g. the laptop
      // typing animation for an edit/write, right as it's really about to
      // happen) instead of just going quiet. Deny/Revise never runs
      // anything, so those just stop whatever was looping — there's
      // nothing further to show.
      window.__kryexCompanion?.onAgentEvent(cell, approved ? 'executing' : 'tool-done', ev.tool_name);
      // Gate cleared — the phrase segment must not keep saying "Waiting for
      // your approval" a second after it no longer is. Approved: the tool
      // is genuinely about to run, so switch straight to its own verb
      // (same text tool_call would have shown). Denied/revised: nothing is
      // running right now — clear it rather than leave a stale claim up;
      // the next real event (the agent's reaction, moments away) fills it
      // back in on its own.
      const toolPhrase = approved ? toolPhraseText(ev.tool_name, ev.args) : '';
      if (toolPhrase) setPhraseFaded(cell, toolPhrase);
      else hidePhrase(cell);
      // Returned so submitRevise (below) can await it before starting a new
      // turn on this same conv — matters for the cold-resume path, where
      // the decision has to actually land on disk before /code/chat reads
      // this conv's messages back for the revision turn, or the revision
      // could start from a conversation missing its own resolved tool call.
      const sent = sendApproval(cv, ev.approval_id, approved, feedback, switchToAuto);
      liveCmdApprovalResolved(pendingRow, approved);
      if (cv.running) setStatus(cv, 'running');   // gate cleared — back to "in progress"
      if (approved) {
        card.remove();
        // The card is GONE, so nothing separates this tool call from the next
        // one — reopen the group it came from and let the run keep filling it.
        //
        // Without this, Manual mode (a card before EVERY action) turned one
        // exploration into a stack of single-call groups: "Used 1 tool",
        // "Read 1 file", "Read 1 file"… each its own row, with no visible
        // reason for the split, because the thing that caused it had just
        // deleted itself. Now those collapse into one "Read 3 files" block,
        // exactly as they do when no approval is involved.
        //
        // Denied/revised deliberately does NOT restore: that card STAYS on
        // screen, so it's a real divider and the next action belongs after
        // it, not folded in above.
        //
        // Guarded on still-being-a-live-toolgroup: text arriving mid-gate
        // (or a finished turn) must not resurrect a stale block.
        if (blockBeforeCard?.type === 'toolgroup' && blockBeforeCard.el?.isConnected) {
          cell.current = blockBeforeCard;
        }
        return sent;
      }
      // No tool_result will ever come for a denied call — clear its spinner,
      // flag the row, and settle the group if nothing else is running so it
      // can't look perpetually busy.
      pendingRow?.querySelector('.trow-spinner')?.remove();
      if (pendingRow && !pendingRow.querySelector('.t-stat')) {
        const chip = document.createElement('span');
        chip.className = 'trow-stat t-stat num err';
        chip.textContent = 'denied';
        pendingRow.querySelector('.t-chev')?.before(chip);
      }
      if (pendingGroup && !groupHasActiveRow(pendingGroup)) {
        setGroupRunning(pendingGroup, false);
        const agg = aggregateHtml(groupStats.get(pendingGroup));
        if (agg) pendingGroup.querySelector('.summary').innerHTML = agg;
      }
      card.classList.add('resolved', 'denied');
      card.querySelector('.approval-head').innerHTML =
        `<svg class="ico ico-sm res-icon"><use href="#i-x"/></svg>
         <span class="approval-resolved-label">${escapeHtml(label)}</span>
         <svg class="ico ico-xs approval-resolved-chev"><use href="#i-chevron-right"/></svg>`;
      card.querySelector('.approval-head').addEventListener('click', () => card.classList.toggle('expanded'));
      // The revision text no longer arrives as its own user bubble (it rides
      // with the denial now), so show it on the card itself — otherwise the
      // user's own words would vanish from the transcript entirely.
      if (feedback) {
        const note = document.createElement('div');
        note.className = 'approval-revise-note';
        note.textContent = feedback;
        card.querySelector('.approval-head').after(note);
      }
      // The revise box was shown via an inline style — the CSS resolved-state
      // rule can't override that specificity, so clear it explicitly too.
      reviseBox.style.display = 'none';
      card.querySelector('.approval-actions').style.display = '';
      return sent;
    }
    card.querySelector('[data-act="once"]').addEventListener('click', () => resolve(true, `Approved — ${ev.tool_name}`));
    card.querySelector('[data-act="session"]')?.addEventListener('click', () => {
      cv.sessionApprovedTools.add(approvalKey);
      resolve(true, `Approved for session — ${ev.tool_name}`);
    });
    // submit_plan only (see planAutoRowHtml above) — the explicit opt-in to
    // relax this session's own gating for the plan's steps. Plain "Allow
    // once" above stays on whatever mode the user was already in. Real,
    // reported gap this closes: the backend's own relaxation used to be
    // invisible — approving this way changed HOW gating worked without the
    // bottom-right permission chip ever showing it switched to Auto. Now it
    // actually does, through the exact same real mode-switch path (org
    // policy check included) every other switch in the app already uses.
    card.querySelector('[data-act="plan-auto"]')?.addEventListener('click', () => {
      window.__kryexRequestPermMode?.('auto');
      resolve(true, 'Plan approved — switched to Auto', '', true);
    });
    card.querySelector('[data-act="deny"]').addEventListener('click', () =>
      resolve(false, `Denied — ${shortTarget(ev.tool_name, ev.args) || ev.tool_name}`));

    // Revise — swaps the action row for an inline textarea. Nothing is
    // decided yet; the proposal stays live until the user actually sends
    // (or cancels back to the normal three buttons).
    const reviseBox = card.querySelector('.approval-revise');
    const reviseTa = reviseBox.querySelector('textarea');
    card.querySelector('[data-act="revise"]').addEventListener('click', () => {
      card.querySelector('.approval-actions').style.display = 'none';
      reviseBox.style.display = 'block';
      reviseTa.focus();
    });
    card.querySelector('[data-act="revise-cancel"]').addEventListener('click', () => {
      reviseBox.style.display = 'none';
      card.querySelector('.approval-actions').style.display = 'flex';
    });
    async function submitRevise() {
      const feedback = reviseTa.value.trim();
      if (!feedback) { reviseTa.focus(); return; }
      // Context-rich prompt for the model — the diff/command it proposed
      // plus the user's feedback, so it revises THIS change, not a new task.
      const lines = ['[REVISE PREVIOUS PROPOSAL]', `Tool: ${ev.tool_name}`];
      if (ev.args?.path) lines.push(`Target: ${ev.args.path}`);
      if (ev.args?.command) lines.push(`Command: ${ev.args.command}`);
      if (ev.reason) lines.push(`Original reason: ${ev.reason}`);
      if (ev.diff) lines.push('Original diff:', '```diff', ev.diff.slice(0, 1500), '```');
      lines.push('', 'I rejected that proposal. Revise it with this feedback and propose again:', feedback);
      const sent = resolve(false, `Revision requested — ${shortTarget(ev.tool_name, ev.args) || ev.tool_name}`, feedback);
      if (cv.running) {
        // Nothing more to do. The feedback went WITH the denial (see
        // sendApproval), so the still-running turn picks it up as part of
        // the tool result and just carries on.
        //
        // This used to set cv.pendingRevise, which finishTurn then replayed
        // as a whole second turn. That cost two responses per Revise: the
        // model first answered a denial it had no explanation for ("the
        // system is blocking the operation — how would you like to
        // proceed?"), and only afterwards saw the user's actual instruction
        // arrive as a fresh message. Same text, sent twice, from the user's
        // point of view.
      } else {
        // Cold-resume path: the deny has to actually land on disk before
        // this new turn's /code/chat call reads this conv's messages back
        // — otherwise the revision could start from a conversation that's
        // still missing its own just-resolved tool call. No-op wait in the
        // normal live case (nothing else here depends on it).
        await sent;
        runTurn(cv, lines.join('\n'), feedback);
      }
    }
    reviseTa.addEventListener('keydown', (e) => {
      // stopPropagation on BOTH keys — the card-level shortcut listener below
      // owns Enter/Shift+Enter/Esc for the normal action row, but while the
      // revise textarea is open those same keys mean something else entirely
      // (submit the revision / cancel back to the row), not allow/deny.
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.stopPropagation(); submitRevise(); }
      if (e.key === 'Escape') {
        e.stopPropagation();
        reviseBox.style.display = 'none';
        card.querySelector('.approval-actions').style.display = 'flex';
      }
    });
    card.querySelector('[data-act="revise-send"]').addEventListener('click', submitRevise);
    // Enter/Shift+Enter/Esc for this card are handled by ONE global listener
    // (see the Wiring section near the bottom of this file) rather than a
    // per-card focus()+keydown pair — depending on DOM focus landing exactly
    // on this card proved unreliable in practice (composer refocus, renders,
    // etc. could silently steal it), so the shortcuts now key off "is there
    // a pending approval card for the active conv" instead of focus state.

    scrollToBottom(cv);
  }

  async function sendApproval(cv, approvalId, approved, feedback = '', switchToAuto = false) {
    try {
      if (cv.sessionId) {
        // Normal path — the backend Python thread that emitted this card is
        // still alive, blocked in _run_approval_gate, waiting on exactly
        // this session_id. `feedback` is set only by Revise; the backend
        // folds it into the denial the model sees, so the revision lands in
        // the SAME turn instead of being replayed as a second one.
        // `switchToAuto` is set only by a submit_plan card's dedicated
        // "Accept plan & switch to Auto" button (see buildApprovalCardEl) —
        // false for every other approval type and for a plain plan confirm.
        await window.__rpc('POST', '/code/approve', { session_id: cv.sessionId, approval_id: approvalId, approved, feedback, switch_to_auto: switchToAuto });
      } else {
        // Cold path — this card was RECONSTRUCTED from disk (see
        // renderHistoricalConv's data.pending_approval), meaning the app
        // was fully closed and reopened while this gate was still open.
        // The original thread is gone; there is no session_id to signal.
        // See handle_resume_approval (code_agent.py) for exactly what this
        // does and does not do — Deny is fully final here, Approve records
        // the decision but doesn't blindly re-execute the tool outside the
        // loop that owns it.
        await window.__rpc('POST', '/code/sessions/resume_approval', { conv_id: cv.convId, approval_id: approvalId, approved });
      }
      log(`approval ${approvalId} → ${approved ? 'approved' : 'denied'}`);
    } catch (e) {
      warn(`approve failed — ${e.message}`);
    }
  }

  /* ── Clarifying questions (ask_questions gate) ────────────────────────
     The agent blocks on a backend event until answers arrive, so this card
     MUST always resolve — including on dismiss, which submits "skipped"
     rather than leaving the turn hanging forever.

     One question at a time (up to 6, each with up to 6 options): pick an
     option OR type your own, move Back/Next freely with answers preserved,
     then Submit. Renders as a card in the stream so it stays in the
     transcript as a record of what was asked and answered. */
  function addQuestionsCard(cell, ev) {
    const cv = cell.conv;
    const questions = Array.isArray(ev.questions) ? ev.questions : [];
    if (!questions.length) return;
    const answers = questions.map(() => ({ picked: -1, text: '' }));
    let idx = 0;
    let resolved = false;

    const card = document.createElement('div');
    card.className = 'q-card';
    card.innerHTML = `
      <div class="q-head">
        <svg class="ico ico-sm q-ico"><use href="#i-help"/></svg>
        <span class="q-title">Before I continue</span>
        <span class="q-dots"></span>
        <span class="q-count num"></span>
        <button class="uact q-close" title="Skip these questions"><svg class="ico ico-xs"><use href="#i-x"/></svg></button>
      </div>
      <div class="q-body">
        <div class="q-text"></div>
        <div class="q-options"></div>
        <div class="q-free">
          <label class="q-free-label">Or type your own answer</label>
          <textarea class="q-input" rows="2" placeholder="Type an answer…"></textarea>
        </div>
      </div>
      <div class="q-foot">
        <button class="btn btn-outline btn-sm q-back">Back</button>
        <span class="spacer" style="flex:1"></span>
        <button class="btn btn-primary btn-sm q-next">Next</button>
      </div>`;
    cell.root.insertBefore(card, cell.meta);
    cell.current = null;
    setStatus(cv, 'attention');
    // Same honesty fix as the tool/approval states — the agent has stopped
    // and is genuinely waiting on the human here, not "thinking".
    setPhraseFaded(cell, 'Waiting for your answer');

    const $$c = (s) => card.querySelector(s);
    const optsEl = $$c('.q-options');
    const inputEl = $$c('.q-input');

    function save() {
      answers[idx].text = inputEl.value;
    }
    function render() {
      const q = questions[idx];
      $$c('.q-text').textContent = q.question || '';
      $$c('.q-count').textContent = `${idx + 1} / ${questions.length}`;
      // progress dots — clickable so you can jump straight to any question
      $$c('.q-dots').innerHTML = questions
        .map((_, i) => `<button class="q-dot${i === idx ? ' on' : ''}${answers[i].picked >= 0 || answers[i].text.trim() ? ' filled' : ''}" data-i="${i}" title="Question ${i + 1}"></button>`)
        .join('');
      $$c('.q-dots').querySelectorAll('.q-dot').forEach(d =>
        d.addEventListener('click', () => { save(); idx = +d.dataset.i; render(); }));

      const opts = Array.isArray(q.options) ? q.options : [];
      const recIdx = Number.isInteger(q.recommended_index) ? q.recommended_index : -1;
      optsEl.innerHTML = opts.map((o, i) =>
        `<button class="q-opt${answers[idx].picked === i ? ' on' : ''}" data-i="${i}"><span class="q-radio"></span><span class="q-opt-text"></span>${i === recIdx ? '<span class="q-opt-rec">Recommended</span>' : ''}</button>`
      ).join('');
      optsEl.querySelectorAll('.q-opt').forEach((b, i) => {
        b.querySelector('.q-opt-text').textContent = opts[i];
        b.addEventListener('click', () => {
          // Picking an option clears a typed answer and vice-versa — one
          // answer per question, no ambiguity about which one counts.
          answers[idx].picked = (answers[idx].picked === i ? -1 : i);
          if (answers[idx].picked >= 0) { answers[idx].text = ''; inputEl.value = ''; }
          render();
        });
      });
      optsEl.style.display = opts.length ? '' : 'none';

      const allowFree = q.allow_free_text !== false;
      $$c('.q-free').style.display = allowFree ? '' : 'none';
      $$c('.q-free-label').textContent = opts.length ? 'Or type your own answer' : 'Your answer';
      inputEl.value = answers[idx].text || '';

      $$c('.q-back').disabled = idx === 0;
      $$c('.q-next').textContent = idx === questions.length - 1 ? 'Submit' : 'Next';
    }

    inputEl.addEventListener('input', () => {
      if (inputEl.value.trim()) {         // typing overrides a picked option
        answers[idx].picked = -1;
        optsEl.querySelectorAll('.q-opt.on').forEach(b => b.classList.remove('on'));
      }
    });
    // Ctrl/Cmd+Enter advances — keeps a multi-question flow keyboard-only.
    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $$c('.q-next').click(); }
    });

    $$c('.q-back').addEventListener('click', () => { save(); if (idx > 0) { idx--; render(); } });
    $$c('.q-next').addEventListener('click', () => {
      save();
      if (idx < questions.length - 1) { idx++; render(); return; }
      submit(answers.map((a, i) => {
        if (a.picked >= 0) return String(questions[i].options[a.picked]);
        return a.text.trim();
      }));
    });
    $$c('.q-close').addEventListener('click', () => {
      // Dismiss still answers — otherwise the agent waits forever.
      submit(questions.map(() => ''), true);
    });

    function submit(list, skipped) {
      if (resolved) return;
      resolved = true;
      window.__rpc('POST', '/code/clarify', {
        session_id: cv.sessionId, clarify_id: ev.clarify_id, answers: list,
      }).catch(e => warn(`clarify failed — ${e.message}`));
      if (cv.running) setStatus(cv, 'running');
      // Gate cleared — the agent's own reaction (a fresh thinking_start) is
      // moments away and will fill this back in; don't leave "Waiting for
      // your answer" sitting there once it's no longer true.
      hidePhrase(cell);
      // Collapse to a permanent record of what was asked/answered.
      card.classList.add('answered');
      card.innerHTML = `
        <div class="q-head">
          <svg class="ico ico-sm q-ico"><use href="#i-help"/></svg>
          <span class="q-title">${skipped ? 'Questions skipped' : 'Answered'}</span>
          <svg class="ico ico-xs q-chev"><use href="#i-chevron-right"/></svg>
        </div>
        <div class="q-summary"></div>`;
      const sum = card.querySelector('.q-summary');
      questions.forEach((q, i) => {
        const row = document.createElement('div');
        row.className = 'q-sum-row';
        const qs = document.createElement('div'); qs.className = 'q-sum-q'; qs.textContent = q.question || '';
        const as = document.createElement('div'); as.className = 'q-sum-a';
        as.textContent = list[i] ? list[i] : '— skipped';
        if (!list[i]) as.classList.add('muted');
        row.append(qs, as); sum.appendChild(row);
      });
      card.querySelector('.q-head').addEventListener('click', () => card.classList.toggle('open'));
      scrollToBottom(cv);
    }

    render();
    scrollToBottom(cv);
    setTimeout(() => inputEl.focus(), 60);
  }

  /* ── Compression / auto-retry visibility ──────────────────────────────
     The agent deliberately does NOT compress until the model's learned
     ceiling is actually hit — then it compresses the non-pinned half and
     retries the same turn. That whole recovery used to be invisible here
     (the events existed; nothing rendered them), so a turn just appeared
     to stall. One live banner covers the full arc: compacting → progress →
     compacted, then it settles into a permanent, expandable record. */
  function memBanner(cell) {
    if (cell.memBanner && cell.memBanner.isConnected) return cell.memBanner;
    const b = document.createElement('div');
    b.className = 'mem-card';
    b.innerHTML = `
      <div class="mem-row">
        <svg class="ico ico-sm mem-ico"><use href="#i-agent-memory"/></svg>
        <span class="mem-text"></span>
        <span class="mem-pct num"></span>
      </div>
      <div class="meter mem-meter"><i style="width:0%"></i></div>`;
    cell.root.insertBefore(b, cell.meta);
    cell.current = null;
    cell.memBanner = b;
    return b;
  }
  /* Standalone, non-live counterpart to memBanner/onMemCompacted — used only
     by renderHistoricalConv for a persisted _compressed_marker message,
     which has no live `cell`/`ev` to hang off of. Renders straight into
     cv.inner as an already-settled 'done' card so a reopened session shows
     the exact same collapsed banner a live compression settles into,
     instead of the raw summary text as a chat bubble. */
  // "Imported from Claude Code · 1,204 messages · last active 12 Oct" — the head of an imported session.
  function appendImportNotice(cv, info) {
    clearEmptyState(cv);
    const b = document.createElement('div');
    b.className = 'kx-imp-notice';
    const name = info.name || window.__kryexImportName?.(info.provider) || 'another tool';
    const when = info.updated ? new Date(info.updated * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    const bits = [info.turns ? `${Number(info.turns).toLocaleString()} prompt${info.turns === 1 ? '' : 's'}` : '', when ? `last active ${when}` : ''].filter(Boolean);
    b.innerHTML = `<span class="kx-imp-notice-line"></span>
      <span class="kx-imp-notice-body">
        <span class="kx-imp-notice-logo" data-p="${escapeHtml(info.provider || '')}">${window.__kryexImportLogo?.(info.provider) || ''}</span>
        <span>${info.provider === 'kryex_shared' ? 'Shared by' : 'Imported from'} <b>${escapeHtml(name)}</b>${bits.length ? ' · ' + escapeHtml(bits.join(' · ')) : ''}</span>
      </span>
      <span class="kx-imp-notice-line"></span>`;
    if (info.original_cwd) b.title = `Original folder: ${info.original_cwd}`;
    if (info.provider === 'kryex_shared') {
      b.title = [info.from_email, info.original_cwd ? `Their folder: ${info.original_cwd}` : ''].filter(Boolean).join(' · ');
      if (info.note) {
        const n = document.createElement('div');
        n.className = 'kx-imp-notice-note';
        n.textContent = `“${info.note}”`;
        cv.inner.appendChild(b);
        cv.inner.appendChild(n);
        return;
      }
    }
    cv.inner.appendChild(b);
  }

  function appendCompressedMemoryBanner(cv, summaryText, cell) {
    clearEmptyState(cv);
    const b = document.createElement('div');
    b.className = 'mem-card done';
    b.innerHTML = `
      <div class="mem-row">
        <svg class="ico ico-sm mem-ico"><use href="#i-agent-memory"/></svg>
        <span class="mem-text">Earlier conversation compressed into a working summary</span>
      </div>`;
    if (summaryText) {
      const toggle = document.createElement('button');
      toggle.className = 'mem-view';
      toggle.textContent = 'View summary';
      const pre = document.createElement('pre');
      pre.className = 'mem-summary';
      pre.textContent = summaryText;
      pre.style.display = 'none';
      toggle.addEventListener('click', () => {
        const open = pre.style.display === 'none';
        pre.style.display = open ? 'block' : 'none';
        toggle.textContent = open ? 'Hide summary' : 'View summary';
      });
      b.querySelector('.mem-row').appendChild(toggle);
      b.appendChild(pre);
    }
    // Real, reported gap this closes: compression can fire MID-turn (the
    // context-limit governor runs between tool-call round-trips, not just
    // between real user turns), and this whole turn's content gets grouped
    // into ONE shared cell on replay — see the assistant branch's own "one
    // cell per TURN, not per assistant message" comment just below in this
    // same loop. A banner appended as a bare top-level sibling of cv.inner
    // therefore always lands at the OUTER EDGE of that whole grouped
    // block, never truly interleaved at its real position — every later
    // message of the SAME turn keeps appending INTO the cell that was
    // already positioned before the banner, so the banner visibly "jumps"
    // to the edge of the turn regardless of where compression actually
    // happened inside it. `cell`, when the caller has one (an in-progress
    // turn cell), nests the banner inside it — cell.root, right before
    // cell.meta — the EXACT same placement the LIVE path's own memBanner()
    // already uses for this reason. Omitted (falls back to the plain
    // top-level append, unchanged) when compression happened cleanly
    // BETWEEN turns — there's no cell to nest inside, and none is needed.
    if (cell && cell.root && cell.meta) {
      cell.root.insertBefore(b, cell.meta);
      log(`compression banner: nested inside the open turn cell (mid-turn compression) — real, live confirmation this positions correctly instead of at the transcript's edge`);
    } else {
      cv.inner.appendChild(b);
      log(`compression banner: appended between turns (no open cell at this point) — top-level placement, unchanged from before`);
    }
  }
  /* ── Compress now (context panel button; chat-actions.js paints it) ─────
     Starts /code/memory/compact for the open conversation and follows it with
     /code/memory/compact-status (it runs in the background: a long one outlasts
     a single call's wait). A card in the chat shows it running and settles like
     an automatic compression; the bar drops as soon as it is done. */
  const COMPACT_POLL_MS = 1500, COMPACT_MAX_MS = 15 * 60 * 1000;
  window.__kryexCompressNow = async () => {
    const cv = A();
    if (!cv?.convId || cv.running || cv.compacting || !window.__rpc) return;
    const convId = cv.convId;
    cv.compacting = true;
    window.__kryexPaintCompress?.();
    clearEmptyState(cv);
    const card = document.createElement('div');
    card.className = 'mem-card running';
    card.innerHTML = `
      <div class="mem-row">
        <svg class="ico ico-sm mem-ico"><use href="#i-agent-memory"/></svg>
        <span class="mem-text">Compressing earlier turns into a working summary…</span>
      </div>`;
    cv.inner.appendChild(card);
    scrollToBottom(cv);
    const fail = (msg) => {
      card.remove();
      window.__kryexToast?.(msg, { level: 'warn' });
    };
    try {
      const { status, body } = await window.__rpc('POST', '/code/memory/compact', { conv_id: convId });
      if (!body || !body.started) {
        fail((body && body.error) || (status === 409
          ? 'Kryex is working in this conversation right now. Compress when this turn finishes.'
          : "Couldn't compress right now. Your conversation is unchanged."));
        return;
      }
      let job = null;
      const t0 = Date.now();
      while (Date.now() - t0 < COMPACT_MAX_MS) {
        await new Promise((r) => setTimeout(r, COMPACT_POLL_MS));
        try { job = (await window.__rpc('POST', '/code/memory/compact-status', { conv_id: convId })).body; }
        catch { job = null; }          // a missed poll is fine; the next one asks again
        if (job && job.state !== 'running') break;
      }
      card.classList.remove('running');
      if (job && job.state === 'done' && job.compressed) {
        card.classList.add('done');
        const r = job.record || {};
        const n = r.compressed_turns || 0;
        card.querySelector('.mem-text').textContent =
          `${n} earlier turn${n === 1 ? '' : 's'} compressed into a working summary` +
          (r.pinned_kept ? ` · ${r.pinned_kept} pinned kept verbatim` : '');
        if (job.summary) {
          const toggle = document.createElement('button');
          toggle.className = 'mem-view';
          toggle.textContent = 'View summary';
          const pre = document.createElement('pre');
          pre.className = 'mem-summary';
          pre.textContent = job.summary;
          pre.style.display = 'none';
          toggle.addEventListener('click', () => {
            const open = pre.style.display === 'none';
            pre.style.display = open ? 'block' : 'none';
            toggle.textContent = open ? 'Hide summary' : 'View summary';
          });
          card.querySelector('.mem-row').appendChild(toggle);
          card.appendChild(pre);
        }
        // The bar: fresh numbers from the same ledger the panel uses.
        try {
          const st = await window.__rpc('POST', '/code/memory/state', { conv_id: convId });
          const bd = st?.body?.breakdown || {};
          const used = Number(bd.total_used_full) || Number(bd.total_used) || 0;
          if (used) { cv.ctxUsed = used; if (cv === A()) renderCtxBar(); }
        } catch { /* the next turn's reading corrects it */ }
      } else if (job && job.state === 'done') {
        card.classList.add('done');
        card.querySelector('.mem-text').textContent =
          'Nothing to compress yet — this conversation is still short, or everything older is pinned.';
      } else if (job && job.state === 'failed') {
        fail(`${job.error || 'Compression failed'}. Your conversation is unchanged.`);
      } else {
        fail('Compression is taking unusually long. Your conversation is unchanged until it finishes.');
      }
    } catch (e) {
      fail(`Couldn't compress right now — ${e?.message || e}. Your conversation is unchanged.`);
    } finally {
      cv.compacting = false;
      window.__kryexRefreshCtxBreakdown?.();
      window.__kryexPaintCompress?.();
      scrollToBottom(cv);
    }
  };

  function onMemCompacting(cell, ev) {
    const b = memBanner(cell);
    b.classList.add('running');
    b.querySelector('.mem-text').textContent =
      `Context limit reached — compressing ${ev.turns || 0} earlier turn${ev.turns === 1 ? '' : 's'}` +
      (ev.pinned ? ` (${ev.pinned} pinned kept)` : '') + '…';
    scrollToBottom(cell.conv);
  }
  function onMemProgress(cell, ev) {
    const b = memBanner(cell);
    const pct = Math.max(0, Math.min(100, Number(ev.pct) || 0));
    b.querySelector('.mem-meter i').style.width = `${pct}%`;
    b.querySelector('.mem-pct').textContent = `${pct}%`;
    if (ev.stage) b.querySelector('.mem-text').textContent = ev.stage;
  }
  function onMemCompacted(cell, ev) {
    const b = memBanner(cell);
    b.classList.remove('running');
    b.classList.add('done');
    b.querySelector('.mem-meter').remove();
    b.querySelector('.mem-pct').textContent = '';
    // "retrying" is ONLY true on the emergency path (the model actually 400'd
    // and we are re-sending). Predictive compression happens before any
    // failure, so saying "retrying" there would be a plain lie — and now that
    // charted models compress predictively, that would be the common case.
    const isRecovery = ev.reason === 'limit_reached';
    b.querySelector('.mem-text').textContent =
      `${ev.compressed_turns || 0} earlier turn${ev.compressed_turns === 1 ? '' : 's'} compressed into a working summary` +
      (ev.pinned_kept ? ` · ${ev.pinned_kept} pinned kept verbatim` : '') +
      (isRecovery ? ' — retrying' : '');

    // ── Pin demotion must be DISCLOSED, never silent (design §6.4) ────────
    // Pins are a user promise: "this survives compression". When a model is
    // too small to hold them all we keep as many as physically fit (newest
    // first) and summarise the rest — but doing that quietly would break the
    // promise invisibly, which is worse than not offering pinning at all.
    // This notice is the difference between a documented degradation and a
    // silent one.
    if (ev.pins_demoted > 0) {
      const warn = document.createElement('div');
      warn.className = 'mem-pin-warn';
      const n = ev.pins_demoted;
      warn.innerHTML =
        `<span class="mem-pin-ico" aria-hidden="true">📌</span>` +
        `<span><strong>${n} pinned message${n === 1 ? '' : 's'} could not be kept verbatim.</strong> ` +
        `This model's context is too small to hold all your pins, so the ` +
        `${n === 1 ? 'oldest one was' : `${n} oldest were`} summarised instead` +
        (ev.pinned_kept ? ` (${ev.pinned_kept} newest kept in full)` : '') +
        `. Switch to a larger model to keep every pin verbatim.</span>`;
      b.appendChild(warn);
    }
    // The summary itself stays one click away rather than dumped inline.
    if (ev.summary) {
      const toggle = document.createElement('button');
      toggle.className = 'mem-view';
      toggle.textContent = 'View summary';
      const pre = document.createElement('pre');
      pre.className = 'mem-summary';
      pre.textContent = ev.summary;
      pre.style.display = 'none';
      toggle.addEventListener('click', () => {
        const open = pre.style.display === 'none';
        pre.style.display = open ? 'block' : 'none';
        toggle.textContent = open ? 'Hide summary' : 'View summary';
      });
      b.querySelector('.mem-row').appendChild(toggle);
      b.appendChild(pre);
    }
    cell.memBanner = null;   // next compression in this turn gets a fresh card
    window.__kryexRefreshCtxBreakdown?.();
    scrollToBottom(cell.conv);
  }
  function onMemFailed(cell, ev) {
    const b = memBanner(cell);
    b.classList.remove('running');
    b.classList.add('failed');
    b.querySelector('.mem-meter')?.remove();
    b.querySelector('.mem-pct').textContent = '';
    b.querySelector('.mem-ico use').setAttribute('href', '#i-alert');
    b.querySelector('.mem-text').textContent = ev.reason === 'summarizer_unavailable'
      ? "Couldn't compress — the model was unavailable, so your full history was kept intact. Switch to a working model and continue."
      : "Couldn't compress the conversation. Your history is unchanged.";
    cell.memBanner = null;
    scrollToBottom(cell.conv);
  }

  /* ── Failure surfacing ────────────────────────────────────────────────
     Nothing the agent hits may die silently. Every failure lands in one of
     three shapes, all of them terminal for the turn:
       • soft_message  — a known provider condition the backend already
                         translated to plain language (renders like the
                         assistant talking, not a red block)
       • quota card    — a Kryex-gateway limit, which has a concrete fix,
                         so it carries a one-click "Request more access"
       • error card    — anything else: friendly sentence + actionable hint
                         + the raw technical text one click away
     Ported from the extension's proven categoriser, extended for the
     provider set the desktop supports. */
  // Is the model that just ran a Kryex-managed (gateway) one? For those, a
  // connection/TLS/auth failure most likely means access changed or the
  // gateway is unreachable — a very different message + fix from a local
  // model that isn't running.
  function activeModelIsManaged() {
    const id = $('#model-chip')?.dataset.modelId;
    const m = (window.__kryexModels || []).find(x => x.id === id);
    return !!(m && m.kryex_managed);
  }

  function friendlyError(raw, opts = {}) {
    const t = String(raw || '');
    const managed = opts.managed;
    let friendly = 'I hit an error while doing that.';
    let hint = '';
    // opts.access: the failure may mean this person's access to a Kryex model changed, so the
    // card offers "Request access" / "Refresh models". Only the access-shaped branches set it:
    // a reply that came back empty or ran out of room is not an access problem (a real user was
    // shown those buttons for exactly that, 2026-10-28).
    // The model answered but produced nothing usable — the backend already retried.
    if (/kept returning an empty response/i.test(t)) {
      friendly = "The model didn't send a reply.";
      hint = 'Nothing in your conversation was lost. Send your message again, or switch to another model.';
      return { friendly, hint, technical: t };
    }
    if (/entire response budget/i.test(t)) {
      friendly = 'The model used all of its room to think and never replied.';
      hint = 'Nothing was lost. Ask for a smaller step, or start a new session if this conversation has grown very long.';
      return { friendly, hint, technical: t };
    }
    // TLS/SSL failures FIRST — these were being swallowed by the generic
    // "urlopen error" branch and mislabelled "connection refused / is Ollama
    // running?". An SSL EOF against the Kryex gateway is the shape a revoked
    // managed model actually takes (the stream is torn down at the TLS
    // layer, not answered with a clean 403).
    if (/ssl|_ssl\.c|EOF occurred in violation of protocol|handshake|certificate|CERTIFICATE_VERIFY/i.test(t)) {
      if (managed) {
        opts.access = true;
        friendly = "I couldn't complete the request to Kryex Cloud for this model.";
        hint = "This usually means your access to this model changed, or the gateway is temporarily unreachable. Request access below, refresh the model list, or switch to another model.";
      } else {
        friendly = "The secure connection to the model API failed (TLS error).";
        hint = "The endpoint may be down, behind a proxy, or using an untrusted certificate. Verify the endpoint URL in Settings → Models.";
      }
    } else if (/getaddrinfo failed|Name or service not known|nodename nor servname|ENOTFOUND/i.test(t)) {
      friendly = "I couldn't reach the model API — the hostname can't be resolved.";
      hint = 'Check your internet connection or VPN, then try again.';
    } else if (/urlopen error|Connection refused|ECONNREFUSED/i.test(t)) {
      if (managed) {
        opts.access = true;
        friendly = "I couldn't reach Kryex Cloud for this model.";
        hint = "Your access may have changed, or the gateway is temporarily unreachable. Request access below or switch to another model.";
      } else {
        friendly = "I couldn't reach the model API — connection refused.";
        hint = 'Check the endpoint is online and reachable (local models: is Ollama / LM Studio running?).';
      }
    } else if (/timed? ?out|TimeoutError/i.test(t)) {
      friendly = 'The request to the model timed out.';
      hint = 'The model may be overloaded. Try again, or switch model in the picker.';
    } else if (/401|unauthor|invalid api key|invalid token|missing authentication/i.test(t)) {
      if (managed) {
        opts.access = true;
        friendly = "Kryex Cloud didn't accept this request for this model.";
        hint = 'Your access may have changed — request access below, refresh the model list, or switch to another model.';
      } else {
        friendly = 'My API key was rejected.';
        hint = 'Open Settings → Models and verify the API key for this provider.';
      }
    } else if (/free_models_off|free_plan_busy|free plan allows/.test(t)) {     // "free plan allows": Kryex's pace limit, never a provider's
      // Kryex's free models: this account doesn't include them (kryex-cloud app/free_access.py), or the free plan has
      // paused this one for today (app/free_guard.py). Not an access request: the server's own message says why and
      // what still works -- another model, or the person's own model or key.
      friendly = /free_plan_busy/.test(t) ? "This free model is paused for today."
        : /free plan allows/.test(t) ? "Kryex's free plan asked to slow down for a moment."
        : "This account doesn't include Kryex's free models.";
      hint = 'Add your own model or API key in Settings → Models to keep working.';
      const m = t.match(/\\?"message\\?"\s*:\s*\\?"((?:[^"\\]|\\.){10,900}?)\\?"\s*[,}]/);
      if (m) { try { hint = JSON.parse('"' + m[1].replace(/\\\\"/g, '\\"') + '"'); } catch (_) { /* keep the generic hint */ } }
      return { friendly, hint, technical: t };
    } else if (/model_access_denied|not available on your plan|don'?t have access to|no access to this model/i.test(t)) {
      // The gateway's own access-denied signal — the clearest "your access
      // to this Kryex model was revoked" case. Always offer request-access.
      opts.forceManaged = true;
      opts.access = true;
      friendly = "You don't have access to this model.";
      hint = 'Your admin can grant it — request access below. Meanwhile pick another model to keep working.';
    } else if (/403|forbidden|access denied/i.test(t)) {
      if (managed) {
        opts.access = true;
        friendly = 'Kryex Cloud denied access to this model.';
        hint = 'Your access may have been revoked — request access below, or switch to another model.';
      } else {
        friendly = 'The model API denied this request.';
        hint = "Your account may not have access to this model — verify your key/permissions or try a different one.";
      }
    } else if (/429|rate.?limit|too many requests/i.test(t)) {
      friendly = "I'm being rate-limited by the model API.";
      hint = 'Wait a moment and try again, or switch to a different model.';
    } else if (/quota|insufficient.?credit|payment|billing|requires more credits|can only afford|\b402\b/i.test(t)) {
      // Checked BEFORE the context branch on purpose: OpenRouter's 402 text
      // contains "max_tokens", which used to be misreported as a context
      // problem — telling the user to compress a brand-new empty chat.
      friendly = 'The provider rejected this for a billing/credits reason — not a context problem.';
      hint = "Kryex auto-reduces its output size to fit your balance where it can. Top up on the provider's dashboard, or pick a different model.";
    } else if (/context.?length|max.?tokens|too long|context window/i.test(t)) {
      friendly = "This turn exceeded the model's context window.";
      hint = 'Kryex compresses and retries automatically; if it keeps happening, start a new session.';
    } else if (/model_not_found|no such model|unknown model/i.test(t)) {
      friendly = "The provider doesn't recognise this model id.";
      hint = 'Open Settings → Models and re-check the Model ID (Azure: this is the deployment name).';
    }
    return { friendly, hint, technical: t };
  }

  /* Retry on an error card (2026-11-05): carries on from exactly where the failed reply stopped -- the backend's
     trigger="retry" adds nothing to the conversation when it already ends where the work stopped, so the next model
     call is the one that failed. Offered only on the conversation's newest reply, and gone once any new turn starts. */
  function attachRetry(card, cell) {
    if (!card || !cell?.conv || card.querySelector('.err-retry')) return;
    let row = card.querySelector('.err-actions');
    if (!row) {
      row = document.createElement('div');
      row.className = 'err-actions';
      const body = card.querySelector('.err-body');
      card.insertBefore(row, body || null);
    }
    const btn = document.createElement('button');
    btn.className = 'btn btn-primary btn-sm err-retry';
    btn.innerHTML = '<svg class="ico ico-xs"><use href="#i-refresh"/></svg><span>Retry</span>';
    btn.title = 'Carry on from where it stopped';
    btn.addEventListener('click', (e) => { e.stopPropagation(); retryFromError(cell, btn); });
    row.insertBefore(btn, row.firstChild);
  }
  function retryFromError(cell, btn) {
    const cv = cell?.conv;
    if (!cv?.convId) return;
    if (cv.running) { window.__kryexToast?.('Wait for the current reply to finish, then retry.', { duration: 4000 }); return; }
    if (btn) btn.disabled = true;
    runTurn(cv, 'Continue', '', null, { skipUserCell: true, resume: true });
  }
  function dropRetryButtons(cv) {
    cv?.inner?.querySelectorAll('.err-retry').forEach((b) => {
      const row = b.parentElement;
      b.remove();
      if (row && row.classList.contains('err-actions') && !row.children.length) row.remove();
    });
  }
  function appendRetryLine(cv) {
    clearEmptyState(cv);
    const b = document.createElement('div');
    b.className = 'mem-card done retry-line';
    b.innerHTML = '<div class="mem-row"><svg class="ico ico-sm mem-ico"><use href="#i-refresh"/></svg><span class="mem-text">Retried from where it stopped</span></div>';
    cv.inner.appendChild(b);
  }
  window.__kryexRetryFromError = retryFromError;
  function addErrorCard(cell, message, detail, cardOpts = {}) {
    // friendlyError may upgrade to managed (e.g. the gateway's explicit
    // access-denied signal) via opts.forceManaged, read back after the call.
    const opts = { managed: activeModelIsManaged() };
    const info = friendlyError(`${message || ''}${detail ? '\n' + detail : ''}`, opts);
    const managed = (opts.managed || opts.forceManaged) && opts.access;
    const modelId = $('#model-chip')?.dataset.modelId || '';
    const card = document.createElement('div');
    card.className = 'err-card';
    card.innerHTML = `
      <button class="err-head">
        <svg class="ico ico-sm err-ico"><use href="#i-alert"/></svg>
        <span class="err-summary"></span>
        <svg class="ico ico-xs err-chev"><use href="#i-chevron-right"/></svg>
      </button>
      ${info.hint ? `<div class="err-hint"></div>` : ''}
      ${managed ? `<div class="err-actions">
        <button class="btn btn-primary btn-sm err-req">Request access</button>
        <button class="btn btn-outline btn-sm err-refresh">Refresh models</button>
      </div>` : ''}
      <div class="err-body"><pre class="err-pre"></pre></div>`;
    card.querySelector('.err-summary').textContent = info.friendly;
    if (info.hint) card.querySelector('.err-hint').textContent = info.hint;
    card.querySelector('.err-pre').textContent = info.technical || '(no further detail)';
    card.querySelector('.err-head').addEventListener('click', () => card.classList.toggle('open'));

    if (managed) {
      // A managed model that just failed may have been revoked — re-sync the
      // gateway list so a now-disallowed model drops out of the picker (the
      // next /models/list triggers the backend's gateway sync). Matches the
      // extension, which prunes revoked models from the list automatically.
      window.__kryexReloadModels?.();
      const req = card.querySelector('.err-req');
      const actions = card.querySelector('.err-actions');
      req?.addEventListener('click', async () => {
        // The chip holds this install's id ("kryex-laguna-xs"); Kryex Cloud knows the model by its
        // gateway key ("kryex/laguna-xs"). Sending the local id was answered "Unknown model" — and
        // that answer was never read, so the card said "Request sent" for a request that never existed.
        const m = (window.__kryexModels || []).find(x => x.id === modelId);
        const key = (m && m.kryex_managed && m.model_id) || modelId;
        req.disabled = true; req.textContent = 'Sending…';
        let body = null;
        try { ({ body } = await window.__rpc('POST', '/account/request-access', { model_key: key, kind: 'access' })); } catch (_) { body = null; }
        if (body && body.ok) {
          actions.innerHTML = `<span class="quota-sent"></span>`;
          actions.querySelector('.quota-sent').textContent = body.message || 'Request sent — your admin has been notified.';
        } else {
          req.disabled = false; req.textContent = 'Try again';
          let err = actions.querySelector('.quota-err');
          if (!err) { err = document.createElement('span'); err.className = 'quota-err'; actions.prepend(err); }
          err.textContent = (body && body.message) || "Couldn't reach Kryex — try again.";
        }
      });
      card.querySelector('.err-refresh')?.addEventListener('click', (e) => {
        const btn = e.currentTarget; btn.textContent = 'Refreshing…'; btn.disabled = true;
        Promise.resolve(window.__kryexReloadModels?.()).finally(() => {
          setTimeout(() => { btn.textContent = 'Refresh models'; btn.disabled = false; }, 600);
        });
      });
    }

    cell.root.insertBefore(card, cell.meta);
    cell.current = null;
    if (cardOpts.retry) attachRetry(card, cell);
    scrollToBottom(cell.conv);
    return card;
  }

  function addQuotaCard(cell, message, modelId, quota) {
    const card = document.createElement('div');
    card.className = 'quota-card';
    card.innerHTML = `
      <div class="quota-head">
        <svg class="ico ico-sm quota-ico"><use href="#i-clock"/></svg>
        <span class="quota-summary"></span>
      </div>
      <div class="quota-actions">
        <button class="btn btn-primary btn-sm quota-btn">${quota?.topups?.auto ? 'Get more now' : 'Request more access'}</button>
      </div>`;
    const resetAt = quota && quota.reset_at ? new Date(quota.reset_at) : null;
    let resetNote = '';
    if (resetAt && !isNaN(resetAt)) {
      const sameDay = resetAt.toDateString() === new Date().toDateString();
      resetNote = ' Resets ' + (sameDay ? '' : resetAt.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ')
        + resetAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + '.';
    }
    card.querySelector('.quota-summary').textContent = (message || 'Usage limit reached for this model.') + resetNote;
    const actions = card.querySelector('.quota-actions');
    // Other models the user can still use: one click switches this conversation to it (the same call the
    // composer's model picker makes). Only models this install already knows are offered.
    const alts = (quota && Array.isArray(quota.alternatives) ? quota.alternatives : []).filter(a => a && a.id);
    if (alts.length && window.__kryexSwitchModel) {
      const swap = document.createElement('div');
      swap.className = 'quota-swap';
      const lab = document.createElement('span');
      lab.className = 'quota-swap-label'; lab.textContent = 'Switch and retry with';
      swap.appendChild(lab);
      const left = (n) => { n = Number(n) || 0; return n >= 1e6 ? (n / 1e6).toFixed(n % 1e6 ? 1 : 0) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(n); };
      alts.forEach(a => {
        const b = document.createElement('button');
        b.className = 'btn btn-primary btn-sm quota-swap-btn';
        b.textContent = a.name + (a.unlimited || a.remaining == null ? '' : ' · ' + left(a.remaining) + ' left');
        b.addEventListener('click', async () => {
          swap.querySelectorAll('button').forEach(x => { x.disabled = true; });
          let ok = false;
          try { ok = await window.__kryexSwitchModel(a.id); } catch (_) { ok = false; }
          swap.innerHTML = '';
          const note = document.createElement('span');
          if (!ok) {
            note.className = 'quota-err';
            note.textContent = 'Could not switch models. Pick one from the model menu instead.';
            swap.appendChild(note);
            return;
          }
          // The picker now shows the new model. Carry on with the same request on it: the history already holds
          // the request (and anything done so far), so this sends a short continuation, not the request a second
          // time (no repeated attachments, no second copy of the prompt in the model's context).
          const cv = cell.conv;
          const canRetry = !!cv && cv === A() && !cv.running && typeof cv.convId === 'string';
          note.className = 'quota-sent';
          note.textContent = canRetry ? 'Switched to ' + a.name + ' — retrying your request…'
                                      : 'Switched to ' + a.name + ' — send your message again to continue.';
          swap.appendChild(note);
          if (canRetry) {
            runTurn(cv, 'Continue — the previous model hit its usage limit, so I switched to ' + a.name +
                        '. Please carry on with my request from where it stopped.',
                    cv.lastUserText || '', null, { skipUserCell: true });
          }
        });
        swap.appendChild(b);
      });
      card.insertBefore(swap, actions);
      // the switch is the main action now; asking the admin is the fallback
      card.querySelector('.quota-btn')?.classList.replace('btn-primary', 'btn-outline');
    }
    if (quota && quota.request && quota.request.pending) {
      actions.innerHTML = `<span class="quota-sent">Requested — you'll get a notification here and by email when your admin decides.</span>`;
    }
    // Asking for more opens the limit sheet (a note for the admin, the live reset time, and whether a
    // request is already waiting) rather than sending a blind request from here.
    card.querySelector('.quota-btn')?.addEventListener('click', () => {
      const q = { ...(quota || {}), model_key: (quota && quota.model_key) || modelId || '' };
      if (!q.code) q.code = 'model_quota_exhausted';
      openLimitSheet(cell.conv || A(), cell, { quota: q, model_id: modelId || '' });
    });
    cell.root.insertBefore(card, cell.meta);
    cell.current = null;
    scrollToBottom(cell.conv);
  }
  window.__kryexAddQuotaCard = addQuotaCard;   // exposed for the UI probe, like __kryexBuildApprovalCard

  // ── Usage limits: the limit-reached sheet, the 70% strip, and the admin's decision ──────────
  // All numbers come from Kryex Cloud (the 429's used / limit / reset_at, the kryex_quota block on
  // every gateway answer, /v1/my/requests decisions). Nothing here guesses. A local or own-key model
  // never gets any of this: only Kryex gateway answers carry those fields.
  const LIMIT_CONTINUE_KEY = 'kx.limit.continue';        // "Continue from where I left off" (default on)
  const WARN_SEEN_KEY = 'kx.limit.warned';               // {model_key: reset_at} — the 70% strip, once per window
  const limitHits = new Map();                           // model_key -> {convId, localId, at}: who hit which limit
  const requestedMore = new Set();                       // model keys asked about in this session
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode: in-memory only */ } };
  const limitContinueOn = () => lsGet(LIMIT_CONTINUE_KEY, '1') !== '0';
  const fmtTok = (n) => fmtTokens(n);
  function fmtResetAt(iso) {
    const d = iso ? new Date(iso) : null;
    if (!d || isNaN(d)) return '';
    const sameDay = d.toDateString() === new Date().toDateString();
    return (sameDay ? '' : d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ', ') + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }
  function fmtIn(iso) {
    const ms = iso ? new Date(iso).getTime() - Date.now() : NaN;
    if (!(ms > 0)) return '';
    const mins = Math.max(1, Math.round(ms / 60000));
    const d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60;
    return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
  }
  const markHtml = (localId) => window.__kryexModelMarkHtml?.(localId) || '';
  const escH = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  async function askForMore(modelKey, note) {
    if (!HAS_HOST) {
      await new Promise(r => setTimeout(r, 400));
      return { ok: true, created: true, message: "Requested — you'll get a notification here and by email when your admin decides." };
    }
    try {
      const { body } = await window.__rpc('POST', '/account/request-access', { model_key: modelKey, kind: 'more_usage', note: note || '' });
      return body || { ok: false, message: "Couldn't reach Kryex — try again." };
    } catch (_) {
      return { ok: false, network: true, message: "Couldn't reach Kryex — try again." };
    }
  }

  // One overlay at a time (a sheet). Esc and the scrim close it; focus returns where it was.
  let sheetOpen = null;
  function openSheet(build, opts = {}) {
    closeSheet();
    const prevFocus = document.activeElement;
    const scrim = document.createElement('div');
    scrim.className = 'ul-scrim';
    const sheet = document.createElement('div');
    sheet.className = 'ul-sheet';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-labelledby', 'ul-title');
    scrim.appendChild(sheet);
    const api = {
      el: sheet,
      close: () => {
        if (sheetOpen !== api) return;
        sheetOpen = null;
        document.removeEventListener('keydown', onKey, true);
        scrim.remove();
        try { opts.onClose?.(); } catch (_) { /* never let a close hook break the app */ }
        try { prevFocus?.focus?.(); } catch (_) { /* element gone */ }
      },
    };
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); api.close(); return; }
      if (e.key === 'Tab') {                                     // keep focus inside the sheet
        const f = [...sheet.querySelectorAll('button:not([disabled]), textarea, input, [tabindex]:not([tabindex="-1"])')];
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }
    scrim.addEventListener('mousedown', (e) => { if (e.target === scrim) api.close(); });
    document.addEventListener('keydown', onKey, true);
    sheetOpen = api;
    build(sheet, api);
    document.body.appendChild(scrim);
    (sheet.querySelector('[data-ul-autofocus]') || sheet.querySelector('button'))?.focus();
    return api;
  }
  function closeSheet() { sheetOpen?.close(); }

  // "Ask your admin for more" — the same block in the limit sheet and the ask-only sheet.
  // Automatic top-ups (the cloud's topups on the 429): "1 of 2 used today", and whether asking is answered at once.
  function topupLineHtml(t) {
    if (!t || !t.max) return '';
    const fmtT = (n) => { n = Number(n) || 0; return n >= 1e6 ? `${+(n / 1e6).toFixed(n % 1e6 ? 1 : 0)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n); };
    const head = `Top-ups today: ${t.used} of ${t.max} used`;
    const tail = t.paused ? 'paused for today, so this goes to the team'
      : t.left > 0 ? `${t.left} left · each adds ${fmtT(t.amount)}, instantly` : 'none left today, so this goes to the team';
    return `<div class="ul-topups">${escH(head)} · ${escH(tail)}</div>`;
  }
  function askBlockHtml(pending, topups) {
    if (pending) {
      return `<div class="ul-sec ul-ask"><div class="ul-sec-t">Ask your admin for more</div>
        <div class="ul-done"><svg class="ico ico-xs"><use href="#i-check"/></svg><span>Requested — you'll get a notification here and by email when your admin decides.</span></div></div>`;
    }
    const instant = !!(topups && topups.auto);
    return `<div class="ul-sec ul-ask"><div class="ul-sec-t">${instant ? 'Get more now' : 'Ask your admin for more'}</div>
      ${topupLineHtml(topups)}
      <textarea class="ul-note" maxlength="500" rows="2" placeholder="${instant ? 'Add a note (optional) — e.g. what you’re working on' : 'Add a note for your admin (optional) — e.g. what you’re working on'}"></textarea>
      <div class="ul-ask-row"><span class="ul-count">0/500</span><span class="ul-ask-msg" role="status" aria-live="polite"></span>
        <button type="button" class="btn ${instant ? 'btn-primary' : 'btn-outline'} btn-sm ul-send">${instant ? 'Top up now' : 'Send request'}</button></div></div>`;
  }
  function wireAskBlock(root, modelKey, onSent, onContinue) {
    const note = root.querySelector('.ul-note');
    const send = root.querySelector('.ul-send');
    if (!note || !send) return;
    const count = root.querySelector('.ul-count');
    const msg = root.querySelector('.ul-ask-msg');
    note.addEventListener('input', () => { count.textContent = `${note.value.length}/500`; });
    send.addEventListener('click', async () => {
      send.disabled = true; note.disabled = true;
      send.textContent = 'Sending…';
      msg.className = 'ul-ask-msg'; msg.textContent = '';
      const r = await askForMore(modelKey, note.value.trim());
      if (r && r.ok && r.status === 'granted') {
        // Answered on the spot (the org's automatic extra usage): say what was added and offer to carry on.
        requestedMore.delete(modelKey);
        const sec = root.querySelector('.ul-ask');
        sec.innerHTML = `<div class="ul-sec-t">More added</div>
          <div class="ul-done"><svg class="ico ico-xs"><use href="#i-check"/></svg><span></span></div>
          ${onContinue ? '<div class="ul-ask-row"><span></span><button type="button" class="btn btn-primary btn-sm ul-go">Continue where I left off</button></div>' : ''}`;
        sec.querySelector('.ul-done span').textContent = r.message || 'Done: you have more to use now.';
        sec.querySelector('.ul-go')?.addEventListener('click', () => onContinue());
        sec.querySelector('.ul-go')?.focus();
        onSent?.(r);
        return;
      }
      if (r && r.ok) {
        requestedMore.add(modelKey);
        const sec = root.querySelector('.ul-ask');
        sec.innerHTML = `<div class="ul-sec-t">Ask your admin for more</div>
          <div class="ul-done"><svg class="ico ico-xs"><use href="#i-check"/></svg><span></span></div>`;
        sec.querySelector('.ul-done span').textContent = r.message || "Requested — you'll get a notification here and by email when your admin decides.";
        onSent?.(r);
        return;
      }
      send.disabled = false; note.disabled = false;
      send.textContent = 'Try again';
      msg.className = 'ul-ask-msg err';
      msg.textContent = (r && r.message) || "Couldn't reach Kryex — try again.";
    });
  }

  // Carry on with the same task on another model: a short continuation turn (the history already
  // holds the request and everything done so far) — never the original message or its attachments again.
  function continueOn(cv, why) {
    if (!cv || cv !== A() || cv.running || typeof cv.convId !== 'string') return false;
    runTurn(cv, `Continue — ${why}. Please carry on with my request from where it stopped.`,
            cv.lastUserText || '', null, { skipUserCell: true });
    return true;
  }

  // The limit-reached sheet. `q` is the quota_exceeded event's details (from the 429).
  function openLimitSheet(cv, cell, ev) {
    const q = ev.quota || {};
    const modelKey = q.model_key || ev.model_id || '';
    const name = q.model_name || modelKey || 'this model';
    const localId = q.local_id || ev.local_model_id || '';
    if (modelKey) limitHits.set(modelKey, { convId: cv?.convId || '', localId, at: Date.now() });
    const alts = (Array.isArray(q.alternatives) ? q.alternatives : []).filter(a => a && a.id);
    const pending = !!(q.request && q.request.pending) || requestedMore.has(modelKey);
    const when = fmtResetAt(q.reset_at), inTxt = fmtIn(q.reset_at);
    const usedTxt = (q.limit > 0 && q.used != null) ? `${fmtTok(q.used)} of ${fmtTok(q.limit)} used` : '';
    const resetLine = when ? `Restores at ${when}${inTxt ? ` (in ${inTxt})` : ''}` : 'It restores automatically.';
    openSheet((el, api) => {
      el.innerHTML = `
        <div class="ul-head">
          <span class="ul-ico"><svg class="ico ico-sm"><use href="#i-clock"/></svg></span>
          <div class="ul-head-txt">
            <h3 id="ul-title"></h3>
            <div class="ul-sub"><span class="ul-reset"></span>${usedTxt ? `<span class="ul-dot">·</span><span class="ul-used"></span>` : ''}</div>
          </div>
          <button type="button" class="uact ul-x" title="Close (Esc)" aria-label="Close"><svg class="ico ico-xs"><use href="#i-x"/></svg></button>
        </div>
        ${alts.length && window.__kryexSwitchModel ? `<div class="ul-sec">
          <div class="ul-sec-t">Keep going with</div>
          <div class="ul-alts">${alts.map((a, i) => `<button type="button" class="ul-alt" data-i="${i}" ${i === 0 ? 'data-ul-autofocus' : ''}>
            ${markHtml(a.id)}<span class="ul-alt-name">${escH(a.name)}</span>
            <span class="ul-alt-left">${a.unlimited || a.remaining == null ? 'no limit' : `${fmtTok(a.remaining)} left`}</span>
            <svg class="ico ico-xs ul-alt-go"><use href="#i-chevron-right"/></svg></button>`).join('')}</div>
          <label class="ul-cont"><input type="checkbox" class="ul-cont-cb" ${limitContinueOn() ? 'checked' : ''}><span>Continue from where I left off</span></label>
          <div class="ul-alt-msg" role="status" aria-live="polite"></div>
        </div>` : ''}
        ${askBlockHtml(pending, q.topups)}
        <div class="ul-foot"><button type="button" class="btn btn-sm ul-wait" ${alts.length ? '' : 'data-ul-autofocus'}>Wait for the reset</button></div>`;
      el.querySelector('#ul-title').textContent = q.limit > 0 ? `You've used more than ${fmtTok(q.limit)} on ${name}` : `You've used your allowance on ${name}`;
      el.querySelector('.ul-reset').textContent = resetLine;
      if (usedTxt) el.querySelector('.ul-used').textContent = usedTxt;
      el.querySelector('.ul-x').addEventListener('click', api.close);
      el.querySelector('.ul-wait').addEventListener('click', api.close);
      el.querySelector('.ul-cont-cb')?.addEventListener('change', (e) => lsSet(LIMIT_CONTINUE_KEY, e.target.checked ? '1' : '0'));
      el.querySelectorAll('.ul-alt').forEach(b => b.addEventListener('click', async () => {
        const a = alts[Number(b.dataset.i)];
        const msg = el.querySelector('.ul-alt-msg');
        el.querySelectorAll('.ul-alt').forEach(x => { x.disabled = true; });
        b.classList.add('is-busy');
        let ok = false;
        try { ok = await window.__kryexSwitchModel(a.id); } catch (_) { ok = false; }
        if (!ok) {
          el.querySelectorAll('.ul-alt').forEach(x => { x.disabled = false; });
          b.classList.remove('is-busy');
          msg.className = 'ul-alt-msg err';
          msg.textContent = "Couldn't switch models — try again, or pick one from the model menu.";
          return;
        }
        const goOn = !!el.querySelector('.ul-cont-cb')?.checked;
        api.close();
        noteCardSwitched(cell, a.name, goOn);
        if (!(goOn && continueOn(cv, `the previous model hit its usage limit, so I switched to ${a.name}`))) {
          $('#composer-input')?.focus();
        }
      }));
      wireAskBlock(el, modelKey, (r) => (r && r.status === 'granted' ? markCardGranted(cell, r.message) : markCardRequested(cell)), () => {
        api.close();
        if (!continueOn(cv, 'more usage was added to my limit')) $('#composer-input')?.focus();
      });
    });
  }

  // The inline card stays in the transcript as the record; keep it in step with the sheet.
  const lastQuotaCard = (cell) => { const all = cell?.root?.querySelectorAll('.quota-card'); return all && all.length ? all[all.length - 1] : null; };
  function noteCardSwitched(cell, name, retried) {
    const swap = lastQuotaCard(cell)?.querySelector('.quota-swap');
    if (!swap) return;
    swap.innerHTML = '';
    const note = document.createElement('span');
    note.className = 'quota-sent';
    note.textContent = retried ? `Switched to ${name} — retrying your request…` : `Switched to ${name} — send your message again to continue.`;
    swap.appendChild(note);
  }
  function markCardGranted(cell, message) {
    const actions = lastQuotaCard(cell)?.querySelector('.quota-actions');
    if (!actions) return;
    actions.innerHTML = '<span class="quota-sent"></span>';
    actions.querySelector('.quota-sent').textContent = message || 'More added: you can carry on.';
  }
  function markCardRequested(cell) {
    const actions = lastQuotaCard(cell)?.querySelector('.quota-actions');
    if (actions) actions.innerHTML = `<span class="quota-sent">Requested — you'll get a notification here and by email when your admin decides.</span>`;
  }

  // Ask-only sheet: from the 70% strip ("Ask for more").
  function openAskSheet(info) {
    const modelKey = info.modelKey || '';
    const name = info.modelName || modelKey || 'this model';
    const when = fmtResetAt(info.resetAt), inTxt = fmtIn(info.resetAt);
    openSheet((el, api) => {
      el.innerHTML = `
        <div class="ul-head">
          <span class="ul-ico"><svg class="ico ico-sm"><use href="#i-alert"/></svg></span>
          <div class="ul-head-txt"><h3 id="ul-title"></h3><div class="ul-sub"></div></div>
          <button type="button" class="uact ul-x" title="Close (Esc)" aria-label="Close"><svg class="ico ico-xs"><use href="#i-x"/></svg></button>
        </div>
        ${askBlockHtml(requestedMore.has(modelKey))}
        <div class="ul-foot"><button type="button" class="btn btn-sm ul-wait">Close</button></div>`;
      el.querySelector('#ul-title').textContent = `Ask for more on ${name}`;
      el.querySelector('.ul-sub').textContent = [info.limit > 0 ? `${fmtTok(info.used)} of ${fmtTok(info.limit)} used` : '',
        when ? `resets at ${when}${inTxt ? ` (in ${inTxt})` : ''}` : ''].filter(Boolean).join(' · ');
      el.querySelector('.ul-x').addEventListener('click', api.close);
      el.querySelector('.ul-wait').addEventListener('click', api.close);
      const ta = el.querySelector('.ul-note');
      if (ta) ta.setAttribute('data-ul-autofocus', '');
      wireAskBlock(el, modelKey, () => {
        const strip = $('.composer-wrap .quota-strip');
        const ask = strip?.querySelector('.qstrip-ask');
        if (ask) { ask.textContent = 'Requested'; ask.disabled = true; }
      });
    });
  }

  // A quota_exceeded event: the card goes in the transcript; the sheet opens for the conversation
  // you're looking at (a background one opens it when you switch to it). Once per limit per turn.
  function onLimitReached(cv, cell, ev) {
    if (!ev || !ev.quota || !/quota_exhausted$/.test(String(ev.quota.code || ''))) return;   // Kryex gateway limits only
    if (cell._limitSheetShown) return;
    cell._limitSheetShown = true;
    if (cv === A()) openLimitSheet(cv, cell, ev);
    else cv.pendingLimitSheet = { cell, ev };
  }

  // Proactive "approaching your limit" strip — attached above the composer,
  // never a chat cell: the turn is still running and must not look finished.
  // Only ever shown for the ACTIVE conversation's composer — a background
  // conversation stashes it and shows it the moment the user switches over,
  // rather than hijacking whatever composer is currently visible. Once per
  // model per reset window (remembered across restarts), dismissible.
  function showQuotaStrip(ev) {
    ev = ev || {};
    const wrap = $('.composer-wrap');
    if (!wrap || wrap.querySelector('.quota-strip')) return;
    const modelKey = ev.model_id || '';
    let seen = {};
    try { seen = JSON.parse(lsGet(WARN_SEEN_KEY, '{}')) || {}; } catch { seen = {}; }
    if (modelKey && ev.reset_at && seen[modelKey] === ev.reset_at) return;
    if (modelKey && ev.reset_at) {
      seen[modelKey] = ev.reset_at;
      for (const k of Object.keys(seen)) { if (new Date(seen[k]).getTime() < Date.now()) delete seen[k]; }   // keep it small
      lsSet(WARN_SEEN_KEY, JSON.stringify(seen));
    }
    const name = ev.model_name || modelKey || 'this model';
    const pct = Number(ev.pct) || 0;
    const when = fmtResetAt(ev.reset_at);
    const strip = document.createElement('div');
    strip.className = 'quota-strip';
    strip.setAttribute('role', 'status');
    strip.innerHTML = `
      <svg class="ico ico-xs"><use href="#i-alert"/></svg>
      <span class="qstrip-msg"></span>
      <button class="btn btn-sm qstrip-ask">Ask for more</button>
      <button class="btn btn-sm qstrip-other">Other models</button>
      <button class="uact qstrip-x" title="Dismiss" aria-label="Dismiss"><svg class="ico ico-xs"><use href="#i-x"/></svg></button>`;
    strip.querySelector('.qstrip-msg').textContent = pct
      ? `You've used ${pct}% of your ${name} limit${when ? ` · resets ${when}` : ''}.`
      : (ev.message || 'Approaching your usage limit for this model.');
    strip.querySelector('.qstrip-msg').title = strip.querySelector('.qstrip-msg').textContent;   // the full line when it's cut short
    strip.querySelector('.qstrip-x').addEventListener('click', () => strip.remove());
    const ask = strip.querySelector('.qstrip-ask');
    if (requestedMore.has(modelKey)) { ask.textContent = 'Requested'; ask.disabled = true; }
    ask.addEventListener('click', () => openAskSheet({ modelKey, modelName: name, resetAt: ev.reset_at, used: ev.used, limit: ev.limit }));
    strip.querySelector('.qstrip-other').addEventListener('click', (e) => {
      e.stopPropagation();
      window.__kryexOpenModelPicker?.();
    });
    wrap.insertBefore(strip, wrap.firstChild);
  }

  // ── The admin decided: say so once, and offer to pick the work back up ─────────────────────
  // The backend learns of decisions from the live stream (and on start / while a request waits) and
  // keeps them until the app confirms it showed them (ack), so each is shown exactly once.
  let decisionBusy = false;
  async function pollDecisions(check) {
    if (!HAS_HOST || decisionBusy || sheetOpen) return;
    let body;
    try { ({ body } = await window.__rpc('POST', '/account/usage-decisions', { check: !!check })); } catch (_) { return; }
    const list = (body && Array.isArray(body.decisions)) ? body.decisions : [];
    if (!list.length) return;
    window.__kryexReloadModels?.();               // remaining amounts in the picker
    decisionBusy = true;
    showDecision(list[0], () => {
      window.__rpc('POST', '/account/usage-decisions-ack', { ids: [list[0].id] }).catch(() => {});
      decisionBusy = false;
      if (list.length > 1) setTimeout(() => pollDecisions(false), 400);
    });
  }
  function decisionTitle(d) {
    const name = d.model || d.model_key || 'this model';
    if (d.status !== 'granted') return `Your admin declined more usage on ${name}`;
    if (d.mode === 'raise') return d.amount ? `Your admin gave you a new limit of ${fmtTok(d.amount)} on ${name}` : `Your admin removed your limit on ${name}`;
    return `Your admin gave you +${fmtTok(d.amount)} on ${name}`;
  }
  function showDecision(d, done) {
    const granted = d.status === 'granted';
    const localId = d.local_id || window.__kryexLocalIdForKey?.(d.model_key) || '';
    const hit = limitHits.get(d.model_key);
    const hitCv = hit && hit.convId ? Store.get(hit.convId) : null;
    const name = d.model || d.model_key || 'this model';
    const canSwitch = granted && !!localId && !!window.__kryexSwitchModel;
    const canContinue = canSwitch && !!hitCv;
    const sub = !granted ? '' : d.mode === 'extra'
      ? (d.until ? `Until ${fmtResetAt(d.until)}${fmtIn(d.until) ? ` (in ${fmtIn(d.until)})` : ''}, when your limit resets.` : 'Until your limit resets.')
      : 'It applies now.';
    openSheet((el, api) => {
      el.innerHTML = `
        <div class="ul-head">
          <span class="ul-ico ${granted ? 'ok' : ''}"><svg class="ico ico-sm"><use href="#i-${granted ? 'check' : 'alert'}"/></svg></span>
          <div class="ul-head-txt"><h3 id="ul-title"></h3>${sub ? '<div class="ul-sub"></div>' : ''}</div>
          <button type="button" class="uact ul-x" title="Close (Esc)" aria-label="Close"><svg class="ico ico-xs"><use href="#i-x"/></svg></button>
        </div>
        ${!granted ? `<div class="ul-sec">${d.reason ? '<blockquote class="ul-reason"></blockquote>' : '<div class="ul-muted">No reason was given.</div>'}</div>` : ''}
        ${granted && !localId ? `<div class="ul-sec"><div class="ul-muted">${escH(name)} isn't in your model list yet — it will appear in the model menu in a moment.</div></div>` : ''}
        ${canContinue ? `<div class="ul-sec"><label class="ul-cont"><input type="checkbox" class="ul-cont-cb" ${limitContinueOn() ? 'checked' : ''}><span>Continue from where I left off</span></label>
          <div class="ul-alt-msg" role="status" aria-live="polite"></div></div>` : (canSwitch ? '<div class="ul-alt-msg" role="status" aria-live="polite"></div>' : '')}
        <div class="ul-foot">
          ${canSwitch ? `<button type="button" class="btn btn-sm ul-wait">Not now</button>
            <button type="button" class="btn btn-primary btn-sm ul-go" data-ul-autofocus></button>`
            : `<button type="button" class="btn btn-primary btn-sm ul-wait" data-ul-autofocus>OK</button>`}
        </div>`;
      el.querySelector('#ul-title').textContent = decisionTitle(d);
      if (sub) el.querySelector('.ul-sub').textContent = sub;
      if (!granted && d.reason) el.querySelector('.ul-reason').textContent = `“${d.reason}”`;
      el.querySelector('.ul-x').addEventListener('click', api.close);
      el.querySelector('.ul-wait').addEventListener('click', api.close);
      const go = el.querySelector('.ul-go');
      const cb = el.querySelector('.ul-cont-cb');
      const label = () => { if (go) go.textContent = (canContinue && cb?.checked) ? `Switch back to ${name} and continue` : `Switch back to ${name}`; };
      label();
      cb?.addEventListener('change', (e) => { lsSet(LIMIT_CONTINUE_KEY, e.target.checked ? '1' : '0'); label(); });
      go?.addEventListener('click', async () => {
        go.disabled = true;
        const goOn = canContinue && !!cb?.checked;
        if (goOn && hitCv !== A()) { try { await activate(hitCv.convId); } catch (_) { /* fall through: switch the open one */ } }
        let ok = false;
        try { ok = await window.__kryexSwitchModel(localId); } catch (_) { ok = false; }
        if (!ok) {
          go.disabled = false;
          const m = el.querySelector('.ul-alt-msg');
          if (m) { m.className = 'ul-alt-msg err'; m.textContent = "Couldn't switch models — try again, or pick it from the model menu."; }
          return;
        }
        api.close();
        if (!(goOn && hitCv === A() && continueOn(hitCv, `my usage limit on ${name} was ${d.mode === 'extra' ? 'extended' : 'raised'}, so I switched back to it`))) $('#composer-input')?.focus();
      });
    }, { onClose: done });
  }
  if (HAS_HOST) {
    setTimeout(() => pollDecisions(true), 4000);                   // app start: ask the cloud once
    setInterval(() => { if (!document.hidden) pollDecisions(false); }, 15000);   // local and cheap
    window.addEventListener('focus', () => pollDecisions(false));
  }
  window.__kryexUsageLimit = { openLimitSheet, openAskSheet, showDecision, pollDecisions };   // for the UI probe

  // ── Capability nudges ────────────────────────────────────────────────
  // Premium, non-blocking, closable suggestions shown BEFORE (or instead
  // of waiting for) a turn to fail — "you asked for a design but Design &
  // Diagrams is off" / "you attached a doc but Document text extraction is
  // off" — one click flips the real toggle (same localStorage-backed
  // functions Settings → Capabilities itself uses), no navigating away
  // from chat. Auto-dismisses after 12s of no interaction, and — per
  // explicit instruction — shown AT MOST ONCE per capability per session:
  // this is a helpful edge-case tip, not something that should nag on
  // every message. Resets on restart (in-memory only, not persisted).
  const _shownCapabilityNudges = new Set();
  function showCapabilityNudge(key, message, enableLabel, onEnable) {
    if (_shownCapabilityNudges.has(key)) return;
    const wrap = $('.composer-wrap');
    if (!wrap || wrap.querySelector('.cap-nudge-strip')) return;
    _shownCapabilityNudges.add(key);
    const strip = document.createElement('div');
    strip.className = 'cap-nudge-strip';
    strip.innerHTML = `
      <svg class="ico ico-xs ico-fill"><use href="#i-spark"/></svg>
      <span class="cnstrip-msg"></span>
      <button class="btn btn-sm btn-primary cnstrip-enable"></button>
      <button class="uact cnstrip-x" title="Dismiss"><svg class="ico ico-xs"><use href="#i-x"/></svg></button>`;
    strip.querySelector('.cnstrip-msg').textContent = message;
    strip.querySelector('.cnstrip-enable').textContent = enableLabel;
    let timer = null;
    const remove = () => { clearTimeout(timer); strip.remove(); };
    strip.querySelector('.cnstrip-x').addEventListener('click', remove);
    strip.querySelector('.cnstrip-enable').addEventListener('click', () => { onEnable(); remove(); });
    wrap.insertBefore(strip, wrap.firstChild);
    timer = setTimeout(remove, 12_000);
  }
  window.__kryexShowCapabilityNudge = showCapabilityNudge;

  function addBanner(cell, text, tone = 'info') {
    const b = document.createElement('div');
    b.className = 'mem-banner';
    if (tone === 'danger') b.style.cssText = 'color:var(--danger);background:var(--danger-soft)';
    b.innerHTML = `<span>${escapeHtml(text)}</span>`;
    cell.root.insertBefore(b, cell.meta);
    cell.current = null;   // interrupts the running block — next text/tool starts fresh, after this banner
    scrollToBottom(cell.conv);
  }

  // Not-signed-in specifically gets a real "Sign in" button, not just red
  // text pointing them at Settings -> Account. Reuses .mem-banner's own
  // existing right-aligned .btn slot (see components.css — the memory
  // banner already does this for its own action) rather than inventing new
  // styling, and the SAME browser-signin flow account.js's own Sign in
  // button already uses, so this is a second entry point into one proven
  // path, not a second implementation of it.
  function addSignInBanner(cell, reasonText) {
    const b = document.createElement('div');
    b.className = 'mem-banner';
    b.style.cssText = 'color:var(--danger);background:var(--danger-soft)';
    b.innerHTML = `<span data-signin-text>Sign in to use Kryex Code — opens in your browser.</span>
      <button type="button" class="btn btn-sm" data-signin-cta>Sign in</button>`;
    const textEl = b.querySelector('[data-signin-text]');
    // The backend's own reason ("Your Kryex session was ended by …") when it gave one.
    if (reasonText) textEl.textContent = String(reasonText);
    const btn = b.querySelector('[data-signin-cta]');

    // The browser flow itself (proven working) is fire-and-forget from
    // here — nothing was actually WATCHING for it to finish. Settings ->
    // Account has its own poll for exactly this, but that poll only runs
    // while that page happens to be open; clicking Sign in from a chat
    // banner never opens it. Real bug, confirmed live: the button sat on
    // "Waiting on your browser…" forever even after signing in
    // successfully, because nothing here ever checked /account/state
    // again or told the rest of the app (the account chip, etc.) to
    // refresh — same __kryexReloadAccount/__kryexReloadModels hooks
    // Settings -> Account's own poll already calls on success, just
    // triggered from this entry point too.
    let pollTimer = null;
    function stopPolling() { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } }

    btn.addEventListener('click', async () => {
      btn.disabled = true;
      btn.textContent = 'Opening…';
      try {
        const { body } = await window.__rpc('POST', '/account/signin-browser', {});
        if (!body.ok) {
          btn.disabled = false;
          btn.textContent = 'Sign in';
          addBanner(cell, body.error || 'Could not start sign-in', 'danger');
          return;
        }
        window.__hostCommand({ command: 'openExternalUrl', url: body.url });
        btn.textContent = 'Waiting on your browser…';
        pollTimer = setInterval(async () => {
          try {
            const { body: st } = await window.__rpc('POST', '/account/state', {});
            if (st.signed_in) {
              stopPolling();
              window.__kryexReloadModels?.();
              window.__kryexReloadAccount?.();
              textEl.textContent = `Signed in as ${st.account?.email || 'your account'} — send your message again.`;
              b.style.cssText = 'color:var(--success,#34C57F);background:var(--success-soft,rgba(52,197,127,.1))';
              btn.remove();
            } else if (!st.oauth_pending) {
              // Poll ended (timed out or cancelled) without landing a
              // session — stop silently rather than spin forever; the
              // button is still right there to try again.
              stopPolling();
              btn.disabled = false;
              btn.textContent = 'Sign in';
            }
          } catch { /* transient — keep polling, next tick may succeed */ }
        }, 2000);
      } catch (err) {
        btn.disabled = false;
        btn.textContent = 'Sign in';
        addBanner(cell, `Sign-in failed — ${err.message}`, 'danger');
      }
    });
    cell.root.insertBefore(b, cell.meta);
    cell.current = null;
    scrollToBottom(cell.conv);
  }

  // Settings → Capabilities' "Document text extraction" toggle found one or
  // more attached files it couldn't get readable text from (a scanned page
  // with no text layer, a corrupt/password-protected file) — never sent to
  // the model as blank, never silently dropped either. onSkip re-sends the
  // same turn with those files' extraction failures downgraded to a plain
  // skip-with-note (today's long-standing behavior for any unreadable
  // attachment), rather than blocking the turn again on the same answer.
  function addDocExtractConfirmCard(cell, files, onSkip) {
    const b = document.createElement('div');
    b.className = 'mem-banner';
    b.style.cssText = 'color:var(--warn);background:var(--warn-soft);flex-direction:column;align-items:flex-start;gap:8px';
    const names = (files || []).map(f => f.name).filter(Boolean);
    const list = names.length ? names.map(n => `<b>${escapeHtml(n)}</b>`).join(', ') : 'one or more attached files';
    b.innerHTML = `
      <span>Couldn't extract readable text from ${list} — likely a scanned page with no text layer, or a corrupted/password-protected file. No model can be shown a blank file, and there's no direct-upload path for this format yet either.</span>
      <button type="button" class="btn btn-sm" data-doc-skip-cta>Skip this file and continue</button>`;
    b.querySelector('[data-doc-skip-cta]').addEventListener('click', (e) => {
      e.currentTarget.disabled = true;
      e.currentTarget.textContent = 'Continuing…';
      onSkip();
    });
    cell.root.insertBefore(b, cell.meta);
    cell.current = null;
    scrollToBottom(cell.conv);
  }

  /* ── Live timer ─────────────────────────────────────────────────────── */
  // Roll seconds → minutes → hours instead of an ever-growing "148s".
  //   0–59s → "8s"   ·   1–59m → "2m 5s"   ·   1h+ → "1h 4m"
  function fmtDuration(ms) {
    const total = Math.floor(ms / 1000);
    if (total < 60) return `${total}s`;
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    if (h > 0) return m ? `${h}h ${m}m` : `${h}h`;
    return s ? `${m}m ${s}s` : `${m}m`;
  }
  // "Just now" → "5m ago" → "3h ago" → "Yesterday" → "3 days ago" →
  // calendar date once it's old enough that a relative count stops being
  // the more useful of the two — matches the Slack/Discord convention this
  // was asked for ("if it's been 5 days that session opened it should show
  // 5 days"). Takes epoch SECONDS (what the backend's turn_meta stores).
  function fmtRelativeTime(epochSec) {
    if (!epochSec) return '';
    const diffMs = Date.now() - epochSec * 1000;
    const sec = Math.floor(diffMs / 1000);
    if (sec < 45) return 'Just now';
    const min = Math.floor(sec / 60);
    if (min < 60) return `${min}m ago`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr}h ago`;
    const day = Math.floor(hr / 24);
    if (day === 1) return 'Yesterday';
    if (day < 7) return `${day} days ago`;
    const d = new Date(epochSec * 1000);
    const sameYear = d.getFullYear() === new Date().getFullYear();
    return d.toLocaleDateString(undefined, sameYear
      ? { month: 'short', day: 'numeric' }
      : { month: 'short', day: 'numeric', year: 'numeric' });
  }
  // The hover tooltip's exact wall-clock stamp — 12-hour clock with AM/PM
  // ("Sep 7, 2026, 3:53 AM"), the precise moment fmtRelativeTime's fuzzy
  // "16 minutes ago" is standing in for.
  function fmtExactTimestamp(epochSec) {
    const d = new Date(epochSec * 1000);
    // 'en-US' explicitly, not undefined/system locale — this is the one
    // spot the reference design specified an exact format ("Sep 7, 2026,
    // 3:53 AM"), and leaving it to the OS locale would silently reformat
    // to "7 Sept 2026, 3:53 am" (day-first, lowercase am/pm) on a non-US
    // system, which is the format-drift this pins down.
    return d.toLocaleString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric',
      hour: 'numeric', minute: '2-digit', hour12: true,
    });
  }
  // Sets/refreshes a turn's "X ago" chip AND its hover-exact-timestamp —
  // shared by the historical-hydration path (applyHistoricalTurnMeta,
  // below) and the LIVE finalize path (finalizeTurn). THE BUG THIS FIXES:
  // previously only the historical path ever touched .turn-when at all —
  // a turn that had just finished live showed no timing chip whatsoever
  // until the session was reloaded from disk, at which point hydration
  // finally populated it. Calling this from finalizeTurn too means it
  // appears the instant the turn ends, already ticking from "Just now".
  // data-tip/data-tip-js reuse the app's existing floating-tooltip system
  // (ui-tips.js) rather than a bespoke one — no new tooltip code needed.
  function applyTurnWhen(cell, epochSec) {
    if (!epochSec || !cell?.meta) return;
    const whenEl = cell.meta.querySelector('.turn-when');
    const sepEl  = cell.meta.querySelector('.turn-when-sep');
    if (!whenEl || !sepEl) return;
    const rel = fmtRelativeTime(epochSec);
    if (!rel) return;
    whenEl.textContent = rel;
    whenEl.dataset.ts = epochSec;   // read back by refreshRelativeTimes below
    whenEl.setAttribute('data-tip', fmtExactTimestamp(epochSec));
    whenEl.setAttribute('data-tip-js', '1');
    whenEl.style.display = '';
    sepEl.style.display = '';
  }
  // Real-time "X ago" — .turn-when's text is only ever SET by
  // applyTurnWhen above; without a periodic refresh it stays frozen at
  // whatever it said when first rendered ("16 minutes ago" forever, even
  // an hour later). ONE shared interval rather than one timer per turn —
  // cheap even in a long transcript, since only the ACTIVE conversation's
  // DOM is ever attached to #stream at a time (see activate()'s
  // streamEl.replaceChildren(cv.inner) further down — every other
  // conversation's tree sits detached in memory), so this only ever
  // touches what's actually on screen, never however many thousand
  // messages exist across every conversation combined. 20s keeps it
  // feeling live — the "Just now" → "1m ago" boundary is at most ~20s
  // late — without re-rendering anything faster than a human would
  // notice the difference.
  function refreshRelativeTimes() {
    // Bare [data-ts], not scoped to .turn-when — the sent-message time
    // badge (appendUserCell's .sent-when) uses the same data-ts marker so
    // one shared loop keeps both the assistant reply's and the user's own
    // sent-time ticking live.
    streamEl.querySelectorAll('[data-ts]').forEach((el) => {
      const rel = fmtRelativeTime(Number(el.dataset.ts));
      if (rel && el.textContent !== rel) el.textContent = rel;
    });
  }
  setInterval(refreshRelativeTimes, 20000);
  // Rebuilds a historical cell's turn-meta line (time taken, token count,
  // model, and when it happened) straight from the persisted turn_meta
  // entry — see code_agent.py's _append_turn_meta. Previously this whole
  // line only ever existed as live DOM/timer state and simply wasn't there
  // at all on reopening a session.
  /* ── Retry record ─────────────────────────────────────────────────────────
     Retries were always VISIBLE while they happened (the retry_wait banner
     counts the backoff down), but that banner is then replaced by the final
     "Thought for Ns" line — so once the turn ended there was no trace at all.
     A turn that spent 20 of its 22 seconds waiting out two provider 503s was
     indistinguishable from one where the model genuinely thought for 22
     seconds, which sent a real performance investigation down entirely the
     wrong path.

     This changes NOTHING about retry behaviour — same attempts, same backoff,
     same non-fatal handling. It only records what happened and keeps it on the
     turn, live and after a reload. */
  const RETRY_REASON_LABEL = {
    overloaded:     'provider overloaded',
    rate_limit:     'rate limited',
    network:        'network error',
    empty_response: 'empty response',
    unavailable:    'provider unavailable',
  };

  function retrySummary(retries) {
    if (!Array.isArray(retries) || !retries.length) return null;
    // Group by reason so "retried 3× (provider overloaded)" stays readable
    // instead of listing every attempt.
    const counts = new Map();
    for (const r of retries) {
      const k = RETRY_REASON_LABEL[r?.reason] || r?.reason || 'error';
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    const backoff = retries.reduce((a, r) => a + (Number(r?.delay_s) || 0), 0);
    // The failed ATTEMPTS usually cost far more than the backoff between them.
    // Observed live: one request hung 50s before returning 503, while the
    // backoff was 3s -- so a chip that counted only backoff reported 3s of a
    // 53s loss and read as trivial.
    const burned = retries.reduce((a, r) => a + (Number(r?.failed_after_s) || 0), 0);
    const lost = Math.round(backoff + burned);
    const reasons = [...counts.keys()].join(', ');
    const n = retries.length;
    return {
      // Surface the LOST TIME in the chip itself, not just the tooltip. The
      // count alone ("retried 1x") understated a 53-second loss badly enough
      // that a real investigation blamed the model instead of the provider.
      text: lost >= 5 ? `retried ${n}× · ${fmtDuration(lost * 1000)} lost`
                      : `retried ${n}×`,
      title: `Recovered automatically after ${n} failed attempt${n > 1 ? 's' : ''}`
             + ` (${reasons}).`
             + (burned ? ` The failed attempt${n > 1 ? 's' : ''} ran for about`
                       + ` ${Math.round(burned)}s before failing` : '')
             + (burned && backoff ? `, plus ${backoff}s of backoff` : '')
             + (!burned && backoff ? ` About ${backoff}s of backoff` : '')
             + ((burned || backoff)
                 ? ` — roughly ${lost}s of this turn was lost to provider`
                 + ` failures, not spent generating.` : ''),
      // Structured, for the custom hover card (_showRetryDoneTip) — the row-
      // by-row breakdown the flattened `title` paragraph above used to carry
      // alone, now also usable without re-parsing a sentence.
      n, reasons, burned: Math.round(burned), backoff: Math.round(backoff), lost,
    };
  }

  function applyRetryChip(cell, retries) {
    const el  = cell?.meta?.querySelector('.turn-retries');
    const sep = cell?.meta?.querySelector('.turn-retries-sep');
    if (!el || !sep) return;
    const sum = retrySummary(retries);
    if (!sum) { el.style.display = 'none'; sep.style.display = 'none'; return; }
    el.textContent = sum.text;
    // Real, live-reported issue: this used to be a plain `title` attribute
    // — the browser's own bare OS tooltip, completely disconnected from the
    // premium hover card this app uses everywhere else (including the LIVE
    // version of this exact same retry info, _showRetryTip above). Dataset
    // attributes instead, read by the delegated hover handler further down
    // (_showRetryDoneTip) — no native title anywhere near it, so there's
    // no risk of both showing at once.
    el.dataset.retryN = sum.n;
    el.dataset.retryReasons = sum.reasons;
    el.dataset.retryBurned = sum.burned;
    el.dataset.retryBackoff = sum.backoff;
    el.dataset.retryLost = sum.lost;
    el.style.display = '';
    sep.style.display = '';
    cell.meta.style.display = 'flex';
  }

  function applyHistoricalTurnMeta(cell, meta) {
    if (!meta || !cell?.meta) return;
    cell.meta.style.display = 'flex';
    // Detail chips (time/tokens/thought-for/model/timestamp) only reveal on
    // hover for a finalized turn — see the same treatment already applied to
    // .turn-model below; kept purely a CSS concern via this class.
    cell.meta.classList.add('finalized');
    const timerEl = cell.meta.querySelector('.turn-timer');
    // Same word the LIVE turn-meta line shows the instant Stop is clicked
    // (see finalizeTurn's own `aborted ? 'Stopped' : fmtDuration(...)`) —
    // a reopened session must say the same thing, not silently upgrade a
    // genuinely-stopped turn into a plain duration that reads as if it
    // finished cleanly. Requires the backend's `_append_turn_meta` to have
    // actually persisted `aborted: true` (see its own docstring and
    // _save_stopped_turn_meta/_handle_gate_abort in code_agent.py) — older
    // sessions recorded before that fix has no such field and fall back to
    // the plain duration exactly as before, unaffected.
    if (timerEl) timerEl.textContent = meta.aborted ? 'Stopped' : fmtDuration(meta.duration_ms || 0);
    // Real exact count from disk (see _append_turn_meta — already
    // inclusive of any delegated sub-agents' tokens), matching what the
    // live path now leaves visible via finalizeThinkingTokens — a reopened
    // session shows the SAME persistent number a still-open one would.
    const tokEl = cell.meta.querySelector('.turn-tokens');
    const tokSepEl = cell.meta.querySelector('.turn-tokens-sep');
    if (tokEl && tokSepEl && meta.output_tokens > 0) {
      tokEl.textContent = `${fmtTokens(meta.output_tokens)} tokens`;
      tokEl.style.display = '';
      tokSepEl.style.display = '';
    }
    applyRetryChip(cell, meta.retries);
    const label = modelLabelFor(meta.model_id);
    const mEl = cell.meta.querySelector('.turn-model');
    if (mEl && label) {
      mEl.textContent = label; mEl.style.display = '';
    }
    applyTurnWhen(cell, meta.ts);
  }
  function startTimer(cell) {
    cell.meta.style.display = 'flex';
    cell.conv.startedAt = Date.now();
    cell.conv.timerHandle = setInterval(() => {
      // Bare duration, not "Working · Ns" — this line now also carries the
      // live token count and thinking phrase (see thinking-burst block
      // below), so the format matches "{time} · {tokens} · {phrase}"
      // end to end instead of a redundant "Working" prefix.
      cell.timer.textContent = fmtDuration(Date.now() - cell.conv.startedAt);
    }, 1000);
  }
  function stopTimer(cell, finalLabel) {
    clearInterval(cell.conv.timerHandle);
    cell.conv.timerHandle = null;
    if (cell?.timer) cell.timer.textContent = finalLabel;
  }

  /* ── Thinking indicator — ONE persistent line, never a new one ─────────
     Lives entirely inside the same .turn-meta row that already shows the
     timer — "{time} · {tokens} · {phrase}", matching Claude's own layout
     exactly. Fired by the backend's `thinking_start` event, emitted right
     before EVERY call into the model (the agent loop makes one LLM call
     per tool round-trip, so it genuinely goes quiet again between tool
     calls). The phrase segment rotates through wording while waiting, and
     the MOMENT real content starts (text_chunk/tool_call) it fades to a
     "Thought for Ns" note IN THAT SAME SPOT — never a second line, never
     inserted into the transcript. A later silent gap fades that same spot
     again into a fresh rotating phrase. The token count is a live estimate
     (chars // 4 — the exact heuristic _estimate_messages_tokens uses
     server-side — applied to real streamed bytes, not a fabricated number)
     that accumulates for the WHOLE turn and never resets between bursts;
     once the turn finishes it's replaced by the real exact output_tokens
     from the done event and stays visible after the turn ends. */
  const THINK_PHRASES = [
    { at: 0,  text: 'Thinking' },
    { at: 7,  text: 'Thinking more…' },
    { at: 15, text: 'Still thinking…' },
    { at: 24, text: 'Working through it…' },
    { at: 34, text: 'Grübelnd…' },        // German — "pondering"
    { at: 44, text: 'Réfléchissant…' },   // French — "reflecting"
    { at: 55, text: 'Cogitando…' },       // Italian/Spanish — "pondering"
    { at: 68, text: 'Still working through this…' },
  ];
  const THINK_PHRASES_LOOP = ['Still thinking…', 'Almost there…', 'Working through it…', 'One more moment…'];
  function phraseForElapsed(sec) {
    if (sec >= 80) return THINK_PHRASES_LOOP[Math.floor((sec - 80) / 9) % THINK_PHRASES_LOOP.length];
    let chosen = THINK_PHRASES[0].text;
    for (const p of THINK_PHRASES) { if (sec >= p.at) chosen = p.text; else break; }
    return chosen;
  }
  // Fades the phrase span's TEXT in place — the one animation primitive
  // both live rotation and the settle-to-"Thought for Ns" moment share.
  function setPhraseFaded(cell, text) {
    const el = cell.meta?.querySelector('.think-phrase');
    const sep = cell.meta?.querySelector('.think-sep');
    if (!el) return;
    if (el.style.display === 'none') {
      // First appearance this turn — show immediately, nothing to fade FROM.
      el.textContent = text;
      el.style.display = '';
      if (sep) sep.style.display = '';
      return;
    }
    if (el.textContent === text) return;
    el.classList.add('fading');
    setTimeout(() => {
      el.textContent = text;
      el.classList.remove('fading');
    }, 180);
  }
  // Shown the INSTANT a turn is sent — before the backend has even started
  // building the request, let alone calling the model. Previously the meta
  // row just sat there blank (spark + timer, no phrase) until `thinking_start`
  // arrived, which on a fast local turn could be near-instant and read as
  // "Thinking" appearing the moment Send was hit — i.e. faking a model call
  // that hadn't happened yet. This is a distinct, honest state: the request
  // is in flight but the agent hasn't actually started thinking. Reuses the
  // exact same .thinking pulse + setPhraseFaded primitive beginThinkingBurst
  // uses below, so the REAL `thinking_start` event (routed through
  // beginThinkingBurst, unchanged) fades this text into the real phrase
  // instead of snapping — same mechanism, not a second one. Deliberately
  // does NOT set cell.thinking/thinkStart — that stays reserved for a real
  // burst, so resolveThinkingBurst's cumulative-time accounting and
  // "Thought for Ns" stay accurate to actual model time, never counting this
  // pre-dispatch wait.
  function beginWaitingForKryex(cell) {
    cell.meta?.classList.add('thinking');
    setPhraseFaded(cell, 'Waiting for Kryex…');
  }
  // Shown the INSTANT the stop button is clicked — real, reported incident:
  // with no feedback here, users saw no visible change, assumed the first
  // click hadn't registered, and clicked several more times. The click DID
  // register every time (the backend sets its abort flag immediately,
  // see handle_stop) — what was missing was ANY acknowledgment, in the one
  // place a user watching a running turn is already looking (this same
  // turn-meta phrase spot that shows "Thinking"/tool verbs). Deliberately
  // does NOT set cell.thinking — same reasoning as beginWaitingForKryex:
  // resolveThinkingBurst must not treat this as a real thinking burst to
  // settle, and finalizeTurn's own aborted path (see its hidePhrase call)
  // is what actually clears this text once the stop really lands.
  function beginStoppingState(cell) {
    cell.meta?.classList.add('thinking');
    setPhraseFaded(cell, 'Stopping…');
  }
  function beginThinkingBurst(cell) {
    cell.thinking = true;
    cell.thinkStart = Date.now();
    // Cumulative across the WHOLE turn, not reset per burst — a turn making
    // several quick tool calls (each individual gap only a couple seconds)
    // was never escalating past "Thinking" even after 50+ seconds total,
    // because each burst restarted the phrase clock from zero. The escalate
    // phrase should reflect how long the agent has been quiet in TOTAL this
    // turn; "Thought for Ns" (below, on resolve) still honestly reports
    // just THIS gap's own length, which is a different, still-useful fact.
    if (cell.turnThinkAccumMs == null) cell.turnThinkAccumMs = 0;
    cell.meta?.classList.add('thinking');
    setPhraseFaded(cell, phraseForElapsed(Math.floor(cell.turnThinkAccumMs / 1000)));
    if (!cell.thinkHandle) {
      cell.thinkHandle = setInterval(() => {
        if (!cell.thinking) return;
        const cumulativeSec = Math.floor((cell.turnThinkAccumMs + (Date.now() - cell.thinkStart)) / 1000);
        setPhraseFaded(cell, phraseForElapsed(cumulativeSec));
      }, 1000);
    }
  }
  // Genuine live estimate — chars // 4 is the exact same heuristic
  // _estimate_messages_tokens uses server-side, applied to real bytes
  // streamed so far this WHOLE TURN (never reset per burst) rather than a
  // made-up incrementing number.
  function updateThinkingTokens(cell, chars) {
    cell._lastCharsEst = chars;
    renderTurnTokenLine(cell);
  }
  // Shared by updateThinkingTokens (streamed chars, this cell's OWN
  // generation) and bumpSubagentTokens (real counts from a delegated
  // sub-agent) — both write the same live line, combined, so the line
  // keeps moving even during a stretch where the lead agent itself isn't
  // streaming any text (blocked waiting on delegate_task). Otherwise a
  // delegation looked like nothing was happening — real cost with zero
  // visible signal — for however long the sub-agent took.
  // Real, reported incident: some providers (confirmed: AWS Bedrock's
  // OpenAI-compatible Qwen gateway) stream a tool call's `arguments` field
  // as very few, large deltas — for a big write_file call, sometimes the
  // ENTIRE JSON body in one chunk — instead of token-by-token the way a
  // plain text reply usually streams. Kryex's own counting is honest the
  // whole time (on_gen_progress fires once per real streamed delta, never
  // fabricated), so what looked like "the counter isn't live, it just
  // jumps to the final number" was purely the DISPLAY snapping instantly
  // to match one big delta. This never changes what number is correct,
  // only how quickly the displayed text catches up to it — a normal small
  // step (ordinary token-by-token streaming) still updates instantly,
  // since animating that would be motion for no reason; only a big jump
  // (a provider-buffered chunk) eases in over a short, fixed window
  // instead of snapping, so it still reads as "counting up live."
  const _TOK_ANIM_MS = 400;
  const _TOK_ANIM_JUMP_THRESHOLD = 15;
  function _animateTokenText(cell, tokEl, target) {
    const current = cell._tokDisplayed ?? 0;
    if (Math.abs(target - current) < _TOK_ANIM_JUMP_THRESHOLD) {
      if (cell._tokAnimRAF) { cancelAnimationFrame(cell._tokAnimRAF); cell._tokAnimRAF = null; }
      cell._tokDisplayed = target;
      tokEl.textContent = `~${fmtTokens(target)} tokens`;
      return;
    }
    if (cell._tokAnimRAF) cancelAnimationFrame(cell._tokAnimRAF);
    const start = current;
    const startTime = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - startTime) / _TOK_ANIM_MS);
      const shown = Math.round(start + (target - start) * t);
      cell._tokDisplayed = shown;
      tokEl.textContent = `~${fmtTokens(shown)} tokens`;
      cell._tokAnimRAF = t < 1 ? requestAnimationFrame(step) : null;
    };
    cell._tokAnimRAF = requestAnimationFrame(step);
  }
  function renderTurnTokenLine(cell) {
    const tokEl = cell.meta?.querySelector('.turn-tokens');
    const sepEl = cell.meta?.querySelector('.turn-tokens-sep');
    if (!tokEl || !sepEl) return;
    const est = Math.max(1, Math.floor((cell._lastCharsEst || 0) / 4)) + (cell._subagentTokLive || 0);
    _animateTokenText(cell, tokEl, est);
    tokEl.style.display = '';
    sepEl.style.display = '';
  }
  // Called on both subagent_tokens (progressive, mid-investigation — see
  // _exec_delegate_task's per-round-trip emit) and subagent_done (final).
  // Keyed by subagent_id -> that sub-agent's own CUMULATIVE total, not an
  // incrementing add — each event already carries the sub-agent's running
  // total from the backend, so re-applying an older event out of order (or
  // the same event twice) can never double-count. A turn that delegates
  // more than one sub-agent sums all of their live entries, so token cost
  // from EVERY sub-agent this turn spawned shows up, not just the last one.
  function setSubagentTokensLive(cell, subagentId, total) {
    if (!cell._subagentTokById) cell._subagentTokById = new Map();
    cell._subagentTokById.set(subagentId, total || 0);
    cell._subagentTokLive = [...cell._subagentTokById.values()].reduce((a, b) => a + b, 0);
    renderTurnTokenLine(cell);
  }
  // Called once the turn is fully done. Swaps the live chars//4 ESTIMATE
  // for the real exact count the API reported (outputTokens — already
  // inclusive of any delegated sub-agents' tokens, see code_agent.py's
  // "done" event) and — per explicit instruction — LEAVES IT VISIBLE
  // rather than hiding it. This turn's own cell never gets touched again
  // after this (a new turn always creates a fresh cell), so "visible until
  // the next request" falls out naturally: there's nothing that clears it.
  function finalizeThinkingTokens(cell, outputTokens) {
    const tokEl = cell.meta?.querySelector('.turn-tokens');
    const sepEl = cell.meta?.querySelector('.turn-tokens-sep');
    if (!tokEl || !sepEl) return;
    // The live estimate's animation (_animateTokenText) must never keep
    // ticking past this point — this is the turn's real, final, exact
    // count, and a stale rAF loop still running would overwrite it a
    // frame or two later with an interpolated value that's already wrong.
    if (cell._tokAnimRAF) { cancelAnimationFrame(cell._tokAnimRAF); cell._tokAnimRAF = null; }
    const exact = Math.max(0, Math.round(outputTokens || 0));
    if (exact > 0) {
      tokEl.textContent = `${fmtTokens(exact)} tokens`;
      tokEl.style.display = '';
      sepEl.style.display = '';
    } else {
      // No real count came back (aborted before any usage event, etc.) —
      // nothing honest to show, so hide rather than leave a stale estimate.
      tokEl.style.display = 'none';
      sepEl.style.display = 'none';
    }
  }
  // `phraseOverride` — lets a caller that already knows EXACTLY what comes
  // next (e.g. tool_call, which knows the tool that's about to run) skip
  // straight to that text instead of settling on the generic "Thought for
  // Ns" for one frame first. The burst-accounting (turnThinkAccumMs, used
  // only to drive the escalating phrase wording on the NEXT real thinking
  // burst) still runs identically either way — only the displayed text
  // differs.
  function resolveThinkingBurst(cell, phraseOverride) {
    endRetryWait(cell);
    if (!cell.thinking) return;
    cell.thinking = false;
    if (cell.thinkHandle) { clearInterval(cell.thinkHandle); cell.thinkHandle = null; }
    cell.meta?.classList.remove('thinking');
    const thisBurstMs = Date.now() - cell.thinkStart;
    cell.turnThinkAccumMs = (cell.turnThinkAccumMs || 0) + thisBurstMs;
    // "Thought for Ns" reports THIS gap's own length, honestly — the
    // cumulative total (used only to drive phrase escalation) isn't what a
    // human means by "how long did that particular pause take".
    setPhraseFaded(cell, phraseOverride || `Thought for ${fmtDuration(thisBurstMs)}`);
  }
  // Just the VERB for whichever tool is CURRENTLY running — deliberately
  // NOT the target/query (the tool row below already shows the full
  // "Reading userModel.js" / "Running npm test" detail; echoing that same
  // specific file/command/pattern up in the turn-meta line as well read as
  // over-exposing internals right next to the timer, not as a status line).
  // `args` is accepted but unused — kept so call sites don't need to change
  // if a future caller wants it back.
  function toolPhraseText(name, _args) {
    if (!name) return '';
    const v = TOOL_VERB[name] || { ing: `Using ${name}` };
    return v.ing;
  }
  // Clears the phrase segment back to "nothing honest to say yet" — used
  // when a gate resolves in a way that doesn't immediately imply a next
  // state (e.g. a denied/revised approval): the next real event
  // (thinking_start, tool_call, …) fills it back in within moments, and a
  // stale leftover phrase in the meantime would be exactly the kind of
  // fake-looking claim this whole mechanism exists to avoid.
  function hidePhrase(cell) {
    const el = cell.meta?.querySelector('.think-phrase');
    const sep = cell.meta?.querySelector('.think-sep');
    if (el) { el.style.display = 'none'; el.classList.remove('fading'); }
    if (sep) sep.style.display = 'none';
  }

  /* ── Retry status — reuses this SAME .turn-meta line, never a second one.
     Fired by the backend's `retry_wait` event right before it sleeps and
     re-attempts a transient failure (network/rate-limit/overloaded/empty
     response — never a credits/billing error, which the backend excludes
     from this path entirely). Shows "Request failed · retrying (N/max) ·
     Ns", counting the wait down live so it never looks stuck. The moment
     the retried call actually produces something, resolveThinkingBurst
     (already called at the top of text_chunk/tool_call/finalizeTurn) clears
     this state via endRetryWait below — no separate cleanup call needed at
     those sites. */
  function beginRetryWait(cell, ev) {
    cell.thinking = false;
    if (cell.thinkHandle) { clearInterval(cell.thinkHandle); cell.thinkHandle = null; }
    cell.meta?.classList.remove('thinking');
    cell.retrying = true;
    cell.meta?.classList.add('retrying');
    if (cell.meta) cell.meta.style.display = 'flex';
    const max = ev.max || 10;
    if (ev.reason === 'offline') {
      // Waiting for the connection, not a timed retry: count up, no countdown.
      if (cell.meta) { cell.meta.dataset.retryReason = 'offline'; cell.meta.dataset.retryAttempt = ev.attempt; cell.meta.dataset.retryMax = ev.max || 10; }
      const t0 = Date.now();
      const tick = () => setPhraseFaded(cell, `You're offline · waiting for your connection · ${Math.floor((Date.now() - t0) / 1000)}s`);
      tick();
      if (cell.retryHandle) clearInterval(cell.retryHandle);
      cell.retryHandle = setInterval(tick, 1000);
      return;
    }
    const label = ev.reason === 'empty_response' ? 'Empty response' : 'Request failed';
    // ev.delay_s is the backend's raw float sleep duration (e.g.
    // 2.6625607129999977) — Math.ceil it once here so every tick of the
    // countdown below stays a clean whole number instead of displaying
    // that float verbatim, then decrementing by 1 from THAT ugly value.
    let remaining = Math.max(0, Math.ceil(ev.delay_s || 0));
    // Plain data attributes on the SAME .turn-meta element, not a separate
    // cell lookup — bindRetryTipHover (below) is a single delegated hover
    // listener shared by every cell on screen, so it reads these straight
    // off whichever .turn-meta.retrying element the cursor is actually on
    // rather than needing to map a DOM node back to its cell object.
    if (cell.meta) {
      cell.meta.dataset.retryReason = ev.reason || '';
      cell.meta.dataset.retryAttempt = ev.attempt;
      cell.meta.dataset.retryMax = max;
    }
    const render = () => {
      setPhraseFaded(cell, `${label} · retrying (${ev.attempt}/${max}) · ${remaining}s`);
      if (cell.meta) cell.meta.dataset.retryRemaining = remaining;
    };
    render();
    if (cell.retryHandle) clearInterval(cell.retryHandle);
    cell.retryHandle = setInterval(() => {
      remaining = Math.max(0, remaining - 1);
      render();
      if (remaining <= 0) { clearInterval(cell.retryHandle); cell.retryHandle = null; }
    }, 1000);
  }
  function endRetryWait(cell) {
    if (!cell.retrying) return;
    cell.retrying = false;
    cell.meta?.classList.remove('retrying');
    if (cell.retryHandle) { clearInterval(cell.retryHandle); cell.retryHandle = null; }
  }

  /* ── Retry hover tooltip — the visible "Request failed · retrying (3/10)
     · 5s" line never said WHY (rate limit vs. provider overload vs. a
     network blip vs. an empty response) — the real reason was already
     tracked (beginRetryWait's own dataset writes, above; RETRY_REASON_LABEL
     already existed for the AFTER-THE-FACT "retried Nx" chip) but never
     surfaced live, so all a user watching a retry in progress ever saw was
     an unexplained, slightly alarming "failed" with no way to tell if
     that's expected/harmless or something worth worrying about. One shared
     floating tooltip (same pattern as models.js's picker tooltip),
     delegated so it works for every cell without hooking into
     appendAssistantCell — reads its content straight from the hovered
     .turn-meta.retrying element's own data attributes. */
  function _retryTipEl() {
    let el = $('#retry-tip');
    if (!el) {
      el = document.createElement('div');
      el.id = 'retry-tip';
      el.className = 'mm-picker-tip retry-tip';
      document.body.appendChild(el);
    }
    return el;
  }
  function _showRetryTip(metaEl, clientX, clientY) {
    const el = _retryTipEl();
    const reason = metaEl.dataset.retryReason || '';
    const attempt = metaEl.dataset.retryAttempt || '?';
    const max = metaEl.dataset.retryMax || '10';
    const remaining = metaEl.dataset.retryRemaining || '0';
    const reasonLabel = reason === 'empty_response' ? "The model's response came back empty"
      : RETRY_REASON_LABEL[reason] ? `The provider reported: ${RETRY_REASON_LABEL[reason]}`
      : "The request didn't complete";
    el.innerHTML = `
      <div class="mm-tip-name">Retrying automatically</div>
      <div class="mm-tip-row"><span>Why</span><b>${escapeHtml(reasonLabel)}</b></div>
      <div class="mm-tip-row"><span>Attempt</span><b>${escapeHtml(attempt)} of ${escapeHtml(max)}</b></div>
      <div class="mm-tip-row"><span>Next try</span><b>${escapeHtml(remaining)}s</b></div>
      <div class="mm-tip-foot">Transient failures like this are retried automatically — nothing you need to do.</div>`;
    el.style.display = 'block';
    const tipW = el.offsetWidth || 220, tipH = el.offsetHeight || 90;
    const left = Math.min(clientX + 12, window.innerWidth - tipW - 8);
    const top = Math.max(8, clientY - tipH - 12);
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
  }
  function _hideRetryTip() {
    const el = $('#retry-tip');
    if (el) el.style.display = 'none';
  }

  /* ── "retried 5× · 41s lost" chip's own hover card — the AFTER-THE-FACT
     summary (applyRetryChip, above), for a turn that already recovered.
     Used to be a plain `title` attribute — the browser's bare OS tooltip,
     the one thing in this whole app that never matched its own design.
     Same shared-floating-element pattern as _showRetryTip, and — on
     request — the SAME amber warn styling too (see components.css'
     #retry-tip, #retry-done-tip rule): both describe the same kind of
     event, just at different points in time, so they read as one visual
     language rather than two different tooltip designs for retries. */
  function _retryDoneTipEl() {
    let el = $('#retry-done-tip');
    if (!el) {
      el = document.createElement('div');
      el.id = 'retry-done-tip';
      el.className = 'mm-picker-tip';
      document.body.appendChild(el);
    }
    return el;
  }
  function _showRetryDoneTip(chipEl, clientX, clientY) {
    const el = _retryDoneTipEl();
    const n = chipEl.dataset.retryN || '?';
    const reasons = chipEl.dataset.retryReasons || 'transient errors';
    const burned = Number(chipEl.dataset.retryBurned) || 0;
    const backoff = Number(chipEl.dataset.retryBackoff) || 0;
    const lost = chipEl.dataset.retryLost || '0';
    el.innerHTML = `
      <div class="mm-tip-name">Recovered automatically</div>
      <div class="mm-tip-row"><span>Failed attempts</span><b>${escapeHtml(n)}</b></div>
      <div class="mm-tip-row"><span>Why</span><b>${escapeHtml(reasons)}</b></div>
      ${burned ? `<div class="mm-tip-row"><span>Time failing</span><b>~${escapeHtml(String(burned))}s</b></div>` : ''}
      ${backoff ? `<div class="mm-tip-row"><span>Backoff waits</span><b>~${escapeHtml(String(backoff))}s</b></div>` : ''}
      <div class="mm-tip-row"><span>Total lost</span><b>${escapeHtml(String(lost))}s</b></div>
      <div class="mm-tip-foot">Not spent generating — this time went to failed attempts and automatic retry waits.</div>`;
    el.style.display = 'block';
    const tipW = el.offsetWidth || 220, tipH = el.offsetHeight || 100;
    const left = Math.min(clientX + 12, window.innerWidth - tipW - 8);
    const top = Math.max(8, clientY - tipH - 12);
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
  }
  function _hideRetryDoneTip() {
    const el = $('#retry-done-tip');
    if (el) el.style.display = 'none';
  }

  // Real, live-reported bug: a paired mouseover/mouseout on streamEl left
  // the tooltip stuck on screen forever once the cursor actually left —
  // the countdown re-renders .think-phrase's text every second (see
  // beginRetryWait's render()), and that kind of DOM mutation directly
  // under a stationary-or-nearby cursor is a known source of a mouseout
  // that silently never fires (or fires but the paired mouseover right
  // after it re-shows the tip). Rebuilt to be self-correcting instead of
  // depending on any single enter/leave event pairing: ONE document-wide
  // mousemove re-checks hover state on every single pixel of movement —
  // covers both the live and the after-the-fact retry tooltip, so only one
  // of the two (or neither) is ever showing at once. The very next mouse
  // motion after leaving always closes whichever was open; nothing to get
  // "stuck" on.
  // Real, live-reported issue: a "Generated by {model}" hover card used to
  // live here too, triggered by the ENTIRE response cell (cell.root) —
  // which meant it followed the cursor over a genuinely large area and
  // covered real response text while someone was just reading. Removed
  // outright rather than repositioned/shrunk again — this cell already has
  // the .turn-model chip (revealed via plain CSS opacity on hover, no
  // floating card, no risk of covering anything) for the exact same
  // "which model made this" info, so nothing is lost by dropping it.
  document.addEventListener('mousemove', (e) => {
    const liveMeta = e.target?.closest?.('.turn-meta.retrying');
    if (liveMeta) { _showRetryTip(liveMeta, e.clientX, e.clientY); _hideRetryDoneTip(); return; }
    const doneChip = e.target?.closest?.('.turn-retries[data-retry-n]');
    if (doneChip) { _showRetryDoneTip(doneChip, e.clientX, e.clientY); _hideRetryTip(); return; }
    _hideRetryTip();
    _hideRetryDoneTip();
  });
  // Extra safety nets for ways the cursor can stop generating moves over a
  // tip without ever crossing back over its trigger: scrolling it out from
  // under a stationary cursor, or the window itself losing focus.
  streamEl?.addEventListener('scroll', () => { _hideRetryTip(); _hideRetryDoneTip(); });
  window.addEventListener('blur', () => { _hideRetryTip(); _hideRetryDoneTip(); });

  const modelLabelFor = (id) => {
    if (!id) return '';
    const m = (window.__kryexModels || []).find(x => x.id === id);
    return m ? (m.label || m.model_id || m.id) : id;
  };

  /* ── Status dots — driven entirely by the SSE events already flowing
     through handleEvent, no polling. sessions.js owns painting the actual
     dot; this just tells it what changed. */
  function setStatus(cv, status) {
    if (cv.status === status) return;
    cv.status = status;
    window.__kryexSetSessionStatus?.(cv.convId, status);
  }
  // A finished (done/error) status is "seen" the moment the user actually
  // looks at that conversation — clears back to idle. A still-open gate
  // (running/attention) is left alone; the whole point is that it persists
  // until the user acts on it.
  function clearSeenStatus(cv) {
    if (cv.status === 'done' || cv.status === 'error') setStatus(cv, 'idle');
  }
  function classifyDone(cv, cell, aborted) {
    if (cell.failed) { setStatus(cv, 'error'); return; }
    if (aborted) { setStatus(cv, 'idle'); return; }   // a deliberate stop isn't an achievement
    setStatus(cv, 'done');
  }

  /* ── OS notifications — turn completed/failed/stopped, permission needed.
     Plain title+body, click-to-focus-and-jump (see the kryex:notification-
     clicked listener below) — no in-notification action buttons or inline
     reply on Windows without a native toast dependency this app doesn't
     take on. window.kryex.notify() itself already no-ops server-side (main
     process) while the window is focused, so nothing here needs its own
     "is the user already looking" check.

     THE BUG THIS FIXES: the title used to be `cv.title` — which is just
     `deriveSessionTitle()`'s raw first-60-characters of whatever the human
     actually typed (see that function above), verbatim, typos and all. In
     the OS notification shade that read as the app literally echoing your
     own prompt back at you (" — needs permission" tacked on the end), not
     as Kryex telling you anything. The BODY was already fine — it's built
     from approvalTitle/approvalReason or a genuine reply preview, real
     content, not the prompt — so only the title needed to change to a
     short, constant label naming what actually happened: needs your
     permission / Completed / Failed / Stopped, so the four outcomes are
     visually distinct at a glance in a notification center full of them. */
  // Every OS notification goes through here, so Settings › Capabilities ›
  // "Desktop notifications" (off) silences all of them in one place.
  function osNotify(payload) {
    if (window.__kryexOsNotificationsEnabled?.() === false) return;
    window.kryex?.notify?.(payload);
  }
  function notifyTurnFinished(cv, cell, aborted) {
    if (!window.kryex?.notify) return;
    let title, body;
    if (cell.failed) {
      title = 'Kryex — Failed';
      body = 'Something went wrong — tap to see what happened.';
    } else if (aborted) {
      title = 'Kryex — Stopped';
      body = 'Stopped before finishing — tap to see where it left off.';
    } else {
      title = 'Kryex — Completed';
      // Best-effort preview of the actual reply text, truncated to fit a
      // notification (never the full reply). cell.root is this turn's
      // whole rendered container, but it also holds cell.meta — the
      // "6s · 12 tokens · gemini-ai" footer line — as a plain sibling, so a
      // raw textContent read pulled that stats line into the notification
      // body right along with the real reply. Clone-then-strip so the read
      // never touches (or risks corrupting) the live, on-screen cell.
      const clone = cell.root?.cloneNode(true);
      clone?.querySelector('.turn-meta')?.remove();
      const flat = (clone?.textContent || '').replace(/\s+/g, ' ').trim();
      body = flat ? flat.slice(0, 160) + (flat.length > 160 ? '…' : '') : 'Finished with no reply text.';
    }
    osNotify({ title, body, detail: { type: 'turn', convId: cv.convId } });
  }
  function notifyApprovalNeeded(cv, ev) {
    if (!window.kryex?.notify) return;
    const reason = approvalReason(ev);
    osNotify({
      title: 'Kryex — needs your permission',
      body: reason ? `${approvalTitle(ev)} ${reason}` : approvalTitle(ev),
      detail: { type: 'approval', convId: cv.convId, approvalId: ev.approval_id },
    });
  }
  // Registered once — main only ever sends this after an actual click (see
  // main.js's kryex:notify handler), never speculatively.
  window.kryex?.onNotificationClicked?.((detail) => {
    if (!detail?.convId) return;
    activate(detail.convId);
    if (detail.type === 'approval' && detail.approvalId) {
      // The card may already be gone (approved/denied from elsewhere, e.g.
      // the floating side chat, before the click landed) — best-effort only.
      requestAnimationFrame(() => {
        const card = $(`[data-approval-id="${CSS.escape(detail.approvalId)}"]`);
        card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    }
  });

  // The single place that ends a turn and unlocks the composer. Idempotent
  // and called from two places that can each fire independently:
  //   - the app-level {"type":"done"} SSE event (the normal path)
  //   - the RPC-level stream_end (onDone below) — the backend does NOT
  //     always emit "done" before returning (e.g. quota_exceeded/unknown
  //     LLM errors just `return` after emitting the error card). Without
  //     this fallback the UI was left stuck forever: timer running, Stop
  //     unresponsive (the backend's session is already gone by then, so
  //     /code/stop 404s), composer refusing new input.
  function finalizeTurn(cell, aborted, modelId, outputTokens, bubble) {
    if (cell?.liveThink) endThinkingBlock(cell);
    if (cell.finalized) return;
    cell.finalized = true;
    try { window.__kryexArtifacts?.onTurnEnd?.(cell, aborted || cell.failed); } catch { /* never block finishing a turn */ }
    // "How is Kryex doing this session?" -- once per session, after the turn is fully settled (session-rating.js).
    setTimeout(() => { try { window.__kryexRating?.onTurnEnd?.(cell, { aborted: !!aborted, failed: !!cell.failed }); } catch { /* never */ } }, 0);
    const cv = cell.conv;
    // Force any rAF-coalesced text render that hasn't fired yet (see
    // appendText) to happen NOW, synchronously — a finished turn's final
    // text must be on screen immediately, not waiting on the next paint
    // (which can stall indefinitely if the window is minimized/backgrounded).
    flushPendingText(cell);
    // A turn can end (error/abort) while still mid-burst if the model never
    // produced any visible content at all — settle it cleanly rather than
    // leaving a "Thinking…" line with a dead interval stuck on screen.
    resolveThinkingBurst(cell);
    // beginStoppingState deliberately never sets cell.thinking (see its own
    // comment), so resolveThinkingBurst above no-ops for a stopped turn and
    // "Stopping…" would otherwise sit there forever — the timer's own
    // "Stopped" text (set a few lines down) is what actually reports the
    // outcome here, so just clear it.
    if (aborted) hidePhrase(cell);
    // Swap the live chars//4 ESTIMATE for the real exact count the API
    // reported — stays visible after the turn ends, doesn't reset.
    finalizeThinkingTokens(cell, outputTokens);
    stopAllLiveCmds(cell);
    finalizeToolGroup(cell, aborted);
    // The change banner appears HERE — once, at the true end of the turn —
    // not the moment the first file got edited. recordFileChange has been
    // tracking every edit into cell.changedFiles all along; this is simply
    // the first point where it's safe to say the turn is actually done and
    // put the summary on screen, rather than showing an incomplete banner
    // that then sits there being silently rewritten while the agent keeps
    // working on more files below it.
    if (cell.changedFiles?.size) renderChangeLedger(cell);
    // On a normal finish show ONLY the elapsed time (no "Done" word) — the
    // duration already implies completion. Aborted keeps "Stopped" since
    // that's a distinct outcome the user needs to see.
    stopTimer(cell, aborted ? 'Stopped' : fmtDuration(Date.now() - cv.startedAt));
    // Same hover-only treatment as the historical path (applyHistoricalTurnMeta)
    // now that the turn is actually done — live progress before this point
    // stays fully visible, only the settled detail chips go hover-gated.
    cell.meta?.classList.add('finalized');

    // Attribute the response to the model that generated it, revealed on
    // hover over the turn's result. modelId comes from the done event
    // (session's locked model); fall back to whatever the chip shows now.
    const mid = modelId || $('#model-chip')?.dataset.modelId;
    const label = modelLabelFor(mid);
    const mEl = cell.meta?.querySelector('.turn-model');
    if (mEl && label) {
      mEl.textContent = label;
      mEl.style.display = '';
    }
    // Starts ticking "Just now" the instant the turn actually ends — see
    // applyTurnWhen's own comment for the bug this fixes (this chip used
    // to show nothing at all until the session was reloaded from disk).
    applyTurnWhen(cell, Math.floor(Date.now() / 1000));

    cv.running = false;
    cv.stopping = false;
    cv.sessionId = null;
    cv.liveCell = null;
    if (cell.todoCard) {
      if (todoFinished(cell.todoState)) dropTodoCard(cell);           // every step done: only useful while working
      else { renderTodoCard(cell); placeTodo(cell); }                 // steps left: stays until the person answers
    }
    // A disk refresh put off while this turn streamed (an automatic update
    // was saved meanwhile) runs once the turn's last writes have landed --
    // and only if nothing else has started by then (scheduleDiskRefresh
    // re-checks; the 3 s poll retries otherwise).
    if (cv._diskRefreshPending) setTimeout(() => { if (cv._diskRefreshPending) scheduleDiskRefresh(cv, 'turn-ended'); }, 1500);
    classifyDone(cv, cell, aborted);
    notifyTurnFinished(cv, cell, aborted);
    // Brief success/error beat, then settles to idle and stays mounted as
    // "the most recent turn" (see companion.js's own comment) — `bubble`
    // is the model's own LLM-authored aside for this turn (backend's
    // _extract_and_strip_markers), when it chose to include one; empty
    // falls back to companion.js's own static pool, same as before.
    window.__kryexCompanion?.onTurnFinalized(cell, !cell.failed && !aborted, bubble);
    if (cv === A()) syncComposer();
    window.__kryexReloadSessions?.();
    if (cv === A()) window.__kryexRefreshCtxBreakdown?.();

    // Name the session after its SUBJECT rather than the user's raw first
    // message. Safe to fire after every turn: the backend owns the policy and
    // returns changed:false without spending an inference when there's nothing
    // to do (manual rename wins forever; a substantive title is never redone;
    // a greeting-only opening stays provisional until real work shows up).
    // Fire-and-forget and fully swallowed — a naming call must never affect
    // the turn that just finished. Scoped to THIS conv's id, so two sessions
    // running at once can never retitle each other.
    maybeAutoTitle(cv);

    if (cv.pendingRevise) {
      const { task, display } = cv.pendingRevise;
      cv.pendingRevise = null;
      runTurn(cv, task, display);
    } else if (cv.messageQueue.length) {
      scheduleQueueDrain(cv, 250);
    }
  }

  // Ask the backend to (re)name this conversation after what it's actually
  // about. Everything here is best-effort by design: no await on the turn
  // path, every failure swallowed, and the sidebar only refreshed when the
  // title genuinely changed — so this can never reorder or flicker the list
  // for a no-op call.
  async function maybeAutoTitle(cv) {
    try {
      if (!cv?.convId || !window.__rpc) return;
      // hint_text covers the first turn of a brand-new conversation, where the
      // opening exchange may not be folded back out of the log yet — without
      // it, turn one produces nothing and the session only gets named on turn
      // two. The persisted messages still win whenever they exist.
      const { body } = await window.__rpc('POST', '/code/sessions/autotitle', {
        conv_id: cv.convId, hint_text: cv.lastUserText || '',
      });
      if (!body?.changed || !body.title) return;
      cv.title = body.title;
      // Reveal it word by word on the existing row instead of reloading the
      // whole list — a full reload would snap the new text in and also fight
      // the animation. The sidebar re-syncs naturally on its next refresh.
      if (window.__kryexStreamSessionTitle) window.__kryexStreamSessionTitle(cv.convId, body.title);
      else window.__kryexReloadSessions?.();
      log(`autotitle: ${cv.convId} → "${body.title}"`);
    } catch { /* naming is cosmetic — never surface or retry */ }
  }

  /* ── Event dispatch ─────────────────────────────────────────────────── */
  function handleEvent(ev, cell) {
    const cv = cell.conv;
    switch (ev.type) {
      case 'session':
        cv.sessionId = ev.session_id;
        cv.claimed = true;
        // We own convId now (client-generated at Store.create time) — the
        // backend just echoes it back. A mismatch means a contract break,
        // not something to silently adopt.
        if (ev.conv_id && ev.conv_id !== cv.convId) {
          warn(`session event conv_id mismatch — got ${ev.conv_id}, expected ${cv.convId}`);
        }
        break;
      case 'thinking_start':
        endRetryWait(cell);
        beginThinkingBurst(cell);
        window.__kryexCompanion?.onAgentEvent(cell, 'thinking');
        break;
      case 'retry_wait':
        // Keep our own record as well as showing the countdown: the banner is
        // transient by design, this is what survives it.
        (cell.retryLog ||= []).push({
          attempt: ev.attempt, reason: ev.reason, delay_s: ev.delay_s,
        });
        beginRetryWait(cell, ev);
        // Mirrors the existing amber "Request failed · retrying (N/10)"
        // text treatment (.turn-meta.retrying) — the companion shows the
        // same thing is happening, not a silent character next to a
        // banner that's clearly upset about something.
        window.__kryexCompanion?.onAgentEvent(cell, 'retrying');
        break;
      case 'gen_progress':
        updateThinkingTokens(cell, ev.chars || 0);
        break;
      case 'thinking_block_start':
        endRetryWait(cell);
        if (cell.liveThink) endThinkingBlock(cell);
        break;
      case 'thinking_delta':
        appendThinking(cell, ev.text || '');
        break;
      case 'thinking_block_end':
        endThinkingBlock(cell, ev.ms);
        break;
      case 'usage':
        cv.ctxUsed = ev.input_tokens ?? cv.ctxUsed;
        window.__kryexModelSwitchCost?.noteCall(cv, cv.modelId, ev.input_tokens);
        if (ev.effective_window) cv.ctxWindow = ev.effective_window;   // real per-model window from the backend's own calibration
        if (ev.window_source) cv.ctxWindowSource = ev.window_source;
        // v2 discovery state — drives the honest denominator in renderCtxBar.
        if (ev.window_state) cv.ctxWindowState = ev.window_state;
        if ('window_authoritative' in ev) cv.ctxWindowAuthoritative = !!ev.window_authoritative;
        if (cv === A()) { renderCtxBar(); (window.__kryexRefreshCtxBreakdownSoon || window.__kryexRefreshCtxBreakdown)?.(); }
        // Settings → Models' per-model detail page (model-usage-ledger.js) —
        // purely an observer of this same real input_tokens/output_tokens
        // fields, never touches cv/ctx state above. cv.modelId is whatever
        // this session's model was already locked to (set at session load
        // or by an earlier turn's 'done' event) — reliable here even
        // before THIS turn's own 'done' fires, since a turn never changes
        // model mid-flight.
        window.__kryexModelUsageLedger?.onUsageEvent(cell, ev, cv.modelId);
        break;
      case 'text_chunk':
        resolveThinkingBurst(cell);
        appendText(cell, ev.text || '');
        // Real content is flowing again — without this, a turn that had
        // just gone through a 'retrying' beat (see the retry_wait case
        // below) would stay stuck showing 'error' indefinitely once the
        // retried call actually succeeded and started streaming text,
        // since nothing else transitions it back. Reuses the 'thinking'
        // handling (also clears any stale action) rather than inventing a
        // new "actively writing" state this library doesn't have.
        window.__kryexCompanion?.onAgentEvent(cell, 'thinking');
        break;
      case 'tool_call':
        // A tool actually running is a DIFFERENT, more honest state than
        // "thinking" — the model already decided what to do, it's not
        // deliberating anymore. Shows the exact same verb + target the tool
        // row itself uses ("Reading userModel.js"), not a generic "Thought
        // for Ns" or a leftover "Thinking" phrase. Passed as an override so
        // the FIRST tool call in a burst fades straight there in one step;
        // the explicit call right after covers every call AFTER the first
        // within the same burst, where the burst is already resolved and
        // the override above would never fire again.
        resolveThinkingBurst(cell, toolPhraseText(ev.name, ev.args));
        addToolCall(cell, ev);
        if (ev.name === 'run_command') window.__kryexCreditNotice?.(ev.args?.command);
        window.__kryexLightNotice?.onActivity(cv, cell);
        setPhraseFaded(cell, toolPhraseText(ev.name, ev.args));
        window.__kryexCompanion?.onAgentEvent(cell, 'tool', ev.name);
        // Feeds the file-viewer's "View all files" tree — every path any
        // file-touching tool call has referenced this conv, regardless of
        // whether the call itself was approved/denied (the point is "has
        // this session looked at this file," not "did it succeed"). Keyed
        // by the ABSOLUTE path (resolved against THIS call's own repo_root,
        // which rides along on the event) so it stays correct even if the
        // active workspace changes later in the same conv.
        if (FILE_TOOL_NAMES.has(ev.name) || DIR_TOOL_NAMES.has(ev.name)) {
          const raw = ev.args?.path || ev.args?.file_path;
          if (raw) {
            const abs = resolveAbsPath(ev.repo_root, raw);
            cv.filesTouched.set(abs, { kind: FILE_TOOL_NAMES.has(ev.name) ? 'file' : 'dir', repoRoot: ev.repo_root || '' });
          }
        }
        // Shows the design card as early as this architecture can — right
        // when the call is recognized, title + skeleton only, rather than
        // waiting for design_render (which fires moments later once
        // _exec_render_design actually runs). Doesn't shrink the real gap
        // (the model already finished generating the whole SVG before
        // tool_call can fire at all — that part of the wait happens earlier,
        // inside the ordinary "Working…" phase, and isn't something an SSE
        // event can expose without streaming partial tool-call JSON, which
        // this backend doesn't do) — but removes the small extra beat
        // where the card didn't exist yet even though the call was already
        // known.
        if (ev.name === 'render_design') {
          upsertDesignCard(cell, { tool_id: ev.id, title: ev.args?.title });
        }
        break;
      case 'tool_result':
        resolveToolResult(cell, ev);
        window.__kryexArtifacts?.onToolResult?.(cell, ev);   // an artifact build whose tool failed stops saying "Building…"
        // A gated tool's action was set to loop (see addApprovalCard's
        // hook) so it keeps repeating for however long the approval card
        // sits unanswered — once the tool actually runs, that loop needs
        // an explicit stop signal, or it would keep repeating right
        // through the "generating final text" phase that often follows.
        window.__kryexCompanion?.onAgentEvent(cell, 'tool-done');
        break;
      case 'file_diff':
        // Real incident, 2026-10: `ev.diff` and `ev.cumulative_diff` are NOT
        // interchangeable (see the backend's own comment at this event's
        // emit site). The file-viewer banner below wants the CUMULATIVE
        // "since this session first touched the file" picture — that's its
        // whole point, so a file edited more than once still shows every
        // change on reopen. `ev.diff` (this call's own before/after) is for
        // pendingDiffs below, which backs the per-row "Change" section and
        // the turn's +N/-M counts — using the cumulative value THERE was
        // the actual bug: a tiny, targeted edit on a file created earlier
        // in the same session rendered as "the whole file was just added",
        // because this handler was stashing the cumulative diff into
        // pendingDiffs and clobbering the correct small diff
        // addApprovalCard had already stashed there before execution.
        if (ev.path && (ev.cumulative_diff || ev.diff)) mergeFileDiff(cell.conv, ev.path, ev.cumulative_diff || ev.diff, { replace: true });
        window.__kryexFileViewerNotifyChanged?.(ev.path);
        // Real, reported gap: the comment here used to say "the diff
        // itself already rendered elsewhere via the tool_result/approval
        // flow" — true ONLY when an approval card fired (addApprovalCard
        // is what actually stashes a diff into cell.pendingDiffs, keyed by
        // tool_id, for resolveToolResult to pick up later). In Auto/
        // Bypass/Accept-edits mode there is no approval card at all —
        // _run_agent (code_agent.py) still computes and emits this EXACT
        // same file_diff event (and persists it via _append_file_diff)
        // regardless of gating, but nothing on the live path ever put it
        // where resolveToolResult looks — so a settled edit_file/
        // write_file row showed "[OK] Edited X" with no Change section at
        // all, live, even though the identical session showed the real
        // diff correctly once reopened (replay reads the same persisted
        // file_diffs directly — see realDiffByToolId — independent of
        // whether an approval ever happened). Stashing it here too closes
        // that gap: file_diff always arrives before this same tool_id's
        // tool_result (emitted from a later, shared point in the backend
        // loop), so it's always in place in time for resolveToolResult's
        // own lookup, gated or not — no change to the gated path, which
        // already stashed the identical diff moments earlier and just
        // re-sets the same value here.
        if (ev.tool_id && ev.diff) cell.pendingDiffs?.set(ev.tool_id, ev.diff);
        break;
      case 'browser_screenshot':
        // Standalone card (see upsertBrowserShotCard's own comment for why
        // this moved OUT of the collapsible tool row) — built the moment
        // this event arrives, live, same as a design/todo card.
        if (ev.tool_id && ev.data) attachToolImage(cell, ev);
        break;
      case 'browser_opened':
        if (ev.tool_id && ev.url) upsertBrowserOpenCard(cell, ev);
        break;
      case 'tool_progress':
        updateToolProgress(cell, ev);
        break;
      case 'todo_update':
        upsertTodoCard(cell, ev);
        window.__kryexLightNotice?.onActivity(cv, cell, 'plan');
        break;
      case 'show_changes':
        // The agent opened the Changes pane for the person (show_changes): only for the conversation on screen.
        if (cv === A()) window.__kryexOpenChanges?.({ paths: ev.paths || [] });
        break;
      case 'working_notes_update':
        // The Memory pane shows the notes; the call itself stays a row in its tool group.
        window.__kryexWorkingNotesUpdate?.(cv.convId, ev.notes || '');
        break;
      case 'mac_permission_needed':
        window.__kryexShowMacPermissionBanner?.({ title: ev.title, detail: ev.detail, pane: ev.pane });
        break;
      case 'subagent_start':
      case 'subagent_tool_call':
      case 'subagent_tool_result':
      case 'subagent_text':
      case 'subagent_done':
        upsertSubagentCard(cell, ev);
        if (ev.type === 'subagent_done') {
          setSubagentTokensLive(cell, ev.subagent_id, (ev.tokens_in || 0) + (ev.tokens_out || 0));
        }
        // Feeds the dock panel's own full-history store (panels.js), live —
        // independent of whether that panel happens to be open right now.
        // The inline card above is the "what's happening" view; the dock
        // panel is the "click in to see everything" view; both read off
        // the SAME events, never two divergent copies of the truth.
        window.__kryexSubagentEvent?.(cv.convId, ev);
        break;
      case 'subagent_tokens':
        // Progressive, mid-investigation — see _exec_delegate_task's emit
        // after every one of its own LLM round-trips. Doesn't touch the
        // inline card (upsertSubagentCard has no case for this type; the
        // card's own "reviewing result…" activity text already covers
        // liveness), just keeps the main turn-meta line's token count
        // moving and the dock panel's live number in sync.
        setSubagentTokensLive(cell, ev.subagent_id, (ev.tokens_in || 0) + (ev.tokens_out || 0));
        window.__kryexSubagentEvent?.(cv.convId, ev);
        break;
      case 'design_start':
        // Fired the instant the model BEGINS streaming a render_design
        // tool_use block, before its SVG has finished decoding — creates the
        // skeleton card now so it's visible during the whole (multi-second)
        // generation, not only once the turn is fully decoded. Same tool_id
        // the later tool_call/design_render carry, so those reuse this card.
        upsertDesignCard(cell, { tool_id: ev.tool_id });
        break;
      case 'design_render':
        upsertDesignCard(cell, ev);
        break;
      // Kryex Artifacts (js/artifacts.js): live page building + saved versions.
      case 'artifact_start':
        window.__kryexArtifacts?.onStart(cell, ev);
        break;
      case 'artifact_delta':
        window.__kryexArtifacts?.onDelta(cell, ev);
        break;
      case 'artifact_render':
        window.__kryexArtifacts?.onRender(cell, ev);
        break;
      case 'artifact_comments_applied':
        window.__kryexArtifacts?.onCommentsApplied();
        break;
      case 'approval_required':
        // Each proposed plan becomes its OWN durable entry in cv.plans —
        // never overwriting a prior plan's record — so a session that goes
        // through several plan/execute rounds keeps every one of them
        // browsable afterward (see panels.js's renderPlanPane), not just
        // whichever was proposed last. Auto-opens this newest one (matches
        // Claude Code's own behavior: a fresh plan takes over the panel),
        // while older ones stay one click away via the panel's back button.
        if (ev.tool_name === 'submit_plan') {
          if (!cv.plans) cv.plans = [];
          cv.plans.push({
            id: ev.approval_id, markdown: String(ev.plan_markdown || ''),
            status: 'pending', todoItems: [], todoNote: '', createdAt: Date.now(),
          });
          cv.activePlanId = ev.approval_id;
          cv._planViewId = ev.approval_id;
          window.__kryexRenderPlanPane?.();
        }
        addApprovalCard(cell, ev);
        break;
      // The consent ask for a browser_* tool call already went through the
      // ordinary approval_required/addApprovalCard flow above — by the time
      // THIS event arrives the user already said yes, so it executes
      // immediately rather than asking again. browser.js owns the actual
      // <webview> automation and POSTs the result back to
      // /code/browser/result to unblock the backend's waiting thread.
      case 'browser_action_required':
        window.__kryexBrowserExecuteAction?.(ev, cv);
        break;
      case 'approval_result': {
        // Our own resolve() (button click) already updates the card and
        // status synchronously — this is the safety net for a gate that
        // got resolved some other way while this conv was backgrounded, so
        // it never shows a stale card / stuck orange dot when revisited.
        const card = cell.root.querySelector(`[data-approval-id="${CSS.escape(ev.approval_id || '')}"]`);
        if (card && ev.approved) card.remove();
        if (cv.running) setStatus(cv, 'running');
        const planRec = (cv.plans || []).find(p => p.id === ev.approval_id);
        if (planRec) {
          planRec.status = ev.approved ? 'approved' : 'denied';
          window.__kryexRenderPlanPane?.();
        }
        break;
      }
      case 'questions_required':
        addQuestionsCard(cell, ev);
        break;
      case 'questions_result':
        // Backend confirming the gate cleared — the card already collapsed
        // to its answered state locally, so nothing more to draw.
        break;
      case 'memory_compacting':
        onMemCompacting(cell, ev);
        break;
      case 'memory_compact_progress':
        onMemProgress(cell, ev);
        break;
      case 'memory_compacted':
        onMemCompacted(cell, ev);
        break;
      case 'memory_compact_failed':
        onMemFailed(cell, ev);
        break;
      case 'tool_background_handed':
        // A long-running command was handed to a background job. Used to
        // push a permanently cyan-tinted inline chat bubble here — real
        // user feedback: it read as a standing alert even once the job
        // finished, had no click affordance, and never went away on its
        // own. Replaced by the composer-bar "N running task(s)" chip
        // (panels.js's bgChipTick/bgChipSync) — a persistent, always-
        // accurate status that appears/disappears with the real running
        // count and opens the Background tasks pane on click. Nothing to
        // do here anymore; the tool row itself is enough signal that
        // something happened.
        //
        // The command's own card still has to show the hand-off, though:
        // its live clock stops, the output so far stays, and the head
        // chip says "in background" (then "finished · exit N" once
        // background_job_done arrives).
        onToolBackgroundHanded(cell, ev);
        break;
      case 'background_job_done':
        onBackgroundJobDone(ev);
        break;
      case 'kryex_usage':
        // A Kryex-gateway call just finished (a local / own-key model never sends this). Settings > Usage, if it
        // is open, re-reads the user's limits; nothing else listens, and nothing polls.
        window.dispatchEvent(new CustomEvent('kryex:kryex-usage', { detail: { modelId: ev.model_id || '' } }));
        break;
      case 'quota_warning':
        // Proactive — the turn is still running, so this must NOT look
        // terminal. Dismissible strip above the composer, not a chat cell.
        if (cv === A()) showQuotaStrip(ev);
        else cv.pendingQuotaStrip = ev;
        break;
      case 'quota_exceeded':
        // Terminal, but with a concrete fix → the card stays in the transcript as the record, and
        // the limit sheet offers what to do now (other models, ask the admin, wait for the reset).
        cell.failed = true;
        addQuotaCard(cell, ev.message, ev.model_id, ev.quota);
        finalizeTurn(cell, false);
        onLimitReached(cv, cell, ev);
        break;
      case 'soft_message':
        // Known provider condition the backend already put in plain language
        // (image-unsupported, rate-limited, auth…). Renders like the agent
        // talking rather than a red block — but it IS terminal. This case
        // was missing entirely, so these failures showed nothing at all and
        // left the composer locked: the exact "it just failed with no
        // response" symptom.
        cell.failed = true;
        appendText(cell, ev.message || 'That request could not be completed.');
        finalizeTurn(cell, false);
        break;
      case 'notice':
        // A plain-language note while the turn carries on (e.g. continuing
        // without images, lowering the output budget after a credits error,
        // giving the model more room). Unlike soft_message it is NOT terminal:
        // the backend keeps working and ends the turn with its own done/error.
        cell.current = null;
        appendText(cell, ev.message || '');
        cell.current = null;
        // The model refused the chosen Effort level: reload the model list so the
        // picker stops offering it (the backend has already remembered that).
        if (ev.effort_refused) window.__kryexReloadModels?.();
        break;
      case 'repetition_stopped':
        // Repetition guard (code_agent.py's on_text) cut a degenerate
        // repeated-text generation short. Looks like soft_message but is
        // NOT terminal on its own — the backend always falls through to a
        // normal 'done' event right after this, so unlike soft_message this
        // must NOT set cell.failed or call finalizeTurn: doing either would
        // misreport a clean self-correction as a failure (red dot, error-
        // mood companion via finalizeTurn's `!cell.failed` check) before the
        // real completion event ever arrives.
        // Force a new paragraph block rather than appendText's normal
        // same-block concatenation — this message follows text that was
        // already streamed into cell.current, and gluing onto it mid-
        // sentence with no separator ("...guard.I noticed...") is exactly
        // the bug a live test caught.
        cell.current = null;
        appendText(cell, ev.message || 'Stopped a repeated response early.');
        break;
      case 'error':
        cell.failed = true;
        addErrorCard(cell, ev.message || 'Agent error.', ev.detail || '', { retry: true });
        finalizeTurn(cell, false);
        break;
      case 'done':
        if (ev.msg_id) cell.root.dataset.msgId = ev.msg_id;   // "Fork from here" forks at this reply
        // Commits this turn's real input (accumulated from 'usage' events
        // above) + real output (this event's own exact total, the same
        // number finalizeTurn below shows in turn-meta) to the local
        // per-model ledger — observer only, reads ev/cell, writes nothing
        // stream.js itself uses.
        window.__kryexModelUsageLedger?.onTurnDone(cell, ev.model_id, ev.output_tokens);
        // One EXTRA real backend call (/code/memory/state — the same one
        // the context-breakdown popover already uses), gated to models
        // configured with your own provider key only (__kryexIsLocalModel)
        // — Kryex-managed turns never trigger this, so the large majority
        // of turns add no new traffic at all. Fire-and-forget: a slow or
        // failed fetch here must never hold up finalizeTurn below.
        {
          const isLocal = window.__kryexIsLocalModel?.(ev.model_id);
          // Plain string, not a live object arg — an object here prints as
          // an interactive tree that collapses to the literal word "Object"
          // the moment it's copy-pasted out of devtools as text.
          console.log('[model-ledger] done event gate ' + JSON.stringify({ model_id: ev.model_id, conv_id: cv.convId, isLocal }));
          if (isLocal === true) window.__kryexModelUsageLedger?.onTurnDoneBreakdown(cv.convId, ev.model_id);
        }
        finalizeTurn(cell, ev.aborted, ev.model_id, ev.output_tokens, ev.bubble);
        // Prefer the backend's ledger (it is what gets persisted, so the live
        // line and a reloaded one cannot disagree); fall back to what we saw
        // stream past if an older backend sends no `retries`.
        applyRetryChip(cell, (ev.retries && ev.retries.length) ? ev.retries : cell.retryLog);
        // The suggested next prompt is asked for only now, after the turn
        // has fully ended — never for a stopped turn, and not when another
        // turn is about to start anyway (a queued message or a revise that
        // finalizeTurn just kicked off).
        cv.followUp = '';
        applyFollowUpPlaceholder(cv);
        if (!ev.aborted && !cv.running && !cv.messageQueue?.length && !cv.pendingRevise) {
          requestNextPrompt(cv, 'turn');
        }
        break;
      case 'conv_saved':
        // The backend saved this conversation. Everything it saved already
        // reached this live stream, so there is nothing to re-render -- the
        // live stream is the truth while the turn runs (reloading here is
        // exactly what used to wipe the screen mid-turn).
        break;
      case 'conversation_wait':
        // Another run still holds this conversation (an automatic background
        // update being stopped, or a step that hasn't finished); the backend
        // starts this turn the moment it has fully stopped and saved.
        setPhraseFaded(cell, ev.message || 'Waiting for the previous run to finish…');
        break;
      case 'bg_progress':
        onBackgroundProgress(ev);
        break;
      case 'server_ready':
        onServerReady(ev);
        break;
      case 'background_job_stuck':
        onBackgroundJobStuck(ev);
        break;
      case 'subagent_evicted':
        // Wire-only budget trimming inside a sub-agent; its persisted run log
        // is unchanged. Nothing to show.
        break;
      case 'model_locked':
        // Backend just stamped (or confirmed) which model THIS conversation
        // is locked to — see _run_agent's "Per-session model lock". Record
        // it on the conv itself (not a global) and only touch the visible
        // chip if this conv is the one currently on screen.
        cv.modelId = ev.model_id || cv.modelId;
        cv._modelPickedAt = 0;   // the backend has it now; disk is the truth again
        if (cv === A()) window.__kryexSyncModelChipForConv?.(cv);
        break;
      default:
        log(`unhandled event type '${ev.type}'`);
    }
  }

  // Guards handleEvent — every stream is opened by exactly one runTurn for
  // exactly one conversation, so the right target is always known
  // lexically (expectedConv), never looked up by "whatever's active". A
  // frame whose conv_id disagrees means the backend's stamping and this
  // stream's identity have come apart somehow; drop it rather than risk
  // applying it to the wrong conversation.
  function routeEvent(ev, expectedConv, cell) {
    if (ev.conv_id && ev.conv_id !== expectedConv.convId) {
      warn(`dropped ${ev.type} for conv ${ev.conv_id} arriving on ${expectedConv.convId}'s stream`);
      return;
    }
    handleEvent(ev, cell);
  }

  /* ── SSE frame parsing ──────────────────────────────────────────────── */
  // Each stdio "chunk" is one complete `data: {...}\n\n` write from the
  // backend's _sse_write (verified: one write() call per emit). Buffer
  // defensively anyway in case that ever changes.
  function makeFrameParser(onEvent) {
    let buf = '';
    return (text) => {
      buf += text;
      let idx;
      while ((idx = buf.indexOf('\n\n')) !== -1) {
        const frame = buf.slice(0, idx);
        buf = buf.slice(idx + 2);
        if (!frame.startsWith('data: ')) continue;
        try { onEvent(JSON.parse(frame.slice(6))); }
        catch (e) { warn(`frame parse failed: ${e.message}`); }
      }
    };
  }

  /* ── Send / stop ────────────────────────────────────────────────────── */
  // taskText is what the MODEL sees (may carry extra revise context);
  // displayText is what renders in the user bubble (always just what the
  // person actually typed) — same split the extension's revise flow uses.
  async function runTurn(cv, taskText, displayText, attachPayload, opts) {
    // opts.skipUserCell / opts.docExtractModeOverride: used ONLY by the
    // doc-extraction confirmation card's "skip and continue" retry (see
    // addDocExtractConfirmCard below) — resends the EXACT same turn without
    // a second, duplicate user message bubble (the original send already
    // showed it), and with doc_extract_mode forced so the backend doesn't
    // re-gate on the same already-answered failure. Every other caller
    // passes no opts at all — behavior is completely unchanged for them.
    const skipUserCell = !!opts?.skipUserCell;
    const docExtractModeOverride = opts?.docExtractModeOverride || '';
    const resume = !!opts?.resume;   // the error card's Retry (see attachRetry)
    // A new turn makes any suggestion (shown or still being fetched) stale.
    cancelNextPrompt(cv);
    cv.followUp = '';
    applyFollowUpPlaceholder(cv);
    // Opening a long chat builds it in slices; a message sent meanwhile goes
    // after the history, never in the middle of it.
    if (cv._histBuilding) { try { await cv._histBuilding; } catch {} }

    // Design-capability nudge — fires BEFORE the turn is even sent, on the
    // user's own typed text, so it's visible the moment they'd otherwise
    // just get a described-in-words answer instead of the visual they
    // asked for. Deliberately CONSERVATIVE (multi-word, unambiguous
    // phrases only — never a single word like "design" alone, which shows
    // up in plenty of requests that don't want a visual at all, e.g. "help
    // me design a database schema in SQL") — per explicit instruction,
    // this must never show up unnecessarily. The turn itself is NOT
    // blocked or delayed by this — it's an informational suggestion
    // alongside a send that already works fine either way (the model just
    // describes things in words instead of drawing them).
    if (!skipUserCell && !window.__kryexDesignEnabled?.() && taskText) {
      // Widened TWICE after real reports. First: "hey bro desing the login
      // page just simple presentation" — a typo'd verb ("desing") and a
      // noun outside the original short list ("login page"). Second: "can
      // u design a  simple register page bro" — matched neither, because
      // the regex allowed only a bare article directly before the noun,
      // with no room for an adjective ("simple") in between. Now tolerates
      // up to 2 filler words between the article and the noun. Still
      // deliberately conservative — anchored on a design-VERB + a visual-
      // shaped NOUN, never on either word alone (so "help me design a
      // database schema in SQL" still correctly does not fire — "schema"
      // isn't a visual-target noun, and neither "database" nor "schema"
      // nor "in" within the filler window changes that).
      const wantsVisual = /\b(?:design|desing|deisgn|desgin)\s+(?:(?:a|an|the|my|our|me(?:\s+a|\s+the)?)\s+)?(?:\w+\s+){0,2}(?:mockup|wireframe|layout|screen|ui|interface|page|pages|dashboard|form|homepage|landing\s*page|website|site|app|login|signup|register|registration|checkout|profile|account|cart|component|banner|poster|logo|presentation|slide|chart|diagram)\b/i.test(taskText)
        || /\b(show me a (mockup|wireframe|diagram)|draw (a|an|the) diagram|create a (mockup|wireframe|diagram)|architecture diagram|visual mockup|make (a|the) diagram)\b/i.test(taskText);
      if (wantsVisual) {
        window.__kryexShowCapabilityNudge?.('design',
          'Design & Diagrams is off, so this will be described in words instead of shown visually.',
          'Turn on', () => window.__kryexSetDesignEnabled?.(true));
      }
    }

    // What the human actually typed this turn — handed to the auto-titler as a
    // fallback so a brand-new conversation can be named from turn ONE. Stored
    // on the ConvState (never module scope) so concurrent sessions can't read
    // each other's prompt.
    cv.lastUserText = String(displayText || taskText || '').slice(0, 1200);
    // First-ever send for this conv: this is the moment it earns a sidebar
    // row — not before. The row is revealed with a typewriter animation
    // using the prompt itself as the title, and the "just created" flag
    // is set once so a later message in the same conv never re-fires it.
    if (!cv.sidebarCreated && !skipUserCell) {
      cv.sidebarCreated = true;
      const title = deriveSessionTitle(displayText);
      cv.title = title;
      window.__kryexAnimateNewSession?.(cv.convId, title, window.__kryexWorkspacePath || '');
      if (cv === A()) setHeaderTitle(cv);
      // Claim transition — this conv now has a real sidebar row and a
      // backend record, so from here on it's found the normal way (a
      // sidebar click, same as any other session). Stop tracking it as
      // "the" unclaimed new session so the NEXT "+ New session" click (or
      // app boot) mints/reuses a genuinely fresh one instead of trying to
      // reactivate a conversation that has since actually been sent.
      // Guarded to this conv's own id — never clear a DIFFERENT unclaimed
      // conv's tracking just because this one happened to claim itself.
      if (getUnclaimedSessionId() === cv.convId) setUnclaimedSessionId('');
    }
    // `display`, not `meta` — same list, but it keeps each image's data URL
    // so a just-sent screenshot still shows its thumbnail. `meta` is the
    // deliberately base64-free copy that goes to disk.
    dropRetryButtons(cv);   // any new turn makes an earlier Retry stale
    if (resume) appendRetryLine(cv);
    if (!skipUserCell) appendUserCell(cv, displayText, attachPayload?.display, Math.floor(Date.now() / 1000));
    const cell = appendAssistantCell(cv);
    carryTodo(cv, cell);   // an unfinished checklist moves into this reply (one per conversation)
    // Companion integration (companion.js): swaps this cell's static spark
    // glyph for a small live character that reacts to the turn's real
    // events (see handleEvent's hooks and finalizeTurn below). Deliberately
    // called HERE and not inside appendAssistantCell() itself — that
    // function is also used to reconstruct historical turns when a session
    // reopens, and the companion must only ever mount for a turn that is
    // actually in flight right now. Optional-chained and self-contained —
    // if companion.js hasn't loaded, this is a no-op and the plain spark
    // renders exactly as it always has.
    window.__kryexCompanion?.onCellCreated(cell);
    try { window.__kryexRating?.onTurnStart?.(cv); } catch { /* never block a send */ }
    // A fresh send is an explicit "show me this" — jump to the bottom and
    // re-arm follow, regardless of where the user had scrolled before
    // (only actually scrolls if `cv` happens to be the visible one).
    forceScrollToBottom(cv);
    cv.running = true;
    setStatus(cv, 'running');
    if (cv === A()) syncComposer();
    window.__kryexLightNotice?.onTurn(cv, displayText || taskText);
    startTimer(cell);
    beginWaitingForKryex(cell);
    cv.liveCell = cell;

    const onEvent = makeFrameParser((ev) => routeEvent(ev, cv, cell));
    // Lock this conv's OWN repo in on its first send (same lifecycle as
    // cv.modelId — see conv-store.js's own comment). Once locked, later
    // turns of THIS conversation keep using it even if the user points the
    // global workspace badge somewhere else afterward — a session sticks
    // to its own project, matching how the sidebar already groups it.
    // Explicit "Move to workspace" (sessions.js) is the only thing that
    // changes it after this point.
    if (!cv.repoRoot) cv.repoRoot = window.__kryexWorkspacePath || '';
    // Factored out so the doc-extraction confirmation retry (below) can
    // resend the EXACT same turn with only doc_extract_mode overridden,
    // instead of duplicating this whole payload a second time.
    const sendChat = (docExtractModeOverride) => window.__rpcStream('POST', '/code/chat', {
      task: taskText,
      repo_path: cv.repoRoot || window.__kryexWorkspacePath || '',
      conv_id: cv.convId,
      // Images travel as base64 (the model reads pixels, not paths) —
      // this is the pre-existing contract code_agent.py already consumes.
      images: attachPayload?.images || [],
      // Files and folders travel as PATHS only: the backend is local, it
      // opens them itself with its own size caps, so shipping their bytes
      // through the renderer would be pure waste. Snippets are the one
      // case with no on-disk origin, so those carry their text.
      attached_files:    attachPayload?.files    || [],
      attached_folders:  attachPayload?.folders  || [],
      attached_snippets: attachPayload?.snippets || [],
      // Composer "/" skill picker — PLAIN NAMES only, never content (see
      // attachments.js's buildPayload skills.push(a.name) comment and
      // code_agent.py's _build_skill_attachment_block for why: the
      // backend always re-resolves the real, current, enabled skill by
      // name server-side, the same lookup the agent's own load_skill
      // tool uses, rather than trusting anything the client claims a
      // skill contains).
      attached_skills:   attachPayload?.skills   || [],
      // "/create new skill" picker action — a pure flag, no client content
      // (see attachments.js's buildPayload createSkill comment). The
      // backend appends its own fixed, advisory skill-authoring guidance
      // when this is true; nothing here for a client to tamper with.
      create_skill: !!attachPayload?.createSkill,
      // Small, persistable description of the above — written to the
      // session log so the chips come back after a restart without
      // storing multi-MB base64 per turn.
      attachments_meta:  attachPayload?.meta     || [],
      context_messages: [],
      // Permission mode governs whether the backend gates each action.
      // The BACKEND enforces it per turn; sending it here is how it learns
      // the user's current choice. Read from window.__kryexPermMode(),
      // which now resolves off THIS conv (permissions.js), not a shared
      // global — 'manual' default only if the selector isn't up at all.
      permission_mode: window.__kryexPermMode?.() || 'manual',
      // Save Cost — pure efficiency knob, read from THIS conv the same
      // way permission_mode is (cost.js), 'false' default if the toggle
      // isn't up. See code_agent.py's _save_cost_prompt for what it does.
      save_cost: !!window.__kryexSaveCost?.(),
      // The interface language (i18n.js): the agent writes its replies in it (code untouched). en-US adds nothing
      // to the system prompt, so existing users' prompts stay byte-identical for caching.
      ui_language: window.__kryexI18n?.lang?.() || 'en-US',
      doc_extract_mode: docExtractModeOverride || window.__kryexDocExtractMode?.() || 'markitdown',
      // Design & Diagrams — pure efficiency/preference knob like save_cost,
      // read fresh from THIS conv the same way (design-capability.js).
      // 'true' default if the toggle isn't up. See code_agent.py's
      // _run_agent (design_enabled) for what turning it off actually does.
      design_enabled: window.__kryexDesignEnabled?.() ?? true,
      // Settings → Capabilities → Credit Kryex in commits and pull requests (see capabilities.js).
      credit_kryex: window.__kryexCreditKryex?.() ?? true,
      // Tool Loading — same real-time read-fresh-every-turn discipline.
      // 'always' default if the toggle isn't up — zero behavior change
      // for anyone who's never touched this setting. See code_agent.py's
      // _resolve_tool_loading_mode/_resolve_effective_tool_names.
      tool_loading_mode: window.__kryexToolLoadingMode?.() ?? 'always',
      // Default false — submit_plan always confirms, even in Bypass mode,
      // unless the user explicitly opted into the bypass-scoped escape
      // hatch. See code_agent.py's submit_plan dispatch branch.
      skip_plan_confirm_in_bypass: window.__kryexSkipPlanConfirmInBypass?.() ?? false,
      // Default false — even in Bypass mode, leaving the sandbox still
      // needs approval unless the user already named the exact path
      // themselves this turn, unless this bypass-scoped escape hatch is
      // explicitly on. See code_agent.py's _sbx_escape computation.
      full_autonomy_bypass: window.__kryexFullAutonomyBypass?.() ?? false,
      behavioral_rules_enabled: window.__kryexBehavioralRulesEnabled?.() ?? true,
      failed_attempts_enabled: window.__kryexFailedAttemptsEnabled?.() ?? true,
      stuck_loop_recovery_enabled: window.__kryexStuckLoopRecoveryEnabled?.() ?? true,
      // This conv's own chosen model — empty on a brand-new conv's first
      // turn (backend locks it server-side and reports back via
      // 'model_locked'); non-empty here means the user explicitly picked
      // a DIFFERENT model for this already-locked conversation, which the
      // backend honors as a deliberate re-lock rather than silently
      // ignoring in favor of whatever it locked to originally.
      model_id: cv.modelId || '',
      // The error card's Retry: carry on from where the failed reply stopped (code_agent.py trigger="retry").
      ...(resume ? { resume: true } : {}),
      // Effort picked for the model this turn actually runs on (the chip's effective model —
      // cv.modelId is empty until a brand-new conversation's first turn). '' = never picked.
      effort: window.__kryexEffortFor?.(cv.modelId || document.getElementById('model-chip')?.dataset.modelId || '', cv.convId || '') || '',
    }, onEvent,
      // RPC-level completion fallback — see finalizeTurn's comment for why
      // this can't be a no-op: some backend exits (quota_exceeded, unknown
      // LLM errors) never send an app-level "done" event.
      () => finalizeTurn(cell, false));
    try {
      const _rpcRes = await sendChat(docExtractModeOverride);
      // A rejected turn (missing task, the agentic-feature gate, any early
      // _json_err) is a plain non-streaming HTTP response, not a network
      // failure — bridge.js's 'response' frame RESOLVES rather than
      // rejects regardless of status code, so the catch below never sees
      // it. Confirmed live: before this check, a 403 from the gate left
      // the assistant cell stuck on "running" forever with zero feedback,
      // because nothing ever inspected the resolved status.
      if (_rpcRes && _rpcRes.status >= 400) {
        const _code = _rpcRes.body && _rpcRes.body.code;
        if (_code === 'not_signed_in' || _code === 'license_expired' || _code === 'session_ended' || _code === 'signed_out') {
          addSignInBanner(cell, _code === 'not_signed_in' ? '' : (_rpcRes.body && _rpcRes.body.error) || '');
          finalizeTurn(cell, true);
        } else if (_rpcRes.status === 428 && _code === 'doc_extract_failed') {
          // "Skip these files and continue" — only real option today (see
          // doc_extract.py's docstring: no provider accepts a raw DOCX/
          // XLSX/PPTX, and native PDF-to-model isn't wired up yet either).
          // Finalizes THIS (empty) turn, then a fresh runTurn re-entry
          // re-sends the exact same task/attachments as a genuinely new
          // turn (new assistant cell, real running state, real timer) —
          // skipUserCell just means it doesn't duplicate the user's
          // message bubble, which is already on screen from this attempt.
          addDocExtractConfirmCard(cell, _rpcRes.body?.files || [], () => {
            runTurn(cv, taskText, displayText, attachPayload,
                   { skipUserCell: true, docExtractModeOverride: 'markitdown_skip_failed' });
          });
          finalizeTurn(cell, true);
        } else {
          addBanner(cell, (window.__kryexFriendlyError || ((x) => x))((_rpcRes.body && _rpcRes.body.error) || `Request failed (${_rpcRes.status})`, 'the model provider'), 'danger');
          finalizeTurn(cell, true);
        }
      }
    } catch (e) {
      addBanner(cell, window.__kryexIsNetworkError?.(e.message) ? window.__kryexFriendlyError(e.message, 'the model provider') : `Stream failed: ${e.message}`, 'danger');
      finalizeTurn(cell, true);
    }
  }

  function sendTask() {
    // If dictation's word-by-word reveal is still mid-animation, flush it
    // to the real, complete text first — the box must never send a
    // half-typed sentence just because the cosmetic reveal hadn't caught
    // up yet.
    window.__kryexFinalizeVoiceReveal?.();
    const text = textarea.value.trim();
    const cv = A();
    // Attachments alone are a legitimate prompt ("here, look at this") — the
    // backend already substitutes a describe-this instruction when a turn
    // arrives with content but no typed text, so an empty box plus a chip
    // must not be silently swallowed the way an entirely empty send is.
    const attach = window.__kryexAttachments?.payload?.(cv) || null;
    // Real, reported bug: a message with ONLY a "/" skill attached (no
    // image/file/folder/snippet, the exact case the picker exists for)
    // evaluated hasAttachments as false — skills.length was never in this
    // check — so `attach` (which genuinely held the real skill data) got
    // thrown away and replaced with null a few lines down, both here and
    // in the queued-send branch below. That's why it vanished from the
    // sent bubble AND never reached the backend to be saved at all — not
    // a rendering bug, the attachment itself was discarded before the
    // request was even built.
    const hasAttachments = !!(attach && (attach.images.length || attach.files.length ||
                                         attach.folders.length || attach.snippets.length ||
                                         attach.skills.length || attach.createSkill));
    // A staged quote counts as content on its own, the same way an
    // attachment does — "look at this bit" is a real prompt.
    const hasQuotes = !!window.__kryexHasQuotes?.();
    if (!text && !hasAttachments && !hasQuotes) return;

    // Taken only AFTER the send is committed to (the guard above has already
    // returned for an empty send) — __kryexTakeQuotes CLEARS as it reads, so
    // calling it earlier would silently drop the user's staged quotes on a
    // send that never happened.
    const quoted = window.__kryexTakeQuotes?.() || '';
    // Quote rides in the DISPLAYED text too, not just the model's copy: a
    // transcript where the reply is visible but the passage it answers isn't
    // is unreadable a week later.
    const full = quoted + text;

    window.__kryexStopDictation?.();   // the mic goes off with the send, before the box is cleared
    textarea.value = '';
    textarea.style.height = 'auto';
    updateStructureHint();   // the box is empty now — clear any leftover "Detected: …" strip
    cv.draftText = '';
    // Immediate, not debounced (_flushDraftLS, not persistDraftLS) — same
    // reasoning as attachments.js's own clearFor fix: a real send is a
    // definitive, known-complete state change, not "still typing", so
    // there's no benefit to debouncing it and real risk in doing so — the
    // old, debounced version left a 400ms window where closing the app
    // right after sending kept the JUST-SENT prompt sitting in
    // localStorage as if it were still an unsent draft, so reopening
    // showed already-sent text back in the composer.
    _flushDraftLS(cv.convId, '');
    // Whatever was suggested (accepted via Tab, ignored, or overwritten by
    // something else entirely typed instead) is now stale either way — a
    // real send always consumes it.
    cv.followUp = '';
    textarea.placeholder = DEFAULT_PLACEHOLDER;
    // Cleared the moment they're captured — the tray must never keep showing
    // chips that have already been sent, and a queued turn keeps its OWN
    // captured copy rather than re-reading a tray the user has since edited.
    window.__kryexAttachments?.clear?.(cv);

    if (cv.running) {
      cv.messageQueue.push({ task: full, displayText: full, attach: hasAttachments ? attach : null });
      renderQueueIndicator();
      return;
    }
    runTurn(cv, full, full, hasAttachments ? attach : null);
  }

  async function stopTask() {
    const cv = A();
    // Real, reported incident: with no feedback between the click and the
    // turn actually ending, users clicked the stop button several times in
    // a row, assuming the first click hadn't registered. `cv.stopping`
    // makes a second click here a genuine no-op (the button is also
    // disabled the instant the first click sets it — see syncComposer) —
    // one click is enough, and clicking again changes nothing rather than
    // firing a redundant request or looking broken.
    if (!cv.running || !cv.sessionId || cv.stopping) return;
    cv.stopping = true;
    if (cv.liveCell) beginStoppingState(cv.liveCell);
    if (cv === A()) syncComposer();
    try {
      await window.__rpc('POST', '/code/stop', { session_id: cv.sessionId });
      log('stop requested');
    } catch (e) {
      warn(`stop failed — ${e.message}`);
      // The request itself never reached the backend (session already
      // gone, network hiccup, …) — nothing is actually stopping, so this
      // must not leave the button stuck disabled on a state that will
      // never resolve. finalizeTurn is the only other place that clears
      // cv.stopping, and it will never fire if the turn is still genuinely
      // running — so this catch branch has to undo the state itself.
      cv.stopping = false;
      if (cv.liveCell) setPhraseFaded(cv.liveCell, 'Stop failed — try again');
      if (cv === A()) syncComposer();
    }
  }

  // Shown only for the ONE real gap: opening a session for the first time
  // this app run, while its transcript is actually being fetched (see
  // activate() below). Chat-shaped, not the dashboard's tile shape — a
  // real transcript is what's arriving, not a fresh empty conversation.
  const HIST_SKEL_HTML = `
    <div class="hist-skel" aria-hidden="true">
      <div class="hist-skel-user"></div>
      <div class="hist-skel-assistant">
        <div class="hist-skel-line" style="width:82%"></div>
        <div class="hist-skel-line" style="width:58%"></div>
      </div>
      <div class="hist-skel-user" style="width:min(220px,45%)"></div>
      <div class="hist-skel-assistant">
        <div class="hist-skel-line" style="width:70%"></div>
        <div class="hist-skel-line" style="width:90%"></div>
        <div class="hist-skel-line" style="width:40%"></div>
      </div>
    </div>`;

  /* ── Activating a conversation — the only place that touches #stream's
     child. Swapping in a detached `.stream-inner` is how a backgrounded
     conversation's DOM survives untouched across any number of switches:
     it's never rebuilt, never replayed, just reattached. ── */
  let activateSeq = 0;
  function evictIfNeeded() {
    const CAP = 12;
    if (Store.all().length <= CAP) return;
    const ev = Store.evictable().sort((a, b) => a.lastTouched - b.lastTouched);
    if (ev.length) Store.drop(ev[0].convId);
  }

  async function activate(convId) {
    const cv = Store.get(convId);
    if (!cv) return;
    const prev = Store.active();
    if (prev === cv) {
      // Already the active conv — skip the full re-render below, but still
      // tell every kryex:conv-activated listener (terminal.js, browser.js,
      // panels.js, ...): each already no-ops safely when nothing actually
      // changed on its own end (e.g. terminal.js's own `nextId ===
      // currentConvId` check). Skipping this dispatch entirely is what
      // silently starved terminal.js of ever learning the app's very-first,
      // already-active-on-boot conversation's id — its currentConvId
      // stayed null (its initial value) for that whole session, which
      // silently failed every `convId !== currentConvId` guard downstream
      // (a real id is never equal to null) and blocked the agent's
      // read-only terminal mirror for the entire first session — until a
      // GENUINELY different conversation was activated for the first time.
      window.dispatchEvent(new CustomEvent('kryex:conv-activated', { detail: { convId } }));
      return;
    }
    prev.scrollTop = streamEl.scrollTop;
    Store.setActive(convId);
    streamEl.replaceChildren(cv.inner);
    // The dashboard's hanging companion (companion.js) is a single fixed-
    // position element OUTSIDE cv.inner (so tab/filter repaints inside the
    // dashboard never touch it) — which means switching conversations here
    // doesn't automatically hide/show it the way the rest of cv.inner's
    // content does via replaceChildren above. Show it only when the conv
    // we just switched TO is already sitting on its empty-state dashboard;
    // otherwise hide it. A brand-new unclaimed conv has no .empty-state yet
    // at this exact point — the unmount below is a harmless no-op for that
    // case, and showEmptyState()'s own call into
    // window.__kryexRenderHomeDashboard (a few lines down) is what mounts
    // it for the first time.
    if (cv.inner.querySelector('.empty-state.home-dash-mode')) window.__kryexCompanion?.mountDashboard();
    else window.__kryexCompanion?.unmountDashboard();
    // Long prompt bubbles built while this conv was detached measured 0
    // width for the clamp/"See more" logic — re-run it now that they're
    // actually in a laid-out document.
    if (window.__kryexClampBubbles) window.__kryexClampBubbles(cv.inner.querySelectorAll('.bubble'));
    else cv.inner.querySelectorAll('.bubble').forEach((b) => window.__kryexClampBubble?.(b));
    syncComposer();
    // Restore THIS conv's own unsent draft — never leaves the PREVIOUS
    // conv's half-typed text sitting in the box. Dispatching 'input' (not
    // just setting .value) reuses the existing autosize handler and the
    // draft-save listener below, both idempotent for the same text.
    textarea.value = cv.draftText || '';
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    applyFollowUpPlaceholder(cv);   // this conv's own suggestion (if any) — never a leftover one from whichever conv was active before
    // The companion is one shared, single-instance resource (by design —
    // never more than one live rAF loop at a time) — but every
    // conversation still needs its OWN last turn to correctly show it
    // when you're actually looking at that conversation, not just the
    // one that happened to mount it last. Without this, switching between
    // two already-loaded conversations left the companion wherever it was
    // last placed — sometimes present, sometimes not, entirely dependent
    // on which conv most recently triggered a mount. This re-derives it
    // fresh on every switch instead.
    window.__kryexCompanion?.onConvActivated(cv);
    // Staged quotes are per-conv for the same reason the draft above is —
    // swap in THIS conversation's, so a quote picked in another session
    // never shows up (or worse, gets sent) here.
    window.__kryexRenderQuoteTray?.();
    // Same rule for the side chat: it's bound to its parent session, so
    // switching sessions swaps in that session's own thread rather than
    // leaving another conversation's side chat on screen.
    window.__kryexSideChatSyncConv?.();
    renderQueueIndicator();
    renderCtxBar();
    setHeaderTitle(cv);
    clearSeenStatus(cv);
    window.__kryexSetActiveSession?.(convId);
    // Model chip + permission-mode chip must reflect THIS conv, not
    // whichever was last picked anywhere in the app — see conv-store.js's
    // cv.modelId / cv.permissionMode and permissions.js's per-conv rewrite.
    window.__kryexSyncModelChipForConv?.(cv);
    window.__kryexSyncModeChip?.();
    if (cv.pendingQuotaStrip) {
      const q = cv.pendingQuotaStrip;
      cv.pendingQuotaStrip = null;
      showQuotaStrip(q.message !== undefined && q.modelId !== undefined ? { message: q.message, model_id: q.modelId } : q);
    }
    if (cv.pendingLimitSheet) {
      const p = cv.pendingLimitSheet;
      cv.pendingLimitSheet = null;
      setTimeout(() => { if (A() === cv) openLimitSheet(cv, p.cell, p.ev); }, 120);
    }

    const myTok = ++activateSeq;
    if (!cv.hydrated && cv.running) {
      // A turn is streaming in a conversation whose history was never loaded
      // (e.g. a queued / held-call turn started while it was in the
      // background). Loading now would wipe the live reply off screen; load
      // it once the turn is over instead (scroll-preserving, see
      // scheduleDiskRefresh).
      cv.hydrated = true;
      cv._diskRefreshPending = true;
    } else if (cv._diskRefreshPending && cv.hydrated && cv.claimed && !cv.running) {
      // Marked stale while it was in the background (an automatic update was
      // saved to it): refresh it now that it's on screen.
      setTimeout(() => scheduleDiskRefresh(cv, 'activated'), 0);
    }
    if (!cv.hydrated) {
      cv.hydrated = true;   // set before the await — prevents a double-hydrate on fast back-to-back switches
      cv._diskRefreshPending = false;
      if (cv.claimed) {
        // Real transcript is genuinely in flight (/code/sessions/load) —
        // cv.inner is a freshly-created, empty .stream-inner at this point
        // (nothing rendered into it yet), so without this the pane just
        // sits blank for however long the fetch takes. Cleared automatically
        // the instant renderHistoricalConv runs (its own first line is
        // cv.inner.innerHTML = ''); the catch below covers the one path
        // that DOESN'T reach that line — the fetch itself failing.
        cv.inner.innerHTML = HIST_SKEL_HTML;
        try {
          const { body } = await window.__rpc('POST', '/code/sessions/load', { conv_id: cv.convId });
          if (myTok !== activateSeq) { /* user switched again mid-load — still safe to write, it only touches cv.inner */ }
          await renderHistoricalConv(cv, body);
          log(`loaded historical session ${convId}`);
          // Reopened with an empty composer and nothing running: offer the
          // suggestion for its latest reply (the backend answers from what it
          // saved for that reply, and only generates when it has none).
          if (!cv.running && !cv.followUp && !(cv.draftText || '').trim() && (A() !== cv || !textarea.value)) {
            requestNextPrompt(cv, 'reload');
          }
        } catch (err) {
          cv.hydrated = false;
          warn(`session load failed — ${err.message}`);
          // Otherwise the skeleton above is left shimmering forever — this
          // is the only failure path that never reaches renderHistoricalConv
          // (and so never reaches its own innerHTML='' reset).
          cv.inner.innerHTML = `<div class="empty-state"><p>Couldn't load this conversation — ${escapeHtml(err?.message || 'unknown error')}. Try selecting it again.</p></div>`;
          // Same real gap toast.js exists to close — this used to be
          // silent unless you happened to already be looking at exactly
          // this conversation's pane; the toast makes it visible regardless.
          window.__kryexToast?.(`Couldn't load "${cv.title || 'this session'}" — ${err?.message || 'unknown error'}.`, { level: 'warn' });
        }
      }
    }

    // Anything with nothing rendered in it yet gets the empty state (the home
    // dashboard). Deliberately NOT gated on cv.hydrated: newSession() creates
    // convs with hydrated:true (a brand-new conv has no server history to
    // fetch), so hanging this off the !hydrated branch above meant clicking
    // "New session" rendered a completely BLANK pane — the dashboard only
    // ever appeared via the app-boot call further down. Checking the real DOM
    // instead is also self-correcting for a conv that's been evicted and
    // re-activated. Excludes claimed convs so we never flash the dashboard
    // over a historical session that's mid-load above.
    if (!cv.claimed && cv.inner.children.length === 0) showEmptyState(cv);

    if (Store.active() === cv) {
      if (cv.stickToBottom) jumpToBottom();
      else streamEl.scrollTop = cv.scrollTop || streamEl.scrollHeight;
      updateJumpBottomBtn();
    }
    evictIfNeeded();
    window.dispatchEvent(new CustomEvent('kryex:conv-activated', { detail: { convId } }));
  }

  /* ── Draft persistence — keeps a conv's unsent text on cv.draftText (so
     switching sessions never carries it over) AND mirrors it to
     localStorage keyed by convId (so it survives closing the whole app,
     not just switching tabs). Debounced per-conv so fast typing doesn't
     hammer localStorage on every keystroke.
     Real, reported gap: the debounce itself created a real loss window —
     type, then close the app within 400ms (very plausible: finish typing,
     immediately click the window's X), and the pending timer never fires
     at all, silently dropping the draft. See the visibilitychange/pagehide
     listener further down (shared with attachments.js's own identical
     gap) for the fix: it force-flushes every pending timer the INSTANT
     the app is backgrounded/closing, not up to 400ms later. ── */
  const DRAFT_LS_PREFIX = 'kryexDraft:';
  const _draftSaveTimers = new Map();   // convId -> setTimeout handle
  function _flushDraftLS(convId, text) {
    // The pending debounced save is CANCELLED, not just forgotten. Reported bug: a sent prompt (dictated, or typed
    // and sent within 400ms) came back in the composer after switching sessions -- the old save still fired after the
    // send cleared the draft and wrote the sent text back as if it were unsent.
    clearTimeout(_draftSaveTimers.get(convId));
    _draftSaveTimers.delete(convId);
    try {
      if (text) localStorage.setItem(DRAFT_LS_PREFIX + convId, text);
      else localStorage.removeItem(DRAFT_LS_PREFIX + convId);
    } catch {}
  }
  function persistDraftLS(convId, text) {
    clearTimeout(_draftSaveTimers.get(convId));
    _draftSaveTimers.set(convId, setTimeout(() => _flushDraftLS(convId, text), 400));
  }
  textarea.addEventListener('input', () => {
    const cv = A();
    cv.draftText = textarea.value;
    persistDraftLS(cv.convId, cv.draftText);
  });
  // Force-flushes every conv's pending debounced draft save RIGHT NOW,
  // bypassing the 400ms delay — called from the shared visibilitychange/
  // pagehide handler below (and available for attachments.js's identical
  // handler to call too, same reason __kryexFlushPendingAttachments is
  // exposed the other way). Only conv objects with a genuinely pending
  // timer are touched; nothing here re-writes a draft that already
  // settled to disk moments ago.
  window.__kryexFlushPendingDrafts = () => {
    for (const [convId, timer] of _draftSaveTimers) {
      clearTimeout(timer);
      const cv = Store.get(convId);
      _flushDraftLS(convId, cv ? cv.draftText : null);
    }
  };
  // Shared safety net for BOTH draft text and pending attachments — the
  // same debounce-vs-instant-close race applies to each (see their own
  // comments). `visibilitychange` fires reliably the moment the window is
  // hidden/closing in Electron (unlike `beforeunload`, which Chromium can
  // skip on a fast native window close); `pagehide` is a second, cheap
  // safety net for the rare case visibilitychange doesn't fire first.
  // Idempotent by construction (each flush fn clears its own timers), so
  // firing from both events harmlessly races at worst, never double-writes
  // anything wrong.
  function _flushAllPendingComposerState() {
    window.__kryexFlushPendingDrafts?.();
    window.__kryexFlushPendingAttachments?.();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) _flushAllPendingComposerState();
  });
  window.addEventListener('pagehide', _flushAllPendingComposerState);

  /* ── Voice dictation ───────────────────────────────────────────────────
     NOT Chromium's Web Speech API — confirmed dead end. Electron ships
     plain open-source Chromium, which has the SpeechRecognition API
     *shape* but not the Google API key its cloud backend requires, so
     every request fails with a 'network' error regardless of connectivity
     (confirmed live: app log showed exactly this, repeatedly). Windows'
     own local SAPI engine was tried as a fully-offline alternative next —
     also confirmed live, after proper mic calibration, to have a high
     enough word-error-rate ("the quick brown fox..." came back as "that
     quick broad forks Jones order easy call") to be unusable.

     Two backends live here (voice_stt.py has the full story on both):
     Groq via kryex-cloud is ACTIVE — Groq's own speech-to-text is batch-
     only (no realtime streaming API exists there), so this records short
     rolling audio segments and sends each one off for transcription,
     rather than holding one long-lived stream open. ElevenLabs realtime is
     DORMANT but left fully in place below (not deleted) — it worked, but
     its free tier ran out of quota in minutes of real testing; the code
     comes back once/if Kryex's higher-tier credits come through.

     Mic permission flow is the same for both: first click triggers
     getUserMedia, which main.js's session.setPermissionRequestHandler
     already grants for 'media' (Electron denies everything by default
     with no handler at all), and which macOS additionally gates on
     NSMicrophoneUsageDescription in Info.plist
     (build/mac/build-release.js) — already added. */
  const ACTIVE_VOICE_PROVIDER = 'groq';   // 'groq' | 'elevenlabs'

  const micBtn = $('#mic-btn');
  if (micBtn && navigator.mediaDevices?.getUserMedia && window.__rpc) {
    micBtn.style.display = '';
    let isListening = false;
    let dictConvId = '';   // the conversation dictation started in
    // Whatever was already in the box (typed, or left over from a draft)
    // when dictation started — captured once per listening session and
    // never itself overwritten. Shared by both backends below.
    let baseText = '';

    function setListeningUi(on) {
      isListening = on;
      dictConvId = on ? (A()?.convId || '') : '';
      micBtn.classList.toggle('listening', on);
      micBtn.title = on ? 'Listening… click to stop' : 'Dictate — click to start, click again to stop';
    }

    /* ═══ Groq via kryex-cloud (ACTIVE) ═══════════════════════════════
       No realtime API on Groq's side, so no WS/SSE here at all — each
       detected utterance is its own one-shot transcription request.

       Click-to-toggle stays the interaction model (as asked) — segmentation
       within that open listening window is voice-activity-detected, not a
       fixed timer. The first version recorded a fixed 2.5s clip regardless
       of whether anyone was actually talking, which caused two real,
       confirmed problems at once: (1) Whisper hallucinates plausible-
       sounding text on silence/background noise (a TV running in the
       background produced fabricated sentences, including a well-
       documented Whisper "subtitle credit" phantom phrase — see
       voice_gateway.py's server-side confidence filter, the other half of
       this fix), and (2) a fixed 2.5s cadence sends ~24 requests/minute
       regardless of speech, which blew straight through Groq's free-tier
       20 RPM limit in under a minute (confirmed live from the app log's
       own quota_exceeded message, which named the real limit — NOT the
       "8 hours/day" figure assumed earlier; that's a different kind of
       budget Groq also has, this is a request-RATE ceiling).

       Recording now only happens while real speech is present, ends on a
       short pause, so silence produces zero requests — directly fixing
       both: nothing to hallucinate on, and request rate now tracks actual
       talking instead of wall-clock time.

       Known, honest limitation (confirmed live, not theoretical): this is
       energy-based VAD (RMS over a short window, calibrated against this
       session's own ambient noise floor), not a trained neural VAD like
       Silero. Neither flavor can tell "the user's own voice" apart from
       any OTHER speech-like sound in the room (a TV, music, another
       conversation) — that's speaker identification, a different and
       much harder problem energy or neural VAD alone doesn't solve.
       Continuous competing audio with no real pause can ride the
       GROQ_MAX_UTTERANCE_MS cap below before ever cutting, which both
       delays transcription and can get genuinely transcribed (not
       hallucinated — Groq is accurately hearing whatever's actually
       there). If that turns out to matter in practice, the fix is a
       different interaction model (e.g. push-to-talk), not a VAD tuning
       change — flagging it here rather than silently living with it. */
    const GROQ_VAD_POLL_MS = 50;          // how often we sample mic energy
    const GROQ_CALIBRATION_MS = 350;      // brief silence assumed at listen-start, to measure THIS room's noise floor
    // Widened from 0.012 — explicit instruction: zero tolerance for
    // hallucination beats catching every quiet word. More headroom above
    // the room's own noise floor means fewer transient blips mistaken for
    // speech in the first place.
    const GROQ_SPEECH_MARGIN = 0.02;
    // Hangover split the difference after the 400ms tuning (for speed)
    // directly caused hitting the RPM wall again in under 30s, confirmed
    // live — 400ms cut utterances far more often than 700ms did. 550ms
    // isn't as snappy as 400ms, but doesn't reliably blow the rate limit.
    const GROQ_HANGOVER_MS = 550;
    const GROQ_MAX_UTTERANCE_MS = 15000;  // hard cap — a long monologue still gets cut into pieces, not one giant wait
    // Onset debounce: require speech-level energy to be SUSTAINED for this
    // long before actually starting to record, not just the first instant
    // it crosses the threshold. A click, a breath, or a brief noise spike
    // crosses the threshold for one or two 50ms ticks and then drops back
    // — this is exactly the kind of blip that used to start a recording,
    // get sent to Groq, and come back as a hallucinated filler phrase.
    // Requiring 180ms of CONTINUOUS energy before committing filters most
    // of those out before a single byte is ever recorded or sent — zero
    // cost when it's a false alarm (nothing was recorded, nothing sent),
    // and imperceptible when it's real speech (180ms is well under the
    // time it takes to notice you're being heard).
    const GROQ_ONSET_MS = 180;
    // Hard floor on an utterance actually worth sending — a clip shorter
    // than this is overwhelmingly a VAD false start that slipped past
    // onset debounce, not a genuine word. Client-side, so nothing this
    // short even makes the round trip to the server's own filter.
    const GROQ_MIN_UTTERANCE_MS = 450;
    // Hard backstop against ever hitting Groq's 20 RPM free-tier limit
    // again, independent of how chatty the VAD segmentation gets: queues
    // (delays, never drops) a call if 18 have already gone out in the
    // trailing 60s, rather than firing a 19th/20th and risking the error.
    let groqStream = null;
    let groqAudioCtx = null;
    let groqAnalyser = null;
    let groqVadTimer = null;
    let groqNoiseFloor = 0;
    let groqCalibrating = false;
    let groqCalibrationStartedAt = 0;
    let groqCalibrationSum = 0;
    let groqCalibrationCount = 0;
    let groqSpeaking = false;
    let groqLastVoiceAt = 0;
    let groqUtteranceStartedAt = 0;
    let groqOnsetStartedAt = 0;   // when energy first crossed threshold THIS time — null-ish (0) means not currently in an onset window
    let groqCurrentRecorder = null;
    const groqCallTimestamps = [];   // rolling log of actual Groq call times, for the rate limiter
    // REAL BUG, caught live: stopping a session doesn't cancel its last
    // utterance's in-flight Groq call (by design — it's still worth
    // transcribing). If a NEW session was started before that old call
    // resolved, its callback used to mutate the SAME shared groqText/
    // groqPendingText the new session was already writing to — and since
    // groqSeqCounter resets to 0 on every startGroq(), an old session's
    // "segment 3" could collide with a new session's own "segment 3".
    // Confirmed exactly this way: stop, edit the box, start again, and the
    // old session's late reply reappeared mixed into the new text. Every
    // session now gets a unique id; appendGroqText (the one place that
    // actually mutates groqText) checks it against whichever session is
    // CURRENTLY active and silently drops anything from a session that's
    // already over, rather than merging it in.
    let groqSessionId = 0;
    let groqText = '';
    // Utterances transcribe CONCURRENTLY with recording the next one (each
    // startUtteranceRecording's onstop fires-and-forgets its transcription
    // call rather than awaiting it) — no more leaving the mic not recording
    // at all for the ~1.5-2s a Groq call takes, confirmed live in an
    // earlier version: real log timestamps showed ~6s between consecutive
    // calls against a 4s segment window, meaning ~2s of every cycle was
    // dead air, not just latency but LOST speech. Concurrent requests can
    // resolve out of order over a real
    // network, so text is assembled by segment sequence number, not by
    // arrival order — nextSeq/pendingText below.
    let groqSeqCounter = 0;
    let groqNextSeqToAppend = 0;
    const groqPendingText = new Map();   // seq -> text, for segments that finished before their turn
    // What's actually shown right now — lags groqText by whatever's still
    // queued in groqRevealQueue. groqText itself stays the real, complete,
    // immediately-correct value throughout (never rate-limited), so
    // anything that reads it for a real action gets the truth instantly;
    // only the ON-SCREEN reveal is paced, purely cosmetic.
    let groqDisplayed = '';
    let groqRevealQueue = [];   // words still waiting to be typed in
    let groqRevealTimer = null;
    const GROQ_REVEAL_MS = 45;   // per word — fast enough to never read as lag, slow enough to see it "type"

    async function blobToBase64(blob) {
      const buf = new Uint8Array(await blob.arrayBuffer());
      let binary = '';
      for (let i = 0; i < buf.length; i++) binary += String.fromCharCode(buf[i]);
      return btoa(binary);
    }

    function paintGroqComposer(shown) {
      const sep = baseText && !/\s$/.test(baseText) ? ' ' : '';
      textarea.value = baseText + sep + shown;
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    }

    function stepGroqReveal() {
      if (!groqRevealQueue.length) { groqRevealTimer = null; return; }
      const word = groqRevealQueue.shift();
      groqDisplayed += (groqDisplayed && !/\s$/.test(groqDisplayed) ? ' ' : '') + word;
      paintGroqComposer(groqDisplayed);
      groqRevealTimer = setTimeout(stepGroqReveal, GROQ_REVEAL_MS);
    }

    function queueGroqReveal(text) {
      if (!text) return;
      groqRevealQueue.push(...text.split(/\s+/).filter(Boolean));
      if (!groqRevealTimer) stepGroqReveal();   // first word of a fresh queue starts typing immediately, no delay
    }

    // Skips the word-by-word animation and snaps straight to the real,
    // complete text — called wherever something needs the authoritative
    // value RIGHT NOW (stopping, sending) rather than mid-reveal.
    function finalizeGroqReveal() {
      // REAL BUG, caught live: this used to repaint the textarea
      // unconditionally from baseText/groqText — stale closure state left
      // over from the LAST dictation session, with no expiry. Since
      // sendTask() calls this on every send regardless of whether
      // dictation was ever used THIS turn, it silently overwrote freshly
      // typed/pasted text with old leftover dictation on every subsequent
      // send, forever, after dictating even once. If nothing is actually
      // mid-reveal right now, this must do NOTHING — never touch
      // textarea.value just because this function got called.
      if (!groqRevealTimer && groqRevealQueue.length === 0) return;
      clearTimeout(groqRevealTimer);
      groqRevealTimer = null;
      groqRevealQueue = [];
      groqDisplayed = groqText;
      paintGroqComposer(groqDisplayed);
    }
    // Exposed so sendTask() (defined elsewhere in this file, outside this
    // block's own closure) can force-flush the real text before reading
    // the composer — same window.__kryexX cross-section hook convention
    // already used throughout this file, rather than threading a shared
    // variable through two unrelated scopes.
    window.__kryexFinalizeVoiceReveal = finalizeGroqReveal;

    function groqErrorToast(code) {
      const MESSAGES = {
        not_signed_in: 'Voice dictation needs you signed in to Kryex Cloud.',
        quota_exceeded: "Voice dictation hit today's free quota — try again later.",
        voice_not_configured: "Voice dictation isn't set up on the server yet — contact support.",
        gateway_unreachable: "Couldn't reach Kryex Cloud — check your internet connection.",
      };
      window.__kryexToast?.(MESSAGES[code] || 'Voice dictation hit an error and stopped — please try again.', { level: 'warn' });
    }

    // Appends text for `seq` in-order: if an earlier segment hasn't
    // finished yet, this one waits in groqPendingText rather than jumping
    // the queue — otherwise a slow segment 1 finishing after a fast
    // segment 2 would scramble word order in the composer.
    //
    // `sessionId` is whichever session was active when THIS segment
    // started recording — if that session is no longer the current one
    // (the user stopped and started a new one before this reply landed),
    // drop it silently. It belongs to a conversation turn that's already
    // over; merging it into the new session's text is exactly the bug
    // this guard exists to stop.
    function appendGroqText(sessionId, seq, text) {
      if (sessionId !== groqSessionId) return;
      if (text) groqPendingText.set(seq, text);
      else groqPendingText.set(seq, '');   // empty segment still occupies its slot in the sequence
      while (groqPendingText.has(groqNextSeqToAppend)) {
        const t = groqPendingText.get(groqNextSeqToAppend);
        groqPendingText.delete(groqNextSeqToAppend);
        groqNextSeqToAppend++;
        if (!t) continue;
        const sep = groqText && !/\s$/.test(groqText) ? ' ' : '';
        groqText += sep + t;
        queueGroqReveal(t);
      }
    }

    const GROQ_RPM_SAFE_LIMIT = 18;   // Groq's actual free-tier cap is 20 — real margin, not cutting it exact
    const GROQ_RPM_WINDOW_MS = 60000;

    // Queues (delays), never drops, a call once 18 have already gone out
    // in the trailing 60s — so a burst of fast talking slows the next
    // transcription down slightly rather than ever risking the
    // quota_exceeded error again. Nothing recorded is ever lost to this,
    // only delayed.
    async function waitForGroqRateSlot() {
      for (;;) {
        const now = performance.now();
        while (groqCallTimestamps.length && now - groqCallTimestamps[0] > GROQ_RPM_WINDOW_MS) groqCallTimestamps.shift();
        if (groqCallTimestamps.length < GROQ_RPM_SAFE_LIMIT) return;
        const waitMs = GROQ_RPM_WINDOW_MS - (now - groqCallTimestamps[0]) + 50;
        await new Promise((r) => setTimeout(r, Math.max(50, waitMs)));
      }
    }

    function transcribeGroqSegment(sessionId, seq, blob) {
      if (blob.size < 1000) { appendGroqText(sessionId, seq, ''); return; }   // near-silent segment — not worth a round trip
      (async () => {
        await waitForGroqRateSlot();
        groqCallTimestamps.push(performance.now());
        let resp;
        try {
          resp = await window.__rpc('POST', '/code/voice/transcribe_groq', {
            audio_b64: await blobToBase64(blob), mime: blob.type || 'audio/webm',
          });
        } catch (e) {
          warn(`voice dictation (groq) transcribe failed — ${e.message}`);
          appendGroqText(sessionId, seq, '');
          return;
        }
        if (resp.status >= 400) {
          warn(`voice dictation (groq) error — ${resp.body?.code}: ${resp.body?.error || ''}`);
          // Only the session that's still actually running should react to
          // an error by surfacing a toast and stopping itself — a late
          // reply for an already-ended session has nothing left to stop.
          if (sessionId === groqSessionId) { groqErrorToast(resp.body?.code); stopGroq(); }
          appendGroqText(sessionId, seq, '');
          return;
        }
        appendGroqText(sessionId, seq, resp.body?.text || '');
      })();
    }

    // One real-decodable-file-per-MediaRecorder, same reasoning as before:
    // a timeslice chunk is a headerless continuation fragment for most
    // codecs, only a recorder's first chunk is independently decodable, so
    // each utterance gets its OWN recorder rather than one sliced stream.
    function startUtteranceRecording() {
      const chunks = [];
      let rec;
      try { rec = new MediaRecorder(groqStream, { mimeType: 'audio/webm;codecs=opus' }); }
      catch { rec = new MediaRecorder(groqStream); }
      const seq = groqSeqCounter++;
      const sessionId = groqSessionId;   // captured now — this segment belongs to THIS session even if a different one is active by the time it resolves
      const startedAt = performance.now();
      rec.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
      rec.onstop = () => {
        // Below the floor for a genuine utterance (see GROQ_MIN_UTTERANCE_MS's
        // own comment) — never even reaches the network, let alone Groq.
        // Still has to occupy its sequence slot so later segments aren't
        // stuck waiting behind a gap that'll never fill.
        if (performance.now() - startedAt < GROQ_MIN_UTTERANCE_MS) {
          appendGroqText(sessionId, seq, '');
          return;
        }
        transcribeGroqSegment(sessionId, seq, new Blob(chunks, { type: rec.mimeType || 'audio/webm' }));
      };
      groqCurrentRecorder = rec;
      groqUtteranceStartedAt = startedAt;
      rec.start();
    }

    function stopUtteranceRecording() {
      try { groqCurrentRecorder?.stop(); } catch {}
      groqCurrentRecorder = null;
    }

    function computeMicRms() {
      const buf = new Float32Array(groqAnalyser.fftSize);
      groqAnalyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
      return Math.sqrt(sum / buf.length);
    }

    function groqVadTick() {
      if (!groqAnalyser) return;
      const rms = computeMicRms();
      const now = performance.now();

      if (groqCalibrating) {
        groqCalibrationSum += rms;
        groqCalibrationCount++;
        if (now - groqCalibrationStartedAt >= GROQ_CALIBRATION_MS) {
          groqNoiseFloor = groqCalibrationCount ? groqCalibrationSum / groqCalibrationCount : 0;
          groqCalibrating = false;
        }
        return;   // don't act on a sample still being used to calibrate
      }

      const isVoice = rms > groqNoiseFloor + GROQ_SPEECH_MARGIN;

      if (isVoice) {
        groqLastVoiceAt = now;
        if (!groqSpeaking) {
          // Onset debounce: don't commit to recording on the very first
          // tick that crosses the threshold — require it to STAY crossed
          // for GROQ_ONSET_MS first. A transient blip (click, breath,
          // noise spike) drops back below threshold within a tick or two
          // and never accumulates enough sustained time to trigger a
          // recording at all — zero cost when it's a false alarm, since
          // nothing gets recorded or sent.
          if (!groqOnsetStartedAt) groqOnsetStartedAt = now;
          if (now - groqOnsetStartedAt >= GROQ_ONSET_MS) {
            groqSpeaking = true;
            groqOnsetStartedAt = 0;
            startUtteranceRecording();
          }
        } else if (now - groqUtteranceStartedAt > GROQ_MAX_UTTERANCE_MS) {
          // Hard cap hit mid-speech: cut here and immediately start the
          // next segment so continued talking isn't lost, just split.
          stopUtteranceRecording();
          startUtteranceRecording();
        }
      } else {
        groqOnsetStartedAt = 0;   // the blip ended before onset debounce finished — reset, never started recording
        if (groqSpeaking && (now - groqLastVoiceAt > GROQ_HANGOVER_MS)) {
          groqSpeaking = false;
          stopUtteranceRecording();
        }
      }
    }

    function stopGroq() {
      if (!isListening) return;
      setListeningUi(false);
      try { clearInterval(groqVadTimer); } catch {}
      groqVadTimer = null;
      if (groqSpeaking) { groqSpeaking = false; stopUtteranceRecording(); }   // tail utterance still gets transcribed — its onstop fires regardless
      try { groqAnalyser?.disconnect(); } catch {}
      try { groqAudioCtx?.close(); } catch {}
      try { groqStream?.getTracks().forEach((t) => t.stop()); } catch {}
      groqStream = null;
      groqAnalyser = null;
      groqAudioCtx = null;
      // The tail utterance above is still in flight (its transcribeGroqSegment
      // call hasn't resolved yet) — finalize now snaps the display to
      // whatever's already landed in groqText, so clicking stop never
      // leaves a half-typed word sitting on screen. If that tail segment's
      // text arrives a moment later, appendGroqText's own queueGroqReveal
      // call picks the reveal back up for just that last bit — correct
      // either way, never stuck mid-word.
      finalizeGroqReveal();
    }

    // Microphone permission, checked at the OS level BEFORE getUserMedia: on
    // macOS the first check shows the system prompt; once it's denied (macOS
    // privacy, or Windows "Let apps access your microphone"), a banner names
    // the exact switch and opens that System Settings page.
    function showMicBanner() {
      const mac = /Mac/i.test(navigator.platform || navigator.userAgent);
      window.__kryexShowMacPermissionBanner?.({
        pane: 'microphone',
        title: 'Kryex needs microphone access for dictation',
        detail: mac
          ? 'macOS is blocking the microphone for Kryex. Open System Settings › Privacy & Security › Microphone, turn on Kryex Code, then click the mic again.'
          : 'Windows is blocking the microphone for apps. Open Settings › Privacy & security › Microphone, turn on microphone access (and “Let desktop apps access your microphone”), then click the mic again.',
      });
    }
    async function micAllowed() {
      try {
        const r = await window.kryex?.micAccess?.(true);
        if (r && !r.granted) { showMicBanner(); return false; }
      } catch {}
      return true;
    }
    function micFailed(e) {
      if (e?.name === 'NotFoundError' || e?.name === 'OverconstrainedError') {
        window.__kryexToast?.('No microphone was found. Connect one (or pick an input device in your system sound settings) and try again.', { level: 'warn' });
      } else if (e?.name === 'NotReadableError') {
        window.__kryexToast?.('The microphone is in use by another app or unavailable. Close that app and try again.', { level: 'warn' });
      } else {
        showMicBanner();
      }
    }

    async function startGroq() {
      if (!(await micAllowed())) return;
      try {
        groqStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (e) {
        micFailed(e);
        return;
      }
      groqSessionId++;   // anything still in flight from a previous session is now stale — appendGroqText will silently ignore it
      baseText = textarea.value;
      groqText = '';
      groqDisplayed = '';
      groqRevealQueue = [];
      if (groqRevealTimer) { clearTimeout(groqRevealTimer); groqRevealTimer = null; }
      groqSeqCounter = 0;
      groqNextSeqToAppend = 0;
      groqPendingText.clear();

      groqAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
      groqAnalyser = groqAudioCtx.createAnalyser();
      groqAnalyser.fftSize = 1024;
      groqAudioCtx.createMediaStreamSource(groqStream).connect(groqAnalyser);
      // AnalyserNode is a passive tap — it needs no downstream connection
      // to destination to work, so there's no echo/feedback risk here.
      groqNoiseFloor = 0;
      groqCalibrating = true;
      groqCalibrationStartedAt = performance.now();
      groqCalibrationSum = 0;
      groqCalibrationCount = 0;
      groqSpeaking = false;
      groqLastVoiceAt = 0;
      groqOnsetStartedAt = 0;
      groqCallTimestamps.length = 0;
      groqVadTimer = setInterval(groqVadTick, GROQ_VAD_POLL_MS);

      setListeningUi(true);
    }

    /* ═══ ElevenLabs realtime (DORMANT — see file-top comment) ═════════ */
    let sessionId = null;
    let micStream = null;
    let audioCtx = null;
    let processorNode = null;
    let silentSinkNode = null;
    // Every *committed* segment so far this session (accumulates), plus
    // the current *partial* segment (replaced wholesale on each event,
    // since ElevenLabs resends the full in-progress text each time, not
    // a delta).
    let committedText = '';
    let partialText = '';

    function renderComposer() {
      const sep = baseText && !/\s$/.test(baseText) ? ' ' : '';
      textarea.value = baseText + sep + committedText + partialText;
      // A real 'input' event — same reasoning as the Tab-accept-
      // follow-up fill elsewhere in this file: this is what makes
      // autosize, the draft-save listener, and the structured-content
      // hint all react exactly as if the user had typed this
      // themselves, with no separate plumbing needed here.
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    }

    function floatTo16BitPCM(float32) {
      const out = new Int16Array(float32.length);
      for (let i = 0; i < float32.length; i++) {
        const s = Math.max(-1, Math.min(1, float32[i]));
        out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
      return out;
    }

    function int16ToBase64(int16) {
      const bytes = new Uint8Array(int16.buffer);
      let binary = '';
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
      return btoa(binary);
    }

    function teardownAudio() {
      try { processorNode?.disconnect(); } catch {}
      try { silentSinkNode?.disconnect(); } catch {}
      try { audioCtx?.close(); } catch {}
      try { micStream?.getTracks().forEach((t) => t.stop()); } catch {}
      processorNode = null;
      silentSinkNode = null;
      audioCtx = null;
      micStream = null;
    }

    async function stopElevenLabs() {
      if (!isListening) return;
      setListeningUi(false);
      teardownAudio();
      const sid = sessionId;
      sessionId = null;
      if (sid) {
        try { await window.__rpc('POST', '/code/voice/stop', { session_id: sid }); }
        catch (e) { warn(`voice dictation stop failed — ${e.message}`); }
      }
    }

    async function startElevenLabs() {
      let startResp;
      try {
        startResp = await window.__rpc('POST', '/code/voice/start', {});
      } catch (e) {
        warn(`voice dictation failed to start — ${e.message}`);
        return;
      }
      if (startResp.status !== 200 || !startResp.body?.session_id) {
        window.__kryexToast?.(
          startResp.body?.error === 'No ElevenLabs API key configured'
            ? 'Voice dictation needs an ElevenLabs API key configured in Settings first.'
            : "Voice dictation couldn't start — check your internet connection and try again.",
          { level: 'warn' }
        );
        return;
      }
      sessionId = startResp.body.session_id;

      try {
        if (!(await micAllowed())) throw Object.assign(new Error('mic blocked'), { name: 'KryexMicBlocked' });
        micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (e) {
        if (e?.name !== 'KryexMicBlocked') micFailed(e);
        await window.__rpc('POST', '/code/voice/stop', { session_id: sessionId }).catch(() => {});
        sessionId = null;
        return;
      }

      baseText = textarea.value;
      committedText = '';
      partialText = '';

      // makeFrameParser returns a raw-chunk handler: rpcStream hands it each
      // decoded SSE chunk as text, and it buffers/splits frames internally
      // before calling the parsed-event callback below — same two-layer
      // shape /code/chat's own stream consumer uses.
      const onRawChunk = makeFrameParser((ev) => {
        if (ev.type === 'partial') { partialText = ev.text || ''; renderComposer(); }
        else if (ev.type === 'final') {
          const sep = committedText && !/\s$/.test(committedText) ? ' ' : '';
          committedText = committedText + sep + (ev.text || '');
          partialText = '';
          renderComposer();
        } else if (ev.type === 'error') {
          warn(`voice dictation stream error — ${ev.code}: ${ev.message || ''}`);
          window.__kryexToast?.('Voice dictation hit an error and stopped — please try again.', { level: 'warn' });
          stopElevenLabs();
        }
        // 'closed' / 'ping' — nothing for the composer to react to.
      });
      window.__rpcStream?.('GET', `/code/voice/events?session_id=${encodeURIComponent(sessionId)}`, null, onRawChunk)
        .catch((e) => warn(`voice dictation event stream ended — ${e.message}`));

      audioCtx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 });
      const source = audioCtx.createMediaStreamSource(micStream);
      processorNode = audioCtx.createScriptProcessor(4096, 1, 1);
      processorNode.onaudioprocess = (e) => {
        const sid = sessionId;
        if (!sid) return;
        const pcm = floatTo16BitPCM(e.inputBuffer.getChannelData(0));
        window.__rpc('POST', '/code/voice/chunk', { session_id: sid, audio_b64: int16ToBase64(pcm) })
          .catch(() => {}); // a dropped chunk here and there isn't worth alarming anyone about
      };
      source.connect(processorNode);
      // ScriptProcessorNode only fires onaudioprocess once connected
      // somewhere downstream — but connecting straight to destination
      // would play the live mic signal out the speakers (echo/feedback).
      // Route through a muted gain node instead: keeps the graph "live"
      // without making the user's own voice audible back to them.
      silentSinkNode = audioCtx.createGain();
      silentSinkNode.gain.value = 0;
      processorNode.connect(silentSinkNode);
      silentSinkNode.connect(audioCtx.destination);

      setListeningUi(true);
    }

    micBtn.addEventListener('click', () => {
      if (ACTIVE_VOICE_PROVIDER === 'groq') {
        if (isListening) stopGroq(); else startGroq();
      } else {
        if (isListening) stopElevenLabs(); else startElevenLabs();
      }
    });

    // Sending a message ends dictation (reported: the mic stayed on after Enter and had to be switched off by
    // hand). The message is what's in the box at that moment; whatever is still being transcribed belongs to the
    // turn that was just sent, so it's dropped instead of landing in the empty composer afterwards.
    window.__kryexStopDictation = () => {
      if (!isListening) return false;
      if (ACTIVE_VOICE_PROVIDER === 'groq') {
        // Everything of this session is dropped BEFORE stopping, so stopping repaints nothing (no stale text written
        // into the box, and no 'input' event saving it as a draft).
        groqSessionId++;            // late tail segments of this session are now ignored (appendGroqText)
        groqText = '';
        groqDisplayed = '';
        groqRevealQueue = [];
        clearTimeout(groqRevealTimer);
        groqRevealTimer = null;
        stopGroq();
      } else {
        committedText = ''; partialText = '';
        stopElevenLabs();
      }
      return true;
    };
    // Switching to another conversation ends dictation too: its words belong to the conversation it started in, and
    // must never be painted into the next one's composer (reported: an old dictated prompt showed up after switching).
    window.addEventListener('kryex:conv-activated', (e) => {
      if (isListening && (e.detail?.convId || '') !== dictConvId) window.__kryexStopDictation?.();   // a real switch, not a re-select
    });
  }

  /* ── Wiring ─────────────────────────────────────────────────────────── */
  sendBtn.addEventListener('click', () => A().running ? stopTask() : sendTask());
  // Pasting formatted text (a list copied from a reply, a page, a document): the clipboard's plain text has lost the
  // list markers and headings, so the HTML flavour is turned into the same markdown the composer and the sent message
  // understand — "- " / "1. " items (nested ones indented), "## " headings, **bold**, `code`, fenced code blocks.
  // Plain-text pastes are untouched.
  function htmlToPromptText(html) {
    let doc; try { doc = new DOMParser().parseFromString(String(html || '').slice(0, 400000), 'text/html'); } catch { return null; }
    const root = doc.body; if (!root) return null;
    if (!root.querySelector('li, h1, h2, h3, h4, h5, h6, pre, strong, b, code, p, br, table')) return null;
    const BLOCK = /^(P|DIV|LI|UL|OL|H[1-6]|PRE|BLOCKQUOTE|TABLE|TR|SECTION|ARTICLE|HEADER|FOOTER|HR|DL|DT|DD)$/;
    let out = '';
    const nl = (n = 1) => { const have = (out.match(/\n*$/) || [''])[0].length; if (have < n) out += '\n'.repeat(n - have); };
    function walk(node, ctx) {
      if (node.nodeType === 3) { if (ctx.pre) out += node.nodeValue; else out += node.nodeValue.replace(/\s+/g, ' '); return; }
      if (node.nodeType !== 1) return;
      const tag = node.tagName;
      if (/^(SCRIPT|STYLE|BUTTON|SVG|NOSCRIPT|TEMPLATE)$/.test(tag)) return;
      if (tag === 'BR') { out += '\n'; return; }
      if (tag === 'HR') { nl(2); out += '---'; nl(2); return; }
      if (tag === 'PRE') { nl(2); const code = node.textContent.replace(/\n$/, ''); const lang = ((node.querySelector('code') || node).className.match(/language-([\w+-]+)/) || [])[1] || ''; out += '\u0060\u0060\u0060' + lang + '\n' + code + '\n\u0060\u0060\u0060'; nl(2); return; }
      if (/^H[1-6]$/.test(tag)) { nl(2); out += '#'.repeat(Math.min(3, Number(tag[1]))) + ' '; node.childNodes.forEach((c) => walk(c, ctx)); nl(2); return; }
      if (tag === 'UL' || tag === 'OL') { nl(1); const items = [...node.children].filter((c) => c.tagName === 'LI'); items.forEach((li, i) => { out += '  '.repeat(ctx.depth) + (tag === 'OL' ? `${(Number(node.getAttribute('start')) || 1) + i}. ` : '- '); li.childNodes.forEach((c) => walk(c, { ...ctx, depth: ctx.depth + 1, inLi: true })); nl(1); }); if (!ctx.inLi) nl(2); return; }
      if (tag === 'LI') { node.childNodes.forEach((c) => walk(c, ctx)); return; }
      if (tag === 'STRONG' || tag === 'B') { const t = node.textContent.trim(); if (t) out += '**' + t + '**'; return; }
      if (tag === 'EM' || tag === 'I') { const t = node.textContent.trim(); if (t) out += '*' + t + '*'; return; }
      if (tag === 'CODE') { const t = node.textContent; if (t.trim()) out += '\u0060' + t + '\u0060'; return; }
      if (tag === 'A') { node.childNodes.forEach((c) => walk(c, ctx)); return; }
      if (tag === 'TR') { out += [...node.children].map((c) => c.textContent.trim()).join(' | '); nl(1); return; }
      if (tag === 'BLOCKQUOTE') { nl(2); const before = out.length; node.childNodes.forEach((c) => walk(c, ctx)); out = out.slice(0, before) + out.slice(before).trim().split('\n').map((l) => '> ' + l).join('\n'); nl(2); return; }
      const block = BLOCK.test(tag);
      if (block && !ctx.inLi) nl(tag === 'P' ? 2 : 1);
      node.childNodes.forEach((c) => walk(c, ctx));
      if (block && !ctx.inLi) nl(tag === 'P' ? 2 : 1);
    }
    walk(root, { depth: 0, inLi: false, pre: false });
    const text = out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    return text && /(^|\n)\s*(?:[-*]|\d+\.)\s|(^|\n)#{1,3}\s|\*\*|\u0060/.test(text) ? text : null;
  }
  window.__kryexHtmlToPromptText = htmlToPromptText;
  textarea.addEventListener('paste', (e) => {
    const html = e.clipboardData?.getData('text/html');
    if (!html) return;
    const text = htmlToPromptText(html);
    if (!text) return;
    e.preventDefault();
    textarea.setRangeText(text, textarea.selectionStart, textarea.selectionEnd, 'end');
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  });
  // Structured prompts: Shift+Enter inside a list item ("- …", "1. …") starts the next item with the same marker
  // (numbers count on); Shift+Enter on an empty item removes the marker and ends the list. Enter still sends.
  textarea.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.shiftKey || e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
    const v = textarea.value, pos = textarea.selectionStart;
    if (pos !== textarea.selectionEnd) return;
    const lineStart = v.lastIndexOf('\n', pos - 1) + 1;
    const m = /^(\s*)(?:([-*+])|(\d+)([.)]))\s+(.*)$/.exec(v.slice(lineStart, pos));
    if (!m) return;
    e.preventDefault();
    const [, indent, bullet, num, punct, rest] = m;
    if (!rest.trim()) { textarea.setRangeText('', lineStart, pos, 'end'); }
    else textarea.setRangeText('\n' + indent + (bullet ? bullet + ' ' : (Number(num) + 1) + punct + ' '), pos, pos, 'end');
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  });
  textarea.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.shiftKey) return;
    // A pending approval card takes priority over sending — Enter here
    // means "Allow once" for the gate, not "submit the composer", even if
    // the textarea happens to have focus. Let it bubble to the document-
    // level approval-shortcut listener instead of also calling sendTask().
    if (A().inner.querySelector('.approval:not(.resolved)')) return;
    // Real bug, caught live: the "/" slash-command picker (attachments.js)
    // has its OWN Enter handler on this SAME textarea for "select the
    // highlighted row" — a second, independently-registered listener, so
    // BOTH always fired regardless of order, and this one would go on to
    // literally send "/" (or "/sk", or whatever was typed) as the task the
    // instant the picker's own handler finished selecting something.
    // Skipping send here whenever that picker is open is the exact same
    // "something else owns this Enter right now" guard the approval-card
    // check right above already establishes — not a new pattern, the
    // second real instance of one already proven correct.
    if (window.__kryexSlashMenuOpen?.()) return;
    e.preventDefault();
    sendTask();
  });
  document.getElementById('new-session-btn')?.addEventListener('click', newSession);
  document.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'n') { e.preventDefault(); newSession(); }
  });

  // Approval-card shortcuts (Enter → Allow once, Shift+Enter → Allow for
  // session, Esc → Deny) — ONE listener for the whole document, keyed off
  // "is there a pending approval for the ACTIVE conv" rather than DOM focus.
  // An earlier version focus()'d the card's primary button and listened on
  // the card itself; that depended on focus actually landing there and
  // staying put, which real usage broke in ways a synthetic test didn't
  // catch (composer refocus, re-renders, etc. could silently steal it
  // before the keypress arrived). This can't miss, because it doesn't care
  // where focus is at all.
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== 'Escape') return;
    const cv = A();
    // The revise textarea's OWN keydown handler owns Enter/Esc while it's
    // open (submit / cancel-back-to-row) — don't steal those.
    const openRevise = [...cv.inner.querySelectorAll('.approval-revise')]
      .some(box => box.style.display === 'block');
    if (openRevise) return;
    const card = cv.inner.querySelector('.approval:not(.resolved)');
    if (!card) return;
    e.preventDefault();
    if (e.key === 'Escape') {
      card.querySelector('[data-act="deny"]')?.click();
    } else {
      card.querySelector(e.shiftKey ? '[data-act="session"]' : '[data-act="once"]')?.click();
    }
  });

  // Fresh boot: replace the design-mock conversation with a real, empty
  // ConvState once the backend is actually live (keeps the mock visible
  // until then, so the window never flashes blank before the backend
  // finishes booting).
  window.addEventListener('kryex:backend-ready', () => {
    // Reuses whatever unclaimed "new session" the user was mid-draft on
    // before the app closed, instead of always minting a genuinely blank
    // one — see getOrCreateUnclaimedSession's own comment for the real,
    // reported gap this closes (a prompt typed and/or a file attached into
    // a never-sent session used to vanish the instant the app restarted).
    const boot = getOrCreateUnclaimedSession();
    Store.setActive(boot.convId);
    // No sidebar row yet — same rule as newSession(): the boot conv only
    // gets a row once its first turn is actually sent (see runTurn()).
    window.__kryexSetActiveSession?.(boot.convId);
    streamEl.replaceChildren(boot.inner);
    showEmptyState(boot);
    renderCtxBar();   // replaces the leftover static "76k / 200k" mock immediately
    // Real, reported gap: this boot path never restored the composer at
    // all — draftText/pendingAttachments could be sitting correctly
    // loaded on `boot` (see conv-store.js's loadDraftLS/loadAttachmentsLS)
    // and still never reach the screen, because nothing here ever wrote
    // them into the textarea or told attachments.js to re-render its tray.
    // activate() does both for the session-switch case (see its own
    // "Restore THIS conv's own unsent draft" comment) — this mirrors
    // exactly that, since activate() itself is a no-op here (boot.convId
    // is already Store.active() by the time anything could call it).
    textarea.value = boot.draftText || '';
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    window.dispatchEvent(new CustomEvent('kryex:conv-activated', { detail: { convId: boot.convId } }));
  }, { once: true });

  // The Python process died mid-turn (crash, not a clean stop). main.js
  // auto-restarts it, but that fresh process has no memory of whatever
  // request was in flight — the old pending RPC will never resolve. Without
  // this, a turn caught mid-flight just sits on "Thinking…" forever with no
  // way for the user to tell it's dead versus genuinely still working.
  window.addEventListener('kryex:backend-down', () => {
    for (const cv of Store.all()) {
      if (!cv.running || !cv.liveCell) continue;
      const cell = cv.liveCell;
      cell.failed = true;
      addErrorCard(cell, 'Backend disconnected unexpectedly — restarting…',
        'The local agent process stopped responding. It restarts automatically; press Retry once it reconnects to carry on from where it stopped.',
        { retry: true });
      finalizeTurn(cell, false);
    }
    // Unconditional, unlike the loop above — that only reaches a
    // conversation actively mid-turn right now; a disconnect while
    // everything's idle (nothing running) previously had NOTHING telling
    // the user their local agent process just died and is restarting.
    window.__kryexToast?.('Local agent process disconnected — restarting automatically.', { level: 'warn' });
  });

  window.addEventListener('kryex:session-selected', (e) => {
    // No "a turn is running" guard — switching away from a running
    // conversation is exactly the feature. It keeps streaming into its own
    // detached DOM; this just changes which conversation is on screen.
    const convId = e.detail?.convId;
    if (!convId) return;
    let cv = Store.get(convId);
    if (!cv) cv = Store.create({ convId, claimed: true, hydrated: false, sidebarCreated: true, title: e.detail?.title || 'Untitled' });
    activate(convId);
  });

  // Same prefixes the backend uses to flag a live tool_result as an error
  // (code_agent.py's `is_error` check) — is_error itself isn't persisted in
  // the saved message content, so replay re-derives it from the same text
  // markers to stay consistent with what the user saw live.
  function _looksLikeToolError(text) {
    return typeof text === 'string' && (
      text.startsWith('[Path not found]') || text.startsWith('[Tool error') ||
      text.startsWith('[Aborted]') || text.startsWith('[Execution error]'));
  }
  // A user decline is not a failure — it's a DECISION, and the transcript has
  // to keep saying so after a reload. Matches every gate's wording (see
  // _denial_result_text: "[User declined this operation | this browser action
  // | this governed database operation …"), plus the cold-resume variant.
  function _looksLikeDenied(text) {
    return typeof text === 'string' && text.startsWith('[User declined');
  }

  /* ── Historical reconstruction (best-effort — text + tool summaries) ── */
  // `chunk` ({from, to}): draw only those saved messages -- an earlier part of a long conversation loaded when
  // scrolled to (_loadEarlierHistory, which passes a stand-in `cv` whose `inner` is a detached container, so the
  // slices it yields between never touch the live transcript). The conversation-level work (model, folder, tabs,
  // plans, sub-agent store, the last error / approval cards, scrolling, the context bar) is the full render's alone.
  async function _renderHistoricalConvInner(cv, data, gen, chunk) {
    if (!chunk) { cv.inner.innerHTML = ''; cv._todoCell = null; cv._lastAssistantCell = null; }
    // The disk copy is the ground truth for which model this conv is
    // locked to (see code_agent.py's "Per-session model lock") — pick it up
    // on load so the picker/chip shows the RIGHT model the moment a
    // reopened session becomes active, not just after its next live turn.
    // ...unless the person just picked a model for this conversation (see
    // models.js switchModelTo): that choice is newer than the disk copy.
    if (!chunk && data?.model_id && !(cv._modelPickedAt && cv.modelId)) cv.modelId = data.model_id;
    // The last saved model call (turn_meta, epoch seconds): a reopened conversation knows whether its model's
    // prompt cache may still be alive (model-switch-cost.js).
    if (!chunk && Array.isArray(data?.turn_meta) && data.turn_meta.length) {
      const last = data.turn_meta.reduce((a, b) => ((Number(b?.ts) || 0) > (Number(a?.ts) || 0) ? b : a), null);
      if (last && last.ts && last.model_id) window.__kryexModelSwitchCost?.noteCall(cv, last.model_id, last.input_tokens, Number(last.ts) * 1000);
    }
    // The chip must name the model the next turn will really use.
    if (!chunk && cv === A()) window.__kryexSyncModelChipForConv?.(cv);
    // Same idea, for this conv's own repo lock (see conv-store.js's
    // repoRoot comment and this function's sendChat lock-in) — a reopened
    // session picks up its OWN last-used repo_path from disk, not the
    // global workspace badge's CURRENT value, so continuing it stays in
    // the right project even if the badge points elsewhere by now. The
    // raw repo_path (not group_repo_path) on purpose: for a no-workspace
    // conversation this is its own real per-conversation sandbox folder,
    // which round-trips correctly through _resolve_repo_root on the next
    // send regardless of what the global badge currently says — an empty
    // string here would incorrectly fall back to THAT instead.
    if (!chunk && data?.repo_path) cv.repoRoot = data.repo_path;
    // Browser-pane tabs are hydrated here too but NOT recreated here —
    // browser.js's kryex:conv-activated listener is what actually spins up
    // <webview>s from cv.browserTabs, since this function only knows about
    // the chat transcript and this pane may not even be visible right now.
    if (!chunk && Array.isArray(data?.browser_tabs)) cv.browserTabs = data.browser_tabs;
    if (!chunk && data?.browser_active_tab_id) cv.browserActiveTabId = data.browser_active_tab_id;
    // Sub-agent dock-panel data — hydrate the whole store for this conv in
    // one shot before the message loop below reconstructs the inline cards
    // that link into it (see panels.js's __kryexSubagentHydrate).
    if (!chunk) window.__kryexSubagentHydrate?.(cv.convId, data?.subagent_runs);
    // Filtered to real objects with a usable key BEFORE the .map — this ran
    // unguarded before and was a real crash site: a single malformed/null
    // entry in subagent_runs (e.g. from a sub-agent record partially written
    // when the app was killed mid-turn) threw on `r.parent_tool_id` HERE, at
    // the very top of this function, before a single message had rendered.
    // That aborted the whole render with nothing yet appended to cv.inner —
    // which is exactly "the entire session came back empty", every single
    // time it was reopened (same bad data in, same crash, every reload).
    const subagentRunByToolId = new Map(
      (Array.isArray(data?.subagent_runs) ? data.subagent_runs : [])
        .filter(r => r && r.parent_tool_id)
        .map(r => [r.parent_tool_id, r]));
    // Real diffs saved at edit time (see _append_file_diff). These carry TRUE
    // absolute line numbers, unlike a diff reconstructed from edit_file's
    // saved old_string/new_string — that fragment has no idea where in the
    // file it sat, so it could only ever number from 1.
    const realDiffByToolId = new Map(
      (Array.isArray(data?.file_diffs) ? data.file_diffs : [])
        .filter(d => d?.tool_id && d?.diff).map(d => [d.tool_id, d.diff]));
    // Same idea for the two browser-action cards (see resolveToolResult's
    // own 'browser_screenshot'/'browser_navigate' branches) — real,
    // persisted image/title/url, keyed by tool_id, so a reopened session
    // shows the identical card a live one did instead of the plain generic
    // tool row.
    const realScreenshotByToolId = new Map(
      (Array.isArray(data?.browser_screenshots) ? data.browser_screenshots : [])
        .filter(s => s?.tool_id && s?.data).map(s => [s.tool_id, { data: s.data, media_type: s.media_type || 'image/png', title: s.title || '' }]));
    const realBrowserOpenByToolId = new Map(
      (Array.isArray(data?.browser_opens) ? data.browser_opens : [])
        .filter(o => o?.tool_id && o?.url).map(o => [o.tool_id, { title: o.title || '', url: o.url }]));
    // Plan history — reconstructed straight from the durable transcript
    // (submit_plan's plan_markdown lives in its own persisted tool_use.input,
    // exactly like manage_todo's items above), so every plan a session ever
    // proposed is still there after a restart, not just whatever was last
    // held in the (purely in-memory) live SSE stash. Reset fresh on every
    // hydrate — this function may re-run on the same cv (e.g. a reload
    // while already open), and old entries must not duplicate.
    if (!chunk) {
      cv.plans = [];
      cv.activePlanId = null;
    }
    const planByToolId = new Map();
    // ── Render the TRANSCRIPT, not the model context ──────────────────────
    // `messages` is what the MODEL is sent, and compression deliberately
    // shrinks it. `display_messages` is the full history and nothing removes
    // from it. Rendering `messages` is why reopening a compressed session
    // showed the compression banner with nothing above it — every turn before
    // the compression point vanished from the transcript even though it was
    // still on disk.
    //
    // Falls back to `messages` for sessions saved before the split, so older
    // conversations keep rendering exactly as they do today.
    const messages = Array.isArray(data?.display_messages) && data.display_messages.length
      ? data.display_messages
      : (Array.isArray(data?.messages) ? data.messages : []);
    // msg_id -> its REAL position in `messages` (display order). Real, live
    // bug this fixes: turn_meta/attachments were always keyed by msg_index,
    // an index into the backend's separate, model-context `messages` list —
    // which compression SHRINKS. `messages` here is display_messages, which
    // never shrinks (see the comment above this block). Before a
    // conversation's first compression the two arrays are the same length
    // so a position happened to still line up; the instant one compression
    // happens, every turn_meta/attachments entry recorded afterward points
    // at the wrong position in the array actually being rendered — the
    // live-reported symptom: turn timing/token lines and attachment chips
    // silently attaching to the wrong message, appearing to move, merge, or
    // vanish on reload. `msg_id` (see _append_turn_meta's own comment,
    // code_agent.py) sidesteps the index space entirely — resolved back to
    // its real position here, once, so every consumer below (the direct
    // .get(msgIdx) lookups, sentTimeForUserMsg's ordering scan) keeps
    // working completely unchanged against the CORRECTED key.
    const displayIdxByMsgId = new Map();
    messages.forEach((m, i) => { if (m && m._id) displayIdxByMsgId.set(m._id, i); });
    function _realIdxFor(entry) {
      // msg_id only exists on data written after this fix — anything older
      // has no msg_id at all, so it falls back to the historical (possibly
      // stale, but no worse than before this fix) msg_index behavior.
      if (entry.msg_id && displayIdxByMsgId.has(entry.msg_id)) return displayIdxByMsgId.get(entry.msg_id);
      return entry.msg_index;
    }
    const turnMetaByIdx = new Map((data?.turn_meta || []).map(t => [_realIdxFor(t), t]));
    // A user message's own "sent at" time isn't persisted anywhere — the
    // backend only stamps turn_meta.ts once, when the assistant turn that
    // grew out of it COMPLETES (see _append_turn_meta), keyed by that
    // final assistant message's own msg_index (always somewhat AFTER the
    // user message's index — there can be several tool-call/tool-result
    // messages in between). sentTimeForUserMsg approximates the true send
    // time by finding that NEXT turn_meta record and walking its
    // timestamp BACKWARDS by the turn's own recorded duration — completion
    // time minus how long it took ≈ the moment the turn started, which is
    // essentially the instant the user's message was sent. Plain ts alone
    // (the completion time) would visibly overstate "how long ago" for
    // any turn that took a while to finish — this correction is what
    // keeps a 10-minute turn's message from showing 10 minutes later than
    // it was actually sent.
    const turnMetaIdxSorted = [...turnMetaByIdx.keys()].sort((a, b) => a - b);
    function sentTimeForUserMsg(afterIdx) {
      for (const k of turnMetaIdxSorted) {
        if (k < afterIdx) continue;
        const t = turnMetaByIdx.get(k);
        if (t?.ts == null) return null;
        return t.ts - (t.duration_ms || 0) / 1000;
      }
      return null;
    }
    // Attachment meta list, keyed by the SAME corrected real position —
    // same "index space" bug and fix as turnMetaByIdx just above.
    const attByIdx = new Map((data?.attachments || []).map(a => [_realIdxFor(a), a.items || []]));
    let lastAssistantCell = null;
    // Turn boundaries, NOT message boundaries — see the assistant branch below
    // for why replay has to group differently from how the log is written.
    let startNewTurn = true;
    // Every distinct turn cell created during this replay, in order — see
    // the change-ledger re-seat pass after the loop below for why this is
    // tracked (recordFileChange's cell.finalized branch, and the LIVE-only
    // "banner renders once, at the true end" invariant it's meant to mirror).
    const allTurnCells = [];
    // job_id -> the cell that ACTUALLY started that background job. Real
    // user feedback: an autonomous resume's completion report must land as
    // MORE of that same original reply ("the response which started the
    // background agent is responsible for its confirmation"), not a brand
    // new turn — even if OTHER unrelated turns happened in between while
    // the job was still running. Populated below wherever a run_command
    // tool_result reveals which job_id it started (see the tool_result
    // loop), consumed at the matching _bg_resume_marker further down.
    const jobIdToCell = new Map();
    // Prompt -> reply pairing, strictly in saved order. `repliedSinceUser`:
    // did anything answer the last real prompt (an assistant message, a
    // display-only reply, a held-call continuation)? Two prompts in a row
    // with nothing between get a small "No reply was saved" line, so the
    // next answer can't be read as the reply to the wrong prompt (real
    // report: "hey bro" / "hey bro whats up" / one answer).
    // `displayOnlySinceUser`: the last prompt's reply is a saved
    // display-only entry, so the legacy last_error card below would only
    // repeat it.
    let repliedSinceUser = true;
    let displayOnlySinceUser = false;
    // A long conversation opens on its newest part; earlier parts are drawn when scrolled to (_loadEarlierHistory).
    const _from = chunk ? chunk.from : _histWindowStart(messages);
    const _to = chunk ? chunk.to : messages.length;
    if (!chunk) {
      cv._histMore = _from > 0 ? { data, from: _from, loading: false } : null;
      if (_from > 0) cv.inner.appendChild(_histMoreSentinel(cv, _from));
    }
    let msgIdx = _from - 1;
    // A long conversation is built in ~12 ms slices with a pause between
    // them, so opening it never freezes the app (typing, the sidebar and
    // switching chats keep working). Same order, same state, same result —
    // the loop just yields now and then. A short one finishes inside the
    // first slice and never yields at all.
    let _sliceStart = performance.now();
    let _sliced = false;
    for (let _mi = _from; _mi < _to; _mi++) {
      const m = messages[_mi];
      if (performance.now() - _sliceStart > 12 && !document.hidden) {
        if (!_sliced && !chunk) { _sliced = true; _beginHistBuild(cv); }
        await _histYield();
        if (cv._histGen !== gen) return;   // a newer load of this chat replaced this one
        _sliceStart = performance.now();
      }
      msgIdx++;
      cv._histTailErr = null;   // set again below only when THIS message is an error card (the conversation's last?)
      // Isolated per message: a single malformed/unexpected message must
      // never take down everything AFTER it. Before this, any exception
      // thrown while rendering one message propagated straight out of the
      // for-loop, which — because cv.inner.innerHTML was already cleared at
      // the top of this function — left the transcript looking like tool
      // calls and the change banner had "disappeared": everything up to the
      // failure point rendered, everything after it silently never did, and
      // it failed the SAME way every time the session was reopened (same
      // data in, same crash). Catching here turns that into "one message
      // logged and skipped" instead of "the rest of the session is gone".
      try {
        const blocks = Array.isArray(m.content) ? m.content : [{ type: 'text', text: String(m.content || '') }];
        if (m._display_only && m._display_kind === 'import_notice') {
          // The first line of a session imported from another coding agent (session_import.py).
          appendImportNotice(cv, m._import || {});
          startNewTurn = true;
          continue;
        }
        if (m._display_only) {
          // A reply the person saw that is not a model message (see
          // _append_display_message, code_agent.py): the soft message, error
          // card, limit card or "Stopped" that ended that turn -- drawn
          // exactly as it was live, right after its prompt.
          const kind = m._display_kind || 'soft_message';
          const text = blocks.filter(b => b.type === 'text').map(b => b.text || '').join('\n');
          if (kind === 'retry') { appendRetryLine(cv); startNewTurn = true; continue; }
          const _isNewCell = startNewTurn || !lastAssistantCell;
          const cell = _isNewCell ? appendAssistantCell(cv) : lastAssistantCell;
          if (_isNewCell) allTurnCells.push(cell);
          startNewTurn = false;
          cell.finalized = true;
          lastAssistantCell = cell;
          if (kind === 'quota_exceeded') { cell.failed = true; addQuotaCard(cell, text, m._model_id || '', m._quota || null); }
          else if (kind === 'error') { cell.failed = true; cv._histTailErr = { cell, card: addErrorCard(cell, text || 'Agent error.', m._detail || '') }; }
          else if (kind === 'stopped') applyHistoricalTurnMeta(cell, { aborted: true, ts: m._ts || null });
          else { cell.failed = true; cell.current = null; appendText(cell, text || 'That request could not be completed.'); }
          repliedSinceUser = true;
          displayOnlySinceUser = true;
          continue;
        }
        if (m.role === 'user' && m._compressed_marker) {
          // A compression round injects this as a real user-role message so
          // the MODEL sees it in context — but the human should only ever see
          // the collapsed banner (full stats live in the Compression History
          // side panel), same as the LIVE compaction flow never dumps ev.summary
          // inline either. Was previously falling through to the generic
          // appendUserCell below, which rendered the raw [COMPRESSED MEMORY...]
          // wrapper text as an ordinary chat bubble on every session reload.
          const raw = blocks.filter(b => b.type === 'text').map(b => b.text).join('\n');
          const inner = raw
            .replace(/^\[COMPRESSED MEMORY[^\]]*\]\n\n/, '')
            .replace(/\n\n\[END OF COMPRESSED MEMORY[^\]]*\]$/, '');
          // Mid-turn compression (see appendCompressedMemoryBanner's own
          // comment on WHY) — only pass a cell to nest inside when we're
          // genuinely still inside an open turn (startNewTurn false, a
          // real prior user message hasn't closed it yet).
          appendCompressedMemoryBanner(cv, inner, (!startNewTurn && lastAssistantCell) || null);
          continue;
        }
        if (m.role === 'user' && blocks.some(b => b.type === 'text' && String(b.text || '').startsWith(HELD_MARKER))) {
          // A held governed call was decided and the conversation continued by
          // itself (held_calls.py) — the person never typed this; show what
          // happened as one line, then the agent's continuation as a new turn.
          appendHeldDecisionLine(cv, blocks.filter(b => b.type === 'text').map(b => b.text).join('\n'));
          startNewTurn = true;
          repliedSinceUser = true;
          continue;
        }
        if (m.role === 'user' && m._retry_marker) { startNewTurn = true; continue; }   // a Retry's hidden note (the line is drawn from its record)
        if (m.role === 'user' && m._bg_resume_marker) {
          // Autonomous background-job resume (code_agent.py's
          // _run_autonomous_resume) — a synthetic, system-authored turn the
          // agent used to report back on a finished background job while
          // nobody was watching. Never rendered at all — the human never
          // typed this — and real, repeated user feedback settled exactly
          // where its report belongs: "the response which started the
          // background job is responsible for its confirmation" — the
          // completion report is MORE of that SAME original reply, not a
          // new turn of its own, even if unrelated turns happened in
          // between while the job was still running (real complaint: every
          // finished job was "spamming" its own extra bubble onto the end
          // of the conversation instead). The marker's own text always
          // names the job ("Job id: bg_xxxx" — see _run_autonomous_resume's
          // report_prompt), so look up which cell actually started THAT
          // job (jobIdToCell, populated above whenever a run_command result
          // reveals the job_id it started) and reattach there — falling
          // back to a fresh cell only if that original turn can't be found
          // (e.g. compressed away), which is still better than crashing or
          // misattaching to an unrelated turn.
          const markerText = blocks.filter(b => b.type === 'text').map(b => b.text).join('\n');
          const jobIdMatch = /\bjob id:\s*(bg_[a-z0-9]+)/i.exec(markerText);
          const originCell = jobIdMatch && jobIdToCell.get(jobIdMatch[1]);
          if (originCell) {
            // Force the NEXT text block to open fresh (a new sibling `.md`
            // paragraph with its own natural spacing) rather than
            // currentTextBlock() silently reusing whatever block was last
            // active in this cell and gluing the new text onto the END of
            // an already-rendered paragraph with no line break at all.
            originCell.current = null;
            lastAssistantCell = originCell;
            startNewTurn = false;
          } else {
            startNewTurn = true;
          }
          continue;
        }
        if (m.role === 'user' && (m._nudge || isLegacyNudgeText(blocks))) {
          // Synthetic steering messages the agent loop injects into the
          // model's context (anti-loop, browser-followup, edit-verify,
          // todo-staleness, browser-refusal — see code_agent.py's
          // _append_nudge). They carry role:"user" because that's the only
          // role providers accept for mid-conversation steering, but the
          // human never typed them, so replaying them as user chat bubbles
          // made a reopened session look flooded with instructions the user
          // didn't write. The model's context is unchanged — this only
          // affects what the transcript shows.
          continue;
        }
        if (m.role === 'user') {
          const text = blocks.filter(b => b.type === 'text').map(b => b.text).join('\n');
          // Attachment chips for this turn come from two sources that have to
          // be zipped back together:
          //   • the persisted META (names, paths, sizes, snippet text) —
          //     small, so it lives in the session log verbatim;
          //   • the IMAGE BYTES, which are already stored as `image` content
          //     blocks on the message itself (code_agent.py has always
          //     persisted those, capped) — so nothing base64 is ever written
          //     twice, and an image chip is rebuilt from the same bytes the
          //     model actually saw.
          const meta = (attByIdx.get(msgIdx) || []).map(x => ({ ...x }));
          const imgBlocks = blocks.filter(b => b.type === 'image' && b.source?.data);
          let imgN = 0;
          for (const a of meta) {
            if (a.kind === 'image' && !a.dataUrl && imgBlocks[imgN]) {
              const src = imgBlocks[imgN++].source;
              a.dataUrl = `data:${src.media_type || 'image/png'};base64,${src.data}`;
            }
          }
          // An image sent before this feature existed (or by a path we no
          // longer have meta for) still has its block — surface it rather
          // than dropping it, so no historical image ever disappears.
          for (; imgN < imgBlocks.length; imgN++) {
            const src = imgBlocks[imgN].source;
            meta.push({
              kind: 'image', name: `image-${imgN + 1}.${(src.media_type || 'image/png').split('/')[1]}`,
              dataUrl: `data:${src.media_type || 'image/png'};base64,${src.data}`,
            });
          }
          // A REAL user message (typed text / attachments) is what ends a turn.
          // A user-role message carrying only tool_result blocks is the agent
          // loop talking to itself mid-turn, and must NOT start a new one.
          if (text.trim() || meta.length) {
            if (!repliedSinceUser) appendNoReplyNote(cv);
            appendUserCell(cv, text, meta, sentTimeForUserMsg(msgIdx));
            startNewTurn = true;
            repliedSinceUser = false;
            displayOnlySinceUser = false;
          }
          // Tool results ride along on the next user-role message — settle the
          // rows they belong to exactly like the live tool_result SSE event
          // does. Without this, every historical tool row stayed stuck on
          // "Using X" (the in-progress verb, shimmer never stops) forever,
          // because resolveToolResult was never invoked during replay.
          for (const b of blocks) {
            if (b.type !== 'tool_result' || !lastAssistantCell) continue;
            // Own try/catch per tool_result, same reasoning as the tool_use
            // one below: one bad result must not stop the REST of this
            // message's tool_result blocks from settling their rows (they'd
            // otherwise stay stuck on the "Using X" spinner forever).
            try {
              const resultText = typeof b.content === 'string' ? b.content
                : Array.isArray(b.content) ? b.content.map(c => c.text || '').join('\n')
                : String(b.content ?? '');
              // A run_command result that started a background job always
              // names it exactly this way (see _exec_run_command's three
              // background-mode return strings in code_agent.py) — record
              // which cell made this call so a LATER autonomous-resume
              // report for the SAME job_id can find its way back here
              // instead of landing as an unrelated new turn.
              const bgJobMatch = /\bjob:?\s*'(bg_[a-z0-9]+)'/i.exec(resultText);
              if (bgJobMatch) jobIdToCell.set(bgJobMatch[1], lastAssistantCell);
              // Real, live bug this fixes: `b.is_error` is the actual flag
              // the backend computed live (code_agent.py's own
              // _is_tool_error), now persisted on the block itself (see
              // _claude_tool_result_msg's own comment) — prefer it over
              // guessing. The OLD guess-only path (_looksLikeToolError, a
              // small hand-maintained prefix list) never recognized the
              // deterministic post-edit syntax checker's own marker
              // ("[SYNTAX ERROR after edit]", appended AFTER a real "[OK]
              // Edited..." success line), so a genuinely failed edit showed
              // its real error badge and explanation LIVE, then silently
              // lost both the instant the session reloaded — or even just
              // got switched away from and back to, since that re-renders
              // through this exact replay path too. Falls back to the text
              // guess only for a tool_result saved before this fix ever
              // added the real flag.
              const _hasRealFlag = typeof b.is_error === 'boolean';
              const _resolvedIsError = _hasRealFlag ? b.is_error : _looksLikeToolError(resultText);
              log(`tool_result replay: tool_id=${b.tool_use_id} is_error=${_resolvedIsError} `
                + `(${_hasRealFlag ? 'real persisted flag' : 'legacy text-guess fallback, no flag saved'})`);
              resolveToolResult(lastAssistantCell, {
                tool_id:  b.tool_use_id,
                result:   resultText,
                is_error: _resolvedIsError,
                // No persisted whole-file diff for this edit -> whatever diff we
                // show was rebuilt from a fragment, so its line numbers need
                // resolving against the real file (see fixApproxLineNumbers).
                _approx_diff: !realDiffByToolId.has(b.tool_use_id),
              });
              // Re-stamp the "denied" chip a live decline puts on the row (see
              // addApprovalCard's resolve()). Without it a refused edit came
              // back after a reload looking exactly like one that ran — the
              // single most misleading thing a reopened transcript could do.
              // Same no-double-chip guard the live path uses.
              if (_looksLikeDenied(resultText)) {
                const row = findToolRow(lastAssistantCell, b.tool_use_id);
                if (row && !row.querySelector('.t-stat')) {
                  const chip = document.createElement('span');
                  chip.className = 'trow-stat t-stat num err';
                  chip.textContent = 'denied';
                  row.querySelector('.t-chev')?.before(chip);
                }
              }
              const planRec = planByToolId.get(b.tool_use_id);
              if (planRec) planRec.status = _looksLikeDenied(resultText) ? 'denied' : 'approved';
            } catch (resErr) {
              warn(`renderHistoricalConv: tool_result settle failed for tool_id=${b.tool_use_id} — ${resErr?.message || resErr}`);
            }
          }
        } else if (m.role === 'assistant') {
          // ── One cell per TURN, not per assistant message ──────────────────
          // The agent loop writes a SEPARATE assistant message for every tool
          // round-trip: assistant[tool_use] → user[tool_result] →
          // assistant[tool_use] → user[tool_result] → … → assistant[final text].
          // Opening a fresh cell for each one split a single live turn into N
          // cells holding one tool call apiece — which is exactly why a
          // reopened session showed "Used 1 tool" eight times over where the
          // live run had shown one grouped, collapsible block.
          //
          // Reusing the turn's cell also restores the GROUPING for free:
          // currentToolGroup() keys off cell.current, so consecutive tool calls
          // land in the same .tool-group again, and text between them opens a
          // new block exactly as it does live.
          const _isNewCell = startNewTurn || !lastAssistantCell;
          const cell = _isNewCell ? appendAssistantCell(cv) : lastAssistantCell;
          if (_isNewCell) allTurnCells.push(cell);
          startNewTurn = false;
          repliedSinceUser = true;
          cell.finalized = true;   // historical — no live 'done' event will ever arrive for it
          lastAssistantCell = cell;
          // The turn's last saved message: what "Fork from here" forks at (the final message of the turn wins).
          if (m._id && !m._display_only) cell.root.dataset.msgId = m._id;
          // Only the turn's own FINAL assistant message carries a turn_meta
          // entry (see _append_turn_meta — stamped once per completed turn,
          // keyed to that exact message index), so this only fires on the
          // one cell it actually belongs to, not every assistant message.
          applyHistoricalTurnMeta(cell, turnMetaByIdx.get(msgIdx));
          // The thinking shown while this message was written, in the same place (hidden while the setting is off).
          if (Array.isArray(m._thinking) && m._thinking.length) {
            try { addHistoricalThinking(cell, m._thinking); } catch (thErr) { warn(`renderHistoricalConv: thinking skipped — ${thErr?.message || thErr}`); }
          }
          for (const b of blocks) {
            if (b.type === 'text' && b.text) appendText(cell, b.text);
            else if (b.type === 'tool_use') {
              // addToolCall runs UNCONDITIONALLY, before anything that could
              // throw — the row itself must exist no matter what happens to
              // the extra cards/tracking below. Everything after it is one
              // more try/catch layer so a single tool_use's post-processing
              // failure can't stop `for (const b of blocks)` and silently
              // drop every tool_use that would have come after it.
              addToolCall(cell, { id: b.id, name: b.name, args: b.input || {} });
              try {
              // manage_todo's plan lives entirely in its own tool_use.input —
              // no separate todo_update SSE event is ever saved (nothing in the
              // Anthropic message format for it), but the input itself IS, so
              // the floating checklist can be rebuilt straight from it.
              if (b.name === 'submit_plan' && b.input?.plan_markdown) {
                const rec = {
                  id: b.id, markdown: String(b.input.plan_markdown || ''),
                  status: 'approved', todoItems: [], todoNote: '', createdAt: Date.now(),
                };
                cv.plans.push(rec);
                cv.activePlanId = b.id;
                planByToolId.set(b.id, rec);
              }
              else if (b.name === 'manage_todo' && b.input?.items) {
                upsertTodoCard(cell, { items: b.input.items, note: b.input.note || '' });
              }
              // Same story as manage_todo: render_design's own SSE event
              // (design_render) is never saved, but the SVG lives untouched in
              // tool_use.input (only tool_result content gets truncated on
              // save — see _trim_messages_for_save), so the card rebuilds
              // straight from it, skeleton-then-swap same as a live render.
              else if (b.name === 'render_design' && b.input?.svg) {
                upsertDesignCard(cell, { tool_id: b.id, title: b.input.title || '', svg: b.input.svg });
              }
              else if (b.name === 'create_artifact' || b.name === 'edit_artifact') {
                window.__kryexArtifacts?.replayToolUse(cell, b);
              }
              // delegate_task's own tool_use.id is the subagent_run's
              // parent_tool_id (see _exec_delegate_task) — the persisted
              // record, not this tool_use's input, carries the sub-agent's
              // actual role/task/status, so look it up rather than guessing
              // from args. A conv saved before this feature existed simply
              // has no matching record and silently renders nothing extra —
              // the plain tool-call row above still shows.
              else if (b.name === 'delegate_task') {
                const rec = subagentRunByToolId.get(b.id);
                if (rec) renderStaticSubagentCard(cell, rec);
              }
              // Same standalone-card rebuild as the live path (see
              // upsertBrowserShotCard/upsertBrowserOpenCard), fed from the
              // persisted lookup instead of a live SSE event.
              else if (b.name === 'browser_screenshot' || b.name === 'read_file') {
                // read_file too: an image file the agent looked at (code_agent._attach_image_read).
                const shot = realScreenshotByToolId.get(b.id);
                if (shot) attachToolImage(cell, { tool_id: b.id, data: shot.data, media_type: shot.media_type, title: shot.title });
              }
              else if (b.name === 'browser_navigate' || b.name === 'browser_new_tab') {
                const opened = realBrowserOpenByToolId.get(b.id);
                if (opened) upsertBrowserOpenCard(cell, { tool_id: b.id, title: opened.title, url: opened.url });
              }
              // Rebuild the file-viewer's "View all files" map the same
              // way — it's derived, not separately persisted, so a reloaded
              // session needs this same scan to know what the agent touched.
              // Saved tool_use blocks don't carry a per-call repo_root (that
              // only rides on the LIVE SSE event) — data.repo_path is the
              // conv's own saved root and is the best available fallback for
              // reconstruction; a conv that genuinely switched repos mid-way
              // won't perfectly attribute older calls to their true root here,
              // only on a still-live session (which does track it exactly).
              if (FILE_TOOL_NAMES.has(b.name) || DIR_TOOL_NAMES.has(b.name)) {
                const raw = b.input?.path || b.input?.file_path;
                if (raw) {
                  const fallbackRoot = data?.repo_path || '';
                  const abs = resolveAbsPath(fallbackRoot, raw);
                  cv.filesTouched.set(abs, { kind: FILE_TOOL_NAMES.has(b.name) ? 'file' : 'dir', repoRoot: fallbackRoot });
                  // Rebuild the "this file was edited" diff for the file-viewer
                  // banner on reload. The real unified diff is only ever emitted
                  // LIVE (file_diff SSE) and never persisted, but edit_file's
                  // saved input keeps old_string/new_string, so a synthetic diff
                  // reconstructs "what changed" well enough for the banner +
                  // +N/-M stats. write_file has no old content saved, so we can
                  // only mark it edited (empty-string old → all lines added).
                  // Diff reconstruction gets its OWN try/catch, one level finer
                  // than the per-message one around the whole loop. Without this,
                  // a bad diff on tool_use #2 of a message that has 5 tool_use
                  // blocks would abort the `for (const b of blocks)` loop early —
                  // addToolCall for #3/#4/#5 would simply never run, and those
                  // tool rows would be missing from the transcript even though
                  // nothing was wrong with THEM. This keeps the failure scoped to
                  // "this one file's diff is unavailable", not "the rest of this
                  // turn's tool calls vanished".
                  if (cv.fileDiffs && (b.name === 'edit_file' || b.name === 'write_file')) {
                    try {
                      const oldS = b.name === 'edit_file' ? (b.input?.old_string ?? '') : '';
                      const newS = b.name === 'edit_file' ? (b.input?.new_string ?? '') : (b.input?.content ?? '');
                      // Persisted real diff wins; the synthetic one is only a
                      // fallback for edits made before diffs were saved.
                      const synth = realDiffByToolId.get(b.id) || buildSyntheticDiff(oldS, newS);
                      if (synth) mergeFileDiff(cv, raw, synth);
                      // The literal replacement this edit performed, kept so the
                      // ORIGINAL file can be reconstructed later for a genuine
                      // whole-file diff (see __kryexBuildRealDiff). write_file is
                      // deliberately excluded: it records no prior content, so
                      // there is nothing to reverse to.
                      if (b.name === 'edit_file' && oldS && newS) {
                        if (!cv.fileEditPairs) cv.fileEditPairs = new Map();
                        const arr = cv.fileEditPairs.get(raw) || [];
                        arr.push({ old: oldS, new: newS });
                        cv.fileEditPairs.set(raw, arr);
                      }
                      // Same diff into the cell's pendingDiffs, keyed by tool_id —
                      // the exact channel a LIVE approval_required uses. When the
                      // tool_result for this call replays a moment later,
                      // resolveToolResult picks it up and rebuilds the row's
                      // "Change" section, its +N/-M counts, AND the group's
                      // aggregate line. Without it a reopened session showed the
                      // row settled but empty: no diff, no line numbers, and an
                      // aggregate summary missing every edit's counts.
                      if (synth) cell.pendingDiffs.set(b.id, synth);
                    } catch (diffErr) {
                      warn(`renderHistoricalConv: diff reconstruction failed for ${raw} (tool_id=${b.id}) — ${diffErr?.message || diffErr}`);
                    }
                  }
                }
              }
              } catch (tuErr) {
                warn(`renderHistoricalConv: tool_use post-processing failed for ${b.name} (tool_id=${b.id}) — ${tuErr?.message || tuErr}`);
              }
            }
          }
        }
      } catch (err) {
        warn(`renderHistoricalConv: message ${msgIdx} (role=${m.role}) failed to render — ${err?.message || err}`);
      }
    }
    if (!chunk && cv.inner.children.length === 0) showEmptyState(cv);

    // Re-seat every turn's change-ledger banner ("Edited N files") as the
    // TRUE last block of its turn, now that the whole message loop is done
    // and every block that turn will ever have (text, tool groups) already
    // exists in the DOM.
    //
    // Why this is needed: recordFileChange's `if (cell.finalized)
    // renderChangeLedger(cell)` branch exists so a LIVE turn's banner stays
    // hidden until finalizeTurn calls it once, at the true end — by then all
    // of that turn's text has already streamed in, so the banner correctly
    // lands last. But a HISTORICAL cell has `cell.finalized = true` from the
    // MOMENT it's created (a few lines above — there is no live 'done' event
    // coming to trigger a single end-of-turn render), so recordFileChange
    // renders it immediately, the instant an edit_file/write_file tool_result
    // is replayed. If that turn's LLM response continued with more text
    // AFTER the edit (a common shape: edit the file, then explain what was
    // changed), that trailing text gets its own block inserted after the
    // banner's last re-seat — visually landing the banner ABOVE the
    // explanation instead of below it, i.e. in the middle of the turn
    // instead of at the true end. Real, reported incident: a Program.cs fix
    // whose "Edited 1 file +2 -6" banner rendered above the "Here's a
    // summary of the changes made" text instead of after it.
    //
    // Fix: re-run renderChangeLedger ONE more time per touched cell, now
    // that this cell's content is fully done — insertBefore(el, cell.meta)
    // always re-seats the banner as literally the last child before the
    // footer, so this single extra call is enough to correct the order
    // regardless of how many edits/text blocks that turn had, without
    // touching the live path (finalizeTurn's own call) at all.
    for (const cell of allTurnCells) {
      try {
        if (cell.changedFiles && cell.changedFiles.size) renderChangeLedger(cell);
      } catch (err) {
        warn(`renderHistoricalConv: change-ledger re-seat failed — ${err?.message || err}`);
      }
    }

    // Defensive sweep: any tool row still showing its "in progress" spinner
    // once the whole message loop is done can only mean its tool_result
    // never arrived in the log — a turn that was stopped WHILE waiting for
    // approval, recorded before the backend fix that makes that case always
    // emit a real, settled `[Aborted] Stopped by user.` result (see
    // _handle_gate_abort in code_agent.py). For a session recorded before
    // that fix existed, there is no real result to show — nothing to
    // fabricate, per the "never invent data" rule — so this only removes
    // the spinner (same as the LIVE path's own finalizeToolGroup(cell,
    // aborted) does on a real-time stop), leaving the row's last-known verb
    // text in place instead of spinning forever on every future reopen.
    // Sessions recorded AFTER the backend fix never reach this branch at
    // all — they already have a real, settled tool_result by the time this
    // runs, replayed normally through resolveToolResult above.
    for (const cell of allTurnCells) {
      try {
        cell.root?.querySelectorAll('.tool-row .trow-spinner').forEach(s => s.remove());
      } catch (err) {
        warn(`renderHistoricalConv: stale-spinner cleanup failed — ${err?.message || err}`);
      }
    }

    if (chunk) return;   // an earlier part: the end-of-conversation state below belongs to the full render

    // Terminal failure state (error/soft_message/quota_exceeded) isn't part
    // of the message format either — see _persist_conv_last_error backend-
    // side. Replay it the same way the live SSE case does, attached to
    // whichever cell was open when the turn actually failed (or a fresh one
    // if it failed before any assistant content ever arrived).
    try {
      // Skipped when the failed turn's reply is already in the transcript as
      // a saved display-only entry (newer conversations) -- it would only
      // repeat it. Older conversations have only last_error and keep it.
      if (data?.last_error && !displayOnlySinceUser) {
        // Same misplacement bug the compression banner had, and the same
        // fix: `lastAssistantCell` is a LOOP-LOCAL variable that only moves
        // forward when an assistant message with real content is replayed.
        // If the turn that failed never produced any assistant content at
        // all (e.g. the LLM call errored on its very first attempt, as with
        // a cross-provider Gemini 400), the loop never advances past the
        // PREVIOUS turn's cell — `startNewTurn` is true (a real user prompt
        // was the last thing rendered) but `lastAssistantCell` is stale,
        // still pointing at the turn before. Blindly reusing it here
        // attached the error to the wrong, already-completed turn instead
        // of opening a fresh cell for the turn that actually failed —
        // exactly what the user reported. Fix: only reuse `lastAssistantCell`
        // when genuinely still inside that same open turn (startNewTurn
        // false) — identical guard already proven correct for
        // appendCompressedMemoryBanner's cell param, just above.
        const _errCellIsFresh = startNewTurn || !lastAssistantCell;
        const cell = _errCellIsFresh ? appendAssistantCell(cv) : lastAssistantCell;
        log(`renderHistoricalConv: last_error card placement — type=${data.last_error.type || 'error'} ` +
            `cell=${_errCellIsFresh ? 'fresh (new turn)' : 'reused (same open turn)'}`);
        cell.finalized = true;
        const le = data.last_error;
        if (le.type === 'quota_exceeded') addQuotaCard(cell, le.message, le.model_id, le.quota);
        else if (le.type === 'soft_message') appendText(cell, le.message || 'That request could not be completed.');
        else cv._histTailErr = { cell, card: addErrorCard(cell, le.message, le.detail) };
      }
    } catch (err) {
      warn(`renderHistoricalConv: last_error card failed — ${err?.message || err}`);
    }
    // A gate that was still open the moment the app closed (see
    // _persist_pending_approval, code_agent.py) — reconstructed as the
    // exact same card a live approval_required would produce. cv.sessionId
    // is null right after a cold reload, so Approve/Deny/Revise on this
    // card automatically routes through sendApproval's cold-resume branch
    // rather than the normal live one — no separate card variant needed.
    try {
      if (data?.pending_approval) {
        const cell = appendAssistantCell(cv);
        addApprovalCard(cell, data.pending_approval);
      }
    } catch (err) {
      warn(`renderHistoricalConv: pending_approval card failed — ${err?.message || err}`);
    }
    // Companion integration (companion.js): only the single MOST RECENT
    // assistant turn in this conversation keeps the agent icon at its
    // full live size — every older turn stays a plain small spark. Queried
    // fresh off the DOM rather than reusing the loop-local
    // lastAssistantCell above: the last_error/pending_approval branches
    // just above can each append one more cell AFTER that loop finishes,
    // so the querySelectorAll below is the only way to reliably find
    // whichever cell actually ended up last on screen.
    const lastCell = cv.inner.querySelectorAll('.cell-assistant');
    const lastSpark = lastCell.length ? lastCell[lastCell.length - 1].querySelector('.spark') : null;
    if (lastSpark) window.__kryexCompanion?.onHistoryLoaded(lastSpark);
    scrollToBottom(cv);

    // Restore the real context meter for this conversation — the session
    // file persists last_usage_input (ground-truth tokens from its last
    // actual API call), not a guess. Window comes from whichever model this
    // conversation is locked to (falls back to the currently active one).
    cv.ctxUsed = Number(data?.last_usage_input) || 0;
    const lockedModel = (window.__kryexModels || []).find(m => m.id === data?.model_id);

    // ── Do NOT clobber a learned window with the vendor's static claim ────
    // This line used to unconditionally reset ctxWindow to context_window_static
    // on every session activation. Reopening a Mistral session that had already
    // discovered ~173k snapped the denominator back to the advertised 128,000 —
    // visibly losing everything Kryex had measured, and (because ctxUsed is
    // restored from real usage) producing readings ABOVE 100% like "162k / 128k".
    //
    // The static value is only a provisional placeholder now: it seeds the bar
    // for the instant before the authoritative numbers arrive, and it is marked
    // unknown so renderCtxBar shows "finding limit" rather than presenting a
    // vendor guess as a measured limit. refreshBreakdown() below immediately
    // fetches the real state from the backend ledger.
    const provisional = lockedModel?.context_window
                     || lockedModel?.context_window_static
                     || activeModelWindow();
    if (!cv.ctxWindow || !cv.ctxWindowState) cv.ctxWindow = provisional;
    cv.ctxWindowState = '';            // unknown until the backend tells us
    cv.ctxWindowAuthoritative = false;
    if (cv === A()) {
      renderCtxBar();
      // Authoritative refresh: /code/memory/state returns window_state +
      // effective_window from the SAME ledger the dispatcher budgets against.
      window.__kryexRefreshCtxBreakdown?.();
    }
  }

  // Outer safety net. Every risky step inside _renderHistoricalConvInner
  // already has its own scoped try/catch (per message, per tool_use, per
  // tool_result, per diff reconstruction) so a bad entry anywhere in a
  // session's history degrades to "one thing logged and skipped" — but this
  // catches anything upstream of all of that (malformed subagent_runs data,
  // an unexpected shape in the payload itself, anything not yet anticipated).
  // Without it, that class of failure aborted the ENTIRE render before a
  // single message had been appended — cv.inner stayed exactly as cleared at
  // the top of the inner function, i.e. completely blank — and did so
  // identically on every reopen, since the same bad data on disk produces the
  // same crash every time. That is what "the whole session permanently
  // disappeared" actually was: not data loss, a render that never got past
  // its first line.
  // One pause between slices. Not setTimeout: a page in the background has
  // chained timers throttled to ~1/s, which would make a chat opened right
  // before switching away take ages. (While hidden it doesn't yield at all —
  // there's nobody to freeze for.)
  const _histYieldCh = new MessageChannel();
  const _histYieldQ = [];
  _histYieldCh.port1.onmessage = () => { const r = _histYieldQ.shift(); if (r) r(); };
  // (Not scheduler.yield either: its continuation jumps ahead of other
  // queued work, which is exactly what this pause is meant to let through.)
  function _histYield() {
    return new Promise((r) => { _histYieldQ.push(r); _histYieldCh.port2.postMessage(0); });
  }

  /* ── Long conversations open on their newest part ─────────────────────
     Drawing thousands of saved messages at once took tens of seconds (and
     the newest messages, the ones people continue from, came last). A
     conversation longer than HIST_WINDOW opens on its last ~HIST_WINDOW
     messages, starting at a turn boundary so that part is self-contained;
     scrolling to the top (or the "earlier messages" button) draws the
     previous HIST_CHUNK off-page and puts it above, keeping the reading
     position. Nothing is lost: it's all saved, and drawn when wanted. */
  const HIST_WINDOW = 180;
  const HIST_CHUNK = 200;
  const HIST_MIN_SPLIT = 80;   // never leave a tiny earlier part behind: draw it with the rest
  function _isHistTurnStart(m) {
    if (!m || m.role !== 'user' || m._display_only || m._nudge || m._bg_resume_marker) return false;
    if (!Array.isArray(m.content)) return true;
    return !m.content.length || !m.content.every(b => b?.type === 'tool_result');
  }
  // First index in [lo, hi) a part may start at: a prompt (or summary banner) or a model message -- its tool
  // results follow it, so the part still draws whole; a long tool-heavy turn may be split across two parts.
  // -1 when there is none.
  function _histBoundary(msgs, lo, hi) {
    for (let i = Math.max(0, lo); i < hi; i++) {
      const m = msgs[i];
      if (_isHistTurnStart(m) || (m?.role === 'assistant' && !m._display_only)) return i;
    }
    return -1;
  }
  function _histWindowStart(msgs) {
    const n = msgs.length;
    if (n <= HIST_WINDOW + HIST_MIN_SPLIT) return 0;
    const b = _histBoundary(msgs, n - HIST_WINDOW, n);
    return b < HIST_MIN_SPLIT ? 0 : b;
  }
  function _histChunkStart(msgs, to) {
    if (to <= HIST_CHUNK + HIST_MIN_SPLIT) return 0;
    const b = _histBoundary(msgs, to - HIST_CHUNK, to);
    return b <= HIST_MIN_SPLIT ? 0 : b;
  }
  function _histMoreLabel(n) { return `Show ${n.toLocaleString()} earlier message${n === 1 ? '' : 's'}`; }
  function _histMoreSentinel(cv, hidden) {
    const el = document.createElement('div');
    el.className = 'kx-hist-more';
    el.innerHTML = `<button type="button" class="kx-hist-more-btn"><svg class="ico ico-sm"><use href="#i-chevron-down"/></svg><span></span></button>`;
    el.querySelector('span').textContent = _histMoreLabel(hidden);
    el.querySelector('button').addEventListener('click', () => _loadEarlierHistory(cv));
    // Scrolled up to it: draw the next part on its own (no click needed). Not while it's still being laid out.
    try {
      const io = new IntersectionObserver((ents) => {
        if (ents.some(e => e.isIntersecting) && el.isConnected && cv === A() && !cv._histBuildingUI) _loadEarlierHistory(cv);
      }, { root: streamEl, rootMargin: '600px 0px 0px 0px' });
      io.observe(el);
      el._io = io;
    } catch { /* the button still works */ }
    return el;
  }
  // Draws the previous part off-page, in slices (the app stays responsive), then puts it above in one step,
  // keeping what was on screen exactly where it was. A stand-in conversation (`part` as its transcript) is what the
  // renderer draws into, so nothing live -- a streaming reply, a new prompt -- can land in it meanwhile.
  async function _loadEarlierHistory(cv) {
    const more = cv?._histMore;
    if (!more || more.loading || more.from <= 0) return;
    more.loading = true;
    const data = more.data;
    const msgs = Array.isArray(data?.display_messages) && data.display_messages.length
      ? data.display_messages : (Array.isArray(data?.messages) ? data.messages : []);
    const to = more.from;
    const from = _histChunkStart(msgs, to);
    const real = cv.inner;
    const sentinel = real.querySelector(':scope > .kx-hist-more');
    sentinel?.classList.add('loading');
    const part = document.createElement('div');
    part.className = 'stream-inner';
    const stand = Object.create(cv);
    stand.inner = part;
    stand._histBuildingUI = { stick: false };
    stand._histChunk = true;
    const gen = cv._histGen;
    try {
      await _renderHistoricalConvInner(stand, data, gen, { from, to });
    } catch (err) {
      warn(`_loadEarlierHistory: drawing messages ${from}-${to} failed — ${err?.message || err}`);
    }
    // The conversation was reloaded or replaced while this part was drawn: it belongs to nothing now.
    if (cv._histGen !== gen || cv.inner !== real || cv._histMore !== more) { more.loading = false; return; }
    sentinel?.classList.remove('loading');
    const shown = cv === A() && real.isConnected;
    const h0 = shown ? streamEl.scrollHeight : 0;
    const t0 = shown ? streamEl.scrollTop : 0;
    const frag = document.createDocumentFragment();
    while (part.firstChild) frag.appendChild(part.firstChild);
    if (sentinel && sentinel.parentElement === real) sentinel.after(frag); else real.prepend(frag);
    more.from = from;
    more.loading = false;
    if (from <= 0) {
      sentinel?._io?.disconnect();
      sentinel?.remove();
      cv._histMore = null;
    } else if (sentinel) {
      sentinel.querySelector('span').textContent = _histMoreLabel(from);
    }
    if (shown) {
      const prev = streamEl.style.scrollBehavior;
      streamEl.style.scrollBehavior = 'auto';
      streamEl.scrollTop = t0 + (streamEl.scrollHeight - h0);
      streamEl.style.scrollBehavior = prev;
    }
    window.dispatchEvent(new CustomEvent('kryex:history-extended', { detail: { convId: cv.convId, from } }));
    // Still at the top (a fast scroll, a tall screen): keep going.
    if (shown && from > 0 && streamEl.scrollTop < 600) setTimeout(() => _loadEarlierHistory(cv), 0);
  }
  // Everything drawn (search jumps, "find in chat"): draw what's still hidden, part by part.
  window.__kryexRevealAllHistory = async (convId) => {
    const cv = (convId && Store.get(convId)) || A();
    let guard = 1000;
    while (cv?._histMore && guard-- > 0) {
      const before = cv._histMore.from;
      if (cv._histMore.loading) { await new Promise(r => setTimeout(r, 50)); continue; }
      await _loadEarlierHistory(cv);
      if (cv._histMore && cv._histMore.from === before) break;   // nothing moved: stop rather than spin
    }
  };

  async function renderHistoricalConv(cv, data, opts) {
    // Never rebuild a conversation whose turn is streaming: clearing cv.inner
    // would take the live reply off screen while it keeps streaming into a
    // detached cell (the 2026-10-23 "whole screen refreshed mid-turn" bug).
    // Every caller defers instead; this is the backstop for any future one.
    if (cv?.running && !opts?.force) {
      warn(`renderHistoricalConv: refused for ${cv.convId} — a turn is streaming (refresh deferred)`);
      cv._diskRefreshPending = true;
      return;
    }
    const gen = cv._histGen = (cv._histGen || 0) + 1;
    let done;
    cv._histBuilding = new Promise((r) => { done = r; });
    // Off-screen rebuild (a refresh of a conversation that's already shown):
    // build into a fresh element and swap it in at the end, so the current
    // transcript stays visible -- and scrolled where it was -- until then.
    let swap = null;
    if (opts?.offscreen && cv.inner) {
      const shown = cv === A() && cv.inner.isConnected;
      swap = {
        shown,
        atBottom: shown ? isNearBottom() : !!cv.stickToBottom,
        top: shown ? streamEl.scrollTop : (cv.scrollTop || 0),
      };
      const fresh = document.createElement('div');
      fresh.className = 'stream-inner';
      cv.inner = fresh;
      // While building off screen, nothing may scroll the transcript that is
      // still on screen: the append helpers call scrollToBottom(cv), which
      // would yank the person's reading position to the bottom of the OLD
      // transcript. The swap below sets the real value from where they are.
      cv.stickToBottom = false;
    }
    let failed = false;
    try {
      await _renderHistoricalConvInner(cv, data, gen);
      settleTodoAfterHistory(cv);
      // A conversation that ENDS on an error (nothing after it) offers Retry, like it did live.
      if (cv._histTailErr && !cv.running) attachRetry(cv._histTailErr.card, cv._histTailErr.cell);
      cv._histTailErr = null;
    } catch (err) {
      failed = true;
      warn(`renderHistoricalConv: FATAL for ${cv?.convId} — ${err?.message || err}`);
    } finally {
      if (cv._histGen === gen) {
        // The OLD transcript was on screen the whole time: where the person
        // is reading it right now is the position to keep (they may have
        // scrolled while a long chat was being rebuilt).
        if (swap && swap.shown && cv === A() && !cv.inner.isConnected) {
          swap.atBottom = isNearBottom();
          swap.top = streamEl.scrollTop;
        }
        _endHistBuild(cv);
        if (swap) _swapInRefreshed(cv, swap);
        cv._histBuilding = null;
        if (failed && cv?.inner && !cv.inner.children.length) showEmptyState(cv);
      }
      done();
    }
  }
  function _swapInRefreshed(cv, keep) {
    if (cv !== A()) { cv.stickToBottom = !!keep.atBottom; return; }   // shown on its next activation (replaceChildren there)
    streamEl.replaceChildren(cv.inner);
    if (keep.atBottom) {
      cv.stickToBottom = true;
      jumpToBottom();
    } else {
      cv.stickToBottom = false;
      const prev = streamEl.style.scrollBehavior;
      streamEl.style.scrollBehavior = 'auto';
      streamEl.scrollTop = keep.top;
      streamEl.style.scrollBehavior = prev;
    }
    cv.scrollTop = streamEl.scrollTop;
    updateJumpBottomBtn();
  }

  // While a long chat is being built: the loading skeleton shows, the
  // half-built transcript stays hidden (visibility, so layout and
  // measurements stay normal) and nothing auto-scrolls; at the end it all
  // appears at once at the bottom, exactly as a one-shot render did.
  function _beginHistBuild(cv) {
    if (!cv?.inner) return;
    // A reload of the same chat mid-build keeps the first build's saved
    // scroll state; it only needs its skeleton back (the reload cleared it).
    if (!cv._histBuildingUI) {
      cv._histBuildingUI = { stick: cv.stickToBottom };
      cv.stickToBottom = false;
    }
    if (cv.inner.querySelector(':scope > .kx-hist-overlay')) return;
    const sk = document.createElement('div');
    sk.className = 'kx-hist-overlay';
    sk.innerHTML = HIST_SKEL_HTML;
    cv.inner.classList.add('kx-hist-building');
    cv.inner.prepend(sk);
  }
  function _endHistBuild(cv) {
    const ui = cv?._histBuildingUI;
    if (!ui) return;
    cv._histBuildingUI = null;
    cv.inner.querySelector(':scope > .kx-hist-overlay')?.remove();
    cv.inner.classList.remove('kx-hist-building');
    cv.stickToBottom = ui.stick;
    if (cv === A() && cv.stickToBottom) jumpToBottom();
    if (cv === A()) updateJumpBottomBtn();
  }

  /* ── Autonomous background-job resume — polling for the report-back ────
     Real, confirmed gap this closes: a background job finishing used to do
     nothing but write a history record — nobody was ever told. The backend
     (code_agent.py's _run_autonomous_resume) now wakes itself up, writes a
     plain report into the conversation that spawned the job, and records a
     notification (POST /code/resume_notifications). No new transport is
     needed for the frontend to find out — a 3s poll here (same cadence as
     every other pane's own poller in this app) is imperceptibly different
     from a push to a human, and reuses the existing session-list dot
     (__kryexSetSessionStatus) and OS-notification (window.kryex.notify)
     mechanisms already built for approval-needed. Runs unconditionally,
     independent of which pane/conversation is open — the whole point is
     finding out about a conversation that ISN'T currently on screen. */
  let _bgResumeSince = 0;
  async function bgResumePollTick() {
    try {
      const { body } = await window.__rpc('POST', '/code/resume_notifications', { since: _bgResumeSince });
      const items = body?.notifications || [];
      if (body?.server_time) _bgResumeSince = body.server_time;
      if (body?.app_version?.version) window.__kryexOnPushedVersion?.(body.app_version.version);   // app-update.js
      // A refresh put off earlier (a turn was streaming / the person was
      // typing) is retried on every tick until the conversation is idle.
      for (const c of Store.all()) if (c._diskRefreshPending) scheduleDiskRefresh(c, 'deferred');
      if (!items.length) return;
      for (const n of items) {
        const cv = Store.get(n.conv_id);
        if (cv && A() === cv) {
          // Already looking at this exact conversation. Real, live incident
          // (2026-10-23): this used to reload + re-render the whole
          // transcript right away -- in the middle of the person's own
          // streaming turn. The screen "refreshed like a new window", scroll
          // jumped to the top, and the live reply kept streaming into a cell
          // that was no longer on screen. Now: never while a turn streams or
          // the person is typing (the live stream is the truth); when idle,
          // a scroll-preserving refresh (see scheduleDiskRefresh).
          scheduleDiskRefresh(cv, 'bg_resume');
        } else {
          // Not on screen: refresh it silently -- its next activation loads
          // it from disk again (unless a turn is streaming in it).
          if (cv) markStaleFromDisk(cv);
          // Not currently looking at it (different conversation open, or
          // none) — flip the sidebar dot and page the user the same way an
          // approval-needed event already does; the existing
          // onNotificationClicked handler above activates the right
          // conversation on click with no changes needed here.
          window.__kryexSetSessionStatus?.(n.conv_id, 'attention');
          // Same fix as notifyTurnFinished/notifyApprovalNeeded above: the
          // title used to be the raw session prompt (cv?.title) instead of
          // saying what happened — a background job either finished clean
          // or it didn't, and that's what belongs in the title.
          const bgOk = !n.status || n.status === 'done' || n.status === 'exited';
          osNotify({
            title: bgOk ? 'Kryex — Background job completed' : 'Kryex — Background job failed',
            body: `${n.command || 'Job'} — ${n.status || 'done'}.`,
            detail: { type: 'bg_resume', convId: n.conv_id },
          });
        }
      }
      window.__kryexReloadSessions?.();
    } catch (e) { warn(`bg resume poll failed — ${e.message}`); }
  }
  setInterval(bgResumePollTick, 3000);
  window.__kryexBgResumePollTick = bgResumePollTick;   // for the UI probe

  /* ── Refreshing a conversation from disk without disturbing the screen ──
     The one rule: the conversation on screen is never re-rendered while a
     turn is streaming in it, while its history is still being built, or
     while the person is typing. Such a refresh is remembered
     (cv._diskRefreshPending) and retried by the 3 s poll above once the
     conversation is idle. When it does run, the transcript is rebuilt off
     screen and swapped in at the end, keeping the reading position: still
     at the bottom if the person was at the bottom, otherwise exactly where
     they were -- never a blank pane, a skeleton, or a jump to the top. */
  let _lastTypedAt = 0;
  textarea?.addEventListener('input', () => { _lastTypedAt = Date.now(); });
  function userIsTyping() {
    return !!textarea && document.activeElement === textarea && Date.now() - _lastTypedAt < 2500;
  }
  function convBusyForRefresh(cv) {
    return !!(cv.running || cv.stopping || cv._histBuilding || cv._diskRefreshing);
  }
  function markStaleFromDisk(cv) {
    if (!cv) return;
    if (cv === A()) { scheduleDiskRefresh(cv, 'stale'); return; }
    if (cv.running || cv._histBuilding) { cv._diskRefreshPending = true; return; }
    // Background conversation: nothing is drawn now; its next activation
    // reloads it from disk (activate()'s !hydrated path).
    if (cv.claimed) { cv.hydrated = false; cv._diskRefreshPending = false; }
  }
  async function scheduleDiskRefresh(cv, reason) {
    if (!cv) return;
    if (cv !== A()) {
      if (cv._diskRefreshPending && !cv.running && !cv._histBuilding) markStaleFromDisk(cv);
      return;
    }
    if (convBusyForRefresh(cv) || userIsTyping()) {
      if (!cv._diskRefreshPending) log(`disk refresh of ${cv.convId} deferred (${reason}): ` +
        `${cv.running ? 'turn streaming' : cv._histBuilding ? 'history building' : cv._diskRefreshing ? 'refresh running' : 'typing'}`);
      cv._diskRefreshPending = true;
      return;
    }
    cv._diskRefreshPending = false;
    cv._diskRefreshing = true;
    try {
      const { body } = await window.__rpc('POST', '/code/sessions/load', { conv_id: cv.convId });
      // Re-checked after the fetch: a turn may have started meanwhile.
      if (cv.running || cv._histBuilding || A() !== cv) { cv._diskRefreshPending = true; return; }
      if (!body || (!Array.isArray(body.display_messages) && !Array.isArray(body.messages))) return;
      await renderHistoricalConv(cv, body, { offscreen: true, reason });
      log(`disk refresh of ${cv.convId} applied (${reason})`);
    } catch (e) {
      warn(`disk refresh of ${cv.convId} failed — ${e?.message || e}`);
    } finally {
      cv._diskRefreshing = false;
    }
  }
  window.__kryexScheduleDiskRefresh = (convId, reason) => scheduleDiskRefresh(Store.get(convId), reason || 'external');

  /* ── Governed calls held for an admin's approval (held_calls.py) ─────────
     The backend follows each held call (live push + its own checks, kept on
     disk). This half shows "Waiting for admin approval" in the conversation
     and, once decided, continues the conversation by itself: right away when
     it's open and idle, after the current turn (and anything the person
     queued) when one is running, and when the person opens it otherwise —
     paging them if it isn't on screen. Each decision continues once (ack). */
  const _heldNotified = new Set();
  const _heldContinuing = new Set();

  function heldDecisionText(text) {
    const m = /Your admin (APPROVED|DENIED) the held (?:call|action) \((.*?)\)\. /s.exec(text || '');
    if (!m) return { ok: true, label: 'Admin decided a held action — continuing' };
    return m[1] === 'APPROVED'
      ? { ok: true, label: `Admin approved: ${m[2]} — continuing` }
      : { ok: false, label: `Admin denied: ${m[2]}` };
  }

  // Between two prompts that have nothing saved in between (a turn that
  // ended before any reply was recorded -- e.g. one saved before soft
  // messages were persisted): says so, instead of letting the next answer
  // read as the reply to both.
  function appendNoReplyNote(cv) {
    const d = document.createElement('div');
    d.className = 'turn-noreply';
    d.textContent = 'No reply was saved for this message.';
    cv.inner.appendChild(d);
  }

  function appendHeldDecisionLine(cv, text) {
    clearEmptyState(cv);
    const d = heldDecisionText(text);
    const b = document.createElement('div');
    b.className = 'mem-card done held-decision';
    b.innerHTML = `<div class="mem-row"><svg class="ico ico-sm mem-ico"><use href="#${d.ok ? 'i-check' : 'i-lock'}"/></svg>
      <span class="mem-text"></span></div>`;
    b.querySelector('.mem-text').textContent = d.label;
    cv.inner.appendChild(b);
  }

  function syncHeldRow(cv, pending) {
    if (!cv?.inner) return;
    // Found in the transcript every time (not only the remembered element): a
    // re-render can leave a copy behind, and a stale row must never linger.
    const rows = [...cv.inner.querySelectorAll('.held-row')];
    if (!pending.length) { rows.forEach((r) => r.remove()); cv.heldRowEl = null; return; }
    rows.slice(1).forEach((r) => r.remove());
    let row = rows[0] || null;
    if (!row) {
      row = document.createElement('div');
      row.className = 'bg-task-row held-row';
      row.innerHTML = `<span class="bg-task-label"></span> <button class="held-withdraw" type="button">Withdraw</button>`;
      row.querySelector('.held-withdraw').addEventListener('click', async () => {
        const ids = (cv.heldPendingIds || []);
        for (const id of ids) {
          try { await window.__rpc('POST', '/code/held_calls', { action: 'withdraw', id }); } catch { /* next tick shows the truth */ }
        }
        heldCallsTick();
      });
    }
    cv.heldRowEl = row;
    cv.heldPendingIds = pending.map((h) => h.id);
    row.querySelector('.bg-task-label').textContent = pending.length === 1
      ? `Waiting for admin approval · ${pending[0].desc} · continues by itself when decided`
      : `${pending.length} actions waiting for admin approval · continues by itself when decided`;
    row.title = pending.map((h) => h.desc).join('\n');
    cv.inner.appendChild(row);
    if (A() === cv && cv.stickToBottom) scrollToBottom(cv);
  }

  async function continueHeld(cv, h) {
    if (_heldContinuing.has(h.id)) return;
    _heldContinuing.add(h.id);
    try {
      // Acked first: a crash or reload mid-turn must never continue it twice
      // (the continuation message is saved with the turn either way).
      await window.__rpc('POST', '/code/held_calls', { action: 'ack', id: h.id });
      appendHeldDecisionLine(cv, h.continue_text);
      runTurn(cv, h.continue_text, '', null, { skipUserCell: true });
    } catch (e) {
      _heldContinuing.delete(h.id);
      warn(`held call continue failed — ${e.message}`);
    }
  }

  async function heldCallsTick() {
    if (!window.__rpc) return;
    let items;
    try {
      const { body } = await window.__rpc('POST', '/code/held_calls', {});
      items = body?.items || [];
    } catch { return; }
    const byConv = new Map();
    for (const h of items) {
      if (!h.conv_id) continue;
      if (!byConv.has(h.conv_id)) byConv.set(h.conv_id, []);
      byConv.get(h.conv_id).push(h);
    }
    // Rows: every loaded conversation shows its own pending ones (or none).
    for (const cv of (Store.all?.() || [])) {
      syncHeldRow(cv, (byConv.get(cv.convId) || []).filter((h) => h.status === 'pending'));
    }
    for (const [convId, list] of byConv) {
      for (const h of list) {
        if (h.status === 'pending' || !h.continue_text) continue;
        const cv = Store.get(convId);
        if (cv && A() === cv) {
          if (!cv.running && !(cv.messageQueue || []).length) await continueHeld(cv, h);
          continue;     // running: after this turn (and anything queued)
        }
        if (!_heldNotified.has(h.id)) {
          _heldNotified.add(h.id);
          window.__kryexSetSessionStatus?.(convId, 'attention');
          const d = heldDecisionText(h.continue_text);
          osNotify({
            title: d.ok ? 'Kryex — Admin approved' : 'Kryex — Admin denied',
            body: `${h.desc}${d.ok ? ' — open the conversation to continue.' : ''}`,
            detail: { type: 'held_call', convId },
          });
        }
      }
    }
  }
  setInterval(heldCallsTick, 3000);

  /* ── Inline "N running task(s)" row — real user feedback: this used to
     be pinned in a fixed spot above the composer, a "permanent place" that
     was explicitly wrong; it belongs in the conversation transcript
     itself, right below the most recently completed turn's own meta line,
     scrolling away with everything else. Called from panels.js's
     bgChipSync with whatever /code/processes/list just returned for ONE
     SPECIFIC conv_id (already session-scoped server-side — see
     handle_processes_list). Each conversation has its own `cv.inner` DOM
     tree, kept even while a different conversation is on screen, so this
     never needs to hide/show based on which conv is active — writing to
     cv.inner for conv A can never leak into conv B's own tree, they're
     simply different nodes. */
  window.__kryexSyncBgTaskInline = (processes, convId) => {
    // Real, live report: this has failed to appear at all across multiple
    // rounds of fixes to the DATA side (session-scoping, the poll's own
    // skip condition) — logged loudly at every step here so the NEXT
    // failure shows exactly which link in the chain broke (never even
    // called; convId/cv missing; runningCount computed as 0 when it
    // shouldn't be; or the row genuinely created/appended but not VISIBLE,
    // which would point at CSS/layout instead of this function).
    try { window.__kryexOnBgLiveness?.(processes || []); } catch (e) { warn?.(`bg liveness: ${e?.message || e}`); }
    if (!convId) { log(`bgTaskInline: called with no convId — nothing to do`); return; }
    const cv = Store.get(convId);
    if (!cv || !cv.inner) {
      log(`bgTaskInline: convId=${convId} but Store.get() returned ${cv ? 'a cv with no .inner' : 'nothing'} — cannot render`);
      return;
    }
    const runningCount = (processes || []).filter(p => p.status === 'running').length;
    log(`bgTaskInline: convId=${convId} activeConv=${A() === cv} processes=${(processes || []).length} running=${runningCount}`);
    if (!runningCount) {
      cv.bgTaskRowEl?.remove();
      cv.bgTaskRowEl = null;
      return;
    }
    // Not while its transcript is being (re)built: the row would land in
    // the middle of the history being drawn. The next 3 s tick re-adds it.
    if (cv._histBuilding) return;
    let row = cv.bgTaskRowEl;
    // contains(), not isConnected: a background conversation's transcript is
    // detached from the page, so isConnected was always false there and a
    // NEW row was added on every 3 s tick ("2 running tasks" stacking up).
    if (!row || !cv.inner.contains(row)) {
      row?.remove();
      row = document.createElement('button');
      row.className = 'bg-task-row';
      row.title = 'Background tasks';
      // Real user feedback: remove the dot entirely, not just its pulse
      // (already de-animated earlier) — plain text only, no fancy colour.
      row.innerHTML = `<span class="bg-task-label"></span>`;
      row.addEventListener('click', () => window.__kryexTogglePane?.('processes'));
      cv.bgTaskRowEl = row;
    }
    row.querySelector('.bg-task-label').textContent =
      `${runningCount} running task${runningCount === 1 ? '' : 's'}`;
    // Always re-append (a no-op move if already last) — keeps it trailing
    // whichever turn is currently the newest, even after another turn
    // completes further down while the job is still running.
    cv.inner.appendChild(row);
    log(`bgTaskInline: row appended to cv.inner (connected=${row.isConnected}, ` +
        `cv.inner.children=${cv.inner.children.length}, is-active-conv=${A() === cv})`);
    if (A() === cv && cv.stickToBottom) scrollToBottom(cv);
  };
})();
