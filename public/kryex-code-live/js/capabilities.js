/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Settings > Capabilities.

   Owns the whole section (mirrors account.js/usage.js's "mount and take
   over" pattern — prototype.js's SECTIONS.capabilities is just a
   `<h2>Capabilities</h2>` placeholder shown for the instant before this
   file's listener replaces it). List page: one row per capability.
   Clicking "View audit" drills into a detail page with real usage data;
   Back returns to the list. Same list <-> detail navigation model as the
   Sub-agents dock panel (panels.js), not a popover or modal.

   Save Cost's own real global on/off state lives in cost.js — this file
   only renders the switch and the audit numbers, never owns the value.

   "What Kryex remembers" (behavioral rules / corrections, project
   instructions, skills) lives under Settings > Memory (memory.js), not
   here — this file owns pure on/off feature toggles only.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const fmt = (n) => {
    n = Number(n) || 0;
    if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
    if (n >= 1_000) return (n / 1_000).toFixed(1) + 'k';
    return String(Math.round(n));
  };

  const content = () => $('#settings-content');
  const sectionOpen = () => window.__kryexCurrentSettingsSection?.() === 'capabilities';

  let capOpen = false;    // false = list, true = Save Cost audit detail
  let auditData = null;   // last-known cost_savings — kept across re-opens so revisiting doesn't flash empty
  let auditLoading = false;

  // Real, LOCAL data — POST /code/usage/dashboard (backend's
  // usage_dashboard(), see code_agent.py's _record_cost_stat) — every
  // edit_file/batch_replace call ever made on this machine, no day-range
  // filter, because "show all data" is the whole point of an audit page.
  // Deliberately NOT the same endpoint the gateway-usage Settings > Usage
  // page uses (/account/usage, Kryex Cloud) — this is local tool-call
  // history, not token spend.
  async function fetchAudit() {
    try {
      const HAS_HOST = typeof window.kryex !== 'undefined';
      if (HAS_HOST) {
        const { body } = await window.__rpc('POST', '/code/usage/dashboard', {});
        auditData = body?.cost_savings || null;
      } else {
        // Prototype mode has no local backend to ask — a fixture in the
        // same shape the real endpoint returns, matching usage.js's own
        // dual-mode convention.
        auditData = {
          batch_replace_calls: 3, batch_replace_files: 11, batch_replace_round_trips_saved: 8,
          edit_file_calls_save_cost_on: 4, edit_file_calls_save_cost_off: 21,
        };
      }
    } catch {
      auditData = null;
    }
  }

  // Real audited counts only — no fabricated token/dollar projection (see
  // _record_cost_stat's docstring). round_trips_saved is true by
  // construction (files_covered - call_count), not an estimate.
  function auditHtml() {
    if (auditLoading && !auditData) {
      return `<div class="use-tiles" style="margin-bottom:0">${
        '<div class="use-tile"><div class="skel" style="width:60%;height:11px;border-radius:5px"></div><div class="skel" style="width:40%;height:20px;border-radius:5px;margin-top:8px"></div></div>'.repeat(4)
      }</div>`;
    }
    const cs = auditData;
    if (!cs) return `<div class="use-empty-inline">Couldn't load cost-savings data.</div>`;
    const hasAny = (cs.batch_replace_calls || 0) + (cs.edit_file_calls_save_cost_on || 0) + (cs.edit_file_calls_save_cost_off || 0) > 0;
    if (!hasAny) {
      return `<div class="use-empty-inline">No edit_file or batch_replace calls recorded yet. Turn Save Cost on above, then try a multi-file rename — usage shows up here.</div>`;
    }
    // requested > covered means some matched files were skipped (ambiguous/
    // no actual occurrence after the glob matched them) — shown honestly
    // as "20/23 files" instead of collapsing to just "20 files", which
    // would look identical to a clean full match. See _record_cost_stat.
    const requested = cs.batch_replace_files_requested ?? cs.batch_replace_files;
    const filesLabel = requested > cs.batch_replace_files
      ? `${fmt(cs.batch_replace_files)}/${fmt(requested)} files covered`
      : `${fmt(cs.batch_replace_files)} files covered`;
    return `<div class="use-tiles" style="margin-bottom:0">
      <div class="use-tile"><div class="use-tile-k">batch_replace calls</div><div class="use-tile-v num">${fmt(cs.batch_replace_calls)}</div><div class="use-tile-sub">${filesLabel}</div></div>
      <div class="use-tile"><div class="use-tile-k">Round trips avoided</div><div class="use-tile-v num">${fmt(cs.batch_replace_round_trips_saved)}</div><div class="use-tile-sub">vs one edit_file call per file</div></div>
      <div class="use-tile"><div class="use-tile-k">edit_file · Save Cost ON</div><div class="use-tile-v num">${fmt(cs.edit_file_calls_save_cost_on)}</div><div class="use-tile-sub">single-file edits, still needed</div></div>
      <div class="use-tile"><div class="use-tile-k">edit_file · Save Cost OFF</div><div class="use-tile-v num">${fmt(cs.edit_file_calls_save_cost_off)}</div><div class="use-tile-sub">the old way, for comparison</div></div>
    </div>`;
  }

  function bindSwitch() {
    const el = $('#cap-save-cost-switch');
    if (!el) return;
    const sync = () => el.setAttribute('aria-checked', window.__kryexSaveCost?.() ? 'true' : 'false');
    const toggle = (e) => {
      e.stopPropagation();
      window.__kryexSetSaveCost?.(!window.__kryexSaveCost?.());
      sync();
    };
    el.addEventListener('click', toggle);
    el.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(e); } });
    sync();
  }

  // ON = 'markitdown' (extracted-text flow, the shipped default — universal,
  // works with every model regardless of provider). OFF = 'direct' (raw file
  // to the model, provider-native document support only — costs more, PDF
  // only, and simply doesn't work on a provider/endpoint with no native
  // document reading; a rejection surfaces a clear in-chat error rather than
  // failing silently, but this toggle is the one place to warn BEFORE that
  // happens). Real-time, same localStorage-backed contract as Save Cost —
  // see doc_extract.js.
  function bindDocExtractSwitch() {
    const el = $('#cap-doc-extract-switch');
    const warn = $('#cap-doc-extract-warn');
    if (!el) return;
    const sync = () => {
      const on = window.__kryexDocExtractMode?.() === 'markitdown';
      el.setAttribute('aria-checked', on ? 'true' : 'false');
      if (warn) warn.style.display = on ? 'none' : 'flex';
    };
    const toggle = (e) => {
      e.stopPropagation();
      const next = window.__kryexDocExtractMode?.() === 'markitdown' ? 'direct' : 'markitdown';
      window.__kryexSetDocExtractMode?.(next);
      sync();
    };
    el.addEventListener('click', toggle);
    el.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(e); } });
    sync();
  }

  // OFF (default) = submit_plan always confirms, even in Bypass mode. ON =
  // Bypass mode's own submit_plan calls auto-approve with no pause — the
  // deliberate, bypass-SCOPED escape hatch; every other permission mode
  // ignores this entirely and always confirms. Real-time, same
  // localStorage-backed contract as every other capability here — see
  // plan-confirm.js.
  function bindPlanConfirmSwitch() {
    const el = $('#cap-plan-confirm-switch');
    if (!el) return;
    const sync = () => el.setAttribute('aria-checked', window.__kryexSkipPlanConfirmInBypass?.() ? 'true' : 'false');
    const toggle = (e) => {
      e.stopPropagation();
      window.__kryexSetSkipPlanConfirmInBypass?.(!window.__kryexSkipPlanConfirmInBypass?.());
      sync();
    };
    el.addEventListener('click', toggle);
    el.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(e); } });
    sync();
  }

  // OFF (default) = even in Bypass mode, an action that would leave the
  // sandbox still needs your approval every time (even a path you typed
  // yourself), and so do destructive commands. ON = Bypass never asks to
  // leave the sandbox or before a destructive command either, full stop — a real increase in unattended reach, not
  // just fewer prompts. Bypass-SCOPED, same shape as plan-confirm's own
  // toggle right above; every other permission mode ignores this
  // entirely. See full-autonomy.js.
  function bindFullAutonomySwitch() {
    const el = $('#cap-full-autonomy-switch');
    if (!el) return;
    const sync = () => el.setAttribute('aria-checked', window.__kryexFullAutonomyBypass?.() ? 'true' : 'false');
    // Turning it ON goes through the same confirm dialog as the approval
    // card's "Turn on Full autonomy…" (it used to flip silently here);
    // turning it OFF is always instant.
    let asking = false;
    const toggle = async (e) => {
      e.stopPropagation();
      if (asking) return;
      const turnOn = !window.__kryexFullAutonomyBypass?.();
      if (turnOn) {
        asking = true;
        let ok = false;
        try { ok = !!(await window.__kryexConfirmFullAutonomy?.()); } catch { ok = false; }
        asking = false;
        if (!ok) { sync(); return; }
      }
      window.__kryexSetFullAutonomyBypass?.(turnOn);
      sync();
    };
    el.addEventListener('click', toggle);
    el.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(e); } });
    sync();
  }

  // ON (default) = render_design (inline SVG mockups/diagrams) is offered
  // to the model. OFF = removed from the tool list entirely, every turn —
  // real-time, same localStorage-backed contract as every other capability
  // here — see design-capability.js.
  function bindDesignSwitch() {
    const el = $('#cap-design-switch');
    if (!el) return;
    const example = $('#cap-design-example');
    const sync = () => {
      const on = !!window.__kryexDesignEnabled?.();
      el.setAttribute('aria-checked', on ? 'true' : 'false');
      // The example preview mirrors live: full-color when the capability
      // would actually render this, dimmed with a "here's what turning it
      // on gets you" overlay when it wouldn't — same live-preview idea as
      // Appearance's theme cards, adapted to a single on/off toggle instead
      // of a pick-one-of-three choice.
      example?.classList.toggle('disabled', !on);
    };
    const toggle = (e) => {
      e.stopPropagation();
      window.__kryexSetDesignEnabled?.(!window.__kryexDesignEnabled?.());
      sync();
    };
    el.addEventListener('click', toggle);
    el.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(e); } });
    sync();
  }

  // Show thinking -- on by default (show-thinking.js owns the value; the backend stops asking for thinking when off).
  function bindShowThinkingSwitch() {
    const el = $('#cap-show-thinking-switch');
    if (!el) return;
    const sync = () => el.setAttribute('aria-checked', window.__kryexShowThinking?.() !== false ? 'true' : 'false');
    const toggle = async (e) => {
      e.stopPropagation();
      await window.__kryexSetShowThinking?.(!(window.__kryexShowThinking?.() !== false));
      sync();
    };
    el.addEventListener('click', toggle);
    el.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(e); } });
    showThinkingSync = sync;
    sync();
  }
  let showThinkingSync = null;      // the rendered switch, if any; one listener for the module's life
  window.addEventListener('kryex:show-thinking', () => showThinkingSync?.());

  // Credit Kryex in commits and pull requests -- on by default. When on, a commit the agent makes ends with a
  // "Co-Authored-By: Kryex Code" line and a pull request it opens ends with "Generated with Kryex Code"; off, it adds
  // neither. Sent with every turn (stream.js / side-chat.js: credit_kryex), read by code_agent.py's _credit_prompt.
  const CREDIT_KEY = 'kryex.creditCommits';
  window.__kryexCreditKryex = () => {
    try { return localStorage.getItem(CREDIT_KEY) !== 'false'; } catch { return true; }
  };
  function bindModelSuggestSwitch() {
    const el = $('#cap-model-suggest-switch');
    if (!el) return;
    const on = () => window.__kryexModelSuggest?.isOn?.() !== false;
    const sync = () => el.setAttribute('aria-checked', on() ? 'true' : 'false');
    const toggle = (e) => {
      e.stopPropagation();
      window.__kryexModelSuggest?.setOn?.(!on());
      sync();
    };
    el.addEventListener('click', toggle);
    el.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(e); } });
    sync();
  }

  function bindSwitchCostSwitch() {
    const el = $('#cap-switch-cost-switch');
    if (!el) return;
    const key = () => window.__kryexModelSwitchCost?.LS_OFF || 'kryex.modelSwitchCost.off';
    const on = () => { try { return localStorage.getItem(key()) !== '1'; } catch { return true; } };
    const sync = () => el.setAttribute('aria-checked', on() ? 'true' : 'false');
    const toggle = (e) => {
      e.stopPropagation();
      try { if (on()) localStorage.setItem(key(), '1'); else localStorage.removeItem(key()); } catch {}
      sync();
    };
    el.addEventListener('click', toggle);
    el.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(e); } });
    sync();
  }

  // Said once, the first time Kryex commits or opens a pull request with the credit on: what it adds, and one click
  // to stop it (the same switch as Settings › Capabilities). stream.js calls this for every run_command it shows.
  const CREDIT_NOTICE_KEY = 'kryex.creditNotice.v1';
  window.__kryexCreditNotice = (cmd) => {
    try {
      if (!window.__kryexCreditKryex() || localStorage.getItem(CREDIT_NOTICE_KEY)) return;
      if (!/\bgit\s+commit\b|\bgh\s+pr\s+create\b|\bglab\s+mr\s+create\b/i.test(String(cmd || ''))) return;
      localStorage.setItem(CREDIT_NOTICE_KEY, '1');
    } catch { return; }
    window.__kryexToast?.('Kryex adds “Co-Authored-By: Kryex Code” to commits and “Generated with Kryex Code” to pull requests it makes. Click here to stop adding it (Settings › Capabilities).', {
      level: 'info', duration: 16000, icon: 'i-git-branch',
      onClick: () => {
        try { localStorage.setItem(CREDIT_KEY, 'false'); } catch {}
        document.querySelector('#cap-credit-switch')?.setAttribute('aria-checked', 'false');
        window.__kryexToast?.('Done: Kryex won’t credit itself in commits or pull requests. Turn it back on in Settings › Capabilities.', { level: 'info', duration: 5000 });
      },
    });
  };

  function bindCreditSwitch() {
    const el = $('#cap-credit-switch');
    if (!el) return;
    const sync = () => el.setAttribute('aria-checked', window.__kryexCreditKryex() ? 'true' : 'false');
    const toggle = (e) => {
      e.stopPropagation();
      try { localStorage.setItem(CREDIT_KEY, window.__kryexCreditKryex() ? 'false' : 'true'); } catch {}
      sync();
    };
    el.addEventListener('click', toggle);
    el.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(e); } });
    sync();
  }

  // Global on/off for the small hover cards on icon-only controls app-wide
  // (composer Attach, the context/permission-mode chips, the titlebar's
  // icon row, the dock menu's items — see ui-tips-settings.js and
  // components.css' [data-tip] rules). One flag, applied instantly via
  // html[data-tips-off] the moment it's flipped — nothing to reload.
  // Desktop (OS) notifications -- turn finished / needs permission /
  // background job / admin decision, shown while the window isn't focused.
  // On by default; stream.js's osNotify() checks this before every one.
  const OS_NOTIF_KEY = 'kryex.osNotifications';
  window.__kryexOsNotificationsEnabled = () => {
    try { return localStorage.getItem(OS_NOTIF_KEY) !== 'false'; } catch { return true; }
  };
  function bindOsNotificationsSwitch() {
    const el = $('#cap-os-notif-switch');
    if (!el) return;
    const sync = () => el.setAttribute('aria-checked', window.__kryexOsNotificationsEnabled() ? 'true' : 'false');
    const toggle = (e) => {
      e.stopPropagation();
      try { localStorage.setItem(OS_NOTIF_KEY, window.__kryexOsNotificationsEnabled() ? 'false' : 'true'); } catch {}
      sync();
    };
    el.addEventListener('click', toggle);
    el.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(e); } });
    sync();
    // macOS / Windows decide whether Kryex may show notifications at all, and
    // neither tells the app when they're blocked -- so offer the exact page.
    const btn = $('#cap-os-notif-settings');
    if (btn) {
      if (typeof window.kryex === 'undefined' || /Linux/i.test(navigator.platform || '')) btn.style.display = 'none';
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        window.kryex?.postToHost?.(JSON.stringify({ command: 'openMacSettingsPane', pane: 'notifications' }));
      });
    }
  }

  function bindUiTipsSwitch() {
    const el = $('#cap-ui-tips-switch');
    if (!el) return;
    const sync = () => el.setAttribute('aria-checked', window.__kryexUiTipsEnabled?.() ? 'true' : 'false');
    const toggle = (e) => {
      e.stopPropagation();
      window.__kryexSetUiTipsEnabled?.(!window.__kryexUiTipsEnabled?.());
      sync();
    };
    el.addEventListener('click', toggle);
    el.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(e); } });
    sync();
  }

  // Live example — a small, always-present architecture-diagram mockup
  // (Frontend -> API -> Database) showing concretely what render_design
  // produces, not just describing it in a sentence. Real user request,
  // explicitly modeled on Appearance's theme-card previews: "show them how
  // it's gonna look, live, before they enable it." Built from a plain
  // inline SVG (no library, matches this app's existing icon-sprite
  // convention) so it costs nothing to render and needs no network.
  function designExampleHtml() {
    return `
      <div class="design-example" id="cap-design-example">
        <div class="design-example-label">Example — what render_design produces</div>
        <svg class="design-example-svg" viewBox="0 0 300 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <defs>
            <marker id="dex-arrowhead" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
              <path class="dex-arrow-head" d="M0,0 L8,4 L0,8 Z"/>
            </marker>
          </defs>
          <rect class="dex-box" x="6" y="30" width="82" height="40" rx="8"/>
          <text class="dex-text" x="47" y="54" text-anchor="middle">Frontend</text>
          <line class="dex-arrow" x1="88" y1="50" x2="118" y2="50" marker-end="url(#dex-arrowhead)"/>
          <rect class="dex-box dex-box-accent" x="121" y="30" width="58" height="40" rx="8"/>
          <text class="dex-text dex-text-accent" x="150" y="54" text-anchor="middle">API</text>
          <line class="dex-arrow" x1="179" y1="50" x2="209" y2="50" marker-end="url(#dex-arrowhead)"/>
          <rect class="dex-box" x="212" y="30" width="82" height="40" rx="8"/>
          <text class="dex-text" x="253" y="54" text-anchor="middle">Database</text>
        </svg>
        <div class="design-example-overlay">
          <svg class="ico ico-sm"><use href="#i-lock"/></svg>
          <span>Preview — turn this on to generate diagrams like this, live, in chat</span>
        </div>
      </div>`;
  }

  // Three-way choice, not a boolean — real architectural discussion with
  // the user, not invented unilaterally. 'always' is the default (zero
  // behavior change for anyone who never touches this). Phase 1 hid
  // ask_questions/delegate_task/background-job tools; Phase 2 added
  // browser_* (11 tools) and web_research to the lazy set too, with their
  // existing refusal-nudge logic taught to auto-discover the moment a
  // refusal fires. Phase 3 added render_design (when Design & Diagrams is
  // on), and save_skill/search_skills/load_skill (see memory.js).
  const TOOL_LOADING_MODES = [
    { id: 'auto', label: 'Auto', desc: 'Kryex decides, using the active model’s real context window.' },
    { id: 'on_demand', label: 'On-demand', desc: 'Load rarely-used tools when needed. More messages, lower token cost.' },
    { id: 'always', label: 'Always available', desc: 'Every tool ready from the start. Fewer messages, best accuracy.' },
  ];

  function toolLoadingModeHtml() {
    const current = window.__kryexToolLoadingMode?.() || 'always';
    return `
      <div class="cn2-mode-row tl-mode-row" id="cap-tool-loading-row">
        ${TOOL_LOADING_MODES.map(m => `
          <button type="button" class="cn2-mode-opt ${current === m.id ? 'on' : ''}" data-tl-mode="${m.id}">
            <span class="cn2-mode-label">${m.label}</span>
            <span class="cn2-mode-desc">${m.desc}</span>
          </button>`).join('')}
      </div>`;
  }

  function bindToolLoadingMode() {
    const row = $('#cap-tool-loading-row');
    if (!row) return;
    $$('[data-tl-mode]', row).forEach(btn => {
      btn.addEventListener('click', () => {
        window.__kryexSetToolLoadingMode?.(btn.dataset.tlMode);
        $$('[data-tl-mode]', row).forEach(b => b.classList.toggle('on', b === btn));
      });
    });
  }

  function toolLoadingInfoHtml() {
    return `
      <div class="cap-info-block">
        <div class="cap-info-state cap-info-state-on"><b>Always available (default)</b> — every tool's full schema is sent every turn, exactly like before this setting existed. Zero change unless you pick something else.</div>
        <div class="cap-info-state"><b>On-demand</b> — infrequently-used tools (asking clarifying questions, delegating to a sub-agent, checking background jobs, browsing the web, web research, rendering a design when that capability is on, and skills) are hidden until the agent explicitly needs them — either by searching for them, or automatically the moment it actually tries to use one. Saves real tokens on turns that never touch these, at the cost of one extra round-trip the first time one actually is needed.</div>
        <div class="cap-info-state"><b>Auto</b> — Kryex picks Always or On-demand for you, using the active model's real context window (a small/uncalibrated model gets On-demand, where the savings matter; a large-context model gets Always, where a discovery round-trip isn't worth it).</div>
        <div class="cap-info-footnote">Only a subset of tools is ever hidden — everyday tools like read_file, edit_file, and run_command are always available under every mode.</div>
      </div>`;
  }

  function planConfirmInfoHtml() {
    return `
      <div class="cap-info-block">
        <div class="cap-info-state cap-info-state-on"><b>Off (default)</b> — when the agent proposes a plan for a non-trivial task, you review and approve it before anything runs — in every mode, including Bypass. Bypass skips per-action approval cards, but plan sign-off is a separate checkpoint.</div>
        <div class="cap-info-state"><b>On</b> — Bypass mode's own plan proposals auto-approve immediately, no pause at all. Scoped to Bypass only — Manual, Accept-edits, Plan, and Auto always confirm a plan regardless of this setting.</div>
        <div class="cap-info-footnote">Plan mode itself always requires a plan for anything non-trivial; other modes only propose one when the agent judges the task complex or risky enough to want your sign-off.</div>
      </div>`;
  }

  function fullAutonomyInfoHtml() {
    return `
      <div class="cap-info-block">
        <div class="cap-info-state cap-info-state-on"><b>Off (default, recommended)</b> — even in Bypass mode, reading/writing/running something OUTSIDE this session's working directory still stops for your approval, every time — even if you typed that exact path yourself. The card shows which folder is the sandbox and which target it wants, so you can decide in one click. Delete, format and force-reset style commands also still ask in Bypass mode.</div>
        <ul class="cap-info-list">
          <li>Closes a real incident: without this gate, an agent asked a vague question with no project open scanned the entire drive on its own — Documents, Desktop, other unrelated folders — with zero warning.</li>
        </ul>
        <div class="cap-info-state cap-info-state-off"><b>On</b> — Bypass mode never asks to leave the sandbox, and never asks before a destructive command, full stop. The agent can read, write, or run anything it decides it needs to, anywhere reachable on this machine, with no prompt at any point — the same unattended reach every OTHER Bypass action already has, extended to the two categories that were deliberately held back.</div>
        <div class="cap-info-footnote">Scoped to Bypass only — Manual, Accept-edits, Plan, and Auto are completely unaffected by this toggle either way.</div>
      </div>`;
  }

  // Structured (not one wall-of-text paragraph) — built via DOM, not a plain
  // string, since this one has real sub-sections worth visually separating.
  function docExtractInfoHtml() {
    return `
      <div class="cap-info-block">
        <div class="cap-info-state cap-info-state-on"><b>On (default)</b> — a PDF/DOCX/XLSX/PPTX is converted to plain text locally before any model sees it.</div>
        <ul class="cap-info-list">
          <li>Cheaper — roughly the token cost of the document's real content, not the raw file.</li>
          <li>Works with every model, including ones with no document support at all.</li>
        </ul>
        <div class="cap-info-state cap-info-state-off"><b>Off</b> — a PDF is sent to the model as-is, using that provider's own native reading.</div>
        <ul class="cap-info-list">
          <li>Anthropic, Gemini, and Mistral get a real, working attempt.</li>
          <li>Your configured OpenAI-compatible / Azure / Ollama / LM Studio endpoint also gets a real attempt — support depends on that specific endpoint.</li>
          <li>DOCX/XLSX/PPTX have no direct-upload path on any provider — those always need extraction on.</li>
        </ul>
        <div class="cap-info-footnote">If extraction can't find readable text (e.g. a scanned page with no text layer), you'll be asked before anything is sent directly instead.</div>
      </div>`;
  }

  // Same structured treatment as doc-extract's, above — previously a single
  // wall-of-text paragraph per capability, real user feedback that it read
  // worse than doc-extract's clean on/off breakdown right next to it.
  function saveCostInfoHtml() {
    return `
      <div class="cap-info-block">
        <div class="cap-info-state cap-info-state-on"><b>On</b> — nudges the agent toward a cheaper, deterministic tool path when one is genuinely equivalent to what it would otherwise do.</div>
        <ul class="cap-info-list">
          <li>Example: batch_replace for an identical change across several files, instead of one edit_file call per file.</li>
          <li>Never changes what the agent is allowed to do, or how anything is gated — a pure efficiency preference layered on top.</li>
        </ul>
        <div class="cap-info-state cap-info-state-off"><b>Off (default)</b> — the agent always uses its normal, per-file tool paths, with no cost nudge either way.</div>
        <div class="cap-info-footnote">View audit above shows real, measured call counts — never a fabricated token or dollar estimate.</div>
      </div>`;
  }

  function designInfoHtml() {
    return `
      <div class="cap-info-block">
        <div class="cap-info-state cap-info-state-on"><b>On (default)</b> — the agent can generate an inline SVG mockup or diagram (UI panel, layout, architecture) right in the chat when you ask it to show or design something visual.</div>
        <ul class="cap-info-list">
          <li>Renders live — zoomable, copyable as SVG code or image, downloadable.</li>
          <li>See the example above for what this actually looks like.</li>
        </ul>
        <div class="cap-info-state cap-info-state-off"><b>Off</b> — that tool is removed entirely; the agent can never reach for it, for any request.</div>
        <ul class="cap-info-list">
          <li>You still get a plain-text description of what it would have shown, plus a one-line reminder of where to turn this back on.</li>
        </ul>
        <div class="cap-info-footnote">Either way, a request for a table, list, or other plain-text format always gets a normal markdown table/list, never a diagram — that's a separate fix, not something this toggle controls.</div>
      </div>`;
  }

  function infoBtnHtml(id) {
    return `<button type="button" class="btn btn-icon btn-sm" data-info="${id}" title="More info" aria-label="More info">
      <svg class="ico ico-xs"><use href="#i-help"/></svg>
    </button>`;
  }

  // One shared popover, reused for whichever info button was last clicked —
  // same open/position/outside-click-close contract as every other popover
  // in the app (window.__kryexAnchorPopover + prototype.js's global
  // click-outside handler, which closes any .popover.open automatically).
  function ensureInfoPopover() {
    let pop = $('#cap-info-pop');
    if (pop) return pop;
    pop = document.createElement('div');
    pop.className = 'popover cap-info-pop';
    pop.id = 'cap-info-pop';
    pop.innerHTML = `<div class="cap-info-pop-text"></div>`;
    document.body.appendChild(pop);
    return pop;
  }

  function bindInfoButtons(c) {
    const pop = ensureInfoPopover();
    $$('[data-info]', c).forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.info;
        const alreadyOpenForThis = pop.classList.contains('open') && pop.dataset.for === id;
        $$('.popover').forEach(p => p.classList.remove('open'));
        if (alreadyOpenForThis) return;
        const textEl = pop.querySelector('.cap-info-pop-text');
        if (id === 'doc-extract') textEl.innerHTML = docExtractInfoHtml();
        else if (id === 'save-cost') textEl.innerHTML = saveCostInfoHtml();
        else if (id === 'design') textEl.innerHTML = designInfoHtml();
        else if (id === 'tool-loading') textEl.innerHTML = toolLoadingInfoHtml();
        else if (id === 'plan-confirm') textEl.innerHTML = planConfirmInfoHtml();
        else if (id === 'full-autonomy') textEl.innerHTML = fullAutonomyInfoHtml();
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
      <h2>Capabilities</h2>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Save Cost</span>${infoBtnHtml('save-cost')}</div>
          <div class="set-desc">Nudges the agent toward cheaper, equivalent tool paths — no change to what it's allowed to do.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center;gap:10px">
          <button class="btn btn-outline btn-sm" id="cap-save-cost-audit-btn">View audit <svg class="ico ico-xs"><use href="#i-chevron-right"/></svg></button>
          <span class="switch" role="switch" aria-checked="false" tabindex="0" id="cap-save-cost-switch"></span>
        </div>
      </div>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Document text extraction</span>${infoBtnHtml('doc-extract')}</div>
          <div class="set-desc">Converts attached PDF/DOCX/XLSX/PPTX to text locally before any model sees it — cheaper, and works with every model.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center">
          <span class="switch" role="switch" aria-checked="true" tabindex="0" id="cap-doc-extract-switch"></span>
        </div>
      </div>
      <div class="cap-warn-note" id="cap-doc-extract-warn" style="display:none">
        <svg class="ico ico-sm"><use href="#i-alert"/></svg>
        <span>Not every model supports reading a document directly — Anthropic, Gemini, and Mistral do; support elsewhere depends on your specific endpoint. An attachment that isn't supported shows a clear error in chat rather than failing silently, but turning extraction back on works with everything.</span>
      </div>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Design &amp; Diagrams</span>${infoBtnHtml('design')}</div>
          <div class="set-desc">Lets the agent generate inline SVG mockups and diagrams when you ask to show or design something visual.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center">
          <span class="switch" role="switch" aria-checked="true" tabindex="0" id="cap-design-switch"></span>
        </div>
      </div>
      ${designExampleHtml()}
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Show thinking</span></div>
          <div class="set-desc">See the model think as it works: a faded block in the chat, right where it happened — before a tool call, between steps, before the answer. It folds away when the model moves on; click to read it again. Shown for models that share their thinking (Claude, Gemini, DeepSeek, Qwen and other reasoning models — marked in the model picker); some, like OpenAI's GPT-5, keep it private. Never sent back to the model, and it doesn't change what it costs.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center">
          <span class="switch" role="switch" aria-checked="true" tabindex="0" id="cap-show-thinking-switch"></span>
        </div>
      </div>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Suggest a model for new conversations</span></div>
          <div class="set-desc">While you write a conversation's first message, Kryex looks at the task on this computer and, when another of your models clearly fits better, offers it above the composer: one that can see your images, a stronger one for a big multi-step job, or a lighter, cheaper one for a quick question on your own key. Only before the first message: switching later makes the model read the whole conversation again at full price.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center">
          <span class="switch" role="switch" aria-checked="true" tabindex="0" id="cap-model-suggest-switch"></span>
        </div>
      </div>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Ask before a model switch that costs more</span></div>
          <div class="set-desc">Each model keeps its own copy of the conversation for about 5 minutes after its last message, and re-reads it at a tenth of the price. Switching to another model in that time makes the new one read the whole conversation again at full price, so Kryex asks first and says how big it is. After those 5 minutes, or on a local model, switching costs nothing extra and nothing is asked.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center">
          <span class="switch" role="switch" aria-checked="true" tabindex="0" id="cap-switch-cost-switch"></span>
        </div>
      </div>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Credit Kryex in commits and pull requests</span></div>
          <div class="set-desc">Commits the agent makes end with “Co-Authored-By: Kryex Code”, and pull requests it opens end with “Generated with Kryex Code”. Turn off to leave both out.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center">
          <span class="switch" role="switch" aria-checked="true" tabindex="0" id="cap-credit-switch"></span>
        </div>
      </div>
      <div class="set-row set-row-stack">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Tool Loading</span>${infoBtnHtml('tool-loading')}</div>
          <div class="set-desc">Controls how many tool definitions the agent is sent every turn — matters most for smaller models with tight context windows.</div>
        </div>
        ${toolLoadingModeHtml()}
      </div>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Never confirm plans in Bypass mode</span>${infoBtnHtml('plan-confirm')}</div>
          <div class="set-desc">Bypass mode still asks you to review a proposed plan by default. Turn this on for true zero-interruption in Bypass specifically — every other mode always confirms a plan regardless of this.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center">
          <span class="switch" role="switch" aria-checked="false" tabindex="0" id="cap-plan-confirm-switch"></span>
        </div>
      </div>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Full autonomy in Bypass mode</span>${infoBtnHtml('full-autonomy')}</div>
          <div class="set-desc">Bypass mode still asks before leaving this session's working directory, and before delete, format and force-reset style commands. Turn this on to remove both checks too — the agent can then reach anywhere on this machine and run those commands with no prompt at all.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center">
          <span class="switch" role="switch" aria-checked="false" tabindex="0" id="cap-full-autonomy-switch"></span>
        </div>
      </div>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Interface tooltips</span></div>
          <div class="set-desc">Small hover explanations on icon-only controls — Attach, the context and permission-mode chips, the titlebar's icons, and the dock menu's items. Off removes all of them at once, everywhere.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center">
          <span class="switch" role="switch" aria-checked="true" tabindex="0" id="cap-ui-tips-switch"></span>
        </div>
      </div>
      <div class="set-row">
        <div class="set-info">
          <div class="set-title-row"><span class="set-title">Desktop notifications</span></div>
          <div class="set-desc">A system notification when a task finishes, fails or needs your permission, a background job ends, or an admin decides on a request — only while Kryex isn't the focused window. If none appear, your system may be blocking them for Kryex.</div>
        </div>
        <div class="set-ctl" style="display:flex;align-items:center;gap:10px">
          <button class="btn btn-outline btn-sm" id="cap-os-notif-settings" type="button">Notification settings</button>
          <span class="switch" role="switch" aria-checked="true" tabindex="0" id="cap-os-notif-switch"></span>
        </div>
      </div>`;
    bindSwitch();
    bindDocExtractSwitch();
    bindDesignSwitch();
    bindCreditSwitch();
    bindModelSuggestSwitch();
    bindSwitchCostSwitch();
    bindShowThinkingSwitch();
    bindToolLoadingMode();
    bindPlanConfirmSwitch();
    bindFullAutonomySwitch();
    bindUiTipsSwitch();
    bindOsNotificationsSwitch();
    bindInfoButtons(c);
    $('#cap-save-cost-audit-btn', c)?.addEventListener('click', openAudit);
  }

  function renderDetail() {
    const c = content(); if (!c) return;
    c.innerHTML = `
      <button class="sa-back-btn" id="cap-back">
        <svg class="ico ico-sm"><use href="#i-arrow-left"/></svg> Capabilities
      </button>
      <h2>Save Cost — audit</h2>
      <p class="use-caption">Real, audited counts of every edit_file and batch_replace call on this machine — no fabricated token or dollar estimate.</p>
      <div class="use-card">${auditHtml()}</div>`;
    $('#cap-back', c)?.addEventListener('click', () => { capOpen = false; render(); });
  }

  function render() {
    if (!sectionOpen()) return;
    if (capOpen) renderDetail(); else renderList();
  }

  // Opens the detail page immediately with whatever was cached from last
  // time (instant, no flash-to-empty on a revisit) and always kicks off a
  // fresh fetch in the background — an audit page showing stale numbers
  // would defeat its own purpose, so this never trusts the cache alone.
  async function openAudit() {
    capOpen = true;
    auditLoading = true;
    render();
    await fetchAudit();
    auditLoading = false;
    if (capOpen) render();
  }

  window.addEventListener('kryex:settings-section-shown', (e) => {
    if (e.detail?.section !== 'capabilities') { capOpen = false; return; }
    render();
  });
})();
