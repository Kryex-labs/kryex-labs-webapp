/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — logos for Settings → Connections (same rules as kryex-admin's
   MCP Servers page, lib/mcp-logo.jsx):
     • databases / data platforms: the vendor's real mark (brand-logos.js);
     • Web Access / Web Research: Kryex's own globe / search glyph;
     • MCP servers: a known service's official mark from its address or name
       (js/mcp-brands.js, Simple Icons), else what kind of server it is
       (docs, browser, files, search, …), else its initials on a stable colour.
   window.KxConnLogo.html(conn, size) -> the tile's HTML. Loaded only when
   Connections opens (connections.js), so it never weighs on startup.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const words = (s) => ` ${String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
  const hostOf = (u) => { try { return new URL(String(u || '')).hostname.toLowerCase(); } catch { return ''; } };

  const CATEGORIES = [
    { id: 'docs', color: '#2563EB', match: ['deepwiki', 'wiki', 'docs', 'documentation', 'context7', 'readme', 'manual'] },
    { id: 'browser', color: '#0E7490', match: ['playwright', 'puppeteer', 'browser', 'chrome', 'selenium', 'browserbase', 'scrape', 'scraper', 'crawl', 'crawler', 'firecrawl'] },
    { id: 'fetch', color: '#0891B2', match: ['fetch', 'http', 'web', 'url'] },
    { id: 'files', color: '#B45309', match: ['filesystem', 'files', 'fs', 'drive', 'storage', 's3', 'blob'] },
    { id: 'memory', color: '#7C3AED', match: ['memory', 'memories', 'knowledge', 'graph', 'vector', 'embeddings', 'rag'] },
    { id: 'search', color: '#4F46E5', match: ['search', 'exa', 'tavily', 'serp', 'kagi', 'bing'] },
    { id: 'database', color: '#0F766E', match: ['database', 'db', 'sql', 'warehouse', 'query'] },
    { id: 'git', color: '#DC2626', match: ['git', 'repo', 'repository'] },
    { id: 'terminal', color: '#374151', match: ['terminal', 'shell', 'bash', 'exec', 'command', 'cli', 'ssh'] },
    { id: 'mail', color: '#DB2777', match: ['mail', 'email', 'inbox', 'smtp', 'imap'] },
    { id: 'calendar', color: '#EA580C', match: ['calendar', 'schedule', 'meeting'] },
    { id: 'chat', color: '#9333EA', match: ['chat', 'message', 'messaging'] },
    { id: 'analytics', color: '#0369A1', match: ['analytics', 'metrics', 'monitoring', 'observability', 'logs', 'dashboard'] },
    { id: 'finance', color: '#15803D', match: ['finance', 'stock', 'stocks', 'market', 'crypto', 'payments', 'billing', 'invoice'] },
  ];
  const S = 'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"';
  const GLYPHS = {
    docs: `<path d="M4 19.5V5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" ${S}/><path d="M8 7h7M8 11h7" ${S}/>`,
    browser: `<circle cx="12" cy="12" r="9" ${S}/><path d="M3 12h18M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18z" ${S}/>`,
    fetch: `<path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1" ${S}/><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" ${S}/>`,
    files: `<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" ${S}/>`,
    memory: `<path d="M12 2 2 7l10 5 10-5-10-5z" ${S}/><path d="M2 17l10 5 10-5M2 12l10 5 10-5" ${S}/>`,
    search: `<circle cx="11" cy="11" r="7" ${S}/><path d="m20 20-3.5-3.5" ${S}/>`,
    database: `<ellipse cx="12" cy="5" rx="8" ry="3" ${S}/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" ${S}/>`,
    git: `<circle cx="6" cy="6" r="2.5" ${S}/><circle cx="6" cy="18" r="2.5" ${S}/><circle cx="18" cy="9" r="2.5" ${S}/><path d="M6 8.5v7M18 11.5c0 3-4 3.5-10 5" ${S}/>`,
    terminal: `<rect x="3" y="4" width="18" height="16" rx="2" ${S}/><path d="m7 9 3 3-3 3M13 15h4" ${S}/>`,
    mail: `<rect x="3" y="5" width="18" height="14" rx="2" ${S}/><path d="m3 7 9 6 9-6" ${S}/>`,
    calendar: `<rect x="3" y="5" width="18" height="16" rx="2" ${S}/><path d="M16 3v4M8 3v4M3 10h18" ${S}/>`,
    chat: `<path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" ${S}/>`,
    analytics: `<path d="M3 20h18" ${S}/><rect x="5" y="11" width="3" height="6" rx="1" ${S}/><rect x="10.5" y="7" width="3" height="10" rx="1" ${S}/><rect x="16" y="4" width="3" height="13" rx="1" ${S}/>`,
    finance: `<path d="M3 20h18M6 16l4-4 3 3 6-7" ${S}/>`,
  };

  /** What logo an MCP server gets: brand / category / initials. */
  function mcpLogo(conn) {
    const brands = window.KX_MCP_BRANDS || [];
    const host = hostOf(conn?.endpoint || conn?.credentials?.endpoint);
    if (host) {
      const hit = (h) => (h.endsWith('.') || !h.includes('.')) ? host.includes(h) : host === h || host.endsWith('.' + h);
      const b = brands.find(x => x.hosts.some(hit));
      if (b) return { kind: 'brand', brand: b };
    }
    const w = words(conn?.connection || conn?.name);
    const b = brands.find(x => !x.hostOnly && x.words.some(k => w.includes(` ${k} `)));
    if (b) return { kind: 'brand', brand: b };
    const hw = words(host.replace(/\./g, ' '));
    const c = CATEGORIES.find(x => x.match.some(k => w.includes(` ${k} `) || hw.includes(` ${k} `)));
    if (c) return { kind: 'category', cat: c };
    return { kind: 'letter' };
  }

  function initials(name) {
    const parts = String(name || '?').replace(/\bmcp\b/gi, '').trim().split(/[^A-Za-z0-9]+/).filter(Boolean);
    if (!parts.length) return String(name || '?').slice(0, 1).toUpperCase();
    return (parts.length > 1 ? parts[0][0] + parts[1][0] : parts[0].slice(0, 2)).toUpperCase();
  }
  function hue(s) { let h = 0; for (const ch of String(s || '?')) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; }

  function tile(size, inner, style = '', cls = '') {
    return `<span class="cx-logo kx-clogo ${cls}" style="width:${size}px;height:${size}px;${style}" aria-hidden="true">${inner}</span>`;
  }

  function html(conn, size = 40) {
    const type = conn?.type;
    const inner = Math.round(size * 0.52);
    if (type === 'browser_mcp') return tile(size, `<svg width="${inner}" height="${inner}" viewBox="0 0 24 24">${GLYPHS.browser}</svg>`, 'color:#0E7490;background:rgba(14,116,144,.16)');
    if (type === 'web_research') return tile(size, `<svg width="${inner}" height="${inner}" viewBox="0 0 24 24">${GLYPHS.search}</svg>`, 'color:#4F46E5;background:rgba(79,70,229,.16)');
    if (type === 'generic_mcp') {
      const lg = mcpLogo(conn);
      if (lg.kind === 'brand') {
        const m = Math.round(size * 0.56);
        return tile(size, `<svg width="${m}" height="${m}" viewBox="0 0 24 24"><path fill="#${lg.brand.hex}" d="${lg.brand.path}"/></svg>`, 'background:#fff', 'kx-clogo-brand');
      }
      if (lg.kind === 'category') {
        return tile(size, `<svg width="${inner}" height="${inner}" viewBox="0 0 24 24">${GLYPHS[lg.cat.id]}</svg>`, `color:${lg.cat.color};background:${lg.cat.color}29`);
      }
      return tile(size, esc(initials(conn?.connection || conn?.name)), `background:hsl(${hue(conn?.connection)} 55% 42%);color:#fff;font:700 ${Math.round(size * 0.36)}px/1 var(--font-ui)`);
    }
    if (window.BrandLogos?.hasLogo(type)) {
      return tile(size, window.BrandLogos.svg(type, Math.round(size * 0.58)), 'background:#fff', 'kx-clogo-brand');
    }
    return tile(size, `<svg width="${inner}" height="${inner}" viewBox="0 0 24 24">${GLYPHS.database}</svg>`, 'color:var(--text-2)');
  }

  /** Short human label for the type ("PostgreSQL", "MCP server", …). */
  const TYPE_LABEL = {
    postgres: 'PostgreSQL', mysql: 'MySQL', mariadb: 'MariaDB', supabase: 'Supabase', cockroachdb: 'CockroachDB',
    mssql: 'SQL Server', oracle: 'Oracle', tidb: 'TiDB', databricks: 'Databricks', datadog: 'Datadog', snowflake: 'Snowflake',
    generic_mcp: 'MCP server', browser_mcp: 'Web Access', web_research: 'Web Research',
  };
  function typeLabel(conn) {
    if (conn?.type === 'generic_mcp') {
      const lg = mcpLogo(conn);
      return lg.kind === 'brand' ? `${lg.brand.title} · MCP server` : 'MCP server';
    }
    return TYPE_LABEL[conn?.type] || String(conn?.type || 'Connection');
  }

  window.KxConnLogo = { html, typeLabel, mcpLogo };
})();
