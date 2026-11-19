/* ═══════════════════════════════════════════════════════════════════════
   Site analytics (what /privacy describes): every page view and Download
   click is sent to Kryex Cloud (POST /v1/edge/visit, kryex-cloud
   app/site_analytics.py), in the background, so the admin console can show
   visitors, where they come from, countries, pages, downloads and sign-ups.

   - The IP goes to Kryex Cloud only to compute a code that changes every
     day (unique visitors without a cookie); it is never stored.
   - kx_vid (a random id, first-party cookie) ties a browser's visits
     together and, at sign-up, to the account. Visitors in the EU / EEA,
     the UK and Switzerland are asked first (components/AnalyticsConsent);
     everyone can say no, and "no" removes the cookies.
   - Never slows a page: fire-and-forget with a short timeout.
   ═══════════════════════════════════════════════════════════════════════ */

export const KRYEX_API = (process.env.KRYEX_API || process.env.KRYEX_CLOUD_URL || "https://auth.kryexlabs.com").replace(/\/$/, "");
const EDGE_KEY = process.env.KRYEX_EDGE_KEY || "";

export const VID_COOKIE = "kx_vid";
export const CONSENT_COOKIE = "kx_consent";       // "1" allowed, "0" declined
export const ASK_COOKIE = "kx_ask";               // a technical flag: show the banner (asked regions, no answer yet)
export const VID_MAX_AGE_S = 365 * 24 * 3600;

// Where the law asks for consent before an analytics cookie: EU, EEA, UK, Switzerland.
const ASK_COUNTRIES = new Set([
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT",
  "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE", "IS", "LI", "NO", "GB", "CH",
]);

export const BOT_UA = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|whatsapp|telegram|headless|lighthouse|pagespeed|curl|wget|python|httpx|go-http|java\/|okhttp|postman|insomnia|vercel-screenshot|uptime|monitor|pingdom|statuscake|ahrefs|semrush|mj12|dotbot|bytespider|gptbot|claudebot|perplexitybot|ccbot|amazonbot|applebot|yandex|baiduspider/i;

type CookieReader = { get(name: string): { value: string } | undefined };

/** allowed: analytics cookies may be used; ask: show the banner (an asked region with no answer yet). */
export function analyticsChoice(cookies: CookieReader, country: string | null): { allowed: boolean; ask: boolean } {
  const c = cookies.get(CONSENT_COOKIE)?.value;
  if (c === "1") return { allowed: true, ask: false };
  if (c === "0") return { allowed: false, ask: false };
  if (ASK_COUNTRIES.has((country || "").toUpperCase())) return { allowed: false, ask: true };
  return { allowed: true, ask: false };
}

export function newVisitorId(): string {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

function header(h: Headers, name: string): string {
  const v = h.get(name) || "";
  try {
    return decodeURIComponent(v).slice(0, 80);
  } catch {
    return v.slice(0, 80);
  }
}

export type VisitEvent = {
  kind: "view" | "download";
  path: string;
  ref?: string;
  s?: string;
  m?: string;
  c?: string;
  vid?: string;
  platform?: string;
};

/** The event with what the edge knows (country, region, city, browser, IP for the daily code). Never throws. */
export function sendVisit(h: Headers, ip: string, ev: VisitEvent): Promise<void> {
  if (!EDGE_KEY) return Promise.resolve();
  const body = {
    ...ev,
    country: (h.get("x-vercel-ip-country") || "").slice(0, 2),
    region: header(h, "x-vercel-ip-country-region"),
    city: header(h, "x-vercel-ip-city"),
    ua: (h.get("user-agent") || "").slice(0, 400),
    ip,
  };
  return fetch(`${KRYEX_API}/v1/edge/visit`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Kryex-Edge-Key": EDGE_KEY },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(1500),
    cache: "no-store",
  })
    .then(() => undefined)
    .catch(() => undefined);
}
