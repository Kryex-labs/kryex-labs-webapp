/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Dock panel content: compression history + background processes.

   These render INSIDE the unified dock (#pane-memory / #pane-processes,
   toggled via window.__kryexTogglePane from prototype.js) — the same
   mechanism Browser/Terminal already use, not a separate floating panel.
   Wired to the actual backend:
     POST /code/memory/state        → current summary + round-by-round history
     POST /code/memory/edit_summary → edit the live working summary
     POST /code/memory/edit_notes   → edit the agent's working notes (kept word for word through compression)
     POST /code/processes/list      → active background jobs
     POST /code/processes/kill      → stop one
     POST /code/bg/output           → live output tail while a job is expanded

   No-ops entirely outside Electron.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const HAS_HOST = typeof window.kryex !== 'undefined';
  if (!HAS_HOST) return;

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const log = (m) => window.kryex.log('info', `[panels] ${m}`);
  const warn = (m) => window.kryex.log('warn', `[panels] ${m}`);

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  const fmtTokens = (n) => window.__kryexFmtTokens ? window.__kryexFmtTokens(n) : String(Math.round(Number(n) || 0));
  function timeAgo(iso) {
    if (!iso) return '';
    const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 90) return `${Math.round(s)}s ago`;
    if (s < 3600) return `${Math.round(s / 60)}m ago`;
    if (s < 86400) return `${Math.round(s / 3600)}h ago`;
    return `${Math.round(s / 86400)}d ago`;
  }

  /* ═══ Compression history pane ═════════════════════════════════════════ */
  const cpList = $('#cp-list');
  let cpMemState = null;   // last /code/memory/state response — reused by the edit modal
  // Captured once when the pane opens (or the session changes) and reused
  // through the whole open→edit→save→reload lifecycle. Previously re-read
  // window.__kryexCurrentConvId() fresh at SAVE time — if the user switched
  // sessions while the panel/edit modal was open, the edit silently saved
  // against the WRONG (now-current) conversation, and reopening the panel
  // for the conversation you actually meant to edit showed it unchanged.
  let cpConvId = null;

  // Titlebar state dot (#open-compression-panel) — "this conversation has
  // compression history," independent of whether the memory pane is
  // currently open. cpLoad() already fetches /code/memory/state on every
  // conv switch when the pane happens to be open; { silent: true } reuses
  // that exact call to ALSO keep the dot current when it's closed, without
  // touching cpList's markup — one call serves both purposes instead of
  // two separate fetches racing each other.
  function cpUpdateDot(body) {
    const btn = $('#open-compression-panel');
    if (!btn) return;
    const hasHistory = !!(body && (body.has_summary || body.working_notes || (body.compression_history || []).length));
    btn.classList.toggle('has-state', hasHistory);
  }

  function cpLoadForCurrentSession(opts) {
    cpConvId = window.__kryexCurrentConvId?.() || null;
    if (!cpConvId) {
      cpUpdateDot(null);
      if (!opts?.silent) cpList.innerHTML = `<div class="side-panel-empty">Open a session first — compression history is per-conversation.</div>`;
      return;
    }
    cpLoad(cpConvId, opts);
  }

  async function cpLoad(convId, opts) {
    if (!opts?.silent) cpList.innerHTML = `<div class="side-panel-empty">Loading…</div>`;
    try {
      const { body } = await window.__rpc('POST', '/code/memory/state', { conv_id: convId });
      cpMemState = body;
      cpUpdateDot(body);
      if (!opts?.silent) cpRender(body);
    } catch (e) {
      cpUpdateDot(null);
      warn(`memory/state failed — ${e.message}`);
      if (!opts?.silent) cpList.innerHTML = `<div class="side-panel-empty">Could not load — ${escapeHtml(e.message)}</div>`;
    }
  }

  // The summary as the person wants to read it: without the "[COMPRESSED MEMORY …]" wrapper and without the blocks
  // kept word for word (listed separately below the notes).
  const CARRY_HEADS = ['[WORKING NOTES', '[CURRENT TASK PLAN', '[WHAT THE PERSON ASKED FOR'];
  function summaryBody(t) {
    let s = String(t || '').replace(/^\[COMPRESSED MEMORY[^\]]*\]\s*/, '').replace(/\s*\[END OF COMPRESSED MEMORY[^\]]*\]\s*$/, '');
    const cut = CARRY_HEADS.map((h) => s.indexOf(h)).filter((i) => i >= 0);
    if (cut.length) s = s.slice(0, Math.min(...cut));
    return s.trim();
  }
  function carried(t) {
    const s = String(t || '');
    return { notes: s.includes(CARRY_HEADS[0]), plan: s.includes(CARRY_HEADS[1]), asks: s.includes(CARRY_HEADS[2]) };
  }

  function cpRender(s) {
    const rounds = [...(s.compression_history || [])].reverse();   // latest first
    let html = '';

    // Working notes — what the agent keeps for a long task (goal, decisions, next steps). Compression carries them
    // over word for word, so this is the part of its memory that never gets paraphrased. The person can correct them.
    // Always shown: when the agent hasn't written notes yet, say what they are and let the person write them.
    const notes = s.working_notes || '';
    html += notes ? `<div class="sp-row">
        <div class="sp-row-head"><span class="sp-row-title">Working notes</span>
          <span class="sp-row-badge">kept word for word</span></div>
        <div class="sp-row-stats cp-notes-preview">${escapeHtml(notes.slice(0, 420))}${notes.length > 420 ? '…' : ''}</div>
        <div class="sp-row-actions"><button class="btn btn-outline btn-sm" id="cp-notes-open">View &amp; edit</button></div>
      </div>` : `<div class="sp-row cp-notes-empty">
        <div class="sp-row-head"><span class="sp-row-title">Working notes</span><span class="sp-row-badge">none yet</span></div>
        <div class="sp-row-stats">On a long task Kryex writes down the goal, your decisions, what's done and what's next. These notes are never summarised away. You can write or correct them yourself.</div>
        <div class="sp-row-actions"><button class="btn btn-outline btn-sm" id="cp-notes-open">Write notes</button></div>
      </div>`;

    // Current working summary — the ONE live, editable summary. Distinct from
    // the round records below: compression folds each round INTO this same
    // summary, so "which round" isn't really editable, only "the current one".
    if (s.has_summary) {
      const body = summaryBody(s.summary_text);
      const kept = carried(s.summary_text);
      const keptList = [kept.asks && 'your requests', kept.plan && 'the task plan', kept.notes && 'the working notes'].filter(Boolean);
      html += `<div class="sp-row">
        <div class="sp-row-head"><span class="sp-row-title">Current working summary</span>
          <span class="sp-row-badge">${fmtTokens(s.summary_tokens_est)} tokens</span></div>
        <div class="sp-row-stats cp-summary-preview">${escapeHtml(body.slice(0, 260))}${body.length > 260 ? '…' : ''}</div>
        ${keptList.length ? `<div class="sp-row-stats cp-kept"><svg class="ico ico-xs"><use href="#i-check"/></svg> Kept word for word with it: ${escapeHtml(keptList.join(', '))}</div>` : ''}
        <div class="sp-row-actions"><button class="btn btn-outline btn-sm" id="cp-edit-open">Edit</button></div>
      </div>`;
    }

    if (!rounds.length) {
      html += `<div class="side-panel-empty">${s.has_summary || s.working_notes ? '' : 'No compressions yet for this conversation. Auto-compression kicks in when the model approaches its context limit — or force one from the composer’s context meter.'}</div>`;
    } else {
      html += `<div class="sp-row-stats" style="margin:0 0 8px 2px;text-transform:uppercase;letter-spacing:.05em;font-weight:600;color:var(--text-4)">Rounds · ${rounds.length}</div>`;
      rounds.forEach((r, i) => {
        html += `<div class="sp-row sp-row-clickable" data-round-idx="${i}" role="button" tabindex="0">
          <div class="sp-row-head">
            <span class="sp-row-title">Round ${rounds.length - i}</span>
            ${i === 0 ? '<span class="sp-row-badge">LATEST</span>' : ''}
            <span class="sp-row-time">${timeAgo(r.ts)}</span>
          </div>
          <div class="sp-row-stats">
            <span><b>${r.compressed_turns}</b> turns compressed</span>
            <span><b>${r.pinned_kept}</b> pinned kept</span>
            <span><b>${fmtTokens(r.input_tokens_before)}</b> → <b>${fmtTokens(r.est_input_tokens_after)}</b> tokens</span>
          </div>
        </div>`;
      });
    }
    cpList.innerHTML = html;
    $('#cp-edit-open')?.addEventListener('click', cpOpenEdit);
    $('#cp-notes-open')?.addEventListener('click', cpOpenNotes);
    $$('.sp-row-clickable', cpList).forEach(row => {
      const openRound = () => cpOpenRound(rounds[+row.dataset.roundIdx], rounds.length - +row.dataset.roundIdx);
      row.addEventListener('click', openRound);
      row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openRound(); } });
    });
  }

  /* ── Round view — read-only snapshot of what a past round compressed ─── */
  function cpOpenRound(r, roundNum) {
    if (!r) return;
    $('#cp-round-title').textContent = `Round ${roundNum}`;
    $('#cp-round-meta').textContent =
      `${r.compressed_turns} turns compressed · ${r.pinned_kept} pinned kept · ` +
      `${fmtTokens(r.input_tokens_before)} → ${fmtTokens(r.est_input_tokens_after)} tokens · ${timeAgo(r.ts)}`;
    $('#cp-round-text').value = r.summary_text || '(no summary text saved for this round)';
    $('#cp-round-scrim').classList.add('open');
  }
  function cpCloseRound() { $('#cp-round-scrim').classList.remove('open'); }

  function cpOpenEdit() {
    if (!cpMemState?.has_summary || !cpConvId) return;
    $('#cp-edit-text').value = cpMemState.summary_text || '';
    $('#cp-edit-msg').textContent = '';
    $('#cp-edit-scrim').classList.add('open');
    $('#cp-edit-text').focus();
  }
  function cpCloseEdit() { $('#cp-edit-scrim').classList.remove('open'); }

  async function cpSaveEdit() {
    if (!cpConvId) return;
    const text = $('#cp-edit-text').value;
    const btn = $('#cp-edit-save');
    const msg = $('#cp-edit-msg');
    btn.disabled = true; btn.textContent = 'Saving…';
    try {
      const { body } = await window.__rpc('POST', '/code/memory/edit_summary', { conv_id: cpConvId, new_summary_text: text });
      if (!body?.saved) {
        msg.textContent = body?.error || 'Save failed'; msg.className = 'sp-edit-msg err';
        return;
      }
      msg.textContent = 'Saved'; msg.className = 'sp-edit-msg ok';
      log(`summary edited — ${body.summary_tokens_est} tokens`);
      setTimeout(() => { cpCloseEdit(); cpLoad(cpConvId); }, 400);
    } catch (e) {
      msg.textContent = `Save failed — ${e.message}`; msg.className = 'sp-edit-msg err';
    } finally {
      btn.disabled = false; btn.textContent = 'Save';
    }
  }

  /* ── Working notes editor ─────────────────────────────────────────────── */
  const NOTES_TEMPLATE = '## Goal\n\n## Constraints and decisions\n- \n\n## Key files\n- \n\n## Done\n- \n\n## Next\n- \n';
  function cpOpenNotes() {
    if (!cpConvId) return;
    $('#cp-notes-text').value = cpMemState?.working_notes || NOTES_TEMPLATE;
    $('#cp-notes-msg').textContent = '';
    $('#cp-notes-scrim').classList.add('open');
    $('#cp-notes-text').focus();
  }
  function cpCloseNotes() { $('#cp-notes-scrim').classList.remove('open'); }
  async function cpSaveNotes() {
    if (!cpConvId) return;
    const btn = $('#cp-notes-save'), msg = $('#cp-notes-msg');
    btn.disabled = true; btn.textContent = 'Saving…';
    try {
      const raw = $('#cp-notes-text').value;
      const { body } = await window.__rpc('POST', '/code/memory/edit_notes', { conv_id: cpConvId, notes: raw.trim() === NOTES_TEMPLATE.trim() ? '' : raw });
      if (!body?.saved) { msg.textContent = body?.error || 'Save failed'; msg.className = 'sp-edit-msg err'; return; }
      msg.textContent = 'Saved — Kryex will use these from your next message'; msg.className = 'sp-edit-msg ok';
      setTimeout(() => { cpCloseNotes(); cpLoad(cpConvId); }, 700);
    } catch (e) {
      msg.textContent = `Save failed — ${e.message}`; msg.className = 'sp-edit-msg err';
    } finally {
      btn.disabled = false; btn.textContent = 'Save';
    }
  }
  $('#cp-notes-cancel')?.addEventListener('click', cpCloseNotes);
  $('#cp-notes-save')?.addEventListener('click', cpSaveNotes);
  $('#cp-notes-scrim')?.addEventListener('click', (e) => { if (e.target.id === 'cp-notes-scrim') cpCloseNotes(); });
  // Live: the agent just saved new notes (working_notes_update). Refresh the pane / its dot for that conversation.
  window.__kryexWorkingNotesUpdate = (convId) => {
    if (!convId || convId !== (window.__kryexCurrentConvId?.() || null)) return;
    if ($('#cp-notes-scrim')?.classList.contains('open')) return;   // never yank text from under someone editing
    cpLoadForCurrentSession({ silent: !window.__kryexPaneVisible?.('memory') });
  };

  $('#cp-edit-cancel')?.addEventListener('click', cpCloseEdit);
  $('#cp-edit-save')?.addEventListener('click', cpSaveEdit);
  $('#cp-edit-scrim')?.addEventListener('click', (e) => { if (e.target.id === 'cp-edit-scrim') cpCloseEdit(); });

  $('#cp-round-close')?.addEventListener('click', cpCloseRound);
  $('#cp-round-scrim')?.addEventListener('click', (e) => { if (e.target.id === 'cp-round-scrim') cpCloseRound(); });

  /* ═══ Background processes pane ═══════════════════════════════════════ */
  const ppList = $('#pp-list');
  let ppPollTimer = null;
  let ppExpanded  = null;    // job_id currently expanded, or null
  let ppOutputTimer = null;
  // PER-JOB, not a single shared variable — a real, separate bug fixed
  // alongside the "content disappears" one: a single shared since-index
  // meant expanding job B after collapsing job A resumed from A's
  // leftover offset, not from B's own start.
  let ppSinceIndexByJob = new Map();   // jobId -> next output index to fetch from
  let ppOutputBuffers = new Map();     // jobId -> accumulated output text, survives poll-driven DOM rebuilds
  let ppCommandsByJob = new Map();     // jobId -> full command text, for the expanded detail's command block
  let ppLivenessByJob = new Map();     // jobId -> liveness {state, cpu_pct, quiet_sec, reason, children} (running jobs)
  let ppFinishedOpen = false;   // collapsible "Finished N" section state, persists across re-renders

  /* ── Background-task status row ───────────────────────────────────────
     Real user feedback, three times now: the OLD design was a permanently
     cyan-tinted "background" bubble in the chat transcript (a standing
     alert even with nothing running); the SECOND was a chip fused into the
     composer bar (read as part of model selection); the THIRD (removed
     here) was its own row pinned directly above the composer — still a
     "permanent place" the user explicitly said was wrong. It belongs
     INLINE in the conversation itself, right below the most recently
     completed turn's own meta line ("17s · 44 tokens" row), so it scrolls
     away with the rest of the transcript like anything else instead of
     sitting fixed in one spot forever. That placement needs the actual
     turn-cell/DOM structure, which lives in stream.js's closure, not
     here — this file only keeps the polling (unchanged cadence/skip-when-
     pane-open logic) and hands the result to
     window.__kryexSyncBgTaskInline(processes, convId), which owns the
     actual DOM placement. Also no longer shows/hides an "open" accent
     state — matches "no fancy colour", the reference design never had one
     either. */
  let bgChipPollTimer = null;

  function bgChipSync(processes, convId) {
    const runningCount = (processes || []).filter(p => p.status === 'running').length;
    log(`bgChipSync: ${processes?.length ?? 0} total process(es), ${runningCount} running`);
    window.__kryexSyncBgTaskInline?.(processes || [], convId || '');
  }

  function bgChipSyncOpenState() {
    // No-op — the inline row has no distinct "pane open" visual state
    // (matches "no fancy colour"). Kept as a stub so its existing call
    // site (the kryex:pane-toggled listener below) needs no change.
  }

  async function bgChipTick() {
    // Deliberately UNCONDITIONAL now — real, live bug: this used to skip
    // itself whenever window.__kryexPaneVisible('processes') looked true,
    // trusting ppLoad's own poll to cover that case instead. That
    // visibility check reads an inline style set by the DOCK/COLUMN
    // collapse logic, not necessarily this pane's own toggle — once a pane
    // had been opened even briefly, this could keep reporting "visible"
    // long after it was actually closed, permanently starving this poll
    // and leaving the inline running-task row never created (real report:
    // started a background job, watched a whole reply/completion cycle,
    // never once saw "N running task(s)" appear). The redundant fetch this
    // reintroduces while the pane genuinely IS open is one extra harmless
    // request every 3s, a much smaller cost than the row silently never
    // working at all.
    try {
      const convId = window.__kryexCurrentConvId?.() || '';
      const { body } = await window.__rpc('POST', '/code/processes/list', { conv_id: convId });
      bgChipSync(body?.processes || [], convId);
    } catch (e) { warn(`bgChipTick: processes/list failed — ${e.message}`); }
  }

  // THE BUG THIS FIXES (real, live, confirmed via console): this line
  // referenced `bgChip`, a standalone background-task chip element that
  // was removed in favor of the inline row (window.__kryexSyncBgTaskInline,
  // synced by bgChipSync above — see bgChipSyncOpenState's own "no fancy
  // colour" stub comment, from the same incomplete refactor) — but this
  // one leftover reference was never deleted. `bgChip` was never declared
  // ANYWHERE in this file, and optional chaining does NOT protect against
  // a genuinely undeclared variable (only against null/undefined VALUES) —
  // referencing it at all threw a real, uncaught ReferenceError the
  // instant this script ran, which silently aborted EVERY SINGLE LINE
  // after it in this file, including the Compression history and 3-dot
  // "More" button bindings much further down. That's why those two
  // specifically looked "unclickable": their listeners were never
  // attached in the first place. Terminal/Browser are wired in a
  // different file (prototype.js) and were never affected.
  // Clicking to open the processes pane already works via the dock menu's
  // own "Background tasks" item (see the pop-item action==='processes'
  // handler further down), so nothing is lost by removing this dead line.
  bgChipTick();
  bgChipPollTimer = setInterval(bgChipTick, 3000);

  function ppStart() {
    ppLoad();
    if (!ppPollTimer) ppPollTimer = setInterval(ppLoad, 3000);
  }
  function ppStop() {
    if (ppPollTimer) { clearInterval(ppPollTimer); ppPollTimer = null; }
    ppStopOutputPoll();
  }

  async function ppLoad() {
    try {
      // Session-scoped — real, live bug: with no conv_id, this panel showed
      // EVERY conversation's background jobs combined ("5 tasks" that were
      // really 3+1+1 from unrelated sessions). See handle_processes_list's
      // own docstring for the backend half of this fix.
      const convId = window.__kryexCurrentConvId?.() || '';
      const { body } = await window.__rpc('POST', '/code/processes/list', { conv_id: convId });
      const list = body?.processes || [];
      // Real, live report: the panel opened showing real data, then
      // shortly after started "disappearing," rendering as bare unstyled
      // elements. Logged here so a genuine empty/inconsistent poll
      // response is visible in the log instead of only inferred from a
      // screenshot — if a poll after the first one comes back empty or
      // shaped differently, this line shows it happening in real time.
      log(`ppLoad: poll returned ${list.length} process(es) — ${JSON.stringify(list.map(p => ({ id: p.job_id, status: p.status })))}`);
      ppRender(list, convId);
    } catch (e) {
      warn(`processes/list failed — ${e.message}`);
    }
  }

  // "09s" / "1m 52s" — matches the reference design's own elapsed format
  // exactly (zero-padded seconds, minutes only once past 60s).
  function fmtElapsed(s) {
    s = Math.max(0, Math.round(s || 0));
    if (s < 60) return `${String(s).padStart(2, '0')}s`;
    const m = Math.floor(s / 60), r = s % 60;
    return `${m}m ${String(r).padStart(2, '0')}s`;
  }

  function ppRow(p, isRunning) {
    // Deliberately plain — real user feedback: "no fancy colour and other
    // stuffs." Every job here is a run_command/bash job, so a hardcoded
    // "Bash" type label is accurate, not a guess. The chevron lives on the
    // META line (not the title), matching the reference exactly, and
    // rotates via [data-open] the same way the Finished-section one does.
    // status is one of: running / exited / failed / killed (backend now
    // distinguishes a real non-zero natural exit ("failed") from an
    // explicit user Stop ("killed") — they used to collapse into the same
    // string, so a genuinely failed command could never show as anything
    // but "Completed".
    let metaRight, metaCls = '';
    let since = 0;
    if (isRunning) { metaRight = fmtElapsed(p.elapsed_s); since = Date.now() - Math.max(0, Number(p.elapsed_s) || 0) * 1000; }
    else if (p.status === 'failed') { metaRight = 'Failed'; metaCls = ' sp-row-meta-right-danger'; }
    else if (p.status === 'killed') { metaRight = 'Stopped'; }
    else { metaRight = 'Completed'; }
    ppCommandsByJob.set(p.job_id, p.command || '');
    // A running job says whether it's actually doing anything (backend
    // process-tree liveness): "Working · CPU 34%" / "Idle — no output, no
    // CPU for 2m" / "Looks stuck" — same labels as the chat's command cards.
    const lab = isRunning ? ppLivenessLabel(p.liveness) : null;
    if (isRunning && p.liveness) ppLivenessByJob.set(p.job_id, p.liveness); else ppLivenessByJob.delete(p.job_id);
    const stateHtml = lab
      ? `<span class="sp-row-state ${lab.cls}" title="${escapeHtml(lab.title || '')}">${escapeHtml(lab.text)}</span>` : '';
    return `
      <div class="sp-row" data-job-id="${escapeHtml(p.job_id)}">
        <div class="sp-row-head" style="cursor:pointer" data-toggle>
          <span class="sp-row-title">${escapeHtml((p.command || '').slice(0, 120))}</span>
        </div>
        <div class="sp-row-meta">
          <span class="sp-row-type">Bash</span>${stateHtml}
          <span class="sp-row-meta-right${metaCls}"${since ? ` data-since="${since}"` : ''}>${escapeHtml(metaRight)}</span>
          <svg class="ico ico-xs chev sp-row-chev"><use href="#i-chevron-down"/></svg>
        </div>
        <div class="pp-detail" style="display:none" data-running="${isRunning}"></div>
      </div>`;
  }

  // Running jobs' clocks tick every second on their own (the list itself refreshes every 3 s and re-syncs them).
  let ppClock = null;
  function ppStartClock() {
    if (ppClock) return;
    ppClock = setInterval(() => {
      const els = ppList ? ppList.querySelectorAll('.sp-row-meta-right[data-since]') : [];
      if (!els.length) { clearInterval(ppClock); ppClock = null; return; }
      els.forEach((el) => { el.textContent = fmtElapsed((Date.now() - Number(el.dataset.since)) / 1000); });
    }, 1000);
  }

  function ppLivenessLabel(lv) {
    try { return window.__kryexBgLivenessLabel?.(lv) || null; } catch { return null; }
  }

  // What an expanded RUNNING job with no output says instead of a bare
  // "No output yet": its liveness and the processes it's running.
  function ppEmptyLabel(jobId, isRunning) {
    if (!isRunning) return 'No output';
    const lv = ppLivenessByJob.get(jobId);
    const lab = ppLivenessLabel(lv);
    if (!lab) return 'No output yet';
    const procs = lv?.children ? ` · ${lv.children}` : '';
    return `No output yet — ${lab.text}${procs}`;
  }

  function ppRender(processes, convId) {
    // Feeds the inline transcript row too — keeps its running-count live
    // even while this pane is open (ppLoad's own poll is the ONLY thing
    // polling in that state; bgChipTick deliberately skips its own fetch
    // then).
    bgChipSync(processes, convId);

    const running  = processes.filter(p => p.status === 'running');
    const finished = processes.filter(p => p.status !== 'running');

    if (!running.length && !finished.length) {
      ppList.innerHTML = `<div class="side-panel-empty">No background processes running.</div>`;
      return;
    }

    let html = '';
    if (running.length) {
      html += `<div class="sp-section-label">Running</div>` + running.map(p => ppRow(p, true)).join('');
    }
    if (finished.length) {
      html += `
        <div class="sp-section-header-row">
          <button class="sp-section-toggle" id="pp-finished-toggle" data-open="${ppFinishedOpen}">
            <svg class="ico ico-xs chev"><use href="#i-chevron-down"/></svg>
            Finished ${finished.length}
          </button>
          <button class="sp-section-clear" id="pp-clear-finished">Clear</button>
        </div>
        <div class="sp-section-body" id="pp-finished-body" style="display:${ppFinishedOpen ? '' : 'none'}">
          ${finished.map(p => ppRow(p, false)).join('')}
        </div>`;
    }
    ppList.innerHTML = html;
    ppStartClock();

    ppList.querySelectorAll('[data-toggle]').forEach(head => head.addEventListener('click', () => {
      const row = head.closest('.sp-row');
      const jobId = row.dataset.jobId;
      ppToggleDetail(row, jobId);
    }));
    $('#pp-finished-toggle')?.addEventListener('click', (e) => {
      ppFinishedOpen = !ppFinishedOpen;
      const body = $('#pp-finished-body');
      if (body) body.style.display = ppFinishedOpen ? '' : 'none';
      e.currentTarget.dataset.open = ppFinishedOpen;
    });
    // The panel's own "Clear" button — real backend call (/code/processes/
    // clear_finished), not just a local view-hide, so a cleared job
    // doesn't reappear from persisted history on the next poll.
    $('#pp-clear-finished')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      try {
        await window.__rpc('POST', '/code/processes/clear_finished', {
          conv_id: window.__kryexCurrentConvId?.() || '',
        });
        ppFinishedOpen = false;
        ppLoad();
      } catch (err) { warn(`clear_finished failed — ${err.message}`); }
    });

    // Keep an expanded row expanded across poll-driven re-renders.
    if (ppExpanded) {
      const row = ppList.querySelector(`.sp-row[data-job-id="${CSS.escape(ppExpanded)}"]`);
      if (row) ppShowDetail(row, ppExpanded);
    }
  }

  function ppToggleDetail(row, jobId) {
    if (ppExpanded === jobId) {
      ppExpanded = null;
      ppStopOutputPoll();
      row.querySelector('.pp-detail').style.display = 'none';
      row.classList.remove('expanded');
      return;
    }
    ppExpanded = jobId;
    // A genuinely FRESH expand (not a poll-driven re-render of an already-
    // expanded row, which calls ppShowDetail directly, never through
    // here) — start this job's own tracking from scratch, matching the
    // DOM's own fresh, empty .pp-detail for it.
    ppOutputBuffers.delete(jobId);
    ppSinceIndexByJob.delete(jobId);
    ppShowDetail(row, jobId);
  }

  function ppShowDetail(row, jobId) {
    const detail = row.querySelector('.pp-detail');
    const isRunning = detail.dataset.running === 'true';
    detail.style.display = 'block';
    row.classList.add('expanded');   // rotates the row's own chevron (.sp-row-chev), matching the reference
    // Real, live bug: ppRender's own "keep expanded across poll-driven
    // re-renders" call reaches this same function every 3s while a row
    // stays open (see its own call site) — the FULL innerHTML rebuild
    // there always recreates a fresh, empty .pp-detail per row, so this
    // function has to run again just to re-open it visually. It used to
    // ALSO wipe the <pre> back to empty every time, and since the output
    // poll resumed from wherever it had already gotten to (no new lines
    // to fetch), the content that had just been shown a moment earlier
    // simply vanished and never came back — exactly the reported "shows
    // for a second then disappears" bug. Fixed: seed the fresh <pre>
    // from ppOutputBuffers' own already-accumulated text for this job
    // BEFORE polling resumes, so a poll-driven rebuild is invisible to
    // the user.
    const buffered = ppOutputBuffers.get(jobId) || '';
    const command = ppCommandsByJob.get(jobId) || '';
    // "No output yet" (running) / "No output" (finished) is CSS-driven —
    // .bg-output-block:empty::before shows data-empty-label whenever the
    // <pre> has no text content at all, and stops matching the instant
    // real text is appended by ppPollOutput below — no extra JS branching
    // needed when output actually starts arriving.
    detail.innerHTML =
      `<div class="bg-cmd-block mono">$ ${escapeHtml(command)}</div>` +
      `<pre class="trow-pre mono bg-output-block" id="pp-output-${CSS.escape(jobId)}" data-empty-label="${escapeHtml(ppEmptyLabel(jobId, isRunning))}">${escapeHtml(buffered)}</pre>` +
      // Real square-stop icon (#i-stop), not the word "Stop" — only for a
      // RUNNING job; a finished one has nothing left to stop.
      (isRunning
        ? `<div class="sp-row-actions"><button class="btn btn-icon btn-sm btn-danger" data-kill="${escapeHtml(jobId)}" title="Stop"><svg class="ico ico-sm"><use href="#i-stop"/></svg></button></div>`
        : '');
    if (isRunning) detail.querySelector('[data-kill]')?.addEventListener('click', () => ppKill(jobId));
    const pre = detail.querySelector('pre');
    if (pre) pre.scrollTop = pre.scrollHeight;
    ppPollOutput(jobId);
  }

  function ppStopOutputPoll() {
    if (ppOutputTimer) { clearInterval(ppOutputTimer); ppOutputTimer = null; }
  }

  function ppPollOutput(jobId) {
    ppStopOutputPoll();
    const tick = async () => {
      try {
        const sinceIdx = ppSinceIndexByJob.get(jobId) || 0;
        const { body } = await window.__rpc('POST', '/code/bg/output', {
          job_id: jobId, since_index: sinceIdx, conv_id: window.__kryexCurrentConvId?.() || '',
        });
        const pre = document.getElementById(`pp-output-${jobId}`);
        if (pre && body?.lines?.length) {
          for (const l of body.lines) pre.textContent += (pre.textContent ? '\n' : '') + l.text;
          pre.scrollTop = pre.scrollHeight;
          // Persist what's now visibly shown so the NEXT poll-driven DOM
          // rebuild (ppShowDetail, above) can restore it instead of
          // starting the <pre> back at empty — this is the actual fix,
          // not just tracking the index correctly.
          ppOutputBuffers.set(jobId, pre.textContent);
        }
        if (body) ppSinceIndexByJob.set(jobId, body.next_index ?? sinceIdx);
      } catch (e) { /* job may have ended — next list poll will drop the row */ }
    };
    tick();
    ppOutputTimer = setInterval(tick, 1500);
  }

  async function ppKill(jobId) {
    try {
      await window.__rpc('POST', '/code/processes/kill', {
        job_id: jobId, conv_id: window.__kryexCurrentConvId?.() || '',
      });
      log(`killed ${jobId}`);
      ppExpanded = null;
      ppStopOutputPoll();
      ppLoad();
    } catch (e) { warn(`kill failed — ${e.message}`); }
  }

  /* ═══ Sub-agents pane ═══════════════════════════════════════════════════
     Event-driven, not polled — stream.js calls window.__kryexSubagentEvent
     for every subagent_* SSE event as it arrives (see stream.js's
     handleEvent), so the FULL activity log already lives here in memory the
     instant it happens; opening the pane just renders what's already known.
     Keyed by convId so switching sessions shows that session's own
     sub-agents, matching how the memory/compression pane is per-conversation.
     A completed sub-agent's log is kept (capped) for the rest of the app
     session — reopening the pane after a sub-agent finishes still shows its
     full transcript, not just the final summary. */
  const saByConv = new Map();     // convId -> Map(subagentId -> record)
  const saOrder   = new Map();    // convId -> [subagentId,...] insertion order
  const _SA_MAX_PER_CONV = 50;    // soft cap so a very long multi-turn session doesn't grow this unbounded
  let saOpenId = null;            // subagent_id currently on the DETAIL page, or null = list view

  function saConvStore(convId) {
    if (!saByConv.has(convId)) { saByConv.set(convId, new Map()); saOrder.set(convId, []); }
    return saByConv.get(convId);
  }

  // Called once by stream.js's renderHistoricalConv right after a session
  // loads from disk — bulk-populates this conv's store from the persisted
  // `subagent_runs` array (see code_agent.py's _exec_delegate_task
  // `persist()` + _fold_events) so a reopened/restarted session shows the
  // exact same cards and detail pages it had live, not an empty pane.
  // Record shape on disk is already identical to the in-memory `rec` shape
  // (see that function's run_log/persist()) — this is a straight copy, not
  // a translation. Idempotent + additive: re-hydrating (e.g. a second
  // reload without a real session switch) never duplicates rows, since it
  // replaces the store for this convId wholesale rather than appending.
  window.__kryexSubagentHydrate = (convId, subagentRuns) => {
    if (!convId || !Array.isArray(subagentRuns) || subagentRuns.length === 0) return;
    saMount = null;   // the records are replaced: the detail page is drawn afresh
    const store = new Map();
    const order = [];
    for (const rec of subagentRuns) {
      if (!rec?.id) continue;
      store.set(rec.id, {
        id: rec.id, role: rec.role || 'Sub-agent', task: rec.task || '',
        status: rec.status || 'done', log: Array.isArray(rec.log) ? rec.log : [],
        summary: rec.summary || '', startedAt: rec.startedAt || Date.now(),
        endedAt: rec.endedAt,
        tokensIn: rec.tokensIn || 0, tokensOut: rec.tokensOut || 0,
      });
      order.push(rec.id);
    }
    saByConv.set(convId, store);
    saOrder.set(convId, order);
  };

  function saActiveCount() {
    const convId = window.__kryexCurrentConvId?.();
    if (!convId || !saByConv.has(convId)) return 0;
    return [...saByConv.get(convId).values()].filter(r => r.status === 'running').length;
  }

  // Called by stream.js for every subagent_start/tool_call/tool_result/text/
  // done event, live, regardless of whether this pane is currently open —
  // so the record is always complete by the time a user DOES open it.
  // log entries are {name, args, result, isError} — paired tool_call+
  // tool_result into ONE entry (rather than two separate log lines) so the
  // detail page can hand each one straight to
  // window.__kryexBuildToolRowHtml, the SAME renderer the main chat
  // transcript uses for its own tool rows — no separate visual language
  // for tool calls in the sub-agent view, per explicit instruction.
  window.__kryexSubagentEvent = (convId, ev) => {
    if (!convId || !ev?.subagent_id) return;
    const store = saConvStore(convId);
    let rec = store.get(ev.subagent_id);
    if (ev.type === 'subagent_start') {
      if (!rec) {
        rec = { id: ev.subagent_id, role: ev.role || 'Sub-agent', task: ev.task || '',
                status: 'running', log: [], summary: '', startedAt: Date.now(),
                tokensIn: 0, tokensOut: 0 };
        store.set(ev.subagent_id, rec);
        const order = saOrder.get(convId);
        order.push(ev.subagent_id);
        while (order.length > _SA_MAX_PER_CONV) store.delete(order.shift());
      }
    } else if (rec) {
      if (ev.type === 'subagent_tool_call') {
        rec.log.push({ name: ev.name, args: ev.args, result: undefined, isError: false });
      } else if (ev.type === 'subagent_tool_result') {
        // Fill in the most recent still-open entry for this tool name — a
        // sub-agent's own tool calls are strictly sequential (no
        // concurrency inside one delegated task), so "last unmatched call
        // with this name" is always the right one, no id juggling needed.
        const open = [...rec.log].reverse().find(e => e.name === ev.name && e.result === undefined);
        if (open) {
          open.result = ev.result;
          open.isError = /^\[(Error|Tool error|Bad arguments|Path not found)/.test(ev.result || '');
        }
      } else if (ev.type === 'subagent_done') {
        // 'partial' = the sub-agent hit its OWN context limit and stopped
        // early. Real findings were produced, so this is NOT a failure —
        // it must not render as one, or the user distrusts a usable result.
        rec.status = ev.aborted ? 'aborted' : ev.error ? 'error'
                   : ev.partial ? 'partial' : 'done';
        rec.summary = ev.summary || ev.error || '';
        rec.endedAt = Date.now();
        rec.tokensIn = ev.tokens_in || 0;
        rec.tokensOut = ev.tokens_out || 0;
      } else if (ev.type === 'subagent_tokens') {
        // Progressive update mid-investigation (see _exec_delegate_task's
        // per-round-trip emit) — so a still-RUNNING sub-agent's token cost
        // is visible in the dock panel/list row live, not just once it's
        // finished. Cumulative totals from the backend, so this is a plain
        // overwrite, never an add.
        rec.tokensIn = ev.tokens_in || 0;
        rec.tokensOut = ev.tokens_out || 0;
      }
    }
    saSchedule(convId);
  };

  // Sub-agent events come in bursts (several sub-agents, each calling tools): the panel is redrawn at most once per
  // frame, only for the conversation on screen, and only while the panel is showing. It used to be rebuilt in full,
  // synchronously, for every single event.
  let saFrame = 0, saTimer = 0;
  function saSchedule(convId) {
    if (!window.__kryexPaneVisible?.('subagents')) return;
    if (convId && convId !== window.__kryexCurrentConvId?.()) return;
    if (saFrame || saTimer) return;
    // Next frame, or within 250 ms if frames are paused (a window Windows reports as covered gets none).
    const run = () => {
      if (saFrame) cancelAnimationFrame(saFrame);
      if (saTimer) clearTimeout(saTimer);
      saFrame = saTimer = 0;
      saRender();
    };
    saFrame = requestAnimationFrame(run);
    saTimer = setTimeout(run, 250);
  }

  // Called by stream.js when the user clicks an inline sub-agent card in the
  // transcript — opens the dock panel (if not already) straight onto that
  // exact sub-agent's DETAIL page (not the list), with a Back button to
  // return to the list of all sub-agents this session.
  window.__kryexOpenSubagent = (convId, subagentId) => {
    saOpenId = subagentId;
    window.__kryexShowPane?.('subagents');
    if (window.__kryexPaneVisible?.('subagents')) saRender();
  };

  // Pane just became visible (toggle click, dock-menu entry, OR the tail
  // end of __kryexOpenSubagent's showPane call above) — render whatever
  // state is already current. Deliberately does NOT touch saOpenId: if
  // __kryexOpenSubagent just set it to jump straight to a detail page,
  // this must not stomp that back to the list.
  function saOnPaneOpened() {
    saRender();
  }

  // An actual session switch (different conversation) — THIS is what
  // resets back to the list view; showing a different session's sub-agents
  // list under a detail page you were looking at for a DIFFERENT
  // conversation would be showing the wrong data.
  function saOnSessionSwitch() {
    saOpenId = null;
    if (window.__kryexPaneVisible?.('subagents')) saRender();
  }

  function saStatusBadge(status) {
    if (status === 'running') return `<span class="sp-row-badge sa-badge-run"><span class="subagent-spinner"></span> running</span>`;
    if (status === 'done')    return `<span class="sp-row-badge sa-badge-ok">done</span>`;
    if (status === 'aborted') return `<span class="sp-row-badge sa-badge-err">stopped</span>`;
    if (status === 'partial') return `<span class="sp-row-badge sa-badge-partial">partial</span>`;
    return `<span class="sp-row-badge sa-badge-err">failed</span>`;
  }

  /* ── List page ─────────────────────────────────────────────────────────
     Every sub-agent this session has spawned, most recent first. Row shows
     status only — no findings preview (matches the inline transcript card:
     the report lives on the detail page, not duplicated here). */
  function saRenderList(convId) {
    saMount = null;
    const store = saConvStore(convId);
    const order = [...saOrder.get(convId)].reverse();
    const list = $('#sa-list');
    list.innerHTML = order.map((id) => {
      const r = store.get(id);
      return `<div class="sp-row sp-row-clickable" data-subagent-id="${escapeHtml(id)}" role="button" tabindex="0">
        <div class="sp-row-head">
          <svg class="ico ico-sm" style="color:var(--accent)"><use href="#i-user"/></svg>
          <span class="sp-row-title">${escapeHtml(r.role)}</span>
          ${saStatusBadge(r.status)}
          ${(r.tokensIn || r.tokensOut) ? `<span class="sp-row-tokens">${fmtTokens(r.tokensIn + r.tokensOut)} tok</span>` : ''}
          <span class="sp-row-time">${timeAgo(new Date(r.startedAt).toISOString())}</span>
        </div>
        <div class="sp-row-stats">${escapeHtml((r.task || '').slice(0, 90))}${(r.task || '').length > 90 ? '…' : ''}</div>
      </div>`;
    }).join('');

    const openRow = (id) => { saOpenId = id; saRender(); };
    list.querySelectorAll('.sp-row-clickable').forEach(row => {
      const id = row.dataset.subagentId;
      row.addEventListener('click', () => openRow(id));
      row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openRow(id); } });
    });
  }

  /* ── Detail page ("agent page") ───────────────────────────────────────
     Replaces the list entirely (not an inline accordion) — a Back button
     at the top returns to the list, same "drill in / back out" navigation
     model as the rest of the dock's detail views. Tool calls render via
     the exact same component the main chat transcript uses. */
  // Real, reported gap: unlike the main chat transcript (stream.js's own
  // "stick to bottom" — see its comment for the full reasoning), this
  // panel's detail page fully rebuilds `list.innerHTML` on every single
  // live event (a new tool call, a result filling in, tokens ticking up)
  // with no scroll handling at all — a full innerHTML replace never
  // preserves scroll position on its own, so as a running sub-agent's log
  // grew, the viewport just stayed wherever it happened to be instead of
  // following the newest entry the way the main chat always does. Same
  // fix, scoped to this smaller panel: only jump to the bottom if the
  // user was already there (or hasn't scrolled this panel away at all —
  // the common case, and always true on a freshly-opened detail page),
  // so someone who deliberately scrolled up to reread an earlier tool
  // call doesn't get yanked back down by the next live update.
  const _SA_NEAR_BOTTOM_PX = 48;
  function saIsNearBottom(list) {
    return list.scrollHeight - list.scrollTop - list.clientHeight <= _SA_NEAR_BOTTOM_PX;
  }

  // The detail page is drawn once per sub-agent and then updated in place: new tool calls are appended, a row is
  // redrawn only when its result arrives (keeping it open if the person opened it), the header and summary change
  // only when they do. Rows start collapsed; what's inside one is built when it's opened (stream.js).
  let saMount = null;   // { convId, id, n, settled: [], head, summary, group }
  // The run's one-line summary, in the chat's own words ("Read 12 files, searched 3 times") -- stream.js aggregateHtml.
  function saAggregate(log) {
    const st = { edited: new Set(), read: new Set(), ran: 0, searched: 0, other: 0, add: 0, del: 0, catFailed: {}, catOrder: [] };
    const touch = (cat) => { const i = st.catOrder.indexOf(cat); if (i >= 0) st.catOrder.splice(i, 1); st.catOrder.push(cat); };
    for (const e of log) {
      const a = e.args || {};
      let cat;
      if (e.name === 'read_file') { st.read.add(a.path || a.file_path || String(st.read.size)); cat = 'read'; }
      else if (e.name === 'edit_file' || e.name === 'write_file' || e.name === 'batch_replace') { st.edited.add(a.path || String(st.edited.size)); cat = 'edited'; }
      else if (e.name === 'run_command') { st.ran++; cat = 'ran'; }
      else if (['search_code', 'list_files', 'directory_tree', 'grep', 'glob'].includes(e.name)) { st.searched++; cat = 'searched'; }
      else { st.other++; cat = 'other'; }
      touch(cat);
      if (e.isError) st.catFailed[cat] = true;
    }
    const html = window.__kryexAggregateHtml?.(st) || '';
    return html || `${log.length} tool call${log.length === 1 ? '' : 's'}`;
  }
  function saRenderDetail(convId, id) {
    const r = saConvStore(convId).get(id);
    const list = $('#sa-list');
    if (!r) { saOpenId = null; saRenderList(convId); return; }
    const same = saMount && saMount.convId === convId && saMount.id === id && list.querySelector(':scope > .sa-entries');
    const nearBottom = !same || saIsNearBottom(list);
    if (!same) {
      list.innerHTML = `<button class="sa-back-btn" id="sa-back">
          <svg class="ico ico-sm"><use href="#i-arrow-left"/></svg> Sub-agents
        </button>
        <div class="sa-page-head"></div>
        <div class="sa-page-task">${window.__kryexRenderMarkdown?.(r.task) ?? escapeHtml(r.task)}</div>
        <div class="tool-group sa-group" hidden>
          <button class="tool-group-head">
            <span class="summary"></span>
            <span class="count num"></span>
            <svg class="ico ico-xs chev"><use href="#i-chevron-right"/></svg>
          </button>
          <div class="tool-group-body sa-entries"></div>
        </div>
        <div class="sa-page-wait"></div>
        <div class="sa-page-summary" style="display:none"></div>`;
      $('#sa-back')?.addEventListener('click', () => { saOpenId = null; saRender(); });
      // The sub-agent's tool calls are ONE run, like in the chat: one line ("Read 12 files, searched 3 times"),
      // collapsed until opened; each call inside is collapsed too, its output built when it's opened.
      const grp = list.querySelector('.sa-group');
      grp.querySelector('.tool-group-head').addEventListener('click', () => {
        grp.classList.toggle('open');
        grp.dataset.userToggled = '1';
      });
      saMount = { convId, id, n: 0, settled: [], head: '', summary: '', group: '' };
    }
    const head = `<span class="sa-page-role">${escapeHtml(r.role)}</span>
        ${saStatusBadge(r.status)}
        ${(r.tokensIn || r.tokensOut) ? `<span class="sa-page-tokens">${fmtTokens(r.tokensIn + r.tokensOut)} tokens</span>` : ''}`;
    if (saMount.head !== head) { list.querySelector('.sa-page-head').innerHTML = head; saMount.head = head; }

    const box = list.querySelector('.sa-entries');
    for (let i = 0; i < r.log.length; i++) {
      const e = r.log[i];
      const settled = e.result !== undefined;
      if (i < saMount.n && saMount.settled[i] === settled) continue;
      const holder = document.createElement('div');
      holder.innerHTML = `<div class="sa-entry" data-idx="${i}">${window.__kryexBuildToolRowHtml(e.name, e.args, e.result, e.isError)}</div>`;
      const node = holder.firstElementChild;
      const old = i < saMount.n ? box.querySelector(`:scope > .sa-entry[data-idx="${i}"]`) : null;
      if (old) {
        if (old.querySelector('.tool-row')?.classList.contains('open')) {
          const row = node.querySelector('.tool-row');
          row.classList.add('open');
          window.__kryexEnsureStaticRowBody?.(row);
        }
        old.replaceWith(node);
      } else {
        box.appendChild(node);
      }
      saMount.settled[i] = settled;
    }
    saMount.n = r.log.length;
    window.__kryexBindToolRowToggles?.(box);
    const grp = list.querySelector('.sa-group');
    grp.hidden = !r.log.length;
    const running = r.status === 'running';
    const last = r.log[r.log.length - 1];
    const summary = running && last && last.result === undefined
      ? (window.__kryexToolVerbSummary?.('ing', last.name, last.args) || escapeHtml(last.name))
      : saAggregate(r.log);
    const groupSig = `${running}|${summary}|${r.log.length}`;
    if (saMount.group !== groupSig) {
      grp.querySelector('.tool-group-head').classList.toggle('running', running);
      grp.querySelector('.summary').innerHTML = summary;
      grp.querySelector('.count').textContent = `${r.log.length} tool call${r.log.length === 1 ? '' : 's'}`;
      grp.classList.toggle('tg-failed', r.log.length > 0 && r.log.every(e => e.isError));
      saMount.group = groupSig;
    }

    const wait = r.status === 'running' && r.log.length === 0 ? `<div class="side-panel-empty">Working — no tool calls yet.</div>` : '';
    const waitEl = list.querySelector('.sa-page-wait');
    if (waitEl.innerHTML !== wait) waitEl.innerHTML = wait;
    if (r.summary && saMount.summary !== r.summary) {
      const el = list.querySelector('.sa-page-summary');
      el.innerHTML = window.__kryexRenderMarkdown?.(r.summary) ?? escapeHtml(r.summary);
      el.style.display = '';
      saMount.summary = r.summary;
    }
    if (nearBottom) list.scrollTop = list.scrollHeight;
  }

  function saRender() {
    const convId = window.__kryexCurrentConvId?.();
    if (!convId || !saByConv.has(convId) || saOrder.get(convId).length === 0) {
      saOpenId = null;
      saMount = null;
      $('#sa-list').innerHTML = `<div class="side-panel-empty">No sub-agents delegated yet this session. The lead agent spawns one when a task calls for isolated research — you'll see it appear here live.</div>`;
      return;
    }
    if (saOpenId && saConvStore(convId).has(saOpenId)) saRenderDetail(convId, saOpenId);
    else saRenderList(convId);
  }

  /* ═══ Plan pane ═══════════════════════════════════════════════════════
     Renders the ACTIVE conversation's plan HISTORY — every submit_plan
     this conversation has ever proposed, never just the latest one.
     Reconstructed from the durable transcript (see stream.js's
     _renderHistoricalConvInner, which rebuilds cv.plans straight from each
     submit_plan tool_use.input on hydrate) and appended to live via the
     approval_required/approval_result/todo_update SSE handlers — same
     stream.js file, same cv.plans array, one source of truth either way.
     No plan a session ever proposed can vanish: closing and reopening the
     session replays it straight back from disk.

     Two views, same panel — mirrors the Background-tasks popover's own
     list-then-drill-in pattern:
       • LIST  (cv._planViewId unset) — every plan, newest first, each row
         its title + status/progress.
       • DETAIL (cv._planViewId = a plan id) — that one plan's full markdown
         + its own checklist snapshot, with a back button to the list.
     A freshly PROPOSED plan auto-opens its own detail (stream.js sets
     _planViewId the moment approval_required fires) — same as Claude
     Code's own panel jumping to whatever's newest — while older plans stay
     one click away, never overwritten. */
  function planTitle(md) {
    const line = String(md || '').split('\n').find(l => l.trim());
    if (!line) return 'Untitled plan';
    return line.replace(/^#{1,6}\s*/, '').replace(/\*\*/g, '').trim().slice(0, 80) || 'Untitled plan';
  }
  function planStatusLabel(p) {
    const items = p.todoItems || [];
    if (items.length) {
      const done = items.filter(i => (i.status || '').toLowerCase() === 'done' || i.status === 'completed').length;
      return `${done}/${items.length} done`;
    }
    if (p.status === 'pending') return 'Awaiting approval';
    if (p.status === 'denied') return 'Revision requested';
    return 'Approved';
  }
  function renderPlanPane() {
    const body = $('#plan-pane-body');
    if (!body) return;
    const cv = window.__kryexConvStore?.active();
    const plans = cv?.plans || [];
    if (!plans.length) {
      // No formal plan (submit_plan / Plan mode), but the agent may be working
      // from its own checklist (manage_todo). The chat shows that as a
      // "Plan · 2/5" chip whose click opens this pane, so the pane must show
      // it too: it used to say "No plan yet" right after that click.
      const todo = cv?.lastTodo;
      const titems = (todo && Array.isArray(todo.items)) ? todo.items : [];
      if (titems.length) {
        const tdone = titems.filter(i => (i.status || '').toLowerCase() === 'done' || i.status === 'completed').length;
        body.innerHTML = `<div class="plan-pane-doc plan-md"><h3 style="margin:0 0 6px">Working checklist</h3>
            <p class="plan-pane-note" style="margin:0 0 10px">The agent's own step list for this task. It updates as the work moves on.</p></div>
          <div class="plan-pane-checklist">
            <div class="plan-pane-checklist-head">Progress · ${tdone}/${titems.length}</div>
            ${titems.map(it => {
              const status = (it.status || 'pending').toLowerCase();
              const label = it.content || it.text || it.title || '';
              const cls = status === 'done' || status === 'completed' ? 'done'
                        : status === 'in_progress' || status === 'now' ? 'now' : '';
              const check = cls === 'done' ? '<svg class="ico" style="width:9px;height:9px;stroke-width:3"><use href="#i-check"/></svg>' : '';
              return `<div class="todo-item ${cls}"><span class="box">${check}</span> ${escapeHtml(label)}</div>`;
            }).join('')}
            ${todo.note ? `<div class="plan-pane-note">${escapeHtml(todo.note)}</div>` : ''}
          </div>`;
        return;
      }
      body.innerHTML = `<div class="side-panel-empty">No plan yet this conversation. When the agent proposes one (or you're in Plan mode), it'll appear here.</div>`;
      return;
    }

    const openId = cv._planViewId;
    const plan = openId ? plans.find(p => p.id === openId) : null;

    if (!plan) {
      const rows = [...plans].reverse().map(p => `
        <div class="plan-pane-row" data-plan-id="${escapeHtml(p.id)}">
          <div class="plan-pane-row-title">${escapeHtml(planTitle(p.markdown))}</div>
          <div class="plan-pane-row-meta">${escapeHtml(planStatusLabel(p))}</div>
        </div>`).join('');
      body.innerHTML = `<div class="plan-pane-list">${rows}</div>`;
      $$('.plan-pane-row', body).forEach(row => {
        row.addEventListener('click', () => { cv._planViewId = row.dataset.planId; renderPlanPane(); });
      });
      return;
    }

    const items = plan.todoItems || [];
    let html = `<button class="plan-pane-back" id="plan-pane-back">
      <svg class="ico ico-xs" style="transform:rotate(180deg)"><use href="#i-chevron-right"/></svg> All plans
    </button>`;
    html += `<div class="plan-pane-doc plan-md">${window.__kryexRenderMarkdown?.(plan.markdown, cv) ?? escapeHtml(plan.markdown)}</div>`;
    if (items.length) {
      const done = items.filter(i => (i.status || '').toLowerCase() === 'done' || i.status === 'completed').length;
      html += `<div class="plan-pane-checklist">
        <div class="plan-pane-checklist-head">Progress · ${done}/${items.length}</div>
        ${items.map(it => {
          const status = (it.status || 'pending').toLowerCase();
          const label = it.content || it.text || it.title || '';
          const cls = status === 'done' || status === 'completed' ? 'done'
                    : status === 'in_progress' || status === 'now' ? 'now' : '';
          const check = cls === 'done' ? '<svg class="ico" style="width:9px;height:9px;stroke-width:3"><use href="#i-check"/></svg>' : '';
          return `<div class="todo-item ${cls}"><span class="box">${check}</span> ${escapeHtml(label)}</div>`;
        }).join('')}
        ${plan.todoNote ? `<div class="plan-pane-note">${escapeHtml(plan.todoNote)}</div>` : ''}
      </div>`;
    }
    body.innerHTML = html;
    $('#plan-pane-back')?.addEventListener('click', () => { cv._planViewId = null; renderPlanPane(); });
  }
  window.__kryexRenderPlanPane = renderPlanPane;
  // Re-render whenever the visible conversation changes (switching
  // sessions must never show the PREVIOUS conv's plan) — same event
  // subagents/processes panes already listen for their own refresh.
  window.addEventListener('kryex:conv-activated', () => { if (document.querySelector('#pane-plan')?.style.display !== 'none') renderPlanPane(); });

  /* ═══ Wiring — toggle through the unified dock, not a separate panel ═══ */
  $('#open-compression-panel')?.addEventListener('click', () => window.__kryexTogglePane?.('memory'));

  /* ═══ Dock overflow menu ═══════════════════════════════════════════════
     "Background tasks" and "Tool transparency" used to be their own
     titlebar icons; Files/Background-tasks/tool-transparency now live
     together behind one 3-dot button next to Terminal/Browser, matching
     the reference session-menu style (icon + label rows in a popover)
     instead of the row growing an icon per feature indefinitely. */
  const dockMenuBtn = $('#dock-menu-btn');
  const dockMenu = $('#dock-menu');
  function closeDockMenu() { dockMenu?.classList.remove('open'); }
  dockMenuBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    // Defensive guard added alongside the bgChip fix above (same root
    // cause investigation) — #dock-menu is expected to always exist, but
    // if it ever doesn't, this now fails loudly-but-safely instead of
    // throwing on the next line reading .classList off null.
    if (!dockMenu) return;
    const reopening = dockMenu.classList.contains('open');
    $$('.popover.open').forEach(p => p.classList.remove('open'));
    if (reopening) return;
    // Grouped the same way the session kebab menu (sessions.js's openMenu)
    // now is: by what the actions actually DO, not one flat list with a
    // single divider tacked on before the last item. Files stands alone
    // (a reference/lookup action, not session STATE); Background
    // tasks/Sub-agents/Plan together (all "what is this session's agent
    // currently doing or planning"); Tool transparency alone (a display
    // preference, not an activity view); Side chat alone (a genuinely
    // separate conversation, not a panel about this one). Every button
    // keeps its exact class/data-action/data-tip/click wiring — .pop-sep
    // has no data-action and isn't a .pop-item, so it's inert and never
    // picked up by the click-delegation loop below.
    dockMenu.innerHTML = `
      <button class="pop-item" data-action="files" data-tip="Every file this session has touched — open, diff, or jump to it" data-tip-pos="right" data-tip-js="1"><svg class="ico ico-sm"><use href="#i-file"/></svg> Files</button>
      <div class="pop-sep"></div>
      <button class="pop-item" data-action="processes" data-tip="Long-running commands handed off to keep running in the background" data-tip-pos="right" data-tip-js="1"><svg class="ico ico-sm"><use href="#i-activity"/></svg> Background tasks</button>
      <button class="pop-item" data-action="subagents" data-tip="Delegated sub-agent runs for this session, live or finished" data-tip-pos="right" data-tip-js="1"><svg class="ico ico-sm"><use href="#i-user"/></svg> Sub-agents${saActiveCount() ? ` <span class="pop-item-badge">${saActiveCount()}</span>` : ''}</button>
      <button class="pop-item" data-action="plan" data-tip="The current step-by-step plan, if one's been proposed for this turn" data-tip-pos="right" data-tip-js="1"><svg class="ico ico-sm"><use href="#i-list"/></svg> Plan</button>
      <button class="pop-item" data-action="artifacts" data-tip="Live reports, dashboards and pages Kryex built in this session" data-tip-pos="right" data-tip-js="1"><svg class="ico ico-sm"><use href="#i-layers"/></svg> Artifacts</button>
      <div class="pop-sep" style="display:none"></div>
      <button class="pop-item" style="display:none" data-action="transparency" data-tip="How much tool-call detail shows in the transcript" data-tip-pos="right" data-tip-js="1"><svg class="ico ico-sm"><use href="#i-eye"/></svg> Tool transparency</button>
      <div class="pop-sep"></div>
      <button class="pop-item" data-action="sidechat" data-tip="A separate scratch conversation alongside this one" data-tip-pos="right" data-tip-js="1"><svg class="ico ico-sm"><use href="#i-spark"/></svg> Side chat</button>`;
    dockMenu.classList.add('open');
    requestAnimationFrame(() => window.__kryexAnchorPopover?.(dockMenuBtn, dockMenu, { align: 'right', preferBelow: true }));
    dockMenu.querySelectorAll('.pop-item').forEach(item => item.addEventListener('click', () => {
      const action = item.dataset.action;
      if (action === 'files') window.__kryexShowPane?.('fileviewer');
      else if (action === 'processes') window.__kryexTogglePane?.('processes');
      else if (action === 'subagents') window.__kryexTogglePane?.('subagents');
      else if (action === 'plan') { window.__kryexTogglePane?.('plan'); window.__kryexRenderPlanPane?.(); }
      else if (action === 'artifacts') window.__kryexTogglePane?.('artifacts');
      // Opened with no passage — the selection toolbar's "Side chat" is the
      // path that carries one in.
      else if (action === 'sidechat') window.__kryexOpenSideChat?.();
      // Tool transparency has never had a standalone quick-toggle — its one
      // real control is the "Normal ▾" dropdown in Settings → General. The
      // titlebar button only ever opened that dropdown's row (nothing else
      // observed it), so this menu item does the same instead of inventing
      // new cycling behavior that doesn't exist anywhere in the app yet.
      else if (action === 'transparency') window.__kryexOpenSettings?.('general');
      closeDockMenu();
    }));
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#dock-menu') && !e.target.closest('#dock-menu-btn')) closeDockMenu();
  });

  window.addEventListener('kryex:pane-toggled', (e) => {
    const { pane, visible } = e.detail || {};
    if (pane === 'memory') { if (visible) cpLoadForCurrentSession(); }
    if (pane === 'processes') { visible ? ppStart() : ppStop(); bgChipSyncOpenState(); }
    if (pane === 'subagents') { if (visible) saOnPaneOpened(); }
  });

  // Session switched — reload for the newly-active conversation instead of
  // silently showing the old one's data. Two events cover this:
  // kryex:session-selected (clicking an existing row) and
  // kryex:conv-activated (stream.js's activate(), which also fires for
  // "+ New session" — that path no longer dispatches session-selected since
  // it doesn't go through the sidebar-row click handler).
  // Always fetches (silently, skipping the visible pane's full re-render
  // when it's closed) so the titlebar dot stays accurate for the newly
  // active conversation even while the memory pane itself is closed.
  window.addEventListener('kryex:session-selected', () => {
    cpLoadForCurrentSession({ silent: !window.__kryexPaneVisible?.('memory') });
    saOnSessionSwitch();
  });
  window.addEventListener('kryex:conv-activated', () => {
    cpLoadForCurrentSession({ silent: !window.__kryexPaneVisible?.('memory') });
    saOnSessionSwitch();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') cpCloseEdit();
  });
})();
