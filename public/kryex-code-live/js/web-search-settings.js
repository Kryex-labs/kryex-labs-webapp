/* ─────────────────────────────────────────────────────────────────────────────
   Settings → Web search

   The person's own search provider for the agent's web_research tool:
   Auto / Brave Search API / Tavily / SearXNG URL / Free engines only.
   Keys are saved by the backend into config.env ENCRYPTED (Windows DPAPI /
   the OS keystore on macOS & Linux — kryex_secrets), and are never sent back:
   this page only ever sees a masked form ("••••••••abcd").

   When the organization provides search (manifest org_search.available), a
   status line on top says "Organization search (Brave/Tavily) via Kryex
   Server" — that is tried FIRST; a personal key is the fallback.

   Rows use .set-row/.set-title so the Settings search box and the command
   palette index them like every other page.
   ──────────────────────────────────────────────────────────────────────────── */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const content = () => $('#settings-content');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g,
    (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const HAS_HOST = typeof window.kryex !== 'undefined';

  const PROVIDERS = [
    ['auto', 'Auto'],
    ['brave', 'Brave Search API'],
    ['tavily', 'Tavily'],
    ['searxng', 'SearXNG URL'],
    ['free', 'Free engines only'],
  ];
  const PROVIDER_HINT = {
    auto: 'Uses any key you saved (Brave first, then Tavily, then SearXNG), then the free public engines.',
    brave: 'Your Brave Search API key. Free and paid plans at api.search.brave.com.',
    tavily: 'Your Tavily API key, from app.tavily.com.',
    searxng: 'A SearXNG instance you or your team run, for example https://search.your-company.com',
    free: 'Only the free public engines (DuckDuckGo, Brave web, Startpage, …). No key needed; they can rate-limit.',
  };

  // Prototype (no host) fallback so the page still renders in a plain browser.
  const SIM = { provider: 'auto', brave_key_set: false, tavily_key_set: false, brave_key_masked: '',
                tavily_key_masked: '', searxng_url: '', keys_encrypted_at_rest: true,
                org: { available: false, provider: null, label: '', state: 'off', detail: '' } };
  const api = async (action, body) => {
    if (HAS_HOST) {
      const { body: out } = await window.__rpc('POST', `/websearch/${action}`, body || {});
      return out;
    }
    await new Promise(r => setTimeout(r, 150));
    if (action === 'status') return structuredClone(SIM);
    if (action === 'save') {
      if (body.provider) SIM.provider = body.provider;
      if (body.brave_api_key) { SIM.brave_key_set = true; SIM.brave_key_masked = '••••••••' + body.brave_api_key.slice(-4); }
      if (body.tavily_api_key) { SIM.tavily_key_set = true; SIM.tavily_key_masked = '••••••••' + body.tavily_api_key.slice(-4); }
      if (body.searxng_url !== undefined) SIM.searxng_url = body.searxng_url;
      return { ok: true, status: structuredClone(SIM) };
    }
    if (action === 'remove') {
      if (body.what === 'brave') { SIM.brave_key_set = false; SIM.brave_key_masked = ''; }
      if (body.what === 'tavily') { SIM.tavily_key_set = false; SIM.tavily_key_masked = ''; }
      if (body.what === 'searxng') SIM.searxng_url = '';
      return { ok: true, status: structuredClone(SIM) };
    }
    if (action === 'test') return { ok: true, provider: body.provider, results: 1, took_ms: 420 };
    return { ok: false };
  };

  let data = null;       // last /websearch/status
  let choice = null;     // provider currently picked in the select (may be unsaved)
  let note = null;       // { tone, title, sub } — result of the last Save/Test/Remove
  let busy = false;

  const isShown = () => window.__kryexCurrentSettingsSection?.() === 'websearch';

  async function load() {
    try {
      data = await api('status');
      if (choice === null) choice = data.provider || 'auto';
      render();
    } catch (e) {
      const c = content(); if (!c || !isShown()) return;
      c.innerHTML = `<h2>Web search</h2><div class="gw-status gw-err"><svg class="ico ico-sm"><use href="#i-alert"/></svg>
        <div><div class="gw-status-title">Couldn't read web search settings</div>
        <div class="gw-status-sub">${esc(e.message || 'Unknown error')}</div></div></div>`;
    }
  }

  function orgLine() {
    const o = data?.org;
    if (!o || !o.available) return '';
    const paused = o.state === 'paused';
    return `<div class="set-row ws-org-row"><div class="set-info">
        <div class="set-title">Organization search</div>
        <div class="set-desc"><div class="gw-status gw-${paused ? 'warn' : 'ok'}" data-ws-org>
          <svg class="ico ico-sm"><use href="#i-${paused ? 'alert' : 'check'}"/></svg>
          <div><div class="gw-status-title">${esc(o.label || 'Organization search via Kryex Server')} — ${paused ? 'paused' : 'active'}</div>
               <div class="gw-status-sub">Your admin set up search for your organization; it is used first and its key never reaches this computer.
               The settings below are your fallback.${o.detail ? ' ' + esc(o.detail) : ''}</div></div>
        </div></div></div></div>`;
  }

  function keyFor(p) {
    if (p === 'brave') return { set: data.brave_key_set, masked: data.brave_key_masked, label: 'Brave Search API key' };
    if (p === 'tavily') return { set: data.tavily_key_set, masked: data.tavily_key_masked, label: 'Tavily API key' };
    return null;
  }

  function credentialRow() {
    const p = choice;
    const k = keyFor(p);
    if (k) {
      return `<div class="set-row"><div class="set-info"><div class="set-title">Search API key</div>
          <div class="set-desc">${k.set
            ? `Saved: <code class="gw-code" data-ws-masked>${esc(k.masked)}</code> · stored encrypted on this computer. Type a new key to replace it.`
            : `${esc(k.label)} — stored encrypted on this computer, never shown again in full.`}</div>
          <div class="gw-row ws-row">
            <input id="ws-key" class="gw-input" type="password" autocomplete="off" spellcheck="false"
                   placeholder="${k.set ? 'Saved — enter a new key to replace' : 'Paste your API key'}">
            ${k.set ? `<button class="btn btn-outline btn-sm" id="ws-remove" data-what="${p}">Remove</button>` : ''}
          </div></div></div>`;
    }
    if (p === 'searxng') {
      return `<div class="set-row"><div class="set-info"><div class="set-title">SearXNG URL</div>
          <div class="set-desc">Base URL of the instance (its JSON API must be enabled).</div>
          <div class="gw-row ws-row">
            <input id="ws-url" class="gw-input" type="text" autocomplete="off" spellcheck="false"
                   placeholder="https://search.your-company.com" value="${esc(data.searxng_url || '')}">
            ${data.searxng_url ? `<button class="btn btn-outline btn-sm" id="ws-remove" data-what="searxng">Remove</button>` : ''}
          </div></div></div>`;
    }
    if (p === 'auto') {
      const saved = [
        data.brave_key_set ? ['brave', `Brave Search API ${data.brave_key_masked}`] : null,
        data.tavily_key_set ? ['tavily', `Tavily ${data.tavily_key_masked}`] : null,
        data.searxng_url ? ['searxng', `SearXNG ${data.searxng_url}`] : null,
      ].filter(Boolean);
      return `<div class="set-row"><div class="set-info"><div class="set-title">Saved search keys</div>
          <div class="set-desc">${saved.length ? 'Used in this order, then the free engines.' : 'None saved — pick Brave Search API, Tavily or SearXNG above to add one.'}</div>
          ${saved.map(([w, l]) => `<div class="gw-row ws-row"><code class="gw-code ws-saved">${esc(l)}</code>
            <button class="btn btn-outline btn-sm ws-remove-one" data-what="${w}">Remove</button></div>`).join('')}
        </div></div>`;
    }
    return '';
  }

  function noteHtml() {
    if (!note) return '';
    return `<div class="gw-status gw-${note.tone}" style="margin-top:12px" data-ws-note>
        <svg class="ico ico-sm"><use href="#i-${note.tone === 'ok' ? 'check' : 'alert'}"/></svg>
        <div><div class="gw-status-title">${esc(note.title)}</div>
             ${note.sub ? `<div class="gw-status-sub">${esc(note.sub)}</div>` : ''}</div></div>`;
  }

  function render() {
    const c = content(); if (!c || !data || !isShown()) return;
    const testable = choice === 'brave' || choice === 'tavily' || choice === 'searxng';
    c.innerHTML = `
      <h2>Web search</h2>
      <p class="conn-caption">How the agent searches the web for the web_research tool. Your organization's
        web-access rules still decide which pages it may open.</p>
      ${orgLine()}
      <div class="set-row"><div class="set-info"><div class="set-title">Search provider</div>
          <div class="set-desc">${esc(PROVIDER_HINT[choice] || '')}</div></div>
        <div class="set-ctl"><select id="ws-provider">
          ${PROVIDERS.map(([v, l]) => `<option value="${v}"${v === choice ? ' selected' : ''}>${esc(l)}</option>`).join('')}
        </select></div></div>
      ${credentialRow()}
      <div class="set-row"><div class="set-info"><div class="set-title">Test search</div>
          <div class="set-desc">${testable ? 'Runs one real 1-result search with this provider (the key in the box, or the saved one).' : 'Pick Brave Search API, Tavily or SearXNG to test a key.'}</div></div>
        <div class="set-ctl">
          <button class="btn btn-outline btn-sm" id="ws-test" ${testable ? '' : 'disabled'}>Test</button>
          <button class="btn btn-primary btn-sm" id="ws-save">Save</button>
        </div></div>
      ${noteHtml()}
      ${data.keys_encrypted_at_rest === false ? `<div class="gw-note">This computer's key store isn't available right now, so a saved key can't be encrypted yet.</div>` : ''}`;

    $('#ws-provider')?.addEventListener('change', (e) => { choice = e.target.value; note = null; render(); });
    $('#ws-test')?.addEventListener('click', doTest);
    $('#ws-save')?.addEventListener('click', doSave);
    $('#ws-remove')?.addEventListener('click', (e) => doRemove(e.currentTarget.dataset.what));
    c.querySelectorAll('.ws-remove-one').forEach(b => b.addEventListener('click', () => doRemove(b.dataset.what)));
    $('#ws-key')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') doSave(); });
  }

  function setBusy(id, on, label) {
    const b = $(id); if (!b) return;
    b.disabled = on;
    if (on) { b.dataset.prev = b.textContent; b.textContent = label; }
    else if (b.dataset.prev) b.textContent = b.dataset.prev;
  }

  async function doTest() {
    if (busy) return;
    busy = true; setBusy('#ws-test', true, 'Testing…');
    const body = { provider: choice };
    const key = $('#ws-key')?.value.trim();
    if (key) body.api_key = key;
    if (choice === 'searxng') body.searxng_url = $('#ws-url')?.value.trim() || '';
    try {
      const r = await api('test', body);
      note = r?.ok
        ? { tone: 'ok', title: 'Search works', sub: `Got a result in ${r.took_ms ?? '?'} ms.` }
        : { tone: 'err', title: 'Test failed', sub: r?.error || 'Unknown error' };
    } catch (e) {
      note = { tone: 'err', title: 'Test failed', sub: e.message || '' };
    }
    busy = false;
    const typed = $('#ws-key')?.value || '';
    render();
    if (typed && $('#ws-key')) $('#ws-key').value = typed;   // keep what they typed until Save
  }

  async function doSave() {
    if (busy) return;
    const body = { provider: choice };
    const key = $('#ws-key')?.value.trim();
    if (key && choice === 'brave') body.brave_api_key = key;
    if (key && choice === 'tavily') body.tavily_api_key = key;
    if (choice === 'searxng') body.searxng_url = $('#ws-url')?.value.trim() || '';
    busy = true; setBusy('#ws-save', true, 'Saving…');
    try {
      const r = await api('save', body);
      if (r?.status) data = r.status;
      note = r?.ok ? { tone: 'ok', title: 'Saved', sub: key ? 'The key is stored encrypted on this computer.' : '' }
                   : { tone: 'err', title: 'Not saved', sub: r?.error || 'Unknown error' };
    } catch (e) {
      note = { tone: 'err', title: 'Not saved', sub: e.message || '' };
    }
    busy = false;
    render();
  }

  async function doRemove(what) {
    if (busy || !what) return;
    busy = true;
    try {
      const r = await api('remove', { what });
      if (r?.status) data = r.status;
      note = r?.ok ? { tone: 'ok', title: 'Removed', sub: '' } : { tone: 'err', title: 'Not removed', sub: r?.error || '' };
    } catch (e) {
      note = { tone: 'err', title: 'Not removed', sub: e.message || '' };
    }
    busy = false;
    render();
  }

  window.addEventListener('kryex:settings-section-shown', (e) => {
    if (e.detail?.section !== 'websearch') return;
    note = null; choice = null;
    load();
  });
  window.__kryexReloadWebSearch = load;
})();
