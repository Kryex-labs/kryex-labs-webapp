import { NextFetchEvent, NextRequest, NextResponse } from "next/server";
import { analyticsChoice, ASK_COOKIE, newVisitorId, VID_COOKIE, VID_MAX_AGE_S } from "@/lib/visit";

/* ═══════════════════════════════════════════════════════════════════════
   Front door for the public API routes that spend a paid key or send
   real email (contact, download-notify, chat, assistant, voice/*).

   1. Browser-only. These routes are only ever called by this site's own
      pages, so a POST must come from our origin (Origin header, or
      Sec-Fetch-Site: same-origin, which browsers set and pages can't
      forge). A script hitting the endpoint directly — curl, Python, a
      scanner — is refused before any key or mailbox is touched.
   2. Known tool user agents are refused outright (curl, wget, python,
      Go, sqlmap, nikto, nuclei, …): seen in the logs on 1 Nov 2026,
      `curl/8.5.0` fuzzing /api/contact, /api/chat and /api/voice/*.
   3. Penalty box: an address refused by 1–2, or one that keeps getting
      429s from a route's own rate limit, is shut out of every API route
      for 6 hours.

   4. Kryex's own guard (the shared layer). The checks above live in this
      instance's memory, so on their own they're per instance. Every request
      that passes them is also checked by Kryex's server (POST
      /v1/edge/guard, app/edge_guard.py in kryex-cloud), which counts on
      shared counters per IP, per network (/24), per client fingerprint
      (TLS JA4 + user agent + language, hashed — it stays the same while a
      script rotates addresses) and per route for everyone (the hard ceiling
      on the bill). Refusals from 1–2 are reported there as strikes; enough
      of them block the address for hours on Kryex's shared block list, the
      same one Kryex's server uses. Off when KRYEX_EDGE_KEY isn't set; if
      Kryex doesn't answer within GUARD_TIMEOUT_MS the request goes through
      on the local checks alone (the site never breaks because of the guard).

   5. Site analytics cookies (page visits only, never the API; see /privacy and lib/visit.ts), where allowed --
      asked first in the EU / EEA, the UK and Switzerland (components/AnalyticsConsent):
      - kx_src: how a visitor first found us (referring site host, utm tags, landing page, time). Kryex's sign-in
        page (auth.kryexlabs.com) reads it at sign-up (kryex-cloud app/signup_sources.py). A later visit replaces
        only a "direct" note. 90 days.
      - kx_vid: a random id tying a browser's visits together and, at sign-up, to the account. A year.
      Not allowed (declined, or not answered yet where we ask): both are removed. Counting page views is
      components/VisitTracker -> /api/visit.
   ═══════════════════════════════════════════════════════════════════════ */

const GUARDED = /^\/api\/(contact|download-notify|chat|assistant|voice\/(chat|speak|transcribe))\/?$/;
const TOOL_UA = /\b(curl|wget|python|aiohttp|httpx|go-http-client|okhttp|java\/|libwww|httpie|postman|insomnia|scrapy|sqlmap|nikto|nuclei|nmap|masscan|zgrab|dirbuster|gobuster|ffuf|wfuzz|burp|zap)\b/i;
const ALLOWED_HOSTS = new Set(["www.kryexlabs.com", "kryexlabs.com"]);
const PENALTY_MS = 6 * 60 * 60 * 1000;
const STRIKES_TO_PENALTY = 3;
const KRYEX_API = (process.env.KRYEX_API || "https://auth.kryexlabs.com").replace(/\/$/, "");
const EDGE_KEY = process.env.KRYEX_EDGE_KEY || "";
const GUARD_TIMEOUT_MS = 1500;
const MAX_PENALTY_MS = PENALTY_MS;

const penalty = new Map<string, number>();            // ip -> blocked until (ms)
const strikes = new Map<string, { n: number; first: number }>();
const reported = new Map<string, number>();         // ip -> last strike sent to Kryex from the penalty box (ms)
const REPORT_EVERY_MS = 20_000;
let lastSweep = 0;

function sweep(now: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [ip, until] of penalty) if (until <= now) penalty.delete(ip);
  for (const [ip, s] of strikes) if (now - s.first > PENALTY_MS) strikes.delete(ip);
  for (const [ip, t] of reported) if (now - t > REPORT_EVERY_MS) reported.delete(ip);
  if (penalty.size > 20_000) penalty.clear();
  if (reported.size > 20_000) reported.clear();
  if (strikes.size > 20_000) strikes.clear();
}

