/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Settings > Memory.

   "What does Kryex remember" in one place — mirrors capabilities.js's own
   "mount and take over" pattern (prototype.js's SECTIONS.memory is just a
   `<h2>Memory</h2>` placeholder for the instant before this replaces it).
   Three things, one flat list->detail state machine:

     - Remembered corrections — the behavioral-rules feature (moved here
       from Capabilities: this is memory, not a feature toggle). Per-repo
       list -> per-repo rule list, each deletable. See code_agent.py's
       _record_behavioral_rule / AGENT-RELIABILITY-ROADMAP.md Phase 5.
     - Project instructions — an in-app editor for the SAME KRYEX.md/
       AGENTS.md/CLAUDE.md/.kryexrules file _root_instructions_prompt reads
       every turn (Phase 3). Scoped to window.__kryexWorkspacePath (the
       currently open repo) — Settings has no other notion of "the active
       repo" to key off of.
   Skills is a SEPARATE, sibling top-level Settings section (its own nav
   button, right below Memory) — NOT nested under Memory. Owned by this
   same file purely for code reuse (esc/relTime/currentRepo/the popover
   helpers), never for navigation: opening Skills goes straight to the
   skills list, no "Memory" ancestor in its back-button chain, and Memory's
   own list page never mentions Skills. Global (every repo) + repo-scoped
   (this repo only), with repo-scoped winning on a name collision.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const HAS_HOST = () => typeof window.kryex !== 'undefined';
  // __rpc resolves (doesn't throw) on an error status, so a failed save used
  // to look like success ("Saved"). This throws on 4xx/5xx with the backend's
  // own message, and saveFailed() shows it.
  async function rpcOk(path, body) {
    const res = await window.__rpc('POST', path, body);
    if (res && res.status >= 400) {
      const b = res.body || {};
      throw new Error(b.error || b.detail || b.message || `Couldn't save (error ${res.status}).`);
    }
    return res;
  }
  function saveFailed(e) {
    const msg = (e && e.message) || "Couldn't save — please try again.";
    if (window.__kryexToast) window.__kryexToast(msg, { level: 'warn' });
  }
  const currentRepo = () => window.__kryexWorkspacePath || '';

  /* ── Shared "pick a file, get its text" helper ─────────────────────────
     Backs THREE upload buttons in this file: Create a skill's "Add file",
     and Project/Global instructions' "Upload" button below. One
     implementation, one place to fix if the picker or extraction contract
     ever changes, instead of three copies quietly drifting apart.

     Opens the SAME real file dialog the composer's own "Attach" button
     uses (window.kryex.attach.pickFiles() — main.js's dialog.showOpenDialog
     via IPC, returns a real absolute path straight from the main process).
     A plain <input type="file">'s File.path is NOT reliable under this
     app's renderer sandbox — that wrong assumption is exactly why an
     earlier version of the skill uploader failed with "couldn't resolve a
     file path" on every real pick; this never makes that assumption again.

     PDF/DOCX/XLSX/PPTX go through doc_extract.py's offline extractor
     server-side; .md/.txt are read as plain text server-side too (the
     dialog only ever hands back a path, never bytes). Endpoint is
     `/code/skills/extract_file` — named for where it was first built, but
     the operation itself ("read this path's text") isn't skill-specific,
     so all three callers share it rather than each getting their own copy.

     `onState({ loading, error })` fires on every transition so each caller
     drives its own loading/error UI without duplicating picker/extraction
     logic. Resolves to the extracted text on success, or null if the user
     cancelled or it failed (onState already reported why in that case). */
  async function pickAndExtractFileText(onState) {
    onState({ loading: false, error: '' });
    if (window.kryex?.attach?.pickFiles) {
      let picked;
      try {
        picked = await window.kryex.attach.pickFiles();
      } catch (e) {
        onState({ loading: false, error: 'File picker failed — try again.' });
        return null;
      }
      const item = picked?.[0];
      if (!item?.path) return null;   // user cancelled the dialog
      onState({ loading: true, error: '' });
      try {
        const res = await window.__rpc('POST', '/code/skills/extract_file', { path: item.path });
        if (res?.status >= 400) {
          const msg = res.body?.error || `Couldn't read ${item.name} — try again or paste the text in manually.`;
          onState({ loading: false, error: msg });
          return null;
        }
        onState({ loading: false, error: '' });
        return res?.body?.content || '';
      } catch (e) {
        onState({ loading: false, error: e?.message || `Couldn't read ${item.name} — try again or paste the text in manually.` });
        return null;
      }
    }
    // Plain-browser preview fallback (no window.kryex.attach at all) — no
    // real dialog or backend, so only .md/.txt can work, read client-side.
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.md,.txt';
      input.addEventListener('change', async () => {
        const f = input.files?.[0];
        resolve(f ? await f.text() : null);
      }, { once: true });
      input.click();
    });
  }

  const content = () => $('#settings-content');
  // Memory's own views (list/br-repos/br-rules/instructions) render only
  // while the Memory section is active; Skills' views (skills/sk-create/
  // sk-detail) render only while the Skills section is active — two
  // independent top-level sections sharing this file, not one nested inside
  // the other. See render()'s own gating below. "Upload skill" is NOT one of
  // these — it's a real overlay modal (see the Upload skill block), not an
  // in-page view, so it isn't part of this list.
  const SKILLS_VIEWS = ['skills', 'sk-detail'];
  const sectionOpen = () => {
    const cur = window.__kryexCurrentSettingsSection?.();
    return SKILLS_VIEWS.includes(memView) ? cur === 'skills' : cur === 'memory';
  };

  const relTime = (ts) => {
    const s = Math.max(0, (Date.now() / 1000) - (Number(ts) || 0));
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.floor(s / 60)}m ago`;
    if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
    return `${Math.floor(s / 86400)}d ago`;
  };

  // 'list' | 'br-repos' | 'br-rules' | 'pi-catalog' | 'instructions' | 'skills'
  let memView = 'list';

  /* ── Remembered corrections (behavioral rules) ────────────────────── */
  let brRepos = null, brRepoKey = null, brRepoDisplay = null, brRules = null;
  let brLoading = false, brConfirmId = null;

  /* ── Rich "Learn more" modal — behavioral rules / failed attempts /
     stuck-loop recovery ───────────────────────────────────────────────
     Real feedback, live: the small hover popover other capability toggles
     use wasn't enough for these three — "none of them are clickable, no
     information about them anywhere... it should open a page explaining
     how that works." A proper, structured modal instead: what it does,
     a concrete example, and explicit "turn ON if / turn OFF if" guidance
     — the actual decision-making information, not just a restatement of
     the row's own one-line description. */
  const MEM_INFO_CONTENT = {
    'behavioral-rules': {
      title: 'Remember corrections for this repo',
      what: 'When you deny something Kryex tries to do and explain WHY, that exact correction is saved for this repo and quietly reminded to the agent on every future turn against it — in every session, not just this one conversation.',
      example: 'You deny an edit and type "always use single quotes in this file." The next time — even in a brand-new chat, next week — Kryex already knows not to use double quotes here, without you saying it again.',
      onIf: 'You want Kryex to build up real, lasting knowledge of how you like this specific repo worked on, so you stop repeating the same correction every session.',
      offIf: 'You’re on a shared or public machine, running throwaway/test conversations you don’t want influencing future sessions, or you specifically want a clean slate every time.',
      footnote: 'Scoped per-repo, never shown as a visible chat message — a short, capped list quietly added to the agent’s own instructions for that repo only. Manage the saved list any time from the button next to this toggle.',
    },
    'failed-attempts': {
      title: 'Remember failed attempts across sessions',
      what: 'If Kryex hits the exact same failure 6 times in a row on a real task — not a one-off guess — that specific failed approach is remembered for this repo, so a brand-new session later doesn’t blindly repeat something already proven not to work.',
      example: 'Kryex tries editing a config file the same broken way 6 times and gives up. Weeks later, in a totally different chat, if it starts down a similar path, it’s reminded up front: "this exact approach already failed here — try something else."',
      onIf: 'You want Kryex to genuinely learn from its own past mistakes on this repo, instead of a fresh session re-discovering the same dead end from scratch.',
      offIf: 'Your repo changes fast enough that an old failure might no longer apply (e.g. you just fixed the underlying cause), and you’d rather every session try with a completely open mind.',
      footnote: 'Recorded automatically by Kryex from its own repeated failures — not something you said — so this is a different kind of memory than "Remember corrections" above. Both can be on, off, or set independently.',
    },
    'stuck-loop-recovery': {
      title: 'Auto-recover from stuck loops',
      what: 'If Kryex is stuck on the exact same failure 6 times in a row — even after already being nudged once to change strategy — it automatically compresses the stuck part of the conversation into a short summary and restarts from your original goal, instead of a 7th identical attempt.',
      example: 'You ask it to fix a bug; it tries the same broken edit 6 times. Instead of trying a 7th time the same way, it compresses that stretch away (keeping a short "here’s what was tried and why it failed" note), and takes a genuinely different approach — or asks you for help.',
      onIf: 'You want Kryex to self-correct when it’s genuinely stuck, without you having to notice and step in manually every time.',
      offIf: 'You want to see the FULL, uncompressed history of every attempt yourself (e.g. debugging the agent’s own behavior), and you’re fine manually stepping in when it gets stuck.',
      footnote: 'Only ever fires after a genuine, repeated failure — never during normal, working turns. A lighter first warning (after 3 recurring failures, no compression) always stays on regardless of this setting.',
    },
  };

  function memInfoModalHtml(id) {
    const d = MEM_INFO_CONTENT[id];
    if (!d) return '';
    return `
      <div class="mem-info-section">
        <div class="mem-info-section-title">What it does</div>
        <div class="mem-info-section-text">${esc(d.what)}</div>
      </div>
      <div class="mem-info-example">
        <div class="mem-info-example-label">Example</div>
        <div class="mem-info-example-text">${esc(d.example)}</div>
      </div>
      <div class="mem-info-when">
        <div class="mem-info-when-row mem-info-when-on"><b>Turn ON if</b> — ${esc(d.onIf)}</div>
        <div class="mem-info-when-row mem-info-when-off"><b>Turn OFF if</b> — ${esc(d.offIf)}</div>
      </div>
      <div class="mem-info-footnote">${esc(d.footnote)}</div>`;
  }

  function openMemInfoModal(id) {
    const d = MEM_INFO_CONTENT[id];
    const scrim = $('#mem-info-modal-scrim');
    if (!d || !scrim) return;
    $('#mem-info-modal-title').textContent = d.title;
    $('#mem-info-modal-body').innerHTML = memInfoModalHtml(id);
    scrim.classList.add('open');
  }
  function bindMemInfoModal() {
    const scrim = $('#mem-info-modal-scrim');
    if (!scrim || scrim.dataset.bound) return;
    scrim.dataset.bound = '1';
    const close = () => scrim.classList.remove('open');
    $('#mem-info-modal-close')?.addEventListener('click', close);
    scrim.addEventListener('click', (e) => { if (e.target === scrim) close(); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && scrim.classList.contains('open')) close();
    });
  }

  function bindBehavioralRulesSwitch() {
    const el = $('#mem-behavioral-rules-switch');
    if (!el) return;
    const sync = () => el.setAttribute('aria-checked', window.__kryexBehavioralRulesEnabled?.() ? 'true' : 'false');
    const toggle = (e) => {
      e.stopPropagation();
      window.__kryexSetBehavioralRulesEnabled?.(!window.__kryexBehavioralRulesEnabled?.());
      sync();
    };
    el.addEventListener('click', toggle);
    el.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(e); } });
    sync();
  }

  /* ── Remember failed attempts across sessions ─────────────────────────
     Own toggle, deliberately separate from behavioral rules — see
     failed-attempts-memory.js's own header comment for why bundling it
     under the corrections switch would misrepresent what that controls. */
  function bindFailedAttemptsSwitch() {
    const el = $('#mem-failed-attempts-switch');
    if (!el) return;
    const sync = () => el.setAttribute('aria-checked', window.__kryexFailedAttemptsEnabled?.() ? 'true' : 'false');
    const toggle = (e) => {
      e.stopPropagation();
      window.__kryexSetFailedAttemptsEnabled?.(!window.__kryexFailedAttemptsEnabled?.());
      sync();
    };
    el.addEventListener('click', toggle);
    el.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(e); } });
    sync();
  }

  /* ── Auto-recover from stuck loops ─────────────────────────────────── */
  function bindStuckLoopRecoverySwitch() {
    const el = $('#mem-stuck-loop-recovery-switch');
    if (!el) return;
    const sync = () => el.setAttribute('aria-checked', window.__kryexStuckLoopRecoveryEnabled?.() ? 'true' : 'false');
    const toggle = (e) => {
      e.stopPropagation();
      window.__kryexSetStuckLoopRecoveryEnabled?.(!window.__kryexStuckLoopRecoveryEnabled?.());
      sync();
    };
    el.addEventListener('click', toggle);
    el.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(e); } });
    sync();
  }

  /* ── Sandbox auto-clean retention ──────────────────────────────────────
     Device-wide (not per-repo, not a localStorage toggle) — persisted
     server-side in agent_settings.json and read by _cleanup_old_sandboxes
     / handle_sandbox_status. A real network/RPC round trip, unlike the
     three switches above. */
  let retentionDays = null;   // null = not loaded yet
  async function fetchRetentionDays() {
    try {
      if (HAS_HOST()) {
        const { body } = await window.__rpc('POST', '/code/sandbox/retention/get', {});
        retentionDays = body?.days ?? 30;
      } else {
        retentionDays = 30;
      }
    } catch { retentionDays = retentionDays ?? 30; }
  }
  async function setRetentionDays(days) {
    const prev = retentionDays;
    retentionDays = days;
    syncRetentionSelect();
    if (!HAS_HOST()) return;
    try {
      const { body } = await window.__rpc('POST', '/code/sandbox/retention/set', { days });
      retentionDays = body?.days ?? days;
    } catch {
      retentionDays = prev;
    }
    syncRetentionSelect();
  }
  function syncRetentionSelect() {
    const sel = $('#mem-sandbox-retention-select');
    if (sel && retentionDays !== null) sel.value = String(retentionDays);
  }
  function bindSandboxRetentionSelect() {
    const sel = $('#mem-sandbox-retention-select');
    if (!sel) return;
    syncRetentionSelect();
    sel.addEventListener('change', () => setRetentionDays(parseInt(sel.value, 10)));
  }

  async function fetchBrRepos() {
    try {
      if (HAS_HOST()) {
        const { body } = await window.__rpc('POST', '/code/behavioral_rules/list_repos', {});
        brRepos = body?.repos || [];
      } else {
        brRepos = [{ repo_key: 'demo', repo_root: 'C:\\demo\\repo', count: 2, last_activity: Date.now() / 1000 }];
      }
    } catch { brRepos = brRepos || []; }
  }

  async function fetchBrRules(repoKey) {
    try {
      if (HAS_HOST()) {
        const { body } = await window.__rpc('POST', '/code/behavioral_rules/list_rules', { repo_key: repoKey });
        brRules = body?.rules || [];
      } else {
        brRules = [
          { id: 'demo1', text: "Never rename the CSS variable --accent, other components depend on the exact name", tool_name: 'edit_file', count: 2, last_reinforced: Date.now() / 1000 },
        ];
      }
    } catch { brRules = brRules || []; }
  }

  function renderBrRepos() {
    const c = content(); if (!c) return;
    const rows = (brRepos || []).map(r => `
      <div class="plan-pane-row" data-repo-key="${esc(r.repo_key)}" style="cursor:pointer">
        <div class="plan-pane-row-title">${esc(r.repo_root)}</div>
        <div class="plan-pane-row-meta">${r.count} correction${r.count === 1 ? '' : 's'} · last ${relTime(r.last_activity)}</div>
      </div>`).join('');
    c.innerHTML = `
      <button class="sa-back-btn" id="mem-back">
        <svg class="ico ico-sm"><use href="#i-arrow-left"/></svg> Memory
      </button>
      <h2>Remembered corrections</h2>
      <p class="use-caption">Every repo Kryex has stored a real correction for. Click one to see and manage what's remembered.</p>
      <div class="use-card">${
        brLoading && !brRepos ? '<div class="use-empty-inline">Loading…</div>'
        : !brRepos || !brRepos.length ? '<div class="use-empty-inline">Nothing remembered yet — this fills in the first time you deny an action and explain why.</div>'
        : `<div class="plan-pane-list">${rows}</div>`
      }</div>`;
    $('#mem-back', c)?.addEventListener('click', () => { memView = 'list'; render(); });
    $$('.plan-pane-row', c).forEach(row => {
      row.addEventListener('click', () => openBehavioralRules(row.dataset.repoKey,
        (brRepos.find(r => r.repo_key === row.dataset.repoKey) || {}).repo_root || row.dataset.repoKey));
    });
  }

  function ruleRowHtml(r) {
    const confirming = brConfirmId === r.id;
    return `
      <div class="set-row" data-rule-id="${esc(r.id)}">
        <div class="set-info">
          <div class="set-desc" style="color:var(--text-1)">${esc(r.text)}</div>
          <div class="plan-pane-row-meta">${esc(r.tool_name || '')}${r.count > 1 ? ` · corrected ${r.count}x` : ''} · last ${relTime(r.last_reinforced)}</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center;gap:6px;flex:none">
          ${confirming ? `
            <span style="font:400 var(--fs-caption)/1 var(--font-ui);color:var(--text-3)">Delete this?</span>
            <button class="btn btn-outline btn-sm" data-br-cancel-del>Cancel</button>
            <button class="btn btn-sm" style="background:var(--danger);color:#fff" data-br-confirm-del="${esc(r.id)}">Delete</button>
          ` : `
            <button class="btn btn-icon btn-sm" data-br-ask-del="${esc(r.id)}" title="Delete this correction" aria-label="Delete this correction">
              <svg class="ico ico-xs"><use href="#i-x"/></svg>
            </button>
          `}
        </div>
      </div>`;
  }

  function renderBrRules() {
    const c = content(); if (!c) return;
    const rows = (brRules || []).map(ruleRowHtml).join('');
    const clearConfirming = brConfirmId === '__all__';
    c.innerHTML = `
      <button class="sa-back-btn" id="mem-back">
        <svg class="ico ico-sm"><use href="#i-arrow-left"/></svg> Remembered corrections
      </button>
      <h2>${esc(brRepoDisplay || '')}</h2>
      <p class="use-caption">These are re-shown to the agent on every future turn against this repo, exactly as listed here.</p>
      <div class="use-card">${
        brLoading && !brRules ? '<div class="use-empty-inline">Loading…</div>'
        : !brRules || !brRules.length ? '<div class="use-empty-inline">Nothing left here.</div>'
        : rows
      }</div>
      ${brRules && brRules.length ? `
        <div style="margin-top:var(--s-3)">
          ${clearConfirming ? `
            <span style="font:400 var(--fs-ui)/1 var(--font-ui);color:var(--text-3);margin-right:8px">Delete ALL corrections for this repo?</span>
            <button class="btn btn-outline btn-sm" id="mem-br-clear-cancel">Cancel</button>
            <button class="btn btn-sm" style="background:var(--danger);color:#fff" id="mem-br-clear-confirm">Delete all</button>
          ` : `<button class="btn btn-outline btn-sm" id="mem-br-clear-ask">Clear all for this repo</button>`}
        </div>` : ''}`;
    $('#mem-back', c)?.addEventListener('click', () => { memView = 'br-repos'; brConfirmId = null; render(); });
    $$('[data-br-ask-del]', c).forEach(b => b.addEventListener('click', () => { brConfirmId = b.dataset.brAskDel; render(); }));
    $$('[data-br-cancel-del]', c).forEach(b => b.addEventListener('click', () => { brConfirmId = null; render(); }));
    $$('[data-br-confirm-del]', c).forEach(b => b.addEventListener('click', () => deleteBrRule(b.dataset.brConfirmDel)));
    $('#mem-br-clear-ask', c)?.addEventListener('click', () => { brConfirmId = '__all__'; render(); });
    $('#mem-br-clear-cancel', c)?.addEventListener('click', () => { brConfirmId = null; render(); });
    $('#mem-br-clear-confirm', c)?.addEventListener('click', clearBrRepo);
  }

  async function deleteBrRule(ruleId) {
    brConfirmId = null;
    try { if (HAS_HOST()) await window.__rpc('POST', '/code/behavioral_rules/delete', { repo_key: brRepoKey, rule_id: ruleId }); } catch {}
    brRules = (brRules || []).filter(r => r.id !== ruleId);
    render();
    fetchBrRepos();   // repo-list counts are now stale — refresh quietly for next visit
  }

  async function clearBrRepo() {
    brConfirmId = null;
    try { if (HAS_HOST()) await window.__rpc('POST', '/code/behavioral_rules/clear_repo', { repo_key: brRepoKey }); } catch {}
    brRules = [];
    render();
    fetchBrRepos();
  }

  async function openBehavioralRepos() {
    memView = 'br-repos';
    brLoading = true;
    render();
    await fetchBrRepos();
    brLoading = false;
    if (memView === 'br-repos') render();
  }

  async function openBehavioralRules(repoKey, repoDisplay) {
    memView = 'br-rules';
    brRepoKey = repoKey; brRepoDisplay = repoDisplay; brRules = null; brConfirmId = null;
    brLoading = true;
    render();
    await fetchBrRules(repoKey);
    brLoading = false;
    if (memView === 'br-rules') render();
  }

  /* ── Project instructions catalog (Skills-style — real user request) ─
     Project instructions are inherently per-repo, but before this there
     was no way to see/reach a repo's file except by having that exact
     repo open — anything set up for a DIFFERENT project was invisible
     until you happened to reopen it. Mirrors the behavioral-rules repo
     list (renderBrRepos) almost exactly: same list markup, same "click a
     repo to manage it" flow, backed by the new cross-repo list_repos
     endpoint (disk is the source of truth for what actually exists, not
     stale session metadata — see its own backend comment). */
  let piCatalog = null, piCatalogLoading = false;

  async function fetchPiCatalog() {
    try {
      if (HAS_HOST()) {
        const { body } = await window.__rpc('POST', '/code/project_instructions/list_repos', {});
        piCatalog = body?.repos || [];
      } else {
        piCatalog = [{ repo_root: 'C:\\demo\\other-repo', repo_name: 'other-repo', filename: '.kryex/KRYEX.md', last_activity: Date.now() / 1000 }];
      }
    } catch { piCatalog = piCatalog || []; }
  }

  function renderPiCatalog() {
    const c = content(); if (!c) return;
    const repo = currentRepo();
    // The open repo gets its own row up top, whether or not it has a file
    // yet — that's still the single most likely thing someone clicks, so
    // it stays one click away instead of being buried at whatever position
    // alphabetical/recency order would put it. Excluded from the catalog
    // list below so it never appears twice.
    const catalogRows = (piCatalog || []).filter(r => r.repo_root !== repo);
    const rows = catalogRows.map(r => `
      <div class="plan-pane-row" data-repo-root="${esc(r.repo_root)}" style="cursor:pointer">
        <div class="plan-pane-row-title">${esc(r.repo_name)}</div>
        <div class="plan-pane-row-meta"><span class="mono">${esc(r.filename)}</span> · ${esc(r.repo_root)} · last ${relTime(r.last_activity)}</div>
      </div>`).join('');
    c.innerHTML = `
      <button class="sa-back-btn" id="mem-back">
        <svg class="ico ico-sm"><use href="#i-arrow-left"/></svg> Memory
      </button>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:var(--s-3)">
        <div class="set-title-row"><h2 style="margin:0">Project instructions</h2>${infoBtnHtml('project-instructions')}</div>
        <button class="btn btn-primary btn-sm" id="mem-pi-create-btn"><svg class="ico ico-xs"><use href="#i-pencil"/></svg> Create</button>
      </div>
      <p class="use-caption">A KRYEX.md the agent reads every turn for that specific repo. Click one below to view or edit it.</p>
      ${repo ? `
        <div class="plan-pane-row" data-repo-root="${esc(repo)}" style="cursor:pointer;margin-bottom:var(--s-3)">
          <div class="plan-pane-row-title">${esc(repo.split(/[\\/]/).filter(Boolean).pop() || repo)} <span style="color:var(--text-4);font-weight:400">— currently open</span></div>
          <div class="plan-pane-row-meta">${esc(repo)}</div>
        </div>
      ` : ''}
      <div class="use-card">${
        piCatalogLoading && !piCatalog ? '<div class="use-empty-inline">Loading…</div>'
        : !catalogRows.length ? `<div class="use-empty-inline">${repo ? 'No other repo has one yet.' : 'Nothing set up yet — open a repo to create its first project instructions file.'}</div>`
        : `<div class="plan-pane-list">${rows}</div>`
      }</div>`;
    $('#mem-back', c)?.addEventListener('click', () => { memView = 'list'; render(); });
    $$('.plan-pane-row', c).forEach(row => {
      row.addEventListener('click', () => openInstructions(row.dataset.repoRoot));
    });
    // Real user request: a manual way to set up project instructions for
    // a folder that ISN'T currently open in any session — pick a real
    // folder with the SAME native OS picker "Move to workspace" already
    // uses (window.kryex.workspace.pick — host-only, same guard that
    // call site uses), then open the normal editor against it. Nothing
    // new happens on disk yet at this point — .kryex/ only gets created
    // the moment they actually Save, same as every other path into this
    // editor.
    $('#mem-pi-create-btn', c)?.addEventListener('click', async () => {
      if (!window.kryex?.workspace?.pick) return;
      const picked = await window.kryex.workspace.pick().catch(() => null);
      if (!picked) return;
      openInstructions(picked);
    });
    bindInfoButtons(c);
  }

  async function openPiCatalog() {
    memView = 'pi-catalog';
    piCatalogLoading = true;
    render();
    await fetchPiCatalog();
    piCatalogLoading = false;
    if (memView === 'pi-catalog') render();
  }

  /* ── Project instructions editor (KRYEX.md, one specific repo) ──────── */
  let piLoading = false, piData = null, piDraft = '', piSaving = false, piSaved = false;
  let piUploadLoading = false, piUploadError = '';
  let piRepoOverride = null;   // set when opened from the catalog for a DIFFERENT repo than the one currently open
  let piContentsMode = 'eye';   // 'code' | 'eye' — same toggle Skills' own Contents tab uses; defaults to the rendered view, real user request ("make the eye default when someone comes to view")

  function piActiveRepo() { return piRepoOverride || currentRepo(); }

  async function fetchProjectInstructions() {
    const repo = piActiveRepo();
    if (!repo) { piData = { exists: false, filename: '.kryex/KRYEX.md', content: '', noRepo: true }; return; }
    try {
      if (HAS_HOST()) {
        const { body } = await window.__rpc('POST', '/code/project_instructions/get', { repo_root: repo });
        piData = body || { exists: false, filename: '.kryex/KRYEX.md', content: '' };
      } else {
        piData = { exists: true, filename: '.kryex/KRYEX.md', content: '# Example\nAlways run `npm test` before considering a change done.' };
      }
    } catch {
      piData = { exists: false, filename: '.kryex/KRYEX.md', content: '' };
    }
    piDraft = piData.content || '';
  }

  function renderInstructions() {
    const c = content(); if (!c) return;
    const repo = piActiveRepo();
    c.innerHTML = `
      <button class="sa-back-btn" id="mem-back">
        <svg class="ico ico-sm"><use href="#i-arrow-left"/></svg> Project instructions
      </button>
      <div class="set-title-row"><h2 style="margin:0">${repo ? esc(repo.split(/[\\/]/).filter(Boolean).pop() || repo) : 'Project instructions'}</h2>${repo ? infoBtnHtml('project-instructions') : ''}</div>
      <p class="use-caption">${repo
        ? `Read by the agent at the start of every turn against <span class="mono">${esc(repo)}</span>.`
        : `No repo is currently open — open one to view or edit its project instructions.`}</p>
      ${repo ? `
        ${piLoading && !piData ? '<div class="use-empty-inline">Loading…</div>' : `
          <div class="sk-content-toolbar" style="margin-top:0">
            <button type="button" class="sk-mode-btn ${piContentsMode === 'code' ? 'active' : ''}" data-pi-mode="code" title="Edit"><svg class="ico ico-sm"><use href="#i-code"/></svg></button>
            <button type="button" class="sk-mode-btn ${piContentsMode === 'eye' ? 'active' : ''}" data-pi-mode="eye" title="Preview"><svg class="ico ico-sm"><use href="#i-eye"/></svg></button>
            <span style="flex:1"></span>
            <button type="button" class="btn btn-outline btn-sm" id="mem-pi-upload" ${piUploadLoading ? 'disabled' : ''}>
              ${piUploadLoading
                ? `<span class="sk-addfile-spinner"></span> Extracting…`
                : `<svg class="ico ico-xs"><use href="#i-upload"/></svg> Upload`}
            </button>
          </div>
          ${piUploadError ? `
          <div class="sk-upload-warn" style="margin-top:0;margin-bottom:var(--s-2)">
            <svg class="ico ico-sm"><use href="#i-alert"/></svg>
            <span>${esc(piUploadError)}</span>
          </div>` : ''}
          <div class="use-card" style="padding:0;position:relative">
            ${piContentsMode === 'code' ? `
              <textarea id="mem-pi-editor" class="mem-pi-editor" placeholder="e.g. Always run tests before considering a change done. Never touch files under legacy/." ${piUploadLoading ? 'disabled' : ''}>${esc(piDraft)}</textarea>
              ${piUploadLoading ? `<div class="sk-addfile-overlay"><span class="sk-addfile-spinner sk-addfile-spinner-lg"></span><span>Extracting text from your file…</span></div>` : ''}
            ` : `
              <div class="plan-md" style="padding:var(--s-3);min-height:260px">${
                piDraft.trim()
                  ? (window.__kryexRenderMarkdown?.(piDraft) ?? esc(piDraft))
                  : `<span style="color:var(--text-4)">Nothing written yet.</span>`
              }</div>
            `}
          </div>
          <div style="margin-top:var(--s-3);display:flex;align-items:center;gap:10px">
            ${piContentsMode === 'code' ? `
              <button class="btn btn-primary btn-sm" id="mem-pi-save" ${piSaving ? 'disabled' : ''}>${piSaving ? 'Saving…' : 'Save'}</button>
              <span style="font:400 var(--fs-caption)/1 var(--font-ui);color:var(--text-4)">${
                piData?.exists ? `Editing ${esc(piData.filename)}` : `Will create ${esc(piData?.filename || '.kryex/KRYEX.md')}`
              }${piSaved ? ' · Saved' : ''}</span>
            ` : `
              <button class="btn btn-outline btn-sm" id="mem-pi-edit-btn"><svg class="ico ico-xs"><use href="#i-pencil"/></svg> Edit</button>
            `}
          </div>`}
      ` : ''}`;
    $('#mem-back', c)?.addEventListener('click', () => { memView = 'pi-catalog'; render(); });
    $$('[data-pi-mode]', c).forEach(b => b.addEventListener('click', () => { piContentsMode = b.dataset.piMode; render(); }));
    $('#mem-pi-edit-btn', c)?.addEventListener('click', () => { piContentsMode = 'code'; render(); });
    bindInfoButtons(c);
    $('#mem-pi-editor', c)?.addEventListener('input', (e) => { piDraft = e.target.value; piSaved = false; });
    $('#mem-pi-save', c)?.addEventListener('click', savePiEditor);
    $('#mem-pi-upload', c)?.addEventListener('click', async () => {
      const text = await pickAndExtractFileText(({ loading, error }) => {
        piUploadLoading = loading;
        piUploadError = error;
        renderInstructions();
      });
      if (text != null) {
        piDraft = text; piSaved = false;
        renderInstructions();
      }
    });
  }

  async function savePiEditor() {
    const repo = piActiveRepo();
    if (!repo) return;
    piSaving = true; render();
    try {
      if (HAS_HOST()) {
        await rpcOk('/code/project_instructions/save',
          { repo_root: repo, content: piDraft, filename: piData?.filename || '.kryex/KRYEX.md' });
      }
      piData = { ...piData, exists: true, content: piDraft };
      piSaved = true;
      fetchPiCatalog();   // this repo's entry is now new/updated -- refresh quietly for the catalog's next visit, same pattern fetchBrRepos() uses
    } catch (e) { saveFailed(e); }
    piSaving = false;
    render();
  }

  async function openInstructions(repoRootOverride) {
    memView = 'instructions';
    piRepoOverride = repoRootOverride || null;
    piLoading = true; piData = null; piSaved = false;
    piUploadLoading = false; piUploadError = ''; piContentsMode = 'eye';
    render();
    await fetchProjectInstructions();
    piLoading = false;
    if (memView === 'instructions') render();
  }

  /* ── Global instructions (machine-wide KRYEX.md, every repo) ────────── */
  // Same editor shape as the per-repo one above, deliberately — the only
  // real difference is scope (no repo_root involved at all) and endpoint.
  // Both are additive in the system prompt, not one overriding the other —
  // see code_agent.py's _global_instructions_prompt for the split.
  let giLoading = false, giData = null, giDraft = '', giSaving = false, giSaved = false;
  let giUploadLoading = false, giUploadError = '';
  let giContentsMode = 'eye';   // 'code' | 'eye' — same toggle Skills' own Contents tab uses; defaults to the rendered view, real user request ("make the eye default when someone comes to view")

  async function fetchGlobalInstructions() {
    try {
      if (HAS_HOST()) {
        const { body } = await window.__rpc('POST', '/code/global_instructions/get', {});
        giData = body || { exists: false, content: '' };
      } else {
        giData = { exists: true, content: 'Always write commit messages in the imperative mood.' };
      }
    } catch {
      giData = { exists: false, content: '' };
    }
    giDraft = giData.content || '';
  }

  function renderGlobalInstructions() {
    const c = content(); if (!c) return;
    c.innerHTML = `
      <button class="sa-back-btn" id="mem-back">
        <svg class="ico ico-sm"><use href="#i-arrow-left"/></svg> Memory
      </button>
      <h2>Global instructions</h2>
      <p class="use-caption">Read by the agent at the start of every turn, for every repo — your own standing conventions, not tied to any one project. Applies alongside that repo's own Project instructions, never in place of them.</p>
      ${giLoading && !giData ? '<div class="use-empty-inline">Loading…</div>' : `
        <div class="sk-content-toolbar" style="margin-top:0">
          <button type="button" class="sk-mode-btn ${giContentsMode === 'code' ? 'active' : ''}" data-gi-mode="code" title="Edit"><svg class="ico ico-sm"><use href="#i-code"/></svg></button>
          <button type="button" class="sk-mode-btn ${giContentsMode === 'eye' ? 'active' : ''}" data-gi-mode="eye" title="Preview"><svg class="ico ico-sm"><use href="#i-eye"/></svg></button>
          <span style="flex:1"></span>
          <button type="button" class="btn btn-outline btn-sm" id="mem-gi-upload" ${giUploadLoading ? 'disabled' : ''}>
            ${giUploadLoading
              ? `<span class="sk-addfile-spinner"></span> Extracting…`
              : `<svg class="ico ico-xs"><use href="#i-upload"/></svg> Upload`}
          </button>
        </div>
        ${giUploadError ? `
        <div class="sk-upload-warn" style="margin-top:0;margin-bottom:var(--s-2)">
          <svg class="ico ico-sm"><use href="#i-alert"/></svg>
          <span>${esc(giUploadError)}</span>
        </div>` : ''}
        <div class="use-card" style="padding:0;position:relative">
          ${giContentsMode === 'code' ? `
            <textarea id="mem-gi-editor" class="mem-pi-editor" placeholder="e.g. Always write commit messages in the imperative mood. Prefer small, focused PRs." ${giUploadLoading ? 'disabled' : ''}>${esc(giDraft)}</textarea>
            ${giUploadLoading ? `<div class="sk-addfile-overlay"><span class="sk-addfile-spinner sk-addfile-spinner-lg"></span><span>Extracting text from your file…</span></div>` : ''}
          ` : `
            <div class="plan-md" style="padding:var(--s-3);min-height:260px">${
              giDraft.trim()
                ? (window.__kryexRenderMarkdown?.(giDraft) ?? esc(giDraft))
                : `<span style="color:var(--text-4)">Nothing written yet.</span>`
            }</div>
          `}
        </div>
        <div style="margin-top:var(--s-3);display:flex;align-items:center;gap:10px">
          ${giContentsMode === 'code' ? `
            <button class="btn btn-primary btn-sm" id="mem-gi-save" ${giSaving ? 'disabled' : ''}>${giSaving ? 'Saving…' : 'Save'}</button>
            <span style="font:400 var(--fs-caption)/1 var(--font-ui);color:var(--text-4)">${giData?.exists ? 'Saved' : 'Nothing saved yet'}${giSaved ? ' · Saved' : ''}</span>
          ` : `
            <button class="btn btn-outline btn-sm" id="mem-gi-edit-btn"><svg class="ico ico-xs"><use href="#i-pencil"/></svg> Edit</button>
          `}
        </div>`}`;
    $('#mem-back', c)?.addEventListener('click', () => { memView = 'list'; render(); });
    $$('[data-gi-mode]', c).forEach(b => b.addEventListener('click', () => { giContentsMode = b.dataset.giMode; render(); }));
    $('#mem-gi-edit-btn', c)?.addEventListener('click', () => { giContentsMode = 'code'; render(); });
    $('#mem-gi-editor', c)?.addEventListener('input', (e) => { giDraft = e.target.value; giSaved = false; });
    $('#mem-gi-save', c)?.addEventListener('click', saveGiEditor);
    $('#mem-gi-upload', c)?.addEventListener('click', async () => {
      const text = await pickAndExtractFileText(({ loading, error }) => {
        giUploadLoading = loading;
        giUploadError = error;
        renderGlobalInstructions();
      });
      if (text != null) {
        giDraft = text; giSaved = false;
        renderGlobalInstructions();
      }
    });
  }

  async function saveGiEditor() {
    giSaving = true; render();
    try {
      if (HAS_HOST()) {
        await rpcOk('/code/global_instructions/save', { content: giDraft });
      }
      giData = { ...giData, exists: true, content: giDraft };
      giSaved = true;
    } catch (e) { saveFailed(e); }
    giSaving = false;
    render();
  }

  async function openGlobalInstructions() {
    memView = 'global-instructions';
    giLoading = true; giData = null; giSaved = false;
    giUploadLoading = false; giUploadError = ''; giContentsMode = 'eye';
    render();
    await fetchGlobalInstructions();
    giLoading = false;
    if (memView === 'global-instructions') render();
  }

  /* ── Skills ────────────────────────────────────────────────────────── */
  // memView states this owns: 'skills' (list), 'sk-detail'. Same
  // list->detail navigation model as everything else in this file.
  // "Upload skill" and "Create a skill" are NOT memView states — both are
  // real overlay modals (skUploadOpen/skCreateOpen below, each with its
  // own scrim+card appended to <body>), so Create can be opened directly
  // from a successful Upload parse without a page navigation in between.
  let skLoading = false, skSkills = null, skQuery = '';
  let skDetailId = null, skDetailTab = 'overview', skContentsMode = 'eye';   // defaults to the rendered view, real user request
  let skContentsDraft = '', skContentsDirty = false, skContentsSaving = false;
  let skConfirmId = null;          // row-level delete confirm (list) or detail delete confirm
  let skMenuOpenId = null;         // which row/detail's kebab menu is open
  let skCreateDraft = { name: '', trigger: '', content: '', enabled: true };
  let skCreateAddFileLoading = false, skCreateAddFileError = '';
  let skUploadDragging = false, skUploadError = '';

  async function fetchSkills() {
    try {
      if (HAS_HOST()) {
        const { body } = await window.__rpc('POST', '/code/skills/list', { repo_root: currentRepo() });
        skSkills = body?.skills || [];
      } else {
        skSkills = [
          { id: 'demo-g', name: 'commit-style', trigger: 'writing a commit message', content: 'Imperative mood, 50 char summary, reference the ticket number when there is one.', scope: 'global', shadowed: false, enabled: true, updated_at: Date.now() / 1000 },
          { id: 'demo-r', name: 'add-api-endpoint', trigger: 'adding a new REST endpoint to this service', content: '1. Add the route in routes.py\n2. Add a schema in schemas.py\n3. Add a test in tests/', scope: 'repo', shadowed: false, enabled: true, updated_at: Date.now() / 1000 - 3600 },
        ];
      }
    } catch { skSkills = skSkills || []; }
  }

  function skillMatches(s, q) {
    if (!q) return true;
    const hay = `${s.name} ${s.trigger || ''}`.toLowerCase();
    return hay.includes(q.toLowerCase());
  }

  function skillById(id) { return (skSkills || []).find(s => s.id === id) || null; }

  async function toggleSkillEnabled(s) {
    const next = !s.enabled;
    s.enabled = next;   // optimistic — this is a settings toggle, not a risky action
    render();
    try {
      if (HAS_HOST()) await rpcOk('/code/skills/toggle', { scope: s.scope, repo_root: currentRepo(), id: s.id, enabled: next });
    } catch (e) { s.enabled = !next; render(); saveFailed(e); }
  }

  function switchHtml(checked, dataAttrs) {
    return `<span class="switch" role="switch" aria-checked="${checked ? 'true' : 'false'}" tabindex="0" ${dataAttrs}></span>`;
  }

  /* ── List page ───────────────────────────────────────────────────── */
  function skScopeLabel(s) {
    return s.scope === 'org' ? 'Organization' : s.scope === 'kryex' ? 'Built into Kryex' : s.scope === 'global' ? 'Global' : 'This repo';
  }

  function skillRowHtml(s) {
    const org = s.scope === 'org' || s.scope === 'kryex';
    return `
      <div class="sk-row sk-row-clickable" data-skill-id="${esc(s.id)}">
        <div class="sk-row-name">${esc(s.name)}${s.shadowed_by_org
          ? ' <span class="sk-row-note" title="Your organization has a skill with this name; the agent uses that one.">replaced by your organization\'s</span>'
          : s.scope === 'kryex' && s.shadowed ? ' <span class="sk-row-note" title="A skill of yours or your organization\'s has this name; the agent uses that one.">replaced by yours</span>' : ''}</div>
        <div class="sk-row-meta">${relTime(s.updated_at)}</div>
        <div class="sk-row-scope">${skScopeLabel(s)}</div>
        <div class="sk-row-ctl">${org
          ? `<span class="sk-row-lock" title="${s.scope === 'kryex' ? 'Built into Kryex Code — always available, read-only' : 'Set by your organization\'s admin — always on, read-only here'}"><svg class="ico ico-sm"><use href="#i-lock"/></svg></span>`
          : switchHtml(s.enabled !== false, `data-sk-row-toggle="${esc(s.id)}"`)}</div>
      </div>`;
  }

  function skAddMenuHtml() {
    return `
      <button type="button" class="pop-item" data-sk-add="upload"><svg class="ico ico-sm"><use href="#i-upload"/></svg> Upload skill</button>
      <button type="button" class="pop-item" data-sk-add="create"><svg class="ico ico-sm"><use href="#i-pencil"/></svg> Create a skill</button>
      <button type="button" class="pop-item" data-sk-add="ask-kryex"><svg class="ico ico-sm"><use href="#i-chat"/></svg> Ask Kryex to create</button>`;
  }

  // Real user request: a THIRD way to make a skill, alongside the existing
  // manual "Create a skill" form and "Upload skill" — hand the whole job
  // to the agent instead. Closes Settings and drops the user straight into
  // the chat composer with the exact same "/create new skill" attachment
  // the composer's own "/" picker produces (see attachments.js's
  // SLASH_ACTIONS and code_agent.py's _build_skill_creation_guidance_block)
  // — same real attachment mechanism, not a second parallel one, so
  // whatever the user types next gets the identical save_skill-using,
  // advisory-guidance treatment either way. The user then just describes
  // what they want and hits Send; the agent does the rest.
  function askKryexToCreateSkill() {
    $('#settings-scrim')?.classList.remove('open');
    const cv = window.__kryexConvStore?.active?.();
    if (cv && window.__kryexAttachments) {
      if (!window.__kryexAttachments.list(cv).some(a => a.kind === 'skill-create')) {
        window.__kryexAttachments.add(cv, [{ kind: 'skill-create', name: 'create-skill', text: '' }]);
      }
    }
    const box = $('#composer-input');
    if (box) box.focus();
  }

  function ensureSkAddPopover() {
    let pop = $('#sk-add-pop');
    if (pop) return pop;
    pop = document.createElement('div');
    pop.className = 'popover'; pop.id = 'sk-add-pop';
    document.body.appendChild(pop);
    return pop;
  }

  function renderSkills() {
    const c = content(); if (!c) return;
    const _skPrev = $('#sk-search', c);
    const _skHadFocus = !!_skPrev && document.activeElement === _skPrev;
    const _skCaret = _skHadFocus ? _skPrev.selectionStart : 0;
    const filtered = (skSkills || []).filter(s => skillMatches(s, skQuery));
    const rows = filtered.map(skillRowHtml).join('');
    c.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:var(--s-3)">
        <h2 style="margin:0">Skills</h2>
        <button class="btn btn-primary btn-sm" id="sk-add-btn">Add <svg class="ico ico-xs"><use href="#i-chevron-down"/></svg></button>
      </div>
      <p class="use-caption">Global skills work in every repo; repo-specific ones only apply here and override a global skill of the same name. The toggle controls whether the agent can find and use it at all.${(skSkills || []).some(s => s.scope === 'org') ? ' <strong>Organization</strong> skills are set by your admin for everyone — always on, and read-only here.' : ''}</p>
      <div class="sk-toolbar">
        <div class="sk-search-wrap">
          <svg class="ico ico-sm"><use href="#i-search"/></svg>
          <input type="text" class="sk-search-input" id="sk-search" placeholder="Search skills…" value="${esc(skQuery)}">
        </div>
      </div>
      <div class="sk-table">
        <div class="sk-thead"><div>Skill</div><div>Last updated</div><div>Scope</div><div></div></div>
        ${
          skLoading && !skSkills ? '<div class="use-empty-inline">Loading…</div>'
          : !filtered.length ? `<div class="use-empty-inline">${skQuery ? 'No skills match your search.' : 'No skills saved yet — create one, upload one, or ask the agent to "remember this as a skill" while it\'s working.'}</div>`
          : rows
        }
      </div>`;
    $('#sk-search', c)?.addEventListener('input', (e) => { skQuery = e.target.value; render(); });
    // Every render replaces the whole page, including this input. If the person was typing in it, put the cursor back in
    // the NEW input, at the same place: otherwise the next keystroke goes nowhere and the box has to be clicked again
    // after every character (this also covers a re-render that arrives a moment after typing, e.g. the list reloading).
    if (_skHadFocus) {
      const nextInput = $('#sk-search', c);
      if (nextInput) { nextInput.focus(); try { nextInput.setSelectionRange(_skCaret, _skCaret); } catch (_) { /* not a text field */ } }
    }
    $$('.sk-row-clickable', c).forEach(row => {
      row.addEventListener('click', (e) => {
        if (e.target.closest('[data-sk-row-toggle]')) return;
        openSkillDetail(row.dataset.skillId);
      });
    });
    $$('[data-sk-row-toggle]', c).forEach(el => {
      el.addEventListener('click', (e) => { e.stopPropagation(); toggleSkillEnabled(skillById(el.dataset.skRowToggle)); });
    });
    $('#sk-add-btn', c)?.addEventListener('click', (e) => {
      e.stopPropagation();
      // Captured now, not read off `e` inside the rAF callback below — a
      // DOM event's `currentTarget` is only valid WHILE it's dispatching;
      // by the next animation frame it's already null, so
      // `window.__kryexAnchorPopover?.(e.currentTarget, ...)` silently
      // no-ops (optional-chained past a null check deeper in that helper)
      // and the popover never gets positioned — it opens with no
      // width/position, effectively invisible. This IS the "Add button is
      // non-functional" bug: every other popover trigger in the app
      // captures its anchor element into a local first; this one didn't.
      const btn = e.currentTarget;
      const pop = ensureSkAddPopover();
      const wasOpen = pop.classList.contains('open');
      $$('.popover').forEach(p => p.classList.remove('open'));
      if (wasOpen) return;
      pop.innerHTML = skAddMenuHtml();
      pop.classList.add('open');
      requestAnimationFrame(() => window.__kryexAnchorPopover?.(btn, pop, { align: 'right', preferBelow: true }));
      $$('[data-sk-add]', pop).forEach(b => b.addEventListener('click', () => {
        pop.classList.remove('open');
        if (b.dataset.skAdd === 'create') openCreateSkill();
        else if (b.dataset.skAdd === 'ask-kryex') askKryexToCreateSkill();
        else openUploadSkill();
      }));
    });
  }

  /* ── Create a skill (real overlay modal, same shape as Upload skill) ──
     Was an in-page memView sub-page; promoted to the SAME scrim/card
     pattern as Upload (.sk-upload-scrim/.sk-upload-card) for two reasons:
     it needs to be reachable mid-review straight off a successful upload
     parse (handleSkillUpload hands off into this exact modal, prefilled,
     without a page navigation in between), and the reference design this
     was built against shows it as a dialog, not a settings sub-page. */
  let skCreateOpen = false;

  function ensureSkCreateModal() {
    let el = $('#sk-create-modal');
    if (el) return el;
    el = document.createElement('div');
    el.className = 'sk-upload-scrim';
    el.id = 'sk-create-modal';
    document.body.appendChild(el);
    el.addEventListener('click', (e) => { if (e.target === el) closeCreateSkill(); });
    return el;
  }
  function openCreateSkill() {
    skCreateDraft = { name: '', trigger: '', content: '', enabled: true };
    skCreateAddFileLoading = false; skCreateAddFileError = '';
    skCreateOpen = true;
    renderSkCreateModal();
  }
  function closeCreateSkill() {
    skCreateOpen = false;
    renderSkCreateModal();
  }
  async function handleCreateAddFileClick() {
    const text = await pickAndExtractFileText(({ loading, error }) => {
      skCreateAddFileLoading = loading;
      skCreateAddFileError = error;
      renderSkCreateModal();
    });
    if (text != null) {
      // Deliberately NO structure requirement here, unlike Upload skill's
      // SKILL.md/frontmatter contract — name and description are already
      // their own fields on THIS form, so the file just needs to BE the
      // instructions, raw, whatever it actually contains.
      skCreateDraft.content = text;
      renderSkCreateModal();
    }
  }

  function renderSkCreateModal() {
    const el = $('#sk-create-modal');
    if (!skCreateOpen) { el?.classList.remove('open'); return; }
    const modal = ensureSkCreateModal();
    modal.classList.add('open');
    const d = skCreateDraft;
    const canCreate = d.name.trim() && d.content.trim();
    const busy = skCreateAddFileLoading;
    modal.innerHTML = `
      <div class="sk-upload-card sk-create-card" role="dialog" aria-modal="true" aria-labelledby="sk-create-title">
        <div class="sk-upload-head">
          <h2 id="sk-create-title">Create a skill</h2>
          <button type="button" class="btn btn-icon btn-sm" id="sk-create-close" aria-label="Close"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>
        </div>
        <label class="sk-field-label" for="sk-create-name">Skill name</label>
        <input type="text" class="sk-editor-name" id="sk-create-name" placeholder="e.g. weekly-status-report" value="${esc(d.name)}">
        <label class="sk-field-label" for="sk-create-trigger">Description</label>
        <textarea class="sk-editor-trigger" id="sk-create-trigger" placeholder="When does this apply? e.g. Use when asked for a status update or progress summary.">${esc(d.trigger)}</textarea>
        <div class="sk-content-toolbar">
          <label class="sk-field-label" style="margin:0" for="sk-create-content">Instructions</label>
          <span style="flex:1"></span>
          <button type="button" class="btn btn-outline btn-sm" id="sk-create-addfile" ${busy ? 'disabled' : ''}>
            ${busy
              ? `<span class="sk-addfile-spinner"></span> Extracting…`
              : `<svg class="ico ico-xs"><use href="#i-plus"/></svg> Add file`}
          </button>
          <button type="button" class="btn btn-icon btn-sm" id="sk-create-copy" title="Copy" aria-label="Copy"><svg class="ico ico-sm"><use href="#i-copy"/></svg></button>
        </div>
        ${skCreateAddFileError ? `
        <div class="sk-upload-warn" style="margin-top:0;margin-bottom:var(--s-2)">
          <svg class="ico ico-sm"><use href="#i-alert"/></svg>
          <span>${esc(skCreateAddFileError)}</span>
        </div>` : ''}
        <div class="use-card" style="padding:0;position:relative">
          <textarea class="mem-pi-editor" id="sk-create-content" style="min-height:220px" placeholder="The actual procedure or knowledge, written as instructions to follow — or click Add file to load one from a document." ${busy ? 'disabled' : ''}>${esc(d.content)}</textarea>
          ${busy ? `<div class="sk-addfile-overlay"><span class="sk-addfile-spinner sk-addfile-spinner-lg"></span><span>Extracting text from your file…</span></div>` : ''}
        </div>
        <div class="sk-create-enable-row">
          <div>
            <div class="sk-create-enable-label">Enable this skill</div>
            <div class="sk-create-enable-sub">Off saves it, but the agent won't find or use it until you turn it on.</div>
          </div>
          ${switchHtml(d.enabled !== false, `id="sk-create-enable-toggle"`)}
        </div>
        <div class="sk-create-actions">
          <button class="btn btn-outline btn-sm" id="sk-create-cancel">Cancel</button>
          <button class="btn btn-primary btn-sm" id="sk-create-submit" ${canCreate && !busy ? '' : 'disabled'}>Create</button>
        </div>
      </div>`;
    $('#sk-create-close', modal)?.addEventListener('click', closeCreateSkill);
    $('#sk-create-cancel', modal)?.addEventListener('click', closeCreateSkill);
    $('#sk-create-name', modal)?.addEventListener('input', (e) => { skCreateDraft.name = e.target.value; syncCreateSubmit(); });
    $('#sk-create-trigger', modal)?.addEventListener('input', (e) => { skCreateDraft.trigger = e.target.value; });
    $('#sk-create-content', modal)?.addEventListener('input', (e) => { skCreateDraft.content = e.target.value; syncCreateSubmit(); });
    $('#sk-create-submit', modal)?.addEventListener('click', submitCreateSkill);
    $('#sk-create-enable-toggle', modal)?.addEventListener('click', (e) => {
      skCreateDraft.enabled = !(skCreateDraft.enabled !== false);
      e.currentTarget.setAttribute('aria-checked', skCreateDraft.enabled ? 'true' : 'false');
    });
    $('#sk-create-addfile', modal)?.addEventListener('click', handleCreateAddFileClick);
    $('#sk-create-copy', modal)?.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(skCreateDraft.content || ''); } catch {}
    });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && skCreateOpen) closeCreateSkill();
  });
  function syncCreateSubmit() {
    const btn = $('#sk-create-submit');
    if (btn) btn.disabled = !(skCreateDraft.name.trim() && skCreateDraft.content.trim());
  }
  async function submitCreateSkill() {
    try {
      if (HAS_HOST()) {
        await rpcOk('/code/skills/save', {
          scope: 'global', name: skCreateDraft.name.trim(),
          trigger: skCreateDraft.trigger.trim(), content: skCreateDraft.content,
          enabled: skCreateDraft.enabled !== false,
        });
      }
    } catch (e) { saveFailed(e); return; }   // keep the form open so nothing typed is lost
    closeCreateSkill();
    skLoading = true; render();
    await fetchSkills();
    skLoading = false; render();
  }

  /* ── Upload skill (real overlay modal) ───────────────────────────────
     The ONE Skills sub-view that's a genuine floating dialog rather than
     an in-page view like list/create/detail above — a file-drop-and-
     validate step reads as a distinct, momentary action, not "another
     settings page", so it gets pulled out of memView entirely and lives
     as its own scrim+card appended to <body> (same shape as .sp-edit-
     scrim/.sp-edit-card elsewhere — see components.css), sitting strictly
     above the Settings modal via z-overlay+1 regardless of DOM order.
     Open/close is independent of render()'s normal memView dispatch;
     renderSkUploadModal() is called directly by every state change
     (open, drag, error, close) and is a no-op paint when not open. */
  let skUploadOpen = false;

  // Kryex's real skill-file contract: a SKILL.md-shaped file — YAML
  // frontmatter (--- ... ---) with at least a `name` field, optionally
  // `description` (mapped to the skill's `trigger` — "when does this
  // apply", the same field the Create-a-skill form asks for), then the
  // skill's actual instructions as the body below the closing ---. This
  // mirrors the real SKILL.md convention (name/description in frontmatter,
  // procedure in the body) rather than inventing a Kryex-only shape, so a
  // skill written for one is legible as the other. Returns either
  // {ok:true, name, trigger, content} or {ok:false, error} — `error` is
  // exactly what the upload modal's warning banner shows, so every
  // rejection reason here needs to already read like a finished sentence.
  function parseSkillFile(text) {
    const raw = String(text || '');
    const fmMatch = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw);
    if (!fmMatch) return { ok: false, error: 'SKILL.md must start with YAML frontmatter (---)' };
    const [, frontmatter, body] = fmMatch;
    // Deliberately not a real YAML parser — the same "just enough" line-
    // scan every frontmatter reader in this app already uses (see the
    // memory-file frontmatter this session's own auto-memory writes):
    // `key: value`, one per line, quotes stripped. Anything fancier
    // (nested maps, lists) isn't part of this contract.
    const field = (key) => {
      const m = new RegExp(`^${key}:\\s*(.*)$`, 'm').exec(frontmatter);
      return m ? m[1].trim().replace(/^["']|["']$/g, '') : '';
    };
    const name = field('name');
    if (!name) return { ok: false, error: "The frontmatter is missing a 'name' field." };
    const description = field('description');
    const content = body.trim();
    if (!content) return { ok: false, error: 'There’s no content below the frontmatter — a skill needs actual instructions in the body.' };
    return { ok: true, name: name.slice(0, 80), trigger: description.slice(0, 200), content };
  }

  function ensureSkUploadModal() {
    let el = $('#sk-upload-modal');
    if (el) return el;
    el = document.createElement('div');
    el.className = 'sk-upload-scrim';
    el.id = 'sk-upload-modal';
    document.body.appendChild(el);
    el.addEventListener('click', (e) => { if (e.target === el) closeUploadSkill(); });
    return el;
  }

  function openUploadSkill() {
    skUploadError = ''; skUploadDragging = false; skUploadOpen = true;
    renderSkUploadModal();
  }
  function closeUploadSkill() {
    skUploadOpen = false;
    renderSkUploadModal();
  }

  function renderSkUploadModal() {
    const el = $('#sk-upload-modal');
    if (!skUploadOpen) { el?.classList.remove('open'); return; }
    const modal = ensureSkUploadModal();
    modal.classList.add('open');
    modal.innerHTML = `
      <div class="sk-upload-card" role="dialog" aria-modal="true" aria-labelledby="sk-upload-title">
        <div class="sk-upload-head">
          <h2 id="sk-upload-title">Upload skill</h2>
          <button type="button" class="btn btn-icon btn-sm" id="sk-upload-close" aria-label="Close"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>
        </div>
        <p class="sk-upload-desc">A SKILL.md-shaped file — name (and optionally a description of when to use it) in a YAML frontmatter block, then the actual instructions below it. After upload you'll get a chance to review and edit everything before it's saved.</p>
        ${skUploadError ? `
        <div class="sk-upload-warn">
          <svg class="ico ico-sm"><use href="#i-alert"/></svg>
          <span>${esc(skUploadError)}</span>
        </div>` : ''}
        <div class="sk-upload-drop ${skUploadDragging ? 'dragover' : ''}" id="sk-upload-drop">
          <svg class="ico" style="width:28px;height:28px"><use href="#i-paperclip"/></svg>
          <span>Drag and drop or click to upload</span>
          <input type="file" id="sk-upload-input" accept=".md" style="display:none">
        </div>
        <div class="sk-upload-reqs">File requirements
          <ul>
            <li>A .md file that starts with YAML frontmatter (---) including a name field</li>
          </ul>
        </div>
      </div>`;
    $('#sk-upload-close', modal)?.addEventListener('click', closeUploadSkill);
    const drop = $('#sk-upload-drop', modal);
    const input = $('#sk-upload-input', modal);
    drop?.addEventListener('click', () => input?.click());
    input?.addEventListener('change', () => { if (input.files?.[0]) handleSkillUpload(input.files[0]); });
    drop?.addEventListener('dragover', (e) => { e.preventDefault(); if (!skUploadDragging) { skUploadDragging = true; renderSkUploadModal(); } });
    drop?.addEventListener('dragleave', () => { skUploadDragging = false; renderSkUploadModal(); });
    drop?.addEventListener('drop', (e) => {
      e.preventDefault(); skUploadDragging = false;
      const f = e.dataTransfer?.files?.[0];
      if (f) handleSkillUpload(f);
    });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && skUploadOpen) closeUploadSkill();
  });

  async function handleSkillUpload(file) {
    skUploadError = '';
    if (!/\.md$/i.test(file.name)) {
      skUploadError = 'Only .md files are supported.';
      renderSkUploadModal();
      return;
    }
    const text = await file.text();
    const parsed = parseSkillFile(text);
    if (!parsed.ok) { skUploadError = parsed.error; renderSkUploadModal(); return; }
    // Valid structure — but nothing is saved yet. Hand off to the exact
    // same review/edit form "Create a skill" uses, prefilled from what was
    // just parsed, so the user sees and can tweak the name/trigger/content
    // before anything actually lands in skills.json. Only that form's own
    // Create button writes it for real.
    closeUploadSkill();
    skCreateDraft = { name: parsed.name, trigger: parsed.trigger, content: parsed.content, enabled: true };
    skCreateAddFileLoading = false; skCreateAddFileError = '';
    skCreateOpen = true;
    renderSkCreateModal();
  }

  /* ── Skill detail ────────────────────────────────────────────────── */
  function openSkillDetail(id) {
    memView = 'sk-detail';
    skDetailId = id; skDetailTab = 'overview'; skContentsMode = 'eye';
    skConfirmId = null; skMenuOpenId = null;
    const s = skillById(id);
    skContentsDraft = s?.content || ''; skContentsDirty = false;
    render();
  }

  function skDetailMenuHtml(s) {
    return `
      <button type="button" class="pop-item" data-sk-menu-action="try"><svg class="ico ico-sm"><use href="#i-chat"/></svg> Try in chat</button>
      ${s.read_only ? '' : `<button type="button" class="pop-item" data-sk-menu-action="suggest"><svg class="ico ico-sm"><use href="#i-send"/></svg> Suggest to your organization</button>`}
      ${s.read_only ? '' : `<button type="button" class="pop-item pop-item-danger" data-sk-menu-action="delete"><svg class="ico ico-sm"><use href="#i-trash"/></svg> Remove</button>`}`;
  }

  function skDetailSub(s) {
    if (s.scope === 'org') return `Organization skill · set by your admin for everyone · read-only here${s.version ? ` · v${esc(String(s.version))}` : ''}`;
    if (s.scope === 'kryex') return 'Built into Kryex Code · uses the libraries Kryex ships, nothing to install · read-only';
    return s.scope === 'global' ? 'Global skill · usable in every repo' : `Repo skill · ${esc(s.repo_root || 'this repo')} only`;
  }

  function renderSkDetail() {
    const c = content(); if (!c) return;
    const s = skillById(skDetailId);
    if (!s) { memView = 'skills'; render(); return; }
    const confirmingDelete = skConfirmId === s.id;
    if (s.read_only) skContentsMode = 'eye';   // organization skills can't be edited here
    c.innerHTML = `
      <button class="sa-back-btn" id="mem-back">
        <svg class="ico ico-sm"><use href="#i-arrow-left"/></svg> Skills
      </button>
      <div class="sk-detail-head">
        <div>
          <div class="sk-detail-title">${esc(s.name)}
            <button type="button" class="btn btn-icon btn-sm" data-info="sk-precedence" title="More info" aria-label="More info"><svg class="ico ico-xs"><use href="#i-help"/></svg></button>
          </div>
          <div class="sk-detail-sub">${skDetailSub(s)}</div>
        </div>
        <div class="sk-detail-ctl">
          ${s.read_only
            ? `<span class="sk-row-lock" title="Set by your organization's admin"><svg class="ico ico-sm"><use href="#i-lock"/></svg></span>`
            : switchHtml(s.enabled !== false, `id="sk-detail-toggle"`)}
          <button type="button" class="btn btn-icon btn-sm" id="sk-detail-menu-btn" title="More" aria-label="More"><svg class="ico ico-sm"><use href="#i-more-vert"/></svg></button>
        </div>
      </div>
      ${s.shadowed_by_org ? `
        <div class="cap-warn-note">Your organization has a skill with this name, so the agent uses the organization's version. Rename this one to use both.</div>` : ''}
      ${confirmingDelete ? `
        <div class="cap-warn-note" style="display:flex;align-items:center;gap:10px">
          <span>Delete "${esc(s.name)}"? This can't be undone.</span>
          <span style="flex:1"></span>
          <button class="btn btn-outline btn-sm" id="sk-detail-del-cancel">Cancel</button>
          <button class="btn btn-sm" style="background:var(--danger);color:#fff" id="sk-detail-del-confirm">Delete</button>
        </div>` : ''}
      <div class="sk-tabs">
        <button type="button" class="sk-tab ${skDetailTab === 'overview' ? 'active' : ''}" data-sk-tab="overview">Overview</button>
        <button type="button" class="sk-tab ${skDetailTab === 'contents' ? 'active' : ''}" data-sk-tab="contents">Contents</button>
      </div>
      ${skDetailTab === 'overview' ? `
        <div class="sk-overview-grid">
          <div class="sk-overview-desc">${esc(s.trigger) || '<span style="color:var(--text-4)">No trigger description saved.</span>'}</div>
          <div class="sk-trigger-card">
            <div class="sk-trigger-card-label">Use in chat</div>
            <div class="sk-trigger-card-value">/${esc(s.name)}</div>
          </div>
        </div>` : `
        <div class="sk-contents-toolbar">
          ${s.read_only ? '' : `<button type="button" class="sk-mode-btn ${skContentsMode === 'code' ? 'active' : ''}" data-sk-mode="code" title="Edit"><svg class="ico ico-sm"><use href="#i-code"/></svg></button>`}
          <button type="button" class="sk-mode-btn ${skContentsMode === 'eye' ? 'active' : ''}" data-sk-mode="eye" title="Preview"><svg class="ico ico-sm"><use href="#i-eye"/></svg></button>
        </div>
        <div class="use-card" style="padding:0">
          ${skContentsMode === 'code'
            ? `<textarea class="mem-pi-editor" id="sk-contents-editor" style="min-height:260px">${esc(skContentsDraft)}</textarea>`
            // Real, reported bug: this used to just escape-and-dump the raw
            // text (literal *asterisks*/- dashes/# hashes visible, no real
            // structure) — the SAME already-proven renderer chat messages
            // and the Plan panel use (window.__kryexRenderMarkdown,
            // stream.js), same .plan-md styling (headings/bold/lists/code/
            // tables all real), not a new library or a second renderer.
            : `<div class="plan-md" style="padding:var(--s-3);min-height:260px">${window.__kryexRenderMarkdown?.(skContentsDraft) ?? esc(skContentsDraft)}</div>`}
        </div>
        <div style="margin-top:var(--s-3);display:flex;align-items:center;gap:10px">
          ${skContentsMode === 'code' ? `
            <button class="btn btn-primary btn-sm" id="sk-contents-save" ${skContentsDirty && !skContentsSaving ? '' : 'disabled'}>${skContentsSaving ? 'Saving…' : 'Save'}</button>
            ${skContentsDirty ? '<span style="font:400 var(--fs-caption)/1 var(--font-ui);color:var(--text-4)">Unsaved changes</span>' : ''}
          ` : s.read_only ? `
            <span style="font:400 var(--fs-caption)/1.4 var(--font-ui);color:var(--text-4)">Managed by your organization's admin in the Kryex console.</span>
          ` : `
            <button class="btn btn-outline btn-sm" id="sk-contents-edit-btn"><svg class="ico ico-xs"><use href="#i-pencil"/></svg> Edit</button>
          `}
        </div>
      `}`;
    $('#mem-back', c)?.addEventListener('click', () => { memView = 'skills'; render(); });
    $('#sk-detail-toggle', c)?.addEventListener('click', () => toggleSkillEnabled(s));
    $$('[data-sk-tab]', c).forEach(b => b.addEventListener('click', () => { skDetailTab = b.dataset.skTab; render(); }));
    $$('[data-sk-mode]', c).forEach(b => b.addEventListener('click', () => { skContentsMode = b.dataset.skMode; render(); }));
    $('#sk-contents-edit-btn', c)?.addEventListener('click', () => { skContentsMode = 'code'; render(); });
    $('#sk-contents-editor', c)?.addEventListener('input', (e) => { skContentsDraft = e.target.value; skContentsDirty = true; syncContentsSave(); });
    $('#sk-contents-save', c)?.addEventListener('click', saveSkillContents);
    $('#sk-detail-del-cancel', c)?.addEventListener('click', () => { skConfirmId = null; render(); });
    $('#sk-detail-del-confirm', c)?.addEventListener('click', () => deleteSkill(s.id, s.scope));
    bindInfoButtons(c);
    $('#sk-detail-menu-btn', c)?.addEventListener('click', (e) => {
      e.stopPropagation();
      // Same fix as the Add button above — capture before the rAF, not
      // `e.currentTarget` inside it (already null by then).
      const btn = e.currentTarget;
      const pop = ensureSkAddPopover();
      const wasOpen = pop.classList.contains('open');
      $$('.popover').forEach(p => p.classList.remove('open'));
      if (wasOpen) return;
      pop.innerHTML = skDetailMenuHtml(s);
      pop.classList.add('open');
      requestAnimationFrame(() => window.__kryexAnchorPopover?.(btn, pop, { align: 'right', preferBelow: true }));
      $$('[data-sk-menu-action]', pop).forEach(b => b.addEventListener('click', () => {
        pop.classList.remove('open');
        if (b.dataset.skMenuAction === 'try') tryInAgent(s);
        else if (b.dataset.skMenuAction === 'suggest') openSuggestSkill(s);
        else { skConfirmId = s.id; render(); }
      }));
    });
  }
  function syncContentsSave() {
    const btn = $('#sk-contents-save');
    if (btn) btn.disabled = !skContentsDirty;
  }
  async function saveSkillContents() {
    const s = skillById(skDetailId);
    if (!s) return;
    skContentsSaving = true; render();
    try {
      if (HAS_HOST()) {
        await rpcOk('/code/skills/save', {
          scope: s.scope, repo_root: s.repo_root || currentRepo(),
          name: s.name, trigger: s.trigger || '', content: skContentsDraft,
        });
      }
      s.content = skContentsDraft;
      skContentsDirty = false;
    } catch (e) { saveFailed(e); }
    skContentsSaving = false;
    render();
  }
  /* ── Suggest a personal skill to the organization ──────────────────────
     The org's admins get it in their Inbox / Skills page and approve it into an
     organization skill (they can edit it first) or decline it. Status shows in
     Settings > My requests, where it can also be withdrawn. */
  let skSuggest = null;     // { skill, note, busy, error }
  function ensureSkSuggestModal() {
    let el = $('#sk-suggest-modal');
    if (el) return el;
    el = document.createElement('div');
    el.className = 'sk-upload-scrim';
    el.id = 'sk-suggest-modal';
    document.body.appendChild(el);
    el.addEventListener('click', (e) => { if (e.target === el && !skSuggest?.busy) closeSuggestSkill(); });
    return el;
  }
  function openSuggestSkill(s) {
    skSuggest = { skill: s, note: '', busy: false, error: '' };
    renderSuggestModal();
  }
  function closeSuggestSkill() {
    skSuggest = null;
    $('#sk-suggest-modal')?.classList.remove('open');
  }
  function renderSuggestModal() {
    if (!skSuggest) return;
    const m = ensureSkSuggestModal();
    m.classList.add('open');
    const { skill, note, busy, error } = skSuggest;
    m.innerHTML = `
      <div class="sk-upload-card" role="dialog" aria-modal="true" aria-labelledby="sk-suggest-title" style="width:min(560px, calc(100vw - 64px))">
        <div class="sk-upload-head">
          <h2 id="sk-suggest-title">Suggest to your organization</h2>
          <button type="button" class="btn btn-icon btn-sm" id="sk-suggest-close" aria-label="Close" ${busy ? 'disabled' : ''}><svg class="ico ico-sm"><use href="#i-x"/></svg></button>
        </div>
        <p class="use-caption" style="margin-top:0">Your organization's admins will review “${esc(skill.name)}”. If they approve it, it becomes an organization skill everyone they choose can use — they may edit it first. You'll see their decision in Settings › My requests.</p>
        <label class="sk-field-label" for="sk-suggest-note">Why should your organization have it? <span style="color:var(--text-4)">(optional)</span></label>
        <textarea class="sk-editor-trigger" id="sk-suggest-note" maxlength="1000" placeholder="e.g. Saves me an hour every release — the team could use it too." ${busy ? 'disabled' : ''}>${esc(note)}</textarea>
        ${error ? `<div class="sk-upload-warn" style="margin-top:var(--s-2)"><svg class="ico ico-sm"><use href="#i-alert"/></svg><span>${esc(error)}</span></div>` : ''}
        <div style="display:flex;justify-content:flex-end;gap:var(--s-2);margin-top:var(--s-3)">
          <button type="button" class="btn btn-outline btn-sm" id="sk-suggest-cancel" ${busy ? 'disabled' : ''}>Cancel</button>
          <button type="button" class="btn btn-primary btn-sm" id="sk-suggest-send" ${busy ? 'disabled' : ''}>${busy ? 'Sending…' : 'Send to admins'}</button>
        </div>
      </div>`;
    $('#sk-suggest-close', m)?.addEventListener('click', closeSuggestSkill);
    $('#sk-suggest-cancel', m)?.addEventListener('click', closeSuggestSkill);
    $('#sk-suggest-note', m)?.addEventListener('input', (e) => { skSuggest.note = e.target.value; });
    $('#sk-suggest-send', m)?.addEventListener('click', sendSuggestSkill);
    if (!busy) $('#sk-suggest-note', m)?.focus();
  }
  async function sendSuggestSkill() {
    if (!skSuggest || skSuggest.busy) return;
    skSuggest.busy = true; skSuggest.error = ''; renderSuggestModal();
    try {
      const s = skSuggest.skill;
      if (!HAS_HOST()) throw new Error('Open Kryex Code to suggest a skill.');
      const res = await rpcOk('/code/org/suggest_skill', { scope: s.scope, repo_root: currentRepo(), id: s.id, note: skSuggest.note });
      closeSuggestSkill();
      window.__kryexToast?.(res?.body?.message || 'Sent to your organization\'s admins.', { level: 'info', duration: 5000 });
    } catch (e) {
      if (!skSuggest) return;
      skSuggest.busy = false; skSuggest.error = (e && e.message) || "Couldn't send it."; renderSuggestModal();
    }
  }

  function tryInAgent(s) {
    // Real, reported bug: this used to drop "/skill-name " into the
    // composer as PLAIN TEXT, hoping the model would recognize it — but
    // that's not how a skill actually reaches the model at all (see
    // code_agent.py's _build_skill_attachment_block): only a REAL
    // attachment item (kind:'skill') gets resolved server-side via
    // _find_skill and its full content appended to the task. Plain text
    // never did that, so the skill's content genuinely never reached the
    // agent — same class of bug, same real fix, as askKryexToCreateSkill
    // right below: use the exact same attachment mechanism the composer's
    // own "/" picker uses, not a second, weaker parallel path.
    $('#settings-scrim')?.classList.remove('open');
    const cv = window.__kryexConvStore?.active?.();
    if (cv && window.__kryexAttachments) {
      if (!window.__kryexAttachments.list(cv).some(a => a.kind === 'skill' && a.name === s.name)) {
        window.__kryexAttachments.add(cv, [{ kind: 'skill', name: s.name, text: s.trigger || '' }]);
      }
    }
    const box = $('#composer-input');
    if (box) box.focus();
  }
  async function deleteSkill(id, scope) {
    skConfirmId = null;
    const wasDetail = memView === 'sk-detail';
    try {
      if (HAS_HOST()) await rpcOk('/code/skills/delete', { scope, repo_root: currentRepo(), id });
    } catch (e) { saveFailed(e); render(); return; }   // not deleted: keep it in the list
    skSkills = (skSkills || []).filter(s => s.id !== id);
    if (wasDetail) memView = 'skills';
    render();
  }

  async function openSkills() {
    memView = 'skills';
    skLoading = true; skSkills = null; skQuery = ''; skConfirmId = null;
    render();
    await fetchSkills();
    skLoading = false;
    if (memView === 'skills') render();
  }

  function skPrecedenceInfoHtml() {
    return `
      <div class="cap-info-block">
        <div class="cap-info-state cap-info-state-on"><b>Global</b> — usable in every repo, from the moment it's saved.</div>
        <div class="cap-info-state"><b>This repo</b> — usable only when this exact repo is open. If a repo-specific skill shares a name with a global one, the repo-specific version wins here — the global one is simply not shown while this repo's is available.</div>
        <div class="cap-info-footnote">The toggle above controls whether the agent can find or load this skill at all — a disabled skill stays here so you can turn it back on.</div>
      </div>`;
  }

  // Real user feedback: the full "where it lives / legacy fallback" story
  // used to sit as one dense, always-visible paragraph under the heading —
  // technically complete, but overwhelming for what's meant to be a quick
  // list/editor page. Moved behind the SAME (i) info-button popover every
  // other Memory setting already uses for its own "more detail on demand"
  // content — the caption itself now stays to one short, calm sentence.
  function piInfoHtml() {
    return `
      <div class="cap-info-block">
        <div class="cap-info-state cap-info-state-on"><b>Where it lives</b> — .kryex/KRYEX.md at that repo's root. An older repo that already has a KRYEX.md, AGENTS.md, or .kryexrules directly at its root keeps using that same file — nothing is ever moved or duplicated.</div>
        <div class="cap-info-state"><b>Read every turn</b> — by the agent, for that specific repo only. General conventions and standing rules, not the per-correction memory "Remember corrections" tracks above.</div>
        <div class="cap-info-footnote">Separate from Global instructions below — that one applies to every repo, this one only to its own.</div>
      </div>`;
  }

  /* ── List + dispatch ───────────────────────────────────────────────── */
  function infoBtnHtml(id) {
    return `<button type="button" class="btn btn-icon btn-sm" data-info="${id}" title="More info" aria-label="More info">
      <svg class="ico ico-xs"><use href="#i-help"/></svg>
    </button>`;
  }
  function ensureInfoPopover() {
    let pop = $('#mem-info-pop');
    if (pop) return pop;
    pop = document.createElement('div');
    pop.className = 'popover cap-info-pop';
    pop.id = 'mem-info-pop';
    pop.innerHTML = `<div class="cap-info-pop-text"></div>`;
    document.body.appendChild(pop);
    return pop;
  }
  function bindInfoButtons(c) {
    const pop = ensureInfoPopover();
    bindMemInfoModal();
    $$('[data-info]', c).forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.info;
        // The three settings this feedback was about get the full
        // structured modal (what it does / example / on-off guidance) —
        // everything else keeps the lighter hover popover.
        if (MEM_INFO_CONTENT[id]) { openMemInfoModal(id); return; }
        const alreadyOpenForThis = pop.classList.contains('open') && pop.dataset.for === id;
        $$('.popover').forEach(p => p.classList.remove('open'));
        if (alreadyOpenForThis) return;
        const textEl = pop.querySelector('.cap-info-pop-text');
        if (id === 'sk-precedence') textEl.innerHTML = skPrecedenceInfoHtml();
        else if (id === 'project-instructions') textEl.innerHTML = piInfoHtml();
        else textEl.textContent = '';
        pop.dataset.for = id;
        pop.classList.add('open');
        requestAnimationFrame(() => window.__kryexAnchorPopover?.(btn, pop, { align: 'right', preferBelow: true }));
      });
    });
  }

  function renderList() {
    const c = content(); if (!c) return;
    c.innerHTML = `
      <h2>Memory</h2>
      <p class="use-caption">What Kryex remembers about your work, and how it's used.</p>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Remember corrections for this repo</span>${infoBtnHtml('behavioral-rules')}</div>
          <div class="set-desc">When you deny an action and explain why, that correction is remembered for this repo and quietly applied on future turns — in every session, so you don't repeat yourself.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center;gap:10px">
          <button class="btn btn-outline btn-sm" id="mem-br-manage-btn">Manage <svg class="ico ico-xs"><use href="#i-chevron-right"/></svg></button>
          <span class="switch" role="switch" aria-checked="true" tabindex="0" id="mem-behavioral-rules-switch"></span>
        </div>
      </div>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Project instructions</span></div>
          <div class="set-desc">A KRYEX.md the agent reads every turn against that specific repo — general conventions, not per-correction memory.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center">
          <button class="btn btn-outline btn-sm" id="mem-pi-manage-btn">Manage <svg class="ico ico-xs"><use href="#i-chevron-right"/></svg></button>
        </div>
      </div>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Global instructions</span></div>
          <div class="set-desc">Your own standing conventions, applied to every repo — separate from and additive with each repo's own Project instructions.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center">
          <button class="btn btn-outline btn-sm" id="mem-gi-manage-btn">Edit <svg class="ico ico-xs"><use href="#i-chevron-right"/></svg></button>
        </div>
      </div>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Remember failed attempts across sessions</span>${infoBtnHtml('failed-attempts')}</div>
          <div class="set-desc">When Kryex hits the same failure 6 times in a row on a real task, that's remembered for this repo — so a brand-new session doesn't blindly repeat it.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center">
          <span class="switch" role="switch" aria-checked="true" tabindex="0" id="mem-failed-attempts-switch"></span>
        </div>
      </div>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Auto-recover from stuck loops</span>${infoBtnHtml('stuck-loop-recovery')}</div>
          <div class="set-desc">If Kryex gets genuinely stuck on the same failure, it compresses the stuck part of the conversation and starts fresh from the original goal instead of digging in further.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center">
          <span class="switch" role="switch" aria-checked="true" tabindex="0" id="mem-stuck-loop-recovery-switch"></span>
        </div>
      </div>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Auto-clean no-workspace sessions after</span></div>
          <div class="set-desc">How long a conversation with no project folder keeps its private scratch files before Kryex clears it — "Keep this session" (per-session, in the sidebar) always overrides this regardless of what's set here.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center">
          <select class="input" id="mem-sandbox-retention-select" style="width:auto;min-width:110px">
            <option value="7">7 days</option>
            <option value="30">30 days</option>
            <option value="90">90 days</option>
            <option value="0">Never</option>
          </select>
        </div>
      </div>`;
    bindBehavioralRulesSwitch();
    bindFailedAttemptsSwitch();
    bindStuckLoopRecoverySwitch();
    bindInfoButtons(c);
    $('#mem-br-manage-btn', c)?.addEventListener('click', openBehavioralRepos);
    $('#mem-pi-manage-btn', c)?.addEventListener('click', openPiCatalog);
    $('#mem-gi-manage-btn', c)?.addEventListener('click', openGlobalInstructions);
    if (retentionDays === null) fetchRetentionDays().then(() => { if (sectionOpen()) bindSandboxRetentionSelect(); });
    else bindSandboxRetentionSelect();
  }

  function render() {
    if (!sectionOpen()) return;
    if (memView === 'br-repos') renderBrRepos();
    else if (memView === 'br-rules') renderBrRules();
    else if (memView === 'global-instructions') renderGlobalInstructions();
    else if (memView === 'pi-catalog') renderPiCatalog();
    else if (memView === 'instructions') renderInstructions();
    else if (memView === 'skills') renderSkills();
    else if (memView === 'sk-detail') renderSkDetail();
    else renderList();
  }

  window.addEventListener('kryex:settings-section-shown', (e) => {
    const sec = e.detail?.section;
    if (sec === 'memory') { memView = 'list'; render(); }
    else if (sec === 'skills') { openSkills(); }
    // any other section: leave memView as-is — sectionOpen()'s own gate
    // keeps this file from rendering into a section it doesn't own.
    // Upload/Create both live outside memView entirely (see their own
    // blocks above), so they need this explicit close here — otherwise
    // leaving Skills for another section while one is open would strand
    // it floating on top of whatever section the user just switched to.
    if (sec !== 'skills') {
      if (skUploadOpen) closeUploadSkill();
      if (skCreateOpen) closeCreateSkill();
    }
  });

  // Real, reported gap: the sidebar's own session kebab menu (Pin/Archive/
  // Move/Rename/…) had no path at all into a session's own project
  // instructions — reaching them meant leaving the session, opening
  // Settings, finding Memory, then finding that exact repo in the catalog.
  // Deep-links straight past the catalog into the editor for ONE specific
  // repo (sessions.js calls this with that session's own real repo_path).
  // Opens the catalog FIRST (state + a real fetch, same as clicking
  // "Manage" normally would) so Back from the editor lands on a populated
  // list, not a stale/empty one — then immediately overwrites memView to
  // the editor. Both calls are synchronous; 'kryex:settings-section-shown'
  // (dispatched by __kryexOpenSettings, called by sessions.js right before
  // this) resets memView to 'list' in the SAME synchronous turn, so this
  // function correctly runs and wins right after it, not racing it.
  window.__kryexOpenProjectInstructionsFor = (repoRoot) => {
    if (!repoRoot) return;
    openPiCatalog();
    openInstructions(repoRoot);
  };
  // Command palette: the skills list (fetched once if this page hasn't
  // loaded it yet), opening one skill's detail, and Global instructions.
  window.__kryexSkillsForSearch = () => (skSkills ? skSkills.map(s => ({
    id: s.id, name: s.name, trigger: s.trigger || '', scope: s.scope || '', enabled: s.enabled !== false })) : null);
  let skPrefetching = null;
  window.__kryexPrefetchSkills = () => {
    if (skSkills || skPrefetching) return skPrefetching || Promise.resolve();
    skPrefetching = fetchSkills().finally(() => { skPrefetching = null; });
    return skPrefetching;
  };
  window.__kryexOpenSkill = async (id) => {
    window.__kryexOpenSettings?.('skills');   // -> openSkills(): resets and refetches
    for (let i = 0; i < 60 && (skLoading || !skSkills); i++) await new Promise(r => setTimeout(r, 50));
    if (memView === 'skills' && skillById(id)) openSkillDetail(id);
  };
  window.__kryexOpenGlobalInstructions = () => {
    window.__kryexOpenSettings?.('memory');
    openGlobalInstructions();
  };
})();
