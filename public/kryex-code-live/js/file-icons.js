/* ═══════════════════════════════════════════════════════════════════════
   KRYEX CODE — Small file-type icons (the file panel's tree, its title and
   tabs, the "Edited N files" card).

   Drawn for 14–16 px on a 16-unit grid: one clear shape per file type in
   its language's own color, no page outline around every one of them (that
   is what made the old ones look like a smudge at this size). Letter marks
   are reserved for languages whose identity IS letters (JS, TS, Go, C#…).
   The chat attachment chips keep their larger icons (attachments.js).

   window.__kryexSmallFileIcon(pathOrName, size = 16) → svg string
   window.__kryexSmallFolderIcon(open, size = 16)     → svg string
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
  const FONT = `font-family="Inter, 'Segoe UI', system-ui, sans-serif"`;
  const svg = (body, size, cls = '') =>
    `<svg class="fi${cls ? ' ' + cls : ''}" width="${size}" height="${size}" viewBox="0 0 16 16" aria-hidden="true" focusable="false">${body}</svg>`;

  // ── marks ──────────────────────────────────────────────────────────────
  // A filled tile with letters: JS/TS put them bottom-right like their logos, the rest centered.
  function tile(bg, text, fg = '#fff', corner = false) {
    const fs = text.length >= 3 ? 5.4 : text.length === 2 ? 6.6 : 8.6;
    const pos = corner
      ? `x="14" y="13.4" text-anchor="end"`
      : `x="8" y="${(8 + fs * 0.36).toFixed(2)}" text-anchor="middle"`;
    return `<rect x="1.5" y="1.5" width="13" height="13" rx="3" fill="${bg}"/>` +
      `<text ${pos} ${FONT} font-size="${fs}" font-weight="800" letter-spacing="-0.2" fill="${fg}">${text}</text>`;
  }
  const page = (c, extra = '') =>
    `<path d="M4.5 1.75h4.8l3.2 3.2v8.8a1 1 0 0 1-1 1H4.5a1 1 0 0 1-1-1V2.75a1 1 0 0 1 1-1z" fill="none" stroke="${c}" stroke-width="1.2" stroke-linejoin="round"/>` +
    `<path d="M9.2 1.9v2.6a.6.6 0 0 0 .6.6h2.5" fill="none" stroke="${c}" stroke-width="1.2" stroke-linejoin="round"/>` + extra;
  const lines = (c) =>
    `<path d="M5.6 8.2h4.8M5.6 10.3h4.8M5.6 12.4h3" stroke="${c}" stroke-width="1.1" stroke-linecap="round"/>`;
  const M = {
    file:   (c = 'currentColor') => page(c),
    text:   (c = 'currentColor') => page(c, lines(c)),
    python: () => {
      const snake = 'M5.1 4.6V3.4c0-1.1.9-1.7 2.9-1.7s2.9.6 2.9 1.7v3.1c0 .9-.7 1.5-1.5 1.5H6.6c-1 0-1.8.8-1.8 1.8v1.2H3.7c-1.2 0-2-1-2-2.9s.8-2.8 2-2.8H8v-.7z';
      return `<path d="${snake}" fill="#3776AB"/><path d="${snake}" fill="#FFD43B" transform="rotate(180 8 8)"/>` +
        `<circle cx="6.5" cy="3.2" r=".65" fill="#fff"/><circle cx="9.5" cy="12.8" r=".65" fill="#fff"/>`;
    },
    java: () =>
      `<path d="M3.4 8.2h7.9v1.9a3.2 3.2 0 0 1-3.2 3.2H6.6a3.2 3.2 0 0 1-3.2-3.2z" fill="#5382A1"/>` +
      `<path d="M11.2 9h.7a1.45 1.45 0 0 1 0 2.9h-.9" fill="none" stroke="#5382A1" stroke-width="1.1"/>` +
      `<path d="M2.6 14.6h10" stroke="#5382A1" stroke-width="1.1" stroke-linecap="round"/>` +
      `<path d="M6.3 6.9c-.9-.8.9-1.5 0-2.4s.9-1.6 0-2.5M8.9 6.9c-.9-.8.9-1.5 0-2.4" fill="none" stroke="#E76F00" stroke-width="1.1" stroke-linecap="round"/>`,
    json: (c = '#E2B93B') => {
      const b = 'M6.3 2.4h-.6c-1 0-1.5.5-1.5 1.5v2.3c0 .9-.5 1.6-1.5 1.8 1 .2 1.5.9 1.5 1.8v2.3c0 1 .5 1.5 1.5 1.5h.6';
      return `<path d="${b}" fill="none" stroke="${c}" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>` +
        `<path d="${b}" fill="none" stroke="${c}" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" transform="matrix(-1 0 0 1 16 0)"/>` +
        `<circle cx="8" cy="8" r=".95" fill="${c}"/>`;
    },
    markdown: (c = '#4A9BE8') =>
      `<rect x="1.2" y="3.6" width="13.6" height="8.8" rx="2" fill="none" stroke="${c}" stroke-width="1.2"/>` +
      `<path d="M3.7 10.2V5.8l1.9 2.3 1.9-2.3v4.4" fill="none" stroke="${c}" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<path d="M11 5.8v4.1M9.4 8.5l1.6 1.6 1.6-1.6" fill="none" stroke="${c}" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/>`,
    angle: (c) =>
      `<path d="M5.2 4.4 1.9 8l3.3 3.6M10.8 4.4 14.1 8l-3.3 3.6" fill="none" stroke="${c}" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<path d="M9.1 3.2 6.9 12.8" stroke="${c}" stroke-width="1.3" stroke-linecap="round"/>`,
    hash: (c) =>
      `<path d="M6.4 2.6 5.3 13.4M10.9 2.6 9.8 13.4M2.9 5.9h10.6M2.5 10.1h10.6" stroke="${c}" stroke-width="1.35" stroke-linecap="round"/>`,
    terminal: (c) =>
      `<rect x="1.4" y="2.4" width="13.2" height="11.2" rx="2.4" fill="none" stroke="${c}" stroke-width="1.2"/>` +
      `<path d="m4.4 6 2.2 2-2.2 2" fill="none" stroke="${c}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<path d="M8.4 10.4h3.2" stroke="${c}" stroke-width="1.3" stroke-linecap="round"/>`,
    config: (c) =>
      `<path d="M2.6 4.5h10.8M2.6 8h10.8M2.6 11.5h10.8" stroke="${c}" stroke-width="1.15" stroke-linecap="round" opacity=".5"/>` +
      `<circle cx="10.2" cy="4.5" r="1.7" fill="${c}"/><circle cx="5.6" cy="8" r="1.7" fill="${c}"/><circle cx="9" cy="11.5" r="1.7" fill="${c}"/>`,
    database: (c = '#E5A33A') =>
      `<ellipse cx="8" cy="4" rx="5" ry="2" fill="none" stroke="${c}" stroke-width="1.2"/>` +
      `<path d="M3 4v8c0 1.1 2.2 2 5 2s5-.9 5-2V4M3 8c0 1.1 2.2 2 5 2s5-.9 5-2" fill="none" stroke="${c}" stroke-width="1.2"/>`,
    image: (c = '#2BB6A3') =>
      `<rect x="1.5" y="2.5" width="13" height="11" rx="2.2" fill="none" stroke="${c}" stroke-width="1.2"/>` +
      `<circle cx="5.4" cy="6" r="1.25" fill="${c}"/>` +
      `<path d="m2.4 12.2 3.4-3.6 2.4 2.3 2-1.9 3.4 3.4" fill="none" stroke="${c}" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round"/>`,
    sheet: (c = '#21A366') =>
      `<rect x="1.8" y="2.3" width="12.4" height="11.4" rx="2" fill="none" stroke="${c}" stroke-width="1.2"/>` +
      `<path d="M1.8 6.1h12.4M1.8 9.9h12.4M6.2 2.3v11.4" stroke="${c}" stroke-width="1.1"/>`,
    pdf: () => page('#E5484D', `<rect x="2.4" y="8.4" width="8.4" height="4.4" rx="1" fill="#E5484D"/>` +
      `<text x="6.6" y="11.8" text-anchor="middle" ${FONT} font-size="3.6" font-weight="800" fill="#fff">PDF</text>`),
    archive: (c = '#C59B57') =>
      `<rect x="2" y="5" width="12" height="9" rx="1.6" fill="none" stroke="${c}" stroke-width="1.2"/>` +
      `<rect x="1.4" y="2.2" width="13.2" height="3.4" rx="1.1" fill="${c}"/>` +
      `<path d="M8 6.6v1M8 9v1M8 11.4v1" stroke="${c}" stroke-width="1.3" stroke-linecap="round"/>`,
    lock: (c = 'currentColor') =>
      `<path d="M5.4 7.1V5.4a2.6 2.6 0 0 1 5.2 0v1.7" fill="none" stroke="${c}" stroke-width="1.25"/>` +
      `<rect x="3.4" y="7.1" width="9.2" height="6.8" rx="1.6" fill="${c}" opacity=".85"/>`,
    git: () =>
      `<rect x="3.2" y="3.2" width="9.6" height="9.6" rx="2" fill="#F05032" transform="rotate(45 8 8)"/>` +
      `<path d="M6.5 5.4v5.2M6.5 7.6l2.9 1.6" fill="none" stroke="#fff" stroke-width="1.05" stroke-linecap="round"/>` +
      `<circle cx="6.5" cy="5.3" r="1" fill="#fff"/><circle cx="6.5" cy="10.7" r="1" fill="#fff"/><circle cx="9.6" cy="9.3" r="1" fill="#fff"/>`,
    docker: () =>
      `<path d="M3 6.9h2.3v2H3zM5.8 6.9h2.3v2H5.8zM8.6 6.9h2.3v2H8.6zM5.8 4.4h2.3v2H5.8zM8.6 4.4h2.3v2H8.6z" fill="#2496ED"/>` +
      `<path d="M1.4 9.5h11.4c.5-.9 1.4-1.2 2-1-.3 2.6-2.5 4.9-6.6 4.9-3.4 0-5.6-1.5-6.8-3.9z" fill="#2496ED"/>`,
    react: (c = '#4CC3E6') =>
      `<g fill="none" stroke="${c}" stroke-width=".95"><ellipse cx="8" cy="8" rx="6.3" ry="2.4"/>` +
      `<ellipse cx="8" cy="8" rx="6.3" ry="2.4" transform="rotate(60 8 8)"/><ellipse cx="8" cy="8" rx="6.3" ry="2.4" transform="rotate(120 8 8)"/></g>` +
      `<circle cx="8" cy="8" r="1.25" fill="${c}"/>`,
    npm: () => `<rect x="1.5" y="1.5" width="13" height="13" rx="3" fill="#CB3837"/>` +
      `<path d="M4.6 11.4V4.6h6.8v6.8H9.7V6.3H8v5.1z" fill="#fff"/>`,
    license: () => page('#D4A72C', lines('#D4A72C')),
  };

  // ── which mark ─────────────────────────────────────────────────────────
  const BY_EXT = {
    js: () => tile('#F0DB4F', 'JS', '#1C1C1C', true), mjs: () => tile('#F0DB4F', 'JS', '#1C1C1C', true),
    cjs: () => tile('#F0DB4F', 'JS', '#1C1C1C', true),
    ts: () => tile('#3178C6', 'TS', '#fff', true), mts: () => tile('#3178C6', 'TS', '#fff', true),
    cts: () => tile('#3178C6', 'TS', '#fff', true), 'd.ts': () => tile('#3178C6', 'TS', '#fff', true),
    jsx: () => M.react('#4CC3E6'), tsx: () => M.react('#3B9AE1'),
    py: M.python, pyw: M.python, pyi: M.python, pyx: M.python,
    ipynb: () => tile('#F37626', 'NB'),
    java: M.java, jar: M.java, class: M.java,
    kt: () => tile('#7F52FF', 'KT'), kts: () => tile('#7F52FF', 'KT'),
    scala: () => tile('#DC322F', 'SC'), groovy: () => tile('#4298B8', 'GR'),
    c: () => tile('#5C6BC0', 'C'), h: () => tile('#8E7CC3', 'H'),
    cpp: () => tile('#00599C', 'C++'), cc: () => tile('#00599C', 'C++'), cxx: () => tile('#00599C', 'C++'),
    hpp: () => tile('#00599C', 'H++'), hh: () => tile('#00599C', 'H++'),
    cs: () => tile('#9B4F96', 'C#'), csx: () => tile('#9B4F96', 'C#'), fs: () => tile('#378BBA', 'F#'),
    vb: () => tile('#945DB7', 'VB'),
    go: () => tile('#00ADD8', 'GO'), rs: () => tile('#CE7E4E', 'RS'), swift: () => tile('#F05138', 'SW'),
    rb: () => tile('#CC342D', 'RB'), php: () => tile('#777BB4', 'PHP'), dart: () => tile('#0175C2', 'DT'),
    lua: () => tile('#3D59C8', 'LUA'), r: () => tile('#276DC3', 'R'), jl: () => tile('#9558B2', 'JL'),
    ex: () => tile('#6E4A7E', 'EX'), exs: () => tile('#6E4A7E', 'EX'), erl: () => tile('#A90533', 'ER'),
    hs: () => tile('#5E5086', 'HS'), clj: () => tile('#5881D8', 'CLJ'), zig: () => tile('#E8A33D', 'ZIG', '#1C1C1C'),
    sol: () => tile('#5C6B7A', 'SOL'), pl: () => tile('#39457E', 'PL'), m: () => tile('#438EFF', 'M'),
    vue: () => tile('#41B883', 'V'), svelte: () => tile('#FF3E00', 'S'), astro: () => tile('#BC52EE', 'A'),
    html: () => M.angle('#E44D26'), htm: () => M.angle('#E44D26'), xml: () => M.angle('#E37933'),
    xaml: () => M.angle('#5C9DD5'),
    svg: () => M.image('#F4A93A'),
    css: () => M.hash('#3D8FE0'), scss: () => M.hash('#CD6799'), sass: () => M.hash('#CD6799'),
    less: () => M.hash('#3D6DB5'), styl: () => M.hash('#8BC34A'),
    json: () => M.json(), jsonc: () => M.json(), json5: () => M.json(), jsonl: () => M.json(), ndjson: () => M.json(),
    map: () => M.json('#8A94A6'),
    md: () => M.markdown(), mdx: () => M.markdown('#F9AC00'), markdown: () => M.markdown(), rst: () => M.text('#4A9BE8'),
    txt: () => M.text(), log: () => M.text('#8A94A6'), text: () => M.text(),
    sh: () => M.terminal('#58B947'), bash: () => M.terminal('#58B947'), zsh: () => M.terminal('#58B947'),
    fish: () => M.terminal('#58B947'), ps1: () => M.terminal('#4A8FE7'), psm1: () => M.terminal('#4A8FE7'),
    bat: () => M.terminal('#9AA34A'), cmd: () => M.terminal('#9AA34A'),
    yml: () => M.config('#D94C4C'), yaml: () => M.config('#D94C4C'), toml: () => M.config('#B5651D'),
    ini: () => M.config('currentColor'), cfg: () => M.config('currentColor'), conf: () => M.config('currentColor'),
    properties: () => M.config('currentColor'), env: () => M.config('#C9A227'),
    sql: () => M.database(), db: () => M.database(), sqlite: () => M.database(), sqlite3: () => M.database(),
    prisma: () => M.database('#5A67D8'), graphql: () => tile('#E535AB', 'GQL'), gql: () => tile('#E535AB', 'GQL'),
    csv: () => M.sheet(), tsv: () => M.sheet(), xlsx: () => M.sheet(), xls: () => M.sheet(),
    pdf: M.pdf,
    png: () => M.image(), jpg: () => M.image(), jpeg: () => M.image(), gif: () => M.image(), webp: () => M.image(),
    bmp: () => M.image(), ico: () => M.image(), avif: () => M.image(), tif: () => M.image(), tiff: () => M.image(),
    zip: () => M.archive(), tar: () => M.archive(), gz: () => M.archive(), tgz: () => M.archive(), '7z': () => M.archive(),
    rar: () => M.archive(), bz2: () => M.archive(), xz: () => M.archive(),
    lock: () => M.lock(),
  };
  const BY_NAME = {
    'package.json': M.npm, 'package-lock.json': () => M.lock(), 'yarn.lock': () => M.lock(),
    'pnpm-lock.yaml': () => M.lock(), 'bun.lockb': () => M.lock(), 'poetry.lock': () => M.lock(),
    'cargo.lock': () => M.lock(), 'composer.lock': () => M.lock(), 'gemfile.lock': () => M.lock(),
    '.gitignore': M.git, '.gitattributes': M.git, '.gitmodules': M.git, '.gitkeep': M.git,
    'dockerfile': M.docker, '.dockerignore': M.docker, 'docker-compose.yml': M.docker, 'docker-compose.yaml': M.docker,
    'compose.yml': M.docker, 'compose.yaml': M.docker,
    'requirements.txt': M.python, 'pyproject.toml': M.python, 'setup.py': M.python, 'pipfile': M.python,
    'tsconfig.json': () => tile('#3178C6', 'TS', '#fff', true), 'jsconfig.json': () => tile('#F0DB4F', 'JS', '#1C1C1C', true),
    'license': M.license, 'license.md': M.license, 'license.txt': M.license, 'copying': M.license,
    'makefile': () => M.terminal('#8A94A6'), 'gemfile': () => tile('#CC342D', 'RB'),
    'go.mod': () => tile('#00ADD8', 'GO'), 'go.sum': () => M.lock(), 'cargo.toml': () => tile('#CE7E4E', 'RS'),
    '.editorconfig': () => M.config('currentColor'), '.npmrc': () => M.config('#CB3837'),
    '.prettierrc': () => M.config('#C596C7'), '.eslintrc': () => M.config('#7A7FE0'),
  };

  function pick(pathOrName) {
    const name = String(pathOrName || '').replace(/\\/g, '/').split('/').pop().toLowerCase();
    if (BY_NAME[name]) return BY_NAME[name];
    if (name.startsWith('.env')) return BY_EXT.env;
    if (name.startsWith('dockerfile')) return M.docker;
    if (name.endsWith('.d.ts')) return BY_EXT['d.ts'];
    if (name.startsWith('readme')) return () => M.markdown();
    const dot = name.lastIndexOf('.');
    const ext = dot > 0 ? name.slice(dot + 1) : (dot === 0 ? name.slice(1) : '');
    return BY_EXT[ext] || null;
  }

  window.__kryexSmallFileIcon = (pathOrName, size = 16) => {
    try {
      const mk = pick(pathOrName);
      return svg(mk ? mk() : M.file(), size);
    } catch {
      return svg(M.file(), size);
    }
  };

  // Folders: one calm shape in a muted blue-grey that sits under the colored file marks, never competes.
  const FOLDER = 'M1.6 4.2a1.2 1.2 0 0 1 1.2-1.2h3.3c.4 0 .7.2 1 .4l1 1h5.1a1.2 1.2 0 0 1 1.2 1.2v6.6a1.2 1.2 0 0 1-1.2 1.2H2.8a1.2 1.2 0 0 1-1.2-1.2z';
  const FOLDER_OPEN_BACK = 'M1.6 4.2a1.2 1.2 0 0 1 1.2-1.2h3.3c.4 0 .7.2 1 .4l1 1h5.1a1.2 1.2 0 0 1 1.2 1.2v.9H4.3c-.5 0-1 .3-1.1.8L1.6 11.5z';
  const FOLDER_OPEN_FRONT = 'M3.3 7.1c.1-.5.6-.9 1.1-.9h10c.6 0 1 .5.9 1.1l-1.1 4.9c-.1.5-.6.9-1.2.9H2.6c-.6 0-1-.5-.9-1.1z';
  window.__kryexSmallFolderIcon = (open, size = 16) => svg(open
    ? `<path d="${FOLDER_OPEN_BACK}" style="fill:var(--fi-folder-back)"/><path d="${FOLDER_OPEN_FRONT}" style="fill:var(--fi-folder)"/>`
    : `<path d="${FOLDER}" style="fill:var(--fi-folder)"/>`, size, 'fi-folder');
})();
