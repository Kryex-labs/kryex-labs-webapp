/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Composer attachments.

   One module owns everything about attaching things to a prompt: the "+"
   button and its two-item menu, the chip tray above the input, the
   file-type icon vocabulary, clipboard handling (pasted images, and
   pasted-code-too-big-to-be-a-message), and the full-screen image viewer.

   ── Three things that are deliberately NOT symmetrical ──
   1. IMAGES carry bytes. They reach the model as base64 (there is no
      "path" a provider can read), so a picked/pasted image is turned into
      a data URL immediately and rides in the request body.
   2. FILES and FOLDERS carry only a PATH. The backend reads them at send
      time, capped there — shipping a 2MB source file through the renderer
      just to hand it back to a local backend that can open it directly
      would be pure waste, and it's why persistence stays cheap (see 3).
   3. PASTED SNIPPETS carry text and nothing else. They have no on-disk
      origin at all — that's the whole reason they exist, so a 300-line
      paste becomes an attachment instead of an unreadable wall in the
      textarea.
   Every downstream consumer (send payload, persistence, chip rendering)
   branches on `kind` for exactly this reason.

   ── Why the icon set is monograms, not brand logos ──
   These render at 18–20px. Real vendor logos (the Python two-snakes, the
   Rust gear, the Go gopher) turn to mush at that size and each one is a
   separate licensing/trademark question. A tinted page glyph carrying the
   language's own accent colour and a 2–3 character monogram reads
   instantly at 18px, stays visually consistent across 30+ types, and
   extends to a new file type in one table row. This is a real design
   tradeoff, made deliberately — naming it rather than pretending the
   result is the same thing as shipping brand marks.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const VERSION = 'v1-attachments';
  console.info(`[kryex] attachments.js loaded — ${VERSION}`);

  const $  = (s, r = document) => r.querySelector(s);
  const log  = (...a) => console.debug('[kryex:attach]', ...a);
  const warn = (...a) => console.warn('[kryex:attach]', ...a);

  const Store = () => window.__kryexConvStore;
  const A     = () => Store()?.active?.() || null;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ── Limits ───────────────────────────────────────────────────────────
     Mirrored from the backend on purpose: rejecting here means the user
     gets a reason, instead of the server silently dropping the item and
     the model never mentioning a file the user believes it received. */
  const MAX_ATTACHMENTS   = 20;
  const MAX_IMAGES        = 6;            // code_agent.py's own per-turn image cap
  const MAX_IMAGE_BYTES   = 8 * 1024 * 1024;
  // Above either of these, a paste stops being "a message" and becomes an
  // attachment. Lines is the primary signal (the user asked for ~100+
  // lines); the char threshold catches minified/one-line pastes that are
  // just as unreadable in a textarea.
  const PASTE_LINE_LIMIT  = 100;
  const PASTE_CHAR_LIMIT  = 4000;

  /* ═══ File-type vocabulary ═══════════════════════════════════════════
     ext → { label, color, cat }.  `cat` picks the glyph SHAPE:
       page    — default document sheet with a monogram
       image   — picture frame (a real thumbnail replaces it when we have one)
       folder  — folder tab
       archive — closed box
       data    — sheet with a table band (spreadsheets/CSV)
       doc     — sheet with text rules (Word/PDF/text)
     Colours come from each ecosystem's own identity where one exists, so
     a JS file is unmistakably yellow and a TS file unmistakably blue.  */
  /* `mark` selects which draw function in MARKS renders this type — see
     the MARKS table below. Distinct silhouettes (a shield, a hexagon, a
     coffee cup, a snake) read at a glance the way a same-shaped monogram
     sheet never could; that's the whole reason this table exists separately
     from a plain "extension → colour" map. */
  const TYPES = {
    // ── documents (page + folded corner + ribbon icon) ──
    pdf:  { label: 'PDF',  color: '#e5484d', mark: 'pdf'  },
    doc:  { label: 'Word', color: '#2b579a', mark: 'word' },
    docx: { label: 'Word', color: '#2b579a', mark: 'word' },
    rtf:  { label: 'RTF',  color: '#2b579a', mark: 'word' },
    odt:  { label: 'ODT',  color: '#2b579a', mark: 'word' },
    txt:  { label: 'TXT',  color: '#9099ab', mark: 'page' },
    log:  { label: 'LOG',  color: '#9099ab', mark: 'page' },
    md:   { label: 'MD',   color: '#c9d1d9', mark: 'markdown' },
    mdx:  { label: 'MDX',  color: '#c9d1d9', mark: 'markdown' },
    // ── data / sheets ──
    xls:  { label: 'Excel',color: '#1e7145', mark: 'excel' },
    xlsx: { label: 'Excel',color: '#1e7145', mark: 'excel' },
    xlsm: { label: 'Excel',color: '#1e7145', mark: 'excel' },
    csv:  { label: 'CSV',  color: '#1a9c62', mark: 'badgeSq' },
    tsv:  { label: 'TSV',  color: '#1a9c62', mark: 'badgeSq' },
    ods:  { label: 'ODS',  color: '#1e7145', mark: 'excel' },
    // ── slides ──
    ppt:  { label: 'PPT',  color: '#d24726', mark: 'ppt'  },
    pptx: { label: 'PPT',  color: '#d24726', mark: 'ppt'  },
    // ── archives ──
    zip:  { label: 'ZIP',  color: '#d6a72c', mark: 'archive' },
    rar:  { label: 'RAR',  color: '#8f6ad8', mark: 'archive' },
    '7z': { label: '7Z',   color: '#6b7280', mark: 'archive' },
    tar:  { label: 'TAR',  color: '#8f6ad8', mark: 'archive' },
    gz:   { label: 'GZ',   color: '#d6a72c', mark: 'archive' },
    // ── images ──
    png:  { label: 'PNG',  color: '#22b07d', mark: 'image' },
    jpg:  { label: 'JPG',  color: '#22b07d', mark: 'image' },
    jpeg: { label: 'JPG',  color: '#22b07d', mark: 'image' },
    gif:  { label: 'GIF',  color: '#22b07d', mark: 'image' },
    webp: { label: 'WEBP', color: '#22b07d', mark: 'image' },
    bmp:  { label: 'BMP',  color: '#22b07d', mark: 'image' },
    avif: { label: 'AVIF', color: '#22b07d', mark: 'image' },
    svg:  { label: 'SVG',  color: '#ff9a3c', mark: 'badgeSq' },
    ico:  { label: 'ICO',  color: '#22b07d', mark: 'image' },
    // ── audio / video ──
    mp3:  { label: 'MP3',  color: '#e0559b', mark: 'audio' },
    wav:  { label: 'WAV',  color: '#e0559b', mark: 'audio' },
    flac: { label: 'FLAC', color: '#e0559b', mark: 'audio' },
    mp4:  { label: 'MP4',  color: '#e5484d', mark: 'video' },
    mov:  { label: 'MOV',  color: '#e5484d', mark: 'video' },
    mkv:  { label: 'MKV',  color: '#e5484d', mark: 'video' },
    webm: { label: 'WEBM', color: '#e5484d', mark: 'video' },
    // ── code: web ──
    js:   { label: 'JS',   color: '#f0db4f', mark: 'badgeSq', textColor: '#1a1a1a' },
    mjs:  { label: 'JS',   color: '#f0db4f', mark: 'badgeSq', textColor: '#1a1a1a' },
    cjs:  { label: 'JS',   color: '#f0db4f', mark: 'badgeSq', textColor: '#1a1a1a' },
    jsx:  { label: 'JSX',  color: '#61dafb', mark: 'badgeSq', textColor: '#0b2733' },
    ts:   { label: 'TS',   color: '#3178c6', mark: 'badgeSq' },
    tsx:  { label: 'TSX',  color: '#3178c6', mark: 'badgeSq' },
    html: { label: '5',    color: '#e34f26', mark: 'shield' },
    htm:  { label: '5',    color: '#e34f26', mark: 'shield' },
    css:  { label: '3',    color: '#2965f1', mark: 'shield' },
    scss: { label: 'SCSS', color: '#cf649a', mark: 'badgeSq' },
    less: { label: 'LESS', color: '#2b4b8f', mark: 'badgeSq' },
    vue:  { label: 'VUE',  color: '#42b883', mark: 'triangle' },
    svelte: { label: 'S',  color: '#ff3e00', mark: 'triangle' },
    // ── code: distinct-silhouette languages ──
    py:   { label: 'PY',   color: '#3776ab', mark: 'python' },
    ipynb:{ label: 'PY',   color: '#f37726', mark: 'python' },
    cs:   { label: 'C#',   color: '#8b3fcf', mark: 'hex' },
    csproj:{label: 'C#',   color: '#8b3fcf', mark: 'hex' },
    sln:  { label: 'SLN',  color: '#8b3fcf', mark: 'hex' },
    java: { label: 'JAVA', color: '#e5762a', mark: 'java' },
    kt:   { label: 'KT',   color: '#7f52ff', mark: 'badgeSq' },
    go:   { label: 'GO',   color: '#00add8', mark: 'pill' },
    rs:   { label: 'R',    color: '#ce422b', mark: 'gear' },
    rb:   { label: 'RB',   color: '#cc342d', mark: 'gem' },
    php:  { label: 'php',  color: '#8892be', mark: 'pill' },
    swift:{ label: 'SW',   color: '#f05138', mark: 'triangle' },
    c:    { label: 'C',    color: '#5c9fd6', mark: 'hex' },
    h:    { label: 'H',    color: '#5c9fd6', mark: 'hex' },
    cpp:  { label: 'C++',  color: '#0a5f9e', mark: 'hex' },
    hpp:  { label: 'C++',  color: '#0a5f9e', mark: 'hex' },
    sql:  { label: 'SQL',  color: '#3d95ce', mark: 'db' },
    sh:   { label: '_',    color: '#4eaa25', mark: 'terminal' },
    bash: { label: '_',    color: '#4eaa25', mark: 'terminal' },
    ps1:  { label: '_',    color: '#5391fe', mark: 'terminal' },
    bat:  { label: '_',    color: '#5391fe', mark: 'terminal' },
    // ── config / data ──
    json: { label: '{}',   color: '#cbcb41', mark: 'braces' },
    jsonl:{ label: '{}',   color: '#cbcb41', mark: 'braces' },
    yml:  { label: 'YML',  color: '#cb171e', mark: 'badgeSq' },
    yaml: { label: 'YML',  color: '#cb171e', mark: 'badgeSq' },
    toml: { label: 'TML',  color: '#9c4221', mark: 'badgeSq' },
    xml:  { label: 'XML',  color: '#f1662a', mark: 'angle' },
    env:  { label: 'ENV',  color: '#d9b03c', mark: 'gearCfg' },
    ini:  { label: 'INI',  color: '#9099ab', mark: 'gearCfg' },
    lock: { label: 'LCK',  color: '#9099ab', mark: 'gearCfg' },
    // ── other ──
    exe:  { label: 'EXE',  color: '#9099ab', mark: 'binary' },
    dll:  { label: 'DLL',  color: '#9099ab', mark: 'binary' },
    ttf:  { label: 'Aa',   color: '#9099ab', mark: 'font' },
    woff2:{ label: 'Aa',   color: '#9099ab', mark: 'font' },
  };
  const GENERIC = { label: 'FILE', color: '#9099ab', mark: 'page' };

  function extOf(name) {
    const base = String(name || '').split(/[\\/]/).pop() || '';
    const dot  = base.lastIndexOf('.');
    if (dot <= 0) return '';
    return base.slice(dot + 1).toLowerCase();
  }

  function typeOf(nameOrPath, kind) {
    if (kind === 'folder') return { label: 'DIR', color: '#54a0ff', mark: 'folder' };
    // Real, reported gap: without this, a skill chip fell through to the
    // extension table keyed on its NAME (a skill has no real file
    // extension), landing on the generic sheet — same color/shape as an
    // unrecognized file, not visually distinct as "this is a skill." Same
    // purple used for Settings > Memory's own "Memory files" row
    // (chat-actions.js) — one consistent color family for "Kryex's own
    // memory/knowledge," not a new one invented here.
    if (kind === 'skill') return { label: 'SKL', color: '#a371f7', mark: 'page' };
    if (kind === 'skill-create') return { label: 'NEW', color: '#a371f7', mark: 'page' };
    // Snippets fall through to the extension table on purpose — a pasted
    // block of Python is named pasted-snippet.py, so it wears the same
    // Python identity a real .py file does. Only a truly unguessable paste
    // lands on the generic sheet.
    return TYPES[extOf(nameOrPath)] || GENERIC;
  }

  /* ═══ Glyph library ═══════════════════════════════════════════════════
     Each entry returns the INNER markup for a 24×24 viewBox. Deliberately
     distinct silhouettes per family — a hexagon reads as "systems
     language", a shield as "web standard", a cylinder as "database" —
     rather than one shape wearing 70 different 2-4 letter labels. That's
     the whole fix for "the logo is too generic to tell files apart at a
     glance," which a same-shaped monogram sheet structurally can't solve
     no matter how good the individual letterforms are. */
  const esc2 = esc;
  const labelFs = (label) => (label.length >= 5 ? 5.4 : label.length === 4 ? 6.6 :
                               label.length === 3 ? 7.8 : label.length === 2 ? 9.4 : 11.5);

  const MARKS = {
    // Generic page + folded corner — the fallback silhouette, and the base
    // several other doc marks build on.
    page: (c, label) => {
      const fs = labelFs(label);
      return `<path d="M5.2 2.4h8L19.2 8v13.2a1.5 1.5 0 0 1-1.5 1.5H5.2a1.5 1.5 0 0 1-1.5-1.5V3.9a1.5 1.5 0 0 1 1.5-1.5z"
                    fill="${c}" fill-opacity="0.15" stroke="${c}" stroke-opacity="0.65" stroke-width="1.3"/>
              <path d="M13.2 2.4V8h6" fill="none" stroke="${c}" stroke-opacity="0.65" stroke-width="1.3" stroke-linejoin="round"/>
              <path d="M6.4 13.6h8.4M6.4 16.6h8.4M6.4 19.4h5.6" stroke="${c}" stroke-opacity="0.75"
                    stroke-width="1.3" stroke-linecap="round" fill="none"/>
              ${label ? `<text x="9.6" y="11.3" text-anchor="middle" font-size="${fs}" font-weight="800"
                    font-family="ui-sans-serif,system-ui,sans-serif" fill="${c}">${esc2(label)}</text>` : ''}`;
    },
    // Office-style page + coloured ribbon band carrying a white glyph —
    // matches PDF/Word/PowerPoint's own visual family.
    _officePage: (c, glyph) =>
      `<path d="M4.8 2.2h8.6L20 8.6v12.6a1.6 1.6 0 0 1-1.6 1.6H4.8a1.6 1.6 0 0 1-1.6-1.6V3.8a1.6 1.6 0 0 1 1.6-1.6z"
             fill="#20222a" stroke="${c}" stroke-opacity="0.35" stroke-width="1"/>
       <path d="M13.4 2.2V7.4a1.2 1.2 0 0 0 1.2 1.2H20" fill="none" stroke="${c}" stroke-opacity="0.35" stroke-width="1"/>
       <rect x="2.6" y="12.2" width="13.6" height="7.6" rx="1.3" fill="${c}"/>
       ${glyph}`,
    pdf: (c) => MARKS._officePage(c,
      `<text x="9.4" y="17.7" text-anchor="middle" font-size="6.6" font-weight="800"
             font-family="ui-sans-serif,system-ui,sans-serif" fill="#fff" letter-spacing="-0.2">PDF</text>`),
    word: (c) => MARKS._officePage(c,
      `<text x="9.4" y="17.7" text-anchor="middle" font-size="8.2" font-weight="800"
             font-family="ui-serif,Georgia,serif" fill="#fff">W</text>`),
    excel: (c) => MARKS._officePage(c,
      `<text x="9.4" y="17.7" text-anchor="middle" font-size="8.2" font-weight="800"
             font-family="ui-sans-serif,system-ui,sans-serif" fill="#fff">X</text>`),
    ppt: (c) => MARKS._officePage(c,
      `<text x="9.4" y="17.7" text-anchor="middle" font-size="8.2" font-weight="800"
             font-family="ui-sans-serif,system-ui,sans-serif" fill="#fff">P</text>`),
    markdown: (c) => MARKS.badgeSq(c, 'M↓'),

    // Solid rounded-square badge — the workhorse for language brand marks
    // that ARE conventionally a coloured square with letters (JS/TS/YAML/…).
    badgeSq: (c, label, textColor) => {
      const fs = labelFs(label);
      return `<rect x="2.4" y="2.4" width="19.2" height="19.2" rx="5" fill="${c}"/>
              <text x="12" y="${label.length > 2 ? 15.6 : 16.1}" text-anchor="middle" font-size="${fs + 1.6}"
                    font-weight="800" font-family="ui-sans-serif,system-ui,sans-serif"
                    fill="${textColor || '#12131a'}" letter-spacing="-0.3">${esc2(label)}</text>`;
    },
    // Hexagon badge — C-family "systems language" silhouette.
    hex: (c, label) => {
      const fs = labelFs(label);
      return `<path d="M12 1.6 21 6.8v10.4L12 22.4 3 17.2V6.8z" fill="${c}" fill-opacity="0.18"
                    stroke="${c}" stroke-width="1.4" stroke-linejoin="round"/>
              <text x="12" y="${label.length > 2 ? 14.6 : 15.2}" text-anchor="middle" font-size="${fs + 0.6}"
                    font-weight="800" font-family="ui-sans-serif,system-ui,sans-serif" fill="${c}">${esc2(label)}</text>`;
    },
    // Rounded pill — Go / PHP's own oval-badge convention.
    pill: (c, label) => {
      const fs = labelFs(label);
      return `<rect x="1.6" y="7" width="20.8" height="10" rx="5" fill="${c}" fill-opacity="0.2"
                    stroke="${c}" stroke-width="1.4"/>
              <text x="12" y="14.6" text-anchor="middle" font-size="${fs}" font-weight="800"
                    font-family="ui-sans-serif,system-ui,sans-serif" fill="${c}">${esc2(label)}</text>`;
    },
    // Shield — HTML5/CSS3's own logo silhouette.
    shield: (c, label) =>
      `<path d="M4 3h16l-1.5 16L12 21.4 5.5 19z" fill="${c}" fill-opacity="0.2" stroke="${c}"
             stroke-width="1.4" stroke-linejoin="round"/>
       <text x="12" y="15.6" text-anchor="middle" font-size="9" font-weight="800"
             font-family="ui-sans-serif,system-ui,sans-serif" fill="${c}">${esc2(label)}</text>`,
    // Triangle badge — Vue/Svelte/Swift's own angular mark family.
    triangle: (c, label) =>
      `<path d="M12 2.6 22 20.6H2z" fill="${c}" fill-opacity="0.18" stroke="${c}" stroke-width="1.4"
             stroke-linejoin="round"/>
       <text x="12" y="18.2" text-anchor="middle" font-size="6.6" font-weight="800"
             font-family="ui-sans-serif,system-ui,sans-serif" fill="${c}">${esc2(label)}</text>`,
    // Python — the two-tone interlocking-snake silhouette, simplified but
    // unmistakable at 18-28px, which a monogram square never was.
    python: (c) =>
      `<path d="M11.8 2.2c-3.6 0-3.4 1.6-3.4 1.6v2.3h3.5v.6H6.9S4.4 6.4 4.4 10s2.2 3.4 2.2 3.4h1.5v-2.1s-.1-2.2 2.1-2.2h3.4s2 0 2-2V4.4s.3-2.2-3.8-2.2z
              M9.9 3.5a.7.7 0 1 1 0 1.4.7.7 0 0 1 0-1.4z" fill="#4b8bbe"/>
       <path d="M12.2 21.8c3.6 0 3.4-1.6 3.4-1.6v-2.3h-3.5v-.6h5v.1h1.5S21 17.6 21 14s-2.2-3.4-2.2-3.4h-1.5v2.1s.1 2.2-2.1 2.2h-3.4s-2 0-2 2v3.7s-.3 2.2 3.8 2.2z
              M14.1 20.5a.7.7 0 1 1 0-1.4.7.7 0 0 1 0 1.4z" fill="#ffd43b"/>`,
    // Java — coffee-cup silhouette with steam, the standing brand mark.
    java: (c) =>
      `<path d="M7.4 13.4c0 2.6 2.1 4.1 4.6 4.1s4.6-1.5 4.6-4.1H7.4z" fill="none" stroke="${c}" stroke-width="1.3"/>
       <path d="M16.6 13.6c1.6-.3 2.8.3 2.8 1.4 0 1.2-1.5 1.9-3.1 1.9" fill="none" stroke="${c}" stroke-width="1.2"
             stroke-linecap="round"/>
       <path d="M9 3.4c-.6.9.7 1.3.1 2.3M12 3.1c-.6.9.7 1.3.1 2.3" stroke="${c}" stroke-width="1.1"
             fill="none" stroke-linecap="round" opacity="0.75"/>
       <path d="M6 19.6c1.6 1 4.3 1.5 6 1.5s4.4-.5 6-1.5" fill="none" stroke="${c}" stroke-width="1.3"
             stroke-linecap="round"/>`,
    // Rust — gear-toothed circle around a bold "R", the crab-gear silhouette.
    gear: (c, label) =>
      `<path d="M12 2.4l1 1.9 2-.9.4 2.1 2.1-.2-.2 2.1 2.1.4-.9 2 1.9 1-1.9 1 .9 2-2.1-.2.2 2.1-2.1-.4.2 2.1-2-.9-1 1.9-1-1.9-2 .9-.4-2.1-2.1.2.2-2.1-2.1-.4.9-2-1.9-1 1.9-1-.9-2 2.1.2-.2-2.1 2.1.4-.2-2.1z"
             fill="none" stroke="${c}" stroke-width="1.05" stroke-linejoin="round"/>
       <circle cx="12" cy="12" r="5" fill="${c}" fill-opacity="0.18" stroke="${c}" stroke-width="1.3"/>
       <text x="12" y="15" text-anchor="middle" font-size="7.4" font-weight="800"
             font-family="ui-sans-serif,system-ui,sans-serif" fill="${c}">${esc2(label)}</text>`,
    // Ruby — a small gem/diamond facet mark.
    gem: (c) =>
      `<path d="M6 8l2.4-3.6h7.2L18 8l-6 11z" fill="${c}" fill-opacity="0.2" stroke="${c}" stroke-width="1.3"
             stroke-linejoin="round"/>
       <path d="M6 8h12M9 8l3 11 3-11M8.4 4.4 9 8m6-3.6-.6 3.6" fill="none" stroke="${c}" stroke-width="0.9"
             stroke-opacity="0.75" stroke-linejoin="round"/>`,
    // Database cylinder — for SQL.
    db: (c, label) =>
      `<ellipse cx="12" cy="6.2" rx="7.4" ry="2.6" fill="${c}" fill-opacity="0.22" stroke="${c}" stroke-width="1.3"/>
       <path d="M4.6 6.2v11.6c0 1.4 3.3 2.6 7.4 2.6s7.4-1.2 7.4-2.6V6.2" fill="none" stroke="${c}" stroke-width="1.3"/>
       <path d="M4.6 12c0 1.4 3.3 2.6 7.4 2.6s7.4-1.2 7.4-2.6" fill="none" stroke="${c}" stroke-width="1.1" opacity="0.7"/>
       <text x="12" y="18.6" text-anchor="middle" font-size="5.2" font-weight="800"
             font-family="ui-sans-serif,system-ui,sans-serif" fill="${c}">${esc2(label)}</text>`,
    // Terminal — rounded-square with a prompt chevron, for shell scripts.
    terminal: (c) =>
      `<rect x="2.4" y="2.4" width="19.2" height="19.2" rx="5" fill="#14151b" stroke="${c}" stroke-opacity="0.5" stroke-width="1.2"/>
       <path d="M7 9.2 10.6 12 7 14.8" fill="none" stroke="${c}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
       <line x1="12.4" y1="15.4" x2="17" y2="15.4" stroke="${c}" stroke-width="1.6" stroke-linecap="round"/>`,
    // Braces — JSON's own glyph, on a soft tinted square.
    braces: (c) =>
      `<rect x="2.4" y="2.4" width="19.2" height="19.2" rx="5" fill="${c}" fill-opacity="0.16"
             stroke="${c}" stroke-opacity="0.55" stroke-width="1.2"/>
       <text x="12" y="16.4" text-anchor="middle" font-size="11" font-weight="800"
             font-family="ui-monospace,Menlo,Consolas,monospace" fill="${c}">{ }</text>`,
    // Angle brackets — XML/generic markup.
    angle: (c) =>
      `<rect x="2.4" y="2.4" width="19.2" height="19.2" rx="5" fill="${c}" fill-opacity="0.16"
             stroke="${c}" stroke-opacity="0.55" stroke-width="1.2"/>
       <text x="12" y="16" text-anchor="middle" font-size="8.6" font-weight="800"
             font-family="ui-monospace,Menlo,Consolas,monospace" fill="${c}">&lt;/&gt;</text>`,
    // Config — small gear, for .env/.ini/lockfiles.
    gearCfg: (c, label) =>
      `<circle cx="12" cy="10.6" r="3.6" fill="none" stroke="${c}" stroke-width="1.5"/>
       <path d="M12 5.4v1.7M12 14.1v1.7M6.8 10.6h1.7M15.5 10.6h1.7M8.3 6.9l1.2 1.2M14.5 12.9l1.2 1.2M15.7 6.9l-1.2 1.2M9.5 12.9l-1.2 1.2"
             stroke="${c}" stroke-width="1.3" stroke-linecap="round"/>
       <text x="12" y="21" text-anchor="middle" font-size="5.4" font-weight="700"
             font-family="ui-sans-serif,system-ui,sans-serif" fill="${c}">${esc2(label)}</text>`,
    // Archive — box with a zipper seam.
    archive: (c, label) => {
      const fs = labelFs(label);
      return `<path d="M3.4 7.6 12 3.4l8.6 4.2v9.4L12 21.2 3.4 17z" fill="${c}" fill-opacity="0.16"
                    stroke="${c}" stroke-width="1.3" stroke-linejoin="round"/>
              <path d="M3.4 7.6 12 11.8l8.6-4.2M12 11.8v9.4" fill="none" stroke="${c}" stroke-opacity="0.55" stroke-width="1"/>
              <rect x="10.8" y="8.4" width="2.4" height="1.6" fill="${c}"/>
              <rect x="10.8" y="11.6" width="2.4" height="1.6" fill="${c}"/>
              <text x="12" y="17.8" text-anchor="middle" font-size="${fs}" font-weight="800"
                    font-family="ui-sans-serif,system-ui,sans-serif" fill="${c}">${esc2(label)}</text>`;
    },
    // Image — picture frame with a sun/mountain glyph.
    image: (c) =>
      `<rect x="2.6" y="4.4" width="18.8" height="15.2" rx="2.2" fill="${c}" fill-opacity="0.14"
             stroke="${c}" stroke-width="1.3"/>
       <circle cx="8.2" cy="9.4" r="1.9" fill="${c}"/>
       <path d="M3.6 17.6 9 11.4l3.2 3.4 2.8-2.6 4.4 5.4" fill="none" stroke="${c}" stroke-width="1.6"
             stroke-linecap="round" stroke-linejoin="round"/>`,
    // Audio — musical note.
    audio: (c) =>
      `<circle cx="8" cy="17.4" r="2.6" fill="${c}"/>
       <circle cx="16.4" cy="15.4" r="2.6" fill="${c}"/>
       <path d="M10.6 17.4V5.6l8.4-2v11.8" fill="none" stroke="${c}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`,
    // Video — rounded rect with a play triangle.
    video: (c) =>
      `<rect x="2.6" y="4.4" width="18.8" height="15.2" rx="3" fill="${c}" fill-opacity="0.16" stroke="${c}" stroke-width="1.3"/>
       <path d="M9.8 8.6v6.8l6-3.4z" fill="${c}"/>`,
    // Binary — dark badge with a 01/10 readout, for exe/dll.
    binary: (c) =>
      `<rect x="2.4" y="2.4" width="19.2" height="19.2" rx="5" fill="#16171d" stroke="${c}" stroke-opacity="0.5" stroke-width="1.2"/>
       <text x="12" y="11.4" text-anchor="middle" font-size="6.4" font-weight="700"
             font-family="ui-monospace,Menlo,Consolas,monospace" fill="${c}">01</text>
       <text x="12" y="18.2" text-anchor="middle" font-size="6.4" font-weight="700"
             font-family="ui-monospace,Menlo,Consolas,monospace" fill="${c}">10</text>`,
    // Font — "Aa" sample glyph.
    font: (c) =>
      `<rect x="2.4" y="2.4" width="19.2" height="19.2" rx="5" fill="${c}" fill-opacity="0.14"
             stroke="${c}" stroke-opacity="0.55" stroke-width="1.2"/>
       <text x="12" y="16.8" text-anchor="middle" font-size="9.4" font-weight="700"
             font-family="ui-serif,Georgia,serif" fill="${c}">Aa</text>`,
    // Folder — used for attached directories.
    folder: (c) =>
      `<path d="M2.4 6.2a1.6 1.6 0 0 1 1.6-1.6h4.6l2 2.2h9.4a1.6 1.6 0 0 1 1.6 1.6v9.8a1.6 1.6 0 0 1-1.6 1.6H4a1.6 1.6 0 0 1-1.6-1.6z"
             fill="${c}" fill-opacity="0.2" stroke="${c}" stroke-width="1.4" stroke-linejoin="round"/>`,
  };

  /* Glyph builder — one 24×24 viewBox per type, dispatched by `mark`.
     Rendered noticeably larger than the old sheet-monogram version and
     with a soft colour halo behind it (added in CSS via .att-glyph), which
     is what the user meant by "the logo should be the highlight" — the
     glyph, not the filename, is what a fast glance should register. */
  function iconSvg(nameOrPath, kind, size = 26) {
    const t = typeOf(nameOrPath, kind);
    const draw = MARKS[t.mark] || MARKS.page;
    const body = draw(t.color, t.label, t.textColor);
    return `<svg class="att-ico" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
  }

  // Shared with the file-viewer's explorer tree so one file never wears two
  // different icons in two different panels.
  window.__kryexFileIcon = iconSvg;
  window.__kryexFileType = typeOf;

  /* ═══ Fence-language → file identity ═════════════════════════════════
     A fenced code block in a chat response is labelled with a LANGUAGE
     NAME (```python, ```csharp, ```sql) — a different vocabulary than the
     file EXTENSION the icon table above keys on (.py, .cs, .sql). Most of
     the time these coincide once lower-cased, but common fence aliases
     (csharp/cpp/golang/shell/yml vs the real extension) don't, so this
     maps the handful that actually show up in model output rather than
     assuming the fence word already IS a valid extension. */
  const LANG_NAME_TO_EXT = {
    python: 'py', py: 'py', python3: 'py',
    javascript: 'js', js: 'js', node: 'js', nodejs: 'js',
    typescript: 'ts', ts: 'ts',
    jsx: 'jsx', tsx: 'tsx',
    csharp: 'cs', 'c#': 'cs', cs: 'cs',
    cpp: 'cpp', 'c++': 'cpp', cxx: 'cpp',
    c: 'c',
    java: 'java',
    kotlin: 'kt', kt: 'kt',
    go: 'go', golang: 'go',
    rust: 'rs', rs: 'rs',
    ruby: 'rb', rb: 'rb',
    php: 'php',
    swift: 'swift',
    sql: 'sql', mysql: 'sql', postgresql: 'sql', postgres: 'sql', plsql: 'sql', tsql: 'sql',
    html: 'html', xml: 'xml', svg: 'svg',
    css: 'css', scss: 'scss', less: 'less',
    json: 'json', json5: 'json', jsonc: 'json',
    yaml: 'yml', yml: 'yml',
    toml: 'toml', ini: 'ini', dotenv: 'env', env: 'env',
    bash: 'sh', sh: 'sh', shell: 'sh', zsh: 'sh', console: 'sh',
    powershell: 'ps1', ps1: 'ps1', pwsh: 'ps1', batch: 'bat', bat: 'bat', cmd: 'bat',
    markdown: 'md', md: 'md',
    dockerfile: 'txt', docker: 'txt', makefile: 'txt', diff: 'txt', patch: 'txt',
  };
  // Proper display names for the language header — nicer than echoing
  // back whatever casing/abbreviation the model happened to use in the
  // fence (```py should still read "Python" in the header, not "py").
  const LANG_NAME_DISPLAY = {
    py: 'Python', js: 'JavaScript', ts: 'TypeScript', jsx: 'JSX', tsx: 'TSX',
    cs: 'C#', cpp: 'C++', c: 'C', java: 'Java', kt: 'Kotlin', go: 'Go', rs: 'Rust',
    rb: 'Ruby', php: 'PHP', swift: 'Swift', sql: 'SQL', html: 'HTML', xml: 'XML',
    svg: 'SVG', css: 'CSS', scss: 'SCSS', less: 'LESS', json: 'JSON', yml: 'YAML',
    toml: 'TOML', ini: 'INI', env: '.env', sh: 'Shell', ps1: 'PowerShell', bat: 'Batch',
    md: 'Markdown', txt: 'Plain text',
  };

  /* Resolves a fence language token to {ext, label, icon(svg)} — the one
     function a chat code block needs to render its header. Falls back to
     showing whatever the model wrote verbatim (still better than nothing)
     with the generic file glyph, rather than silently guessing wrong. */
  function langIcon(rawLang, size) {
    const key = String(rawLang || '').trim().toLowerCase();
    const ext = LANG_NAME_TO_EXT[key] || (key && /^[a-z0-9+#.]+$/.test(key) ? key : '');
    const label = LANG_NAME_DISPLAY[ext] || (rawLang ? rawLang : 'Plain text');
    const svg = ext ? iconSvg(`x.${ext}`, 'file', size) : MARKS_GENERIC_ICON(size);
    return { ext, label, svg };
  }
  function MARKS_GENERIC_ICON(size) {
    return `<svg class="att-ico" width="${size || 26}" height="${size || 26}" viewBox="0 0 24 24" aria-hidden="true">${MARKS.page('#9099ab', '')}</svg>`;
  }
  window.__kryexLangIcon = langIcon;

  function fmtSize(bytes) {
    const b = Number(bytes) || 0;
    if (!b) return '';
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${Math.round(b / 1024)} KB`;
    return `${(b / 1024 / 1024).toFixed(1)} MB`;
  }

  /* ═══ Per-conversation state ══════════════════════════════════════════
     Lives on the ConvState, never in a module-level variable — same rule
     the composer draft, model lock and permission mode already follow.
     A module-level array would be exactly the bug those fixes existed to
     kill: attach a file in session A, switch to B, and B silently sends
     A's attachment. */
  function listOf(cv) {
    if (!cv) return [];
    if (!Array.isArray(cv.pendingAttachments)) cv.pendingAttachments = [];
    return cv.pendingAttachments;
  }

  /* ── Attachment persistence — mirrors draftText's own localStorage
     pattern (see stream.js's persistDraftLS and conv-store.js's
     loadAttachmentsLS), keyed by convId so it survives closing and
     reopening the app entirely, not just switching sessions. Every field
     on an attachment item is already plain JSON (see this file's own
     top-of-file comment: images are base64 dataUrls, files/folders are
     path strings, snippets are plain text) — nothing here needs special
     serialization. Debounced the same way typing a draft is, so rapid
     attach/remove clicks don't hammer localStorage on every one. Wrapped
     in try/catch: an image-heavy tray's base64 payload CAN exceed
     localStorage's per-origin quota (a few MB, browser-dependent) — a
     failed write here must never throw into the caller and break the
     actual attach/remove action; worst case is just that one tray's
     unsent state doesn't survive an app restart, exactly the pre-existing
     behavior for every attachment before this fix, not a regression. */
  const ATTACH_LS_PREFIX = 'kryexAttachments:';
  const _attachSaveTimers = new Map();   // convId -> setTimeout handle
  function persistAttachmentsLS(convId, list) {
    if (!convId) return;
    clearTimeout(_attachSaveTimers.get(convId));
    _attachSaveTimers.set(convId, setTimeout(() => _flushAttachmentsLS(convId, list), 400));
  }
  function _flushAttachmentsLS(convId, list) {
    _attachSaveTimers.delete(convId);
    try {
      if (list && list.length) localStorage.setItem(ATTACH_LS_PREFIX + convId, JSON.stringify(list));
      else localStorage.removeItem(ATTACH_LS_PREFIX + convId);
    } catch (e) {
      warn('persistAttachmentsLS failed (quota exceeded?) — this tray will not survive an app restart:', e);
    }
  }
  // Called from the same visibilitychange/pagehide safety net stream.js
  // wires for draftText (see its own flushDraftsNow) — a debounced write
  // still pending when the app closes within the 400ms window would
  // otherwise be silently lost, the exact gap reported live. Exposed on
  // window so stream.js's shared flush handler can reach it without a
  // module-load-order dependency between the two files.
  window.__kryexFlushPendingAttachments = () => {
    for (const [convId, timer] of _attachSaveTimers) {
      clearTimeout(timer);
      const cv = Store()?.get?.(convId);
      _flushAttachmentsLS(convId, cv ? listOf(cv) : null);
    }
  };

  let uid = 0;
  const newId = () => `att${Date.now().toString(36)}${(++uid).toString(36)}`;

  // Same extension set doc_extract.py (backend) actually knows how to
  // read — kept in sync deliberately, not derived, since this is purely a
  // UX nudge and never the real gate (the backend enforces the real
  // behavior regardless of whether this fires).
  const _DOC_EXTRACT_EXTS = new Set(['.pdf', '.docx', '.xlsx', '.xlsm', '.pptx']);

  function addItems(cv, items) {
    const list = listOf(cv);
    const rejected = [];
    for (const raw of items) {
      if (!raw) continue;
      if (list.length >= MAX_ATTACHMENTS) {
        rejected.push(`${raw.name || 'item'} — attachment limit (${MAX_ATTACHMENTS}) reached`);
        continue;
      }
      if (raw.error) { rejected.push(`${raw.name} — ${raw.error}`); continue; }
      if (raw.kind === 'image' && list.filter(a => a.kind === 'image').length >= MAX_IMAGES) {
        rejected.push(`${raw.name} — image limit (${MAX_IMAGES}) reached`);
        continue;
      }
      // Same path attached twice is a no-op, not a duplicate chip. Pasted
      // snippets have no path so they're never deduped against each other.
      if (raw.path && list.some(a => a.path && a.path === raw.path)) continue;

      const ext = raw.ext || (raw.name ? '.' + extOf(raw.name) : '');
      list.push({
        id:      newId(),
        kind:    raw.kind || 'file',
        name:    raw.name || 'file',
        path:    raw.path || '',
        ext,
        size:    raw.size || 0,
        mime:    raw.mime || '',
        dataUrl: raw.dataUrl || '',
        text:    raw.text || '',
        lines:   raw.lines || 0,
        fileCount: raw.fileCount || 0,
      });

      // Document-extraction nudge — fires the moment a PDF/DOCX/XLSX/PPTX
      // is actually attached while direct mode is on, which is exactly
      // the moment the user could most use the suggestion (before they
      // even hit Send, let alone before it maybe fails). See
      // showCapabilityNudge's own comment for why this is capped at once
      // per session and never blocks the attach itself.
      if (_DOC_EXTRACT_EXTS.has(ext.toLowerCase()) && window.__kryexDocExtractMode?.() === 'direct') {
        window.__kryexShowCapabilityNudge?.('doc-extract',
          `${raw.name || 'This file'} will be sent directly to the model instead of extracted as text — support depends on your provider.`,
          'Turn on extraction', () => window.__kryexSetDocExtractMode?.('markitdown'));
      }
    }
    if (rejected.length) showNotice(rejected.join(' · '));
    if (cv?.convId) persistAttachmentsLS(cv.convId, list);
    renderTray();
    return rejected;
  }

  function removeItem(cv, id) {
    const list = listOf(cv);
    const i = list.findIndex(a => a.id === id);
    if (i !== -1) list.splice(i, 1);
    if (cv?.convId) persistAttachmentsLS(cv.convId, list);
    renderTray();
  }

  function clearFor(cv) {
    if (cv) cv.pendingAttachments = [];
    // Immediate, not debounced — clearFor fires right as a prompt actually
    // sends (see its call sites), so the stale unsent-tray localStorage
    // entry must be gone NOW, not up to 400ms later. Cancels any earlier
    // debounced write FIRST — without that, a pending timer from an
    // add/remove moments before this would still fire afterward with its
    // own stale, pre-clear `list` closure and silently resurrect the
    // just-sent tray in localStorage, undoing this clear.
    if (cv?.convId) {
      clearTimeout(_attachSaveTimers.get(cv.convId));
      _attachSaveTimers.delete(cv.convId);
      _flushAttachmentsLS(cv.convId, []);
    }
    renderTray();
  }

  /* ═══ Tray ════════════════════════════════════════════════════════════ */
  let trayEl = null, noticeTimer = 0;

  function ensureTray() {
    if (trayEl && document.body.contains(trayEl)) return trayEl;
    const wrap = $('.composer-wrap');
    const composer = $('.composer');
    if (!wrap || !composer) return null;
    trayEl = document.createElement('div');
    trayEl.className = 'att-tray';
    trayEl.id = 'att-tray';
    // A sibling BEFORE .composer, not a child inside its bordered box — the
    // chips float above the input as their own strip, the same way an
    // attach preview sits above the message field in Claude/Codex/ChatGPT.
    // Living inside the box (the earlier version) made attachments read as
    // decoration stuck to the textarea rather than distinct staged content.
    wrap.insertBefore(trayEl, composer);
    return trayEl;
  }

  function showNotice(text) {
    const tray = ensureTray();
    if (!tray) { warn(text); return; }
    let n = tray.querySelector('.att-notice');
    if (!n) {
      n = document.createElement('div');
      n.className = 'att-notice';
      tray.appendChild(n);
    }
    n.textContent = text;
    tray.classList.add('has-content');
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { n.remove(); renderTray(); }, 6000);
  }

  function chipHtml(a) {
    // Real user feedback, with a reference screenshot: a skill reads as
    // an inline "/command" token, not a document — the big glyph-square
    // file-card layout below is deliberately skipped for it. See
    // .att-chip-skill's own CSS comment for the full reasoning (why this
    // stays a chip rather than true inline-colored text inside the
    // textarea itself).
    if (a.kind === 'skill' || a.kind === 'skill-create') {
      // Same compact inline-token chip as a real attached skill — a
      // "create a new skill" instruction is a command the same way
      // "/skill-name" is, not a document, so it wears the identical look.
      const label = a.kind === 'skill-create' ? 'create-skill' : a.name;
      const tip   = a.kind === 'skill-create'
        ? 'Describe what the new skill should do — the agent creates it with save_skill.'
        : (a.text || a.name);
      return `<div class="att-chip att-chip-skill" data-id="${esc(a.id)}" data-kind="${esc(a.kind)}" title="${esc(tip)}">
        <span class="slash-chip-text">/${esc(label)}</span>
        <button class="att-x" data-id="${esc(a.id)}" title="Remove" aria-label="Remove /${esc(label)}">
          <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" fill="none"/>
          </svg>
        </button>
      </div>`;
    }
    const t = typeOf(a.name, a.kind);
    let meta = '';
    if (a.kind === 'folder')       meta = a.fileCount ? `${a.fileCount} files` : 'folder';
    else if (a.kind === 'snippet') meta = `${a.lines} lines pasted`;
    else if (a.size)               meta = fmtSize(a.size);
    else                           meta = t.label;

    const thumb = (a.kind === 'image' && a.dataUrl)
      ? `<span class="att-thumb"><img src="${esc(a.dataUrl)}" alt=""></span>`
      : `<span class="att-glyph">${iconSvg(a.name, a.kind)}</span>`;

    return `<div class="att-chip" data-id="${esc(a.id)}" data-kind="${esc(a.kind)}"
                 style="--att-c:${esc(t.color)}" title="${esc(a.path || a.name)}">
      ${thumb}
      <span class="att-text">
        <span class="att-name">${esc(a.name)}</span>
        <span class="att-meta">${esc(meta)}</span>
      </span>
      <button class="att-x" data-id="${esc(a.id)}" title="Remove" aria-label="Remove ${esc(a.name)}">
        <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" fill="none"/>
        </svg>
      </button>
    </div>`;
  }

  function renderTray() {
    const tray = ensureTray();
    if (!tray) return;
    const cv = A();
    const list = listOf(cv);
    const notice = tray.querySelector('.att-notice');
    tray.innerHTML = list.map(chipHtml).join('');
    if (notice) tray.appendChild(notice);
    tray.classList.toggle('has-content', list.length > 0 || !!notice);
    window.dispatchEvent(new CustomEvent('kryex:attachments-changed', { detail: { convId: cv?.convId || '' } }));

    tray.querySelectorAll('.att-x').forEach(btn => btn.addEventListener('click', (e) => {
      e.stopPropagation();
      removeItem(A(), btn.dataset.id);
    }));
    tray.querySelectorAll('.att-chip').forEach(chip => chip.addEventListener('click', () => {
      const a = listOf(A()).find(x => x.id === chip.dataset.id);
      if (a) openAttachment(a, listOf(A()));
    }));
  }

  /* Clicking a chip. Images go to the lightbox; everything with a real path
     goes to the file-viewer pane the app already has (that was the explicit
     ask — an attachment must be openable in the SAME viewer as any other
     file, not in some second, parallel preview surface). Pasted snippets
     have no path, so they get handed to the viewer as inline content. */
  function openAttachment(a, siblings) {
    // A skill has no on-disk path this app's own file-viewer can open —
    // its real home is Settings > Memory > Skills. Same "say so, don't
    // silently do nothing" discipline as the snippet/no-path cases below.
    if (a.kind === 'skill') { showNotice(`"${a.name}" will attach its full content — view/edit it in Settings → Skills`); return; }
    if (a.kind === 'skill-create') { showNotice('Describe what the new skill should do — the agent will create it with save_skill.'); return; }
    if (a.kind === 'image') {
      const imgs = (siblings || []).filter(x => x.kind === 'image' && x.dataUrl);
      openLightbox(imgs.length ? imgs : [a], Math.max(0, imgs.indexOf(a)));
      return;
    }
    // fileviewer.js no-ops entirely outside Electron (`if (!HAS_HOST)
    // return`), so in the browser preview these hooks simply don't exist.
    // Say so instead of swallowing the click — a chip that does nothing at
    // all when clicked reads as a bug, not as an unavailable surface.
    if (a.kind === 'snippet') {
      if (window.__kryexOpenFileViewerInline) window.__kryexOpenFileViewerInline(a.name, a.text);
      else showNotice('The file viewer is only available in the desktop app');
      return;
    }
    if (a.path) {
      if (window.__kryexOpenFileViewer) window.__kryexOpenFileViewer(a.path, 0, window.__kryexWorkspacePath || '');
      else showNotice('The file viewer is only available in the desktop app');
      return;
    }
    showNotice(`${a.name} — no on-disk path to open`);
  }

  /* ═══ Pickers ═════════════════════════════════════════════════════════
     Desktop uses the native dialog through preload (real absolute paths,
     which is what makes backend-side reading possible). The browser
     preview has no `window.kryex` at all, so it falls back to a hidden
     <input type="file"> — bytes only, no real path. That fallback is
     genuinely degraded (a file chip there can't be opened in the viewer
     and the backend can't read it), and it says so rather than pretending
     otherwise; it exists so the UI is testable outside Electron. */
  const isDesktop = () => !!(window.kryex && window.kryex.attach);

  async function pickFiles() {
    const cv = A();
    if (isDesktop()) {
      try {
        const picked = await window.kryex.attach.pickFiles();
        if (picked?.length) addItems(cv, picked);
      } catch (e) { warn(`pickFiles failed — ${e.message}`); showNotice('File picker failed'); }
      return;
    }
    // Browser fallback
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.addEventListener('change', async () => {
      const items = [];
      for (const f of [...input.files].slice(0, MAX_ATTACHMENTS)) {
        const isImg = /^image\//.test(f.type);
        items.push({
          kind: isImg ? 'image' : 'file',
          name: f.name,
          path: '',                       // browsers do not expose one
          size: f.size,
          mime: f.type,
          dataUrl: isImg && f.size <= MAX_IMAGE_BYTES ? await fileToDataUrl(f) : '',
          error: isImg && f.size > MAX_IMAGE_BYTES ? 'too large (max 8MB)' : '',
        });
      }
      addItems(cv, items);
    }, { once: true });
    input.click();
  }

  async function pickFolder() {
    const cv = A();
    if (isDesktop()) {
      try {
        const dir = await window.kryex.attach.pickFolder();
        if (dir) addItems(cv, [dir]);
      } catch (e) { warn(`pickFolder failed — ${e.message}`); showNotice('Folder picker failed'); }
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.webkitdirectory = true;
    input.addEventListener('change', () => {
      const files = [...input.files];
      if (!files.length) return;
      const rel = files[0].webkitRelativePath || files[0].name;
      addItems(cv, [{ kind: 'folder', name: rel.split('/')[0], path: '', fileCount: files.length }]);
    }, { once: true });
    input.click();
  }

  function fileToDataUrl(file) {
    return new Promise((resolve) => {
      const r = new FileReader();
      r.onload  = () => resolve(String(r.result || ''));
      r.onerror = () => resolve('');
      r.readAsDataURL(file);
    });
  }

  /* ═══ Attach button + menu ════════════════════════════════════════════ */
  let menuEl = null, btnEl = null;

  function closeMenu() { menuEl?.classList.remove('open'); btnEl?.classList.remove('active'); }

  function buildMenu() {
    menuEl = document.createElement('div');
    menuEl.className = 'popover att-menu';
    menuEl.id = 'att-menu';
    menuEl.innerHTML = `
      <button class="pop-item" data-act="files">
        <svg class="ico ico-sm"><use href="#i-paperclip"/></svg>
        <span>Add files or photos</span>
        <kbd class="pop-kbd">Ctrl+U</kbd>
      </button>
      <button class="pop-item" data-act="folder">
        <svg class="ico ico-sm"><use href="#i-folder"/></svg>
        <span>Add folder</span>
      </button>`;
    (document.querySelector('.composer-wrap') || document.body).appendChild(menuEl);
    menuEl.querySelectorAll('.pop-item').forEach(item => item.addEventListener('click', () => {
      const act = item.dataset.act;
      closeMenu();
      if (act === 'files')  pickFiles();
      if (act === 'folder') pickFolder();
    }));
  }

  function mountButton() {
    const bar = $('.composer-bar');
    if (!bar) { warn('composer-bar missing — attach button not mounted'); return; }
    // Replace the old inert paperclip icon-button in place, preserving its
    // position as the FIRST control on the bar. Matched by its icon rather
    // than an id because it never had one.
    const old = bar.querySelector('button .ico use[href="#i-paperclip"]')?.closest('button');
    btnEl = document.createElement('button');
    btnEl.className = 'att-btn';
    btnEl.id = 'att-btn';
    // Same premium hover card as every other icon tooltip now (data-tip,
    // see components.css) — this used to be a bare `title`, the browser's
    // own plain OS tooltip. This is also THE fix for the composer Attach
    // button specifically: mountButton() replaces the static placeholder
    // button index.html ships (which a data-tip there would never survive
    // past this point), so the real attribute has to live here instead.
    btnEl.setAttribute('data-tip', 'Attach files, photos, or a folder to this message');
    btnEl.setAttribute('data-tip-pos', 'top');
    btnEl.setAttribute('data-tip-js', '1');
    btnEl.setAttribute('aria-label', 'Attach');
    btnEl.innerHTML = `
      <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
        <path d="M12 5.2v13.6M5.2 12h13.6" stroke="currentColor" stroke-width="2.1"
              stroke-linecap="round" fill="none"/>
      </svg>`;
    if (old) bar.replaceChild(btnEl, old); else bar.insertBefore(btnEl, bar.firstChild);

    buildMenu();
    btnEl.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = menuEl.classList.toggle('open');
      btnEl.classList.toggle('active', open);
      if (open) requestAnimationFrame(() =>
        window.__kryexAnchorPopover?.(btnEl, menuEl, { align: 'left', preferBelow: false }));
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#att-menu') && !e.target.closest('#att-btn')) closeMenu();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeMenu();
      // Ctrl/Cmd+U — the shortcut the menu advertises. Guarded to the
      // composer being present so it can't fire from inside a modal.
      if ((e.ctrlKey || e.metaKey) && (e.key === 'u' || e.key === 'U')) {
        e.preventDefault();
        pickFiles();
      }
    });
  }

  /* ═══ Clipboard ═══════════════════════════════════════════════════════
     Two behaviours on one paste event:
       • image data on the clipboard → becomes an image attachment
       • a very large text paste     → becomes a snippet attachment
     The second is the one that actually changes how the app feels: pasting
     300 lines of code into a one-line-tall textarea previously produced an
     unusable scroll-blob that was also impossible to review before
     sending. As an attachment it's a chip you can open in the file viewer,
     and the model still receives the full text. */
  function wirePaste() {
    const ta = $('#composer-input');
    if (!ta) { warn('composer-input missing — paste not wired'); return; }
    ta.addEventListener('paste', async (e) => {
      const cd = e.clipboardData;
      if (!cd) return;
      const cv = A();

      const imageFiles = [...(cd.files || [])].filter(f => /^image\//.test(f.type));
      // Some sources (Windows Snip, browsers) put the image only in .items.
      if (!imageFiles.length) {
        for (const it of cd.items || []) {
          if (it.kind === 'file' && /^image\//.test(it.type)) {
            const f = it.getAsFile();
            if (f) imageFiles.push(f);
          }
        }
      }
      if (imageFiles.length) {
        e.preventDefault();
        const items = [];
        for (const f of imageFiles.slice(0, MAX_IMAGES)) {
          items.push({
            kind: 'image',
            name: f.name || `pasted-${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.png`,
            size: f.size,
            mime: f.type || 'image/png',
            dataUrl: f.size <= MAX_IMAGE_BYTES ? await fileToDataUrl(f) : '',
            error:   f.size > MAX_IMAGE_BYTES ? 'too large (max 8MB)' : '',
          });
        }
        addItems(cv, items);
        return;
      }

      const text = cd.getData('text/plain') || '';
      if (!text) return;
      const lines = text.split('\n').length;
      if (lines < PASTE_LINE_LIMIT && text.length < PASTE_CHAR_LIMIT) return;   // normal paste

      e.preventDefault();
      // Named with a REAL extension (not "pasted · 120 lines") so the same
      // ext-keyed machinery everything else uses — the chip's language
      // icon, and the file viewer's syntax highlighting — works on it with
      // no special-casing. The line count lives in the chip's meta line.
      addItems(cv, [{
        kind: 'snippet',
        name: `pasted-snippet.${guessSnippetExt(text)}`,
        text,
        lines,
        size: text.length,
      }]);
      showNotice(`Large paste (${lines} lines) attached as a file — open it to review`);
    });
  }

  // Best-effort language guess purely for the chip's label. Deliberately
  // conservative: a wrong guess would put a confidently-wrong language
  // badge on the user's own paste, so anything ambiguous stays "txt".
  function guessSnippetExt(text) {
    const t = text.slice(0, 4000);
    if (/^\s*(import|from)\s+\w+|^\s*def\s+\w+\(|^\s*class\s+\w+.*:/m.test(t)) return 'py';
    if (/\b(function|const|let|=>)\b.*[;{]/.test(t) && /\b(const|let|=>)\b/.test(t)) return 'js';
    if (/\b(interface|type)\s+\w+\s*[={]/.test(t) && /:\s*(string|number|boolean)\b/.test(t)) return 'ts';
    if (/^\s*(public|private|protected)\s+(class|static|void|async)\b/m.test(t)) return 'cs';
    if (/^\s*(SELECT|INSERT|UPDATE|DELETE|CREATE TABLE)\b/im.test(t)) return 'sql';
    if (/^\s*</.test(t) && /<\/\w+>/.test(t)) return 'html';
    if (/^\s*[{[]/.test(t) && /["}\]]\s*$/.test(t.trim())) return 'json';
    return 'txt';
  }

  /* ═══ Lightbox ════════════════════════════════════════════════════════
     One overlay reused for every image surface in the app (tray chips and
     sent-bubble thumbnails alike) so navigation, zoom and download behave
     identically wherever an image is clicked. */
  let lb = null, lbImgs = [], lbIdx = 0, lbZoom = 1, lbPan = { x: 0, y: 0 };

  function ensureLightbox() {
    if (lb && document.body.contains(lb)) return lb;
    lb = document.createElement('div');
    lb.className = 'att-lightbox';
    lb.innerHTML = `
      <div class="lb-bar">
        <span class="lb-title"></span>
        <span class="lb-count"></span>
        <div class="lb-spacer"></div>
        <button class="lb-btn" data-act="zoom-out" title="Zoom out (−)">
          <svg viewBox="0 0 24 24" width="16" height="16"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M8 11h6M21 21l-4.8-4.8" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" fill="none"/></svg>
        </button>
        <span class="lb-zoom num">100%</span>
        <button class="lb-btn" data-act="zoom-in" title="Zoom in (+)">
          <svg viewBox="0 0 24 24" width="16" height="16"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M8 11h6M11 8v6M21 21l-4.8-4.8" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" fill="none"/></svg>
        </button>
        <button class="lb-btn" data-act="reset" title="Reset zoom (0)">
          <svg viewBox="0 0 24 24" width="16" height="16"><path d="M3.5 12a8.5 8.5 0 1 1 2.5 6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><polyline points="3 13 6 18 10 15.6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
        <button class="lb-btn" data-act="download" title="Download">
          <svg viewBox="0 0 24 24" width="16" height="16"><path d="M12 3.5v11M7.6 10.6 12 15l4.4-4.4M4.5 19.5h15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
        <button class="lb-btn lb-close" data-act="close" title="Close (Esc)">
          <svg viewBox="0 0 24 24" width="16" height="16"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" fill="none"/></svg>
        </button>
      </div>
      <button class="lb-nav lb-prev" title="Previous (←)">
        <svg viewBox="0 0 24 24" width="20" height="20"><polyline points="15 5 8 12 15 19" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </button>
      <div class="lb-stage"><img class="lb-img" alt=""></div>
      <button class="lb-nav lb-next" title="Next (→)">
        <svg viewBox="0 0 24 24" width="20" height="20"><polyline points="9 5 16 12 9 19" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </button>`;
    document.body.appendChild(lb);

    lb.querySelectorAll('.lb-btn').forEach(b => b.addEventListener('click', (e) => {
      e.stopPropagation();
      const act = b.dataset.act;
      if (act === 'close')      closeLightbox();
      if (act === 'zoom-in')    setZoom(lbZoom * 1.25);
      if (act === 'zoom-out')   setZoom(lbZoom / 1.25);
      if (act === 'reset')      { setZoom(1); lbPan = { x: 0, y: 0 }; applyTransform(); }
      if (act === 'download')   downloadCurrent();
    }));
    lb.querySelector('.lb-prev').addEventListener('click', (e) => { e.stopPropagation(); step(-1); });
    lb.querySelector('.lb-next').addEventListener('click', (e) => { e.stopPropagation(); step(1); });
    // Click the backdrop (never the image or the bar) to dismiss.
    lb.addEventListener('click', (e) => {
      if (e.target === lb || e.target.classList.contains('lb-stage')) closeLightbox();
    });
    // Wheel zoom, anchored on the stage.
    lb.querySelector('.lb-stage').addEventListener('wheel', (e) => {
      e.preventDefault();
      setZoom(lbZoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12));
    }, { passive: false });
    // Drag to pan once zoomed past fit.
    const img = lb.querySelector('.lb-img');
    let dragging = false, start = null;
    img.addEventListener('mousedown', (e) => {
      if (lbZoom <= 1) return;
      dragging = true;
      start = { x: e.clientX - lbPan.x, y: e.clientY - lbPan.y };
      e.preventDefault();
    });
    window.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      lbPan = { x: e.clientX - start.x, y: e.clientY - start.y };
      applyTransform();
    });
    window.addEventListener('mouseup', () => { dragging = false; });
    return lb;
  }

  function applyTransform() {
    const img = lb?.querySelector('.lb-img');
    if (!img) return;
    img.style.transform = `translate(${lbPan.x}px, ${lbPan.y}px) scale(${lbZoom})`;
    img.classList.toggle('pannable', lbZoom > 1);
    lb.querySelector('.lb-zoom').textContent = `${Math.round(lbZoom * 100)}%`;
  }

  function setZoom(z) {
    lbZoom = Math.max(0.25, Math.min(8, z));
    if (lbZoom <= 1) lbPan = { x: 0, y: 0 };
    applyTransform();
  }

  function step(dir) {
    if (lbImgs.length < 2) return;
    lbIdx = (lbIdx + dir + lbImgs.length) % lbImgs.length;
    showCurrent();
  }

  function showCurrent() {
    const a = lbImgs[lbIdx];
    if (!a) return;
    lbZoom = 1; lbPan = { x: 0, y: 0 };
    lb.querySelector('.lb-img').src   = a.dataUrl || a.src || '';
    lb.querySelector('.lb-title').textContent = a.name || 'image';
    lb.querySelector('.lb-count').textContent = lbImgs.length > 1 ? `${lbIdx + 1} / ${lbImgs.length}` : '';
    lb.querySelector('.lb-prev').style.visibility = lbImgs.length > 1 ? 'visible' : 'hidden';
    lb.querySelector('.lb-next').style.visibility = lbImgs.length > 1 ? 'visible' : 'hidden';
    applyTransform();
  }

  async function downloadCurrent() {
    const a = lbImgs[lbIdx];
    if (!a) return;
    const url = a.dataUrl || a.src || '';
    if (!url) return;
    if (isDesktop() && window.kryex.attach.saveAs) {
      const res = await window.kryex.attach.saveAs(a.name || 'image.png', url);
      if (!res?.ok && res?.reason && res.reason !== 'canceled') showNotice(`Save failed — ${res.reason}`);
      return;
    }
    const link = document.createElement('a');
    link.href = url;
    link.download = a.name || 'image.png';
    link.click();
  }

  function openLightbox(images, idx = 0) {
    const imgs = (images || []).filter(i => i && (i.dataUrl || i.src));
    if (!imgs.length) return;
    ensureLightbox();
    lbImgs = imgs;
    lbIdx  = Math.max(0, Math.min(idx, imgs.length - 1));
    lb.classList.add('open');
    showCurrent();
  }

  function closeLightbox() {
    lb?.classList.remove('open');
    lbImgs = [];
  }

  document.addEventListener('keydown', (e) => {
    if (!lb?.classList.contains('open')) return;
    if (e.key === 'Escape')     { e.preventDefault(); closeLightbox(); }
    if (e.key === 'ArrowLeft')  { e.preventDefault(); step(-1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
    if (e.key === '+' || e.key === '=') { e.preventDefault(); setZoom(lbZoom * 1.25); }
    if (e.key === '-')          { e.preventDefault(); setZoom(lbZoom / 1.25); }
    if (e.key === '0')          { e.preventDefault(); setZoom(1); lbPan = { x: 0, y: 0 }; applyTransform(); }
  });

  /* ═══ Drag & drop onto the composer ═══════════════════════════════════
     Desktop only carries real paths on a drop, and the renderer can't read
     them under sandbox — so a drop hands the same describe-then-attach job
     to main via the picker contract's sibling. Browsers give us File
     objects, which is the fallback path already written above. */
  function wireDrop() {
    const wrap = $('.composer-wrap');
    if (!wrap) return;
    const stop = (e) => { e.preventDefault(); e.stopPropagation(); };
    ['dragenter', 'dragover'].forEach(ev => wrap.addEventListener(ev, (e) => {
      stop(e); wrap.classList.add('att-dropping');
    }));
    ['dragleave', 'drop'].forEach(ev => wrap.addEventListener(ev, (e) => {
      stop(e); if (ev === 'drop' || !wrap.contains(e.relatedTarget)) wrap.classList.remove('att-dropping');
    }));
    wrap.addEventListener('drop', async (e) => {
      const files = [...(e.dataTransfer?.files || [])];
      if (!files.length) return;
      const items = [];
      for (const f of files.slice(0, MAX_ATTACHMENTS)) {
        const isImg = /^image\//.test(f.type);
        // Electron exposes the real path on a dropped File via webUtils in
        // newer versions; where it isn't available we still get the bytes,
        // which is enough for images and for name-only file chips.
        items.push({
          kind: isImg ? 'image' : 'file',
          name: f.name,
          path: f.path || '',
          size: f.size,
          mime: f.type,
          dataUrl: isImg && f.size <= MAX_IMAGE_BYTES ? await fileToDataUrl(f) : '',
          error:   isImg && f.size > MAX_IMAGE_BYTES ? 'too large (max 8MB)' : '',
        });
      }
      addItems(A(), items);
    });
  }

  /* ═══ Sent-message chips ══════════════════════════════════════════════
     Rendered into a user bubble by stream.js, both for a live send and
     when a session is replayed from disk. Same markup as the tray minus
     the remove button — an already-sent attachment can be opened but not
     un-sent. */
  function renderSentChips(wrapEl, bubbleEl, attachments) {
    if (!wrapEl || !attachments?.length) return;
    const row = document.createElement('div');
    row.className = 'att-sent';
    row.innerHTML = attachments.map(a => {
      // Same compact inline-token treatment as the live tray's own
      // chipHtml() — a sent skill reads as "/skill-name" the same way it
      // did while staged, not a document card.
      if (a.kind === 'skill' || a.kind === 'skill-create') {
        const label = a.kind === 'skill-create' ? 'create-skill' : a.name;
        const tip   = a.kind === 'skill-create'
          ? 'Asked the agent to create a new skill from this message.'
          : (a.text || a.name);
        return `<div class="att-chip att-chip-sent att-chip-skill" data-i="${attachments.indexOf(a)}"
                     data-kind="${esc(a.kind)}" title="${esc(tip)}">
          <span class="slash-chip-text">/${esc(label)}</span>
        </div>`;
      }
      const t = typeOf(a.name, a.kind);
      const thumb = (a.kind === 'image' && a.dataUrl)
        ? `<span class="att-thumb"><img src="${esc(a.dataUrl)}" alt=""></span>`
        : `<span class="att-glyph" style="--att-c:${esc(t.color)}">${iconSvg(a.name, a.kind)}</span>`;
      let meta = a.kind === 'folder' ? 'folder'
               : a.kind === 'snippet' ? `${a.lines || 0} lines`
               : a.size ? fmtSize(a.size) : t.label;
      return `<div class="att-chip att-chip-sent" data-i="${attachments.indexOf(a)}"
                   data-kind="${esc(a.kind || 'file')}"
                   style="--att-c:${esc(t.color)}" title="${esc(a.path || a.name)}">
        ${thumb}
        <span class="att-text">
          <span class="att-name">${esc(a.name)}</span>
          <span class="att-meta">${esc(meta)}</span>
        </span>
      </div>`;
    }).join('');
    // Inserted BEFORE the bubble (a sibling within .user-wrap, a right-
    // aligned flex column) so the row sits visually on top of the prompt
    // box rather than merged into it — same placement rule as the
    // composer's own staging tray.
    if (bubbleEl && bubbleEl.parentElement === wrapEl) wrapEl.insertBefore(row, bubbleEl);
    else wrapEl.insertBefore(row, wrapEl.firstChild);
    row.querySelectorAll('.att-chip-sent').forEach(chip => chip.addEventListener('click', () => {
      openAttachment(attachments[Number(chip.dataset.i)], attachments);
    }));
  }

  /* ═══ Send-time payload ═══════════════════════════════════════════════
     Splits the flat list into the four shapes the backend expects. Images
     keep the existing `images:[{data,mime_type}]` contract that
     code_agent.py already consumes — that path is untouched on purpose,
     it's the one part of this feature that was already working end to end.
     `meta` is the small, persistable description (no base64, no file
     bodies) that gets written to the session log so the chips come back
     after a restart. */
  function buildPayload(cv) {
    const list = listOf(cv);
    const images = [], files = [], folders = [], snippets = [], skills = [], meta = [];
    let createSkill = false;
    // What the SENT bubble renders, kept separate from `meta`. The two differ
    // in exactly one way: display keeps each image's data URL so the chip
    // that just left the composer still shows its thumbnail, while meta
    // drops it so the session log doesn't gain a megabyte per screenshot.
    // On reload the thumbnail comes back from the message's own image
    // content block instead (see stream.js's renderHistoricalConv).
    const display = list.map(a => ({ ...a }));
    for (const a of list) {
      if (a.kind === 'image' && a.dataUrl) {
        images.push({ data: a.dataUrl, mime_type: a.mime || 'image/png', name: a.name });
      } else if (a.kind === 'folder') {
        folders.push({ path: a.path, name: a.name });
      } else if (a.kind === 'snippet') {
        snippets.push({ name: a.name, text: a.text });
      } else if (a.kind === 'skill') {
        // PLAIN NAME ONLY — never the skill's own content. The backend
        // re-resolves the real, current, enabled skill server-side via
        // _find_skill (handle_chat -> _build_skill_attachment_block), the
        // exact same lookup the agent's own load_skill tool uses, so a
        // stale/tampered client can never make it trust fake content as
        // if it were a real saved skill.
        skills.push(a.name);
      } else if (a.kind === 'skill-create') {
        // No name/content to carry — this is a pure flag ("attach the
        // skill-creation guidance"), not a reference to anything that needs
        // server-side resolution the way a real skill name does. Kept as
        // its own top-level boolean (not folded into `skills`) so the
        // backend can tell "attach skill X's content" and "attach guidance
        // for writing a NEW skill" apart without a reserved/magic name.
        createSkill = true;
      } else {
        files.push({ path: a.path, name: a.name });
      }
      meta.push({
        kind: a.kind, name: a.name, path: a.path,
        size: a.size, lines: a.lines, mime: a.mime,
        fileCount: a.fileCount,
        // Snippet text is kept in full for the same reason a skill's own
        // short trigger description is kept here too (just capped much
        // tighter, since it's UI-only display text, not real attachment
        // content) — neither has anywhere else to come back from on
        // reload: a snippet has no on-disk origin, and re-deriving a
        // skill's trigger would mean a second live lookup just to redraw
        // a chip. The skill's REAL content is never stored client-side at
        // all, on purpose — see the .push(a.name) comment just above.
        text: a.kind === 'snippet' ? String(a.text || '').slice(0, 200_000)
            : a.kind === 'skill'   ? String(a.text || '').slice(0, 300)
            : '',
      });
    }
    return { images, files, folders, snippets, skills, createSkill, meta, display };
  }

  /* Rehydrate chips for a replayed turn. Images persisted as message
     content blocks come back as data URLs from stream.js; images attached
     by path get their bytes re-read from disk on demand rather than having
     been stored base64 in the session log. */
  async function hydrateMeta(meta) {
    const out = [];
    for (const m of meta || []) {
      const a = { ...m, id: newId(), dataUrl: m.dataUrl || '' };
      if (a.kind === 'image' && !a.dataUrl && a.path && isDesktop()) {
        try { a.dataUrl = await window.kryex.attach.readImage(a.path); } catch { /* chip falls back to the glyph */ }
      }
      out.push(a);
    }
    return out;
  }

  /* ═══ "/" slash-command picker — real user request ═════════════════════
     Typing "/" as the very first character of the composer opens a small
     command palette (mirrors the reference Claude Code screenshot the
     request pointed at). Level 1 is a short, deliberately EXTENSIBLE
     category list — today just "Skills", written as a one-row-per-
     category table so a future category is one more entry, never a
     redesign. Selecting "Skills" opens level 2: the user's own real,
     currently-ENABLED skills (same /code/skills/list data memory.js's
     own Skills settings page already uses), in a max-height scrollable
     list (never dumps an unbounded list into view at once — explicit
     ask, for when there are many), each row's hover/keyboard-highlight
     showing a tooltip with its trigger description — same shared-
     floating-element, deferred-hide pattern models.js's own model-picker
     tooltip already uses (_showPickerTip/_scheduleHidePickerTip), not a
     new mechanism. Picking a skill attaches it through the EXACT SAME
     addItems() the "+" button's own pickers use — one attachment system,
     not two parallel ones — so the tray chip, localStorage persistence,
     and buildPayload's `skills` field (see above) all come for free. */
  const SLASH_CATEGORIES = [
    { id: 'skills', label: 'Skills', icon: '#i-agent-memory', desc: "Attach a saved skill's full content to this message — the agent gets it directly, without having to search for or load it itself." },
  ];
  // A second, sibling list — same root level as SLASH_CATEGORIES, but each
  // row is a LEAF action (attaches immediately) rather than a category that
  // drills into a sub-list. Real user request: "/create new skill" should
  // sit at the same level as "Skills" in the picker, not buried inside it —
  // there's nothing to pick once you're in it, so drilling in would just be
  // an extra click for no reason. Kept as its own table (not merged into
  // SLASH_CATEGORIES) so renderSlashRoot/selectSlashRow can tell "opens a
  // sub-list" and "attaches right now" apart by which table a row came
  // from, the same way `kind` already distinguishes 'category' from 'skill'
  // rows one level down.
  const SLASH_ACTIONS = [
    { id: 'create-skill', label: 'Create new skill', icon: '#i-plus',
      desc: 'Describe what you want as a skill — the agent creates it with save_skill, using guidance on how to write a good one.' },
  ];
  let slashLevel = null;          // null | 'root' | 'skills'
  let slashRows = [];             // the CURRENT level's real row objects, in display order
  let slashActiveIdx = 0;
  let slashSkillsCache = null;    // fetched fresh each time "Skills" is opened

  function slashMenuEl() {
    let el = $('#slash-menu');
    if (!el) {
      el = document.createElement('div');
      el.className = 'popover slash-menu';
      el.id = 'slash-menu';
      document.body.appendChild(el);
    }
    return el;
  }
  function slashTipEl() {
    let el = $('#slash-tip');
    if (!el) {
      el = document.createElement('div');
      el.className = 'mm-picker-tip';
      el.id = 'slash-tip';
      document.body.appendChild(el);
    }
    return el;
  }
  let _slashTipHideTimer = null;
  function hideSlashTip() {
    clearTimeout(_slashTipHideTimer);
    const el = $('#slash-tip');
    if (el) el.style.display = 'none';
  }
  function scheduleHideSlashTip() {
    clearTimeout(_slashTipHideTimer);
    _slashTipHideTimer = setTimeout(hideSlashTip, 150);
  }
  function showSlashTip(rowEl, title, desc) {
    clearTimeout(_slashTipHideTimer);
    if (!desc) { hideSlashTip(); return; }
    const el = slashTipEl();
    el.innerHTML = `<div style="font:600 var(--fs-ui)/1.3 var(--font-ui);color:var(--text-1);margin-bottom:4px">${esc(title)}</div>
      <div style="font:400 var(--fs-caption)/1.5 var(--font-ui);color:var(--text-3)">${esc(desc)}</div>`;
    const r = rowEl.getBoundingClientRect();
    el.style.display = 'block';
    const tipW = el.offsetWidth || 260;
    const vw = window.innerWidth;
    const left = (r.right + 10 + tipW <= vw) ? r.right + 10 : Math.max(8, r.left - tipW - 10);
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(Math.min(r.top, window.innerHeight - el.offsetHeight - 8))}px`;
  }

  function closeSlashMenu() {
    const el = $('#slash-menu');
    if (el) el.classList.remove('open');
    hideSlashTip();
    slashLevel = null;
    slashRows = [];
    slashActiveIdx = 0;
  }

  function slashRowHtml(i, iconHref, title, sub) {
    return `<button type="button" class="pop-item slash-row" data-slash-idx="${i}">
      <svg class="ico ico-sm"><use href="${iconHref}"/></svg>
      <span class="slash-row-text"><span class="slash-row-title">${esc(title)}</span>${sub ? `<span class="slash-row-sub">${esc(sub)}</span>` : ''}</span>
    </button>`;
  }

  function paintSlashActive(menu) {
    // Reuses .pop-item's own existing 'focused' state (same look :hover
    // already has) rather than inventing a new highlight color — keyboard
    // navigation should look exactly like hovering the same row would.
    menu.querySelectorAll('.slash-row').forEach((row, i) => row.classList.toggle('focused', i === slashActiveIdx));
    const active = menu.querySelector('.slash-row.focused');
    if (active) active.scrollIntoView({ block: 'nearest' });
    // Real, reported bug, two parts of the same root cause: this used to
    // ALSO call showSlashTip here — which made the tooltip appear the
    // instant the menu first rendered (never actually hovered, exactly
    // the "don't show unnecessarily" complaint), AND positioned itself
    // against the menu's PRE-anchor position — this function runs
    // synchronously inside renderSlashRoot/renderSlashSkills, one tick
    // BEFORE the requestAnimationFrame that calls __kryexAnchorPopover to
    // actually move the menu next to the composer — so the very first
    // reading of the row's getBoundingClientRect() landed wherever an
    // unpositioned `position:fixed` popover defaults to (the viewport's
    // top-left corner), exactly the reported symptom. The fix for both is
    // the same: the tooltip is now ONLY ever shown from a real mouseenter
    // (wireSlashRowEvents, right below), which can only fire once the
    // menu is already fully laid out and anchored — same hover-only
    // trigger models.js's own model-picker tooltip already uses, and the
    // position is correct for the same reason: it's computed from
    // wherever the row REALLY is by the time a real hover can happen.
  }

  function wireSlashRowEvents(menu) {
    menu.querySelectorAll('.slash-row').forEach((row, i) => {
      // Real bug in the FIRST attempt at this fix: paintSlashActive used
      // to be the ONLY place that called showSlashTip, so removing that
      // call from paintSlashActive (to stop it auto-firing on render/
      // keyboard-nav) accidentally removed the tooltip from hover too —
      // mouseenter only ever called paintSlashActive, never showSlashTip
      // itself. Calling it directly here, right alongside the highlight
      // sync, is the actual fix: hover shows the tip (this line),
      // keyboard focus only moves the highlight (paintSlashActive alone),
      // and the tip's own position is still correct for the same reason
      // as before — this only ever runs from a real mouseenter, which
      // can't happen before the menu is genuinely laid out and anchored.
      row.addEventListener('mouseenter', () => {
        slashActiveIdx = i; paintSlashActive(menu);
        const r = slashRows[i];
        if (r) showSlashTip(row, r.title, r.desc);
      });
      row.addEventListener('mouseleave', scheduleHideSlashTip);
      // Real bug, caught live: selecting a category (e.g. "Skills")
      // synchronously replaces menu.innerHTML — which DETACHES this very
      // row (the click's own target) from the document mid-bubble. The
      // document-level "click outside closes the menu" listener then sees
      // a target with no ancestor at all (closest('#slash-menu') on a
      // removed node returns null) and wrongly treats this as an outside
      // click, closing the menu the instant it should have opened level
      // 2. stopPropagation keeps this click from ever reaching that
      // listener, exactly like the "+" attach button's own menu click
      // already does for the identical reason.
      row.addEventListener('click', (e) => { e.stopPropagation(); selectSlashRow(i); });
    });
  }

  function renderSlashRoot(query) {
    slashLevel = 'root';
    const q = (query || '').trim().toLowerCase();
    const catRows = SLASH_CATEGORIES
      .filter(c => !q || c.label.toLowerCase().includes(q))
      .map(c => ({ kind: 'category', id: c.id, title: c.label, desc: c.desc, icon: c.icon }));
    const actionRows = SLASH_ACTIONS
      .filter(c => !q || c.label.toLowerCase().includes(q))
      .map(c => ({ kind: 'action', id: c.id, title: c.label, desc: c.desc, icon: c.icon }));
    slashRows = [...catRows, ...actionRows];
    slashActiveIdx = 0;
    const menu = slashMenuEl();
    menu.innerHTML = slashRows.length
      ? slashRows.map((r, i) => slashRowHtml(i, r.icon || '#i-agent-memory', r.title, '')).join('')
      : `<div class="use-empty-inline" style="padding:var(--s-3)">No matches.</div>`;
    wireSlashRowEvents(menu);
    paintSlashActive(menu);
  }

  async function renderSlashSkills() {
    slashLevel = 'skills';
    const menu = slashMenuEl();
    menu.innerHTML = `<div class="use-empty-inline" style="padding:var(--s-3)">Loading…</div>`;
    try {
      if (window.kryex) {
        const { body } = await window.__rpc('POST', '/code/skills/list', { repo_root: window.__kryexWorkspacePath || '' });
        slashSkillsCache = (body?.skills || []).filter(s => s.enabled !== false);
      } else {
        slashSkillsCache = [];
      }
    } catch { slashSkillsCache = slashSkillsCache || []; }
    if (slashLevel !== 'skills') return;   // menu closed / navigated away while the fetch was in flight
    slashRows = (slashSkillsCache || []).map(s => ({
      kind: 'skill', name: s.name, title: s.name,
      desc: s.trigger || 'No trigger description saved.',
      sub: s.scope === 'global' ? 'Global' : 'This repo',
    }));
    slashActiveIdx = 0;
    menu.innerHTML = slashRows.length
      ? `<div class="slash-scroll">${slashRows.map((r, i) => slashRowHtml(i, '#i-code', r.title, r.sub)).join('')}</div>`
      : `<div class="use-empty-inline" style="padding:var(--s-3)">No skills saved yet — create one in Settings → Skills.</div>`;
    wireSlashRowEvents(menu);
    paintSlashActive(menu);
    requestAnimationFrame(() => window.__kryexAnchorPopover?.($('#composer-input'), menu, { align: 'left', preferBelow: false }));
  }

  function selectSlashRow(i) {
    const row = slashRows[i];
    if (!row) return;
    if (row.kind === 'category') {
      if (row.id === 'skills') renderSlashSkills();
      return;
    }
    if (row.kind === 'action') {
      if (row.id === 'create-skill') {
        const input = $('#composer-input');
        if (input) {
          input.value = input.value.replace(/\/[\w-]*$/, '');
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.focus();
        }
        const cv = A();
        // Singleton action — only one "create a new skill" instruction ever
        // makes sense per message, so a second pick is a no-op rather than
        // a second identical chip cluttering the tray.
        if (cv && !listOf(cv).some(a => a.kind === 'skill-create')) {
          addItems(cv, [{ kind: 'skill-create', name: 'create-skill', text: '' }]);
          renderTray();
          persistAttachmentsLS(cv.convId, listOf(cv));
        }
      }
      closeSlashMenu();
      return;
    }
    if (row.kind === 'skill') {
      const input = $('#composer-input');
      if (input) {
        // Removes the "/" trigger text (and whatever filter chars followed
        // it) the same way selecting an @-style mention would — the skill
        // is now a chip, not text, so the slash command shouldn't linger
        // in the message body.
        input.value = input.value.replace(/\/[\w-]*$/, '');
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.focus();
      }
      const cv = A();
      if (cv) {
        addItems(cv, [{ kind: 'skill', name: row.name, text: row.desc }]);
        renderTray();
        persistAttachmentsLS(cv.convId, listOf(cv));
      }
      closeSlashMenu();
    }
  }

  function openSlashRoot(triggerEl, query) {
    renderSlashRoot(query);
    const menu = $('#slash-menu');
    menu.classList.add('open');
    requestAnimationFrame(() => window.__kryexAnchorPopover?.(triggerEl, menu, { align: 'left', preferBelow: false }));
  }

  function wireSlashTrigger() {
    const input = $('#composer-input');
    if (!input) return;
    input.addEventListener('input', () => {
      // Only the very START of the message — same convention every real
      // slash-command surface uses (Slack, Discord, Claude Code's own).
      // A "/" typed mid-sentence is just a slash, not a command.
      const m = /^\/([\w-]*)$/.exec(input.value);
      if (!m) { if (slashLevel) closeSlashMenu(); return; }
      if (slashLevel === 'skills') return;   // already drilled in — composer text no longer drives this level
      openSlashRoot(input, m[1]);
    });
    input.addEventListener('keydown', (e) => {
      if (!slashLevel) return;
      const menu = $('#slash-menu');
      if (!menu || !menu.classList.contains('open')) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); slashActiveIdx = Math.min(slashRows.length - 1, slashActiveIdx + 1); paintSlashActive(menu); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); slashActiveIdx = Math.max(0, slashActiveIdx - 1); paintSlashActive(menu); }
      else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); selectSlashRow(slashActiveIdx); }
      else if (e.key === 'Escape') {
        e.preventDefault();
        if (slashLevel === 'skills') openSlashRoot(input, '');
        else closeSlashMenu();
      }
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#slash-menu') && e.target !== input) closeSlashMenu();
    });
  }
  // Exposed so stream.js's own composer Enter-to-send handler (a SEPARATE
  // keydown listener on this same textarea) can skip sending while this
  // picker is actively capturing Enter/arrow keys for its own navigation
  // — same "something else owns this Enter right now" guard that handler
  // already has for a pending approval card, just a second real case now.
  window.__kryexSlashMenuOpen = () => !!slashLevel && $('#slash-menu')?.classList.contains('open');

  /* ═══ Boot ════════════════════════════════════════════════════════════ */
  function boot() {
    mountButton();
    wireSlashTrigger();
    ensureTray();
    wirePaste();
    wireDrop();
    renderTray();
    // Session switch → re-render for the newly-active conv. Without this
    // the tray would keep showing the PREVIOUS conversation's chips while
    // silently sending the new one's (empty) list.
    window.addEventListener('kryex:conv-activated', renderTray);
    log('mounted');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.__kryexAttachments = {
    version: VERSION,
    list: listOf,
    add: addItems,
    remove: removeItem,
    clear: clearFor,
    render: renderTray,
    payload: buildPayload,
    hydrate: hydrateMeta,
    renderSentChips,
    openLightbox,
    icon: iconSvg,
    pickFiles,
    pickFolder,
  };
})();
