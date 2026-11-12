/* Kryex Artifacts — frame shell.
   Loaded from kryex-artifact://app/shell.html inside a sandboxed iframe.
   The host app (prototype/js/artifacts.js) talks to it by postMessage:

     {type:'kx-partial', html, theme}  — the page so far, while the agent is
                                         still writing it. Shown without
                                         running its scripts.
     {type:'kx-full', html, theme}     — the finished page. Replaces this
                                         document so the page's own scripts
                                         run; the host reloads the frame for
                                         every later version.

   The frame tells the host {type:'kx-ready'} once it can receive. */
(function () {
  'use strict';
  const root = document.getElementById('kx-root');

  function setTheme(t) {
    if (t === 'dark' || t === 'light') document.documentElement.setAttribute('data-theme', t);
  }

  // The visible part of a page that may still be mid-tag: drop scripts
  // (they run on the final render), a trailing unfinished tag, and the
  // document wrapper if the model wrote a full document.
  function partialBody(html) {
    let s = String(html || '');
    const body = s.match(/<body[^>]*>([\s\S]*)/i);
    if (body) s = body[1];
    else s = s.replace(/<!doctype[^>]*>/i, '').replace(/<\/?html[^>]*>/gi, '').replace(/<head[\s\S]*?<\/head>/i, '');
    s = s.replace(/<script[\s\S]*?(<\/script>|$)/gi, '');
    s = s.replace(/<[^>]*$/, '');
    return s;
  }

  function fullDocument(html, theme) {
    let s = String(html || '');
    const kitCss = '<link rel="stylesheet" href="kit.css">';
    const kitJs = '<script src="kit.js"><\/script>';
    const th = theme === 'dark' || theme === 'light' ? theme : '';
    if (/<html[\s>]/i.test(s)) {
      if (th && !/<html[^>]*data-theme=/i.test(s)) s = s.replace(/<html/i, `<html data-theme="${th}"`);
      s = /<head[^>]*>/i.test(s) ? s.replace(/<head[^>]*>/i, (m) => m + kitCss) : s.replace(/<html[^>]*>/i, (m) => m + '<head>' + kitCss + '</head>');
      s = /<\/body>/i.test(s) ? s.replace(/<\/body>/i, kitJs + '</body>') : s + kitJs;
      if (!/^\s*<!doctype/i.test(s)) s = '<!doctype html>' + s;
      return s;
    }
    return '<!doctype html><html' + (th ? ` data-theme="${th}"` : '') + '><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">' +
      kitCss + '</head><body>' + s + kitJs + '</body></html>';
  }

  let pending = 0;
  // Follow the newest part while the page is being written, unless the
  // person scrolled up to read something.
  let follow = true, lastY = 0;
  window.addEventListener('scroll', () => {
    const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 40;
    if (window.scrollY < lastY && !atBottom) follow = false;
    else if (atBottom) follow = true;
    lastY = window.scrollY;
  }, { passive: true });
  window.addEventListener('message', (e) => {
    if (e.source !== window.parent || !e.data || typeof e.data !== 'object') return;
    const m = e.data;
    if (m.type === 'kx-partial') {
      setTheme(m.theme);
      // Coalesce bursts into one paint.
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(() => {
        root.innerHTML = partialBody(m.html) || root.innerHTML;
        try { window.kx && window.kx.render(); } catch (_) {}
        if (follow) { window.scrollTo(0, document.documentElement.scrollHeight); lastY = window.scrollY; }
      });
    } else if (m.type === 'kx-full') {
      // document.open keeps this window's globals, so let the kit load
      // fresh for the new document instead of skipping itself.
      cancelAnimationFrame(pending);       // a live-preview paint still queued would overwrite the page
      setTheme(m.theme);
      root.innerHTML = partialBody(m.html);
      try { window.kx && window.kx.render(); } catch (_) {}
      follow = false;
      window.scrollTo(0, 0);
      requestAnimationFrame(() => window.scrollTo(0, 0));
    }
  });

  window.parent.postMessage({ type: 'kx-ready', gen: new URLSearchParams(location.search).get('t') || '' }, '*');
})();
