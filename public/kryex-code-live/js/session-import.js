/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Import sessions from other coding agents (session_import.py).

   • First run: if Claude Code, Codex, Gemini CLI or OpenCode have sessions on
     this computer, one dialog says so ("Bring your sessions with you"). It is
     shown once; it comes back only if a tool appears that wasn't there before.
     It waits for any other popup (welcome / sign-in, workspace choice) first.
   • Choose sessions: one tab per tool, sessions grouped by project folder,
     search, select all; already-imported ones are marked, ones with new
     activity can be brought up to date. A folder that no longer exists can be
     pointed at its new place before importing.
   • Progress, then a plain report: what was imported, what was adjusted and
     why, what couldn't be imported. Each session opens from the report.
   • Settings › Import sessions does the same at any time.
   • The sidebar marks imported sessions with the source tool's mark.
   Everything is read on this computer; nothing is uploaded.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const HAS_HOST = typeof window.kryex !== 'undefined';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const log = (m) => { try { window.kryex?.log?.('info', `[import] ${m}`); } catch { /* logging is best-effort */ } };
  const rpc = async (path, payload = {}) => {
    const { body } = await window.__rpc('POST', path, payload);
    return body || {};
  };

  /* Marks: Anthropic / OpenAI / Gemini paths are the same ones models.js uses; OpenCode has no public mark, so a monogram. */
  const LOGO = {
    claude_code: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.3041 3.541h-3.6718l6.696 16.918H24Zm-10.6082 0L0 20.459h3.7442l1.3693-3.5527h7.0052l1.3693 3.5528h3.7442L10.5363 3.5409Zm-.3712 10.2232 2.2914-5.9456 2.2914 5.9456Z"/></svg>',
    codex: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z"/></svg>',
    gemini_cli: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81"/></svg>',
    opencode: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 7 3.5 12l5 5"/><path d="M15.5 7l5 5-5 5"/></svg>',
    // A session someone shared through Kryex (session-share.js): two people, not a vendor mark.
    kryex_shared: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3.1 2.8-5 5.5-5s4.9 1.9 5.5 5"/><circle cx="17" cy="9" r="2.4"/><path d="M15.6 14.2c2.4.1 4.2 1.8 4.9 4.8"/></svg>',
  };
  const NAME = { claude_code: 'Claude Code', codex: 'Codex', gemini_cli: 'Gemini CLI', opencode: 'OpenCode', kryex_shared: 'Shared with you' };
  const tile = (p, size = 'md') => `<span class="kx-imp-logo kx-imp-logo-${size}" data-p="${esc(p)}">${LOGO[p] || ''}</span>`;

  /* Sidebar: a small mark on imported sessions (sessions.js calls this from rowHtml). */
  window.__kryexImportBadge = (p) => LOGO[p]
    ? `<span class="sess-imp" data-p="${esc(p)}" title="Imported from ${esc(NAME[p] || p)}">${LOGO[p]}</span>` : '';
  window.__kryexImportName = (p) => NAME[p] || '';
  window.__kryexImportLogo = (p) => LOGO[p] || '';

  if (!HAS_HOST) return;

  const fmtNum = (n) => Number(n || 0).toLocaleString();
  const plural = (n, w) => `${fmtNum(n)} ${w}${Number(n) === 1 ? '' : 's'}`;
  const ago = (t) => {
    if (!t) return '';
    const s = Math.max(0, Date.now() / 1000 - t);
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.floor(s / 60)} min ago`;
    if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
    if (s < 86400 * 7) { const d = Math.floor(s / 86400); return `${d} day${d === 1 ? '' : 's'} ago`; }
    return new Date(t * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: new Date(t * 1000).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
  };
  const size = (b) => !b ? '' : b >= 1e6 ? `${(b / 1e6).toFixed(b >= 1e8 ? 0 : 1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`;
  const base = (p) => { const s = String(p || '').replace(/[\\/]+$/, ''); return s.split(/[\\/]/).pop() || s; };

  /* ── state ─────────────────────────────────────────────────────────── */
  const st = {
    scan: null,            // {providers: [...], prompt}
    provider: null,
    lists: {},             // provider -> {sessions, error, loading}
    sel: new Map(),        // `${provider}:${id}` -> true
    relink: {},            // `${provider}:${cwd}` -> new folder
    q: '',
    view: 'found',
    job: null,
    report: null,
    source: 'prompt',      // 'prompt' | 'settings'
  };
  let scrim = null;

  async function scan() {
    try { st.scan = await rpc('/code/import/scan'); } catch (e) { st.scan = { ok: false, providers: [], error: e.message }; }
    return st.scan;
  }
  async function loadList(p, force) {
    if (st.lists[p] && !force && !st.lists[p].error) return st.lists[p];
    st.lists[p] = { loading: true, sessions: [] };
    if (st.view === 'pick') paintPick();
    try {
      const r = await rpc('/code/import/list', { provider: p });
      st.lists[p] = r.ok ? { sessions: r.sessions || [] } : { sessions: [], error: r.error || `Couldn't read ${NAME[p]}` };
    } catch (e) {
      st.lists[p] = { sessions: [], error: e.message };
    }
    return st.lists[p];
  }

  /* ── the dialog ────────────────────────────────────────────────────── */
  function build() {
    scrim = document.createElement('div');
    scrim.className = 'sp-edit-scrim kx-imp-scrim';
    scrim.id = 'kx-imp-scrim';
    scrim.innerHTML = `<div class="sp-edit-card kx-imp-card" role="dialog" aria-modal="true" aria-labelledby="kx-imp-title"></div>`;
    document.body.appendChild(scrim);
    scrim.addEventListener('mousedown', (e) => { if (e.target === scrim && st.view !== 'progress') close(); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && scrim?.classList.contains('open') && st.view !== 'progress') { e.stopPropagation(); close(); }
    }, true);
  }
  const card = () => scrim.querySelector('.kx-imp-card');

  function open(view, provider, source) {
    if (!scrim) build();
    st.source = source || st.source;
    st.view = view;
    if (provider) st.provider = provider;
    scrim.classList.add('open');
    paint();
    log(`open ${view}${provider ? ' ' + provider : ''} (${st.source})`);
  }
  function close() {
    if (!scrim) return;
    scrim.classList.remove('open');
    if (st.source === 'prompt' && !st.answered) answerPrompt('later');
    if (st.report) window.__kryexReloadSessions?.();
  }
  function answerPrompt(answer) {
    st.answered = true;
    rpc('/code/import/prompt', { answer, providers: (st.scan?.providers || []).map(p => p.id) }).catch(() => {});
  }

  function paint() {
    const c = card();
    c.dataset.view = st.view;
    if (st.view === 'found') paintFound();
    else if (st.view === 'pick') paintPick();
    else if (st.view === 'report') paintReport();
  }

  /* View 1 — what was found */
  function paintFound() {
    const ps = st.scan?.providers || [];
    const total = ps.reduce((a, p) => a + (p.sessions || 0), 0);
    card().innerHTML = `
      <button type="button" class="btn btn-icon btn-sm kx-imp-x" data-close aria-label="Close"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>
      <div class="kx-imp-hero">
        <div class="kx-imp-stack">${ps.slice(0, 4).map(p => tile(p.id, 'lg')).join('')}</div>
        <svg class="kx-imp-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>
        <span class="kx-imp-logo kx-imp-logo-lg kx-imp-kryex"><img src="assets/img/kryex-logo-tile.png" alt=""></span>
      </div>
      <h3 id="kx-imp-title">Bring your sessions with you</h3>
      <p class="kx-imp-sub">Kryex found ${fmtNum(total)} session${total === 1 ? '' : 's'} from other coding tools on this computer. Import them and pick up exactly where you left off.</p>
      <div class="kx-imp-found">
        ${ps.map(p => `
          <button type="button" class="kx-imp-prov" data-pick="${esc(p.id)}">
            ${tile(p.id)}
            <span class="kx-imp-prov-main">
              <span class="kx-imp-prov-name">${esc(p.name)}</span>
              <span class="kx-imp-prov-meta">${fmtNum(p.sessions)} session${p.sessions === 1 ? '' : 's'}${p.imported ? ` · ${fmtNum(p.imported)} imported` : ''}</span>
            </span>
            <svg class="ico ico-sm kx-imp-chev"><use href="#i-chevron-right"/></svg>
          </button>`).join('')}
      </div>
      <div class="kx-imp-private"><svg class="ico ico-xs"><use href="#i-lock"/></svg> Read on this computer only. Nothing is uploaded, and your other tools aren't changed.</div>
      <div class="kx-imp-actions">
        <button type="button" class="btn kx-imp-btn" data-later>Not now</button>
        <button type="button" class="btn btn-primary kx-imp-btn" data-choose>Choose sessions</button>
      </div>
      <div class="kx-imp-foot-note">You can always do this later in Settings › Import sessions.</div>`;
    const c = card();
    c.querySelector('[data-close]').onclick = close;
    c.querySelector('[data-later]').onclick = () => { answerPrompt('later'); close(); };
    c.querySelector('[data-choose]').onclick = () => goPick(ps[0]?.id);
    c.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => goPick(b.dataset.pick));
    setTimeout(() => c.querySelector('[data-choose]')?.focus(), 30);
  }

  function goPick(p) {
    st.view = 'pick';
    st.provider = p || st.provider || st.scan?.providers?.[0]?.id;
    st.q = '';
    paint();
    loadList(st.provider).then(() => {
      autoSelect(st.provider);
      if (st.view === 'pick') paintPick();
    });
  }

  /* The first look at a tool pre-selects what someone is most likely to continue: its sessions from the last two
     weeks that aren't imported yet. "Select all" is one click away. */
  const RECENT_S = 14 * 86400;
  const autoSelected = new Set();
  function autoSelect(p) {
    if (autoSelected.has(p)) return;
    autoSelected.add(p);
    const now = Date.now() / 1000;
    for (const s of st.lists[p]?.sessions || []) if (s.status !== 'imported' && now - (s.updated || 0) < RECENT_S) st.sel.set(`${p}:${s.id}`, true);
  }

  /* View 2 — choose */
  function visibleSessions(p) {
    const q = st.q.trim().toLowerCase();
    const all = st.lists[p]?.sessions || [];
    return q ? all.filter(s => s.title.toLowerCase().includes(q) || (s.cwd || '').toLowerCase().includes(q)) : all;
  }
  const selCount = () => [...st.sel.keys()].length;
  const selFor = (p) => [...st.sel.keys()].filter(k => k.startsWith(p + ':')).length;

  function paintPick() {
    const c = card();
    const ps = st.scan?.providers || [];
    const p = st.provider;
    const L = st.lists[p] || { loading: true, sessions: [] };
    const fromPrompt = st.source === 'prompt';
    const rows = visibleSessions(p);
    const groups = new Map();
    for (const s of rows) {
      const k = s.cwd || '';
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(s);
    }
    const scrollTop = c.querySelector('.kx-imp-list')?.scrollTop || 0;
    const focusedRow = document.activeElement?.closest?.('.kx-imp-row')?.dataset.row;
    const n = selCount();
    c.innerHTML = `
      <div class="kx-imp-head">
        ${fromPrompt ? `<button type="button" class="btn btn-icon btn-sm" data-back aria-label="Back"><svg class="ico ico-sm"><use href="#i-arrow-left"/></svg></button>` : ''}
        <h3 id="kx-imp-title">Import sessions</h3>
        <button type="button" class="btn btn-icon btn-sm kx-imp-x" data-close aria-label="Close"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>
      </div>
      <div class="kx-imp-tabs" role="tablist">
        ${ps.map(x => `<button type="button" role="tab" class="kx-imp-tab${x.id === p ? ' on' : ''}" data-tab="${esc(x.id)}" aria-selected="${x.id === p}">
            ${tile(x.id, 'sm')}<span>${esc(x.name)}</span>${selFor(x.id) ? `<span class="kx-imp-tab-n">${selFor(x.id)}</span>` : ''}</button>`).join('')}
      </div>
      <div class="kx-imp-tools">
        <label class="kx-imp-search"><svg class="ico ico-sm"><use href="#i-search"/></svg>
          <input type="text" placeholder="Search ${esc(NAME[p] || '')} sessions" value="${esc(st.q)}" spellcheck="false"></label>
        <button type="button" class="btn btn-sm" data-all ${rows.length ? '' : 'disabled'}>Select all</button>
        <button type="button" class="btn btn-sm" data-none ${selFor(p) ? '' : 'disabled'}>Clear</button>
      </div>
      <div class="kx-imp-list">
        ${L.loading ? `<div class="kx-imp-empty"><span class="kx-imp-spin"></span> Reading ${esc(NAME[p])} sessions…</div>`
          : L.error ? `<div class="kx-imp-empty err"><svg class="ico ico-sm"><use href="#i-alert"/></svg> ${esc(L.error)} <button type="button" class="btn btn-sm" data-retry>Try again</button></div>`
          : !rows.length ? `<div class="kx-imp-empty">${st.q ? 'No sessions match your search.' : `No ${esc(NAME[p])} sessions with any messages.`}</div>`
          : [...groups.entries()].map(([cwd, ss]) => groupHtml(p, cwd, ss)).join('')}
      </div>
      <div class="kx-imp-foot">
        <span class="kx-imp-count">${n ? `${fmtNum(n)} selected` : 'Nothing selected'}<span class="kx-imp-dot">·</span><svg class="ico ico-xs"><use href="#i-lock"/></svg> stays on this computer</span>
        <span class="kx-imp-foot-btns">
          <button type="button" class="btn kx-imp-btn" data-cancel>${fromPrompt ? 'Not now' : 'Cancel'}</button>
          <button type="button" class="btn btn-primary kx-imp-btn" data-go ${n && !st.job?.running ? '' : 'disabled'}>${st.job?.running ? 'Import running…' : `Import${n ? ` ${fmtNum(n)} session${n === 1 ? '' : 's'}` : ''}`}</button>
        </span>
      </div>`;
    const list = c.querySelector('.kx-imp-list');
    list.scrollTop = scrollTop;
    if (focusedRow) list.querySelector(`.kx-imp-row[data-row="${CSS.escape(focusedRow)}"]`)?.focus({ preventScroll: true });
    c.querySelector('[data-close]').onclick = close;
    c.querySelector('[data-back]')?.addEventListener('click', () => { st.view = 'found'; paint(); });
    c.querySelector('[data-cancel]').onclick = () => { if (fromPrompt) answerPrompt('later'); close(); };
    c.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { st.provider = b.dataset.tab; st.q = ''; paintPick(); loadList(st.provider).then(() => { autoSelect(st.provider); if (st.view === 'pick') paintPick(); }); });
    const inp = c.querySelector('.kx-imp-search input');
    inp.addEventListener('input', () => { st.q = inp.value; const pos = inp.selectionStart; paintPick(); const ni = card().querySelector('.kx-imp-search input'); ni.focus(); ni.setSelectionRange(pos, pos); });
    c.querySelector('[data-all]').onclick = () => { for (const s of rows) if (s.status !== 'imported') st.sel.set(`${p}:${s.id}`, true); paintPick(); };
    c.querySelector('[data-none]').onclick = () => { for (const k of [...st.sel.keys()]) if (k.startsWith(p + ':')) st.sel.delete(k); paintPick(); };
    c.querySelector('[data-retry]')?.addEventListener('click', () => loadList(p, true).then(paintPick));
    c.querySelector('[data-go]').onclick = startImport;
    list.querySelectorAll('[data-row]').forEach(r => r.addEventListener('click', (e) => {
      if (e.target.closest('[data-open]')) return;
      const k = `${p}:${r.dataset.row}`;
      if (st.sel.has(k)) st.sel.delete(k); else st.sel.set(k, true);
      paintPick();
    }));
    list.querySelectorAll('[data-row]').forEach(r => r.addEventListener('keydown', (e) => {
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); r.click(); }
    }));
    list.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', (e) => { e.stopPropagation(); openConv(b.dataset.open); }));
    list.querySelectorAll('[data-group]').forEach(b => b.addEventListener('click', () => {
      const ss = groups.get(b.dataset.group) || [];
      const keys = ss.filter(s => s.status !== 'imported').map(s => `${p}:${s.id}`);
      const allOn = keys.length && keys.every(k => st.sel.has(k));
      keys.forEach(k => allOn ? st.sel.delete(k) : st.sel.set(k, true));
      paintPick();
    }));
    list.querySelectorAll('[data-relink]').forEach(b => b.addEventListener('click', async () => {
      const cwd = b.dataset.relink;
      let picked = null;
      try { picked = await window.kryex.attach?.pickFolder?.(); } catch { picked = null; }
      if (picked?.path) { st.relink[`${p}:${cwd}`] = picked.path; paintPick(); }
    }));
    list.querySelectorAll('[data-unlink]').forEach(b => b.addEventListener('click', () => { delete st.relink[`${p}:${b.dataset.unlink}`]; paintPick(); }));
  }

  function groupHtml(p, cwd, ss) {
    const keys = ss.filter(s => s.status !== 'imported').map(s => `${p}:${s.id}`);
    const on = keys.filter(k => st.sel.has(k)).length;
    const state = !keys.length ? 'none' : on === keys.length ? 'all' : on ? 'some' : 'off';
    const missing = cwd && !ss[0].cwd_exists;
    const re = st.relink[`${p}:${cwd}`];
    const label = cwd ? base(cwd) : 'No folder recorded';
    return `<div class="kx-imp-group">
      <div class="kx-imp-ghead">
        <button type="button" class="kx-imp-check" data-group="${esc(cwd)}" data-state="${state}" ${keys.length ? '' : 'disabled'} aria-label="Select all in ${esc(label)}">${checkSvg(state)}</button>
        <svg class="ico ico-sm kx-imp-fold"><use href="#i-folder"/></svg>
        <span class="kx-imp-gname" title="${esc(cwd)}">${esc(label)}</span>
        ${cwd ? `<span class="kx-imp-gpath" title="${esc(cwd)}">${esc(re || cwd)}</span>` : '<span class="kx-imp-gpath">Opens without a workspace</span>'}
        ${missing && !re ? `<span class="kx-imp-tag warn" title="This folder isn't on this computer any more">Folder not found</span>
           <button type="button" class="btn btn-sm kx-imp-relink" data-relink="${esc(cwd)}">Choose folder…</button>` : ''}
        ${re ? `<span class="kx-imp-tag ok">Opens in ${esc(base(re))}</span><button type="button" class="btn btn-sm" data-unlink="${esc(cwd)}">Undo</button>` : ''}
        <span class="kx-imp-gcount">${ss.length}</span>
      </div>
      ${ss.map(s => rowHtml(p, s)).join('')}
    </div>`;
  }
  const checkSvg = (state) => state === 'all' || state === true
    ? '<svg viewBox="0 0 16 16"><path d="M3.5 8.5 6.5 11.5 12.5 4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    : state === 'some' ? '<svg viewBox="0 0 16 16"><path d="M4 8h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' : '';

  function rowHtml(p, s) {
    const k = `${p}:${s.id}`;
    const on = st.sel.has(k);
    const done = s.status === 'imported';
    const meta = [ago(s.updated), s.messages ? plural(s.messages, 'message') : size(s.size)].filter(Boolean).join(' · ');
    const tag = done ? '<span class="kx-imp-tag">Imported</span>'
      : s.status === 'changed' ? '<span class="kx-imp-tag accent" title="This session has new activity since you imported it">New activity</span>' : '';
    return `<div class="kx-imp-row${on ? ' on' : ''}${done ? ' done' : ''}" data-row="${esc(s.id)}" role="checkbox" aria-checked="${on}" tabindex="0">
      <span class="kx-imp-check" data-state="${on ? 'all' : 'off'}">${checkSvg(on)}</span>
      <span class="kx-imp-row-main">
        <span class="kx-imp-row-title">${esc(s.title)}</span>
        <span class="kx-imp-row-meta">${esc(meta)}</span>
      </span>
      ${tag}
      ${s.conv_id && s.status !== 'new' ? `<button type="button" class="btn btn-sm kx-imp-open" data-open="${esc(s.conv_id)}">Open</button>` : ''}
    </div>`;
  }

  /* Importing runs in the background: the dialog closes, a card above the account row shows progress, sessions
     appear in the sidebar as each one finishes, and the person keeps working. Done -> "Open" / "View report". */
  async function startImport() {
    if (st.job?.running) return;
    const byProv = {};
    for (const k of st.sel.keys()) {
      const i = k.indexOf(':');
      const p = k.slice(0, i), id = k.slice(i + 1);
      const s = (st.lists[p]?.sessions || []).find(x => x.id === id);
      if (!s) continue;
      (byProv[p] = byProv[p] || []).push({ id, relink: st.relink[`${p}:${s.cwd || ''}`] || '', title: s.title });
    }
    const queue = Object.entries(byProv);
    if (!queue.length) return;
    st.job = { running: true, total: queue.reduce((a, [, it]) => a + it.length, 0), done: 0, current: '', results: [], hidden: false };
    st.report = null;
    if (st.source === 'prompt') answerPrompt('imported');
    st.answered = true;
    scrim?.classList.remove('open');
    paintBg();
    let lastReload = 0;
    const reloadSoon = () => {
      if (Date.now() - lastReload < 1500) return;
      lastReload = Date.now();
      window.__kryexReloadSessions?.();
    };
    for (const [p, items] of queue) {
      let r;
      try { r = await rpc('/code/import/start', { provider: p, items: items.map(({ id, relink }) => ({ id, relink })) }); }
      catch (e) { r = { ok: false, error: e.message }; }
      if (!r.ok) {
        for (const it of items) st.job.results.push({ provider: p, id: it.id, title: it.title, status: 'failed', error: r.error || 'Could not start' });
        st.job.done += items.length;
        paintBg();
        continue;
      }
      const before = st.job.done;
      let seen = 0;
      for (;;) {
        await new Promise(res => setTimeout(res, 400));
        let s;
        try { s = await rpc('/code/import/status', { job_id: r.job_id }); } catch { continue; }
        if (!s.ok) break;
        st.job.done = before + s.done;
        st.job.current = s.current ? `${NAME[p]} · ${s.current}` : '';
        if ((s.results || []).length > seen) {
          for (const row of s.results.slice(seen)) st.job.results.push({ provider: p, ...row, title: row.title || items.find(x => x.id === row.id)?.title });
          seen = s.results.length;
          reloadSoon();   // the finished ones show up in the sidebar while the rest import
        }
        paintBg();
        if (s.state === 'done') {
          if (s.error) for (const it of items) if (!s.results?.some(x => x.id === it.id)) st.job.results.push({ provider: p, id: it.id, title: it.title, status: 'failed', error: s.error });
          break;
        }
      }
    }
    st.job.running = false;
    st.job.current = '';
    st.report = st.job.results;
    for (const row of st.report) if (row.status !== 'failed') st.sel.delete(`${row.provider}:${row.id}`);
    for (const [p] of queue) delete st.lists[p];
    const ok = st.report.filter(r => r.status === 'imported' || r.status === 'updated');
    const bad = st.report.filter(r => r.status === 'failed');
    log(`done: ${ok.length} ok, ${bad.length} failed`);
    window.__kryexReloadSessions?.();
    scan().then(() => { if (window.__kryexCurrentSettingsSection?.() === 'import') renderSettings(); });
    st.job.hidden = false;
    paintBg();
    if (!document.hasFocus()) {
      try { window.kryex?.notify?.({ title: 'Kryex Code', body: ok.length ? `${ok.length} session${ok.length === 1 ? '' : 's'} imported` : 'Import finished' }); } catch { /* optional */ }
    }
  }

  /* The background card. In the sidebar above the account row (like the update card); floating bottom-left while
     the sidebar is collapsed. */
  let bg = null;
  function placeBg() {
    if (!bg) return;
    const row = document.querySelector('.sidebar .account-row');
    const side = row?.closest('.sidebar');
    const open = side && !document.querySelector('.app.sidebar-collapsed') && side.getBoundingClientRect().width > 160;
    const anchor = open ? (row.previousElementSibling?.matches('hr') ? row.previousElementSibling : row) : null;
    const upd = document.querySelector('.kx-upd.in-side:not([hidden])');
    if (anchor) {
      const before = upd && upd.parentElement === anchor.parentElement ? upd : anchor;
      if (bg.nextElementSibling !== before || bg.parentElement !== before.parentElement) before.parentElement.insertBefore(bg, before);
      bg.classList.add('in-side');
    } else {
      if (bg.parentElement !== document.body) document.body.appendChild(bg);
      bg.classList.remove('in-side');
    }
  }
  function paintBg() {
    const j = st.job;
    if (!j || j.hidden) { if (bg) bg.hidden = true; return; }
    if (!bg) {
      bg = document.createElement('div');
      bg.className = 'kx-imp-bg';
      bg.setAttribute('role', 'status');
      bg.addEventListener('click', (e) => {
        const b = e.target.closest('[data-act]');
        if (!b) return;
        const act = b.dataset.act;
        if (act === 'hide') { st.job.hidden = true; paintBg(); }
        else if (act === 'report') { st.job.hidden = true; paintBg(); if (!scrim) build(); st.view = 'report'; st.source = 'settings'; scrim.classList.add('open'); paint(); }
        else if (act === 'open') { st.job.hidden = true; paintBg(); openConv(b.dataset.conv); }
      });
      window.addEventListener('resize', placeBg);
      new MutationObserver(placeBg).observe(document.querySelector('.app') || document.body, { attributes: true, attributeFilter: ['class'] });
    }
    bg.hidden = false;
    placeBg();
    const pct = j.total ? Math.round((j.done / j.total) * 100) : 0;
    if (j.running) {
      bg.dataset.state = 'running';
      bg.innerHTML = `
        <div class="kx-imp-bg-top">
          <span class="kx-imp-spin"></span>
          <span class="kx-imp-bg-t">Importing sessions</span>
          <span class="kx-imp-bg-n">${fmtNum(Math.min(j.done + 1, j.total))} of ${fmtNum(j.total)}</span>
          <button type="button" class="btn btn-icon btn-sm" data-act="hide" title="Hide (the import keeps going)" aria-label="Hide"><svg class="ico ico-xs"><use href="#i-x"/></svg></button>
        </div>
        <div class="kx-imp-prog"><span style="width:${Math.max(4, pct)}%"></span></div>
        <div class="kx-imp-bg-s">${esc(j.current || 'Starting…')}</div>`;
      return;
    }
    const ok = j.results.filter(r => r.status === 'imported' || r.status === 'updated');
    const bad = j.results.filter(r => r.status === 'failed');
    const newest = ok[ok.length - 1];   // the last one imported
    bg.dataset.state = bad.length && !ok.length ? 'bad' : 'done';
    bg.innerHTML = `
      <div class="kx-imp-bg-top">
        <span class="kx-imp-bg-ok">${bad.length && !ok.length
          ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 7v6"/><path d="M12 16.5v.01"/></svg>'
          : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>'}</span>
        <span class="kx-imp-bg-t">${ok.length ? `${fmtNum(ok.length)} session${ok.length === 1 ? '' : 's'} imported` : bad.length ? 'Nothing was imported' : 'Already up to date'}</span>
        <button type="button" class="btn btn-icon btn-sm" data-act="hide" aria-label="Close"><svg class="ico ico-xs"><use href="#i-x"/></svg></button>
      </div>
      ${bad.length ? `<div class="kx-imp-bg-s">${fmtNum(bad.length)} couldn’t be imported.</div>` : ''}
      <div class="kx-imp-bg-a">
        ${ok.length ? `<button type="button" class="btn btn-sm btn-primary" data-act="open" data-conv="${esc(newest.conv_id)}">${ok.length === 1 ? 'Open' : 'Open latest'}</button>` : ''}
        <button type="button" class="btn btn-sm" data-act="report">View report</button>
      </div>`;
  }
  // Starting another import while one runs: the dialog says so instead of starting a second.
  window.__kryexImportRunning = () => !!st.job?.running;

  /* View 4 — report */
  function paintReport() {
    const rs = st.report || [];
    const ok = rs.filter(r => r.status === 'imported' || r.status === 'updated');
    const same = rs.filter(r => r.status === 'unchanged');
    const bad = rs.filter(r => r.status === 'failed');
    const adjusted = ok.filter(r => r.notes?.length).length;
    const title = ok.length ? `${fmtNum(ok.length)} session${ok.length === 1 ? '' : 's'} imported` : bad.length ? 'Nothing was imported' : 'Already up to date';
    const sub = [
      ok.length ? 'They’re in your sidebar, ready to continue.' : '',
      adjusted ? `${adjusted} needed small adjustments, explained below.` : '',
      bad.length ? `${bad.length} couldn’t be imported.` : '',
    ].filter(Boolean).join(' ');
    const order = [...bad, ...ok.filter(r => r.notes?.length), ...ok.filter(r => !r.notes?.length), ...same];
    card().innerHTML = `
      <button type="button" class="btn btn-icon btn-sm kx-imp-x" data-close aria-label="Close"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>
      <div class="kx-imp-done-ico${bad.length && !ok.length ? ' bad' : ''}">${bad.length && !ok.length
        ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 8v5"/><path d="M12 16.5v.01"/></svg>'
        : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>'}</div>
      <h3 id="kx-imp-title">${esc(title)}</h3>
      ${sub ? `<p class="kx-imp-sub">${esc(sub)}</p>` : ''}
      <div class="kx-imp-report">
        ${order.map(r => `
          <div class="kx-imp-rrow ${esc(r.status)}">
            ${tile(r.provider, 'sm')}
            <div class="kx-imp-rmain">
              <div class="kx-imp-rtitle">${esc(r.title || 'Session')}</div>
              <div class="kx-imp-rmeta">${esc(r.status === 'failed' ? r.error || 'Couldn’t be imported'
                : r.status === 'unchanged' ? 'Already imported, no new activity'
                : [r.status === 'updated' ? 'Brought up to date' : 'Imported', r.messages ? plural(r.messages, 'message') : '', r.repo_path ? `opens in ${base(r.repo_path)}` : 'no workspace'].filter(Boolean).join(' · '))}</div>
              ${r.notes?.length ? `<details class="kx-imp-notes"><summary>What was adjusted (${r.notes.length})</summary><ul>${r.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul></details>` : ''}
            </div>
            ${r.conv_id && r.status !== 'failed' ? `<button type="button" class="btn btn-sm kx-imp-open" data-open="${esc(r.conv_id)}">Open</button>` : ''}
          </div>`).join('')}
      </div>
      <div class="kx-imp-actions">
        <button type="button" class="btn kx-imp-btn" data-more>Import more</button>
        <button type="button" class="btn btn-primary kx-imp-btn" data-done>Done</button>
      </div>`;
    const c = card();
    c.querySelector('[data-close]').onclick = close;
    c.querySelector('[data-done]').onclick = close;
    c.querySelector('[data-more]').onclick = () => { st.report = null; goPick(st.provider); };
    c.querySelectorAll('[data-open]').forEach(b => b.onclick = () => openConv(b.dataset.open));
  }

  function openConv(convId) {
    close();
    window.__kryexReloadSessions?.();
    setTimeout(() => {
      const row = document.querySelector(`.sess-item-main[data-conv-id="${CSS.escape(convId)}"]`);
      if (row) { row.click(); return; }
      window.__kryexSetActiveSession?.(convId);
      window.dispatchEvent(new CustomEvent('kryex:session-selected', { detail: { convId } }));
    }, 400);
  }

  /* ── Settings › Import sessions ───────────────────────────────────── */
  async function renderSettings() {
    const host = document.getElementById('settings-content');
    if (!host || window.__kryexCurrentSettingsSection?.() !== 'import') return;
    if (!st.scan) host.innerHTML = `<h2>Import sessions</h2><div class="kx-imp-set-loading"><span class="kx-imp-spin"></span> Looking for other coding tools…</div>`;
    const sc = st.scan || await scan();
    if (window.__kryexCurrentSettingsSection?.() !== 'import') return;
    const ps = sc.providers || [];
    host.innerHTML = `
      <h2>Import sessions</h2>
      <p class="settings-desc kx-imp-set-desc">Bring conversations from other coding tools on this computer into Kryex Code and continue them here: every message, tool call and result, in the same project folder.</p>
      ${ps.length ? `<div class="kx-imp-set-grid">${ps.map(p => `
        <div class="kx-imp-set-card">
          ${tile(p.id)}
          <div class="kx-imp-set-main">
            <div class="kx-imp-prov-name">${esc(p.name)}</div>
            <div class="kx-imp-prov-meta">${fmtNum(p.sessions)} session${p.sessions === 1 ? '' : 's'} found${p.imported ? ` · ${fmtNum(p.imported)} imported` : ''}</div>
          </div>
          <button type="button" class="btn btn-outline btn-sm" data-pick="${esc(p.id)}">Choose sessions</button>
        </div>`).join('')}</div>`
        : `<div class="kx-imp-set-empty">
            <div class="kx-imp-set-empty-logos">${['claude_code', 'codex', 'gemini_cli', 'opencode'].map(p => tile(p, 'sm')).join('')}</div>
            <div>No other coding tools found on this computer.</div>
            <div class="kx-imp-prov-meta">Kryex looks for Claude Code, Codex, Gemini CLI and OpenCode.</div>
          </div>`}
      <div class="kx-imp-set-foot">
        <span class="kx-imp-private"><svg class="ico ico-xs"><use href="#i-lock"/></svg> Read on this computer only. Nothing is uploaded, and your other tools aren't changed.</span>
        <button type="button" class="btn btn-sm" data-rescan><svg class="ico ico-xs"><use href="#i-refresh"/></svg> Scan again</button>
      </div>`;
    host.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { open('pick', b.dataset.pick, 'settings'); goPick(b.dataset.pick); });
    host.querySelector('[data-rescan]').onclick = async () => { st.scan = null; st.lists = {}; await renderSettings(); };
  }
  window.addEventListener('kryex:settings-section-shown', (e) => { if (e.detail?.section === 'import') renderSettings(); });
  window.__kryexOpenImport = (provider) => {
    const go = async () => {
      if (!st.scan) await scan();
      const p = provider || st.scan?.providers?.[0]?.id;
      if (!p) { window.__kryexOpenSettings?.('import'); return; }
      open('pick', p, 'settings');
      goPick(p);
    };
    go();
  };

  /* ── first run ─────────────────────────────────────────────────────── */
  let prompted = false;
  async function maybePrompt() {
    if (prompted) return;
    prompted = true;
    const sc = await scan();
    const ps = sc.providers || [];
    if (!sc.ok || !ps.length) return;
    const seen = new Set(sc.prompt?.providers || []);
    const fresh = ps.filter(p => !seen.has(p.id));
    if (sc.prompt?.answered_at && !fresh.length) return;
    if (ps.every(p => p.imported >= p.sessions)) return;
    const busy = () => [...document.querySelectorAll('.sp-edit-scrim.open')].some(el => el.id !== 'kx-imp-scrim')
      || document.querySelector('.onb-scrim.open, .onboarding.open');
    const show = () => { st.answered = false; open('found', null, 'prompt'); };
    if (!busy()) { show(); return; }
    const mo = new MutationObserver(() => {
      if (busy()) return;
      mo.disconnect();
      setTimeout(() => { if (!busy()) show(); }, 600);
    });
    mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'], childList: true });
  }
  window.addEventListener('kryex:backend-ready', () => setTimeout(maybePrompt, 2500));
  setTimeout(() => { if (window.__rpc) maybePrompt(); }, 15000);   // backend-ready already fired before this file ran
})();
