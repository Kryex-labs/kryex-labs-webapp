/* Kryex Artifacts — the Artifacts pane and the transcript cards.
 *
 * Fed by stream.js events:
 *   artifact_start  {tool_id}                         the agent began writing one
 *   artifact_delta  {tool_id, piece}                  raw argument JSON as it streams
 *   artifact_render {tool_id, artifact_id, title, version, html}   saved version
 *   artifact_comments_applied {}                      queued comments reached the agent
 * and by history replay (create_artifact / edit_artifact tool_use blocks).
 *
 * The page itself renders in an <iframe sandbox="allow-scripts"> loaded from
 * kryex-artifact://app/shell.html (app/src/artifact-protocol.js): its own
 * origin, network blocked, never the app's origin. All talk to it is
 * postMessage (artifact-kit/shell.js).
 */
(function () {
  'use strict';
  const SHELL = 'artifact-kit/shell.html';
  const $ = (s, r = document) => r.querySelector(s);
  const pane = $('#pane-artifacts');
  if (!pane) return;

  const frame = $('#art-frame', pane);
  const empty = $('#art-empty', pane);
  const picker = $('#art-picker', pane);
  const titleEl = $('#art-title', pane);
  const verLabel = $('#art-ver-label', pane);
  const statusEl = $('#art-status', pane);

  // Per conversation: artifacts we know about and what's on screen.
  //   arts: Map<artifactId, {id, title, version, versions}>
  //   live: Map<toolId, {raw, title, artifactId}>
  //   shown: {artifactId, version} | {live: toolId}
  const convs = new Map();
  const conv = (id) => {
    if (!convs.has(id)) convs.set(id, { arts: new Map(), live: new Map(), shown: null, loaded: false, tools: new Map() });
    return convs.get(id);
  };
  const activeConvId = () => window.__kryexCurrentConvId?.() || '';

  const theme = () => document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
  const rpc = async (path, body) => {
    if (!window.__rpc) throw new Error('backend not ready');
    const { status, body: res } = await window.__rpc('POST', path, body);
    if (status >= 400) throw new Error(res?.error || res?.detail || `HTTP ${status}`);
    return res;
  };

  // ── Frame: one iframe, reloaded per finished version ──────────────────
  let frameReady = false;
  let shellGen = '';            // id of the newest shell load
  let frameQueue = null;          // message to post once the shell says ready
  let frameMode = '';             // 'live' | 'full'
  function loadShell(mode) {
    frameReady = false;
    frameMode = mode;
    frame.hidden = false;
    empty.hidden = true;
    shellGen = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    frame.src = SHELL + '?t=' + shellGen;
  }
  function post(msg) {
    if (frameReady) frame.contentWindow?.postMessage(msg, '*');
    else frameQueue = msg;
  }
  window.addEventListener('message', (e) => {
    if (e.source !== frame.contentWindow || !e.data || typeof e.data !== 'object') return;
    if (e.data.type === 'kx-ready') {
      if (e.data.gen !== shellGen) return;   // a shell that was already replaced
      frameReady = true;
      if (frameQueue) { frame.contentWindow.postMessage(frameQueue, '*'); frameQueue = null; }
    } else if (e.data.type === 'kx-ask') {
      askKryex(String(e.data.prompt || ''), String(e.data.target || ''), String(e.data.html || ''));
    } else if (e.data.type === 'kx-dirty') {
      setStatus('Unsaved changes', 'live');
    } else if (e.data.type === 'kx-save') {
      onUserSave(String(e.data.html || ''), !!e.data.changed);
    } else if (e.data.type === 'kx-edit-cancelled') {
      setEditing(false);
    } else if (e.data.type === 'kx-open-link' && /^https?:\/\//i.test(String(e.data.url || ''))) {
      window.__hostCommand?.({ command: 'openExternalUrl', url: String(e.data.url) });
    }
  });
  new MutationObserver(() => {
    if (frameReady || frameMode === 'full') frame.contentWindow?.postMessage({ type: 'kx-theme', theme: theme() }, '*');
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  function showHtml(html) {
    const msg = { type: 'kx-full', html, theme: theme() };
    if (frameReady) {                 // already loaded: render in place
      frame.hidden = false;
      empty.hidden = true;
      frameMode = 'full';
      post(msg);
      return;
    }
    loadShell('full');
    frameQueue = msg;
  }

  // ── Partial JSON → the page so far ────────────────────────────────────
  // The model streams `{"title": "...", "html": "<main…`; pull out the html
  // string as far as it has arrived (and the title once complete).
  function decodeJsonStringPrefix(s, start) {
    let out = '', i = start;
    while (i < s.length) {
      const ch = s[i];
      if (ch === '"') return { text: out, done: true };
      if (ch === '\\') {
        if (i + 1 >= s.length) break;
        const n = s[i + 1];
        if (n === 'u') {
          if (i + 6 > s.length) break;
          out += String.fromCharCode(parseInt(s.slice(i + 2, i + 6), 16) || 0xfffd);
          i += 6; continue;
        }
        out += ({ n: '\n', t: '\t', r: '\r', b: '\b', f: '\f' })[n] ?? n;
        i += 2; continue;
      }
      out += ch; i++;
    }
    return { text: out, done: false };
  }
  function fieldPrefix(raw, key) {
    const m = new RegExp('"' + key + '"\\s*:\\s*"').exec(raw);
    return m ? decodeJsonStringPrefix(raw, m.index + m[0].length) : null;
  }

  // ── Pane chrome ───────────────────────────────────────────────────────
  const bannerEl = $('#art-banner', pane);
  function setStatus(text, kind) {
    const long = kind === 'error' || kind === 'warn';
    statusEl.textContent = long ? (kind === 'error' ? 'Failed' : 'Waiting…') : (text || '');
    statusEl.dataset.kind = kind || '';
    statusEl.hidden = !text || (long && !!bannerEl);   // the banner says it in full; no squeezed duplicate in the header
    if (bannerEl) {
      bannerEl.hidden = !(text && long);
      bannerEl.dataset.kind = kind || '';
      bannerEl.querySelector('.art-banner-text').textContent = long ? text : '';
    }
  }
  function renderPicker(c) {
    const list = [...c.arts.values()];
    picker.innerHTML = '';
    list.forEach(a => picker.add(new Option(a.title || a.id, a.id)));
    picker.hidden = list.length < 2;
    if (c.shown?.artifactId) picker.value = c.shown.artifactId;
  }
  function renderChrome(c) {
    const a = c.shown?.artifactId ? c.arts.get(c.shown.artifactId) : null;
    const live = c.shown?.live ? c.live.get(c.shown.live) : null;
    titleEl.textContent = a?.title || live?.title || 'Artifacts';
    if (a) {
      verLabel.textContent = `v${c.shown.version} of ${a.versions}`;
      pane.querySelector('[data-art="prev"]').disabled = c.shown.version <= 1;
      pane.querySelector('[data-art="next"]').disabled = c.shown.version >= a.versions;
    }
    pane.querySelector('.art-ver').hidden = !a || a.versions < 2;
    pane.querySelectorAll('[data-art="copy"]').forEach(b => { b.disabled = !a && !live; });
    editBtn.disabled = !a;
    shareBtn.disabled = !a;
    if (!a && !shareEl.hidden) closeShare();
    renderPicker(c);
  }

  // ── Editing by the person (artifact-kit/edit.js runs inside the frame) ─
  let editing = false;
  let pendingRender = null;      // an agent version that arrived mid-edit
  const editBtn = pane.querySelector('[data-art="edit"]');
  function setEditing(on) {
    editing = on;
    editBtn.classList.toggle('active', on);
    editBtn.querySelector('span').textContent = on ? 'Done' : 'Edit';
    editBtn.title = on ? 'Save your changes as a new version' : 'Edit the page yourself: text, layout, chart data, drawing';
    pane.classList.toggle('art-editing', on);
  }
  function cancelEditing() {
    if (!editing) return;
    frame.contentWindow?.postMessage({ type: 'kx-edit-cmd', cmd: 'cancel' }, '*');
    setEditing(false);
  }
  async function onUserSave(html, changed) {
    const convId = activeConvId();
    const c = conv(convId);
    setEditing(false);
    if (!changed || !c.shown?.artifactId) { setStatus(''); flushPending(); return; }
    setStatus('Saving…', 'live');
    try {
      const rec = await rpc('/code/artifact/save_user', { conv_id: convId, artifact_id: c.shown.artifactId, html });
      c.arts.set(rec.id, { id: rec.id, title: rec.title, version: rec.version, versions: rec.versions });
      c.shown = { artifactId: rec.id, version: rec.version };
      renderChrome(c);
      setStatus(`Saved as v${rec.version}. Kryex will build on your version.`, 'ok');
      setTimeout(() => { if (statusEl.dataset.kind === 'ok') setStatus(''); }, 4000);
    } catch (e) {
      setStatus(`Not saved: ${e.message}`, 'error');
    }
    flushPending();
  }
  function flushPending() {
    const p = pendingRender; pendingRender = null;
    if (p) onRender(p.cell, p.ev);
  }

  async function showVersion(convId, artifactId, version) {
    cancelEditing();
    if (shareState && shareState.artifact.id !== artifactId) closeShare();
    const c = conv(convId);
    try {
      const rec = await rpc('/code/artifact/read', { conv_id: convId, artifact_id: artifactId, version: version || undefined });
      c.arts.set(rec.id, { id: rec.id, title: rec.title, version: rec.versions, versions: rec.versions });
      c.shown = { artifactId: rec.id, version: rec.version };
      if (convId === activeConvId()) { showHtml(rec.html); renderChrome(c); setStatus(''); }
    } catch (e) {
      if (convId === activeConvId()) setStatus(`Couldn't open this artifact: ${e.message}`, 'error');
    }
  }

  async function loadConv(convId, { showLatest } = {}) {
    if (!convId) return;
    const c = conv(convId);
    try {
      const res = await rpc('/code/artifact/list', { conv_id: convId });
      (res.artifacts || []).forEach(a => {
        c.arts.set(a.id, { id: a.id, title: a.title, version: a.version, versions: a.versions });
        Object.entries(a.tools || {}).forEach(([tid, n]) => c.tools.set(tid, { artifactId: a.id, version: n }));
      });
      c.loaded = true;
    } catch (_) { /* backend not ready yet — the next event retries */ }
    if (convId !== activeConvId()) return;
    if (c.shown?.artifactId) { renderChrome(c); return; }
    const last = [...c.arts.values()].pop();
    if (last && showLatest) await showVersion(convId, last.id);
    else if (!last) { frame.hidden = true; empty.hidden = false; renderChrome(c); }
  }

  function openPane() { window.__kryexShowPane?.('artifacts'); }

  // ── Transcript card ───────────────────────────────────────────────────
  function upsertCard(cell, toolId, info) {
    if (!cell?.root) return null;
    cell.artifactCards ||= new Map();
    let card = cell.artifactCards.get(toolId);
    if (!card) {
      card = document.createElement('button');
      card.type = 'button';
      card.className = 'artifact-card';
      card.innerHTML = `<span class="artifact-card-ico"><svg class="ico ico-sm"><use href="#i-layers"/></svg></span>
        <span class="artifact-card-text"><span class="artifact-card-title"></span><span class="artifact-card-sub"></span></span>
        <span class="artifact-card-open">Open</span>`;
      card.addEventListener('click', () => {
        const convId = cell.conv?.convId || activeConvId();
        const c = conv(convId);
        const live = c.live.get(toolId);
        openPane();
        if (live && !live.artifactId) { c.shown = { live: toolId }; loadShell('live'); renderChrome(c); return; }
        const ref = c.tools.get(toolId) || (card.dataset.artifactId ? { artifactId: card.dataset.artifactId, version: Number(card.dataset.version) || 0 } : null);
        if (ref) showVersion(convId, ref.artifactId, ref.version);
      });
      if (cell.meta && cell.meta.parentNode === cell.root) cell.root.insertBefore(card, cell.meta);
      else cell.root.appendChild(card);
      cell.current = null;
      cell.artifactCards.set(toolId, card);
    }
    if (info.title) card.querySelector('.artifact-card-title').textContent = info.title;
    if (info.artifactId) { card.dataset.artifactId = info.artifactId; card.dataset.version = String(info.version || ''); }
    card.querySelector('.artifact-card-sub').textContent = info.failed ? info.failed
      : info.building ? (info.waiting ? 'Building… waiting for the model' : 'Building…') : `Artifact${info.version ? ` · v${info.version}` : ''}`;
    card.classList.toggle('building', !!info.building && !info.failed);
    card.classList.toggle('failed', !!info.failed);
    return card;
  }

  // ── Live events ───────────────────────────────────────────────────────
  function onStart(cell, ev) {
    const convId = cell.conv?.convId || activeConvId();
    const c = conv(convId);
    if (editing && convId === activeConvId()) {
      // A brand-new artifact starts building: keep the person's edits by saving them first.
      frame.contentWindow?.postMessage({ type: 'kx-edit-cmd', cmd: 'done' }, '*');
    }
    c.live.set(ev.tool_id, { raw: '', title: '', artifactId: null, cell, startedAt: Date.now(), lastAt: Date.now(), waiting: false, failed: '' });
    upsertCard(cell, ev.tool_id, { title: 'New artifact', building: true });
    if (convId === activeConvId()) {
      openPane();
      c.shown = { live: ev.tool_id };
      loadShell('live');
      renderChrome(c);
      setStatus('Building…', 'live');
    }
  }
  function onDelta(cell, ev) {
    const convId = cell.conv?.convId || activeConvId();
    const c = conv(convId);
    const live = c.live.get(ev.tool_id);
    if (!live) return;
    live.raw += String(ev.piece || '');
    live.lastAt = Date.now();
    if (live.waiting) {   // content is flowing again after a quiet spell
      live.waiting = false;
      upsertCard(cell, ev.tool_id, { title: live.title || 'New artifact', building: true });
      if (convId === activeConvId() && c.shown?.live === ev.tool_id) setStatus('Building…', 'live');
    }
    const t = fieldPrefix(live.raw, 'title');
    if (t?.done && t.text !== live.title) {
      live.title = t.text;
      upsertCard(cell, ev.tool_id, { title: live.title, building: true });
      if (convId === activeConvId() && c.shown?.live === ev.tool_id) renderChrome(c);
    }
    if (convId !== activeConvId() || c.shown?.live !== ev.tool_id) return;
    const h = fieldPrefix(live.raw, 'html');
    if (h && h.text) post({ type: 'kx-partial', html: h.text, theme: theme() });
  }
  function onRender(cell, ev) {
    const convId = cell.conv?.convId || activeConvId();
    const c = conv(convId);
    if (editing && convId === activeConvId() && c.shown?.artifactId === ev.artifact_id) {
      // Don't yank the page out from under the person's edits.
      pendingRender = { cell, ev };
      setStatus('Kryex saved a newer version. Press Done to keep your edits, then it shows.', 'live');
      upsertCard(cell, ev.tool_id, { title: ev.title, artifactId: ev.artifact_id, version: ev.version });
      return;
    }
    const live = c.live.get(ev.tool_id);
    if (live) { live.artifactId = ev.artifact_id; live.failed = ''; live.waiting = false; }
    const prev = c.arts.get(ev.artifact_id);
    c.arts.set(ev.artifact_id, { id: ev.artifact_id, title: ev.title, version: ev.version, versions: Math.max(ev.version, prev?.versions || 0) });
    c.tools.set(ev.tool_id, { artifactId: ev.artifact_id, version: ev.version });
    upsertCard(cell, ev.tool_id, { title: ev.title, artifactId: ev.artifact_id, version: ev.version });
    if (convId !== activeConvId()) return;
    const watching = !c.shown || c.shown.live === ev.tool_id || c.shown.artifactId === ev.artifact_id || !window.__kryexPaneVisible?.('artifacts');
    if (watching) {
      openPane();
      c.shown = { artifactId: ev.artifact_id, version: ev.version };
      showHtml(String(ev.html || ''));
      setStatus('');
    }
    renderChrome(c);
  }

  // ── A build that never finishes ───────────────────────────────────────
  // "Building…" used to be cleared only by a successful render, so a failed tool, a stopped turn or a dropped stream
  // left it spinning forever with no explanation. Now: a failed tool result, or a turn that ends before the page was
  // saved, marks the build failed with the reason; and a build that receives nothing for a while says so.
  const QUIET_WARN_MS = 45000;
  function failBuild(c, convId, toolId, live, reason) {
    if (!live || live.artifactId || live.failed) return;
    live.failed = reason;
    live.waiting = false;
    if (live.cell) upsertCard(live.cell, toolId, { title: live.title || 'New artifact', failed: reason });
    if (convId === activeConvId() && c.shown?.live === toolId) setStatus(reason, 'error');
  }
  function firstLine(s) { const l = String(s || '').replace(/^Error:\s*/i, '').split(/\n/).find((x) => x.trim()) || ''; return l.length > 140 ? l.slice(0, 137) + '…' : l; }
  // stream.js calls this for every tool_result; only artifact builds still in flight are affected.
  function onToolResult(cell, ev) {
    const convId = cell.conv?.convId || activeConvId();
    const c = conv(convId);
    const live = c.live.get(ev.tool_id);
    if (!live || live.artifactId) return;
    const why = firstLine(ev.result).replace(/[.!?…]*$/, '');
    if (ev.is_error) failBuild(c, convId, ev.tool_id, live, `Couldn't build this artifact${why ? `: ${why}.` : '.'} Ask Kryex to try again.`);
  }
  // stream.js calls this when a turn ends (finished, stopped or failed).
  function onTurnEnd(cell, aborted) {
    const convId = cell?.conv?.convId || activeConvId();
    const c = conv(convId);
    for (const [toolId, live] of c.live) {
      if (live.cell !== cell || live.artifactId || live.failed) continue;
      failBuild(c, convId, toolId, live, aborted
        ? 'The build was stopped before the page was saved. Ask Kryex to build it again.'
        : 'The build ended before the page was saved — the model stopped writing it. Ask Kryex to try again.');
    }
  }
  setInterval(() => {
    const now = Date.now();
    for (const [convId, c] of convs) {
      for (const [toolId, live] of c.live) {
        if (live.artifactId || live.failed || live.waiting || now - live.lastAt < QUIET_WARN_MS) continue;
        live.waiting = true;
        if (live.cell) upsertCard(live.cell, toolId, { title: live.title || 'New artifact', building: true, waiting: true });
        if (convId === activeConvId() && c.shown?.live === toolId) {
          setStatus(`Still building — nothing new from the model for ${Math.round((now - live.lastAt) / 1000)} s. It may be slow; press Stop and ask again if it doesn't continue.`, 'warn');
        }
      }
    }
  }, 5000);

  // ── History replay ────────────────────────────────────────────────────
  function replayToolUse(cell, block) {
    const convId = cell.conv?.convId || activeConvId();
    const c = conv(convId);
    const inp = block.input || {};
    const ref = c.tools.get(block.id);
    const title = inp.title || (inp.artifact_id && c.arts.get(inp.artifact_id)?.title) || 'Artifact';
    upsertCard(cell, block.id, { title, artifactId: ref?.artifactId || inp.artifact_id, version: ref?.version });
    if (!c.loaded) {
      loadConv(convId).then(() => {
        const r = c.tools.get(block.id);
        if (r) upsertCard(cell, block.id, { title: c.arts.get(r.artifactId)?.title || title, artifactId: r.artifactId, version: r.version });
      });
    }
  }

  // ── "Ask Kryex to change this" (right-click inside the page, kit.js) ─
  // Goes to the main chat like anything the person types there: sent now
  // when Kryex is idle, queued behind the running turn otherwise.
  function askKryex(prompt, target, html) {
    prompt = prompt.trim();
    if (!prompt) return;
    const convId = activeConvId();
    const c = conv(convId);
    const a = c.shown?.artifactId ? c.arts.get(c.shown.artifactId) : null;
    const live = c.shown?.live ? c.live.get(c.shown.live) : null;
    const title = a?.title || live?.title || 'the artifact';
    const id = a?.id || live?.artifactId || '';
    const display = `${prompt}

— on ${target} in "${title}"`;
    const task = `Change artifact ${id ? id + ' ' : ''}"${title}". The user right-clicked this element: ${target}
` +
      `Its current HTML:
${html}

Request: ${prompt}

` +
      `Use edit_artifact for this (read_artifact first if needed); change only what the request asks.`;
    const sent = window.__kryexSendChat?.(task, display);
    setStatus(sent === 'queued' ? 'Queued in chat. Kryex does it after the current step.' : sent ? 'Sent to Kryex in the chat' : 'Could not send right now', sent ? 'ok' : 'error');
    setTimeout(() => { if (statusEl.dataset.kind === 'ok') setStatus(''); }, 3500);
  }

  // ── Share & Export (Kryex Server applies the organization's sharing policy) ────
  // Share: who can open the link (only people invited / anyone in the organization / anyone with the link), the
  // people invited, link expiry, "Show in Artifacts list", copy, reset (new link, old one stops) and stop sharing.
  // Export: HTML (standalone page), Markdown, PDF — saved where the person picks (app/src/artifact-export.js).
  // Export works signed out; sharing needs a Kryex account.
  const shareEl = $('#art-share', pane);
  const shareBtn = pane.querySelector('[data-art="share"]');
  const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const fmtDay = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); };
  const expiryLabel = (d) => (Number(d) === 0 ? 'Never' : Number(d) === 1 ? 'In 1 day' : `In ${d} days`);
  let shareState = null;
  // {artifact, version, tab, policy, share, access, emails[], invite, expiry, listed, busy, saving, error, copied,
  //  confirmReset, exporting}
  function closeShare() { shareEl.hidden = true; shareState = null; shareBtn.classList.remove('active'); }
  function flashStatus(text) { setStatus(text, 'ok'); setTimeout(() => { if (statusEl.dataset.kind === 'ok') setStatus(''); }, 3000); }
  function fromShare(st, sh) {
    st.share = sh || null;
    if (sh) {
      st.access = sh.access === 'private' ? 'people' : sh.access;
      st.emails = (sh.emails || []).slice();
      st.listed = !!sh.listed;
      st.expiry = 'keep';
    }
  }
  async function openShare(tab) {
    const convId = activeConvId();
    const c = conv(convId);
    const a = c.shown?.artifactId ? c.arts.get(c.shown.artifactId) : null;
    if (!a) return;
    if (editing) frame.contentWindow?.postMessage({ type: 'kx-edit-cmd', cmd: 'done' }, '*');
    shareState = { artifact: a, version: c.shown.version, tab: tab || 'share', policy: null, share: null, access: 'people',
      emails: [], invite: '', expiry: 0, listed: false, busy: true, saving: false, error: '', copied: false, confirmReset: false, exporting: '' };
    shareEl.hidden = false; shareBtn.classList.add('active');
    renderShare();
    const st = shareState;
    try {
      const [pol, cur] = await Promise.all([
        rpc('/code/artifact/share', { conv_id: convId, artifact_id: a.id, op: 'policy' }),
        rpc('/code/artifact/share', { conv_id: convId, artifact_id: a.id, op: 'get' }),
      ]);
      if (shareState !== st) return;
      st.policy = pol;
      const days = pol.expiry_days || [0];
      st.expiry = days.includes(0) ? 0 : days[days.length - 1];
      st.access = (pol.levels || []).includes('org') ? 'org' : 'people';
      fromShare(st, cur.share);
    } catch (e) {
      if (shareState === st) st.error = /401|signed in|sign in/i.test(e.message) ? 'Sign in to Kryex to share artifacts. Export works without signing in.' : e.message;
    }
    if (shareState === st) { st.busy = false; renderShare(); }
  }

  function renderShareTab(st) {
    const pol = st.policy;
    if (st.busy) return '<div class="art-share-busy">Loading…</div>';
    if (!pol) return '';
    const levels = pol.levels || [];
    if (!levels.some((l) => l !== 'private')) return '<div class="art-share-note">Your organization has turned sharing off. You can still export a copy.</div>';
    const sh = st.share;
    const opts = [
      levels.includes('people') && ['people', 'i-lock', 'Only people invited', 'You and the people you invite. They sign in to open it.'],
      levels.includes('org') && ['org', 'i-users', `Anyone at ${pol.org_name || 'your organization'}`, 'Anyone signed in to your organization.'],
      levels.includes('public') && ['public', 'i-globe', 'Anyone with the link', 'View only, not edit. No sign-in needed.'],
    ].filter(Boolean);
    const allowedText = ['your own domain', ...((pol.allowed_domains) || []).map((d) => '@' + d)].join(', ');
    const me = pol.email || 'You';
    const initial = (e) => esc((e || '?').trim()[0]?.toUpperCase() || '?');
    const people = st.access === 'people' ? `
      <div class="art-share-sec">
        <div class="art-share-invite">
          <input id="art-share-invite" type="email" placeholder="Add people by email" value="${esc(st.invite)}" autocomplete="off" spellcheck="false" aria-label="Invite people by email">
          <button class="btn btn-sm" data-share="invite">Invite</button>
        </div>
        ${pol.allow_external_emails ? '' : `<small class="art-share-hint">Only ${esc(allowedText)} addresses.</small>`}
        <div class="art-share-label">People with access</div>
        <ul class="art-share-people">
          <li><span class="art-share-av">${initial(me)}</span><span class="art-share-who">${esc(me)} <em>(you)</em></span><span class="art-share-role">Owner</span></li>
          ${st.emails.map((e) => `<li><span class="art-share-av">${initial(e)}</span><span class="art-share-who">${esc(e)}</span>
            <button class="btn btn-icon btn-sm" data-share="remove" data-email="${esc(e)}" title="Remove ${esc(e)}" aria-label="Remove ${esc(e)}"><svg class="ico ico-sm"><use href="#i-x"/></svg></button></li>`).join('')}
        </ul>
      </div>` : '';
    const days = pol.expiry_days || [0];
    const keepOpt = sh ? `<option value="keep" ${st.expiry === 'keep' ? 'selected' : ''}>${sh.expires_at ? `Keep · ${sh.expired ? 'expired' : 'expires'} ${esc(fmtDay(sh.expires_at))}` : 'Keep · never'}</option>` : '';
    const expiry = `
      <label class="art-share-row"><span><b>Link expires</b>${pol.max_link_days ? `<small>Your organization caps links at ${pol.max_link_days} days.</small>` : ''}</span>
        <select id="art-share-expiry" aria-label="Link expires">${keepOpt}${days.map((d) => `<option value="${d}" ${String(st.expiry) === String(d) ? 'selected' : ''}>${expiryLabel(d)}</option>`).join('')}</select></label>`;
    const listed = st.access !== 'people' ? `
      <label class="art-share-row art-share-toggle"><span><b>Show in Artifacts list</b><small>People who can open it find it at kryexlabs.com/artifacts.</small></span>
        <input type="checkbox" id="art-share-listed" role="switch" ${st.listed ? 'checked' : ''}></label>` : '';
    const link = sh ? `
      <div class="art-share-link"><input readonly value="${esc(sh.url)}" aria-label="Share link"><button class="btn btn-sm" data-share="copy">${st.copied ? 'Copied' : 'Copy'}</button></div>
      ${sh.expired ? '<div class="art-share-warn">This link has expired. Pick a new expiry and save to turn it back on.</div>' : ''}
      ${sh.version !== st.version ? `<div class="art-share-note">The link shows v${sh.version}. Save to share v${st.version}.</div>` : ''}
      ${st.confirmReset ? `<div class="art-share-confirm"><span>Make a new link? The current link stops working for everyone.</span>
          <button class="btn btn-sm btn-ghost" data-share="reset-cancel">Cancel</button><button class="btn btn-sm btn-danger" data-share="reset-yes">Reset link</button></div>` : ''}` : '';
    return `
      <div class="art-share-levels" role="radiogroup" aria-label="Who can open the link">
        ${opts.map(([v, ico, label, sub]) => `<label class="art-share-level ${st.access === v ? 'on' : ''}">
            <input type="radio" name="art-share-level" value="${v}" ${st.access === v ? 'checked' : ''}>
            <span class="art-share-ico"><svg class="ico ico-sm"><use href="#${ico}"/></svg></span>
            <span><b>${esc(label)}</b><small>${esc(sub)}</small></span></label>`).join('')}
      </div>
      ${levels.includes('public') ? '' : '<div class="art-share-note">Your organization doesn&#39;t allow public links.</div>'}
      ${people}
      <div class="art-share-sec">${expiry}${listed}</div>
      ${link}
      <div class="art-share-actions">
        <span class="art-share-minor">${sh ? `<button class="btn btn-sm btn-ghost" data-share="reset" ${st.saving ? 'disabled' : ''}>Reset link</button>
          <button class="btn btn-sm btn-ghost art-share-stop" data-share="stop" ${st.saving ? 'disabled' : ''}>Stop sharing</button>` : ''}</span>
        <button class="btn btn-sm btn-primary" data-share="save" ${st.saving ? 'disabled' : ''}>${st.saving ? 'Saving…' : sh ? `Save and copy link · v${st.version}` : 'Share and copy link'}</button>
      </div>`;
  }

  function renderExportTab(st) {
    const rows = [
      ['html', 'i-globe', 'HTML', 'Standalone web page. Opens in any browser, even offline.'],
      ['md', 'i-file', 'Markdown (.md)', 'The text, headings, tables and lists.'],
      ['pdf', 'i-download', 'PDF', 'A document ready to print or send.'],
    ];
    return `
      <div class="art-export-list">
        ${rows.map(([f, ico, label, sub]) => `<button class="art-export-row" data-export="${f}" ${st.exporting ? 'disabled' : ''}>
            <span class="art-share-ico"><svg class="ico ico-sm"><use href="#${ico}"/></svg></span>
            <span><b>${label}</b><small>${sub}</small></span>
            <span class="art-export-go">${st.exporting === f ? 'Saving…' : 'Export'}</span></button>`).join('')}
      </div>
      <div class="art-share-note">Exports v${st.version} of “${esc(st.artifact.title)}”. Exported copies can't load anything from the internet.</div>`;
  }

  function renderShare() {
    const st = shareState;
    if (!st) return;
    // Keep focus and caret in the invite field across re-renders.
    const focusInvite = document.activeElement?.id === 'art-share-invite';
    shareEl.innerHTML = `
      <div class="art-share-head">
        <div class="art-share-tabs" role="tablist">
          <button role="tab" class="art-share-tab ${st.tab === 'share' ? 'on' : ''}" aria-selected="${st.tab === 'share'}" data-tab="share">Share</button>
          <button role="tab" class="art-share-tab ${st.tab === 'export' ? 'on' : ''}" aria-selected="${st.tab === 'export'}" data-tab="export">Export</button>
        </div>
        <button class="btn btn-icon btn-sm" data-share="close" title="Close" aria-label="Close"><svg class="ico ico-sm"><use href="#i-x"/></svg></button>
      </div>
      <div class="art-share-title" title="${esc(st.artifact.title)}">${esc(st.artifact.title)}</div>
      ${st.tab === 'share' ? renderShareTab(st) : renderExportTab(st)}
      ${st.error ? `<div class="art-share-err" role="alert">${esc(st.error)}</div>` : ''}`;
    if (focusInvite) { const i = shareEl.querySelector('#art-share-invite'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
  }

  function addInvites(st) {
    const parts = String(st.invite || '').split(/[\s,;]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
    if (!parts.length) return true;
    const bad = parts.find((e) => !EMAIL_RE.test(e));
    if (bad) { st.error = `'${bad}' isn't an email address.`; return false; }
    for (const e of parts) if (!st.emails.includes(e) && e !== String(st.policy?.email || '').toLowerCase()) st.emails.push(e);
    if (st.emails.length > 50) { st.emails = st.emails.slice(0, 50); st.error = 'Share with at most 50 people at once.'; }
    st.invite = '';
    return true;
  }

  async function copyLink(st, url) {
    try { await navigator.clipboard.writeText(url); st.copied = true; } catch (_) { st.copied = false; }
    renderShare();
    setTimeout(() => { if (shareState === st && st.copied) { st.copied = false; renderShare(); } }, 1500);
  }

  async function doExport(st, fmt) {
    const convId = activeConvId();
    st.exporting = fmt; st.error = ''; renderShare();
    try {
      const html = (await rpc('/code/artifact/read', { conv_id: convId, artifact_id: st.artifact.id, version: st.version })).html || '';
      const markdown = fmt === 'md' ? window.__kxArtifactExport?.htmlToMarkdown(html, st.artifact.title) || '' : '';
      const api = window.kryex?.artifact?.export;
      if (!api) throw new Error('Export needs the Kryex Code app.');
      const res = await api({ format: fmt, title: st.artifact.title, html, markdown });
      if (res?.ok) flashStatus(`Saved ${String(res.path || '').split(/[\\/]/).pop()}`);
      else if (res?.reason && res.reason !== 'canceled') st.error = res.reason;
    } catch (err) { st.error = err.message; }
    if (shareState === st) { st.exporting = ''; renderShare(); }
  }

  shareEl.addEventListener('change', (e) => {
    const st = shareState;
    if (!st) return;
    if (e.target.name === 'art-share-level') { st.access = e.target.value; st.error = ''; renderShare(); }
    else if (e.target.id === 'art-share-expiry') st.expiry = e.target.value === 'keep' ? 'keep' : Number(e.target.value);
    else if (e.target.id === 'art-share-listed') st.listed = !!e.target.checked;
  });
  shareEl.addEventListener('input', (e) => { if (e.target.id === 'art-share-invite' && shareState) shareState.invite = e.target.value; });
  shareEl.addEventListener('keydown', (e) => {
    if (e.target.id === 'art-share-invite' && e.key === 'Enter' && shareState) {
      e.preventDefault();
      shareState.error = '';
      addInvites(shareState);
      renderShare();
    }
  });
  shareEl.addEventListener('click', async (e) => {
    const st = shareState;
    if (!st) return;
    const tab = e.target.closest('[data-tab]');
    if (tab) { st.tab = tab.dataset.tab; st.error = st.tab === 'export' ? '' : st.error; renderShare(); return; }
    const ex = e.target.closest('[data-export]');
    if (ex) { if (!st.exporting) doExport(st, ex.dataset.export); return; }
    const b = e.target.closest('[data-share]');
    if (!b) return;
    const convId = activeConvId();
    const act = b.dataset.share;
    if (act === 'close') { closeShare(); return; }
    if (act === 'invite') { st.error = ''; addInvites(st); renderShare(); return; }
    if (act === 'remove') { st.emails = st.emails.filter((x) => x !== b.dataset.email); renderShare(); return; }
    if (act === 'copy') { await copyLink(st, st.share.url); return; }
    if (act === 'reset') { st.confirmReset = true; renderShare(); return; }
    if (act === 'reset-cancel') { st.confirmReset = false; renderShare(); return; }
    if (act === 'reset-yes') {
      st.saving = true; st.confirmReset = false; st.error = ''; renderShare();
      try {
        const res = await rpc('/code/artifact/share', { conv_id: convId, artifact_id: st.artifact.id, op: 'reset' });
        fromShare(st, res.share);
        flashStatus('New link made. The old one no longer works.');
        st.saving = false;
        await copyLink(st, res.share.url);
      } catch (err) { st.error = err.message; st.saving = false; renderShare(); }
      return;
    }
    if (act === 'stop') {
      st.saving = true; renderShare();
      try {
        await rpc('/code/artifact/share', { conv_id: convId, artifact_id: st.artifact.id, op: 'unshare' });
        st.share = null; st.error = '';
        flashStatus('Link turned off');
      } catch (err) { st.error = err.message; }
      st.saving = false; renderShare();
      return;
    }
    if (act === 'save') {
      st.error = '';
      if (!addInvites(st)) { renderShare(); return; }
      st.saving = true; renderShare();
      try {
        const res = await rpc('/code/artifact/share', { conv_id: convId, artifact_id: st.artifact.id, op: 'share',
          version: st.version, access: st.access, emails: st.access === 'people' ? st.emails : [],
          expires_days: st.expiry === 'keep' ? null : st.expiry, listed: st.access === 'people' ? false : st.listed });
        fromShare(st, res.share);
        st.saving = false;
        flashStatus(res.share.access === 'private' ? 'Saved. Only you can open it until you invite someone.' : 'Link saved and copied');
        await copyLink(st, res.share.url);
      } catch (err) { st.error = err.message; st.saving = false; renderShare(); }
    }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !shareEl.hidden) closeShare(); });

  // ── Wiring ────────────────────────────────────────────────────────────
  picker.addEventListener('change', () => showVersion(activeConvId(), picker.value));
  pane.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-art]');
    if (!b) return;
    const c = conv(activeConvId());
    const act = b.dataset.art;
    if (act === 'prev' || act === 'next') {
      if (!c.shown?.artifactId) return;
      showVersion(activeConvId(), c.shown.artifactId, c.shown.version + (act === 'next' ? 1 : -1));
    } else if (act === 'share') {
      if (!shareEl.hidden) closeShare(); else openShare();
    } else if (act === 'edit') {
      if (!c.shown?.artifactId) return;
      if (editing) { frame.contentWindow?.postMessage({ type: 'kx-edit-cmd', cmd: 'done' }, '*'); return; }
      setEditing(true);
      frame.contentWindow?.postMessage({ type: 'kx-edit', on: true }, '*');
      setStatus('Editing: Text, Move or Draw from the bar at the bottom', 'live');
    } else if (act === 'copy') {
      try {
        let html = '';
        if (c.shown?.artifactId) html = (await rpc('/code/artifact/read', { conv_id: activeConvId(), artifact_id: c.shown.artifactId, version: c.shown.version })).html;
        else if (c.shown?.live) html = fieldPrefix(c.live.get(c.shown.live)?.raw || '', 'html')?.text || '';
        await navigator.clipboard.writeText(html);
        setStatus('HTML copied', 'ok'); setTimeout(() => { if (statusEl.dataset.kind === 'ok') setStatus(''); }, 1600);   // never wipe a newer warning
      } catch (err) { setStatus(`Couldn't copy: ${err.message}`, 'error'); }
    }
  });

  window.addEventListener('kryex:conv-activated', (e) => {
    const convId = e.detail?.convId;
    if (!convId) return;
    const c = conv(convId);
    cancelEditing();
    setStatus('');
    if (c.shown?.artifactId) showVersion(convId, c.shown.artifactId, c.shown.version);
    else { frame.hidden = true; empty.hidden = false; c.shown = null; loadConv(convId, { showLatest: window.__kryexPaneVisible?.('artifacts') }); }
  });
  window.addEventListener('kryex:pane-toggled', (e) => {
    if (e.detail?.pane !== 'artifacts' || !e.detail.visible) return;
    const convId = activeConvId();
    const c = conv(convId);
    if (!c.shown) loadConv(convId, { showLatest: true });
  });

  window.__kryexArtifacts = {
    onStart, onDelta, onRender, onToolResult, onTurnEnd, replayToolUse,
    __debugLive: (convId, toolId) => conv(convId).live.get(toolId),   // tests: simulate a quiet stream
    onCommentsApplied() {},
  };
})();
