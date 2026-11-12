/* Kryex Code — interface language (i18n).

   One dictionary per language in prototype/locales/<code>.js (each sets window.__kryexLocales[code]); en-US is the
   master and the fallback for any key a locale lacks, so a missing string can never blank the UI. Loaded first
   among the app scripts so every later script can call window.__kryexI18n.t().

   Static markup is translated through attributes applied here, on load and again on every language change:
     data-i18n="key"             → textContent        data-i18n-title="key"       → title
     data-i18n-placeholder="key" → placeholder        data-i18n-tip="key"         → data-tip (the app's tooltips)
     data-i18n-aria="key"        → aria-label
   Scripts that build their own markup read t() when they render and re-render on 'kryex:locale-changed'.

   Switching never reloads the app: the new dictionary is loaded as a <script>, applied in place, remembered on this
   device (localStorage), announced to every script, mirrored to <html lang data-dir>, and sent with each chat turn so the
   agent answers in the same language (ui_language in /code/chat; code and commands stay as they are). The dictionary
   is loaded with a timeout and the UI stays on the previous language if a file fails, so a bad file cannot hang the app. */
(() => {
  'use strict';
  const LS_KEY = 'kryex.lang';
  const DEFAULT = 'en-US';
  const LOAD_TIMEOUT_MS = 8000;

  /** The languages Kryex Code ships. native: the name as its speakers write it; english: for the second line of the
      picker and for the agent's instructions; dir: text direction. Keep in sync with prototype/locales/. */
  const LANGS = [
    { code: 'en-US', native: 'English (United States)', english: 'English (United States)' },
    { code: 'es-ES', native: 'Español (España)', english: 'Spanish (Spain)' },
    { code: 'es-419', native: 'Español (Latinoamérica)', english: 'Spanish (Latin America)' },
    { code: 'pt-BR', native: 'Português (Brasil)', english: 'Portuguese (Brazil)' },
    { code: 'fr-FR', native: 'Français (France)', english: 'French (France)' },
    { code: 'de-DE', native: 'Deutsch (Deutschland)', english: 'German (Germany)' },
    { code: 'it-IT', native: 'Italiano (Italia)', english: 'Italian (Italy)' },
    { code: 'nl-NL', native: 'Nederlands', english: 'Dutch' },
    { code: 'pl-PL', native: 'Polski', english: 'Polish' },
    { code: 'sv-SE', native: 'Svenska', english: 'Swedish' },
    { code: 'da-DK', native: 'Dansk', english: 'Danish' },
    { code: 'fi-FI', native: 'Suomi', english: 'Finnish' },
    { code: 'nb-NO', native: 'Norsk bokmål', english: 'Norwegian Bokmål' },
    { code: 'ru-RU', native: 'Русский', english: 'Russian' },
    { code: 'uk-UA', native: 'Українська', english: 'Ukrainian' },
    { code: 'tr-TR', native: 'Türkçe', english: 'Turkish' },
    { code: 'ar-SA', native: 'العربية', english: 'Arabic', dir: 'rtl' },
    { code: 'hi-IN', native: 'हिन्दी (भारत)', english: 'Hindi (India)' },
    { code: 'bn-BD', native: 'বাংলা', english: 'Bangla' },
    { code: 'mr-IN', native: 'मराठी', english: 'Marathi' },
    { code: 'gu-IN', native: 'ગુજરાતી', english: 'Gujarati' },
    { code: 'ta-IN', native: 'தமிழ்', english: 'Tamil' },
    { code: 'te-IN', native: 'తెలుగు', english: 'Telugu' },
    { code: 'kn-IN', native: 'ಕನ್ನಡ', english: 'Kannada' },
    { code: 'ml-IN', native: 'മലയാളം', english: 'Malayalam' },
    { code: 'id-ID', native: 'Indonesia (Indonesia)', english: 'Indonesian (Indonesia)' },
    { code: 'vi-VN', native: 'Tiếng Việt', english: 'Vietnamese' },
    { code: 'th-TH', native: 'ไทย', english: 'Thai' },
    { code: 'fil-PH', native: 'Filipino', english: 'Filipino' },
    { code: 'sw-KE', native: 'Kiswahili', english: 'Swahili' },
    { code: 'ja-JP', native: '日本語 (日本)', english: 'Japanese (Japan)' },
    { code: 'ko-KR', native: '한국어 (대한민국)', english: 'Korean (South Korea)' },
    { code: 'zh-CN', native: '中文（简体）', english: 'Chinese (Simplified)' },
    { code: 'zh-TW', native: '中文（繁體）', english: 'Chinese (Traditional)' },
  ];
  const BY_CODE = new Map(LANGS.map((l) => [l.code, l]));
  const dicts = () => (window.__kryexLocales = window.__kryexLocales || {});

  let current = DEFAULT;
  const listeners = new Set();

  /** The languages the Browser pane asks websites for, Chrome-style: the language, its base, then English as the
      fallback websites expect ("zh-CN,zh,en-US,en"; Electron adds the q-values when it builds Accept-Language). */
  function acceptLanguages(code) {
    const c = code || current;
    if (c === 'en-US') return 'en-US,en';
    const base = c.split('-')[0];
    return [...new Set([c, base, 'en-US', 'en'])].join(',');
  }
  /** The Browser pane follows the interface language: Accept-Language now, and the app's own locale (navigator.language
      on pages) from the next launch, which main.js reads from the saved setting. */
  function syncBrowser(code) {
    try { const r = window.kryex?.browser?.setLanguage?.({ list: acceptLanguages(code), code: code || current }); if (r?.catch) r.catch(() => {}); } catch {}
  }
  /** The best shipped language for a BCP-47 tag ("de", "de-AT" → de-DE; "es-MX" → es-419; "pt" → pt-BR). */
  function match(tag) {
    if (!tag) return null;
    const t = String(tag).replace('_', '-');
    if (BY_CODE.has(t)) return t;
    const base = t.split('-')[0].toLowerCase();
    if (base === 'es') return /-(ES|EA|IC)$/i.test(t) ? 'es-ES' : 'es-419';
    if (base === 'zh') return /-(TW|HK|MO|Hant)/i.test(t) ? 'zh-TW' : 'zh-CN';
    if (base === 'no' || base === 'nn') return 'nb-NO';
    const hit = LANGS.find((l) => l.code.split('-')[0] === base);
    return hit ? hit.code : null;
  }
  function saved() { try { return localStorage.getItem(LS_KEY) || ''; } catch { return ''; } }
  function remember(code) { try { localStorage.setItem(LS_KEY, code); } catch {} }
  function initial() { return (BY_CODE.has(saved()) && saved()) || match(navigator.language) || DEFAULT; }

  /** Loads a locale's dictionary as a script (works from file:// and http alike). Resolves false on failure/timeout. */
  function load(code) {
    if (dicts()[code]) return Promise.resolve(true);
    return new Promise((resolve) => {
      const s = document.createElement('script');
      const base = (document.currentScript?.src || [...document.scripts].find((x) => /\/js\/i18n\.js/.test(x.src))?.src || '').replace(/js\/i18n\.js.*$/, '');
      s.src = `${base}locales/${encodeURIComponent(code)}.js?v=4`;
      let done = false;
      const finish = (ok) => { if (done) return; done = true; clearTimeout(timer); resolve(ok && !!dicts()[code]); };
      const timer = setTimeout(() => finish(false), LOAD_TIMEOUT_MS);
      s.onload = () => finish(true);
      s.onerror = () => { s.remove(); finish(false); };
      document.head.appendChild(s);
    });
  }

  function format(str, vars) {
    if (!vars) return str;
    return str.replace(/\{([a-zA-Z0-9_]+)\}/g, (m, k) => (k in vars && vars[k] != null ? String(vars[k]) : m));
  }
  /** The string for `key` in the current language, English if the locale lacks it, the key itself if nobody has it. */
  function t(key, vars) {
    const d = dicts();
    const v = (d[current] && d[current][key]) ?? (d[DEFAULT] && d[DEFAULT][key]);
    return format(v == null ? key : v, vars);
  }
  function has(key) { const d = dicts(); return !!((d[current] && key in d[current]) || (d[DEFAULT] && key in d[DEFAULT])); }

  /** Applies data-i18n* attributes under `root` (the whole document by default). */
  function apply(root = document) {
    const scope = root.querySelectorAll ? root : document;
    const set = (sel, fn) => scope.querySelectorAll(sel).forEach(fn);
    // In English the markup's own text is kept (it may carry details the dictionary doesn't, e.g. "(Ctrl+J)" in a
    // tooltip); the original is remembered the first time so switching back restores it exactly.
    const pick = (el, kind, key, cur) => { const o = el.__kxOrig || (el.__kxOrig = {}); if (!(kind in o)) o[kind] = cur; return current === DEFAULT ? o[kind] : t(key); };
    set('[data-i18n]', (el) => { let v = pick(el, 'text', el.dataset.i18n, el.textContent); if (el.dataset.i18nPlain) v = v.replace(/…$/, ''); if (el.textContent !== v) el.textContent = v; });
    set('[data-i18n-title]', (el) => el.setAttribute('title', pick(el, 'title', el.dataset.i18nTitle, el.getAttribute('title') || '')));
    set('[data-i18n-placeholder]', (el) => el.setAttribute('placeholder', pick(el, 'placeholder', el.dataset.i18nPlaceholder, el.getAttribute('placeholder') || '')));
    set('[data-i18n-tip]', (el) => el.setAttribute('data-tip', pick(el, 'tip', el.dataset.i18nTip, el.getAttribute('data-tip') || '')));
    set('[data-i18n-aria]', (el) => el.setAttribute('aria-label', pick(el, 'aria', el.dataset.i18nAria, el.getAttribute('aria-label') || '')));
    const info = BY_CODE.get(current) || BY_CODE.get(DEFAULT);
    // The Settings row names the current language (the row is re-rendered whenever Settings opens).
    for (const id of ['lang-current-name', 'menu-language-current']) { const el = document.getElementById(id); if (el) el.textContent = info.native; }
    // Right-to-left languages: the text runs right-to-left (translated elements and the composer get dir="auto"),
    // but the layout itself is not mirrored — the app's panes, dock and popovers are designed left-to-right and a
    // mirrored shell is a separate project. <html data-dir> says which, for styles that want to know.
    const rtl = (info.dir || 'ltr') === 'rtl';
    set('[data-i18n]', (el) => { if (rtl) el.setAttribute('dir', 'auto'); else if (el.getAttribute('dir') === 'auto') el.removeAttribute('dir'); });
    const composer = document.getElementById('composer-input');
    if (composer && !composer.getAttribute('dir')) composer.setAttribute('dir', 'auto');
    if (root === document) {
      document.documentElement.lang = current;
      document.documentElement.dir = 'ltr';
      document.documentElement.dataset.dir = rtl ? 'rtl' : 'ltr';
      document.documentElement.dataset.lang = current;
      if (document.body) applyPhrases();
    }
  }

  /** Switches the interface language. Never throws; resolves true when the language is now active. */
  async function setLang(code, { silent = false } = {}) {
    if (!BY_CODE.has(code)) return false;
    if (code === current && dicts()[code]) { if (!silent) apply(); return true; }
    const ok = await load(code);
    if (!ok) {
      if (!silent) window.__kryexToast?.(t('lang.loadFailed', { language: BY_CODE.get(code).native }), { level: 'warn' });
      return false;
    }
    const prev = current;
    current = code;
    remember(code);
    try { apply(); } catch (e) { console.warn('[i18n] apply failed', e); }
    syncBrowser(code);
    const detail = { lang: code, prev, dir: BY_CODE.get(code).dir || 'ltr' };
    listeners.forEach((fn) => { try { fn(detail); } catch (e) { console.warn('[i18n] listener failed', e); } });
    window.dispatchEvent(new CustomEvent('kryex:locale-changed', { detail }));
    if (!silent && prev !== code) window.__kryexToast?.(t('lang.changed', { language: BY_CODE.get(code).native }), { level: 'info', duration: 2500 });
    return true;
  }

  /* ── Phrases: the rest of the interface, translated where it is drawn ──
     Scripts all over the app build their markup from English literals (the home dashboard, the sidebar, Settings
     pages, the composer's chips…). Rather than touching every renderer, the locale carries "p.<English text>" keys
     and this translator rewrites matching TEXT NODES (and placeholder/title/aria-label/data-tip attributes) as they
     appear: once over the page when the language changes, then through a MutationObserver for anything rendered
     later. A key may hold {x} parts ("Good evening, {name}") that are kept from the original. Content is never
     touched: chat cells, code, inputs' values and anything already translated through data-i18n are skipped. In
     English the observer is off and originals are restored, so English users pay nothing. */
  const SKIP = '.cell-assistant, .cell-user, .bubble, .md, pre, code, script, style, [contenteditable], [data-i18n], .kx-lang-item, .kx-lang-sheet, .sess-title, .email, .md-code, .tdiff, .terminal, .xterm, .browser-view, webview, .kx-findbar';
  const ATTRS = ['placeholder', 'title', 'aria-label', 'data-tip'];
  const origText = new WeakMap();   // text node -> its English
  const origAttr = new WeakMap();   // element -> { attr: English }
  let phraseExact = new Map(), phrasePatterns = [];
  function buildPhrases() {
    phraseExact = new Map(); phrasePatterns = [];
    const d = dicts()[current]; if (!d || current === DEFAULT) return;
    for (const k of Object.keys(d)) {
      if (!k.startsWith('p.')) continue;
      const en = k.slice(2), tr = d[k];
      if (!tr || tr === en) continue;
      if (en.includes('{')) {
        const names = []; const src = en.replace(/[.*+?^$()[\]|\\]/g, '\\$&').replace(/\\?\{([a-zA-Z0-9_]+)\\?\}/g, (_m, n) => { names.push(n); return '(.+?)'; });
        phrasePatterns.push({ re: new RegExp('^' + src + '$'), names, tr });
      } else phraseExact.set(en, tr);
    }
  }
  // Matching ignores how the source template wrapped a line: runs of whitespace (newlines + indentation) count as one
  // space, so a description written across two template lines still finds its phrase. Long descriptions are normal in
  // Settings, so the only cap is a sanity limit against walking huge text blocks.
  function phrase(text) {
    const trimmed = text.trim();
    if (!trimmed || trimmed.length > 1200) return null;
    const norm = trimmed.replace(/\s+/g, ' ');
    const lead = text.slice(0, text.indexOf(trimmed)), tail = text.slice(text.indexOf(trimmed) + trimmed.length);
    const hit = phraseExact.get(norm);
    if (hit) return lead + hit + tail;
    for (const p of phrasePatterns) {
      const m = p.re.exec(norm);
      if (m) { let out = p.tr; p.names.forEach((n, i) => { out = out.split('{' + n + '}').join(m[i + 1]); }); return lead + out + tail; }
    }
    return null;
  }
  const skipEl = (el) => !el || (el.closest && el.closest(SKIP));
  // origText holds { en, tr }: the English a node showed and what we last wrote. A value that is neither is new
  // content a renderer wrote into the same node (a counter, a status) — that becomes the node's English.
  function translateText(node) {
    if (!node || node.nodeType !== 3 || skipEl(node.parentElement)) return;
    let rec = origText.get(node);
    if (rec && node.nodeValue !== rec.en && node.nodeValue !== rec.tr) { origText.delete(node); rec = null; }
    const en = rec ? rec.en : node.nodeValue;
    if (current === DEFAULT) { if (rec && node.nodeValue !== en) node.nodeValue = en; return; }
    const out = phrase(en);
    if (out != null) { origText.set(node, { en, tr: out }); if (node.nodeValue !== out) node.nodeValue = out; }
    else if (rec && node.nodeValue !== en) { origText.set(node, { en, tr: en }); node.nodeValue = en; }   // the new language lacks this phrase
  }
  function translateAttrs(el) {
    if (!el || el.nodeType !== 1 || skipEl(el) || el.hasAttribute('data-i18n-title') || el.hasAttribute('data-i18n-placeholder') || el.hasAttribute('data-i18n-tip') || el.hasAttribute('data-i18n-aria')) return;
    let o = origAttr.get(el);
    for (const a of ATTRS) {
      if (!el.hasAttribute(a)) continue;
      // o[a] = { en, tr } like text nodes: a value that is neither is a NEW English value a renderer set — start over.
      const cur = el.getAttribute(a);
      if (o && o[a] && cur !== o[a].en && cur !== o[a].tr) delete o[a];
      const rec = o && o[a];
      const en = rec ? rec.en : cur;
      if (current === DEFAULT) { if (rec && cur !== en) { el.setAttribute(a, en); rec.tr = en; } continue; }
      const out = phrase(en);
      if (out != null) { if (!o) origAttr.set(el, (o = {})); o[a] = { en, tr: out }; if (cur !== out) el.setAttribute(a, out); }
      else if (rec && cur !== en) { rec.tr = en; el.setAttribute(a, en); }
    }
  }
  function translateTree(root) {
    if (!root) return;
    if (root.nodeType === 3) { translateText(root); return; }
    if (root.nodeType !== 1 || skipEl(root)) return;
    translateAttrs(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.nodeType === 1 && n.matches && n.matches(SKIP)) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    let n; while ((n = w.nextNode())) { if (n.nodeType === 3) translateText(n); else translateAttrs(n); }
  }
  let observer = null;
  function watchPhrases(on) {
    if (on && !observer) {
      observer = new MutationObserver((muts) => {
        for (const m of muts) {
          if (m.type === 'characterData') translateText(m.target);
          else if (m.type === 'attributes') translateAttrs(m.target);
          else m.addedNodes.forEach((n) => translateTree(n));
        }
      });
      observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    } else if (!on && observer) { observer.disconnect(); observer = null; }
  }
  function applyPhrases() {
    buildPhrases();
    watchPhrases(false);
    translateTree(document.body);
    watchPhrases(current !== DEFAULT);
  }
  window.__kryexI18nPhrase = phrase;   // tests and renderers that want the translated form of an English literal

  /* ── The language picker ("Choose your language") ── */
  let picker = null;
  function closePicker() { if (picker) { picker.remove(); picker = null; document.removeEventListener('keydown', onPickerKey, true); } }
  function onPickerKey(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePicker(); } }
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function openPicker() {
    closePicker();
    picker = document.createElement('div');
    picker.className = 'kx-sheet-overlay kx-lang-overlay';
    picker.innerHTML = `<div class="kx-sheet kx-sheet-wide kx-lang-sheet" role="dialog" aria-modal="true" aria-label="${esc(t('lang.choose'))}">
      <div class="kx-sheet-head"><h2>${esc(t('lang.choose'))}</h2><button type="button" class="btn btn-icon" data-sheet-close aria-label="${esc(t('c.close'))}"><svg class="ico ico-sm"><use href="#i-x"/></svg></button></div>
      <div class="kx-lang-search"><svg class="ico ico-sm"><use href="#i-search"/></svg><input type="text" class="kx-lang-input" placeholder="${esc(t('lang.search'))}" aria-label="${esc(t('lang.search'))}" spellcheck="false" autocomplete="off"></div>
      <div class="kx-sheet-body"><div class="kx-lang-grid" role="listbox"></div><div class="kx-lang-empty" hidden></div></div></div>`;
    const grid = picker.querySelector('.kx-lang-grid'), empty = picker.querySelector('.kx-lang-empty'), input = picker.querySelector('.kx-lang-input');
    const render = (q = '') => {
      const n = q.trim().toLowerCase();
      const rows = LANGS.filter((l) => !n || l.native.toLowerCase().includes(n) || l.english.toLowerCase().includes(n) || l.code.toLowerCase().includes(n));
      grid.innerHTML = rows.map((l) => `<button type="button" class="kx-lang-item${l.code === current ? ' on' : ''}" data-lang="${l.code}" role="option" aria-selected="${l.code === current}"><span class="kx-lang-native" lang="${l.code}" dir="${l.dir || 'ltr'}">${esc(l.native)}</span><span class="kx-lang-english">${esc(l.english)}</span>${l.code === current ? '<svg class="ico ico-sm kx-lang-check"><use href="#i-check"/></svg>' : ''}</button>`).join('');
      empty.hidden = rows.length > 0;
      if (!rows.length) empty.textContent = t('lang.noMatch', { query: q.trim() });
    };
    render();
    input.addEventListener('input', () => render(input.value));
    input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') closePicker(); if (e.key === 'Enter') { const first = grid.querySelector('.kx-lang-item'); if (first) first.click(); } });
    grid.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-lang]'); if (!b) return;
      const code = b.dataset.lang;
      grid.querySelectorAll('.kx-lang-item').forEach((x) => x.classList.toggle('busy', x === b));
      const ok = await setLang(code);
      if (ok) closePicker(); else render(input.value);
    });
    picker.addEventListener('mousedown', (e) => { if (e.target === picker) closePicker(); });
    picker.querySelector('[data-sheet-close]').addEventListener('click', closePicker);
    document.body.appendChild(picker);
    document.addEventListener('keydown', onPickerKey, true);
    input.focus();
    return picker;
  }
  // Settings → Appearance → Language (the row is part of the section's markup; the section re-renders when opened).
  document.addEventListener('click', (e) => {
    if (e.target.closest('#lang-change-btn')) { e.preventDefault(); openPicker(); return; }
    if (e.target.closest('#menu-language')) { e.preventDefault(); document.getElementById('account-menu')?.classList.remove('open'); openPicker(); }
  });
  const settingsContent = () => document.getElementById('settings-content');
  const hookSettings = () => { const sc = settingsContent(); if (!sc || sc.__kxI18n) return; sc.__kxI18n = true; new MutationObserver(() => apply(sc)).observe(sc, { childList: true, subtree: false }); };

  window.__kryexI18n = { t, has, apply, setLang, lang: () => current, info: (code) => BY_CODE.get(code || current) || null, langs: () => LANGS.slice(), match, acceptLanguages, openPicker, closePicker, onChange: (fn) => { listeners.add(fn); return () => listeners.delete(fn); }, DEFAULT };

  // Boot: English is always present (loaded by index.html before this file); the remembered language is applied as
  // soon as its dictionary arrives, without blocking the rest of the app.
  const boot = async () => {
    hookSettings();
    const want = initial();
    if (want !== DEFAULT) { const ok = await setLang(want, { silent: true }); if (!ok) { current = DEFAULT; remember(DEFAULT); } }
    apply();
    syncBrowser(current);   // the Browser pane starts in the interface language too
    window.__kryexI18nReady = true;
    window.dispatchEvent(new CustomEvent('kryex:locale-ready', { detail: { lang: current } }));
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { boot(); }, { once: true }); else boot();
})();
