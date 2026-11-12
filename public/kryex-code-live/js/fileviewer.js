/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — File viewer panel.

   Opened by clicking any file path already linkified in the transcript
   (stream.js's openPath()) — shows the file's full raw content in the
   dock, syntax-highlighted with per-depth bracket coloring, editable in
   place (Save/Cancel), live-refreshing if the agent edits the same file
   while the panel is open (file_diff SSE event → stream.js → here), plus
   a persistent "Explorer" sidebar of everything this session's agent has
   touched and a VS-Code-style tab strip for files opened in this pane —
   opening the explorer or switching files never discards what was already
   open (the earlier single-body tree/file swap did exactly that).

   No editor/highlighting LIBRARY dependency on purpose — this codebase has
   none (CodeMirror/Monaco/Prism would be real new weight), so highlighting
   here is a small hand-rolled single-pass tokenizer. Less complete than a
   real language server, more than enough for "clearly, premium-ly
   presented code" without risking the "must not crash on lighter
   machines" requirement.

   No-ops entirely outside Electron, same convention as workspace.js — its
   only caller (stream.js's openPath) is itself a no-op outside Electron.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const HAS_HOST = typeof window.kryex !== 'undefined';
  if (!HAS_HOST) return;

  const $  = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const pathEl    = $('#fv-path');
  const bodyEl    = $('#fv-body');
  const tabsEl    = $('#fv-tabs');
  const sidebarEl = $('#fv-sidebar');
  const sidebarBtn = $('#fv-sidebar-btn');
  const sidebarResizer = $('#fv-sidebar-resizer');
  const searchBtn = $('#fv-search-btn');
  const copyBtn   = $('#fv-copy-btn');
  const openinBtn = $('#fv-openin-btn');
  const editBtn   = $('#fv-edit-btn');
  const searchBar   = $('#fv-search-bar');
  const searchInput = $('#fv-search-input');
  const searchCount = $('#fv-search-count');
  const searchPrev  = $('#fv-search-prev');
  const searchNext  = $('#fv-search-next');
  const searchClose = $('#fv-search-close');
  const openinMenu  = $('#fv-openin-menu');
  const moreBtn   = $('#fv-more-btn');
  const moreMenu  = $('#fv-more-menu');
  const seltip    = $('#fv-seltip');
  const titleIco  = $('#fv-title-ico');
  const dirtyEl   = $('#fv-dirty');
  const hunkNav   = $('#fv-hunknav');
  const hunkStat  = $('#fv-hunkstat');
  const hunkPrev  = $('#fv-hunk-prev');
  const hunkNext  = $('#fv-hunk-next');
  const reloadBtn = $('#fv-reload-btn');
  if (!pathEl || !bodyEl) return;   // markup missing — nothing to wire

  /* Header identity — the file's REAL language logo (python/java/db/…) from
     the shared __kryexFileIcon, so the pane header, the explorer tree and a
     chat attachment all show the same mark for the same file. Falls back to
     the generic glyph when attachments.js hasn't loaded. */
  function setTitle(path, label) {
    pathEl.textContent = label ?? baseName(path);
    pathEl.title = path || '';
    if (!titleIco) return;
    if (!path) { titleIco.innerHTML = '<svg class="ico ico-sm"><use href="#i-file"/></svg>'; return; }
    try {
      titleIco.innerHTML = fileIco(path, 16);
    } catch {
      titleIco.innerHTML = '<svg class="ico ico-sm"><use href="#i-file"/></svg>';
    }
  }
  // Dirty marker — the VS Code convention: a dot that means "edited, unsaved".
  function setDirty(on) { dirtyEl?.classList.toggle('on', !!on); }

  /* View options (the ⋯ menu's "View" part), remembered per machine: the file tree's side, word wrap, tab size,
     font size and preview tabs. */
  const FV_VIEW_LS = 'kryexFvView';
  const FV_VIEW_DEFAULT = { treeSide: 'left', wrap: false, tabSize: 4, fontSize: 13, preview: true };
  let fvView = { ...FV_VIEW_DEFAULT };
  try { fvView = { ...FV_VIEW_DEFAULT, ...(JSON.parse(localStorage.getItem(FV_VIEW_LS) || '{}') || {}) }; } catch {}
  function saveFvView() { try { localStorage.setItem(FV_VIEW_LS, JSON.stringify(fvView)); } catch {} }
  function applyFvView() {
    sidebarEl?.closest('.fv-shell')?.classList.toggle('tree-right', fvView.treeSide === 'right');
    bodyEl.classList.toggle('fv-wrap', !!fvView.wrap);
    bodyEl.style.setProperty('--fv-tab', String(fvView.tabSize));
    bodyEl.style.setProperty('--fv-fs', `${fvView.fontSize}px`);
  }
  applyFvView();

  // Tabs: every file opened in this pane instance stays open (like a real
  // editor) until explicitly closed. `tabs` caches each one's last-known
  // content so switching between already-open tabs doesn't need a refetch;
  // `tabOrder` is the strip's left-to-right order (append-on-first-open,
  // stable after that — VS Code doesn't reorder on reactivation either).
  const tabs = new Map();   // path -> { repoRoot, content }
  let tabOrder = [];
  let activePath = '';
  let editing = false;
  let sidebarOpen = false;
  let searchMatches = [];
  let searchIdx = -1;
  let openToken = 0;          // guards against a slow read resolving after a newer open

  function baseName(p) {
    return String(p || '').replace(/\\/g, '/').split('/').filter(Boolean).pop() || p;
  }
  // The compact file-type marks (file-icons.js), with the generic glyph if that script isn't there.
  function fileIco(path, size = 16) {
    return window.__kryexSmallFileIcon
      ? window.__kryexSmallFileIcon(path, size)
      : '<svg class="ico ico-xs"><use href="#i-file"/></svg>';
  }
  function folderIco(open) {
    return window.__kryexSmallFolderIcon
      ? window.__kryexSmallFolderIcon(open, 16)
      : '<svg class="ico ico-xs"><use href="#i-folder"/></svg>';
  }
  const IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp|bmp|ico|svg|avif|tiff?)$/i;
  const isImagePath = (p) => IMAGE_EXT_RE.test(String(p || ''));
  // Markdown opens as a rendered preview; documents open in the read-only document views (doc_preview.py).
  // Not .key/.pages/.numbers/.rtf: .key is far more often a private key than a Keynote deck, and those stay text.
  const MD_EXT_RE = /\.(md|markdown|mdown|mkd)$/i;
  const DOC_EXT_RE = /\.(pdf|docx|docm|dotx|xlsx|xlsm|xltx|pptx|pptm|ppsx|potx|doc|xls|ppt|odt|ods|odp)$/i;
  const isMdPath = (p) => MD_EXT_RE.test(String(p || ''));
  const isDocPath = (p) => DOC_EXT_RE.test(String(p || ''));
  function normPath(p) { return String(p || '').replace(/\\/g, '/').replace(/\/+$/, ''); }
  function dirName(p) {
    const m = String(p || '').match(/^(.*)[\\/][^\\/]+$/);
    return m ? m[1] : p;
  }
  function samePath(a, b) {
    const na = normPath(a), nb = normPath(b);
    return !!na && !!nb && (na === nb || na.endsWith('/' + nb) || nb.endsWith('/' + na));
  }
  function findOpenTabPath(path) {
    if (tabs.has(path)) return path;
    return tabOrder.find(p => samePath(p, path));
  }
  function emptyStateHtml() {
    const proj = typeof projectFor === 'function' ? projectFor(window.__kryexConvStore?.active?.()) : null;
    return `<div class="empty-state">
      <div class="glyph-lg"><svg class="ico ico-lg"><use href="#i-file"/></svg></div>
      <h3>No file open</h3><p>${proj
        ? 'Pick a file in the explorer, or click a file path in the conversation, to view it here.'
        : 'Click a file path in the conversation to view it here.'}</p>
    </div>`;
  }
  // The backend refuses files over its viewer limit with "File too large to
  // view (N bytes, max M)". Say THAT (it used to claim the file "may have been
  // deleted or moved" and drop it from the tree). Returns true when handled.
  function tooLargeNotice(err, key) {
    const m = /too large to view \((\d+) bytes/i.exec(String(err || ''));
    if (!m) return false;
    const mb = (Number(m[1]) / 1048576).toFixed(1);
    bodyEl.innerHTML = fileNoticeHtml('Too large to show here',
      `This file is ${mb} MB — bigger than the viewer shows. Open it in your editor instead.`, key);
    return true;
  }

  // Same visual language as emptyStateHtml — a genuine read failure (file
  // deleted/moved, or found nowhere at all). `pathText` is optional so the
  // simple "no path even given" case isn't forced to show an empty caption.
  function fileNoticeHtml(title, message, pathText) {
    return `<div class="empty-state">
      <div class="glyph-lg"><svg class="ico ico-lg"><use href="#i-file"/></svg></div>
      <h3>${esc(title)}</h3><p>${esc(message)}</p>
      ${pathText ? `<p class="fv-notice-path">${esc(pathText)}</p>` : ''}
    </div>`;
  }
  // The consent gate for a file the search fallback found OUTSIDE the
  // project (see apiFindByName / handle_file_find's in_repo flag). This is
  // shown INSTEAD of reading — nothing is fetched until the user explicitly
  // clicks through, because a file at this point was never touched by any
  // real tool call in the conversation, only located by searching the
  // user's machine outside their project entirely.
  function outsideRepoConfirmHtml(name, pathText) {
    return `<div class="empty-state">
      <div class="glyph-lg"><svg class="ico ico-lg"><use href="#i-external"/></svg></div>
      <h3>This file is outside your project</h3>
      <p>${esc(name)} was found outside your working directory. Opening it won't touch your project, but it's a location the agent doesn't otherwise read from.</p>
      <p class="fv-notice-path">${esc(pathText)}</p>
      <button class="btn btn-outline btn-sm" data-fv-outside="read">Read anyway</button>
    </div>`;
  }

  /* ── API ───────────────────────────────────────────────────────────── */
  async function apiRead(path, repoRoot) {
    const { body } = await window.__rpc('POST', '/code/file/read',
      { repo_path: repoRoot || window.__kryexWorkspacePath || '', path });
    return body;
  }
  // Reads a tab's file into the tab: an image becomes an image view (never its bytes as text), anything else its text.
  // Same result shape as apiRead ({error} on failure) so every caller handles both the same way.
  async function readInto(key, repoRoot) {
    const tab = tabs.get(key);
    if (isImagePath(key)) {
      const { body } = await window.__rpc('POST', '/code/files/image',
        { root: repoRoot || window.__kryexWorkspacePath || '', path: key });
      if (!body?.ok) return { error: body?.error || 'File not found' };
      if (tab) { tab.kind = 'image'; tab.image = body; tab.content = ''; }
      return {};
    }
    if (isDocPath(key)) {
      const { body } = await window.__rpc('POST', '/code/files/preview',
        { root: repoRoot || window.__kryexWorkspacePath || '', path: key });
      // Not previewable (old format, locked) is still a document tab with an explanation; missing / too large are errors.
      if (!body?.ok && !body?.unsupported && !body?.locked) return { error: body?.error || 'File not found' };
      if (tab) {
        if (tab.doc?.mtime !== body?.mtime) tab.pdfPages = {};          // the file changed: rendered pages are stale
        tab.kind = 'doc'; tab.doc = body; tab.content = '';
      }
      return {};
    }
    const res = await apiRead(key, repoRoot);
    if (!res?.error && tab) tab.content = res.content || '';
    return res || {};
  }
  async function apiWrite(path, content, repoRoot) {
    const { body } = await window.__rpc('POST', '/code/file/write',
      { repo_path: repoRoot || window.__kryexWorkspacePath || '', path, content });
    return body;
  }
  // The fallback for a bare filename (no directory) that doesn't resolve
  // directly — the model naming a real file in prose without a path is the
  // common case this exists for. Searches the actual repo on disk rather
  // than guessing; see handle_file_find in code_agent.py.
  async function apiFindByName(name, repoRoot) {
    const { body } = await window.__rpc('POST', '/code/file/find',
      { repo_path: repoRoot || window.__kryexWorkspacePath || '', name });
    return body;
  }

  /* ── Lightweight hand-rolled tokenizer ────────────────────────────────
     One linear pass — comments/strings/numbers/keywords/function-calls,
     plus a bracket-depth counter cycling through 6 colors so nesting is
     readable at a glance. Per-extension rule table, generic fallback for
     anything unrecognized. Files over the cap render as plain escaped text
     (still fully readable/editable) rather than risk a slow tokenize pass
     on a huge file on a lower-spec machine. */
  const HIGHLIGHT_CHAR_CAP = 300_000;
  const LANG_BY_EXT = {
    js: 'c-like', jsx: 'c-like', mjs: 'c-like', cjs: 'c-like', ts: 'c-like', tsx: 'c-like',
    java: 'c-like', c: 'c-like', h: 'c-like', cpp: 'c-like', hpp: 'c-like',
    cs: 'c-like', go: 'c-like', rs: 'c-like', php: 'c-like', swift: 'c-like', kt: 'c-like',
    json: 'json', jsonl: 'json', py: 'python', ipynb: 'python', css: 'css', scss: 'css', less: 'css',
    html: 'html', htm: 'html', xml: 'html', svg: 'html',
    sql: 'sql', yml: 'yaml', yaml: 'yaml',
    sh: 'bash', bash: 'bash', zsh: 'bash', ps1: 'bash',
  };
  const LANG_RULES = {
    'c-like': { line: '//', block: ['/*', '*/'], str: ['"', "'", '`'] },
    'python': { line: '#',  block: null,          str: ['"""', "'''", '"', "'"] },
    'css':    { line: null, block: ['/*', '*/'],  str: ['"', "'"] },
    'html':   { line: null, block: ['<!--', '-->'], str: ['"', "'"] },
    'json':   { line: null, block: null,          str: ['"'] },
    // SQL is case-insensitive by convention (SELECT/select both valid) —
    // the keyword lookup below lower-cases before checking this table for
    // exactly that reason, unlike every other language here.
    'sql':    { line: '--', block: ['/*', '*/'],  str: ["'", '"'] },
    'yaml':   { line: '#',  block: null,          str: ['"', "'"] },
    'bash':   { line: '#',  block: null,          str: ['"', "'"] },
    'plain':  { line: null, block: null,          str: [] },
  };
  const KEYWORDS = {
    'c-like': new Set(['function', 'const', 'let', 'var', 'return', 'if', 'else', 'for', 'while', 'do',
      'switch', 'case', 'default', 'break', 'continue', 'class', 'extends', 'new', 'this', 'super',
      'import', 'export', 'from', 'async', 'await', 'try', 'catch', 'finally', 'throw', 'typeof',
      'instanceof', 'public', 'private', 'protected', 'static', 'void', 'null', 'true', 'false',
      'undefined', 'interface', 'implements', 'enum', 'namespace', 'using', 'struct']),
    'python': new Set(['def', 'return', 'if', 'elif', 'else', 'for', 'while', 'break', 'continue',
      'class', 'import', 'from', 'as', 'try', 'except', 'finally', 'raise', 'with', 'pass', 'lambda',
      'yield', 'async', 'await', 'global', 'nonlocal', 'None', 'True', 'False', 'and', 'or', 'not',
      'in', 'is', 'self']),
    // Matched case-insensitively — see the `sqlCi` flag threaded through
    // tokenizeToHtml below. Covers DML/DDL/clauses/types/booleans, the
    // vocabulary that actually shows up in generated queries.
    'sql': new Set(['select', 'from', 'where', 'insert', 'into', 'values', 'update', 'set', 'delete',
      'create', 'table', 'alter', 'drop', 'index', 'view', 'join', 'inner', 'left', 'right', 'outer',
      'on', 'group', 'by', 'order', 'having', 'limit', 'offset', 'union', 'all', 'distinct', 'as',
      'and', 'or', 'not', 'in', 'is', 'null', 'like', 'between', 'exists', 'case', 'when', 'then',
      'else', 'end', 'primary', 'key', 'foreign', 'references', 'default', 'unique', 'constraint',
      'int', 'integer', 'varchar', 'char', 'text', 'boolean', 'date', 'datetime', 'timestamp',
      'float', 'decimal', 'true', 'false', 'with', 'cascade']),
    'yaml': new Set(['true', 'false', 'null', 'yes', 'no']),
    'bash': new Set(['if', 'then', 'else', 'elif', 'fi', 'for', 'while', 'do', 'done', 'case', 'esac',
      'function', 'return', 'exit', 'break', 'continue', 'export', 'local', 'echo', 'read', 'in']),
  };
  const BRACKET_OPEN  = { '(': 1, '[': 1, '{': 1 };
  const BRACKET_CLOSE = { ')': 1, ']': 1, '}': 1 };
  const BRACKET_DEPTHS = 6;

  function detectLang(path) {
    const ext = (path.split('.').pop() || '').toLowerCase();
    return LANG_BY_EXT[ext] || 'plain';
  }
  function tokenizeToHtml(text, lang) {
    const rules = LANG_RULES[lang] || LANG_RULES.plain;
    const KW = KEYWORDS[lang];
    const isIdentStart = (c) => /[A-Za-z_$]/.test(c);
    const isIdentPart  = (c) => /[A-Za-z0-9_$]/.test(c);
    let out = '', i = 0, depth = 0;
    const n = text.length;
    while (i < n) {
      const c = text[i];
      if (rules.line && text.startsWith(rules.line, i)) {
        let j = text.indexOf('\n', i); if (j === -1) j = n;
        out += `<span class="tok-com">${esc(text.slice(i, j))}</span>`;
        i = j; continue;
      }
      if (rules.block && text.startsWith(rules.block[0], i)) {
        let j = text.indexOf(rules.block[1], i + rules.block[0].length);
        j = j === -1 ? n : j + rules.block[1].length;
        out += `<span class="tok-com">${esc(text.slice(i, j))}</span>`;
        i = j; continue;
      }
      const quote = rules.str.find(q => text.startsWith(q, i));
      if (quote) {
        let j = i + quote.length;
        while (j < n) {
          if (quote.length === 1 && text[j] === '\\') { j += 2; continue; }
          if (text.startsWith(quote, j)) { j += quote.length; break; }
          j++;
        }
        out += `<span class="tok-str">${esc(text.slice(i, j))}</span>`;
        i = j; continue;
      }
      if (/[0-9]/.test(c) && !isIdentPart(text[i - 1] || '')) {
        let j = i; while (j < n && /[0-9a-fA-Fx.]/.test(text[j])) j++;
        out += `<span class="tok-num">${esc(text.slice(i, j))}</span>`;
        i = j; continue;
      }
      if (isIdentStart(c)) {
        let j = i + 1; while (j < n && isIdentPart(text[j])) j++;
        const word = text.slice(i, j);
        let k = j; while (k < n && /[ \t]/.test(text[k])) k++;
        const isCall = text[k] === '(';
        // SQL keywords are conventionally case-insensitive (SELECT and
        // select are both idiomatic, generated queries mix both) — every
        // other language table here is exact-case on purpose.
        const kwHit = KW && (lang === 'sql' ? KW.has(word.toLowerCase()) : KW.has(word));
        if (kwHit) out += `<span class="tok-kw">${esc(word)}</span>`;
        else if (isCall) out += `<span class="tok-fn">${esc(word)}</span>`;
        else out += esc(word);
        i = j; continue;
      }
      if (BRACKET_OPEN[c]) {
        out += `<span class="tok-br-${depth % BRACKET_DEPTHS}">${esc(c)}</span>`;
        depth++; i++; continue;
      }
      if (BRACKET_CLOSE[c]) {
        depth = Math.max(0, depth - 1);
        out += `<span class="tok-br-${depth % BRACKET_DEPTHS}">${esc(c)}</span>`;
        i++; continue;
      }
      out += esc(c); i++;
    }
    return out;
  }

  // file_diff events are keyed by whatever path string the tool call itself
  // used (see conv-store.js's fileDiffs field) — not necessarily identical
  // to this tab's key, so match with the same forgiving suffix comparison
  // already used for tab reuse instead of requiring an exact string match.
  // ── Sanity gate: refuse a diff that doesn't actually describe THIS file ──
  // Found live: a stale snapshot (a file deleted outside the tracked tools
  // and recreated under the same name) produced a "cumulative diff" that
  // compared the new file's content against an old file's original — the
  // side-by-side view showed two files that had nothing to do with each
  // other. The snapshot bug is fixed at the source now, but a diff can still
  // arrive wrong for reasons this pane can't control (a stale cache entry, a
  // backend edge case not yet hit) — so this is the LAST line of defence: a
  // diff is only trusted if most of its hunks can actually be located, by
  // content, inside the file that's really on screen. A diff that fails this
  // is discarded outright rather than rendered — showing nothing wrong beats
  // showing a confident, false comparison.
  function diffMatchesContent(diff, currentText) {
    if (!diff || typeof currentText !== 'string') return false;
    try {
      const hunks = parseDiffHunks(diff);
      if (!hunks.length) return false;
      const fileLines = currentText.split('\n');
      const located = hunks.filter(h => locateHunkStart(fileLines, h) >= 0).length;
      // Majority, not "any" — a diff that's mostly wrong could still share
      // one common line (a blank line, a lone `}`) with the real file by
      // coincidence, and that single accidental match must not be enough to
      // wave the whole thing through.
      return located > 0 && located >= Math.ceil(hunks.length / 2);
    } catch { return false; }
  }

  // src 'session': only what Kryex changed in this conversation (what "Revert agent changes" works on). Otherwise the
  // tab's chosen source: this session, or the file against the branch it merges into (git; see checkGitDiff).
  function currentDiff(src) {
    const cv = window.__kryexConvStore?.active?.();
    if (!cv || !activePath) return null;
    const tab = tabs.get(activePath);
    const text = (tab && typeof tab.content === 'string') ? tab.content : null;
    const validate = (d) => (text === null || diffMatchesContent(d, text)) ? d : null;
    if (src !== 'session' && tab?.diffSrc === 'git' && tab.gitDiff) return validate(tab.gitDiff);
    if (!cv.fileDiffs) return null;
    // PREFERRED: a genuine whole-file diff, rebuilt by undoing this session's
    // edits on the current text. Everything below is fragment-based and has to
    // guess where each hunk belongs; this does not guess at all. Returns null
    // unless every edit undoes cleanly, so a partial rebuild never renders.
    if (tab && !tab.virtual && text !== null) {
      const real = window.__kryexBuildRealDiff?.(activePath, text);
      if (real) {
        const v = validate(real);
        if (v) return v;
        try { window.kryex?.log?.('warn', '[fileviewer] real diff failed content validation — discarded rather than shown'); } catch {}
      }
    }
    let fallback = cv.fileDiffs.has(activePath) ? cv.fileDiffs.get(activePath) : null;
    if (!fallback) for (const [p, diff] of cv.fileDiffs) if (samePath(p, activePath)) { fallback = diff; break; }
    if (!fallback) return null;
    const v = validate(fallback);
    if (!v) { try { window.kryex?.log?.('warn', '[fileviewer] cached diff failed content validation — discarded rather than shown'); } catch {} }
    return v;
  }

  // A code block with a real line-number gutter (VS-Code style). The gutter
  // is a separate <pre> of just the numbers, sitting beside the tokenized
  // <pre>; both share the same monospace line-height so rows line up, and
  // both live in one horizontally-scrolling row so long lines don't push the
  // numbers out of alignment.
  // Highlighted HTML split into one string per line, with the spans open at a line break closed at its end and
  // re-opened on the next line (a comment or string can run over several lines). The highlighter emits only
  // <span class="..."> elements and escaped text, so a small tag stack is enough.
  function splitHtmlLines(html) {
    const lines = [];
    const stack = [];
    let cur = '';
    const re = /<span[^>]*>|<\/span>|\n|[^<\n]+|</g;
    let m;
    while ((m = re.exec(html))) {
      const t = m[0];
      if (t === '\n') { lines.push(cur + '</span>'.repeat(stack.length)); cur = stack.join(''); }
      else if (t.startsWith('<span')) { stack.push(t); cur += t; }
      else if (t === '</span>') { stack.pop(); cur += t; }
      else cur += t;
    }
    lines.push(cur + '</span>'.repeat(stack.length));
    return lines;
  }
  const WRAP_ROWS_MAX = 20000;     // more lines than this wrap as one block (no per-line rows): the pane stays fast
  function codeBlockHtml(content, plain) {
    const lineCount = Math.max(1, content.split('\n').length);
    if (fvView.wrap) {
      const inner0 = plain ? esc(content) : tokenizeToHtml(content, detectLang(activePath));
      if (plain || lineCount > WRAP_ROWS_MAX) {
        return `<div class="fv-code-wrap fv-wrapped"><pre class="${plain ? 'fv-code fv-plain' : 'fv-code'}">${inner0}</pre></div>`;
      }
      return `<div class="fv-rows fv-code">${splitHtmlLines(inner0).map((h, i) =>
        `<div class="fv-row" data-ln="${i + 1}"><span class="fv-ln" aria-hidden="true">${i + 1}</span><span class="fv-lc">${h || ' '}</span></div>`).join('')}</div>`;
    }
    let gutter = '';
    for (let i = 1; i <= lineCount; i++) gutter += i + (i < lineCount ? '\n' : '');
    const codeCls = plain ? 'fv-code fv-plain' : 'fv-code';
    const inner = plain ? esc(content) : tokenizeToHtml(content, detectLang(activePath));
    return `<div class="fv-code-wrap">
      <pre class="fv-gutter" aria-hidden="true">${gutter}</pre>
      <pre class="${codeCls}">${inner}</pre>
    </div>`;
  }

  // ── Full file + inline diff, merged ──────────────────────────────────
  // The ask was explicit: NOT a separate diff view instead of the file, and
  // NOT a small isolated hunk snippet — the ENTIRE file (all however-many-
  // thousand lines), scrollable, with the changed region's old(deleted)/
  // new(added) lines shown INLINE at their real position, everything else
  // rendered as plain unmarked code with its own correct line number.
  const DIFF_HUNK_RX = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/;
  function parseDiffHunks(diffText) {
    const hunks = [];
    let cur = null;
    // A diff string built by joining lines each already ending in '\n' (both
    // the backend's real difflib.unified_diff output and buildSyntheticDiff
    // in stream.js do this) always ends with a trailing '\n' itself —
    // .split('\n') then produces one PHANTOM empty string as the final
    // array element, representing "nothing after the last newline", not a
    // real blank content line. Left in, it silently became a bogus trailing
    // context row on the last hunk, which broke locateHunkStart's content
    // match below (it required a real line 501 to be blank, which it never
    // was) and made every synthetic/replay diff fall back to line 1.
    const rawLines = String(diffText || '').split('\n');
    if (rawLines.length && rawLines[rawLines.length - 1] === '') rawLines.pop();
    for (const line of rawLines) {
      if (line.startsWith('+++') || line.startsWith('---')) continue;
      const m = DIFF_HUNK_RX.exec(line);
      if (m) { cur = { newStart: parseInt(m[2], 10) || 1, rows: [] }; hunks.push(cur); continue; }
      if (!cur) continue;
      if (line.startsWith('+')) cur.rows.push({ type: 'add', text: line.slice(1) });
      else if (line.startsWith('-')) cur.rows.push({ type: 'del', text: line.slice(1) });
      else cur.rows.push({ type: 'ctx', text: line.startsWith(' ') ? line.slice(1) : line });
    }
    return hunks;
  }
  // The diff's own hunk header claims a line number, but it can be stale
  // (a later edit shifted things) or absent entirely (this session's
  // synthetic reconstructed-on-replay diff has no real position at all —
  // see buildSyntheticDiff in stream.js). Content-matching the hunk's own
  // context+added lines against the CURRENT file is the actually-reliable
  // way to place it; the header number is only the fallback when that
  // search comes up empty (e.g. the file changed again since this diff).
  function locateHunkStart(fileLines, hunk) {
    const want = hunk.rows.filter(r => r.type !== 'del').map(r => r.text);
    if (want.length) {
      for (let i = 0; i <= fileLines.length - want.length; i++) {
        if (fileLines[i] !== want[0]) continue;
        let ok = true;
        for (let j = 1; j < want.length; j++) { if (fileLines[i + j] !== want[j]) { ok = false; break; } }
        if (ok) return i;
      }
    }
    return Math.max(0, (hunk.newStart || 1) - 1);
  }
  /* ── Side-by-side (split) view ──────────────────────────────────────────
     OLD | NEW over the WHOLE file, matching what the inline view shows —
     not just the hunks — so switching layouts never changes how much of the
     file you can see, only how the changes are arranged.

     Layout rule that matters: every cell is a DIRECT CHILD of one grid.
     The first attempt gave each row its own grid with min-width:max-content,
     and grid tracks are never shared between separate grid containers — so
     each row sized its own columns and the two sides drifted out of
     alignment line by line. One grid means one set of column tracks, which
     is the only way the columns can stay locked together.

     Line numbering is genuinely dual: the left counter advances on context
     and deletions, the right on context and additions. A pure deletion gets
     a blank right cell, a pure addition a blank left cell — so a NEW file
     (all additions) correctly shows an empty left column throughout. */
  /* Split ratio — how much of the code area the LEFT side gets. Remembered
     across files and restarts: someone who widened the "before" side to read
     a long removal wants it to stay that way for the next file too. */
  const SV_RATIO_LS = 'kryexSplitRatio';
  function svRatio() {
    const n = parseFloat(localStorage.getItem(SV_RATIO_LS));
    return Number.isFinite(n) && n > 0.1 && n < 0.9 ? n : 0.5;
  }
  function setSvRatio(n) {
    // Clamped so a side can never be dragged to nothing — a zero-width column
    // looks like a broken layout, not a deliberate one.
    const v = Math.min(0.85, Math.max(0.15, n));
    try { localStorage.setItem(SV_RATIO_LS, String(v)); } catch {}
    bodyEl.querySelector('.sv-wrap')?.style.setProperty('--sv-ratio', v);
    return v;
  }

  // True for a short window after a divider drag ends. A pointerup at the end
  // of a drag is still followed by a click event, which the click-to-edit
  // handler would otherwise treat as "the user clicked the code" and drop the
  // whole pane into edit mode — exactly the accidental edit being fixed here.
  let svDragEndedAt = 0;

  // root defaults to the whole pane (the single-file case: at most one
  // .sv-wrap exists). The Review tab can have several files open in split
  // mode at once, so this binds every UNBOUND .sv-wrap under root rather
  // than just the first — safe to call repeatedly (each new file's split
  // body calls this again) because the dataset.bound guard skips anything
  // already wired, instead of double-attaching listeners to it.
  function bindSplitResizer(root = bodyEl) {
    root.querySelectorAll('.sv-wrap').forEach(wrap => bindOneSplitResizer(wrap));
  }
  function bindOneSplitResizer(wrap) {
    const bar = wrap?.querySelector('.sv-resizer');
    if (!wrap || !bar || bar.dataset.bound) return;
    bar.dataset.bound = '1';
    wrap.style.setProperty('--sv-ratio', svRatio());
    const onMove = (e) => {
      const r = wrap.getBoundingClientRect();
      if (r.width <= 0) return;
      setSvRatio((e.clientX - r.left) / r.width);
    };
    const onUp = () => {
      svDragEndedAt = Date.now();
      bar.classList.remove('dragging');
      document.body.classList.remove('sv-resizing');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    bar.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      bar.classList.add('dragging');
      document.body.classList.add('sv-resizing');
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });
    bar.addEventListener('dblclick', (e) => { e.stopPropagation(); setSvRatio(0.5); });

    /* Horizontal scroll is SYNCED between the panes. Each side keeps its own
       scrollbar, but scrolling one moves the other to the same offset — with
       the sides free to drift, the left could sit at column 40 while the right
       sat at column 0, and the two stopped describing the same place in the
       file, which is the only thing a side-by-side view is for.
       The `lock` flag stops the programmatic scroll from echoing back. */
    const left  = wrap.querySelector('.sv-left');
    const right = wrap.querySelector('.sv-right');
    if (left && right) {
      let lock = false;
      const link = (from, to) => from.addEventListener('scroll', () => {
        if (lock) return;
        lock = true;
        to.scrollLeft = from.scrollLeft;
        // Released on the next frame: assigning scrollLeft queues its own
        // scroll event, and clearing the flag synchronously would let that
        // echo straight back and fight the user's drag.
        requestAnimationFrame(() => { lock = false; });
      }, { passive: true });
      link(left, right);
      link(right, left);
    }
  }

  /* ── Word-level emphasis inside a changed line ──────────────────────
     A whole-line tint says WHERE something changed; it cannot say WHAT. On a
     line where a single word moved, the entire line lights up and the reader
     still has to diff it by eye. This trims the shared head and tail off a
     deletion/addition PAIR and marks only the differing middle, so the actual
     edit is what stands out.

     Split on token boundaries, not raw characters — cutting mid-identifier
     highlights fragments like `ircle` and reads as corruption. Returns null
     when there is no useful pair, and every caller falls back to the plain
     tinted line, so this can only ever add clarity. */
  function markWordDiff(oldText, newText) {
    if (typeof oldText !== 'string' || typeof newText !== 'string') return null;
    if (oldText === newText) return null;
    const split = (t) => t.match(/[A-Za-z0-9_$]+|\s+|[^A-Za-z0-9_$\s]/g) || [];
    const a = split(oldText), b = split(newText);
    let head = 0;
    while (head < a.length && head < b.length && a[head] === b[head]) head++;
    let tail = 0;
    while (tail < a.length - head && tail < b.length - head
           && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
    if (head === 0 && tail === 0) return null;   // nothing shared — plain tint says it all
    const cut = (arr) => ({
      pre:  arr.slice(0, head).join(''),
      mid:  arr.slice(head, arr.length - tail).join(''),
      post: arr.slice(arr.length - tail).join(''),
    });
    return { old: cut(a), new: cut(b) };
  }
  function codeWithWordMark(text, part, lang) {
    if (!part) return tokenizeToHtml(text, lang);
    const t = (x) => (x ? tokenizeToHtml(x, lang) : '');
    return `${t(part.pre)}${part.mid ? `<span class="w">${t(part.mid)}</span>` : ''}${t(part.post)}`;
  }

  /* ── Per-file revert / re-apply ─────────────────────────────────────────
     Same backend, same audit trail and the same confirm-first rule as the
     transcript banner: this rewrites a file on disk, so it is never a
     one-click action. Reverting from here acts on THIS file only, which is
     the whole point of having it in the viewer — the banner reverts a turn,
     this reverts the file you are actually reading.

     The pane refreshes from disk immediately afterwards, so what you are
     looking at is the real post-revert file rather than a stale render. */
  // The file's revert state comes from ONE shared place (stream.js), so the
  // banner and this pane always offer the same next action. Showing both
  // Revert and Re-apply at once was the bug: after reverting from the banner
  // the viewer still said "Revert", which would have re-run a no-op.
  function isReverted() { return !!window.__kryexIsFileReverted?.(activePath); }

  async function fvRevert(direction) {
    const path = activePath;
    const tab = tabs.get(path);
    if (!path || !tab || tab.virtual) return;
    const reverting = direction === 'revert';
    const verb = reverting ? 'Revert' : 'Re-apply';

    const scrim = document.createElement('div');
    scrim.className = 'chg-undo-scrim open';
    scrim.innerHTML = `
      <div class="chg-undo-sheet" role="dialog" aria-modal="true">
        <div class="chg-undo-head">
          <div class="chg-undo-title">${verb} changes to this file?</div>
          <div class="chg-undo-sub">${esc(baseName(path))} — this rewrites the file on disk.</div>
        </div>
        <div class="chg-undo-actions">
          <button class="btn btn-outline btn-sm" data-fv="cancel">Cancel</button>
          <button class="btn btn-primary btn-sm" data-fv="go">${verb}</button>
        </div>
      </div>`;
    document.body.appendChild(scrim);
    const close = () => scrim.remove();
    scrim.addEventListener('click', (e) => { if (e.target === scrim) close(); });
    scrim.querySelector('[data-fv="cancel"]').addEventListener('click', close);
    scrim.querySelector('[data-fv="go"]').addEventListener('click', async () => {
      const btn = scrim.querySelector('[data-fv="go"]');
      btn.disabled = true; btn.textContent = reverting ? 'Reverting…' : 'Re-applying…';
      try {
        const { body } = await window.__rpc('POST', '/code/files/revert', {
          conv_id: window.__kryexCurrentConvId?.() || '',
          direction,
          files: [{ path, diff: currentDiff() || '' }],
        });
        const refused = body?.refused || [];
        if (!body?.ok || refused.length) {
          btn.disabled = false; btn.textContent = verb;
          const sub = scrim.querySelector('.chg-undo-sub');
          if (sub) { sub.classList.add('err'); sub.textContent = refused[0]?.reason || 'Could not complete.'; }
          return;
        }
        window.__kryexSetFileReverted?.(path, reverting);
        // Re-read from disk so the pane shows the real result, not a guess.
        const res = await apiRead(path, tab.repoRoot);
        if (!res?.error && tabs.has(path)) {
          tabs.get(path).content = res.content || '';
          renderContent();
        }
        close();
      } catch (e2) {
        btn.disabled = false; btn.textContent = verb;
        const sub = scrim.querySelector('.chg-undo-sub');
        if (sub) { sub.classList.add('err'); sub.textContent = String(e2.message || e2); }
      }
    });
  }

  /* Locate every hunk, then put them in FILE order.

     Both renderers walk the file top-to-bottom and skip any hunk that resolves
     before the point they have already emitted. That is the right guard, but
     it assumed hunks arrive in file order — and a diff assembled from several
     edits arrives in EDIT order. An edit made late in the session but early in
     the file therefore resolved "backwards" and was dropped without trace,
     which is why the banner could list a change the viewer never drew.

     Sorting by resolved position makes the two agree. Hunks that cannot be
     located at all (their lines were overwritten by a later edit) are dropped
     here rather than being drawn somewhere wrong, and a hunk overlapping one
     already placed is dropped for the same reason. */
  function orderedHunks(fileLines, hunks) {
    const placed = hunks
      .map(h => ({ h, start: locateHunkStart(fileLines, h) }))
      .filter(x => x.start >= 0)
      .sort((a, b) => a.start - b.start);
    const out = [];
    let lastEnd = -1;
    for (const { h, start } of placed) {
      if (start < lastEnd) continue;                    // overlaps something already placed
      out.push({ hunk: h, start });
      lastEnd = start + h.rows.filter(r => r.type !== 'del').length;
    }
    return out;
  }

  function splitViewHtml(content, diff, lang) {
    const fileLines = content.split('\n');
    const hunks = parseDiffHunks(diff);
    // TWO independent panes rather than one four-column grid. Each side needs
    // its OWN horizontal scroll — a single grid can only scroll as a unit, so
    // scrolling right showed the left side's tail beside the right side's
    // head, a position where neither is readable. Splitting them is safe now
    // that every row is exactly one line tall and both sides emit the same
    // number of rows: equal row counts at equal line-height stay aligned
    // without needing shared grid tracks.
    const L = [], R = [];
    let cursor = 0;   // 0-indexed position in the CURRENT (new) file
    let oldNo = 1;    // running line number in the OLD file

    const esc2 = (t) => (t ? tokenizeToHtml(t, lang) : '');
    // Same +/- convention as the inline view's gutter — the row tint alone
    // isn't a reliable signal (greyscale, red/green colour-blindness), and
    // without it the split view was the only diff surface in the app with
    // no actual +/- character anywhere on an added or removed line.
    const signFor = (cls) => cls === 'add' ? '<i class="sv-sign">+</i>' : cls === 'del' ? '<i class="sv-sign">-</i>' : '';
    const push = (side, num, text, cls, part) => side.push(
      `<span class="sv-num ${cls}">${signFor(cls)}${num ?? ''}</span>` +
      `<span class="sv-code ${cls}">${part ? codeWithWordMark(text, part, lang) : esc2(text)}</span>`);
    const blank = (side) => side.push(
      '<span class="sv-num empty"></span><span class="sv-code empty"></span>');
    const same = (n1, n2, text) => { push(L, n1, text, 'ctx'); push(R, n2, text, 'ctx'); };

    for (const { hunk, start } of orderedHunks(fileLines, hunks)) {
      if (start < cursor) continue;   // already emitted past it
      for (; cursor < start; cursor++, oldNo++) same(oldNo, cursor + 1, fileLines[cursor]);

      // Consecutive deletions and additions are zipped so a rewritten line
      // sits opposite the line it replaced; the longer run spills into rows
      // with a blank cell on the short side.
      let dels = [], adds = [];
      const flush = () => {
        const n = Math.max(dels.length, adds.length);
        for (let i = 0; i < n; i++) {
          const d = dels[i], a = adds[i];
          // Only a real PAIR can be word-diffed — a lone delete or insert has
          // nothing to compare against.
          const wd = (d !== undefined && a !== undefined) ? markWordDiff(d, a) : null;
          if (d !== undefined) push(L, oldNo++, d, 'del', wd?.old); else blank(L);
          if (a !== undefined) { push(R, cursor + 1, a, 'add', wd?.new); cursor++; } else blank(R);
        }
        dels = []; adds = [];
      };
      for (const r of hunk.rows) {
        if (r.type === 'del') dels.push(r.text);
        else if (r.type === 'add') adds.push(r.text);
        else { flush(); same(oldNo++, cursor + 1, r.text); cursor++; }
      }
      flush();
    }
    for (; cursor < fileLines.length; cursor++, oldNo++) same(oldNo, cursor + 1, fileLines[cursor]);

    return `<div class="sv-wrap" style="--sv-ratio:${svRatio()}">
      <div class="sv-side sv-left"><div class="sv-rows">${L.join('')}</div></div>
      <div class="sv-resizer" title="Drag to resize · double-click to reset"></div>
      <div class="sv-side sv-right"><div class="sv-rows">${R.join('')}</div></div>
    </div>`;
  }

  function diffEmbeddedBlockHtml(content, diff, lang) {
    const fileLines = content.split('\n');
    const hunks = parseDiffHunks(diff);
    // ONE CSS Grid, two columns (gutter, code), and every row's two cells are
    // DIRECT siblings in that same grid — not two independently-stacked <pre>
    // columns that merely happen to line up. The old layout relied on every
    // row in BOTH columns rendering at exactly the same height to stay
    // aligned; the moment any single row's height differed by even a
    // sub-pixel between the two stacks (font metrics for a bold/italic token
    // span vs a plain number, for instance) the two columns drifted apart
    // from that point on, and it only got worse further down the file —
    // which is exactly what showed up on screen. A grid row's height is a
    // single number shared by both its cells by construction; there is no
    // longer a second, separately-flowing element that could possibly
    // disagree about how tall this line is. (Same pattern already proven in
    // the side-by-side view's .sv-rows grid — this mirrors it for one file
    // instead of two.)
    const cells = [];
    const rowEl = (numHtml, codeHtml, cls) => {
      cells.push(`<span class="fv-dnum${cls ? ' ' + cls : ''}">${numHtml}</span>`);
      cells.push(`<span class="fv-dcode${cls ? ' ' + cls : ''}">${codeHtml}</span>`);
    };
    const plain = (n, text) => rowEl(n, tokenizeToHtml(text, lang));
    // A thin seam between two SEPARATE hunks — not a collapse, not a fake
    // "@@" patch line pretending to be file content (this view's whole point
    // is showing the real file, at real positions). Purely a visual break so
    // two nearby-but-distinct edits read as two things, not one. Spans BOTH
    // grid columns as one cell so it draws as a single unbroken hairline
    // rather than two separate half-width ones.
    const seam = () => cells.push('<span class="fv-dseam"></span>');
    let cursor = 0;   // 0-indexed position already emitted from fileLines
    let hunkIndex = 0;
    for (const { hunk, start } of orderedHunks(fileLines, hunks)) {
      if (start < cursor) continue;   // already emitted past it
      if (hunkIndex++ > 0) seam();
      for (; cursor < start; cursor++) plain(cursor + 1, fileLines[cursor]);
      // A coloured +/- sign in the gutter alongside the line number. The row
      // tint alone was the only marker, which reads as "highlighted" rather
      // than "added"/"removed" — and disappears entirely in greyscale or for
      // a red/green colour-blind reader.
      for (const row of hunk.rows) {
        if (row.type === 'del') {
          rowEl('<i class="fv-sign">-</i>', tokenizeToHtml(row.text, lang), 'del');
        } else {
          const isAdd = row.type === 'add';
          rowEl(`${isAdd ? '<i class="fv-sign">+</i>' : ''}${cursor + 1}`, tokenizeToHtml(row.text, lang), isAdd ? 'add' : '');
          cursor++;
        }
      }
    }
    for (; cursor < fileLines.length; cursor++) plain(cursor + 1, fileLines[cursor]);
    return `<div class="fv-dcode-wrap">${cells.join('')}</div>`;
  }

  // No separate "edited this session" banner + View-changes toggle — a file
  // the agent touched shows its changes RIGHT IN the full file by default:
  // deleted lines struck through in red, added lines highlighted in green,
  // at their real position, with the rest of the (however large) file
  // rendered normally around them and its own correct line numbers. A file
  // with no tracked diff just shows normal syntax-highlighted content.
  // The rendered code surface is one of two different shapes depending on
  // whether a diff is showing: a plain file is one <pre class="fv-code">;
  // a diffed file is the .fv-dcode-wrap grid (see diffEmbeddedBlockHtml).
  // Everything below that used to assume "the code pre" was always the
  // former goes through this so both shapes keep working.
  function codeSurface() {
    return bodyEl.querySelector('.fv-code') || bodyEl.querySelector('.fv-dcode-wrap');
  }
  // ── Against the base branch (git) ──
  // A file in a git repository with changes on this branch can show them instead of this session's: the switch in the
  // header ("This session · Against main") appears only then. A file Kryex didn't touch here opens on its branch
  // changes. Fetched once per version of the file (the backend caches git's answer for a few seconds).
  const diffSrcEl = document.getElementById('fv-diffsrc');
  async function checkGitDiff(path) {
    const tab = tabs.get(path);
    if (!tab || tab.virtual || tab.kind || typeof tab.content !== 'string' || tab.gitFor === tab.content) return;
    tab.gitFor = tab.content;
    const cv = window.__kryexConvStore?.active?.();
    const req = { conv_id: cv?.convId || '', repo_path: tab.repoRoot || cv?.repoRoot || window.__kryexWorkspacePath || '', path };
    let text = '', base = '', part = 0;
    try {
      for (; part < 20; part++) {
        const { body } = await window.__rpc('POST', '/code/git/diff', { ...req, part });
        if (!body || body.ok === false || body.binary || body.repo === false) { text = ''; break; }
        base = body.base || base;
        text += body.diff || '';
        if (!body.more) break;
      }
    } catch { text = ''; }
    if (tabs.get(path) !== tab || tab.gitFor !== tab.content) return;
    const had = !!tab.gitDiff;
    tab.gitDiff = part < 20 && text.trim() ? text : null;
    tab.gitBase = base;
    if (!tab.diffSrc) tab.diffSrc = (!currentDiffFor(path) && tab.gitDiff) ? 'git' : 'session';
    if (path === activePath && (had !== !!tab.gitDiff || tab.diffSrc === 'git')) renderContent();
    else if (path === activePath) refreshDiffSrc();
  }
  function currentDiffFor(path) { const keep = activePath; activePath = path; try { return currentDiff('session'); } finally { activePath = keep; } }
  function refreshDiffSrc() {
    if (!diffSrcEl) return;
    const tab = tabs.get(activePath);
    const show = !!(tab && !tab.virtual && !tab.kind && tab.gitDiff);
    diffSrcEl.style.display = show ? '' : 'none';
    if (!show) return;
    const hasSession = !!currentDiff('session');
    diffSrcEl.innerHTML = `<button type="button" data-src="session" class="${tab.diffSrc !== 'git' ? 'on' : ''}"${hasSession ? '' : ' disabled title="Kryex hasn\'t changed this file in this conversation"'}>This session</button>`
      + `<button type="button" data-src="git" class="${tab.diffSrc === 'git' ? 'on' : ''}" title="This file against ${esc(tab.gitBase || 'the base branch')} (git)">Against ${esc(tab.gitBase || 'base')}</button>`;
    diffSrcEl.querySelectorAll('button').forEach((b) => { b.onclick = () => { if (b.disabled || tab.diffSrc === b.dataset.src) return; tab.diffSrc = b.dataset.src; renderContent(); }; });
  }

  function renderContent() {
    closeSeltip?.();
    const tab = tabs.get(activePath);
    refreshDiffSrc();   // hidden for anything but a text file with git changes
    if (tab?.kind === 'review') { renderReviewTab(tab); return; }
    if (tab?.kind === 'image') { renderImageTab(tab); return; }
    if (tab?.kind === 'doc') { renderDocTab(tab); return; }
    if (wantsMdPreview(tab)) { renderMarkdownTab(tab); return; }
    pdfObserver?.disconnect();
    if (tab && !tab.virtual && !tab.kind) checkGitDiff(activePath);
    refreshDiffSrc();
    const content = tab?.content ?? '';
    const diff = currentDiff();
    const plain = content.length > HIGHLIGHT_CHAR_CAP;
    const wantSplit = window.__kryexDiffMode?.() === 'split';
    // Side-by-side is a DIFF view (old | new), so it only applies when this
    // file actually has changes. Without a diff there are no two sides to
    // show and the plain file view is the only sensible thing to render.
    const body = (diff && !plain && wantSplit)
      ? splitViewHtml(content, diff, detectLang(activePath))
      : (diff && !plain)
        ? diffEmbeddedBlockHtml(content, diff, detectLang(activePath))
        : codeBlockHtml(content, plain);
    bodyEl.innerHTML = body;
    if (tab && !tab.virtual && isMdPath(activePath)) bodyEl.insertAdjacentHTML('afterbegin', mdBarHtml('code'));
    // Recompute the changed-region stops for THIS file — offsets are only
    // measurable once the new content is actually in the DOM.
    bindSplitResizer();
    refreshHunkNav();
  }

  /* ── Image files: shown as the image, fitted to the pane on a checkerboard (so transparency reads), with its
     format, pixel size and file size underneath. Click opens the full viewer (zoom, pan). */
  function fmtBytes(n) {
    if (!(n >= 0)) return '';
    if (n < 1024) return `${n} B`;
    if (n < 1048576) return `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB`;
    return `${(n / 1048576).toFixed(1)} MB`;
  }
  function renderImageTab(tab) {
    const img = tab.image || {};
    const name = baseName(activePath);
    const meta = [img.format, img.width && img.height ? `${img.width} × ${img.height}` : '', fmtBytes(img.size)]
      .filter(Boolean).map(esc).join('<span class="fv-image-sep">·</span>');
    bodyEl.innerHTML = `<div class="fv-image">
      <button type="button" class="fv-image-stage" title="Open full view">
        <img alt="${esc(name)}" src="${esc(img.data_url || '')}" draggable="false">
      </button>
      <div class="fv-image-meta"><span class="fv-image-info">${meta}</span>
        <button type="button" class="btn btn-ghost btn-sm fv-image-full"><svg class="ico ico-xs"><use href="#i-expand"/></svg> Full view</button>
      </div>
    </div>`;
    const open = () => window.__kryexAttachments?.openLightbox?.([{ dataUrl: img.data_url, name }], 0);
    bodyEl.querySelector('.fv-image-stage')?.addEventListener('click', open);
    bodyEl.querySelector('.fv-image-full')?.addEventListener('click', open);
    refreshHunkNav();
  }

  /* ── Markdown files: a clean reading view by default ────────────────────
     Rendered through the transcript's own Markdown pipeline (stream.js __kryexRenderMarkdown), so a README looks
     exactly like Kryex's answers: headings, tables, lists, code, links. A bar on top switches between Preview and
     the Markdown source (the normal code view, diffs and all), and Edit opens the editor; saving or cancelling comes
     back to the view you were in. The choice is kept per tab. */
  const MD_PREVIEW_CAP = 600_000;
  function mdBarHtml(mode) {
    return `<div class="fv-docbar fv-mdbar">
      <div class="fv-seg" role="tablist" aria-label="Markdown view">
        <button type="button" role="tab" data-md="preview" class="${mode === 'preview' ? 'on' : ''}" aria-selected="${mode === 'preview'}">
          <svg class="ico ico-xs"><use href="#i-eye"/></svg> Preview</button>
        <button type="button" role="tab" data-md="code" class="${mode === 'code' ? 'on' : ''}" aria-selected="${mode === 'code'}">
          <svg class="ico ico-xs"><use href="#i-code"/></svg> Markdown</button>
      </div>
      <span class="spacer"></span>
      <button type="button" class="btn btn-ghost btn-sm" data-md="edit" title="Edit this file (Ctrl+S saves)">
        <svg class="ico ico-xs"><use href="#i-pencil"/></svg> Edit</button>
    </div>`;
  }
  function mdMode(tab) { return tab?.mdMode || 'preview'; }
  function wantsMdPreview(tab) {
    return !!tab && !tab.virtual && tab.kind !== 'image' && tab.kind !== 'doc' && tab.kind !== 'review'
      && isMdPath(activePath) && mdMode(tab) === 'preview' && (tab.content || '').length <= MD_PREVIEW_CAP;
  }
  function renderMarkdownTab(tab) {
    let html = '';
    try { html = window.__kryexRenderMarkdown ? window.__kryexRenderMarkdown(tab.content || '') : esc(tab.content || ''); }
    catch { html = `<pre>${esc(tab.content || '')}</pre>`; }
    bodyEl.innerHTML = `<div class="fv-doc fv-md">${mdBarHtml('preview')}
      <article class="fv-md-body">${html || '<p class="fv-doc-empty">This file is empty.</p>'}</article></div>`;
    refreshHunkNav();
  }
  bodyEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-md]');
    if (!b || !bodyEl.contains(b)) return;
    e.stopPropagation();
    const tab = tabs.get(activePath);
    if (!tab) return;
    const act = b.dataset.md;
    if (act === 'edit') { beginEdit(1); return; }
    if (act !== mdMode(tab)) { tab.mdMode = act; _persistSoon?.(); renderContent(); }
  });

  /* ── Documents: PDF, Word, Excel, PowerPoint, read-only ────────────────
     People watch documents here while Kryex edits them; they never need Office or a PDF reader open. The backend
     (doc_preview.py, POST /code/files/preview) reads the file; this draws it in the app's theme and refreshes it when
     the agent changes the file. Content from a document is never run: Word HTML is cleaned to a short list of tags
     before it is shown, slides and sheets are built from data, PDF pages are images. */
  const DOC_KIND_LABEL = { pdf: 'PDF', docx: 'Word document', xlsx: 'Excel workbook', pptx: 'PowerPoint deck', legacy: 'Document' };

  function docNoticeHtml(title, message) {
    return `<div class="empty-state fv-doc-notice">
      <div class="glyph-lg"><svg class="ico ico-lg"><use href="#i-file"/></svg></div>
      <h3>${esc(title)}</h3><p>${esc(message)}</p>
      <p class="fv-notice-path">${esc(baseName(activePath))}</p>
    </div>`;
  }
  function docBarHtml(tab, extra = '') {
    const d = tab.doc || {};
    const bits = [DOC_KIND_LABEL[d.kind] || 'Document'];
    if (d.kind === 'pdf') bits.push(`${d.pages} page${d.pages === 1 ? '' : 's'}`);
    if (d.kind === 'docx' && d.words) bits.push(`${d.words.toLocaleString()} words`);
    if (d.kind === 'pptx') bits.push(`${d.total_slides} slide${d.total_slides === 1 ? '' : 's'}`);
    if (d.kind === 'xlsx') bits.push(`${(d.sheets || []).length} sheet${(d.sheets || []).length === 1 ? '' : 's'}`);
    if (d.size) bits.push(fmtBytes(d.size));
    return `<div class="fv-docbar"><span class="fv-doc-kind">${bits.map(esc).join('<span class="fv-image-sep">·</span>')}</span>
      <span class="spacer"></span>${extra}<span class="fv-doc-ro" title="Kryex can edit this file for you; ask in the chat">Read-only</span></div>`;
  }

  function renderDocTab(tab) {
    const d = tab.doc || {};
    if (!d.ok) {
      bodyEl.innerHTML = docNoticeHtml(d.locked ? 'Password-protected' : 'No preview for this file', d.error || 'This file can’t be shown here.');
      refreshHunkNav();
      return;
    }
    if (d.kind === 'pdf') renderPdf(tab);
    else if (d.kind === 'docx') renderDocx(tab);
    else if (d.kind === 'xlsx') renderXlsx(tab);
    else if (d.kind === 'pptx') renderPptx(tab);
    refreshHunkNav();
  }

  // PDF: page frames sized from the real page sizes, each page fetched as an image only when it scrolls near view.
  var pdfObserver = null;     // var: renderContent may run before this line is reached
  function renderPdf(tab) {
    const d = tab.doc;
    tab.pdfPages = tab.pdfPages || {};
    const zoom = tab.pdfZoom || 1;
    const extra = `<div class="fv-zoom" role="group" aria-label="Zoom">
        <button type="button" class="btn btn-icon btn-sm" data-pdfzoom="-" title="Zoom out" aria-label="Zoom out"><svg class="ico ico-xs"><use href="#i-minus"/></svg></button>
        <span class="fv-zoom-val">${Math.round(zoom * 100)}%</span>
        <button type="button" class="btn btn-icon btn-sm" data-pdfzoom="+" title="Zoom in" aria-label="Zoom in"><svg class="ico ico-xs"><use href="#i-plus"/></svg></button>
      </div>`;
    const pages = (d.sizes || []).map(([w, h], i) =>
      `<div class="fv-pdf-page" data-page="${i}" style="aspect-ratio:${w} / ${h}">
         ${tab.pdfPages[i] ? `<img alt="Page ${i + 1}" src="${tab.pdfPages[i]}" draggable="false">` : '<span class="fv-pdf-wait"></span>'}
         <span class="fv-pdf-no">${i + 1}</span></div>`).join('');
    bodyEl.innerHTML = `<div class="fv-doc fv-pdf">${docBarHtml(tab, extra)}
      <div class="fv-pdf-pages" style="--fv-zoom:${zoom}">${pages}</div></div>`;
    pdfObserver?.disconnect();
    const key = activePath, mtime = d.mtime;
    pdfObserver = new IntersectionObserver((entries) => {
      for (const en of entries) {
        if (!en.isIntersecting) continue;
        const el = en.target, i = Number(el.dataset.page);
        if (tab.pdfPages[i] || el.dataset.loading) continue;
        el.dataset.loading = '1';
        window.__rpc('POST', '/code/files/preview', { root: tab.repoRoot || window.__kryexWorkspacePath || '', path: key, page: i })
          .then(({ body }) => {
            if (!body?.ok || !body.data_url) { el.querySelector('.fv-pdf-wait')?.classList.add('err'); return; }
            if (tabs.get(key) !== tab || tab.doc?.mtime !== mtime) return;      // the file changed meanwhile
            tab.pdfPages[i] = body.data_url;
            const cached = Object.keys(tab.pdfPages);
            if (cached.length > 60) delete tab.pdfPages[cached[0]];             // keep memory bounded on long PDFs
            if (activePath === key) el.innerHTML = `<img alt="Page ${i + 1}" src="${body.data_url}" draggable="false"><span class="fv-pdf-no">${i + 1}</span>`;
          })
          .catch(() => el.querySelector('.fv-pdf-wait')?.classList.add('err'))
          .finally(() => { delete el.dataset.loading; });
      }
    }, { root: bodyEl, rootMargin: '800px 0px' });
    bodyEl.querySelectorAll('.fv-pdf-page').forEach((el) => pdfObserver.observe(el));
  }
  bodyEl.addEventListener('click', (e) => {
    const z = e.target.closest('[data-pdfzoom]');
    if (!z) return;
    e.stopPropagation();
    const tab = tabs.get(activePath);
    if (!tab || tab.kind !== 'doc') return;
    const steps = [0.5, 0.67, 0.8, 1, 1.25, 1.5, 2];
    const cur = steps.indexOf(tab.pdfZoom || 1);
    tab.pdfZoom = steps[Math.max(0, Math.min(steps.length - 1, (cur < 0 ? 3 : cur) + (z.dataset.pdfzoom === '+' ? 1 : -1)))];
    const top = bodyEl.scrollTop / Math.max(1, bodyEl.scrollHeight);
    renderPdf(tab);
    bodyEl.scrollTop = top * bodyEl.scrollHeight;
  });

  // Word: mammoth's HTML, cleaned to an allowlist (no scripts, styles, handlers or non-image data) before it is shown.
  const DOCX_TAGS = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'SUB', 'SUP', 'BR',
    'UL', 'OL', 'LI', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TD', 'TH', 'A', 'IMG', 'BLOCKQUOTE', 'PRE', 'CODE', 'SPAN', 'HR']);
  function cleanDocHtml(html) {
    const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
    const walk = (node) => {
      for (const el of [...node.children]) {
        if (!DOCX_TAGS.has(el.tagName)) {
          if (['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'svg', 'SVG', 'MATH', 'TEMPLATE', 'LINK', 'META'].includes(el.tagName)) { el.remove(); continue; }
          el.replaceWith(...el.childNodes);         // unknown wrapper: keep its text
          walk(node);
          return;
        }
        for (const a of [...el.attributes]) {
          const n = a.name.toLowerCase(), v = a.value.trim();
          const keep = (el.tagName === 'A' && n === 'href' && /^(https?:|mailto:|#)/i.test(v))
            || (el.tagName === 'IMG' && n === 'src' && /^data:image\/(png|jpe?g|gif|webp|bmp);base64,/i.test(v))
            || (el.tagName === 'IMG' && n === 'alt')
            || ((el.tagName === 'TD' || el.tagName === 'TH') && (n === 'colspan' || n === 'rowspan') && /^\d{1,3}$/.test(v));
          if (!keep) el.removeAttribute(a.name);
        }
        if (el.tagName === 'A') { el.setAttribute('target', '_blank'); el.setAttribute('rel', 'noopener noreferrer'); }
        walk(el);
      }
    };
    walk(doc.body);
    return doc.body.innerHTML;
  }
  function renderDocx(tab) {
    const d = tab.doc;
    const body = (d.html || '').trim() ? cleanDocHtml(d.html) : '<p class="fv-doc-empty">This document has no text.</p>';
    bodyEl.innerHTML = `<div class="fv-doc fv-docx">${docBarHtml(tab)}<article class="fv-paper">${body}</article></div>`;
    bodyEl.querySelectorAll('.fv-paper a[href^="http"]').forEach((a) => a.addEventListener('click', (e) => {
      e.preventDefault();
      window.__kryexOpenExternal ? window.__kryexOpenExternal(a.href) : window.__hostCommand?.({ command: 'openExternalUrl', url: a.href });
    }));
  }

  // Excel: one sheet at a time with Excel-style sheet tabs, column letters and row numbers; colours readable in both themes.
  function colLetter(n) { let s = ''; for (n += 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; }
  function readableOn(bg) {
    const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(bg || '');
    if (!m) return '';
    const [r, g, b] = m.slice(1).map((x) => parseInt(x, 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? '#111418' : '#ffffff';
  }
  function renderXlsx(tab) {
    const sheets = (tab.doc.sheets || []);
    if (!sheets.length) { bodyEl.innerHTML = `<div class="fv-doc">${docBarHtml(tab)}<p class="fv-doc-empty">This workbook has no sheets.</p></div>`; return; }
    let si = Math.min(tab.sheetIndex || 0, sheets.length - 1);
    if (tab.sheetIndex == null) { const v = sheets.findIndex((s) => !s.hidden); si = v < 0 ? 0 : v; }
    const s = sheets[si];
    const width = Math.max(0, ...s.rows.map((r) => r.length));
    const cols = Array.from({ length: width }, (_, c) => `<col style="width:${Math.max(64, Math.min(s.widths?.[c] || 90, 480))}px">`).join('');
    const head = `<tr><th class="fv-xl-corner"></th>${Array.from({ length: width }, (_, c) => `<th class="fv-xl-col">${colLetter(c)}</th>`).join('')}</tr>`;
    const body = s.rows.map((row, r) => `<tr><th class="fv-xl-row">${r + 1}</th>${row.map((cell) => {
      if (cell === null) return '';
      const st = [];
      if (cell.bg) { st.push(`background:${cell.bg}`); st.push(`color:${cell.c || readableOn(cell.bg)}`); }
      else if (cell.c) st.push(`color:${cell.c}`);
      if (cell.b) st.push('font-weight:600');
      if (cell.i) st.push('font-style:italic');
      if (cell.al) st.push(`text-align:${cell.al}`);
      const span = (cell.cs ? ` colspan="${cell.cs}"` : '') + (cell.rs ? ` rowspan="${cell.rs}"` : '');
      const cls = cell.raw ? ' class="fv-xl-formula"' : cell.calc ? ' class="fv-xl-calc"' : '';
      const title = cell.f ? ` title="${esc(cell.raw ? 'Formula (Excel works this out when the file is opened)' : `${cell.f} · worked out for this preview`)}"` : '';
      return `<td${span}${cls}${title}${st.length ? ` style="${st.join(';')}"` : ''}>${esc(cell.v)}</td>`;
    }).join('')}</tr>`).join('');
    const more = s.truncated_rows || s.truncated_cols
      ? `<div class="fv-xl-more">Showing the first ${s.rows.length.toLocaleString()} of ${s.total_rows.toLocaleString()} rows${s.truncated_cols ? ` and ${width} of ${s.total_cols} columns` : ''}.</div>` : '';
    const tabsHtml = sheets.map((sh, i) => `<button type="button" class="fv-xl-tab ${i === si ? 'on' : ''}" data-sheet="${i}"${sh.hidden ? ' title="Hidden sheet"' : ''}>${esc(sh.name)}${sh.hidden ? ' <em>hidden</em>' : ''}</button>`).join('');
    bodyEl.innerHTML = `<div class="fv-doc fv-xl">${docBarHtml(tab)}
      <div class="fv-xl-grid">${s.rows.length ? `<table class="fv-xl-table"><colgroup><col class="fv-xl-numcol">${cols}</colgroup><thead>${head}</thead><tbody>${body}</tbody></table>` : '<p class="fv-doc-empty">This sheet is empty.</p>'}${more}</div>
      <div class="fv-xl-tabs" role="tablist">${tabsHtml}</div></div>`;
  }
  bodyEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-sheet]');
    if (!b) return;
    e.stopPropagation();
    const tab = tabs.get(activePath);
    if (!tab || tab.kind !== 'doc') return;
    tab.sheetIndex = Number(b.dataset.sheet);
    renderXlsx(tab);
  });

  // PowerPoint: each slide drawn from its shapes on a white slide (decks are designed on one), sizes scaled with the
  // slide's width so text sits where it does in PowerPoint; speaker notes under each slide.
  function renderPptx(tab) {
    const d = tab.doc;
    const wpt = d.width_pt || 960;
    const fs = (pt) => `calc(${(pt / wpt * 100).toFixed(3)}cqw)`;
    const para = (p, auto) => {
      // The line box follows the paragraph's biggest run, or a 24pt line under 18pt default gets its top clipped.
      const big = Math.max(p.sz || 18, ...(p.runs || []).map((r) => r.sz || 0));
      p = { ...p, sz: big, al: p.al || (auto ? 'center' : null) };
      const runs = (p.runs || []).map((r) => {
        const st = [`font-size:${fs(r.sz || p.sz || 18)}`];
        if (r.b) st.push('font-weight:700');
        if (r.i) st.push('font-style:italic');
        if (r.u) st.push('text-decoration:underline');
        if (r.c) st.push(`color:${r.c}`);
        return `<span style="${st.join(';')}">${esc(r.t)}</span>`;
      }).join('');
      return `<p style="font-size:${fs(p.sz || 18)};${p.al ? `text-align:${p.al};` : ''}${p.lvl ? `padding-left:${p.lvl * 4}%;` : ''}">${runs || '&nbsp;'}</p>`;
    };
    const shape = (s) => {
      const pos = `left:${s.x}%;top:${s.y}%;width:${s.w}%;height:${s.h}%`;
      if (s.type === 'pic') return `<img class="fv-sl-pic" style="${pos}" src="${esc(s.src)}" alt="" draggable="false">`;
      if (s.type === 'table') return `<div class="fv-sl-shape" style="${pos}"><table class="fv-sl-table" style="font-size:${fs(14)}">${s.rows.map((r, i) => `<tr>${r.map((c) => i ? `<td>${esc(c)}</td>` : `<th>${esc(c)}</th>`).join('')}</tr>`).join('')}</table></div>`;
      const st = [pos];
      if (s.fill) st.push(`background:${s.fill}`);
      if (s.line) st.push(`box-shadow:inset 0 0 0 1px ${s.line}`);
      const anchor = s.va || (s.auto ? 'middle' : 'top');
      const va = anchor === 'middle' ? 'center' : anchor === 'bottom' ? 'flex-end' : 'flex-start';
      return `<div class="fv-sl-shape fv-sl-text" style="${st.join(';')};justify-content:${va}">${(s.paras || []).map((p) => para(p, s.auto)).join('')}</div>`;
    };
    const slides = (d.slides || []).map((sl, i) => `<section class="fv-slide-wrap${sl.hidden ? ' hidden-slide' : ''}">
        <div class="fv-slide-no">${i + 1}${sl.hidden ? ' · hidden' : ''}</div>
        <div class="fv-slide" style="aspect-ratio:${d.ratio || 16 / 9};${sl.bg ? `background:${sl.bg}` : ''}">${sl.shapes.map(shape).join('')}</div>
        ${sl.notes ? `<div class="fv-slide-notes"><b>Notes</b>${esc(sl.notes)}</div>` : ''}
      </section>`).join('');
    const more = d.total_slides > (d.slides || []).length ? `<div class="fv-xl-more">Showing the first ${(d.slides || []).length} of ${d.total_slides} slides.</div>` : '';
    bodyEl.innerHTML = `<div class="fv-doc fv-pptx">${docBarHtml(tab)}<div class="fv-slides">${slides}${more}</div></div>`;
  }

  /* ── Review tab: every file touched this turn, stacked and collapsible ──
     The banner's "Review" button used to open only the FIRST changed file —
     everything else the turn touched was invisible unless you clicked back
     to the transcript and opened each one by hand. This is the other half
     of "single file or all of them, the user's choice": clicking a file's
     own row in the banner (or the tab strip) still opens it alone like
     always; this is what the Review button opens instead — every file from
     that turn in one scroll, each collapsed until clicked.

     Deliberately lighter than the single-file view: it renders each file's
     hunks (the same compact old/new-numbered diff already used for the
     banner's hover-peek — see window.__kryexRenderDiff in stream.js), not
     the full file. A 12-file turn would otherwise mean 12 full-file fetches
     up front just to show a list that might only get one file expanded. */
  function renderReviewTab(tab) {
    const split = window.__kryexDiffMode?.() === 'split';
    bodyEl.innerHTML = `<div class="fv-review">${tab.files.map((f) => {
      const dir = dirName(f.path), name = baseName(f.path);
      const isOpen = tab.reviewOpen.has(f.path);
      return `<div class="fv-review-file${isOpen ? ' open' : ''}" data-path="${esc(f.path)}">
        <button class="fv-review-head">
          <svg class="ico ico-xs fv-review-chev"><use href="#i-chevron-right"/></svg>
          <span class="fv-review-ico">${fileIco(f.path, 14)}</span>
          <span class="fv-review-dir">${esc(dir && dir !== f.path ? dir + '/' : '')}</span><span class="fv-review-name">${esc(name)}</span>
          <span class="fv-review-counts num"><i class="chg-add">+${f.add}</i><i class="chg-del">-${f.del}</i></span>
        </button>
        <div class="fv-review-body"></div>
      </div>`;
    }).join('')}</div>`;

    bodyEl.querySelectorAll('.fv-review-file').forEach((row) => {
      const path = row.dataset.path;
      const file = tab.files.find(f => f.path === path);
      const body = row.querySelector('.fv-review-body');
      const fill = () => {
        if (body.dataset.built === (split ? 'split' : 'inline')) return;
        body.dataset.built = split ? 'split' : 'inline';
        if (!split) {
          body.innerHTML = window.__kryexRenderDiff?.(file.diff, file.path) || '';
          return;
        }
        // Split mode needs the whole file (old|new panes, not just hunks),
        // so — unlike inline — this is the one path here that fetches.
        body.innerHTML = `<div class="fv-review-loading">Loading…</div>`;
        apiRead(file.path, file.repoRoot).then((res) => {
          if (res?.error || body.dataset.built !== 'split') return;
          body.innerHTML = splitViewHtml(res.content || '', file.diff, detectLang(file.path));
          bindSplitResizer(body);
        });
      };
      if (tab.reviewOpen.has(path)) fill();
      row.querySelector('.fv-review-head').addEventListener('click', () => {
        const nowOpen = row.classList.toggle('open');
        if (nowOpen) { tab.reviewOpen.add(path); fill(); }
        else tab.reviewOpen.delete(path);
      });
    });
  }

  // Scroll so `line` sits mid-pane, exactly (it used to guess from a fraction of the file, which landed off by
  // screens on long files and by the deleted lines in a diff), and flash it so the eye finds it.
  function scrollToLine(line) {
    const pre = codeSurface();
    line = Number(line);
    if (!pre || !(line > 0)) return;
    requestAnimationFrame(() => {
      const row = pre.querySelector(`.fv-row[data-ln="${line}"]`);
      if (row) { row.scrollIntoView({ block: 'center' }); flashEl(row); return; }
      if (pre.classList.contains('fv-dcode-wrap')) {
        const num = [...pre.querySelectorAll('.fv-dnum:not(.del)')].find(c => c.textContent.replace(/[^\d]/g, '') === String(line));
        if (num) { num.scrollIntoView({ block: 'center' }); flashEl(num); flashEl(num.nextElementSibling); }
        return;
      }
      const cs = getComputedStyle(pre);
      const lh = parseFloat(cs.lineHeight) || 20;
      const top = (parseFloat(cs.paddingTop) || 0) + (line - 1) * lh;
      const scroller = pre.scrollHeight > pre.clientHeight + 2 ? pre : bodyEl;
      const base = scroller === pre ? 0 : pre.getBoundingClientRect().top - bodyEl.getBoundingClientRect().top + bodyEl.scrollTop;
      scroller.scrollTop = Math.max(0, base + top - scroller.clientHeight / 2 + lh / 2);
      const wrap = pre.parentElement;
      if (wrap) {
        const f = document.createElement('div');
        f.className = 'fv-line-flash';
        f.style.top = `${pre.offsetTop + top}px`;
        f.style.height = `${lh}px`;
        wrap.appendChild(f);
        setTimeout(() => f.remove(), 1700);
      }
    });
  }
  function flashEl(el) {
    if (!el) return;
    el.classList.remove('fv-flash');
    void el.offsetWidth;
    el.classList.add('fv-flash');
    setTimeout(() => el.classList.remove('fv-flash'), 1700);
  }

  /* ── Tab strip ─────────────────────────────────────────────────────── */
  function renderTabs() {
    if (!tabsEl) return;
    if (!tabOrder.length) { tabsEl.innerHTML = ''; tabsEl.classList.remove('has-tabs'); return; }
    tabsEl.classList.add('has-tabs');
    tabsEl.innerHTML = tabOrder.map(p => `
      <div class="fv-tab${p === activePath ? ' active' : ''}${tabs.get(p)?.preview ? ' preview' : ''}" data-path="${esc(p)}" title="${esc(p === REVIEW_KEY ? 'Review — every file changed this turn' : p)}">
        <span class="fv-tab-ico">${p === REVIEW_KEY ? '<svg class="ico ico-xs"><use href="#i-file-diff"/></svg>' : fileIco(p, 14)}</span>
        <span class="fv-tab-label">${esc(p === REVIEW_KEY ? 'Review' : baseName(p))}</span>
        <button class="fv-tab-close" data-close-tab="${esc(p)}" title="Close"><svg class="ico ico-xs"><use href="#i-x"/></svg></button>
      </div>`).join('');
    tabsEl.querySelectorAll('.fv-tab').forEach(row => {
      row.addEventListener('click', (e) => {
        if (e.target.closest('[data-close-tab]')) return;
        activateTab(row.dataset.path);
      });
      row.addEventListener('dblclick', () => pinTab(row.dataset.path));   // keep a preview tab open
      row.addEventListener('auxclick', (e) => { if (e.button === 1) { e.preventDefault(); closeTab(row.dataset.path); } });
    });
    tabsEl.querySelectorAll('[data-close-tab]').forEach(btn => btn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeTab(btn.dataset.closeTab);
    }));
  }

  function pinTab(path) {
    const t = path && tabs.get(path);
    if (t?.preview) { t.preview = false; renderTabs(); _persistSoon(); }
  }

  function activateTab(path) {
    _persistSoon();
    if (editing) editing = false;   // switching files always discards an unsaved in-progress edit view
    activePath = path;
    const tab = tabs.get(path);
    if (tab?.kind === 'review') {
      setTitle('', `Review · ${tab.files.length} file${tab.files.length === 1 ? '' : 's'}`);
      if (titleIco) titleIco.innerHTML = '<svg class="ico ico-sm"><use href="#i-file-diff"/></svg>';
    } else {
      setTitle(path);
    }
    renderTabs();
    if (tab) renderContent();
    else bodyEl.innerHTML = emptyStateHtml();
  }

  function closeTab(path) {
    _persistSoon();
    const idx = tabOrder.indexOf(path);
    if (idx === -1) return;
    tabOrder.splice(idx, 1);
    tabs.delete(path);
    if (activePath === path) {
      const next = tabOrder[idx] || tabOrder[idx - 1] || tabOrder[tabOrder.length - 1];
      if (next) activateTab(next);
      else {
        activePath = '';
        setTitle('', 'No file open');
        renderTabs();
        bodyEl.innerHTML = emptyStateHtml();
      }
    } else {
      renderTabs();
    }
  }

  /* ── Open / load ───────────────────────────────────────────────────── */
  // opts.preview: opened from the tree / a search result -- with preview tabs on, it replaces the previous preview
  // tab instead of adding one more (italic tab; editing it, double-clicking it or opening it from the chat keeps it).
  async function openFile(path, line, repoRoot, opts = {}) {
    if (!path) return;
    window.__kryexShowPane?.('fileviewer');
    editing = false;
    const already = findOpenTabPath(path);
    if (already) {
      if (!opts.preview && tabs.get(already)?.preview) tabs.get(already).preview = false;
    } else if (opts.preview && fvView.preview) {
      const old = tabOrder.find(k => tabs.get(k)?.preview);
      if (old) { tabs.delete(old); tabOrder = tabOrder.filter(k => k !== old); }
    }
    // Reopening a path already open as a tab (possibly under a slightly
    // different but equivalent spelling — see samePath) reactivates that
    // SAME tab rather than adding a duplicate, matching how a real editor
    // treats "open" on an already-open file.
    const existing = findOpenTabPath(path);
    const key = existing || path;
    if (!tabs.has(key)) { tabs.set(key, { repoRoot: repoRoot || '', content: '', preview: !!(opts.preview && fvView.preview) }); tabOrder.push(key); }
    else if (repoRoot) tabs.get(key).repoRoot = repoRoot;   // keep the freshest known repo root
    activePath = key;
    setTitle(key);
    renderTabs();
    bodyEl.innerHTML = `<div class="fv-skeleton"></div>`;
    const myToken = ++openToken;
    let activeKey = key;   // may be re-pointed below if a search resolves to the real path

    // Actually fetches and settles the tab — called either immediately (an
    // in-repo find, or nothing found anywhere) or later, only after the
    // user explicitly clicks "Read anyway" on an outside-the-project file.
    const finishRead = async (readKey, readRepoRoot) => {
      let res;
      try {
        res = await readInto(readKey, readRepoRoot);
      } catch (e) {
        if (myToken !== openToken || activePath !== readKey) return;
        bodyEl.innerHTML = fileNoticeHtml('Couldn’t read this file', e.message || 'Something went wrong reading it.', readKey);
        return;
      }
      if (myToken !== openToken || activePath !== readKey) return;
      if (res?.error && tooLargeNotice(res.error, readKey)) return;
      if (res?.error) {
        // Most commonly: the agent rewrote this file via a delete+rename
        // (a temp-file write pattern — write new content to X.tmp, delete
        // X, rename X.tmp -> X) sometime AFTER this path was tracked as
        // touched. filesTouched only ever grows, so a path like that stays
        // in the tree/tabs forever even though it no longer exists on disk
        // — clicking it correctly 404s, but nothing ever told the tree.
        // Scrub it from both so it stops being offered as openable.
        bodyEl.innerHTML = fileNoticeHtml('Couldn’t read this file',
          'It may have been deleted or moved, or it lives outside the working directory.', readKey);
        window.__kryexConvStore?.active?.()?.filesTouched?.delete(readKey);
        if (sidebarOpen) renderTree();
        return;
      }
      renderTabs();   // the tab strip must reflect a re-key too, not just this file's content
      renderContent();
      const ln = Number(line);
      if (ln > 0) scrollToLine(ln);
    };

    try {
      const res = await readInto(activeKey, tabs.get(activeKey).repoRoot);
      if (myToken !== openToken || activePath !== activeKey) return;   // superseded by a newer open/switch
      if (!res?.error) {
        renderTabs();
        renderContent();
        const ln = Number(line);
        if (ln > 0) scrollToLine(ln);
        return;
      }
      if (tooLargeNotice(res.error, activeKey)) return;   // exists, just too big -- no search, keep it in the tree

      // ANY 404 falls back to a search — not just a bare filename with no
      // directory at all. A path WITH a directory prefix that still 404s
      // (`frontend/package.json`) is just as often the model's best GUESS
      // at where a file lives, not a confirmed real path from an actual
      // tool call — the directory being wrong doesn't mean the file isn't
      // real, only that the guessed location is. Searching by basename
      // covers both shapes with one fallback.
      const found = await apiFindByName(baseName(activeKey), tabs.get(activeKey).repoRoot);
      if (myToken !== openToken || activePath !== activeKey) return;

      if (!found?.path) {
        bodyEl.innerHTML = fileNoticeHtml('Couldn’t read this file',
          'It may have been deleted or moved, or it lives outside the working directory.', activeKey);
        window.__kryexConvStore?.active?.()?.filesTouched?.delete(activeKey);
        if (sidebarOpen) renderTree();
        return;
      }

      // Found — re-key the tab to the real path either way, so every later
      // operation on it (edit/save, diff, revert) targets the real file,
      // not the guess that got us here.
      const tab = tabs.get(activeKey);
      const realKey = found.path;
      tabs.delete(activeKey);
      tabs.set(realKey, tab);
      const idx = tabOrder.indexOf(activeKey);
      if (idx !== -1) tabOrder[idx] = realKey;
      activeKey = realKey;
      activePath = realKey;
      setTitle(realKey);

      if (found.in_repo) {
        renderTabs();
        await finishRead(realKey, tab.repoRoot);
        return;
      }

      // Outside the project entirely — a file at this point was never
      // touched by any real tool call, only located by searching the
      // user's machine outside their project. Never read it silently;
      // show the consent gate and wait for an explicit click.
      renderTabs();
      bodyEl.innerHTML = outsideRepoConfirmHtml(baseName(realKey), realKey);
      bodyEl.querySelector('[data-fv-outside="read"]')?.addEventListener('click', () => {
        if (myToken !== openToken || activePath !== realKey) return;
        bodyEl.innerHTML = `<div class="fv-skeleton"></div>`;
        finishRead(realKey, tab.repoRoot);
      });
    } catch (e) {
      if (myToken !== openToken || activePath !== activeKey) return;
      bodyEl.innerHTML = fileNoticeHtml('Couldn’t read this file', e.message || 'Something went wrong.', activeKey);
    }
  }

  // Called by stream.js on a file_diff SSE event — refetches whichever OPEN
  // TAB matches this path (not just the active one), so a background tab's
  // cached content doesn't go stale even if you're not currently looking at
  // it; only re-renders immediately if that tab is the one on screen.
  window.__kryexFileViewerNotifyChanged = (path) => {
    if (sidebarOpen) refreshProject();
    let key = findOpenTabPath(path);
    // Fallback: match by bare filename against every open tab. The primary
    // match is a forgiving suffix compare (samePath), which normally catches
    // "query.sql" as the tail of an absolute tab path — but a tool call can
    // hand back a path in a shape that doesn't share a clean path-separator
    // boundary with what the tab was actually opened as (odd casing, a
    // leading "./", etc.). Rather than silently doing nothing and leaving the
    // pane showing stale content while the agent keeps editing it live, fall
    // back to "same filename, any open tab" — imprecise if two same-named
    // files from different folders are open at once, but far better than no
    // live update at all.
    if (!key) {
      const want = baseName(path).toLowerCase();
      for (const p of tabs.keys()) {
        if (baseName(p).toLowerCase() === want) { key = p; break; }
      }
      if (key) {
        try { window.kryex?.log?.('warn', `[fileviewer] live-sync fell back to filename match for "${path}" -> "${key}"`); } catch {}
      }
    }
    if (!key) {
      try { window.kryex?.log?.('warn', `[fileviewer] live-sync: no open tab matched "${path}" — pane will stay stale until the file is reopened`); } catch {}
      return;
    }
    const tab = tabs.get(key);
    if (key === activePath && editing) return;   // don't clobber an in-progress edit
    // BOTH content and diff, every single live edit — not just content. This
    // used to only re-read the file's bytes; the live per-edit diff pushed by
    // mergeFileDiff (stream.js) covers the moment right after ONE edit, but on
    // the SECOND+ edit to the same file in one turn a stale diff from earlier
    // could still be sitting in cv.fileDiffs if that push were ever missed or
    // raced — the file's actual text kept advancing while the comparison it
    // was drawn against did not, which is what made a several-edits-old change
    // (already fixed on disk) reappear next to today's real one. Re-fetching
    // the CUMULATIVE diff (original -> current, computed fresh server-side)
    // on every live edit is the authoritative fix: whatever the on-screen
    // content is, the diff describing it is asked for again at the same
    // moment, not assumed to already be correct.
    // A burst of edits (the agent changing one file several times in a row)
    // is coalesced into ONE refetch + repaint: 250 ms after the last edit,
    // never more than 1 s after the first — instead of re-reading and
    // re-highlighting the whole file once per edit.
    const now = Date.now();
    const pend = _liveRefresh.get(key);
    if (pend) clearTimeout(pend.timer);
    const firstAt = pend ? pend.firstAt : now;
    const delay = Math.max(0, Math.min(250, 1000 - (now - firstAt)));
    _liveRefresh.set(key, { firstAt, timer: setTimeout(() => {
      _liveRefresh.delete(key);
      const t = tabs.get(key);
      if (!t || (key === activePath && editing)) return;
      Promise.all([readInto(key, t.repoRoot), loadCumulativeDiff(key, t.repoRoot)])
        .then(([res]) => {
          if (res?.error || !tabs.has(key)) return;
          if (key === activePath) renderContent();
        }).catch(() => {});
    }, delay) });
  };
  const _liveRefresh = new Map();   // tab path -> { firstAt, timer }

  /* ── Search ────────────────────────────────────────────────────────── */
  /* Find in this file — a compact box at the top-right of the code, the way VS Code does it: match case / whole word /
     regex, "3 of 9", Enter / Shift+Enter between matches (each one scrolled to its exact line), Esc closes. It
     searches the text as you see it, across the highlighter's colour spans (a match like "user.name" sits in several
     of them and used to be missed), and marks at most FIND_MAX matches so a huge file can't freeze the pane. */
  const FIND_MAX = 5000;
  const findOpts = { matchCase: false, word: false, regex: false };
  let matchMarks = [];       // per match: every mark it spans (a match can cross several colour spans)
  let findTotal = 0;
  const fvMain = $('.fv-main');
  if (searchBar && fvMain) {
    fvMain.appendChild(searchBar);            // into the code area, not the header
    searchBar.classList.add('fv-findw');
    searchInput.placeholder = 'Find';
    const toggles = document.createElement('span');
    toggles.className = 'fv-findw-opts';
    toggles.innerHTML = `
      <button type="button" class="fv-findw-opt" data-opt="matchCase" aria-pressed="false" title="Match case (Alt+C)">Aa</button>
      <button type="button" class="fv-findw-opt" data-opt="word" aria-pressed="false" title="Match whole word (Alt+W)"><u>ab</u></button>
      <button type="button" class="fv-findw-opt" data-opt="regex" aria-pressed="false" title="Use regular expression (Alt+R)">.*</button>`;
    searchInput.after(toggles);
    toggles.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-opt]');
      if (!btn) return;
      toggleFindOpt(btn.dataset.opt);
      searchInput.focus();
    });
  }
  function toggleFindOpt(k) {
    findOpts[k] = !findOpts[k];
    searchBar?.querySelector(`[data-opt="${k}"]`)?.setAttribute('aria-pressed', String(findOpts[k]));
    runSearch();
  }
  function openFind() {
    if (!searchBar) return;
    const ftab = tabs.get(activePath);
    if (ftab?.kind === 'doc') return;                                   // page images / slides: nothing to search
    if (ftab && wantsMdPreview(ftab)) { ftab.mdMode = 'code'; renderContent(); }   // search runs on the source
    // Seed with what's selected in the code (one line), like an editor.
    const sel = window.getSelection();
    const picked = sel && !sel.isCollapsed && bodyEl.contains(sel.anchorNode) ? sel.toString() : '';
    if (picked && !picked.includes('\n') && picked.length < 200) searchInput.value = picked;
    searchBar.style.display = 'flex';
    searchInput.focus();
    searchInput.select();
    if (searchInput.value) runSearch();
  }
  function closeFind() {
    if (!searchBar) return;
    searchBar.style.display = 'none';
    clearSearch();
  }

  function clearSearch() {
    const pre = codeSurface();
    $$('.fv-hit', bodyEl).forEach(el => { el.replaceWith(document.createTextNode(el.textContent)); });
    // Unwrapping a match splits its surrounding text into sibling text nodes; merge them back, or the NEXT search
    // could straddle an old split point.
    pre?.normalize();
    searchMatches = []; matchMarks = []; findTotal = 0; searchIdx = -1; searchCount.textContent = '';
    searchBar?.classList.remove('bad', 'none');
  }
  function paintFindCount() {
    if (!searchInput.value) { searchCount.textContent = ''; return; }
    if (!findTotal) { searchCount.textContent = 'No results'; searchBar?.classList.add('none'); return; }
    const more = findTotal > matchMarks.length ? '+' : '';
    searchCount.textContent = `${searchIdx + 1} of ${matchMarks.length}${more}`;
  }
  function focusMatch() {
    $$('.fv-hit-active', bodyEl).forEach(m => m.classList.remove('fv-hit-active'));
    const marks = matchMarks[searchIdx];
    if (!marks) return;
    marks.forEach(m => m.classList.add('fv-hit-active'));
    marks[0].scrollIntoView({ block: 'center', inline: 'nearest' });
    // Sideways: back to the start of the line when the match fits there; otherwise keep it clear of the sticky
    // line numbers (scrollIntoView doesn't know they cover the code's left edge).
    const box = bodyEl.getBoundingClientRect();
    const mr = marks[0].getBoundingClientRect();
    const xInContent = mr.left - box.left + bodyEl.scrollLeft;
    if (xInContent + mr.width < bodyEl.clientWidth - 24) bodyEl.scrollLeft = 0;
    else {
      const g = bodyEl.querySelector('.fv-gutter, .fv-ln, .fv-dnum');
      const gRight = g ? g.getBoundingClientRect().right : box.left;
      if (mr.left < gRight + 12) bodyEl.scrollLeft -= gRight + 12 - mr.left;
    }
    paintFindCount();
  }
  function findRegex(q) {
    let src = findOpts.regex ? q : q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (findOpts.word) src = `\\b(?:${src})\\b`;
    try { return new RegExp(src, findOpts.matchCase ? 'g' : 'gi'); } catch { return null; }
  }
  function runSearch() {
    clearSearch();
    const q = searchInput.value;
    const pre = codeSurface();
    if (!q || !pre) { paintFindCount(); return; }
    const re = findRegex(q);
    if (!re) { searchBar?.classList.add('bad'); searchCount.textContent = 'Invalid regex'; return; }
    // The searchable text: every text node of the code (never the diff gutter's line numbers), with a line break
    // between two diff/split cells so a match can't run from one line into the next.
    const walker = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        return node.parentElement?.closest('.fv-dnum, .sv-num, .fv-gutter, .fv-ln') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
      },
    });
    const nodes = [], starts = [];
    let all = '', lastCell = null, n;
    while ((n = walker.nextNode())) {
      const cell = n.parentElement?.closest('.fv-dcode, .sv-code') || null;
      if (cell !== lastCell && all && !all.endsWith('\n')) all += '\n';
      lastCell = cell;
      nodes.push(n); starts.push(all.length); all += n.nodeValue;
    }
    const found = [];
    let m;
    while ((m = re.exec(all))) {
      if (!m[0].length) { re.lastIndex++; continue; }
      findTotal++;
      if (found.length < FIND_MAX) found.push([m.index, m.index + m[0].length]);
    }
    if (found.length) {
      matchMarks = found.map(() => []);
      let j = 0;
      for (let i = 0; i < nodes.length && j < found.length; i++) {
        const node = nodes[i], ns = starts[i], ne = ns + node.nodeValue.length;
        while (j < found.length && found[j][1] <= ns) j++;
        const segs = [];
        for (let k = j; k < found.length && found[k][0] < ne; k++) {
          segs.push([Math.max(found[k][0], ns) - ns, Math.min(found[k][1], ne) - ns, k]);
        }
        if (!segs.length) continue;
        const text = node.nodeValue, frag = document.createDocumentFragment();
        let at = 0;
        for (const [s0, e0, k] of segs) {
          if (s0 > at) frag.appendChild(document.createTextNode(text.slice(at, s0)));
          const mark = document.createElement('span');
          mark.className = 'fv-hit';
          mark.textContent = text.slice(s0, e0);
          frag.appendChild(mark);
          matchMarks[k].push(mark);
          at = e0;
        }
        if (at < text.length) frag.appendChild(document.createTextNode(text.slice(at)));
        node.parentNode.replaceChild(frag, node);
      }
      searchMatches = matchMarks.map(ms => ms[0]);
      searchIdx = 0;
      focusMatch();
    } else {
      paintFindCount();
    }
  }
  const stepFind = (d) => {
    if (!matchMarks.length) return;
    searchIdx = (searchIdx + d + matchMarks.length) % matchMarks.length;
    focusMatch();
  };
  searchBtn?.addEventListener('click', () => {
    if (searchBar.style.display !== 'none' && document.activeElement === searchInput) closeFind();
    else openFind();
  });
  searchClose?.addEventListener('click', closeFind);
  searchInput?.addEventListener('input', runSearch);
  searchNext?.addEventListener('click', () => stepFind(1));
  searchPrev?.addEventListener('click', () => stepFind(-1));
  searchInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); stepFind(e.shiftKey ? -1 : 1); }
    else if (e.key === 'Escape') { e.preventDefault(); closeFind(); }
    else if (e.altKey && ['c', 'w', 'r'].includes(e.key.toLowerCase())) {
      e.preventDefault();
      toggleFindOpt({ c: 'matchCase', w: 'word', r: 'regex' }[e.key.toLowerCase()]);
    }
  });

  /* ── Copy ──────────────────────────────────────────────────────────── */
  copyBtn?.addEventListener('click', () => {
    const content = tabs.get(activePath)?.content;
    if (!content) return;
    navigator.clipboard?.writeText(content).then(() => {
      const orig = copyBtn.innerHTML;
      copyBtn.innerHTML = `<svg class="ico ico-sm"><use href="#i-check"/></svg>`;
      setTimeout(() => { copyBtn.innerHTML = orig; }, 1200);
    }).catch(() => {});
  });

  /* ── Open in ___ popover ───────────────────────────────────────────── */
  function closeOpenInMenu() { openinMenu?.classList.remove('open'); }
  async function openOpenInMenu(anchor) {
    if (!activePath || !openinMenu) return;
    const reopening = openinMenu.classList.contains('open');
    document.querySelectorAll('.popover.open').forEach(p => p.classList.remove('open'));
    if (reopening) return;

    // The editors on this computer with their own program icons, then the main ones that aren't installed (greyed;
    // choosing one says so). editors.js in the main process finds them; path-menu.js opens them.
    let editors = [];
    try { editors = window.__kryexAllEditors ? await window.__kryexAllEditors() : await window.kryex.file.listEditors(); } catch {}
    const have = editors.filter(ed => ed.installed !== false), missing = editors.filter(ed => ed.installed === false);
    const edIcon = (ed) => (ed.icon && window.__kryexEditorIcon) ? window.__kryexEditorIcon(ed) : '<svg class="ico ico-sm"><use href="#i-code"/></svg>';
    const item = (ed, dim) => `<button class="pop-item${dim ? ' kx-ctx-dim' : ''}" data-editor="${esc(ed.id)}"><span class="kx-ctx-ico">${edIcon(ed)}</span><span class="kx-ctx-label">${esc(ed.label)}</span>${dim ? '<span class="kx-ctx-hint">Not installed</span>' : ''}</button>`;
    openinMenu.innerHTML =
      `<button class="pop-item" data-editor="__reveal"><span class="kx-ctx-ico"><svg class="ico ico-sm"><use href="#i-folder"/></svg></span><span class="kx-ctx-label">${/Mac/i.test(navigator.platform) ? 'Reveal in Finder' : 'Show in File Explorer'}</span></button>`
      + (have.length ? '<div class="pop-sep"></div>' + have.map(ed => item(ed, false)).join('') : '')
      + (missing.length ? '<div class="pop-sep"></div>' + missing.map(ed => item(ed, true)).join('') : '');
    openinMenu.classList.add('open');
    requestAnimationFrame(() => window.__kryexAnchorPopover?.(anchor, openinMenu, { align: 'right', preferBelow: true }));

    openinMenu.querySelectorAll('.pop-item').forEach(btn => btn.addEventListener('click', async (ev) => {
      ev.stopPropagation();
      const id = btn.dataset.editor;
      if (id === '__reveal') {
        await window.kryex.file.revealInExplorer(activePath);
        closeOpenInMenu();
        return;
      }
      // The project folder as the editor's workspace, with this file focused in it (the file's own folder when
      // this session never recorded a project for it).
      const tab = tabs.get(activePath);
      const ed = editors.find(x => x.id === id);
      closeOpenInMenu();
      if (ed && window.__kryexOpenInEditor) window.__kryexOpenInEditor(ed, activePath, tab?.repoRoot || dirName(activePath), 0);
    }));
  }
  openinBtn?.addEventListener('click', (e) => { e.stopPropagation(); openOpenInMenu(openinBtn); });
  document.addEventListener('click', (e) => {
    // ⋯ is now a legitimate opener too, so a click on it must not immediately
    // close the menu it just asked for.
    if (!e.target.closest('#fv-openin-menu')
        && !e.target.closest('#fv-openin-btn')
        && !e.target.closest('#fv-more-btn')) closeOpenInMenu();
  });

  /* ── Text-selection toolbar ────────────────────────────────────────────
     Selecting code now shows a small floating toolbar at the selection,
     instead of the selection just sitting there with nothing to do with it.
     "Request changes" attaches the selected snippet (file + text) to the
     composer as a quoted reference and lets the user finish typing their
     actual ask — it fills the box and stops there. It never sends anything
     itself; only the user's own Send does that, same as every other place
     in this app that touches the conversation (see uact-edit in
     chat-actions.js for the exact same "fill, don't send" pattern this
     mirrors). "Open with…" and "Copy" reuse the file viewer's existing
     external-open and clipboard actions rather than duplicating them. */
  let capturedSelection = { text: '', path: '' };
  function closeSeltipPrompt() { seltip?.querySelector('.fv-seltip-prompt')?.remove(); }
  function closeSeltip() { seltip?.classList.remove('open'); closeSeltipPrompt(); }

  function relativeToRepo(path, repoRoot) {
    if (!repoRoot) return path;
    const norm = (p) => String(p || '').replace(/\\/g, '/').replace(/\/+$/, '');
    const r = norm(repoRoot), p = norm(path);
    return p.startsWith(r + '/') ? p.slice(r.length + 1) : path;
  }
  function flashCheck(btn) {
    const orig = btn.innerHTML;
    btn.innerHTML = `<svg class="ico ico-sm"><use href="#i-check"/></svg> Copied`;
    setTimeout(() => { if (seltip.contains(btn)) btn.innerHTML = orig; }, 1000);
  }

  // `rect` is explicit for a right-click (the click point, whether or not
  // anything is selected); omitted for the selection-driven mouseup path,
  // where it's read off the actual selection range instead. One popover,
  // one anchor call — the earlier version opened a SEPARATE "Open in ___"
  // popover for that item, anchored independently, which is why it could
  // land nowhere near the menu that opened it. Everything lives in this one
  // menu now, "Open with" included as a submenu, so there is nothing left
  // to fall out of sync with the toolbar's own position.
  async function showSeltip(text, rect) {
    if (!seltip) return;
    if (!rect) {
      let range;
      try { range = window.getSelection().getRangeAt(0); } catch { return; }
      rect = range.getBoundingClientRect();
      if (!rect.width && !rect.height) return;   // a genuinely empty range — nothing to anchor to
    }
    capturedSelection = { text, path: activePath };
    const anchor = { getBoundingClientRect: () => rect };
    const tab = tabs.get(activePath);
    const folderPath = tab?.repoRoot || dirName(activePath);

    let editors = [];
    try { editors = await window.kryex.file.listEditors(); } catch {}
    const [primary, ...rest] = editors;
    const otherItems = [{ id: '__reveal', label: 'Show in Explorer', icon: 'external' }, ...rest];

    seltip.innerHTML = `
      ${text ? `<button class="pop-item" data-sel="request"><svg class="ico ico-sm"><use href="#i-pencil"/></svg> Request changes</button>` : ''}
      ${primary ? `<button class="pop-item" data-sel="open-primary"><svg class="ico ico-sm"><use href="#i-code"/></svg> Open in ${esc(primary.label)}</button>` : ''}
      <div class="pop-item-parent">
        <div class="pop-item pop-item-static">
          <svg class="ico ico-sm"><use href="#i-external"/></svg> Open with
          <svg class="ico ico-xs pop-caret"><use href="#i-chevron-right"/></svg>
        </div>
        <div class="pop-submenu">${otherItems.map(it =>
          `<button class="pop-item" data-editor="${esc(it.id)}"><svg class="ico ico-sm"><use href="#i-${it.icon || 'code'}"/></svg> ${esc(it.label)}</button>`
        ).join('')}</div>
      </div>
      <div class="pop-sep"></div>
      ${text ? `<button class="pop-item" data-sel="copy"><svg class="ico ico-sm"><use href="#i-copy"/></svg> Copy selection</button>` : ''}
      <button class="pop-item" data-sel="copypath"><svg class="ico ico-sm"><use href="#i-copy"/></svg> Copy path</button>
      <button class="pop-item" data-sel="copyrelpath"><svg class="ico ico-sm"><use href="#i-copy"/></svg> Copy relative path</button>`;
    seltip.classList.add('open');
    requestAnimationFrame(() => window.__kryexAnchorPopover?.(anchor, seltip, { align: 'left', preferBelow: false }));

    const openWith = async (id) => {
      if (id === '__reveal') { await window.kryex.file.revealInExplorer(activePath); closeSeltip(); return; }
      const res = await window.kryex.file.openIn(id, activePath, folderPath);
      if (res?.ok) closeSeltip();
    };
    seltip.querySelector('[data-sel="open-primary"]')?.addEventListener('click', (e) => { e.stopPropagation(); openWith(primary.id); });
    seltip.querySelectorAll('[data-editor]').forEach(btn => btn.addEventListener('click', (e) => { e.stopPropagation(); openWith(btn.dataset.editor); }));
    seltip.querySelector('[data-sel="copy"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      navigator.clipboard?.writeText(capturedSelection.text).catch(() => {});
      flashCheck(e.currentTarget);
    });
    seltip.querySelector('[data-sel="copypath"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      navigator.clipboard?.writeText(activePath || '').catch(() => {});
      flashCheck(e.currentTarget);
    });
    seltip.querySelector('[data-sel="copyrelpath"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      navigator.clipboard?.writeText(relativeToRepo(activePath, tab?.repoRoot)).catch(() => {});
      flashCheck(e.currentTarget);
    });
    seltip.querySelector('[data-sel="request"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      openSeltipPrompt(anchor);
    });
  }

  // Replaces the menu's content rather than appending below it — this is a
  // different screen of the same popover (type your note → send), not an
  // addition to the item list still sitting there above it.
  function openSeltipPrompt(anchor) {
    seltip.innerHTML = `
      <div class="fv-seltip-prompt">
        <textarea class="fv-seltip-ta" placeholder="What should change here?" rows="2"></textarea>
        <div class="fv-seltip-prompt-actions">
          <button class="fv-seltip-cancel" data-sel="cancel">Cancel</button>
          <button class="fv-seltip-send" data-sel="attach" title="Send"><svg class="ico ico-sm ico-fill"><use href="#i-send"/></svg></button>
        </div>
      </div>`;
    const box = seltip.querySelector('.fv-seltip-prompt');
    const ta = box.querySelector('textarea');
    ta.focus();
    box.querySelector('[data-sel="cancel"]').addEventListener('click', (e) => { e.stopPropagation(); closeSeltip(); });
    box.querySelector('[data-sel="attach"]').addEventListener('click', (e) => {
      e.stopPropagation();
      sendSelectionRequest(ta.value.trim());
      closeSeltip();
      window.getSelection()?.removeAllRanges();
    });
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); box.querySelector('[data-sel="attach"]').click(); }
    });
    requestAnimationFrame(() => window.__kryexAnchorPopover?.(anchor, seltip, { align: 'left', preferBelow: false }));
  }

  // The selection rides along as a real ATTACHMENT chip — the same
  // mechanism a large paste already turns into a "snippet" attachment
  // (see wirePaste in attachments.js) — not text stuffed into the
  // composer. Stuffing it into the textarea was wrong for a reason beyond
  // looks: it also becomes the literal, permanent text of the user's
  // message once sent, so every future read of that turn shows a wall of
  // quoted code above the one line the user actually typed. As an
  // attachment the composer holds only what was typed, the transcript
  // shows a proper chip, and the model still receives the full snippet —
  // exactly how a pasted file already behaves, reused rather than
  // reinvented.
  //
  // Then sends through the EXACT same button the user's own Send does —
  // not a reimplementation of sending, just a programmatic click on the
  // real one, so it can never drift from what a manual send does. The one
  // case this does NOT auto-send: a turn is already running, where
  // #send-btn is wired to STOP that turn instead of sending — clicking it
  // here would silently kill whatever the agent was doing. It falls back
  // to leaving the note typed and the snippet attached in that case,
  // same as before, rather than risk that.
  function sendSelectionRequest(note) {
    const composer = $('#composer-input');
    const sendBtn = $('#send-btn');
    if (!composer) return;
    const cv = window.__kryexConvStore?.active?.();
    // The relative path, not just the bare filename — buildPayload only
    // forwards an attachment's name (see attachments.js), so this is the
    // only way the agent learns which file the snippet actually came from
    // when the tree has more than one file sharing the same basename.
    const srcTab = tabs.get(capturedSelection.path);
    const name = relativeToRepo(capturedSelection.path, srcTab?.repoRoot) || baseName(capturedSelection.path) || 'snippet.txt';
    if (cv && window.__kryexAttachments?.add) {
      window.__kryexAttachments.add(cv, [{
        kind: 'snippet',
        name,
        text: capturedSelection.text,
        lines: capturedSelection.text.split('\n').length,
        size: capturedSelection.text.length,
      }]);
    }
    composer.value = note;
    composer.dispatchEvent(new Event('input', { bubbles: true }));   // trigger autosize
    if (sendBtn && !sendBtn.classList.contains('stop')) {
      sendBtn.click();
    } else {
      composer.focus();
      composer.setSelectionRange(composer.value.length, composer.value.length);
      composer.scrollIntoView({ block: 'nearest' });
    }
  }

  document.addEventListener('mouseup', (e) => {
    if (!seltip || e.target.closest('#fv-seltip')) return;   // acting on the toolbar itself
    const sel = window.getSelection();
    const text = sel?.toString() || '';
    // Scoped to this pane deliberately — a selection made anywhere else in
    // the app (the transcript, the composer) has its own actions already
    // and should never sprout this toolbar too.
    if (!text || !bodyEl.contains(sel.anchorNode)) {
      if (!seltip.querySelector('.fv-seltip-prompt')) closeSeltip();
      return;
    }
    showSeltip(text);
  });
  // Right-click was doing nothing in this pane — no native menu (Electron
  // shows none by default) and nothing built to replace it. This reuses the
  // exact same toolbar: at the current selection if there is one, or a
  // smaller file-level menu anchored at the click point if there isn't.
  bodyEl.addEventListener('contextmenu', (e) => {
    if (!seltip) return;
    e.preventDefault();
    const sel = window.getSelection();
    const text = (sel && bodyEl.contains(sel.anchorNode)) ? (sel.toString() || '') : '';
    showSeltip(text, new DOMRect(e.clientX, e.clientY, 0, 0));
  });
  document.addEventListener('click', (e) => {
    if (e.target.closest('#fv-seltip')) return;
    if (!window.getSelection()?.toString()) closeSeltip();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSeltip(); });

  /* ── Edit in place ──────────────────────────────────────────────────
     No Edit button. Clicking the code IS how you edit it, the way an editor
     works — a separate mode toggle is one step of ceremony between wanting to
     fix a line and fixing it. The header dot marks unsaved changes (VS Code's
     convention), Ctrl/Cmd+S saves, Esc cancels. */
  function beginEdit(caretLine) {
    const tab = tabs.get(activePath);
    // A virtual tab (pasted snippet) has no file behind it — Save would have
    // nowhere to write, so editing isn't offered rather than failing at the
    // last step after the user has typed into it.
    if (!tab || editing || tab.virtual || tab.kind === 'image' || tab.kind === 'doc') return;
    editing = true;
    if (tab.preview) { tab.preview = false; renderTabs(); }      // editing keeps the tab
    // Highlighted-overlay editor: a transparent <textarea> sitting exactly on
    // top of a syntax-highlighted <pre>. A bare textarea can only ever render
    // one flat colour, so entering edit mode used to drop the file from
    // coloured code to plain black-on-white text — the jarring break the user
    // hit. This keeps the exact same rendering while typing.
    //
    // No editor library, matching this file's standing decision (see header):
    // the textarea owns caret/selection/undo, the <pre> owns colour, and the
    // two stay aligned because they share identical font, padding and
    // line-height and scroll together.
    bodyEl.innerHTML = `
      <div class="fv-edit-wrap">
        <pre class="fv-edit-hl" aria-hidden="true"></pre>
        <textarea class="fv-edit-ta" spellcheck="false"></textarea>
      </div>
      <div class="fv-edit-actions">
        <span class="fv-edit-msg"></span>
        <span class="spacer"></span>
        <span class="fv-edit-hint"><kbd>Esc</kbd> cancel <kbd>Ctrl</kbd>+<kbd>S</kbd> save</span>
        <button class="btn btn-outline btn-sm" data-act="cancel">Cancel</button>
        <button class="btn btn-primary btn-sm" data-act="save">Save</button>
      </div>`;
    const hl = bodyEl.querySelector('.fv-edit-hl');
    const lang4 = detectLang(activePath);
    const paintHl = (text) => {
      // Trailing newline needs a placeholder or the <pre> collapses a line
      // short of the textarea and the two drift apart as you type at the end.
      hl.innerHTML = tokenizeToHtml(text, lang4) + '\n';
    };
    const ta = bodyEl.querySelector('textarea');
    ta.value = tab.content;
    ta.focus();
    // Land the caret on the line that was clicked, so editing starts where the
    // user was actually looking instead of at the top of the file.
    if (caretLine > 0) {
      const upto = ta.value.split(/\n/).slice(0, caretLine - 1).join('\n').length;
      ta.setSelectionRange(upto, upto);
      ta.blur(); ta.focus();
    }
    const cancel = () => { editing = false; setDirty(false); renderContent(); };
    const save = async () => {
      const msgEl = bodyEl.querySelector('.fv-edit-msg');
      const newContent = ta.value;
      try {
        const res = await apiWrite(activePath, newContent, tab.repoRoot);
        if (res?.error) { if (msgEl) msgEl.textContent = res.error; return; }
        tab.content = newContent;
        editing = false;
        setDirty(false);
        renderContent();
      } catch (e) {
        if (msgEl) msgEl.textContent = `Save failed: ${e.message}`;
      }
    };
    paintHl(ta.value);
    ta.addEventListener('input', () => { paintHl(ta.value); setDirty(ta.value !== tab.content); });
    ta.addEventListener('scroll', () => { hl.scrollTop = ta.scrollTop; hl.scrollLeft = ta.scrollLeft; });
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); cancel(); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
    });
    bodyEl.querySelector('[data-act="cancel"]').addEventListener('click', cancel);
    bodyEl.querySelector('[data-act="save"]').addEventListener('click', save);
  }
  // Editing is something you choose, never a side effect of clicking to read: a click shows a small "Edit" button
  // where you clicked (it goes away by itself); that button or a double-click starts editing at that line. A single
  // click used to drop straight into edit mode, so just clicking around in a file changed what was on screen.
  function editableClick(e, allowSelection) {
    if (editing) return 0;
    if (e.target.closest('a, button, .fv-edit-actions, .fv-edit-hint, .fv-findw')) return 0;   // never hijack a control
    if (e.target.closest('.sv-resizer')) return 0;                   // the divider is not the file
    if (Date.now() - svDragEndedAt < 400) return 0;                  // trailing click from a drag
    // A click that ENDS a drag-selection is "I was selecting", not "I want to edit".
    if (!allowSelection && window.getSelection()?.toString()) return 0;
    // Side-by-side is a COMPARISON, not a document: editing is offered from the ⋯ menu there.
    if (bodyEl.querySelector('.sv-wrap')) return 0;
    const tab = tabs.get(activePath);
    if (!tab || tab.virtual || tab.kind === 'image' || tab.kind === 'review' || tab.kind === 'doc') return 0;
    if (bodyEl.querySelector('.fv-md-body')) return 0;               // the Markdown preview reads; Edit is its button
    // The clicked line from the click's Y offset: every row of the plain <pre> and the diff grid is the same height.
    const rowEl = e.target.closest('.fv-row');
    if (rowEl) return Number(rowEl.dataset.ln) || 1;
    const pre = codeSurface();
    let line = 1;
    if (pre) {
      const lh = parseFloat(getComputedStyle(pre).lineHeight);
      if (lh > 0) line = Math.max(1, Math.floor((e.clientY - pre.getBoundingClientRect().top) / lh) + 1);
    }
    return line;
  }
  let editHint = null, editHintTimer = 0;
  function hideEditHint() { clearTimeout(editHintTimer); editHint?.remove(); editHint = null; }
  bodyEl.addEventListener('click', (e) => {
    const line = editableClick(e, false);
    hideEditHint();
    if (!line) return;
    const host = bodyEl.getBoundingClientRect();
    editHint = document.createElement('button');
    editHint.type = 'button';
    editHint.className = 'fv-edit-hint';
    editHint.innerHTML = `<svg class="ico ico-xs"><use href="#i-pencil"/></svg> Edit <span class="fv-edit-hint-line">line ${line}</span>`;
    editHint.title = 'Edit this file (or double-click the code)';
    editHint.style.left = `${Math.min(Math.max(8, e.clientX - host.left + 10), host.width - 130) + bodyEl.scrollLeft}px`;
    editHint.style.top = `${Math.max(4, e.clientY - host.top - 34) + bodyEl.scrollTop}px`;
    editHint.addEventListener('click', (ev) => { ev.stopPropagation(); hideEditHint(); beginEdit(line); });
    bodyEl.appendChild(editHint);
    editHintTimer = setTimeout(hideEditHint, 2600);
  });
  bodyEl.addEventListener('dblclick', (e) => {
    const line = editableClick(e, true);
    if (!line) return;
    hideEditHint();
    window.getSelection()?.removeAllRanges();
    beginEdit(line);
  });
  bodyEl.addEventListener('scroll', hideEditHint, { passive: true, capture: true });   // the code may scroll itself
  editBtn?.addEventListener('click', () => beginEdit(0));   // legacy button, if present

  /* ── Changed-region navigation ──────────────────────────────────────
     Jump between the agent's touched regions, the way a code-review tool
     does, instead of hunting for coloured lines by scrolling. */
  let hunkTops = [];
  let hunkAt = -1;
  function refreshHunkNav() {
    // Both layouts: inline marks grid cells with .fv-dcode.add/.del, split
    // marks code cells with .sv-code.add/.del. Querying only the inline
    // classes left the change-navigator permanently empty in side-by-side.
    hunkTops = [...bodyEl.querySelectorAll(
      '.fv-dcode.add, .fv-dcode.del, .sv-code.add, .sv-code.del')]
      .reduce((acc, el) => {
        const t = el.offsetTop;
        // Collapse a run of adjacent changed lines into ONE stop — otherwise
        // "next change" steps one line at a time through a 40-line block.
        if (!acc.length || t - acc[acc.length - 1] > 24) acc.push(t);
        return acc;
      }, []);
    hunkAt = -1;
    if (hunkNav) hunkNav.style.display = hunkTops.length ? '' : 'none';
    if (hunkStat) hunkStat.textContent = hunkTops.length
      ? `${hunkTops.length} change${hunkTops.length === 1 ? '' : 's'}` : '';
  }
  function gotoHunk(dir) {
    if (!hunkTops.length) return;
    hunkAt = (hunkAt + dir + hunkTops.length) % hunkTops.length;
    bodyEl.scrollTo({ top: Math.max(0, hunkTops[hunkAt] - 80), behavior: 'smooth' });
    if (hunkStat) hunkStat.textContent = `${hunkAt + 1} / ${hunkTops.length}`;
  }
  hunkPrev?.addEventListener('click', () => gotoHunk(-1));
  hunkNext?.addEventListener('click', () => gotoHunk(1));
  document.addEventListener('keydown', (e) => {
    if (!e.altKey || editing) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); gotoHunk(1); }
    if (e.key === 'ArrowUp')   { e.preventDefault(); gotoHunk(-1); }
  });

  /* ── ⋯ menu ─────────────────────────────────────────────────────────
     Everything that used to be its own header glyph. One control keeps the
     header readable at any pane width, and gives these actions room for real
     labels instead of icon-only guesswork. */
  function closeMoreMenu() { moreMenu?.classList.remove('open'); moreBtn?.classList.remove('open'); }
  moreBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!moreMenu) return;
    const reopening = moreMenu.classList.contains('open');
    document.querySelectorAll('.popover.open').forEach(p => p.classList.remove('open'));
    closeMoreMenu();
    if (reopening) return;
    const tab = tabs.get(activePath);
    const split = window.__kryexDiffMode?.() === 'split';
    const hasDiff = !!currentDiff();
    const hasSessionDiff = !!currentDiff('session');
    moreMenu.innerHTML = `
      ${hasSessionDiff ? `<button class="pop-item" data-more="${isReverted() ? 'redo' : 'undo'}">
        <svg class="ico ico-sm"><use href="#i-${isReverted() ? 'redo' : 'undo'}"/></svg>
        ${isReverted() ? 'Re-apply agent changes' : 'Revert agent changes'}
      </button>
      <div class="pop-sep"></div>` : ''}
      ${hasDiff ? `<button class="pop-item" data-more="difftoggle">
        <svg class="ico ico-sm"><use href="#i-${split ? 'inline' : 'split'}"/></svg>
        ${split ? 'Inline diff' : 'Side-by-side diff'}
      </button><div class="pop-sep"></div>` : ''}
      <button class="pop-item" data-more="edit"><svg class="ico ico-sm"><use href="#i-pencil"/></svg> Edit file</button>
      <button class="pop-item" data-more="copy"><svg class="ico ico-sm"><use href="#i-copy"/></svg> Copy contents</button>
      <button class="pop-item" data-more="copypath"><svg class="ico ico-sm"><use href="#i-link"/></svg> Copy path</button>
      <div class="pop-sep"></div>
      <button class="pop-item" data-more="openin"><svg class="ico ico-sm"><use href="#i-external"/></svg> Open in…</button>
      <button class="pop-item" data-more="reveal"><svg class="ico ico-sm"><use href="#i-folder"/></svg> Reveal in folder</button>
      <div class="pop-sep"></div>
      <div class="pop-section">View</div>
      ${viewItem('tree', 'Show file tree', sidebarOpen, 'Ctrl+Shift+Y')}
      ${viewItem('treeside', 'File tree on the right', fvView.treeSide === 'right')}
      ${viewItem('wrap', 'Word wrap', fvView.wrap, 'Alt+Z')}
      ${viewItem('preview', 'Preview tabs', fvView.preview)}
      <div class="fv-view-row"><span>Tab size</span><span class="fv-seg">${[2, 4, 8].map(n =>
        `<button type="button" data-tabsize="${n}" class="${fvView.tabSize === n ? 'on' : ''}">${n}</button>`).join('')}</span></div>
      <div class="fv-view-row"><span>Font size</span><span class="fv-seg">
        <button type="button" data-font="-1" title="Smaller">−</button><b>${fvView.fontSize}</b><button type="button" data-font="1" title="Larger">+</button></span></div>`;
    moreMenu.classList.add('open');
    moreBtn.classList.add('open');
    requestAnimationFrame(() => window.__kryexAnchorPopover?.(moreBtn, moreMenu, { align: 'right', preferBelow: true }));
    moreMenu.querySelectorAll('.pop-item').forEach(it => it.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const a = it.dataset.more;
      closeMoreMenu();
      if (a === 'undo' || a === 'redo') fvRevert(a === 'undo' ? 'revert' : 'reapply');
      else if (a === 'difftoggle') {
        try {
          localStorage.setItem('kryexDiffMode',
            window.__kryexDiffMode?.() === 'split' ? 'inline' : 'split');
        } catch {}
        renderContent();
      }
      else if (a === 'edit') beginEdit(0);
      else if (a === 'copy') navigator.clipboard?.writeText(tab?.content || '');
      else if (a === 'copypath') navigator.clipboard?.writeText(activePath || '');
      else if (a === 'openin' || a === 'reveal') openOpenInMenu(moreBtn);
      else if (a === 'tree') toggleTree();
      else if (a === 'treeside') { fvView.treeSide = fvView.treeSide === 'right' ? 'left' : 'right'; saveFvView(); applyFvView(); }
      else if (a === 'wrap') toggleWrap();
      else if (a === 'preview') { fvView.preview = !fvView.preview; saveFvView(); if (!fvView.preview) { tabs.forEach(t => { t.preview = false; }); renderTabs(); } }
    }));
    moreMenu.querySelectorAll('[data-tabsize]').forEach(b => b.addEventListener('click', (ev) => {
      ev.stopPropagation();
      fvView.tabSize = Number(b.dataset.tabsize);
      saveFvView(); applyFvView();
      moreMenu.querySelectorAll('[data-tabsize]').forEach(x => x.classList.toggle('on', x === b));
    }));
    moreMenu.querySelectorAll('[data-font]').forEach(b => b.addEventListener('click', (ev) => {
      ev.stopPropagation();
      fvView.fontSize = Math.min(20, Math.max(10, fvView.fontSize + Number(b.dataset.font)));
      saveFvView(); applyFvView();
      const label = moreMenu.querySelector('.fv-seg b');
      if (label) label.textContent = String(fvView.fontSize);
    }));
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#fv-more-menu') && !e.target.closest('#fv-more-btn')) closeMoreMenu();
  });
  function viewItem(key, label, on, kbd) {
    return `<button class="pop-item fv-view-item" data-more="${key}" role="menuitemcheckbox" aria-checked="${!!on}">
      <svg class="ico ico-sm fv-view-check"><use href="#i-check"/></svg><span class="fv-view-label">${label}</span>${kbd ? `<kbd>${kbd}</kbd>` : ''}</button>`;
  }
  function toggleTree() {
    setSidebarOpen(!sidebarOpen);
    try { localStorage.setItem('kryexFvExplorer', sidebarOpen ? '1' : '0'); } catch {}
  }
  function toggleWrap() {
    fvView.wrap = !fvView.wrap;
    saveFvView(); applyFvView();
    if (activePath && !editing) renderContent();
  }
  // Ctrl+Shift+Y: file tree; Alt+Z: word wrap -- while the file panel is open.
  document.addEventListener('keydown', (e) => {
    if (!window.__kryexPaneVisible?.('fileviewer')) return;
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'y') { e.preventDefault(); toggleTree(); }
    else if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.key.toLowerCase() === 'z'
             && !e.target.closest?.('input, textarea, [contenteditable]')) { e.preventDefault(); toggleWrap(); }
  });

  /* ── Explorer sidebar ──────────────────────────────────────────────
     Two parts. On top, the PROJECT this session works in: the real folder
     tree, read one level at a time as folders open (file_tree.py via
     /code/files/tree), with git marks the way an editor's explorer shows
     them (M modified, U untracked, A added, D deleted, C conflict; a dot on a
     folder holding changes). Under it, "Other files": anything the agent
     touched outside that folder. A session with no project at all shows just
     the touched files, as it always did.

     The project is the session's workspace; for a session never moved into
     one, the folder it was really working in (the sidebar's work_path);
     failing both, its own scratch folder ("Session files"). */
  function projectFor(cv) {
    const id = cv?.convId || window.__kryexCurrentConvId?.();
    const row = id ? window.__kryexSessionRow?.(id) : null;
    if (row?.group_repo_path) return { root: row.group_repo_path, kind: 'repo' };
    if (row?.work_path) return { root: row.work_path, kind: 'inferred' };
    const raw = cv?.repoRoot || row?.repo_path || window.__kryexWorkspacePath || '';
    if (!raw || /(^|[\\/])kryex_local_session[\\/]?$/i.test(raw)) return null;
    return { root: raw, kind: row && row.group_repo_path === '' ? 'sandbox' : 'repo' };
  }
  const pathKey = (p) => normPath(p).toLowerCase();
  function isInside(root, p) {
    const n = normPath(p);
    if (!/^([a-z]:\/|\/)/i.test(n)) return true;          // relative: resolved against the project
    const r = pathKey(root);
    const k = n.toLowerCase();
    return k === r || k.startsWith(r + '/');
  }
  function joinPath(root, rel) {
    const sep = root.includes('\\') ? '\\' : '/';
    return root.replace(/[\\/]+$/, '') + sep + rel.split('/').join(sep);
  }

  const trees = new Map();   // project root -> { dirs, open, loading, git, gitLoading, at }
  function treeFor(root) {
    let t = trees.get(root);
    if (!t) {
      t = { dirs: new Map(), open: new Set(), loading: new Set(), git: undefined, gitLoading: false, at: 0 };
      trees.set(root, t);
    }
    return t;
  }
  async function loadDir(root, rel) {
    const t = treeFor(root);
    if (t.loading.has(rel)) return;
    t.loading.add(rel);
    try {
      const { body } = await window.__rpc('POST', '/code/files/tree', { root, path: rel });
      t.dirs.set(rel, body?.ok
        ? { entries: body.entries || [], truncated: !!body.truncated }
        : { entries: [], error: body?.error || 'Couldn’t read this folder.' });
    } catch (e) {
      t.dirs.set(rel, { entries: [], error: e?.message || 'Couldn’t read this folder.' });
    } finally {
      t.loading.delete(rel);
      t.at = Date.now();
    }
    scheduleTreePaint();
  }
  // Git status -> lookups by lower-cased forward-slash path: each changed file's code, and for every folder above
  // it (up to the project root) the most important code beneath it.
  const GIT_RANK = { C: 5, D: 4, M: 3, R: 2, A: 2, U: 1 };
  const GIT_LABEL = { M: 'Modified', U: 'Untracked', A: 'Added', D: 'Deleted', R: 'Renamed', C: 'Conflict' };
  async function loadGit(root) {
    const t = treeFor(root);
    if (t.gitLoading) return;
    t.gitLoading = true;
    let body = null;
    try { ({ body } = await window.__rpc('POST', '/code/files/git', { root })); } catch {}
    t.gitLoading = false;
    const files = new Map(), dirs = new Map();
    if (body?.repo) {
      const rootK = pathKey(root);
      for (const [abs, code] of Object.entries(body.files || {})) {
        const k = pathKey(abs);
        files.set(k, code);
        let d = k.slice(0, k.lastIndexOf('/'));
        while (d.length > rootK.length && d.startsWith(rootK + '/')) {
          const prev = dirs.get(d);
          if (!prev || GIT_RANK[code] > GIT_RANK[prev]) dirs.set(d, code);
          d = d.slice(0, d.lastIndexOf('/'));
        }
      }
    }
    t.git = { repo: !!body?.repo, branch: body?.branch || '', files, dirs };
    scheduleTreePaint();
  }
  let treePaintTimer = 0;
  function scheduleTreePaint() {
    if (treePaintTimer) return;
    // A timer, not rAF: rAF doesn't fire while the window is hidden/occluded, and the tree must be current on return.
    treePaintTimer = setTimeout(() => { treePaintTimer = 0; if (sidebarOpen) renderTree(); }, 16);
  }
  // Re-read what's on screen (open folders + git) — after the agent edits, at the end of a turn, on focus.
  let projRefreshTimer = 0;
  function refreshProject(delay = 700) {
    clearTimeout(projRefreshTimer);
    projRefreshTimer = setTimeout(() => {
      if (!sidebarOpen || !window.__kryexPaneVisible?.('fileviewer')) return;
      const proj = projectFor(window.__kryexConvStore?.active?.());
      if (!proj) return;
      const t = treeFor(proj.root);
      for (const rel of [...t.dirs.keys()]) {
        if (rel === '' || t.open.has(rel)) loadDir(proj.root, rel);
        else t.dirs.delete(rel);                 // closed folders re-read when opened again
      }
      loadGit(proj.root);
    }, delay);
  }

  function projRowsHtml(root, t, rel, depth) {
    const d = t.dirs.get(rel);
    const pad = depth * 12 + 26;
    if (!d) return `<div class="fv-tree-note" style="padding-left:${pad}px"><span class="fv-tree-spin"></span>Loading…</div>`;
    if (d.error) return `<div class="fv-tree-note" style="padding-left:${pad}px">${esc(d.error)}</div>`;
    if (!d.entries.length) return `<div class="fv-tree-note" style="padding-left:${pad}px">Empty folder</div>`;
    const git = t.git?.repo ? t.git : null;
    const active = activePath ? pathKey(activePath) : '';
    let html = '';
    for (const e of d.entries) {
      const abs = joinPath(root, e.rel);
      const k = pathKey(abs);
      const indent = depth * 12 + 6;
      if (e.dir) {
        const open = t.open.has(e.rel);
        const g = git?.dirs.get(k) || '';
        html += `<div class="fv-tree-row fv-ptree-dir${open ? ' open' : ''}${e.heavy ? ' heavy' : ''}${g ? ' git-' + g : ''}" style="padding-left:${indent}px" data-rel="${esc(e.rel)}" role="treeitem" aria-expanded="${open}" title="${esc(e.rel)}">
          <svg class="ico ico-xs fv-chevron"><use href="#i-chevron-right"/></svg>${folderIco(open)}<span class="fv-tree-name">${esc(e.name)}</span>${g ? `<span class="fv-git-dot" title="Contains changes"></span>` : ''}</div>`;
        if (open) html += projRowsHtml(root, t, e.rel, depth + 1);
      } else {
        const g = git?.files.get(k) || '';
        html += `<div class="fv-tree-row fv-tree-file fv-ptree-file${k === active ? ' fv-tree-file-open' : ''}${g ? ' git-' + g : ''}" style="padding-left:${indent + 16}px" data-path="${esc(abs)}" data-repo-root="${esc(root)}" role="treeitem" title="${esc(e.rel)}">
          ${fileIco(e.name, 16)}<span class="fv-tree-name">${esc(e.name)}</span>${g ? `<span class="fv-git-mark" title="${GIT_LABEL[g] || ''}">${g}</span>` : ''}</div>`;
      }
    }
    if (d.truncated) html += `<div class="fv-tree-note" style="padding-left:${depth * 12 + 22}px">Showing the first ${d.entries.length.toLocaleString()} items</div>`;
    return html;
  }

  // The touched-files tree (also "Other files" under a project). entries: [absPath, { kind: 'file'|'dir', repoRoot }][]
  // — kind decides whether the DEEPEST segment of a given path renders as an openable file leaf or stays a plain
  // folder. Without this, a directory the agent only ever *listed* (list_files/directory_tree) rendered as a bogus
  // clickable "file" that 404'd on open — there was never any file content to read.
  function buildTree(entries) {
    const root = { children: new Map() };
    for (const [absPath, meta] of entries) {
      const parts = normPath(absPath).split('/').filter(Boolean);
      let node = root;
      parts.forEach((part, idx) => {
        const isLast = idx === parts.length - 1;
        if (!node.children.has(part)) {
          node.children.set(part, { name: part, children: new Map(), isFile: false, fullPath: null, repoRoot: null });
        }
        const child = node.children.get(part);
        if (isLast && meta.kind === 'file') {
          child.isFile = true;
          child.fullPath = absPath;
          child.repoRoot = meta.repoRoot || '';
        }
        node = child;
      });
    }
    return root;
  }
  function renderTreeNode(node, depth) {
    const entries = [...node.children.values()].sort((a, b) =>
      a.isFile === b.isFile ? a.name.localeCompare(b.name) : (a.isFile ? 1 : -1));
    let html = '';
    for (const child of entries) {
      const indent = depth * 12 + 6;
      if (child.isFile) {
        const isOpen = !!findOpenTabPath(child.fullPath);
        html += `<div class="fv-tree-row fv-tree-file${isOpen ? ' fv-tree-file-open' : ''}" style="padding-left:${indent + 16}px" data-path="${esc(child.fullPath)}" data-repo-root="${esc(child.repoRoot)}" title="${esc(child.fullPath)}">
          ${fileIco(child.name, 16)}<span class="fv-tree-name">${esc(child.name)}</span></div>`;
      } else {
        // Collapse single-child directory chains into one row (VS-Code style):
        // "repo > agentic-service > src" becomes "repo/agentic-service/src"
        // so a deeply-nested file is visible without expanding four separate
        // folders — the exact "opened the folder but no files show" confusion,
        // where each click only revealed the NEXT lone sub-folder.
        let dirNode = child;
        let label = child.name;
        while (dirNode.children.size === 1) {
          const only = [...dirNode.children.values()][0];
          if (only.isFile) break;     // stop before a file — it stays its own leaf
          label += '/' + only.name;
          dirNode = only;
        }
        html += `<div class="fv-tree-row fv-tree-dir" style="padding-left:${indent}px">
          <svg class="ico ico-xs fv-chevron"><use href="#i-chevron-right"/></svg>${folderIco(true)}<span class="fv-tree-name">${esc(label)}</span></div>
          <div class="fv-tree-children">${renderTreeNode(dirNode, depth + 1)}</div>`;
      }
    }
    return html;
  }

  /* ── Search in the project ────────────────────────────────────────────
     The box at the top of the explorer (Ctrl+P). Typing finds files by name
     anywhere in the project; starting with "?" searches INSIDE the files and
     lists every matching line (click one: the file opens at that line with
     the word highlighted). The header's search button is the other search —
     find within the open file (Ctrl+F). A session with no project filters
     the files it touched. Results replace the tree while there's a query. */
  if (sidebarEl) {
    sidebarEl.innerHTML = `<div class="fv-find">
        <svg class="ico ico-xs fv-find-lens"><use href="#i-search"/></svg>
        <input class="fv-find-input" type="text" spellcheck="false" autocomplete="off"
          placeholder="Search files  ·  ? searches inside"
          aria-label="Search files in this project (Ctrl+P). Start with ? to search inside files.">
        <button type="button" class="fv-find-clear" title="Clear (Esc)" hidden><svg class="ico ico-xs"><use href="#i-x"/></svg></button>
      </div>
      <div class="fv-tree-host"></div>`;
  }
  const findInput = sidebarEl?.querySelector('.fv-find-input');
  const findClear = sidebarEl?.querySelector('.fv-find-clear');
  const treeHost = sidebarEl?.querySelector('.fv-tree-host');
  let findQuery = '';
  let findState = null;      // { mode: 'name'|'content', q, loading, items, total, truncated, error, note }
  let findToken = 0, findTimer = 0, findSel = 0;

  function hlTerms(text, terms) {
    const list = terms.filter(Boolean).map(t => t.toLowerCase());
    if (!list.length) return esc(text);
    const low = text.toLowerCase();
    const marks = new Array(text.length).fill(false);
    for (const t of list) {
      let i = low.indexOf(t);
      while (i >= 0) { for (let k = i; k < i + t.length; k++) marks[k] = true; i = low.indexOf(t, i + t.length); }
    }
    let out = '', open = false;
    for (let k = 0; k < text.length; k++) {
      if (marks[k] && !open) { out += '<mark>'; open = true; }
      if (!marks[k] && open) { out += '</mark>'; open = false; }
      out += esc(text[k]);
    }
    return out + (open ? '</mark>' : '');
  }
  function parseFind() {
    const raw = findQuery.trim();
    const content = raw.startsWith('?');
    return { content, q: content ? raw.slice(1).trim() : raw };
  }
  function scheduleFind() {
    clearTimeout(findTimer);
    if (findClear) findClear.hidden = !findQuery;
    if (!findQuery.trim()) { findState = null; findToken++; renderTree(); return; }
    const { content } = parseFind();
    findTimer = setTimeout(runFind, content ? 320 : 140);
  }
  async function runFind() {
    const { content, q } = parseFind();
    const mode = content ? 'content' : 'name';
    const proj = projectFor(window.__kryexConvStore?.active?.());
    const tok = ++findToken;
    findSel = 0;
    if (!q) { findState = { mode, q, note: content ? 'Type what to look for inside the files.' : '' }; paintFind(); return; }
    if (!proj) {
      if (content) { findState = { mode, q, note: 'Searching inside files needs a project folder — move this session into one.' }; paintFind(); return; }
      const cv = window.__kryexConvStore?.active?.();
      const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
      const paths = [...new Set([...(cv?.filesTouched ? [...cv.filesTouched.keys()] : []), ...tabOrder.filter(p => !p.startsWith('kryex://'))])];
      const items = paths.filter(p => terms.every(t => normPath(p).toLowerCase().includes(t)))
        .map(p => ({ abs: p, name: baseName(p), dir: dirName(p), root: tabs.get(p)?.repoRoot || '' }));
      findState = { mode, q, items, total: items.length, truncated: false };
      paintFind();
      return;
    }
    if (content && q.length < 2) { findState = { mode, q, note: 'Type at least 2 characters to search inside files.' }; paintFind(); return; }
    findState = { ...(findState?.mode === mode ? findState : {}), mode, q, loading: true, error: '', note: '' };
    paintFind();
    let body = null;
    try { ({ body } = await window.__rpc('POST', '/code/files/search', { root: proj.root, query: q, mode })); } catch (e) { body = { ok: false, error: e?.message }; }
    if (tok !== findToken) return;                               // a newer query is on its way
    if (!body?.ok) { findState = { mode, q, error: body?.error || 'Search failed.' }; paintFind(); return; }
    const root = proj.root;
    const items = mode === 'name'
      ? body.results.map(r => ({ abs: joinPath(root, r.rel), name: r.name, dir: r.rel.includes('/') ? r.rel.slice(0, r.rel.lastIndexOf('/')) : '', root }))
      : body.results.map(r => ({ abs: joinPath(root, r.rel), name: baseName(r.rel), dir: r.rel.includes('/') ? r.rel.slice(0, r.rel.lastIndexOf('/')) : '', root, hits: r.hits }));
    findState = { mode, q, items, total: mode === 'name' ? body.total : body.hits, files: body.files, truncated: body.truncated };
    paintFind();
  }
  function paintFind() {
    if (!treeHost) return;
    const st = findState;
    let html = '';
    if (!st || (st.loading && !st.items)) {
      html = `<div class="fv-tree-note fv-find-note"><span class="fv-tree-spin"></span>Searching…</div>`;
    } else if (st.error || st.note) {
      html = `<div class="fv-find-empty">${esc(st.error || st.note)}</div>`;
    } else if (!st.items.length) {
      html = `<div class="fv-find-empty">${st.mode === 'name'
        ? `No files named like “${esc(st.q)}”.<br><span>Start with <b>?</b> to search inside files instead.</span>`
        : `“${esc(st.q)}” isn’t in any file here.`}</div>`;
    } else if (st.mode === 'name') {
      const terms = st.q.split(/\s+/);
      html = `<div class="fv-find-sum">${st.total.toLocaleString()} file${st.total === 1 ? '' : 's'}${st.total > st.items.length ? ` · showing ${st.items.length}` : ''}${st.truncated ? ' · stopped early' : ''}${st.loading ? '<span class="fv-tree-spin"></span>' : ''}</div>`;
      html += st.items.map((it, i) => `<div class="fv-tree-row fv-tree-file fv-find-row" data-i="${i}" data-path="${esc(it.abs)}" data-repo-root="${esc(it.root)}" title="${esc(it.abs)}">
          ${fileIco(it.name, 16)}<span class="fv-tree-name">${hlTerms(it.name, terms)}</span><span class="fv-find-dir">&lrm;${hlTerms(it.dir, terms)}&lrm;</span></div>`).join('');
    } else {
      html = `<div class="fv-find-sum">${st.total.toLocaleString()} match${st.total === 1 ? '' : 'es'} in ${st.files} file${st.files === 1 ? '' : 's'}${st.truncated ? ' · first results' : ''}${st.loading ? '<span class="fv-tree-spin"></span>' : ''}</div>`;
      let i = 0;
      for (const it of st.items) {
        html += `<div class="fv-tree-row fv-tree-file fv-find-file" data-i="${i++}" data-path="${esc(it.abs)}" data-repo-root="${esc(it.root)}" data-find="${esc(st.q)}" title="${esc(it.abs)}">
            ${fileIco(it.name, 16)}<span class="fv-tree-name">${esc(it.name)}</span><span class="fv-find-dir">&lrm;${esc(it.dir)}&lrm;</span><span class="fv-find-count">${it.hits.length}</span></div>`;
        for (const h of it.hits) {
          html += `<div class="fv-tree-row fv-tree-file fv-find-hit" data-i="${i++}" data-path="${esc(it.abs)}" data-repo-root="${esc(it.root)}" data-line="${h.line}" data-find="${esc(st.q)}" title="${esc(it.name)}:${h.line}">
              <span class="fv-find-ln">${h.line}</span><span class="fv-find-text">${hlTerms(h.text.replace(/\t/g, '  ').trimStart(), [st.q])}</span></div>`;
        }
      }
    }
    treeHost.innerHTML = html;
    markFindSel(false);
  }
  function findRows() { return treeHost ? [...treeHost.querySelectorAll('.fv-find-row, .fv-find-hit, .fv-find-file')] : []; }
  function markFindSel(scroll) {
    const rows = findRows();
    rows.forEach((r, i) => r.classList.toggle('sel', i === findSel));
    if (scroll) rows[findSel]?.scrollIntoView({ block: 'nearest' });
  }
  // Open a row's file: at its line for a match, with that word found in the file.
  async function openFromRow(row) {
    const line = Number(row.dataset.line) || null;
    const q = row.dataset.find;
    const p = openFile(row.dataset.path, line, row.dataset.repoRoot, { preview: true });
    scheduleTreePaint();          // move the open-file highlight now (openFile sets activePath straight away)
    if (!q) return;
    await p;
    if (!searchBar || !searchInput) return;
    searchBar.style.display = 'flex';
    searchInput.value = q;
    runSearch();
    searchInput.blur();               // the file has the focus; the box just shows the matches
    if (line && searchMatches.length > 1) {
      // runSearch jumps to the first match; land on the one at the clicked line instead.
      const pre = codeSurface();
      const lh = parseFloat(getComputedStyle(pre || bodyEl).lineHeight) || 20;
      const top0 = pre ? pre.getBoundingClientRect().top - pre.scrollTop : 0;
      const target = (line - 1) * lh;
      let best = 0, bestD = Infinity;
      searchMatches.forEach((m, i) => {
        const d = Math.abs(m.getBoundingClientRect().top - top0 - target);
        if (d < bestD) { bestD = d; best = i; }
      });
      searchIdx = best;
      focusMatch();
    }
  }
  findInput?.addEventListener('input', () => { findQuery = findInput.value; scheduleFind(); });
  findInput?.addEventListener('keydown', (e) => {
    const rows = findRows();
    if (e.key === 'ArrowDown' && rows.length) { e.preventDefault(); findSel = Math.min(rows.length - 1, findSel + 1); markFindSel(true); }
    else if (e.key === 'ArrowUp' && rows.length) { e.preventDefault(); findSel = Math.max(0, findSel - 1); markFindSel(true); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      clearTimeout(findTimer);
      if (findState?.loading || !findState) { runFind(); return; }
      if (rows[findSel]) openFromRow(rows[findSel]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      if (findInput.value) { findInput.value = ''; findQuery = ''; scheduleFind(); }
      else findInput.blur();
    }
  });
  findClear?.addEventListener('click', () => { findInput.value = ''; findQuery = ''; scheduleFind(); findInput.focus(); });

  // Ctrl+P: search files (explorer box). Ctrl+F while working in the panel: find in the open file.
  let fvHot = false;
  document.addEventListener('mousedown', (e) => { fvHot = !!e.target.closest?.('#pane-fileviewer'); }, true);
  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
    if (!window.__kryexPaneVisible?.('fileviewer')) return;
    const k = e.key.toLowerCase();
    if (k === 'p') {
      e.preventDefault();
      if (!sidebarOpen) setSidebarOpen(true);
      findInput?.focus();
      findInput?.select();
    } else if (k === 'f' && !editing && (fvHot || document.activeElement?.closest?.('#pane-fileviewer'))
               && document.activeElement !== findInput && activePath) {
      e.preventDefault();
      openFind();
    }
  });

  function renderTree() {
    if (!sidebarEl || !treeHost) return;
    if (findQuery.trim()) { paintFind(); return; }
    const cv = window.__kryexConvStore?.active?.();
    const proj = projectFor(cv);
    const map = new Map(cv && cv.filesTouched ? [...cv.filesTouched.entries()] : []);
    // Every file currently OPEN as a tab is surfaced in the explorer too —
    // so whatever you have open always appears in the tree, even if the agent
    // never tracked it as a touched file (e.g. it was opened by clicking a
    // free-text path in the transcript). Not the pasted-snippet / review tabs:
    // those have no place on disk.
    for (const p of tabOrder) {
      if (!p.startsWith('kryex://') && !map.has(p)) map.set(p, { kind: 'file', repoRoot: tabs.get(p)?.repoRoot || '' });
    }
    const others = [...map.entries()].filter(([p]) => !proj || !isInside(proj.root, p));
    const scrollTop = sidebarEl.scrollTop;
    let html = '';
    sidebarEl.classList.toggle('has-proj', !!proj);
    if (proj) {
      const t = treeFor(proj.root);
      if (!t.dirs.has('') && !t.loading.has('')) loadDir(proj.root, '');
      if (t.git === undefined && !t.gitLoading) loadGit(proj.root);
      const name = proj.kind === 'sandbox' ? 'Session files' : baseName(proj.root);
      const branch = t.git?.repo && t.git.branch && t.git.branch !== 'HEAD' ? t.git.branch : '';
      const changed = t.git?.repo ? t.git.files.size : 0;
      html += `<div class="fv-proj-head" title="${esc(proj.root)}">
          ${folderIco(true)}<span class="fv-proj-name">${esc(name)}</span>
          ${branch ? `<span class="fv-proj-branch" title="Git branch${changed ? ` · ${changed} changed file${changed === 1 ? '' : 's'}` : ''}"><svg class="ico ico-xs"><use href="#i-git-branch"/></svg><span>${esc(branch)}</span></span>` : ''}
          <button type="button" class="fv-proj-refresh" title="Refresh"><svg class="ico ico-xs"><use href="#i-refresh"/></svg></button>
        </div>
        <div class="fv-tree fv-ptree" role="tree" data-root="${esc(proj.root)}">${projRowsHtml(proj.root, t, '', 0)}</div>`;
      if (others.length) {
        html += `<div class="fv-tree-section" title="Files this session touched outside ${esc(name)}">Other files</div>
          <div class="fv-tree">${renderTreeNode(buildTree(others), 0)}</div>`;
      }
    } else if (others.length) {
      html = `<div class="fv-tree">${renderTreeNode(buildTree(others), 0)}</div>`;
    } else {
      html = `<div class="fv-sidebar-empty">No files yet — move this session into a folder to browse it here, or files the agent reads or edits will show up here.</div>`;
    }
    treeHost.innerHTML = html;
    sidebarEl.scrollTop = scrollTop;
  }
  // One delegated handler for every row the tree ever renders (it's repainted often; per-row listeners would pile up).
  sidebarEl?.addEventListener('dblclick', (e) => {
    const f = e.target.closest('.fv-tree-file');
    if (f) pinTab(findOpenTabPath(f.dataset.path));
  });
  sidebarEl?.addEventListener('click', (e) => {
    if (e.target.closest('.fv-proj-refresh')) {
      const btn = e.target.closest('.fv-proj-refresh');
      btn.classList.add('fv-spin');
      setTimeout(() => btn.classList.remove('fv-spin'), 600);
      refreshProject(0);
      return;
    }
    const pdir = e.target.closest('.fv-ptree-dir');
    if (pdir) {
      const root = pdir.closest('.fv-ptree')?.dataset.root;
      const rel = pdir.dataset.rel;
      if (!root || rel == null) return;
      const t = treeFor(root);
      if (t.open.has(rel)) t.open.delete(rel);
      else {
        t.open.add(rel);
        if (!t.dirs.has(rel)) loadDir(root, rel);
      }
      renderTree();
      return;
    }
    const file = e.target.closest('.fv-tree-file');
    if (file) { openFromRow(file); return; }
    const dir = e.target.closest('.fv-tree-dir');
    if (dir) {
      dir.classList.toggle('collapsed');
      dir.nextElementSibling?.classList.toggle('collapsed');
    }
  });
  const EXPLORER_LS = 'kryexFvExplorer';   // '0' once the user closes the explorer: it then stays closed
  function setSidebarOpen(open) {
    sidebarOpen = open;
    sidebarEl?.classList.toggle('open', sidebarOpen);
    sidebarBtn?.classList.toggle('active', sidebarOpen);
    if (sidebarOpen) {
      renderTree();
      const proj = projectFor(window.__kryexConvStore?.active?.());
      if (proj && Date.now() - treeFor(proj.root).at > 4000) refreshProject(0);
    }
  }
  sidebarBtn?.addEventListener('click', () => {
    setSidebarOpen(!sidebarOpen);
    try { localStorage.setItem(EXPLORER_LS, sidebarOpen ? '1' : '0'); } catch {}
  });
  // A session working in a project opens the panel on that project's tree, unless the user closed the explorer.
  function autoOpenExplorer() {
    if (sidebarOpen || !window.__kryexPaneVisible?.('fileviewer')) return;
    let pref = null;
    try { pref = localStorage.getItem(EXPLORER_LS); } catch {}
    if (pref === '0') return;
    if (projectFor(window.__kryexConvStore?.active?.())) setSidebarOpen(true);
  }
  window.addEventListener('kryex:pane-toggled', (e) => {
    if (e.detail?.pane !== 'fileviewer' || !e.detail.visible) return;
    if (sidebarOpen) refreshProject(0); else autoOpenExplorer();
    if (!activePath) bodyEl.innerHTML = emptyStateHtml();
  });
  window.addEventListener('focus', () => refreshProject(300));
  // The sidebar list changes at the end of every turn (and when a session is moved into a folder): re-read then.
  window.addEventListener('kryex:sessions-changed', () => { if (sidebarOpen) refreshProject(1500); });

  // Explorer/content drag-resize — a REAL resizable divider, not the static
  // fixed-200px line it used to be. Bounded so the sidebar can't crush the
  // code canvas to nothing nor grow to swallow it entirely.
  sidebarResizer?.addEventListener('mousedown', (e) => {
    e.preventDefault();
    sidebarResizer.classList.add('dragging');
    window.__kryexBeginResizeGuard?.();   // a preview iframe next to the tree must not swallow the drag
    const shell = sidebarEl.closest('.fv-shell');
    const startX = e.clientX;
    const startW = sidebarEl.offsetWidth;
    const move = (ev) => {
      const cap = Math.max(120, (shell?.offsetWidth || 600) - 200);
      const dx = (ev.clientX - startX) * (fvView.treeSide === 'right' ? -1 : 1);
      const w = Math.min(Math.max(startW + dx, 120), cap);
      sidebarEl.style.setProperty('--fv-sidebar-w', w + 'px');
    };
    const up = () => {
      sidebarResizer.classList.remove('dragging');
      window.__kryexEndResizeGuard?.();
      document.removeEventListener('mousemove', move);
      document.removeEventListener('mouseup', up);
    };
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', up);
  });

  // Opening a file from elsewhere (a transcript link) re-renders the tree
  // if it's already showing, so the open-file highlight in the sidebar
  // (fv-tree-file-open) stays in sync without the user re-toggling it.
  /* Pull the CUMULATIVE diff for a file and cache it on the conversation.

     A reopened session rebuilds from disk, where each tool call only recorded
     its own single-step diff — so cv.fileDiffs ended up holding whichever edit
     came last and the viewer showed one change for a file edited in three
     places. (Concatenating the steps is not an option: each describes a
     different base state of the file, so their hunks stop matching once a
     later edit lands.) The backend can produce a single original->current
     diff, which is the only form that stays correct however many edits there
     were. Best-effort: any failure leaves the existing diff untouched. */
  async function loadCumulativeDiff(path, repoRoot) {
    try {
      const cv = window.__kryexConvStore?.active?.();
      const convId = window.__kryexCurrentConvId?.();
      if (!cv?.fileDiffs || !convId || !path) return;
      const { body } = await window.__rpc('POST', '/code/file/diff', {
        conv_id: convId, path, repo_path: repoRoot || window.__kryexWorkspacePath || '',
      });
      // ONLY overwrite when the backend actually produced a diff. It returns ""
      // whenever it has no snapshot to build one from — a reopened session, or
      // a file first touched before snapshots existed — and blanking the
      // accumulated per-edit diffs on that answer would throw away the only
      // record of the changes we still have.
      if (body?.diff) cv.fileDiffs.set(path, body.diff);
    } catch { /* keep whatever we already have */ }
  }

  /* ── Reload button ─────────────────────────────────────────────────────
     A deliberate, explicit escape hatch: re-read the file's real bytes AND
     re-fetch its diff from the backend, bypassing every cache this pane
     keeps, then re-render. Live sync (file_diff notifications, the shared
     revert/re-apply event) SHOULD keep the pane current on its own — this
     exists for the moment it doesn't: a missed event, a path match that
     silently failed, a diff the validation gate discarded. One click gets
     back to ground truth rather than requiring a close-and-reopen. */
  let reloading = false;
  async function reloadActiveFile() {
    if (!activePath || editing || reloading) return;
    const tab = tabs.get(activePath);
    if (!tab || tab.virtual) return;
    reloading = true;
    reloadBtn?.classList.add('fv-spin');
    try {
      await Promise.all([
        readInto(activePath, tab.repoRoot),
        loadCumulativeDiff(activePath, tab.repoRoot),
      ]);
      renderContent();
    } catch (e) {
      try { window.kryex?.log?.('warn', `[fileviewer] reload failed for ${activePath} — ${e?.message || e}`); } catch {}
    } finally {
      reloading = false;
      reloadBtn?.classList.remove('fv-spin');
    }
  }
  reloadBtn?.addEventListener('click', reloadActiveFile);

  // The banner reverted/re-applied something — if it is the file on screen,
  // refresh it from disk so the two surfaces never show different content.
  window.addEventListener('kryex:file-revert-changed', async (e) => {
    const p = e.detail?.path;
    if (!p || !activePath || !samePath(p, activePath) || editing) return;
    const tab = tabs.get(activePath);
    try {
      const res = await readInto(activePath, tab?.repoRoot);
      if (!res?.error && tabs.has(activePath)) renderContent();
    } catch {}
  });

  /* ── Per-session viewer state ────────────────────────────────────────
     Tabs, their order and which file is active belong to a CONVERSATION, not
     to the pane. They were module-level, so every session shared one set:
     opening three files in session A left them open in session B, and coming
     back to A had lost whatever A was actually looking at. Every other pane
     here is already conv-scoped (browser tabs live on cv.browserTabs), so this
     follows the same shape.

     Saved on the way out and restored on the way in, keyed by convId. An
     in-progress EDIT is deliberately not carried across: half-typed content
     belonging to a session you have navigated away from is a trap, and the
     file is re-read from disk on return anyway. */
  let fvConvId = null;
  // Debounced so a burst of tab operations writes once. Resolves the conv id
  // lazily: the viewer can be used before any conv-activated event has fired.
  let _persistTimer = null;
  function _persistSoon() {
    clearTimeout(_persistTimer);
    _persistTimer = setTimeout(() => {
      if (!fvConvId) fvConvId = window.__kryexCurrentConvId?.() || null;
      saveViewerState(fvConvId);
    }, 0);
  }

  function saveViewerState(convId) {
    const cv = convId && window.__kryexConvStore?.get?.(convId);
    if (!cv) return;
    cv.fvTabs       = new Map(tabs);
    cv.fvTabOrder   = [...tabOrder];
    cv.fvActivePath = activePath;
  }

  function restoreViewerState(cv) {
    tabs.clear();
    if (cv?.fvTabs instanceof Map) for (const [k, v] of cv.fvTabs) tabs.set(k, v);
    tabOrder   = Array.isArray(cv?.fvTabOrder) ? [...cv.fvTabOrder] : [];
    activePath = cv?.fvActivePath || '';
    editing = false;
    setDirty(false);
    clearSearch();
    renderTabs();
    if (activePath && tabs.has(activePath)) {
      setTitle(activePath);
      renderContent();
    } else {
      activePath = '';
      setTitle('', 'No file open');
      bodyEl.innerHTML = emptyStateHtml();
      refreshHunkNav();
    }
    if (sidebarOpen) renderTree();
  }

  window.addEventListener('kryex:conv-activated', (e) => {
    const next = e.detail?.convId || null;
    if (fvConvId === next) return;          // same conversation — nothing to swap
    if (fvConvId) saveViewerState(fvConvId);
    fvConvId = next;
    restoreViewerState(next && window.__kryexConvStore?.get?.(next));
    autoOpenExplorer();
  });

  window.__kryexOpenFileViewer = async (path, line, repoRoot) => {
    await openFile(path, line, repoRoot);
    // Persist immediately — a switch right after opening must not lose it.
    if (!fvConvId) fvConvId = window.__kryexCurrentConvId?.() || null;
    saveViewerState(fvConvId);
    // After the file is on screen, upgrade its diff to the full story and
    // re-render if that actually changed anything.
    const before = currentDiff();
    await loadCumulativeDiff(path, repoRoot);
    if (currentDiff() !== before) renderContent();
    if (sidebarOpen) renderTree();
  };

  /* Open content that has NO on-disk origin — currently only a pasted
     snippet from the composer. It gets a real tab (so it sits alongside
     opened files, with the same syntax highlighting and search) but is
     deliberately marked `virtual`: apiRead would 404 on its pseudo-path,
     so openFile's fetch is skipped entirely and the content is seeded
     directly. Editing/saving a virtual tab is not offered — there is
     nowhere to save it TO, and silently writing it somewhere the user
     never chose would be worse than not offering it at all. */
  window.__kryexOpenFileViewerInline = (name, content) => {
    const key = `kryex://pasted/${name || 'snippet.txt'}`;
    window.__kryexShowPane?.('fileviewer');
    editing = false;
    if (!tabs.has(key)) { tabs.set(key, { repoRoot: '', content: '', virtual: true }); tabOrder.push(key); }
    tabs.get(key).content = String(content ?? '');
    activePath = key;
    setTitle('', name || 'pasted snippet');
    pathEl.title = 'Pasted snippet — not saved to disk';
    renderTabs();
    renderContent();
  };

  /* The banner's "Review" button. One shared tab (re-clicking Review just
     re-activates and refreshes it rather than piling up duplicates), with
     which sections are expanded remembered across that refresh — reopening
     Review after reading one file shouldn't collapse it again. `virtual`
     because, like the pasted-snippet tab, there is nothing on disk at this
     path to read, save, revert, or edit. */
  const REVIEW_KEY = 'kryex://review';
  window.__kryexOpenReviewTab = (files) => {
    if (!files || !files.length) return;
    window.__kryexShowPane?.('fileviewer');
    editing = false;
    const prevOpen = tabs.get(REVIEW_KEY)?.reviewOpen;
    if (!tabs.has(REVIEW_KEY)) tabOrder.push(REVIEW_KEY);
    tabs.set(REVIEW_KEY, {
      repoRoot: '', content: '', virtual: true, kind: 'review',
      files: files.map(f => ({ path: f.path, diff: f.diff || '', add: f.add || 0, del: f.del || 0, repoRoot: f.repoRoot || '' })),
      reviewOpen: prevOpen || new Set(),
    });
    activePath = REVIEW_KEY;
    setTitle('', `Review · ${files.length} file${files.length === 1 ? '' : 's'}`);
    if (titleIco) titleIco.innerHTML = '<svg class="ico ico-sm"><use href="#i-file-diff"/></svg>';
    pathEl.title = 'Every file changed this turn';
    renderTabs();
    renderContent();
    if (!fvConvId) fvConvId = window.__kryexCurrentConvId?.() || null;
    saveViewerState(fvConvId);
  };

  /* Shared with stream.js so a code block in a chat response gets the
     EXACT same tokenizer/colors as opening that file for real in this
     panel — one highlighter, one place it can go stale, instead of a
     second hand-rolled copy drifting out of sync with this one over time.
     `__kryexHighlightCode` folds in the same size cap the file viewer
     already enforces (a code block streamed into chat is never going to
     be a 300k-char file, but the guard costs nothing and keeps the two
     call sites identical in behavior). */
  window.__kryexTokenizeCode   = tokenizeToHtml;
  window.__kryexDetectLangByExt = detectLang;
  window.__kryexHighlightCode = (text, lang) => {
    const plain = text.length > HIGHLIGHT_CHAR_CAP;
    return { html: plain ? esc(text) : tokenizeToHtml(text, lang), plain };
  };
})();
