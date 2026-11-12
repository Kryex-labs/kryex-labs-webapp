/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Governed Data Connections (Settings → Connections).

   Same look as Settings → Connectors (shared cx-* styles), two views:

     • LIST    — "Yours" (connections you can use, at READ/WRITE/ADMIN) and
                 "Available" (exist in your organization, you can request
                 them), grouped as Databases / Data platforms / MCP servers /
                 Web tools, as cards with each product's real logo
                 (js/conn-logos.js), your level, and search.
     • DETAIL  — the connection's page: what it is, your access, every tool
                 it exposes (marked when it's outside your access or asks your
                 admin first), and a role-based access request (READ / WRITE /
                 ADMIN) with a business justification the approving admin sees.
                 Least-privilege by design — only levels above your current
                 one are requestable.

   Enforcement never lives here. Every real tool call is authorized
   server-side on /v1/tools/call (kryex_mcp.py); this panel shows state and
   forwards a request. De-dup: one pending request per connection — the
   server enforces it, and the UI reflects it ("Requested"), so neither the
   user nor the agent can spam a request already in flight.

   Real-time: re-fetch on open + a soft poll while visible, so an admin
   granting / upgrading / revoking lands here within a couple seconds.

   Dual mode (mirrors models.js): HOST → real /mcp/* via window.__rpc;
   PROTOTYPE → a simulated manifest with the same shape (incl. pending).
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const HAS_HOST = typeof window.kryex !== 'undefined';
  const $  = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const RANK  = { none: 0, read: 1, write: 2, admin: 3 };
  const LABEL = { none: 'NO ACCESS', read: 'READ', write: 'WRITE', admin: 'ADMIN' };
  const CLS   = { read: 'cap-read', write: 'cap-write', admin: 'cap-admin' };
  const norm  = (c) => String(c || 'none').toLowerCase();
  const isBrowser = (c) => c?.type === 'browser_mcp';

  /* Same read/write/admin/none grant values as a database underneath (the
     server doesn't distinguish them — see kryex_mcp.py), but READ/WRITE/
     ADMIN reads as nonsense for a browser: nobody thinks of clicking a
     button as "write". Browser connections get their own label + role copy;
     everything else (RANK, CLS, request flow) is identical. */
  const BROWSER_LABEL = { none: 'NO ACCESS', read: 'OBSERVE', write: 'INTERACT', admin: 'FULL CONTROL' };
  const labelFor = (cap, conn) => (isBrowser(conn) ? BROWSER_LABEL : LABEL)[cap] || 'NO ACCESS';

  /* Role model — the language the request page teaches. Least-privilege
     framed so a user picks the SMALLEST level that does the job. */
  const ROLES = {
    read: {
      icon: 'i-eye', title: 'Read', tag: 'Least privilege',
      line: 'Query and inspect data — no changes.',
      caps: ['Run read-only (SELECT) queries', 'Inspect tables, columns & schema', 'Cannot modify any data'],
    },
    write: {
      icon: 'i-pencil', title: 'Write', tag: 'Elevated',
      line: 'Read, plus insert, update and delete rows.',
      caps: ['Everything in Read', 'Insert / update / delete rows', 'No schema or permission changes'],
    },
    admin: {
      icon: 'i-shield', title: 'Admin', tag: 'Full control',
      line: 'Complete control, including schema.',
      caps: ['Everything in Write', 'Create / alter / drop tables', 'Manage indexes & migrations'],
    },
  };
  const BROWSER_ROLES = {
    read: {
      icon: 'i-eye', title: 'Observe', tag: 'Least privilege',
      line: 'Navigate and read pages — no interaction.',
      caps: ['Open URLs and read page content', 'Screenshots, console & network logs', 'Cannot click, type, or submit anything'],
    },
    write: {
      icon: 'i-pencil', title: 'Interact', tag: 'Elevated',
      line: 'Observe, plus click, type, and manage tabs.',
      caps: ['Everything in Observe', 'Click, type, open/close/switch tabs', 'Still bound by the org’s domain policy'],
    },
    admin: {
      icon: 'i-shield', title: 'Full control', tag: 'Full control',
      line: 'Reserved for future high-risk actions.',
      caps: ['Everything in Interact', 'Reserved — not yet used by any action'],
    },
  };
  /* MCP servers: levels are about which of the server's tools you can use
     (each tool is graded read / write / admin by your admin), not rows and
     schemas. */
  const MCP_ROLES = {
    read: {
      icon: 'i-eye', title: 'Read', tag: 'Least privilege',
      line: 'Use the tools that only look things up.',
      caps: ['Tools graded “reads” (search, get, list…)', 'Nothing that changes data', 'Admin rules on tools still apply'],
    },
    write: {
      icon: 'i-pencil', title: 'Write', tag: 'Elevated',
      line: 'Read, plus tools that create or change things.',
      caps: ['Everything in Read', 'Tools that create, update or comment', 'No delete / high-impact tools'],
    },
    admin: {
      icon: 'i-shield', title: 'Admin', tag: 'Full control',
      line: 'Every tool, including deletes and high-impact ones.',
      caps: ['Everything in Write', 'Delete and other high-impact tools', 'Still asks first where your admin set it'],
    },
  };
  const rolesFor = (conn) => (isBrowser(conn) ? BROWSER_ROLES : conn?.type === 'generic_mcp' ? MCP_ROLES : ROLES);

  /* Real vendor logo (postgres/mysql/mariadb/cockroachdb/supabase/oracle) on
     a tinted disc — same "Mark" pattern as kryex-admin's Connections page,
     ported via brand-logos.js. Falls back to the generic database/globe
     glyph for types with no vendor mark (mssql, tidb) or that aren't a
     vendor at all (browser_mcp governs our own browser tool). Muted (dim,
     no tint) for a connection you don't have access to yet — the tint is
     an "in your toolbox" signal, not just a type label. */
  function markHtml(conn, size = 34) {
    const type = conn?.type;
    const browser = isBrowser(conn);
    const granted = capOf(conn) !== 'none';
    const color = browser ? null : window.BrandLogos?.colorFor(type);
    const inner = browser
      ? `<svg class="ico" style="width:${Math.round(size * 0.5)}px;height:${Math.round(size * 0.5)}px"><use href="#i-globe"/></svg>`
      : (window.BrandLogos?.hasLogo(type) ? window.BrandLogos.svg(type, Math.round(size * 0.56))
        : `<svg class="ico" style="width:${Math.round(size * 0.5)}px;height:${Math.round(size * 0.5)}px"><use href="#i-database"/></svg>`);
    const tint = granted && color ? `background:${color}1c;border-color:${color}40` : '';
    return `<span class="conn-mark ${granted ? '' : 'muted'}" style="width:${size}px;height:${size}px;${tint}">${inner}</span>`;
  }

  /* Simulated manifest — identical shape to deployed /v1/manifest. */
  const SIM = {
    version: 12,
    granted: [
      { connection: 'agent-playground-db', type: 'postgres', capability: 'read', approve_first: false,
        description: 'Sandbox Supabase project for testing the Kryex agent MCP integration.',
        tools: [{ name: 'query' }] },
      { connection: 'analytics-warehouse', type: 'postgres', capability: 'write', approve_first: true,
        description: 'Product analytics warehouse. Read/write, but writes are held for admin approval.',
        tools: [{ name: 'query' }, { name: 'list_tables' }] },
      { connection: 'ops-metastore', type: 'mysql', capability: 'admin', approve_first: false,
        description: 'Operational metadata store — full administrative access.',
        tools: [{ name: 'query' }] },
      { connection: 'github mcp', type: 'generic_mcp', capability: 'read', approve_first: false,
        description: "GitHub's official MCP server.",
        tools: [{ name: 'get_file_contents', op_class: 'read', capability: 'read' }, { name: 'search_code', op_class: 'read', capability: 'read' },
                { name: 'list_pull_requests', op_class: 'read', capability: 'read' }, { name: 'create_pull_request', op_class: 'write', capability: 'none' },
                { name: 'create_or_update_file', op_class: 'write', capability: 'read', requires_approval: true }, { name: 'delete_file', op_class: 'admin', capability: 'none' }] },
      { connection: 'deepwiki mcp', type: 'generic_mcp', capability: 'read', approve_first: false,
        description: 'Ask questions about any public GitHub repository.',
        tools: [{ name: 'ask_question', op_class: 'read', capability: 'read' }, { name: 'read_wiki_contents', op_class: 'read', capability: 'read' }, { name: 'read_wiki_structure', op_class: 'read', capability: 'read' }] },
      { connection: 'web-access-test', type: 'browser_mcp', capability: 'write', approve_first: false,
        description: 'Org-wide browser access — allowlisted domains only.',
        tools: [{ name: 'navigate' }, { name: 'read_page' }, { name: 'click' }, { name: 'type' },
                { name: 'get_console' }, { name: 'network_requests' }, { name: 'screenshot' },
                { name: 'new_tab' }, { name: 'switch_tab' }, { name: 'list_tabs' }, { name: 'close_tab' }] },
    ],
    no_access: [
      { connection: 'orders-db', type: 'postgres', description: 'Production orders database — customer and fulfillment records.',
        tools: [{ name: 'query' }] },
      { connection: 'wizard-test-db', type: 'postgres', description: 'Wizard end-to-end verification database.',
        tools: [{ name: 'query' }], pending_request: { capability: 'read', approval_id: 4021 } },
    ],
  };

  /* ── Data layer ──────────────────────────────────────────────────────── */
  async function apiManifest() {
    if (HAS_HOST) { const { body } = await window.__rpc('POST', '/mcp/manifest', {}); return body; }
    return new Promise(r => setTimeout(() => r(structuredClone(SIM)), 150));
  }
  async function apiRequestAccess(connection, capability, reason) {
    if (HAS_HOST) {
      const { body } = await window.__rpc('POST', '/mcp/request-access', { connection, capability, reason });
      return body;
    }
    await new Promise(r => setTimeout(r, 260));
    const hit = [...SIM.granted, ...SIM.no_access].find(x => x.connection === connection);
    if (hit) hit.pending_request = { capability, approval_id: Math.floor(Math.random() * 9000 + 1000) };
    return { ok: true, status: 'pending', capability, approval_id: hit?.pending_request?.approval_id };
  }

  /* ── State ───────────────────────────────────────────────────────────── */
  let data = null;
  let pollTimer = null;
  let view = { mode: 'list', tab: 'yours', q: '' };   // {mode:'list'|'detail', connection?, tab, q}

  /* Logos (incl. ~110 official MCP service marks) load only when Connections
     opens, so the app's startup never pays for them. */
  let logosState = 'idle';                // idle | loading | ready
  function ensureLogos() {
    if (logosState !== 'idle') return;
    logosState = 'loading';
    const add = (src) => new Promise((res) => {
      const el = document.createElement('script'); el.src = src; el.onload = res; el.onerror = res; document.head.appendChild(el);
    });
    add('js/mcp-brands.js?v=1').then(() => add('js/conn-logos.js?v=1')).then(() => { logosState = 'ready'; render(); });
  }
  const logo = (conn, size) => window.KxConnLogo ? window.KxConnLogo.html(conn, size) : markHtml(conn, size);
  const typeLabel = (conn) => window.KxConnLogo ? window.KxConnLogo.typeLabel(conn) : String(conn?.type || 'connection');
  const KIND_OF = (t) => t === 'generic_mcp' ? 'mcp' : (t === 'browser_mcp' || t === 'web_research') ? 'web'
    : ['databricks', 'datadog', 'snowflake', 'bigquery', 'redshift'].includes(t) ? 'platform' : 'db';
  const GROUPS = [['db', 'Databases'], ['platform', 'Data platforms'], ['mcp', 'MCP servers'], ['web', 'Web tools']];
  const localPending = new Map();       // connection -> capability (session-local)
  const sectionOpen = () => window.__kryexCurrentSettingsSection?.() === 'connections';
  const content = () => $('#settings-content');

  const allConns = () => [...(data?.granted || []), ...(data?.no_access || [])];
  const findConn = (name) => allConns().find(c => c.connection === name);
  const isGranted = (c) => (data?.granted || []).some(x => x.connection === c.connection);
  const capOf = (c) => isGranted(c) ? norm(c.capability) : 'none';
  const pendingFor = (c) =>
    c?.pending_request ? norm(c.pending_request.capability)
    : (localPending.has(c?.connection) ? localPending.get(c.connection) : null);

  async function load(silent) {
    try {
      const next = await apiManifest();
      const changed = JSON.stringify(next) !== JSON.stringify(data);
      data = next;
      for (const name of [...localPending.keys()]) {
        const m = findConn(name);
        if (m && m.pending_request) localPending.delete(name);
      }
      if (changed || !silent) render();
    } catch (e) {
      if (!silent) renderError(e?.message || 'Could not load connections.');
    }
  }
  function startPoll() {
    if (pollTimer) return;
    pollTimer = setInterval(() => { if (!sectionOpen()) { stopPoll(); return; } load(true); }, 3000);
  }
  function stopPoll() { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } }

  /* ── Render router ───────────────────────────────────────────────────── */
  function render() {
    if (!sectionOpen()) return;
    const c = content(); if (!c || !data) return;
    if (view.mode === 'detail' && findConn(view.connection)) renderDetail(c, findConn(view.connection));
    else { view = { ...view, mode: 'list' }; renderList(c); }
  }

  const capBadge = (cap, conn) => `<span class="badge conn-cap ${CLS[cap] || ''}">${labelFor(cap, conn)}</span>`;

  /* ── LIST ────────────────────────────────────────────────────────────── */
  const icon = (id, cls = 'ico ico-sm') => `<svg class="${cls}"><use href="#${id}"/></svg>`;

  function levelChip(c) {
    const cap = capOf(c);
    const pend = pendingFor(c);
    if (pend && cap === 'none') return `<span class="cx-chip cx-chip-wait">${icon('i-clock')}Requested</span>`;
    if (cap === 'none') return `<span class="cx-add" aria-hidden="true" title="Request access">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></span>`;
    return `<span class="cx-chip kx-lvl kx-lvl-${cap}">${esc(labelFor(cap, c))}</span>${pend ? `<span class="cx-chip cx-chip-wait kx-lvl-up" title="You asked for ${esc(labelFor(pend, c))}">${icon('i-clock')}${esc(labelFor(pend, c))} asked</span>` : ''}`;
  }

  function cardHtml(c) {
    const tools = (c.tools || []).length;
    const meta = [typeLabel(c), tools ? `${tools} tool${tools === 1 ? '' : 's'}` : '', c.approve_first ? 'changes ask first' : '']
      .filter(Boolean).join(' · ');
    return `
      <div class="cx-card conn-row" role="button" tabindex="0" data-conn="${esc(c.connection)}" aria-label="${esc(c.connection)} details">
        ${logo(c, 40)}
        <div class="cx-card-main">
          <div class="cx-card-name conn-name">${esc(c.connection)}</div>
          <div class="cx-card-tag">${esc(c.description || '')}</div>
          <div class="cx-card-by">${esc(meta)}</div>
        </div>
        <div class="cx-card-act kx-card-act">${levelChip(c)}</div>
      </div>`;
  }

  function renderList(c) {
    ensureLogos();
    const yours = data.granted || [];
    const avail = data.no_access || [];
    const q = (view.q || '').trim().toLowerCase();
    let list = view.tab === 'available' ? avail : yours;
    if (q) list = list.filter(x => [x.connection, x.description, x.type, typeLabel(x)].some(v => String(v || '').toLowerCase().includes(q)));
    const sections = GROUPS.map(([k, label]) => [label, list.filter(x => KIND_OF(x.type) === k)]).filter(([, items]) => items.length);

    let body;
    if (sections.length) {
      body = sections.map(([label, items]) => `
        <div class="cx-section-label">${label}<span class="cx-count">${items.length}</span></div>
        <div class="cx-grid">${items.map(cardHtml).join('')}</div>`).join('');
    } else if (q) {
      body = `<div class="conn-empty cx-message">${icon('i-search', 'conn-empty-ico')}
        <div class="conn-empty-title">No matches</div><div class="conn-empty-sub">Nothing matches “${esc(view.q)}”.</div></div>`;
    } else if (view.tab === 'yours' && data.degraded && !avail.length) {
      body = `<div class="conn-empty cx-message">${icon('i-alert', 'conn-empty-ico')}
        <div class="conn-empty-title">Couldn't confirm your connections</div>
        <div class="conn-empty-sub">We're having trouble reaching Kryex Cloud right now, so this may not reflect your real access — not necessarily that you have none. Retrying automatically.</div>
        <button class="btn btn-outline btn-sm" id="conn-degraded-retry" style="margin-top:10px">Retry now</button></div>`;
    } else if (view.tab === 'yours') {
      body = `<div class="conn-empty cx-message">${icon('i-database', 'conn-empty-ico')}
        <div class="conn-empty-title">No connections yet</div>
        <div class="conn-empty-sub">When your admin grants you a database, MCP server or web access it appears here, ready for the agent to use within your access level.</div>
        ${avail.length ? `<button class="btn btn-outline btn-sm" data-tab="available" style="margin-top:10px">See what you can request</button>` : ''}</div>`;
    } else {
      body = `<div class="conn-empty cx-message">${icon('i-check', 'conn-empty-ico')}
        <div class="conn-empty-title">Nothing else to request</div>
        <div class="conn-empty-sub">You already have every connection your organization set up. New ones appear here when your admin adds them.</div></div>`;
    }

    c.innerHTML = `
      <div class="cx-head"><h2>Connections</h2>
        <div class="cx-head-right">
          <div class="cx-seg" role="tablist" aria-label="Connection list">
            <button role="tab" aria-selected="${view.tab === 'yours'}" class="${view.tab === 'yours' ? 'on' : ''}" data-tab="yours">Yours${yours.length ? `<span class="cx-seg-n">${yours.length}</span>` : ''}</button>
            <button role="tab" aria-selected="${view.tab === 'available'}" class="${view.tab === 'available' ? 'on' : ''}" data-tab="available">Available${avail.length ? `<span class="cx-seg-n kx-seg-n-muted">${avail.length}</span>` : ''}</button>
          </div>
          <label class="cx-search">${icon('i-search')}<input id="conn-q" placeholder="Search" value="${esc(view.q || '')}" aria-label="Search connections"></label>
        </div>
      </div>
      <div class="cx-sub">Databases, MCP servers and web access your admin set up. Access is role-based and checked on every call — Kryex Code only uses what you're allowed to.${data.version != null ? ` <span class="kx-synced">Synced · v${esc(data.version)}</span>` : ''}</div>
      ${body}
      <div class="cx-trust kx-conn-trust">${icon('i-shield')}<div>Every call is authorized against your live access and recorded in your organization's audit log. A call beyond your access is refused with a reason — never run silently.</div></div>`;

    c.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { view = { ...view, tab: b.dataset.tab }; render(); }));
    const qi = $('#conn-q', c);
    qi?.addEventListener('input', () => {
      view = { ...view, q: qi.value };
      const pos = qi.selectionStart;
      render();
      const again = $('#conn-q', content());
      again?.focus(); again?.setSelectionRange(pos, pos);
    });
    $$('[data-conn]', c).forEach(card => {
      const open = () => { view = { ...view, mode: 'detail', connection: card.dataset.conn }; render(); content().scrollTop = 0; };
      card.addEventListener('click', open);
      card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    });
    $('#conn-degraded-retry', c)?.addEventListener('click', () => load(false));
  }

  /* ── DETAIL ──────────────────────────────────────────────────────────── */
  function ladder(cap, conn) {
    const cur = RANK[cap] || 0;
    const roles = rolesFor(conn);
    return ['none', 'read', 'write', 'admin'].map((lv, i) => {
      const on = i <= cur;
      const isCur = i === cur;
      return `<div class="conn-step ${on ? 'on' : ''} ${isCur ? 'cur' : ''} ${lv !== 'none' ? (CLS[lv] || '') : ''}">
        <span class="conn-step-dot"></span><span class="conn-step-lbl">${lv === 'none' ? 'None' : roles[lv].title}</span>
      </div>`;
    }).join('<span class="conn-step-sep"></span>');
  }

  function roleCard(lv, current, selected, disabled, conn) {
    const r = rolesFor(conn)[lv];
    const included = RANK[lv] <= RANK[current] && current !== 'none';
    const isCurrent = RANK[lv] === RANK[current];
    const dis = disabled || included;
    return `
      <button class="conn-role ${selected === lv ? 'sel' : ''} ${dis ? 'dis' : ''}" data-lv="${lv}" ${dis ? 'disabled' : ''}>
        <span class="conn-role-check"><svg class="ico ico-xs"><use href="#i-check"/></svg></span>
        <span class="conn-role-ico ${CLS[lv]}"><svg class="ico ico-sm"><use href="#${r.icon}"/></svg></span>
        <span class="conn-role-body">
          <span class="conn-role-head">
            <span class="conn-role-title">${r.title}</span>
            <span class="conn-role-tag">${isCurrent ? 'Your current level' : included ? 'Included' : r.tag}</span>
          </span>
          <span class="conn-role-line">${r.line}</span>
          <span class="conn-role-caps">${r.caps.map(x => `<span class="conn-role-cap"><svg class="ico ico-xs"><use href="#i-check"/></svg>${esc(x)}</span>`).join('')}</span>
        </span>
      </button>`;
  }

  function renderDetail(c, conn) {
    const cap = capOf(conn);
    const pend = pendingFor(conn);
    const cur = RANK[cap] || 0;
    const upgradable = ['read', 'write', 'admin'].filter(lv => RANK[lv] > cur);
    const tools = (conn.tools || []).map(t => t.name).filter(Boolean);
    let selected = upgradable[0] || null;

    const requestSection = pend ? `
      <div class="conn-pending">
        <svg class="ico ico-sm"><use href="#i-clock"/></svg>
        <div>
          <div class="conn-pending-title">Access requested — awaiting your admin</div>
          <div class="conn-pending-sub">You asked for <b>${labelFor(pend, conn)}</b> access${conn.pending_request?.approval_id ? ` · request #${esc(conn.pending_request.approval_id)}` : ''}. You'll get it here as soon as it's approved — no need to ask again.</div>
        </div>
      </div>`
    : upgradable.length ? `
      <div class="conn-sec-title">${cur > 0 ? 'Request a higher level' : 'Request access'}</div>
      <div class="conn-sec-sub">Pick the smallest level that does the job — requests go to your admin for approval.</div>
      <div class="conn-roles">${upgradable.map(lv => roleCard(lv, cap, selected, false, conn)).join('')}
        ${['read','write','admin'].filter(lv => RANK[lv] <= cur && cap !== 'none').map(lv => roleCard(lv, cap, null, true, conn)).join('')}
      </div>
      <div class="conn-just">
        <label for="conn-reason">Business justification <span class="conn-opt">the admin sees this</span></label>
        <textarea id="conn-reason" class="input conn-reason" rows="2" placeholder="Why do you need this access? e.g. Auditing failed orders for the Q3 finance review."></textarea>
      </div>
      <div class="conn-send-row">
        <button class="btn btn-primary btn-sm" id="conn-send">Send request</button>
        <span class="conn-send-msg" id="conn-send-msg"></span>
      </div>`
    : `<div class="conn-pending ok">
        <svg class="ico ico-sm"><use href="#i-check"/></svg>
        <div><div class="conn-pending-title">You have full access</div>
        <div class="conn-pending-sub">Admin is the highest level for this connection — nothing more to request.</div></div>
      </div>`;

    const order = { read: 0, write: 1, admin: 2 };
    const toolObjs = [...(conn.tools || [])].filter(t => t && t.name)
      .sort((a, b) => (order[a.op_class] ?? 3) - (order[b.op_class] ?? 3) || a.name.localeCompare(b.name));
    const outside = cap === 'none' ? 0 : toolObjs.filter(t => t.capability && norm(t.capability) === 'none').length;
    const asks = toolObjs.filter(t => t.requires_approval).length;
    const strip = pend ? `
      <div class="cx-strip cx-strip-wait" aria-live="polite">${icon('i-clock')}<div><b>Access requested — waiting for your admin.</b>
        <div class="cx-strip-sub">You asked for <b>${labelFor(pend, conn)}</b>${conn.pending_request?.approval_id ? ` · request #${esc(conn.pending_request.approval_id)}` : ''}. It applies here as soon as it's approved — no need to ask again. Follow it in <a href="#" class="cx-link" id="conn-my-requests">My requests</a>.</div></div></div>`
      : cap !== 'none' ? `
      <div class="cx-strip cx-strip-ok">${icon('i-check')}<div>You have <b>${labelFor(cap, conn)}</b> access.
        <div class="cx-strip-sub">Kryex Code uses ${esc(conn.connection)} in your chats within this level${conn.approve_first ? '; changes wait for your admin to approve them first' : ''}.</div></div></div>`
      : `
      <div class="cx-strip cx-strip-muted">${icon('i-lock')}<div>You don't have access yet.
        <div class="cx-strip-sub">Request the level you need below — your admin sees it with your reason.</div></div></div>`;

    c.innerHTML = `
      <button class="conn-back" id="conn-back">${icon('i-arrow-left')} Connections</button>
      <div class="cx-hero">
        ${logo(conn, 56)}
        <div class="cx-hero-main">
          <div class="cx-hero-name">${esc(conn.connection)}</div>
          <div class="cx-hero-tag">${esc(typeLabel(conn))}${toolObjs.length ? ` · ${toolObjs.length} tool${toolObjs.length === 1 ? '' : 's'}` : ''}</div>
        </div>
        <div class="cx-hero-act">${cap === 'none'
          ? (pend ? `<span class="cx-chip cx-chip-wait">${icon('i-clock')}Requested</span>` : `<button class="btn btn-primary btn-sm" id="conn-jump-request">Request access</button>`)
          : `<span class="cx-chip kx-lvl kx-lvl-${cap}">${esc(labelFor(cap, conn))}</span>`}</div>
      </div>
      ${strip}
      ${conn.description ? `<p class="cx-desc">${esc(conn.description)}</p>` : ''}

      <h3 class="set-subhead cx-h3">Tools <span class="cx-count">${toolObjs.length}</span>${outside ? `<span class="cx-blocked-note">${outside} outside your access</span>` : ''}${asks ? `<span class="cx-blocked-note kx-asks-note">${asks} ask${asks === 1 ? 's' : ''} your admin first</span>` : ''}</h3>
      ${toolObjs.length ? `<div class="cx-tools">${toolObjs.map((t) => {
          const off = cap !== 'none' && t.capability && norm(t.capability) === 'none';
          const tip = off ? 'Not in your access' : t.requires_approval ? 'Asks your admin before it runs' : (t.description || t.name);
          return `<span class="cx-tool ${off ? 'blocked' : ''}" title="${esc(tip)}">
            <span class="cx-tool-dot cx-dot-${esc(t.op_class || 'read')}" aria-hidden="true"></span>${esc(t.name)}${off ? icon('i-lock', 'ico cx-tool-lock') : t.requires_approval ? icon('i-clock', 'ico cx-tool-lock kx-tool-ask') : ''}
          </span>`; }).join('')}</div>
        <div class="cx-legend"><span><i class="cx-tool-dot cx-dot-read"></i>Reads</span><span><i class="cx-tool-dot cx-dot-write"></i>Changes things</span><span><i class="cx-tool-dot cx-dot-admin"></i>Deletes or high impact</span>${asks ? `<span>${icon('i-clock', 'ico kx-legend-ico')}Asks your admin first</span>` : ''}</div>`
        : `<div class="cx-muted">${cap === 'none' ? 'The tools show once you have access.' : 'No tools listed for this connection.'}</div>`}

      <h3 class="set-subhead cx-h3">Your access</h3>
      <div class="conn-ladder">${ladder(cap, conn)}</div>

      <div class="conn-request" id="conn-request">${requestSection}</div>

      <div class="cx-trust">${icon('i-shield')}<div>Every call is authorized against your live access and recorded in your organization's audit log. Calls beyond your level are refused with a reason; your admin can change your access at any time and it applies within seconds.</div></div>

      <div class="cx-meta">
        <div><div class="cx-meta-k">Type</div><div class="cx-meta-v">${esc(typeLabel(conn))}</div></div>
        <div><div class="cx-meta-k">Your access</div><div class="cx-meta-v">${cap === 'none' ? 'None yet' : esc(labelFor(cap, conn))}</div></div>
        <div><div class="cx-meta-k">Approval</div><div class="cx-meta-v">${conn.approve_first ? 'Changes wait for your admin' : asks ? `${asks} tool${asks === 1 ? '' : 's'} ask first` : 'Runs immediately within your level'}</div></div>
        <div><div class="cx-meta-k">Governance</div><div class="cx-meta-v">Every call authorized &amp; audited</div></div>
      </div>`;

    $('#conn-jump-request', c)?.addEventListener('click', () => $('#conn-request', c)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    $('#conn-my-requests', c)?.addEventListener('click', (e) => { e.preventDefault(); window.__kryexOpenSettings?.('requests'); });

    $('#conn-back', c).addEventListener('click', () => { view = { ...view, mode: 'list' }; render(); content().scrollTop = 0; });

    // Role selection
    const roleBtns = $$('.conn-role:not(.dis)', c);
    roleBtns.forEach(b => b.addEventListener('click', () => {
      selected = b.dataset.lv;
      roleBtns.forEach(x => x.classList.toggle('sel', x === b));
    }));

    // Send
    const sendBtn = $('#conn-send', c);
    if (sendBtn) sendBtn.addEventListener('click', async () => {
      if (!selected) { setSendMsg(c, 'Pick an access level first.', true); return; }
      const reason = ($('#conn-reason', c)?.value || '').trim();
      sendBtn.disabled = true; sendBtn.innerHTML = '<span class="kacc-spin" aria-hidden="true"></span>Sending…';
      try {
        const r = await apiRequestAccess(conn.connection, selected, reason);
        if (r && (r.status === 'pending' || r.status === 'already_pending' || r.ok)) {
          localPending.set(conn.connection, norm(r.capability || selected));
          render();   // re-render detail → now shows the pending banner
        } else {
          setSendMsg(c, (r && (r.detail || r.message)) || 'Could not send the request.', true);
          sendBtn.disabled = false; sendBtn.textContent = 'Send request';
        }
      } catch (e) {
        setSendMsg(c, e?.message || 'Could not send the request.', true);
        sendBtn.disabled = false; sendBtn.textContent = 'Send request';
      }
    });
  }
  function setSendMsg(root, text, err) {
    const el = $('#conn-send-msg', root);
    if (el) { el.textContent = text; el.className = 'conn-send-msg' + (err ? ' err' : ''); }
  }

  function renderError(msg) {
    if (!sectionOpen()) return;
    const c = content(); if (!c) return;
    c.innerHTML = `
      <div class="cx-head"><h2>Connections</h2></div>
      <div class="conn-empty cx-message">
        <svg class="ico conn-empty-ico"><use href="#i-alert"/></svg>
        <div class="conn-empty-title">Couldn't load your connections</div>
        <div class="conn-empty-sub">${esc(msg)}</div>
        <button class="btn btn-outline btn-sm" id="conn-retry" style="margin-top:10px">Try again</button>
      </div>`;
    $('#conn-retry', c)?.addEventListener('click', () => { renderLoading(); load(false); });
  }
  function renderLoading() {
    const c = content(); if (!c) return;
    ensureLogos();
    c.innerHTML = `
      <div class="cx-head"><h2>Connections</h2></div>
      <div class="cx-sub">Databases, MCP servers and web access your admin set up.</div>
      <div class="cx-grid">${Array.from({ length: 4 }, () => `
        <div class="cx-card cx-skel-card" aria-hidden="true">
          <span class="cx-skel" style="width:40px;height:40px;border-radius:10px"></span>
          <div style="flex:1;display:flex;flex-direction:column;gap:7px">
            <span class="cx-skel" style="width:40%;height:12px"></span>
            <span class="cx-skel" style="width:85%;height:10px"></span>
            <span class="cx-skel" style="width:30%;height:10px"></span>
          </div></div>`).join('')}</div>`;
  }

  /* ── Lifecycle ───────────────────────────────────────────────────────── */
  window.addEventListener('kryex:settings-section-shown', (e) => {
    if (e.detail?.section !== 'connections') { stopPoll(); return; }
    view = { mode: 'list', tab: view.tab || 'yours', q: '' };     // always land on the list when re-opening
    if (data) render(); else renderLoading();
    load(false);
    startPoll();
  });
  window.__kryexReloadConnections = () => load(false);
  window.addEventListener('kryex:online', () => { if (sectionOpen()) load(true); });
  // Settings search (prototype.js) — reads the SAME `data` this file
  // already fetched for its own rendering (never a second request), so a
  // connection your admin just added shows up in search the moment this
  // file's own poll picks it up, whether or not Connections is the open
  // section right now. `load()` already no-ops its own render() when this
  // section isn't visible (see render()'s own guard above), so calling it
  // in the background — see kryex:settings-shown below — never touches the
  // screen. null means "haven't loaded yet" (never "no connections").
  window.__kryexConnectionsSearchLabels = () => {
    if (!data) return null;
    return [...(data.granted || []), ...(data.no_access || [])].map(c => c.connection).filter(Boolean);
  };
  // Fired once by prototype.js the first time Settings opens each session
  // — starts this file's real fetch immediately, in the background,
  // regardless of which section is actually showing, so Connections search
  // results are ready by the time someone actually types instead of only
  // after they've clicked into Connections once.
  window.addEventListener('kryex:settings-preload', () => { if (!data) load(true); });
})();