function clientIp(req: NextRequest): string {
  return req.headers.get("x-real-ip")?.trim() || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

function strike(ip: string, now: number, weight = 1) {
  const s = strikes.get(ip);
  const n = (s && now - s.first < PENALTY_MS ? s.n : 0) + weight;
  strikes.set(ip, { n, first: s && now - s.first < PENALTY_MS ? s.first : now });
  if (n >= STRIKES_TO_PENALTY) penalty.set(ip, now + PENALTY_MS);
}

function sameOrigin(req: NextRequest): boolean {
  const site = req.headers.get("sec-fetch-site");
  if (site === "same-origin") return true;
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try {
    const u = new URL(origin);
    if (ALLOWED_HOSTS.has(u.host)) return true;
    // Local development and this project's own preview deployments.
    if (u.hostname === "localhost" || u.hostname === "127.0.0.1") return true;
    if (u.host === req.nextUrl.host) return true;
  } catch {
    return false;
  }
  return false;
}

/* Which of Kryex's guard routes a path counts against. */
function guardRoute(path: string): string {
  if (path.startsWith("/api/voice/")) return "voice";
  if (path.startsWith("/api/contact")) return "contact";
  if (path.startsWith("/api/pass-waitlist")) return "contact";   // also sends mail: the same strict limits
  if (path.startsWith("/api/careers-apply")) return "contact";   // sends mail: the same strict limits
  if (path.startsWith("/api/status-subscribe")) return "contact"; // sends a confirmation email: the same limits
  if (path.startsWith("/api/download-notify")) return "notify";
  return "chat";                                  // /api/chat, /api/assistant
}

async function fingerprint(req: NextRequest): Promise<string> {
  const h = req.headers;
  const raw = [h.get("x-vercel-ja4-digest") || "", h.get("user-agent") || "", h.get("accept-language") || ""].join("|");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  return Array.from(new Uint8Array(digest).slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
}

type Verdict = { ok: boolean; code?: string; retry_after?: number };

async function askKryex(req: NextRequest, ip: string, event: "call" | "refused"): Promise<Verdict> {
  if (!EDGE_KEY || ip === "unknown") return { ok: true };
  try {
    const r = await fetch(`${KRYEX_API}/v1/edge/guard`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Kryex-Edge-Key": EDGE_KEY },
      body: JSON.stringify({ route: guardRoute(req.nextUrl.pathname), ip, fp: await fingerprint(req), event }),
      signal: AbortSignal.timeout(GUARD_TIMEOUT_MS),
      cache: "no-store",
    });
    if (!r.ok) return { ok: true };
    return (await r.json()) as Verdict;
  } catch {
    return { ok: true };                          // Kryex unreachable or slow: local checks only
  }
}

function refuse(status: number, retryAfterSec?: number) {
  return NextResponse.json(
    { error: status === 429 ? "Too many requests. Try again later." : "Not allowed." },
    { status, headers: retryAfterSec ? { "Retry-After": String(retryAfterSec) } : undefined },
  );
}

const SRC_COOKIE = "kx_src";
const SRC_MAX_AGE_S = 90 * 24 * 3600;

/* The first-visit note (see 5 above), or null when the visitor already has one worth keeping. */
function sourceNote(req: NextRequest): string | null {
  const q = req.nextUrl.searchParams;
  const s = (q.get("utm_source") || "").slice(0, 80);
  const m = (q.get("utm_medium") || "").slice(0, 80);
  const c = (q.get("utm_campaign") || "").slice(0, 120);
  let r = "";
  try {
    const ref = req.headers.get("referer");
    if (ref) {
      const h = new URL(ref).hostname.toLowerCase().replace(/^www\./, "");
      if (h && !/(^|\.)kryexlabs\.com$/.test(h) && h !== req.nextUrl.hostname) r = h.slice(0, 120);
    }
  } catch {
    r = "";
  }
  const real = Boolean(r || s || c);
  const existing = req.cookies.get(SRC_COOKIE)?.value;
  if (existing) {
    let p: URLSearchParams;
    try {
      p = new URLSearchParams(existing);
    } catch {
      p = new URLSearchParams();
    }
    if (!real || p.get("r") || p.get("s") || p.get("c")) return null;   // keep a real source; replace only "direct"
  }
  return new URLSearchParams({ r, s, m, c, l: req.nextUrl.pathname.slice(0, 200), t: String(Math.floor(Date.now() / 1000)) }).toString();
}

/* Page visits: the analytics cookies (counting a view is components/VisitTracker -> /api/visit, because Next
   strips its prefetch headers before the middleware runs). */
function notePageVisit(req: NextRequest): NextResponse {
  const res = NextResponse.next();
  const onKryex = /(^|\.)kryexlabs\.com$/.test(req.nextUrl.hostname);
  const shared = {
    path: "/", sameSite: "lax" as const, secure: req.nextUrl.protocol === "https:",
    ...(onKryex ? { domain: ".kryexlabs.com" } : {}),             // shared with auth.kryexlabs.com's sign-in page
  };
  const { allowed, ask } = analyticsChoice(req.cookies, req.headers.get("x-vercel-ip-country"));
  let vid = "";
  if (allowed) {
    const note = sourceNote(req);
    if (note) res.cookies.set(SRC_COOKIE, note, { ...shared, maxAge: SRC_MAX_AGE_S, httpOnly: true });
    vid = req.cookies.get(VID_COOKIE)?.value || "";
    if (!/^[a-f0-9]{32}$/.test(vid)) {
      vid = newVisitorId();
      res.cookies.set(VID_COOKIE, vid, { ...shared, maxAge: VID_MAX_AGE_S, httpOnly: true });
    }
  } else {
    // Not allowed (declined, or not answered yet where we ask first): none of our analytics cookies stay.
    for (const name of [SRC_COOKIE, VID_COOKIE]) {
      if (req.cookies.get(name)) res.cookies.set(name, "", { ...shared, maxAge: 0, httpOnly: true });
    }
    if (ask && !req.cookies.get(ASK_COOKIE)) res.cookies.set(ASK_COOKIE, "1", { path: "/", sameSite: "lax", secure: shared.secure });
  }
  return res;
}

export async function middleware(req: NextRequest, event: NextFetchEvent) {
  const path = req.nextUrl.pathname;
  if (!path.startsWith("/api/")) return notePageVisit(req);         // page visits: the analytics cookies
  if (!GUARDED.test(path)) return NextResponse.next();
  const now = Date.now();
  sweep(now);
  const ip = clientIp(req);

  // Refused here: tell Kryex (a strike) without making the caller wait for it.
  const report = () => {
    reported.set(ip, now);
    event.waitUntil(askKryex(req, ip, "refused"));
  };
  const refuseAndReport = (status: number) => {
    report();
    return refuse(status);
  };

  const until = penalty.get(ip);
  if (until && until > now) {
    // Still hammering from the penalty box: a strike now and then (not on every hit, so a flood can't flood Kryex).
    if (now - (reported.get(ip) ?? 0) > REPORT_EVERY_MS) report();
    return refuse(429, Math.ceil((until - now) / 1000));
  }

  if (req.method === "OPTIONS") return NextResponse.next();
  if (req.method !== "POST") {
    strike(ip, now);
    return refuseAndReport(405);
  }
  const ua = req.headers.get("user-agent") || "";
  if (!ua || TOOL_UA.test(ua)) {
    strike(ip, now, STRIKES_TO_PENALTY);        // a scanner: straight into the penalty box
    return refuseAndReport(403);
  }
  if (!sameOrigin(req)) {
    strike(ip, now, 2);
    return refuseAndReport(403);
  }

  const v = await askKryex(req, ip, "call");
  if (!v.ok) {
    const retry = Math.max(1, Math.min(v.retry_after || 60, MAX_PENALTY_MS / 1000));
    if (v.code === "blocked") {
      penalty.set(ip, now + retry * 1000);       // remember it here too: no round trip for the next one
      return refuse(403);
    }
    return refuse(429, retry);
  }
  return NextResponse.next();
}

// The API routes (the guard) and page visits (the first-visit note); never Next's own files or static assets.
export const config = { matcher: ["/api/:path*", "/((?!_next/|.*\\.[a-zA-Z0-9]+$).*)"] };
