/* ─────────────────────────────────────────────────────────────────────────────
   Settings → Gateway

   Kryex is SELF-HOSTED. The customer's admin deploys kryex-cloud into their own
   environment and hands engineers a URL. That URL is the bootstrap for
   everything — auth, the LLM proxy, governed connections, usage — so this page
   is the first thing a new user needs, and the thing that unblocks them when a
   deployment moves.

   Design rules this page follows, learned from a real incident where the
   deployment URL changed and every client broke silently:

     1. TEST BEFORE SAVE. The Test button probes without committing, so a user
        can check a URL their admin gave them before changing anything.
     2. REACHABLE ≠ SIGNED IN. Those are separate states with separate fixes; a
        new deployment answers /health while rejecting the previous
        deployment's license. Collapsing them into "failed" would tell users
        their URL is wrong when it is right.
     3. SAY WHERE THE VALUE CAME FROM. policy / env / user / built-in. An
        engineer whose field is locked by IT needs to see that, not silently
        fail to change it.
   ──────────────────────────────────────────────────────────────────────────── */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const content = () => $('#settings-content');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g,
    (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

  let data = null;        // last /gateway/status
  let testResult = null;  // last /gateway/test, cleared whenever the input changes
  let busy = false;

  // The renderer reaches the Python backend through window.__rpc (Electron IPC
  // -> stdio JSON-RPC), NOT over HTTP -- the backend is a packaged subprocess
  // and does not listen on a port. Same contract connections.js uses, with the
  // same in-memory fallback so this page still renders when the prototype is
  // opened in a plain browser with no host bridge.
  const HAS_HOST = typeof window.kryex !== 'undefined';

  const SIM = {
    url: 'https://kryex.your-company.com', source: 'user', locked: false,
    detail: 'Configured on this machine.',
    policy_path: 'C:\\ProgramData\\Kryex\\policy.json',
    config_path: '%APPDATA%/Kryex/gateway.json',
    signed_in: true, email: 'you@your-company.com', is_builtin: false,
    health: { state: 'ok', reachable: true, detail: 'current' },
  };

  const api = async (action, body) => {
    if (HAS_HOST) {
      const { body: out } = await window.__rpc('POST', `/gateway/${action}`, body || {});
      return out;
    }
    await new Promise(r => setTimeout(r, 180));
    if (action === 'status') return structuredClone(SIM);
    if (action === 'test') return { ok: true, url: body?.url || '', reachable: true,
                                    authenticated: true, stage: 'ready',
                                    detail: 'Connected. Gateway is reachable and your sign-in is valid.' };
    if (action === 'save') { SIM.url = body?.url || SIM.url; SIM.source = 'user';
                             SIM.is_builtin = false;
                             return { ok: true, url: SIM.url, detail: 'Gateway saved.' }; }
    return { ok: true };
  };

  const SOURCE_LABEL = {
    policy:  'Managed by your organization',
    env:     'Set by environment variable',
    user:    'Configured on this machine',
    builtin: 'Built-in default',
  };

  async function load() {
    try {
      data = await api('status');
      render();
    } catch (e) {
      const c = content(); if (!c) return;
      c.innerHTML = `<div class="conn-head"><div><h2>Gateway</h2></div></div>
        <div class="conn-empty">
          <svg class="ico conn-empty-ico"><use href="#i-alert"/></svg>
          <div class="conn-empty-title">Couldn't read gateway settings</div>
          <div class="conn-empty-sub">${esc(e.message || 'Unknown error')}</div>
        </div>`;
    }
  }

  /* Health of the CURRENT gateway, rendered as a status strip. This is the
     answer to "is my agent actually governed right now?" — the question that
     had no visible answer when the deployment went down. */
  function statusStrip() {
    const h = data.health || {};
    const signedIn = !!data.signed_in;
    let tone = 'ok', title = 'Connected', sub = '';

    if (!signedIn) {
      tone = 'warn';
      title = 'Not signed in';
      sub = 'The gateway is set, but you need to sign in before governed connections work.';
    } else if (h.state === 'connecting') {
      // Pending, not broken. This is the first fetch after startup; painting
      // it red said "Gateway unreachable" moments after the user's own Test
      // button reported success, which reads as the product contradicting
      // itself.
      tone = 'warn';
      title = 'Connecting…';
      sub = 'Contacting your gateway for the first time since startup. This usually takes a moment.';
    } else if (h.state === 'unreachable') {
      tone = 'err';
      title = 'Gateway unreachable';
      sub = (h.detail || 'Could not reach the gateway.') +
            ' Governed connections are unavailable until this is resolved.';
    } else if (h.state === 'stale') {
      tone = 'warn';
      title = 'Refresh failing';
      sub = h.detail || 'Serving a cached answer; refreshes are failing.';
    } else if (h.state === 'none') {
      tone = 'ok';
      title = 'Connected';
      sub = 'No governed connections have been granted to you yet.';
    } else {
      sub = `Signed in as ${esc(data.email || 'your account')}.`;
    }
    return `<div class="gw-status gw-${tone}">
        <svg class="ico ico-sm"><use href="#i-${tone === 'ok' ? 'check' : 'alert'}"/></svg>
        <div><div class="gw-status-title">${esc(title)}</div>
             <div class="gw-status-sub">${sub}</div></div>
      </div>`;
  }

  function testBanner() {
    if (!testResult) return '';
    const r = testResult;
    const tone = r.reachable ? (r.authenticated ? 'ok' : 'warn') : 'err';
    const title = r.reachable
      ? (r.authenticated ? 'Connection successful' : 'Reachable — sign-in needed')
      : 'Could not connect';
    return `<div class="gw-status gw-${tone}" style="margin-top:12px">
        <svg class="ico ico-sm"><use href="#i-${tone === 'ok' ? 'check' : 'alert'}"/></svg>
        <div><div class="gw-status-title">${esc(title)}</div>
             <div class="gw-status-sub">${esc(r.detail || '')}</div></div>
      </div>`;
  }

  function render() {
    const c = content(); if (!c || !data) return;
    const locked = !!data.locked;
    const src = SOURCE_LABEL[data.source] || data.source;

    c.innerHTML = `
      <div class="conn-head">
        <div>
          <h2>Gateway</h2>
          <p class="conn-caption">Kryex runs entirely inside your organization's own environment. Your admin deploys the Kryex Gateway and gives you its URL — it handles sign-in, model access, governed databases, and usage. Nothing routes through Kryex.</p>
        </div>
      </div>

      ${statusStrip()}

      <div class="gw-card">
        <label class="gw-label" for="gw-url">Gateway URL</label>
        <div class="gw-row">
          <input id="gw-url" class="gw-input" type="text" spellcheck="false"
                 autocomplete="off" placeholder="https://kryex.your-company.com"
                 value="${esc(data.url || '')}" ${locked ? 'disabled' : ''}>
          <button class="btn btn-outline btn-sm" id="gw-test" ${locked ? 'disabled' : ''}>Test</button>
          <button class="btn btn-primary btn-sm" id="gw-save" ${locked ? 'disabled' : ''}>Save</button>
        </div>
        <div class="gw-source">
          <span class="gw-chip ${locked ? 'gw-chip-lock' : ''}">${esc(src)}</span>
          <span class="gw-source-detail">${esc(data.detail || '')}</span>
        </div>
        ${testBanner()}
        ${locked ? `
          <div class="gw-note">Your IT team set this centrally, so it can't be changed here. Contact them if you need a different gateway.</div>` : ''}
        ${data.is_builtin ? `
          <div class="gw-note">This is the Kryex Labs gateway, already set up for you: sign-in, models and usage work as they are. Only change it if your organization gave you its own gateway URL.</div>` : ''}
      </div>

      <div class="gw-help">
        <div class="gw-help-title">How this works</div>
        <ol class="gw-help-list">
          <li>Your admin deploys the Kryex Gateway into your company's environment (AWS, Azure, on-prem — anywhere) and shares its URL.</li>
          <li>Paste that URL above and press Test. Testing changes nothing; it just checks the gateway answers.</li>
          <li>Press Save, then sign in. Sign-ins are issued by your gateway, so switching gateways always requires signing in again.</li>
          <li>Your admin grants database and web access in the Kryex Admin console. Grants appear under Connections within seconds — no restart.</li>
        </ol>
        <div class="gw-help-title" style="margin-top:16px">For IT administrators</div>
        <p class="gw-help-p"><span>To set this for everyone and prevent changes, deploy a policy file via MDM/Intune/Jamf/GPO to this location:</span> <code class="gw-code">${esc(data.policy_path || '')}</code></p>
        <p class="gw-help-p">With these contents:</p>
        <pre class="gw-pre">{ "gateway_url": "https://kryex.your-company.com" }</pre>
        <p class="gw-help-p"><span>A policy file overrides the environment variable, this setting, and the default, and locks the field.</span> <span>Per-user setting is stored at:</span> <code class="gw-code">${esc(data.config_path || '')}</code>.</p>
      </div>`;

    const input = $('#gw-url');
    // Any edit invalidates a previous Test result — showing "Connection
    // successful" next to a URL that has since been retyped would be a lie.
    input?.addEventListener('input', () => {
      if (testResult) { testResult = null; render(); $('#gw-url')?.focus(); }
    });
    $('#gw-test')?.addEventListener('click', () => doTest());
    $('#gw-save')?.addEventListener('click', () => doSave());
    input?.addEventListener('keydown', (e) => { if (e.key === 'Enter') doTest(); });
  }

  function setBusy(id, on, label) {
    const b = $(id); if (!b) return;
    b.disabled = on;
    if (on) { b.dataset.prev = b.textContent; b.textContent = label; }
    else if (b.dataset.prev) { b.textContent = b.dataset.prev; }
  }

  async function doTest() {
    if (busy) return;
    busy = true; setBusy('#gw-test', true, 'Testing…');
    try {
      testResult = await api('test', { url: $('#gw-url')?.value || '' });
    } catch (e) {
      testResult = { reachable: false, authenticated: false,
                     detail: e.message || 'Test failed.' };
    } finally {
      busy = false; render();
    }
  }

  async function doSave() {
    if (busy) return;
    const url = $('#gw-url')?.value || '';
    busy = true; setBusy('#gw-save', true, 'Saving…');
    try {
      const r = await api('save', { url });
      if (!r.ok) {
        testResult = { reachable: false, authenticated: false, detail: r.detail };
      } else {
        testResult = { reachable: true, authenticated: false, detail: r.detail };
        // Switching gateways clears the license (a sign-in from one deployment
        // is not valid at another), so every surface that shows account or
        // connection state is now stale. Refresh them rather than leaving the
        // rest of the app showing the previous gateway's world.
        window.__kryexReloadAccount?.();
        window.__kryexReloadConnections?.();
      }
      await load();
    } catch (e) {
      testResult = { reachable: false, authenticated: false,
                     detail: e.message || 'Could not save.' };
      render();
    } finally {
      busy = false;
    }
  }

  window.addEventListener('kryex:settings-section-shown', (e) => {
    if (e.detail?.section !== 'gateway') return;
    testResult = null;
    load();
  });
  window.__kryexReloadGateway = load;
})();
