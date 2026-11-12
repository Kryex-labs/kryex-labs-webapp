/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Universal search (the command palette, Ctrl+K)

   One box for everything: commands and app actions, every settings row
   (deep-linked to its exact pane, scrolled and flashed), sessions by title
   AND by message content (POST /code/search, universal_search.py), models,
   connectors / connections / skills / instructions, this session's
   background jobs, and files (edited by the agent, or anywhere in the open
   workspace). Every result is a direct action.

   Two layers in one file:
     CORE — pure ranking/grouping/highlighting, no DOM. Exported as
            window.__kryexUSearchCore (and module.exports under node, which
            is how kryex-dev-tools/test_universal_search_desktop.py runs it).
     UI   — takes over #palette. Local sources are gathered when the palette
            opens and ranked synchronously on every keystroke (well under a
            frame for hundreds of sessions); the message-content search is
            debounced (150 ms), sequence-numbered so a stale reply never
            overwrites a newer one, and merged in when it arrives.
   ═══════════════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  /* ═══ CORE ═══════════════════════════════════════════════════════════ */
  const normQuery = (q) => String(q ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
  const isAlnum = (c) => {
    if (!c) return false;
    const n = c.charCodeAt(0);
    return (n >= 48 && n <= 57) || (n >= 65 && n <= 90) || (n >= 97 && n <= 122) || n > 127;
  };
  const isLower = (c) => !!c && c >= 'a' && c <= 'z';
  const isUpper = (c) => !!c && c >= 'A' && c <= 'Z';

  function isBoundary(text, i) {
    if (i <= 0) return true;
    const prev = text[i - 1], cur = text[i];
    if (!isAlnum(prev)) return true;
    return isLower(prev) && isUpper(cur);   // camelCase hump
  }

  function mergeRanges(ranges) {
    const r = ranges.filter(x => x && x[1] > 0).map(x => [x[0], x[1]]).sort((a, b) => a[0] - b[0]);
    const out = [];
    for (const [s, l] of r) {
      const last = out[out.length - 1];
      if (last && s <= last[0] + last[1]) last[1] = Math.max(last[1], s + l - last[0]);
      else out.push([s, l]);
    }
    return out;
  }

  // Fuzzy subsequence match: each query char in order; consecutive runs and
  // word-start hits score higher, gaps cost. Returns null when the match is
  // too scattered to be meaningful.
  function subsequence(qq, text, low) {
    if (qq.length < 3) return null;
    const ranges = [];
    let ti = 0, score = 0, prevHit = -2, first = -1, allBoundary = true;
    for (let qi = 0; qi < qq.length; qi++) {
      const ch = qq[qi];
      // Prefer the next occurrence that starts a word, if one is close.
      let hit = low.indexOf(ch, ti);
      if (hit === -1) return null;
      for (let j = hit; j !== -1 && j < hit + 12; j = low.indexOf(ch, j + 1)) {
        if (isBoundary(text, j) && j !== prevHit + 1) { hit = j; break; }
        if (j === prevHit + 1) { hit = j; break; }
      }
      if (first === -1) first = hit;
      if (hit === prevHit + 1) score += 12;
      else score -= Math.min(hit - ti, 8);
      if (isBoundary(text, hit)) score += 10;
      else if (hit !== prevHit + 1) allBoundary = false;
      ranges.push([hit, 1]);
      prevHit = hit;
      ti = hit + 1;
    }
    const span = prevHit - first + 1;
    // Tight unless every jump lands on a word start (an acronym: "atr" ->
    // ApproveTask refactor), which may span the whole label.
    if (span > (allBoundary ? 48 : qq.length * 3 + 3)) return null;
    return { score: Math.max(100, Math.min(420, 200 + score * 4 - first)), ranges: mergeRanges(ranges) };
  }

  // Score one string against an already-normalized query.
  function scoreText(q, text, lowered) {
    if (!q || !text) return null;
    text = String(text);
    const low = lowered || text.toLowerCase();
    if (low === q) return { score: 1000, ranges: [[0, text.length]] };
    const i = low.indexOf(q);
    if (i === 0) return { score: 900 - Math.min(low.length - q.length, 60) / 3, ranges: [[0, q.length]] };
    if (i > 0) return { score: (isBoundary(text, i) ? 800 : 600) - Math.min(i, 100), ranges: [[i, q.length]] };
    const terms = q.split(' ').filter(Boolean);
    if (terms.length > 1) {
      const ranges = [];
      let boundaryHits = 0;
      for (const t of terms) {
        const k = low.indexOf(t);
        if (k === -1) { ranges.length = 0; break; }
        if (isBoundary(text, k)) boundaryHits++;
        ranges.push([k, t.length]);
      }
      if (ranges.length) return { score: 480 + boundaryHits * 10, ranges: mergeRanges(ranges) };
    }
    return subsequence(q.replace(/ /g, ''), text, low);
  }

  // Ranges in `text` for each query term (for highlighting a title that
  // matched through its keywords as a whole).
  function termRanges(q, text) {
    const low = String(text || '').toLowerCase();
    const out = [];
    for (const t of q.split(' ').filter(Boolean)) {
      const k = low.indexOf(t);
      if (k !== -1) out.push([k, t.length]);
    }
    return mergeRanges(out);
  }

  const KEYWORD_WEIGHT = 0.72;
  function scoreItem(q, item) {
    // Lowercased once per item (items are rebuilt when the palette opens).
    if (item._lt === undefined) item._lt = String(item.title ?? '').toLowerCase();
    const t = scoreText(q, item.title, item._lt);
    let best = t ? { score: t.score, ranges: t.ranges } : null;
    for (const k of item.keywords || []) {
      const s = scoreText(q, k);
      if (s && (!best || s.score * KEYWORD_WEIGHT > best.score)) best = { score: s.score * KEYWORD_WEIGHT, ranges: t ? t.ranges : termRanges(q, item.title) };
    }
    if (!best) {
      // Every term somewhere across title + keywords ("theme dark", "terminal font").
      const terms = q.split(' ').filter(Boolean);
      if (terms.length > 1) {
        const hay = [item.title, ...(item.keywords || [])].join(' \u0001 ').toLowerCase();
        if (terms.every(x => hay.includes(x))) best = { score: 380, ranges: termRanges(q, item.title) };
      }
    }
    if (!best) return null;
    return { score: best.score + (item.boost || 0), ranges: best.ranges };
  }

  // Rank every item for the query. `extraScore(item)` lets a caller add a
  // score from elsewhere (server-side content matches) — the higher wins.
  function rank(items, query, extraScore) {
    const q = normQuery(query);
    const out = [];
    if (!q) return out;
    for (const item of items) {
      let r = scoreItem(q, item);
      const ex = extraScore ? extraScore(item) : null;
      if (ex && (!r || ex.score > r.score)) r = { score: ex.score, ranges: r ? r.ranges : [] };
      if (r) out.push({ item, score: r.score, ranges: r.ranges });
    }
    out.sort((a, b) => (b.score - a.score) || ((b.item.ts || 0) - (a.item.ts || 0))
      || (a.item._lt < b.item._lt ? -1 : a.item._lt > b.item._lt ? 1 : 0));
    return out;
  }

  // Bucket ranked results by group. Groups are ordered by their best hit
  // (ties: the declared order); each shows `perGroup` unless expanded.
  function group(scored, groupDefs, opts = {}) {
    const perGroup = opts.perGroup || 6;
    const expanded = opts.expanded || new Set();
    const maxExpanded = opts.maxExpanded || 200;
    const order = groupDefs.map(g => g.id);
    const byId = new Map(groupDefs.map(g => [g.id, { ...g, all: [] }]));
    for (const s of scored) {
      const g = byId.get(s.item.group);
      if (g) g.all.push(s);
    }
    const groups = [...byId.values()].filter(g => g.all.length);
    if (opts.orderByScore !== false) {
      groups.sort((a, b) => (b.all[0].score - a.all[0].score) || (order.indexOf(a.id) - order.indexOf(b.id)));
    } else {
      groups.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    }
    return groups.map(g => {
      const cap = expanded.has(g.id) ? maxExpanded : perGroup;
      return { id: g.id, label: g.label, total: g.all.length, items: g.all.slice(0, cap), more: Math.max(0, g.all.length - cap) };
    });
  }

  const escHtml = (s) => String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function highlight(text, ranges) {
    text = String(text ?? '');
    const r = mergeRanges(ranges || []).filter(([s]) => s < text.length);
    if (!r.length) return escHtml(text);
    let out = '', pos = 0;
    for (const [s, l] of r) {
      out += escHtml(text.slice(pos, s)) + '<mark>' + escHtml(text.slice(s, s + l)) + '</mark>';
      pos = s + l;
    }
    return out + escHtml(text.slice(pos));
  }

  const core = { normQuery, scoreText, scoreItem, rank, group, highlight, mergeRanges, escHtml };
  if (typeof module !== 'undefined' && module.exports) module.exports = core;
  root.__kryexUSearchCore = core;

  /* ═══ UI ═════════════════════════════════════════════════════════════ */
  if (typeof document === 'undefined' || !document.getElementById) return;
  const paletteEl = document.getElementById('palette');
  const input = document.getElementById('palette-input');
  const list = document.getElementById('palette-list');
  if (!paletteEl || !input || !list) return;
  const spinner = document.getElementById('palette-spinner');
  const W = root;
  const $ = (s, r = document) => r.querySelector(s);
  const HAS_HOST = () => typeof W.kryex !== 'undefined' && typeof W.__rpc === 'function';
  const MOD = (() => { try { return W.__kryexModKey(); } catch { return /Mac/.test(navigator.platform || '') ? '⌘' : 'Ctrl'; } })();

  const GROUPS = [
    { id: 'commands', label: 'Commands' },
    { id: 'sessions', label: 'Sessions' },
    { id: 'settings', label: 'Settings' },
    { id: 'models', label: 'Models' },
    { id: 'integrations', label: 'Connectors, skills & instructions' },
    { id: 'jobs', label: 'Background jobs' },
    { id: 'files', label: 'Files' },
    { id: 'help', label: 'Help' },
  ];

  const state = {
    open: false, items: [], scored: [], groups: [], rows: [], sel: 0, selKey: null,
    expanded: new Set(), remote: { q: '', results: [], files: [], complete: true },
    seq: 0, timer: null, retry: 0, jobs: [],
  };

  const k = (...keys) => keys;   // shortcut chips
  const later = (fn) => setTimeout(fn, 0);   // after this click's own outside-click handlers
  const click = (sel) => () => later(() => $(sel)?.click());

  /* ── Commands: every app action that is wired to something real ───── */
  function commandItems() {
    const out = [];
    const add = (id, title, icon, run, extra = {}) => out.push({ id: 'cmd:' + id, group: 'commands', title, icon, run, ...extra });
    const pane = (p) => () => W.__kryexTogglePane?.(p);
    add('new', 'New session', 'i-plus', () => ($('#new-session-btn') ? $('#new-session-btn').click() : W.__kryexNewSession?.()),
      { kbd: k(MOD, 'N'), keywords: ['create conversation', 'start chat', 'home'], top: true });
    add('terminal', 'Toggle terminal', 'i-terminal', pane('terminal'), { kbd: k(MOD, 'J'), keywords: ['shell', 'console'], top: true });
    add('browser', 'Toggle browser', 'i-globe', pane('browser'), { kbd: k(MOD, '⇧', 'B'), keywords: ['preview', 'web', 'url'], top: true });
    add('sidebar', 'Toggle sidebar', 'i-panel-left', () => W.__kryexToggleSidebar?.(), { kbd: k(MOD, 'B'), keywords: ['sessions list', 'hide sidebar'] });
    add('files', 'Open files', 'i-file', () => W.__kryexShowPane?.('fileviewer'), { keywords: ['file viewer', 'explorer', 'touched files', 'diff'] });
    add('changes', 'Changes (git)', 'i-github', () => W.__kryexShowPane?.('changes'), { keywords: ['git', 'github', 'branch', 'pull request', 'pr', 'diff', 'changes'] });
    add('processes', 'Show background tasks', 'i-activity', () => W.__kryexShowPane?.('processes'), { keywords: ['jobs', 'processes', 'running commands'] });
    add('subagents', 'Show sub-agents', 'i-user', () => W.__kryexShowPane?.('subagents'), { keywords: ['delegated', 'agents'] });
    add('plan', 'Show plan', 'i-list', () => { W.__kryexShowPane?.('plan'); W.__kryexRenderPlanPane?.(); }, { keywords: ['todo', 'steps'] });
    add('sidechat', 'Open side chat', 'i-spark', () => W.__kryexOpenSideChat?.(), { keywords: ['scratch conversation', 'aside'] });
    add('compression', 'Memory', 'i-agent-memory', pane('memory'), { keywords: ['compression history', 'summaries', 'context', 'working notes'] });
    add('model', 'Switch model…', 'i-box', () => later(() => W.__kryexOpenModelPicker?.()), { keywords: ['change model', 'llm', 'picker'], top: true });
    add('workspace', 'Switch workspace…', 'i-folder', click('#ws-badge'), { keywords: ['folder', 'project', 'repo', 'open folder'] });
    add('theme', 'Toggle light/dark theme', 'i-contrast', () => W.__kryexToggleTheme?.(), { keywords: ['appearance', 'dark mode', 'light mode'], top: true });
    for (const [pref, label] of [['light', 'Light'], ['dark', 'Dark'], ['system', 'System']]) {
      add('theme-' + pref, `Theme: ${label}`, 'i-contrast', () => W.__kryexSetTheme?.(pref),
        { keywords: ['appearance', `${pref} mode`, 'colour', 'color'], badge: W.__kryexThemePref?.() === pref ? 'Current' : '' });
    }
    add('settings', 'Open settings', 'i-settings', () => W.__kryexOpenSettings?.(), { kbd: k(MOD, ','), keywords: ['preferences', 'options', 'config'], top: true });
    add('usage', 'View usage & plans', 'i-chart', () => W.__kryexOpenSettings?.('usage'), { keywords: ['tokens', 'cost', 'quota', 'limits', 'billing'] });
    add('account', 'Account', 'i-user', () => W.__kryexOpenSettings?.('account'), { keywords: ['profile', 'organization', 'plan'] });
    add('requests', 'My requests', 'i-bell', () => W.__kryexOpenSettings?.('requests'), { keywords: ['access requests'] });
    add('reports', 'My reports', 'i-bug', () => W.__kryexOpenSettings?.('reports'), { keywords: ['feedback', 'bug reports', 'replies', 'ideas'] });
    add('changelog', 'View changelog', 'i-list', () => W.__kryexOpenChangelog?.(), { keywords: ['release notes', "what's new", 'version'] });
    add('check-updates', 'Check for updates', 'i-download', () => W.__kryexCheckForUpdates?.(), { keywords: ['update', 'upgrade', 'new version', 'install'] });
    add('import-sessions', 'Import sessions from other coding tools', 'i-download', () => W.__kryexOpenImport?.(), { keywords: ['import', 'claude code', 'codex', 'gemini', 'opencode', 'migrate', 'sessions'] });
    {
      const thinkingOn = W.__kryexShowThinking?.() !== false;
      add('show-thinking', thinkingOn ? 'Hide thinking' : 'Show thinking', 'i-bulb',
          () => W.__kryexSetShowThinking?.(!thinkingOn),
          { keywords: ['thinking', 'reasoning', 'thoughts', 'show thinking', 'hide thinking'], subtitle: thinkingOn ? 'Thinking is shown in the chat' : 'Thinking is hidden' });
    }
    const signinVisible = (() => { const el = $('#menu-signin'); return !!el && el.style.display !== 'none' && !el.hidden; })();
    if (signinVisible) add('signin', 'Sign in', 'i-user', () => W.__kryexOpenSettings?.('account'), { keywords: ['log in', 'login', 'kryex account'] });
    else add('signout', 'Log out', 'i-logout', click('#menu-signout'), { keywords: ['sign out', 'logout'] });
    add('report', 'Report a bug or share an idea', 'i-bug', () => W.__kryexReport?.open?.({ source: 'palette' }), { kbd: k(MOD, '⇧', 'F'), keywords: ['feedback', 'help', 'problem', 'issue'] });
    add('font-up', 'Increase UI font size', 'i-plus', () => W.__kryexBumpUiFontScale?.(1), { keywords: ['zoom in', 'bigger text'] });
    add('font-down', 'Decrease UI font size', 'i-minus', () => W.__kryexBumpUiFontScale?.(-1), { keywords: ['zoom out', 'smaller text'] });
    add('motion', 'Reduce motion…', 'i-settings', () => W.__kryexOpenSettingsAt?.('general', 'Reduce motion'), { keywords: ['animations', 'accessibility'] });
    if (W.__kryexOpenSandboxManage) add('sandbox', 'Manage no-workspace sandboxes', 'i-folder', () => W.__kryexOpenSandboxManage(), { keywords: ['sandbox', 'cleanup', 'disk'] });
    const ws = W.__kryexWorkspacePath;
    if (ws && W.__kryexOpenProjectInstructionsFor) {
      add('kryexmd', 'Edit project instructions (KRYEX.md)', 'i-file', () => { W.__kryexOpenSettings?.('memory'); W.__kryexOpenProjectInstructionsFor(ws); },
        { keywords: ['kryex.md', 'claude.md', 'agents.md', 'instructions', 'rules', 'this workspace'], group: 'integrations' });
    }
    if (W.__kryexOpenGlobalInstructions) {
      add('global-instr', 'Edit global instructions', 'i-file', () => W.__kryexOpenGlobalInstructions(),
        { keywords: ['instructions', 'every repo', 'rules', 'memory'], group: 'integrations' });
    }
    // Permission modes (the composer's mode chip) — same entry point as its menu.
    const curMode = W.__kryexPermMode?.();
    for (const [id, label, icon, kw] of [
      ['manual', 'Manual', 'i-shield', 'ask before every action'],
      ['accept_edits', 'Accept edits', 'i-check', 'auto-approve file edits'],
      ['plan', 'Plan', 'i-list', 'plan first then execute'],
      ['auto', 'Auto', 'i-spark', 'agent decides'],
      ['bypass', 'Bypass permissions', 'i-alert', 'full autonomy run everything'],
    ]) {
      const allowed = W.__kryexModeAllowed ? W.__kryexModeAllowed(id) !== false : true;
      add('mode-' + id, `Permission mode: ${label}`, icon, () => W.__kryexRequestPermMode?.(id),
        { keywords: ['permissions', 'mode', kw], badge: curMode === id ? 'Current' : (!allowed ? 'Not allowed' : ''), disabled: !allowed });
    }
    // Effort / thinking for the active model.
    const eff = W.__kryexEffortOptions?.();
    if (eff) {
      for (const l of eff.levels) {
        add('effort-' + l.id, `${eff.kind}: ${l.label}`, 'i-gauge', () => W.__kryexSetEffort?.(l.id),
          { keywords: ['effort level', 'reasoning', 'thinking', eff.model], subtitle: eff.model,
            badge: eff.current === l.id ? 'Current' : (l.locked ? 'Locked' : ''), disabled: l.locked });
      }
    }
    return out;
  }

  /* ── Settings: the Settings sheet's own index (prototype.js) ───────── */
  function settingsItems() {
    const entries = W.__kryexSettingsSearchEntries?.() || [];
    return entries
      // Model names and connectors have their own groups (with richer actions).
      .filter(e => e.top || (e.section !== 'models' && e.section !== 'connectors'))
      .map(e => ({
        id: `set:${e.section}:${e.label}`, group: 'settings', title: e.label, icon: e.icon || 'i-settings',
        subtitle: e.top ? 'Settings' : `Settings › ${e.sectionLabel}`,
        keywords: e.top ? ['settings', 'preferences'] : [e.sectionLabel],
        boost: e.top ? 5 : 0,
        run: () => W.__kryexOpenSettingsAt?.(e.section, e.top ? '' : e.label),
      }));
  }

  /* ── Sessions ──────────────────────────────────────────────────────── */
  // Same path as the home dashboard's session links: the sidebar row's own
  // click when it's rendered (active row, titlebar name, selection event),
  // otherwise the equivalent steps for a session not paged in yet.
  function openSession(convId, title, match, repoPath) {
    const row = [...document.querySelectorAll('.sess-item-main')].find(b => b.dataset.convId === convId);
    if (row) row.click();
    else {
      W.__kryexSetActiveSession?.(convId);
      const nameEl = $('.session-id .session-name');
      if (nameEl && title) nameEl.textContent = title;
      W.dispatchEvent(new CustomEvent('kryex:session-selected', { detail: { convId, title, repoPath } }));
    }
    if (match && match.text) scrollToMatch(convId, match);
  }
  // After the session is on screen and its history rendered, find the
  // matching message (user bubble or assistant reply, in order), scroll it
  // into view and flash it.
  function scrollToMatch(convId, match) {
    const needle = String(match.text).toLowerCase();
    const started = Date.now();
    let revealed = false;
    const tick = () => {
      if (Date.now() - started > 6000) return;
      if (W.__kryexCurrentConvId?.() !== convId) { setTimeout(tick, 150); return; }
      const stream = document.getElementById('stream');
      if (!stream) return;
      const sel = match.role === 'user' ? '.cell-user .bubble-content'
        : match.role === 'assistant' ? '.md' : '.cell-user .bubble-content, .md';
      let el = [...stream.querySelectorAll(sel)].find(n => (n.textContent || '').toLowerCase().includes(needle));
      if (!el && match.role) el = [...stream.querySelectorAll('.cell-user .bubble-content, .md')].find(n => (n.textContent || '').toLowerCase().includes(needle));
      if (!el) {
        // A long conversation opens on its newest part; the match may be in an earlier one not drawn yet.
        if (!revealed && Date.now() - started > 900) { revealed = true; W.__kryexRevealAllHistory?.(convId); }
        setTimeout(tick, 150);
        return;
      }
      const host = el.closest('.cell-user') || el;
      // Precise target: the text node holding the match, when it's in one.
      let target = el;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if ((n.nodeValue || '').toLowerCase().includes(needle)) { target = n.parentElement || el; break; }
      }
      target.scrollIntoView({ block: 'center', behavior: 'smooth' });
      host.classList.remove('search-flash');
      void host.offsetWidth;
      host.classList.add('search-flash');
    };
    setTimeout(tick, 200);
  }

  function sessionItems() {
    const recent = W.__kryexGetRecentSessions?.(100000) || [];
    return recent.map((s, i) => ({
      id: 'sess:' + s.convId, group: 'sessions', title: s.title || 'Untitled', icon: 'i-clock',
      convId: s.convId, repoPath: s.repoPath || '', subtitle: s.repoPath ? s.repoPath.split(/[\\/]/).filter(Boolean).pop() : '',
      meta: s.timeAgo ? `${s.timeAgo} ago` : '', ts: 1e12 - i,   // list is newest-first
      run: () => openSession(s.convId, s.title, null, s.repoPath),
    }));
  }

  /* ── Models ────────────────────────────────────────────────────────── */
  function modelItems() {
    const models = Array.isArray(W.__kryexModels) ? W.__kryexModels : [];
    const active = W.__kryexActiveModelInfo?.();
    return models.filter(m => m && !m.hidden).map(m => {
      const label = m.label || m.model_id || m.id;
      const cur = active && (active.model_id === m.model_id && active.label === (m.label || m.model_id || ''));
      return {
        id: 'model:' + m.id, group: 'models', title: label, icon: 'i-box',
        subtitle: m.kryex_managed ? 'Kryex' : (m.provider || ''),
        keywords: ['switch model', 'use model', m.model_id || '', m.provider || ''], badge: cur ? 'Current' : '',
        run: () => W.__kryexSwitchModel?.(m.id, { confirmCost: true }),
      };
    });
  }

  /* ── Connectors / skills ──────────────────────────────────────────── */
  function integrationItems() {
    const out = [];
    for (const c of W.__kryexConnectorsForSearch?.() || []) {
      out.push({
        id: 'conn:' + c.slug, group: 'integrations', title: c.name, icon: 'i-plug',
        subtitle: 'Connector' + (c.tagline ? ` · ${c.tagline}` : ''), keywords: ['connector', 'mcp', 'integration', c.slug],
        badge: c.state === 'connected' ? 'Connected' : (c.state === 'reauth' ? 'Sign in again' : ''),
        run: () => W.__kryexOpenConnector?.(c.slug),
      });
    }
    for (const label of W.__kryexConnectionsSearchLabels?.() || []) {
      out.push({
        id: 'cxn:' + label, group: 'integrations', title: label, icon: 'i-link', subtitle: 'Connection (MCP server)',
        keywords: ['connection', 'mcp server', 'integration'],
        run: () => W.__kryexOpenSettingsAt?.('connections', label),
      });
    }
    for (const s of W.__kryexSkillsForSearch?.() || []) {
      out.push({
        id: 'skill:' + s.id, group: 'integrations', title: s.name, icon: 'i-spark',
        subtitle: `Skill${s.scope === 'repo' ? ' · this repo' : s.scope === 'global' ? ' · global' : ''}${s.trigger ? ` · ${s.trigger}` : ''}`,
        keywords: ['skill', s.trigger], badge: s.enabled ? '' : 'Off',
        run: () => W.__kryexOpenSkill?.(s.id),
      });
    }
    return out;
  }

  /* ── Background jobs (this session) ───────────────────────────────── */
  function jobItems() {
    const out = [];
    for (const p of state.jobs) {
      const cmd = String(p.command || p.cmd || p.label || p.job_id || 'job');
      const running = p.status === 'running';
      out.push({
        id: 'job:' + p.job_id, group: 'jobs', title: cmd, icon: 'i-activity',
        subtitle: running ? 'Running' : (p.status || 'Finished'), keywords: ['background job', 'process', p.status || ''],
        run: () => W.__kryexShowPane?.('processes'),
      });
      if (running) {
        out.push({
          id: 'jobstop:' + p.job_id, group: 'jobs', title: `Stop: ${cmd}`, icon: 'i-square',
          subtitle: 'Stop this background job', keywords: ['kill', 'stop job', 'background', 'process'],
          run: async () => {
            try {
              await W.__rpc('POST', '/code/processes/kill', { job_id: p.job_id, conv_id: W.__kryexCurrentConvId?.() || '' });
              W.__kryexToast?.('Background job stopped.', { level: 'info' });
            } catch { W.__kryexToast?.('Could not stop that job.', { level: 'warn' }); }
          },
        });
      }
    }
    return out;
  }
  async function loadJobs() {
    state.jobs = [];
    if (!HAS_HOST()) return;
    try {
      const { body } = await W.__rpc('POST', '/code/processes/list', { conv_id: W.__kryexCurrentConvId?.() || '' });
      state.jobs = Array.isArray(body?.processes) ? body.processes : [];
      if (state.open && state.jobs.length) { rebuildItems(); render(); }
    } catch { /* jobs are optional in the palette */ }
  }

  /* ── Help ──────────────────────────────────────────────────────────── */
  function helpItems() {
    return [
      { id: 'help:get', group: 'help', title: 'Get help', icon: 'i-help', keywords: ['support', 'contact', 'question'],
        kbd: k(MOD, '⇧', 'F'), run: () => W.__kryexReport?.open?.({ source: 'palette' }) },
      { id: 'help:site', group: 'help', title: 'Kryex Labs website', icon: 'i-globe', keywords: ['docs', 'documentation', 'about', 'learn more'],
        run: () => W.__kryexOpenExternal?.('https://www.kryexlabs.com/') },
    ];
  }

  /* ── Files (from the server) ──────────────────────────────────────── */
  function fileItems() {
    return (state.remote.files || []).map(f => {
      const rel = String(f.rel || f.path || '');
      const base = rel.split('/').pop();
      const dir = rel.slice(0, rel.length - base.length).replace(/\/$/, '');
      return {
        id: 'file:' + f.repo_root + '|' + rel, group: 'files', title: base, icon: 'i-file',
        subtitle: [dir, f.edited ? 'edited by the agent' : ''].filter(Boolean).join(' · '),
        keywords: [rel], remoteScore: 300 + Math.min(f.score || 0, 1200) / 4,
        run: () => W.__kryexOpenFileViewer?.(f.path, undefined, f.repo_root),
      };
    });
  }

  function rebuildItems() {
    const safe = (fn) => { try { return fn() || []; } catch (e) { console.warn('[palette] source failed', e); return []; } };
    const items = [
      ...safe(commandItems), ...safe(settingsItems), ...safe(sessionItems), ...safe(modelItems),
      ...safe(integrationItems), ...safe(jobItems), ...safe(helpItems), ...safe(fileItems),
    ];
    // Server-side session hits for sessions the sidebar hasn't paged in yet.
    const have = new Set(items.map(i => i.id));
    for (const r of state.remote.results || []) {
      const id = 'sess:' + r.conv_id;
      if (have.has(id)) continue;
      have.add(id);
      items.push({ id, group: 'sessions', title: r.title || 'Untitled', icon: 'i-clock', convId: r.conv_id, repoPath: r.repo_path || '',
        ts: r.updated || 0, run: () => openSession(r.conv_id, r.title, null, r.repo_path) });
    }
    state.items = items;
    state.builtAt = Date.now();
  }

  /* ── Ranking + rendering ──────────────────────────────────────────── */
  function remoteHitFor(item) {
    if (item.remoteScore) return { score: item.remoteScore };
    if (item.group !== 'sessions') return null;
    const r = state.remoteById?.get(item.convId);
    if (!r) return null;
    // Content hits sit under strong title matches, above loose fuzzy ones.
    return { score: r.kind === 'title' ? 700 : 450 + Math.min(r.hits || 1, 10) * 3 };
  }

  function computeGroups() {
    const q = normQuery(input.value);
    if (!q) {
      const sessions = state.items.filter(i => i.group === 'sessions').sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 5);
      const cmds = state.items.filter(i => i.top);
      const g = [];
      if (sessions.length) g.push({ id: 'sessions', label: 'Recent sessions', total: sessions.length, items: sessions.map(item => ({ item, ranges: [] })), more: 0 });
      g.push({ id: 'commands', label: 'Commands', total: cmds.length, items: cmds.map(item => ({ item, ranges: [] })), more: 0 });
      return g;
    }
    state.remoteById = new Map((state.remote.q === q ? state.remote.results : []).map(r => [r.conv_id, r]));
    const scored = core.rank(state.items, q, remoteHitFor);
    return core.group(scored, GROUPS, { perGroup: 6, expanded: state.expanded });
  }

  // The exact text that matched, for finding it again in the rendered transcript.
  function matchFor(remote, q) {
    const m = (remote.match || [])[0];
    let text = m ? String(remote.snippet || '').substr(m[0], m[1]) : '';
    if (!text) text = q.split(' ').sort((a, b) => b.length - a.length)[0] || q;
    return { text, role: remote.role || null, index: remote.msg_index };
  }

  function rowKey(row) { return row.kind === 'more' ? 'more:' + row.group : row.item.id; }

  function render() {
    const groups = computeGroups();
    const q = normQuery(input.value);
    const rows = [];
    let html = '';
    for (const g of groups) {
      html += `<div class="ps-group" role="group" aria-label="${escHtml(g.label)}"><div class="ps-group-label">${escHtml(g.label)}${g.total > g.items.length ? ` <span class="ps-count">${g.total}</span>` : ''}</div>`;
      for (const s of g.items) {
        const it = s.item;
        const idx = rows.length;
        rows.push({ kind: 'item', item: it, group: g.id });
        const remote = it.group === 'sessions' && q ? state.remoteById?.get(it.convId) : null;
        const snippet = remote && remote.kind === 'content' && remote.snippet
          ? `<span class="ps-snippet">${remote.role === 'user' ? '<span class="ps-role">You:</span> ' : ''}${core.highlight(remote.snippet, remote.match)}</span>` : '';
        const sub = it.subtitle ? `<span class="ps-sub">${escHtml(it.subtitle)}</span>` : '';
        const kbd = it.kbd ? `<span class="p-kbd">${it.kbd.map(x => `<kbd>${escHtml(x)}</kbd>`).join('')}</span>` : '';
        const badge = it.badge ? `<span class="ps-badge${it.badge === 'Current' ? ' cur' : ''}">${escHtml(it.badge)}</span>` : '';
        const meta = it.meta ? `<span class="p-cat">${escHtml(it.meta)}</span>` : '';
        html += `<div class="palette-item ps-item${it.disabled ? ' disabled' : ''}" role="option" id="ps-row-${idx}" data-row="${idx}" aria-selected="false"${it.disabled ? ' aria-disabled="true"' : ''}>
          <svg class="ico ico-sm p-icon"><use href="#${escHtml(it.icon || 'i-search')}"/></svg>
          <span class="ps-text"><span class="ps-title">${core.highlight(it.title, s.ranges)}</span>${snippet || sub}</span>
          ${badge}${meta}${kbd}
        </div>`;
      }
      if (g.more > 0) {
        const idx = rows.length;
        rows.push({ kind: 'more', group: g.id });
        html += `<div class="palette-item ps-more" role="option" id="ps-row-${idx}" data-row="${idx}" aria-selected="false">Show all ${g.total} ${escHtml(g.label.toLowerCase())}</div>`;
      }
      html += `</div>`;
    }
    if (!rows.length) {
      const pending = q && HAS_HOST() && (state.remote.q !== q || !state.remote.complete);
      html = `<div class="ps-empty">${pending ? 'Searching…' : `Nothing matches “${escHtml(input.value.trim())}”`}</div>`;
    }
    list.innerHTML = html;
    state.rows = rows;
    // Keep the same row selected across re-renders (async results arriving).
    let sel = state.selKey ? rows.findIndex(r => rowKey(r) === state.selKey) : -1;
    if (sel < 0) sel = rows.findIndex(r => !(r.kind === 'item' && r.item.disabled));
    select(Math.max(0, sel), false);
  }

  function select(i, scroll = true) {
    const rows = state.rows;
    if (!rows.length) { state.sel = 0; state.selKey = null; input.removeAttribute('aria-activedescendant'); return; }
    i = (i + rows.length) % rows.length;
    list.querySelector('.palette-item.focused')?.classList.remove('focused');
    list.querySelector('[aria-selected="true"]')?.setAttribute('aria-selected', 'false');
    const el = list.querySelector(`[data-row="${i}"]`);
    state.sel = i;
    state.selKey = rowKey(rows[i]);
    if (el) {
      el.classList.add('focused');
      el.setAttribute('aria-selected', 'true');
      input.setAttribute('aria-activedescendant', el.id);
      if (scroll) el.scrollIntoView({ block: 'nearest' });
    }
  }

  function activate(i) {
    const row = state.rows[i];
    if (!row) return;
    if (row.kind === 'more') {
      state.expanded.add(row.group);
      // Land on the first newly revealed row (the 7th of that group).
      const g = row.group;
      state.selKey = null;
      render();
      const first = state.rows.findIndex(r => r.group === g);
      const count = state.rows.filter(r => r.group === g).length;
      if (first >= 0) select(first + Math.min(6, count - 1));
      return;
    }
    if (row.item.disabled) return;
    const it = row.item;
    // A message-content hit opens the session scrolled to that message.
    const remote = it.group === 'sessions' && normQuery(input.value) ? state.remoteById?.get(it.convId) : null;
    const run = remote && remote.kind === 'content'
      ? () => openSession(it.convId, it.title, matchFor(remote, normQuery(input.value)), it.repoPath)
      : it.run;
    close();
    // Next tick: let this keypress/click finish (outside-click handlers
    // close popovers) before the action opens anything.
    setTimeout(() => { try { run?.(); } catch (e) { console.warn('[palette] action failed', e); } }, 0);
  }

  function moveGroup(dir) {
    const rows = state.rows;
    if (!rows.length) return;
    const curGroup = rows[state.sel]?.group;
    const starts = [];
    rows.forEach((r, i) => { if (i === 0 || rows[i - 1].group !== r.group) starts.push(i); });
    const gi = starts.findIndex((s, n) => state.sel >= s && (n === starts.length - 1 || state.sel < starts[n + 1]));
    const next = starts[(gi + dir + starts.length) % starts.length];
    if (rows[next]?.group !== curGroup || starts.length === 1) select(next);
  }

  /* ── Remote search (debounced) ────────────────────────────────────── */
  function scheduleRemote() {
    clearTimeout(state.timer);
    const q = normQuery(input.value);
    if (!q || !HAS_HOST()) { spinner && (spinner.hidden = true); return; }
    if (state.remote.q === q && state.remote.complete) return;
    state.timer = setTimeout(() => runRemote(q), 150);
  }
  async function runRemote(q) {
    const seq = ++state.seq;
    if (spinner) spinner.hidden = false;
    try {
      const { body } = await W.__rpc('POST', '/code/search', { q, limit: 50, workspace: W.__kryexWorkspacePath || '' });
      if (seq !== state.seq || !state.open) return;
      state.remote = { q, results: body?.results || [], files: body?.files || [], complete: body?.complete !== false };
      rebuildItems();
      if (normQuery(input.value) === q) render();
      // The index was still warming up: ask again shortly (bounded).
      if (!state.remote.complete && state.retry < 6) { state.retry++; state.timer = setTimeout(() => runRemote(q), 600); return; }
    } catch (e) {
      if (seq === state.seq) state.remote = { q, results: [], files: [], complete: true };
    }
    if (seq === state.seq && spinner) spinner.hidden = true;
  }

  /* ── Open / close / events ────────────────────────────────────────── */
  function open() {
    state.open = true;
    state.expanded = new Set();
    state.selKey = null;
    state.retry = 0;
    state.remote = { q: '', results: [], files: [], complete: true };
    input.value = '';
    paletteEl.classList.add('open');
    rebuildItems();
    render();
    input.focus();
    loadJobs();
    // Same silent warm-up Settings does on first open (connections.js /
    // connectors.js fetch their lists), so those are searchable here too.
    if (!state.preloaded) { state.preloaded = true; W.dispatchEvent(new CustomEvent('kryex:settings-preload')); }
    W.__kryexPrefetchSkills?.()?.then?.(() => { if (state.open) { rebuildItems(); if (normQuery(input.value)) render(); } });
  }
  function close() {
    state.open = false;
    clearTimeout(state.timer);
    state.seq++;
    if (spinner) spinner.hidden = true;
    paletteEl.classList.remove('open');
  }

  input.addEventListener('input', () => {
    // Sources that finish loading after the palette opened (connectors,
    // connections, skills) join on the next keystroke.
    if (Date.now() - (state.builtAt || 0) > 1000) rebuildItems();
    state.expanded = new Set();
    state.selKey = null;
    state.retry = 0;
    render();
    scheduleRemote();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); select(state.sel + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); select(state.sel - 1); }
    else if (e.key === 'PageDown') { e.preventDefault(); select(Math.min(state.sel + 8, state.rows.length - 1)); }
    else if (e.key === 'PageUp') { e.preventDefault(); select(Math.max(state.sel - 8, 0)); }
    else if (e.key === 'Tab') { e.preventDefault(); moveGroup(e.shiftKey ? -1 : 1); }
    else if (e.key === 'Enter') { e.preventDefault(); activate(state.sel); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
  });
  // Hover selects (mousemove, so scrolling the list under a still pointer
  // doesn't steal the keyboard selection); click runs.
  list.addEventListener('mousemove', (e) => {
    const el = e.target.closest('[data-row]');
    if (el && Number(el.dataset.row) !== state.sel) select(Number(el.dataset.row), false);
  });
  list.addEventListener('mousedown', (e) => { if (e.target.closest('[data-row]')) e.preventDefault(); });   // keep focus in the input
  list.addEventListener('click', (e) => {
    const el = e.target.closest('[data-row]');
    if (el) activate(Number(el.dataset.row));
  });

  W.__kryexUniversalSearch = { open, close, isOpen: () => state.open, _state: state };
})(typeof window !== 'undefined' ? window : globalThis);
