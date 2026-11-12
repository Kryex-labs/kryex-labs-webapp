/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Changes pane: this branch against the branch it merges into, GitHub style.

   Its own dock pane (GitHub button in the titlebar), separate from Files: Files is for browsing and reading any file;
   Changes is only what this branch changes, from git. Nothing to configure: the backend finds the repository, the
   current branch and its base (origin's default branch, else main/master; on main itself, what isn't pushed yet) and
   compares from the merge-base: committed, staged, unstaged and untracked changes.
     • header: refresh, filter box, flat list / grouped by folder
     • bar: base → branch (pick another base), totals, "Large diff"; All files · Edited by Kryex · a pull request
     • rows: file, folder, +/-, Kryex mark, open in Files; click a row for its diff
   With no repository for the conversation it says so ("Changes need a Git repository").
   Never stuck on a big repository: the list comes 200 files at a time as you scroll down, a diff comes in chunks of
   whole hunks as you scroll through it, and diffs far above or below the screen are dropped from the page (kept in
   memory, same height) and drawn again when you scroll back.
   Opened by: the titlebar button, the Review button of an "Edited N files" card (when the folder is a git
   repository), and the agent's show_changes tool. One state per conversation.
   Backend: /code/git/changes, /code/git/diff, /code/git/prs (app/backend/git_changes.py). Read-only.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  if (typeof window.kryex === 'undefined') return;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rpc = async (path, payload) => { const { status, body } = await window.__rpc('POST', path, payload); return { status, body: body || {} }; };
  const baseName = (p) => String(p || '').replace(/\\/g, '/').split('/').pop();
  const dirName = (p) => { const s = String(p || '').replace(/\\/g, '/'); const i = s.lastIndexOf('/'); return i > 0 ? s.slice(0, i) : ''; };
  const fileIco = (p) => (window.__kryexSmallFileIcon ? window.__kryexSmallFileIcon(p, 14) : '<svg class="ico ico-xs"><use href="#i-file"/></svg>');
  const num = (n) => Number(n || 0).toLocaleString();
  const PAGE = 200;
  const POLL_MS = 15000;
  const host = () => $('#gc-host');
  const visible = () => !!window.__kryexPaneVisible?.('changes');

  const states = new Map();   // convId -> state
  function ctx() {
    const cv = window.__kryexActiveConv?.();
    return { conv_id: cv?.convId || '', repo_path: cv?.repoRoot || window.__kryexWorkspacePath || '' };
  }
  function st() {
    const id = ctx().conv_id || '_';
    if (!states.has(id)) states.set(id, { base: '', only: '', pr: 0, q: '', grouped: false, open: new Set(), diffs: new Map(),
                                         rows: [], meta: null, prs: null, offset: 0, sig: '', scroll: 0, collapsed: new Set() });
    return states.get(id);
  }
  let gen = 0;   // bumps on every conversation switch / full reload: answers for an older view are dropped
  // A file's diff is kept while the file's numbers stay the same (the 15 s look used to throw away EVERY loaded diff
  // whenever anything in the repository moved, so a slow diff could restart forever).
  const fileSig = (s, f) => `${f.add}:${f.del}:${f.status}:${f.old_path || ''}|${s.base}|${s.pr || 0}`;
  const rowFor = (s, path) => s.rows.find((r) => r.path === path) || null;
  const elFor = (path) => host()?.querySelector(`.gc-file[data-path="${CSS.escape(path)}"]`) || null;

  async function load({ reset = false, append = false, poll = false, fresh = false } = {}) {
    const h = host();
    if (!h || !visible()) return;
    const s = st(), my = gen, c = ctx();
    if (poll && s.loadingList) return;              // the last look is still running: never stack them
    s.loadingList = true;
    try { await loadList(h, s, my, c, { reset, append, fresh }); } finally { s.loadingList = false; }
  }

  async function loadList(h, s, my, c, { reset, append, fresh }) {
    const offset = append ? s.offset + PAGE : 0;
    if (reset && !s.meta) h.innerHTML = '<div class="gc-empty">Reading the repository…</div>';
    const { status, body: res } = await rpc('/code/git/changes', { ...c, base: s.base, only: s.only, pr: s.pr || 0, q: s.q, offset, limit: PAGE, fresh: !!fresh });
    if (my !== gen || s !== st()) return;
    if (status >= 400 || res.ok === false) { note("Couldn't read the changes", res.error || res.detail || ''); return; }
    if (!res.repo) { s.meta = null; note('Changes need a Git repository', res.note && !/isn't a git repository/.test(res.note)
      ? res.note : 'None was found for this session, or its folder couldn’t be reached.'); return; }
    s.meta = res;
    s.offset = offset;
    s.rows = append ? s.rows.concat(res.files || []) : (res.files || []);
    const sig = (res.files || []).map((f) => `${f.path}:${f.add}:${f.del}`).join('|') + `#${res.total}#${res.base_ref}`;
    if (append) { appendRows(res.files || []); updateSentinel(); return; }
    if (!reset && sig === s.sig && h.querySelector('.gc-list')) return;   // nothing changed since the last look
    // Only the diffs of files that changed (or are gone) are dropped; the rest stay as they are.
    const seen = new Set();
    for (const f of s.rows) {
      seen.add(f.path);
      const d = s.diffs.get(f.path);
      if (d && d.sig !== fileSig(s, f)) s.diffs.delete(f.path);
    }
    if (!append) for (const p of [...s.diffs.keys()]) if (!seen.has(p)) s.diffs.delete(p);
    s.sig = sig;
    paint();
    if (!s.prs) loadPrs();
  }

  function note(title, text) {
    const h = host();
    if (h) h.innerHTML = `<div class="gc-note"><div class="gc-note-title">${esc(title)}</div>${text ? `<div class="gc-note-text">${esc(text)}</div>` : ''}</div>`;
  }

  function barHtml(s) {
    const m = s.meta;
    const short = (r) => (r === 'HEAD' ? 'uncommitted changes' : String(r).replace(/^origin\//, ''));
    const branchPart = s.pr ? `<span class="gc-branch">Pull request #${s.pr}</span>`
      : `<label class="gc-branch" title="Compared with (found automatically; pick another)">
          <select class="gc-select gc-base">${(m.candidates || []).map((c) => `<option value="${esc(c)}"${c === m.base_ref ? ' selected' : ''}>${esc(short(c))}</option>`).join('')}</select>
          <svg class="ico ico-xs gc-arrow"><use href="#i-arrow-right"/></svg>
          <span class="gc-cur" title="${esc(m.branch || '')}">${esc(m.branch || '')}</span>
        </label>`;
    const count = s.only === 'kryex' || s.q ? m.all_count : m.total;
    const prOpts = s.prs?.available
      ? `<option value="0"${!s.pr ? ' selected' : ''}>This branch's changes</option>` + (s.prs.prs || []).map((p) => {
          const state = p.isDraft ? 'Draft' : p.state === 'MERGED' ? 'Merged' : p.state === 'CLOSED' ? 'Closed' : 'Open';
          return `<option value="${p.number}"${s.pr === p.number ? ' selected' : ''}>#${p.number} · ${esc(String(p.title || '').slice(0, 70))} · ${state}</option>`;
        }).join('')
      : `<option value="0">${s.prs ? 'Pull requests: not connected' : 'Pull requests…'}</option>`;
    const prTitle = s.prs && !s.prs.available ? (s.prs.reason || '') : (s.prs?.error || 'What went into each pull request');
    const P = s.prs || {};
    const bp = P.branch_pr;
    const prLink = s.pr ? '' : bp
      ? `<button class="gc-prchip" data-url="${esc(bp.url)}" title="This branch's pull request: ${esc(bp.title || '')} — open on GitHub">${'<svg class="ico ico-xs"><use href="#i-pr"/></svg>'}#${bp.number} · open <svg class="ico ico-xs"><use href="#i-external"/></svg></button>`
      : P.compare_url ? `<button class="gc-prchip gc-prchip-new" data-url="${esc(P.compare_url)}" title="Open a pull request for ${esc(m.branch || '')} on GitHub"><svg class="ico ico-xs"><use href="#i-pr"/></svg>Open PR <svg class="ico ico-xs"><use href="#i-external"/></svg></button>` : '';
    const recentBtn = (P.prs && P.prs.length) || P.pulls_url
      ? `<button class="btn btn-icon btn-sm gc-recent-btn${s.showRecent ? ' on' : ''}" title="Recent pull requests (open or copy a link)"><svg class="ico ico-sm"><use href="#i-link"/></svg></button>` : '';
    return `<div class="gc-bar">
        <div class="gc-bar-row">
          ${branchPart}
          ${m.large ? '<span class="gc-large" title="Lots of changed lines: diffs load in parts as you scroll">Large diff</span>' : ''}
        </div>
        <div class="gc-bar-row gc-wrap">
          <span class="gc-totals num" title="Lines added and removed, files changed"><i class="chg-add">+${num(m.total_add)}</i> <i class="chg-del">−${num(m.total_del)}</i> · ${num(count)} file${count === 1 ? '' : 's'}</span>
          <div class="gc-seg" role="tablist">
            <button class="gc-seg-btn${s.only !== 'kryex' ? ' on' : ''}" data-only="">All files</button>
            ${s.pr ? '' : `<button class="gc-seg-btn${s.only === 'kryex' ? ' on' : ''}" data-only="kryex" title="Files Kryex changed on this branch, in this conversation or any other Kryex session on this computer"><svg class="ico ico-xs"><use href="#i-spark"/></svg> Edited by Kryex <span class="num">${num(m.kryex_count)}</span></button>`}
          </div>
          <span class="gc-spacer"></span>
          ${prLink}
          <select class="gc-select gc-pr" title="${esc(prTitle)}"${s.prs?.available ? '' : ' disabled'}>${prOpts}</select>
          ${recentBtn}
        </div>
        ${s.showRecent ? recentHtml(s) : ''}
      </div>`;
  }

  // Recent pull requests of this repository: open on GitHub, or copy the link.
  function recentHtml(s) {
    const P = s.prs || {};
    const list = (P.prs || []).slice().sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))).slice(0, 12);
    const stateOf = (p) => (p.isDraft ? 'Draft' : p.state === 'MERGED' ? 'Merged' : p.state === 'CLOSED' ? 'Closed' : 'Open');
    const rows = list.map((p) => `<div class="gc-prrow">
        <span class="gc-prnum num">#${p.number}</span>
        <span class="gc-prtitle" title="${esc(p.title || '')}">${esc(p.title || '')}<span class="gc-prmeta">${esc(p.headRefName || '')} → ${esc(p.baseRefName || '')}</span></span>
        <span class="gc-prstate gc-prstate-${stateOf(p).toLowerCase()}">${stateOf(p)}</span>
        <button class="btn btn-icon btn-sm gc-pr-open" data-url="${esc(p.url)}" title="Open on GitHub"><svg class="ico ico-xs"><use href="#i-external"/></svg></button>
        <button class="btn btn-icon btn-sm gc-pr-copy" data-url="${esc(p.url)}" title="Copy link"><svg class="ico ico-xs"><use href="#i-copy"/></svg></button>
      </div>`).join('');
    const foot = P.pulls_url ? `<div class="gc-prfoot"><button class="gc-linkbtn" data-url="${esc(P.pulls_url)}">All pull requests on GitHub <svg class="ico ico-xs"><use href="#i-external"/></svg></button>
        <button class="btn btn-icon btn-sm gc-pr-copy" data-url="${esc(P.pulls_url)}" title="Copy link"><svg class="ico ico-xs"><use href="#i-copy"/></svg></button></div>` : '';
    const none = !list.length ? `<div class="gc-prnone">${P.available === false ? esc(P.reason || 'Pull requests need the GitHub CLI (gh).') : 'No pull requests yet.'}</div>` : '';
    return `<div class="gc-recent">${rows}${none}${foot}</div>`;
  }
  const openUrl = (url) => { if (/^https:\/\//.test(url || '')) window.__hostCommand?.({ command: 'openExternalUrl', url }); };
  async function copyUrl(url) {
    try { await navigator.clipboard.writeText(url); window.__kryexToast?.('Link copied', { level: 'info', icon: 'i-check' }); }
    catch { window.__kryexToast?.("Couldn't copy the link", { level: 'warn' }); }
  }

  function rowHtml(f, s) {
    const dir = dirName(f.path), name = baseName(f.path);
    const status = { A: 'Added', D: 'Deleted', R: 'Renamed', M: 'Modified' }[f.status] || '';
    return `<div class="gc-file${s.open.has(f.path) ? ' open' : ''}" data-path="${esc(f.path)}" data-old="${esc(f.old_path || '')}" data-dir="${esc(dir)}">
      <div class="gc-row" role="button" tabindex="0" title="${esc(status + (f.old_path ? ` from ${f.old_path}` : '') + ' · ' + f.path)}">
        <svg class="ico ico-xs gc-chev"><use href="#i-chevron-right"/></svg>
        <span class="gc-ico">${fileIco(f.path)}</span>
        <span class="gc-name gc-st-${esc(f.status || 'M')}">${esc(name)}</span>
        ${dir && !s.grouped ? `<span class="gc-dir">${esc(dir)}</span>` : ''}
        ${f.kryex ? `<span class="gc-kx${f.kryex_where === 'other' ? ' gc-kx-other' : ''}" title="${f.kryex_where === 'other' ? 'Edited by Kryex in another session' : 'Edited by Kryex in this conversation'}"><svg class="ico ico-xs"><use href="#i-spark"/></svg></span>` : ''}
        <span class="gc-spacer"></span>
        <span class="gc-counts num">${f.binary ? '<i class="gc-bin">binary</i>' : f.add === null ? '<i class="gc-bin" title="A new file (not counted: there are many new files)">new</i>' : `${f.add ? `<i class="chg-add">+${num(f.add)}</i>` : ''}${f.del ? `<i class="chg-del">−${num(f.del)}</i>` : ''}`}</span>
        ${f.status === 'D' ? '' : `<button class="btn btn-icon btn-sm gc-open" title="Open in Files"><svg class="ico ico-xs"><use href="#i-external"/></svg></button>`}
      </div>
      <div class="gc-body"></div>
    </div>`;
  }

  function rowsHtml(rows, s, lastDir) {
    let out = '';
    for (const f of rows) {
      const dir = dirName(f.path);
      if (s.grouped && dir !== lastDir.v) {
        lastDir.v = dir;
        out += `<div class="gc-folder${s.collapsed.has(dir) ? ' collapsed' : ''}" data-folder="${esc(dir)}" role="button" tabindex="0"><svg class="ico ico-xs gc-chev"><use href="#i-chevron-right"/></svg><svg class="ico ico-xs"><use href="#i-folder"/></svg><span>${esc(dir || '(top level)')}</span></div>`;
      }
      out += rowHtml(f, s);
    }
    return out;
  }

  function paint() {
    const h = host(), s = st(), m = s.meta;
    if (!h || !m) return;
    const keep = h.scrollTop;
    const lastDir = { v: null };
    const empty = !s.rows.length;
    h.innerHTML = `${barHtml(s)}<div class="gc-list${s.grouped ? ' grouped' : ''}">${empty ? `<div class="gc-empty">${s.q ? `No changed file matches “${esc(s.q)}”.`
      : s.only === 'kryex' ? 'Kryex hasn’t changed any of these files on this branch (in any session on this computer).' : s.pr ? 'This pull request changes no files.'
      : `No changes against ${esc(m.base || 'the base branch')}.`}</div>` : rowsHtml(s.rows, s, lastDir)}</div><div class="gc-sentinel"></div>`;
    h._lastDir = lastDir;
    bindBar();
    h.querySelectorAll('.gc-file').forEach(bindRow);
    h.querySelectorAll('.gc-folder').forEach(bindFolder);
    applyCollapsed();
    updateSentinel();
    s.open.forEach((p) => { const el = h.querySelector(`.gc-file[data-path="${CSS.escape(p)}"]`); if (el) fillDiff(el); });
    h.scrollTop = keep;
  }

  function appendRows(rows) {
    const h = host(), s = st();
    const list = h?.querySelector('.gc-list');
    if (!list) return;
    const tmp = document.createElement('div');
    tmp.innerHTML = rowsHtml(rows, s, h._lastDir || { v: null });
    [...tmp.children].forEach((el) => { list.appendChild(el); if (el.classList.contains('gc-file')) bindRow(el); else bindFolder(el); });
    applyCollapsed();
  }

  function applyCollapsed() {
    const h = host(), s = st();
    if (!h || !s.grouped) return;
    h.querySelectorAll('.gc-file').forEach((el) => { el.hidden = s.collapsed.has(el.dataset.dir); });
  }

  function bindBar() {
    const h = host(), s = st();
    const base = h.querySelector('.gc-base');
    if (base) base.onchange = (e) => { s.base = e.target.value; s.open.clear(); s.diffs.clear(); s.sig = ''; load({ reset: true }); };
    h.querySelectorAll('.gc-seg-btn').forEach((b) => { b.onclick = () => { if (s.only === b.dataset.only) return; s.only = b.dataset.only; s.sig = ''; load({ reset: true }); }; });
    const pr = h.querySelector('.gc-pr');
    if (pr) pr.onchange = (e) => { s.pr = Number(e.target.value) || 0; s.only = ''; s.open.clear(); s.diffs.clear(); s.sig = ''; load({ reset: true }); };
    h.querySelectorAll('.gc-bar [data-url]').forEach((b) => {
      b.onclick = (e) => { e.stopPropagation(); if (b.classList.contains('gc-pr-copy')) copyUrl(b.dataset.url); else openUrl(b.dataset.url); };
    });
    const rb = h.querySelector('.gc-recent-btn');
    if (rb) rb.onclick = () => { s.showRecent = !s.showRecent; redrawBar(); };
  }
  function redrawBar() {
    const h = host(), s = st();
    const bar = h?.querySelector('.gc-bar');
    if (!bar || !s.meta) return;
    const tmp = document.createElement('div'); tmp.innerHTML = barHtml(s); bar.replaceWith(tmp.firstElementChild); bindBar();
  }

  function bindFolder(el) {
    const s = st();
    const toggle = () => { const d = el.dataset.folder; if (s.collapsed.has(d)) s.collapsed.delete(d); else s.collapsed.add(d); el.classList.toggle('collapsed'); applyCollapsed(); };
    el.onclick = toggle;
    el.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } };
  }

  function bindRow(el) {
    const s = st();
    const path = el.dataset.path;
    const row = el.querySelector('.gc-row');
    const toggle = () => {
      const open = el.classList.toggle('open');
      if (open) { s.open.add(path); fillDiff(el); } else s.open.delete(path);
    };
    row.onclick = (e) => { if (!e.target.closest('.gc-open')) toggle(); };
    row.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } };
    const open = el.querySelector('.gc-open');
    if (open) open.onclick = (e) => {
      e.stopPropagation();
      const top = s.meta?.toplevel || '';
      window.__kryexOpenFileViewer?.(top ? `${top.replace(/[\\/]+$/, '')}/${path}` : path, undefined, top);
    };
  }

  // ── a file's diff, in parts ──────────────────────────────────────────────
  async function fillDiff(el) {
    const s = st();
    const path = el.dataset.path;
    const box = el.querySelector('.gc-body');
    const f = rowFor(s, path);
    const sig = f ? fileSig(s, f) : `?|${s.base}|${s.pr || 0}`;
    let d = s.diffs.get(path);
    if (d && d.sig !== sig) { s.diffs.delete(path); d = null; }
    if (d && (d.html.length || d.binary || d.error)) { drawDiff(box, d); watchBody(el); return; }
    box.innerHTML = '<div class="gc-loading-row">Loading the diff…</div>';
    if (!d) {
      d = { sig, html: [], parts: 0, next: 0, more: false, binary: false, error: '' };
      s.diffs.set(path, d);
    }
    await loadPart(el, d);                          // the one already on its way, if any
    const cur = elFor(path);
    if (cur) watchBody(cur);
  }

  // One request per part: asking again while it's on its way waits for the same answer. The answer is kept even if
  // the list was redrawn meanwhile, and drawn into whatever row shows that file now.
  function loadPart(el, d) {
    if (d.pending) return d.pending;
    const s = st(), path = el.dataset.path, old = el.dataset.old || '';
    d.loading = true;
    d.pending = (async () => {
      let status = 0, res = {};
      try { ({ status, body: res } = await rpc('/code/git/diff', { ...ctx(), base: s.base, pr: s.pr || 0, path, old_path: old, part: d.next })); }
      catch (e) { status = 599; res = { error: e?.message || "Couldn't load this diff." }; }
      d.loading = false; d.pending = null;
      if (s.diffs.get(path) !== d) return;        // replaced (the file changed): this answer is for an older version
      if (status >= 400 || res.ok === false) d.error = res.error || res.detail || "Couldn't load this diff.";
      else if (res.binary) d.binary = true;
      else {
        if (res.diff) d.html.push(window.__kryexRenderDiff ? window.__kryexRenderDiff(res.diff, res.path || path) : `<pre>${esc(res.diff)}</pre>`);
        d.parts = res.parts; d.next = res.part + 1; d.more = !!res.more;
      }
      if (s !== st()) return;                     // another conversation is on screen: kept for when it comes back
      const cur = elFor(path);
      if (cur && cur.classList.contains('open')) drawDiff(cur.querySelector('.gc-body'), d);
    })();
    return d.pending;
  }

  function drawDiff(box, d) {
    if (!box) return;
    box.style.height = '';
    delete box.dataset.unloaded;
    if (d.error) { box.innerHTML = `<div class="gc-loading-row gc-err">${esc(d.error)}</div>`; return; }
    if (d.binary) { box.innerHTML = '<div class="gc-loading-row">Binary file — no text diff.</div>'; return; }
    if (!d.html.length) { box.innerHTML = '<div class="gc-loading-row">No line changes (only the mode or name changed).</div>'; return; }
    box.innerHTML = d.html.join('') + (d.more ? `<button class="gc-more">Show more · part ${d.next + 1} of ${d.parts}</button>` : '');
  }

  let ioBodies = null, ioMore = null;
  function observers() {
    if (ioBodies) return;
    const root = host()?.closest('.pane-body') || null;
    ioBodies = new IntersectionObserver((entries) => {
      const s = st();
      for (const e of entries) {
        const box = e.target, el = box.closest('.gc-file');
        if (!el || !el.classList.contains('open')) continue;
        const d = s.diffs.get(el.dataset.path);
        if (!d) continue;
        if (!e.isIntersecting && !box.dataset.unloaded && box.offsetHeight > 400) {
          box.style.height = `${box.offsetHeight}px`; box.innerHTML = ''; box.dataset.unloaded = '1';
        } else if (e.isIntersecting && box.dataset.unloaded) { drawDiff(box, d); watchMore(el); }
      }
    }, { root: host(), rootMargin: '1600px 0px' });
    ioMore = new IntersectionObserver((entries) => {
      const s = st();
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        if (e.target.classList.contains('gc-sentinel')) {
          if (s.meta?.more && !s.pageLoading) { s.pageLoading = true; load({ append: true }).finally(() => { s.pageLoading = false; }); }
          continue;
        }
        const el = e.target.closest('.gc-file');
        const d = el && s.diffs.get(el.dataset.path);
        if (d && d.more) loadPart(el, d).then(() => watchBody(el));
      }
    }, { root: host(), rootMargin: '600px 0px' });
    void root;
  }
  function watchMore(el) {
    const more = el.querySelector('.gc-more');
    if (!more) return;
    more.onclick = () => { const d = st().diffs.get(el.dataset.path); if (d) loadPart(el, d).then(() => watchBody(el)); };
    ioMore.observe(more);
  }
  function watchBody(el) { observers(); ioBodies.observe(el.querySelector('.gc-body')); watchMore(el); }
  function updateSentinel() {
    observers();
    const sEl = host()?.querySelector('.gc-sentinel');
    if (sEl) { ioMore.observe(sEl); sEl.textContent = st().meta?.more ? 'Loading more files…' : ''; }
  }

  async function loadPrs() {
    const s = st(), my = gen;
    const { body: res } = await rpc('/code/git/prs', ctx());
    if (my !== gen) return;
    s.prs = { available: !!res.available, reason: res.reason || '', error: res.error || '', prs: res.prs || [],
              branch_pr: res.branch_pr || null, repo_url: res.repo_url || '', pulls_url: res.pulls_url || '', compare_url: res.compare_url || '' };
    const h = host();
    if (!h || !s.meta || !visible()) return;
    const bar = h.querySelector('.gc-bar');
    if (bar) { const tmp = document.createElement('div'); tmp.innerHTML = barHtml(s); bar.replaceWith(tmp.firstElementChild); bindBar(); }
  }

  // ── header: refresh, filter, grouping ──────────────────────────────────
  function syncHeader() {
    const s = st();
    $('#gc-group-btn')?.classList.toggle('on', s.grouped);
    $('#gc-group-btn')?.setAttribute('title', s.grouped ? 'Show as a flat list' : 'Group by folder');
    const fb = $('#gc-filterbar'), fi = $('#gc-filter-input');
    if (fb && fi) { fb.hidden = !s.q && !fb.dataset.open; if (fi.value !== s.q) fi.value = s.q; }
  }
  $('#gc-refresh-btn')?.addEventListener('click', () => { const s = st(); s.diffs.clear(); s.sig = ''; s.prs = null; gen++; load({ reset: true, fresh: true }); });
  $('#gc-group-btn')?.addEventListener('click', () => { const s = st(); s.grouped = !s.grouped; syncHeader(); paint(); });
  $('#gc-filter-btn')?.addEventListener('click', () => {
    const fb = $('#gc-filterbar');
    if (!fb) return;
    const opening = fb.hidden;
    fb.hidden = !opening; fb.dataset.open = opening ? '1' : '';
    if (opening) $('#gc-filter-input')?.focus();
    else if (st().q) { st().q = ''; $('#gc-filter-input').value = ''; st().sig = ''; load({ reset: true }); }
  });
  let qTimer = null;
  $('#gc-filter-input')?.addEventListener('input', (e) => {
    clearTimeout(qTimer);
    qTimer = setTimeout(() => { const s = st(); s.q = e.target.value.trim(); s.sig = ''; load({ reset: true }); }, 220);
  });
  $('#gc-filter-input')?.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.target.value = ''; e.target.dispatchEvent(new Event('input')); $('#gc-filter-btn')?.click(); } });

  // ── when to draw ────────────────────────────────────────────────────────
  function show() { gen++; syncHeader(); const s = st(); if (s.meta) paint(); load({ reset: true }); }
  window.addEventListener('kryex:pane-toggled', (e) => { if (e.detail?.pane === 'changes' && e.detail.visible) show(); });
  window.addEventListener('kryex:conv-activated', () => { const h = host(); if (h) h.innerHTML = ''; if (visible()) setTimeout(show, 0); });
  setInterval(() => { if (visible() && !document.hidden) load({ poll: true }).catch(() => {}); }, POLL_MS);

  /** Open the pane (optionally with these files' diffs open). paths: repository-relative or absolute. */
  async function open(opts = {}) {
    const s = st();
    const want = (opts.paths || []).map((p) => String(p || '').replace(/\\/g, '/')).filter(Boolean);
    s.pr = 0; s.only = ''; s.q = '';
    window.__kryexShowPane?.('changes');
    gen++;
    await load({ reset: true });
    if (!want.length || !s.meta) return;
    const top = String(s.meta.toplevel || '').replace(/\\/g, '/').replace(/\/+$/, '');
    const rel = want.map((p) => (top && p.toLowerCase().startsWith(top.toLowerCase() + '/') ? p.slice(top.length + 1) : p));
    let first = null;
    rel.forEach((p) => {
      const el = host()?.querySelector(`.gc-file[data-path="${CSS.escape(p)}"]`);
      if (!el) return;
      if (!el.classList.contains('open')) { el.classList.add('open'); s.open.add(p); fillDiff(el); }
      first = first || el;
    });
    first?.scrollIntoView({ block: 'start' });
  }

  /** Does this conversation have a git repository? (the Review button decides between Changes and the Review tab) */
  async function hasRepo() {
    const { body: res } = await rpc('/code/git/changes', { ...ctx(), limit: 1 });
    return !!res.repo;
  }

  window.__kryexOpenChanges = open;
  window.__kryexChangesHasRepo = hasRepo;

  // ── New branch: keep this work apart (the agent can do the same when asked) ──
  // Creates a branch from where this one is and switches to it; uncommitted changes come along. When this branch has
  // commits its upstream doesn't (unpushed), they can move too -- this branch goes back to its upstream. Local only.
  const branchBar = () => $('#gc-branchbar');
  async function openBranchBar() {
    const bar = branchBar();
    if (!bar) return;
    if (!bar.hidden) { bar.hidden = true; return; }
    bar.hidden = false;
    bar.innerHTML = '<div class="gc-bb-row gc-bb-muted">Looking at this branch…</div>';
    const { body: info } = await rpc('/code/git/branch-info', ctx());
    if (bar.hidden) return;
    if (!info.repo) { bar.innerHTML = `<div class="gc-bb-row gc-bb-muted">${esc(info.note || 'No git repository here.')}</div>`; return; }
    const from = info.branch ? `<b>${esc(info.branch)}</b>` : 'this commit';
    const carried = info.dirty ? `${info.dirty} uncommitted file${info.dirty === 1 ? '' : 's'} come${info.dirty === 1 ? 's' : ''} along.` : 'No uncommitted changes to bring along.';
    bar.innerHTML = `
      <div class="gc-bb-row"><svg class="ico ico-sm"><use href="#i-git-branch"/></svg><span>New branch from ${from}</span></div>
      <div class="gc-bb-row"><input type="text" class="gc-bb-name" value="${esc(info.suggest || '')}" spellcheck="false" aria-label="New branch name">
        <button class="btn btn-primary btn-sm gc-bb-go">Create &amp; switch</button><button class="btn btn-ghost btn-sm gc-bb-x">Cancel</button></div>
      <div class="gc-bb-note">${carried}${info.branch ? ` ${from} stays as it is.` : ''}</div>
      ${info.ahead ? `<label class="gc-bb-take"><input type="checkbox" class="gc-bb-takebox">
        <span>Also move the ${info.ahead} commit${info.ahead === 1 ? '' : 's'} that ${info.ahead === 1 ? "isn't" : "aren't"} on ${esc(info.move_target)} yet — ${from} goes back to ${esc(info.move_target)}. Nothing is pushed.</span></label>` : ''}
      <div class="gc-bb-err" hidden></div>`;
    const name = bar.querySelector('.gc-bb-name');
    name.focus(); name.select();
    const go = async () => {
      const btn = bar.querySelector('.gc-bb-go'), err = bar.querySelector('.gc-bb-err');
      btn.disabled = true; err.hidden = true;
      const { body: res } = await rpc('/code/git/branch', { ...ctx(), name: name.value.trim(), take_commits: !!bar.querySelector('.gc-bb-takebox')?.checked });
      btn.disabled = false;
      if (!res.ok) { err.textContent = res.error || "Couldn't create the branch."; err.hidden = false; return; }
      bar.hidden = true;
      window.__kryexToast?.(`Now on ${res.branch}${res.moved ? ` — ${res.moved} commit${res.moved === 1 ? '' : 's'} moved, ${res.from} is back at ${res.target}` : ''}${res.carried ? `; ${res.carried} uncommitted file${res.carried === 1 ? '' : 's'} came along` : ''}.`, { level: 'info', icon: 'i-check' });
      const s = st(); s.diffs.clear(); s.sig = ''; s.prs = null; gen++; load({ reset: true, fresh: true });
    };
    bar.querySelector('.gc-bb-go').onclick = go;
    bar.querySelector('.gc-bb-x').onclick = () => { bar.hidden = true; };
    name.onkeydown = (e) => { if (e.key === 'Enter') go(); else if (e.key === 'Escape') bar.hidden = true; };
  }
  $('#gc-branch-btn')?.addEventListener('click', openBranchBar);
  window.addEventListener('kryex:conv-activated', () => { const b = branchBar(); if (b) b.hidden = true; });
})();
