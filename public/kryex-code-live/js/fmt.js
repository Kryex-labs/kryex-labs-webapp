/* Kryex Code — one way to write a token count everywhere: 950 · 6.04k · 60.4k · 164.6k · 1.25M.
   Loaded before every script that shows tokens (turn line, context bar, sub-agents, Memory, usage, home). */
(() => {
  const trim = (x, d) => String(+x.toFixed(d));
  window.__kryexFmtTokens = (n) => {
    n = Math.round(Number(n) || 0);
    const a = Math.abs(n);
    if (a < 1000) return String(n);
    if (a < 9995) return trim(n / 1e3, 2) + 'k';
    if (a < 999_950) return trim(n / 1e3, 1) + 'k';
    if (a < 9_995_000) return trim(n / 1e6, 2) + 'M';
    return trim(n / 1e6, 1) + 'M';
  };
})();
