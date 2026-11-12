/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — network status and plain-language network errors.

   • window.__kryexFriendlyError(text) — turns a raw socket error that slipped
     through ("<urlopen error [Errno 11001] getaddrinfo failed>", "[WinError
     10061] …", "Request timed out …") into one sentence a person understands.
     Anything that isn't a network error comes back unchanged.
   • window.__kryexCleanBody(body) — the same for a backend response body's
     error / detail / message / reason fields. bridge.js runs every response
     through it, so no page can show a raw socket error even if the backend
     missed one.
   • Toasts get the same treatment.
   • A slim "You're offline" bar while the machine has no connection; when it
     comes back the bar says so briefly and `kryex:online` fires, so open pages
     reload themselves (no manual Try again needed).
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const UNMISTAKABLE = [
    'urlopen error', 'getaddrinfo', 'winerror 100', 'winerror 1100', 'errno 1100', 'connection refused',
    'actively refused', 'network is unreachable', 'no route to host', 'name or service not known',
    'nodename nor servname', 'temporary failure in name resolution', 'certificate_verify_failed',
    'connection reset', 'remote end closed connection', 'remotedisconnected', 'connection aborted',
    'request timed out', 'read timed out', 'connect timed out', 'stalled with no data', 'max retries exceeded',
    'failed to establish a new connection', 'tunnel connection failed', 'failed to fetch', 'net::err_',
  ];
  const KIND = [
    ['dns', ['getaddrinfo', 'errno 1100', 'winerror 1100', 'name or service not known', 'nodename nor servname', 'temporary failure in name resolution', 'net::err_name_not_resolved']],
    ['refused', ['connection refused', 'actively refused', 'winerror 10061', 'net::err_connection_refused']],
    ['unreachable', ['network is unreachable', 'no route to host', 'winerror 10051', 'winerror 10065', 'net::err_internet_disconnected', 'net::err_network_changed']],
    ['tls', ['certificate_verify_failed', 'ssl:', 'net::err_cert']],
    ['reset', ['connection reset', 'winerror 10054', 'remote end closed connection', 'remotedisconnected', 'connection aborted', 'net::err_connection_reset']],
    ['timeout', ['timed out', 'stalled with no data', 'winerror 10060', 'net::err_timed_out']],
  ];
  const OFFLINE = "You're offline — check your internet connection. Kryex will reconnect automatically.";

  function kindOf(text) {
    const t = String(text || '').toLowerCase();
    if (!t || !UNMISTAKABLE.some(p => t.includes(p)) && !/winerror 100\d\d|errno 11001/.test(t)) return null;
    for (const [k, pats] of KIND) if (pats.some(p => t.includes(p))) return k;
    return 'unreachable';
  }

  function friendly(text, target = 'Kryex Cloud') {
    const k = kindOf(text);
    if (!k) return text;
    if (!navigator.onLine && k !== 'tls') return OFFLINE;
    const msg = {
      dns: `Couldn't find ${target} — check your internet connection, VPN or DNS settings.`,
      refused: `${target} refused the connection — it may be down or the address may be wrong.`,
      unreachable: `Can't reach ${target} right now — check your internet connection.`,
      tls: `Couldn't make a secure connection to ${target}. A proxy, VPN or antivirus may be intercepting it.`,
      reset: `The connection to ${target} dropped. Try again in a moment.`,
      timeout: `${target} didn't respond in time. Your connection may be slow — try again in a moment.`,
    }[k];
    return msg.charAt(0).toUpperCase() + msg.slice(1);
  }

  function cleanBody(body) {
    if (!body || typeof body !== 'object') return body;
    for (const key of ['error', 'detail', 'message', 'reason']) {
      if (typeof body[key] === 'string' && kindOf(body[key])) body[key] = friendly(body[key]);
    }
    return body;
  }

  window.__kryexFriendlyError = friendly;
  window.__kryexCleanBody = cleanBody;
  window.__kryexIsNetworkError = (text) => !!kindOf(text);

  // Toasts: the last place a raw message could slip out.
  function wrapToast() {
    const t = window.__kryexToast;
    if (typeof t !== 'function' || t.__kxClean) return;
    const wrapped = function (message, opts) { return t.call(this, friendly(message), opts); };
    wrapped.__kxClean = true;
    window.__kryexToast = wrapped;
  }
  wrapToast();
  document.addEventListener('DOMContentLoaded', wrapToast);

  // ── offline bar ─────────────────────────────────────────────────────────
  let bar = null, hideTimer = null;
  function ensureBar() {
    if (bar) return bar;
    bar = document.createElement('div');
    bar.className = 'kx-netbar';
    bar.setAttribute('role', 'status');
    bar.setAttribute('aria-live', 'polite');
    bar.hidden = true;
    document.body.appendChild(bar);
    return bar;
  }
  function showOffline() {
    const b = ensureBar();
    clearTimeout(hideTimer);
    b.className = 'kx-netbar offline';
    b.innerHTML = '<span class="kx-netbar-dot"></span>You’re offline. Kryex will reconnect and pick up where it left off.';
    b.hidden = false;
    document.documentElement.classList.add('kx-offline');
  }
  function showBackOnline() {
    const b = ensureBar();
    b.className = 'kx-netbar online';
    b.innerHTML = '<span class="kx-netbar-dot"></span>Back online.';
    b.hidden = false;
    document.documentElement.classList.remove('kx-offline');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => { b.hidden = true; }, 2500);
    window.dispatchEvent(new CustomEvent('kryex:online'));
  }
  window.addEventListener('offline', showOffline);
  window.addEventListener('online', showBackOnline);
  const boot = () => { if (!navigator.onLine) showOffline(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
