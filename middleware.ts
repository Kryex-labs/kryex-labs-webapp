import { NextRequest, NextResponse } from "next/server";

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

   HONEST LIMITATION: like lib/rate-limit.ts, the penalty box lives in this
   instance's memory, so it is per instance and resets on a cold start.
   The hard, shared layer is the Vercel Firewall (rate-limit + block rules
   in the dashboard). This file stops the cheap attacks for free.
   ═══════════════════════════════════════════════════════════════════════ */

const GUARDED = /^\/api\/(contact|download-notify|chat|assistant|voice\/(chat|speak|transcribe))\/?$/;
const TOOL_UA = /\b(curl|wget|python|aiohttp|httpx|go-http-client|okhttp|java\/|libwww|httpie|postman|insomnia|scrapy|sqlmap|nikto|nuclei|nmap|masscan|zgrab|dirbuster|gobuster|ffuf|wfuzz|burp|zap)\b/i;
const ALLOWED_HOSTS = new Set(["www.kryexlabs.com", "kryexlabs.com"]);
const PENALTY_MS = 6 * 60 * 60 * 1000;
const STRIKES_TO_PENALTY = 3;

const penalty = new Map<string, number>();            // ip -> blocked until (ms)
const strikes = new Map<string, { n: number; first: number }>();
let lastSweep = 0;

function sweep(now: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [ip, until] of penalty) if (until <= now) penalty.delete(ip);
  for (const [ip, s] of strikes) if (now - s.first > PENALTY_MS) strikes.delete(ip);
  if (penalty.size > 20_000) penalty.clear();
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

function refuse(status: number, retryAfterSec?: number) {
  return NextResponse.json(
    { error: status === 429 ? "Too many requests. Try again later." : "Not allowed." },
    { status, headers: retryAfterSec ? { "Retry-After": String(retryAfterSec) } : undefined },
  );
}

export function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (!GUARDED.test(path)) return NextResponse.next();
  const now = Date.now();
  sweep(now);
  const ip = clientIp(req);

  const until = penalty.get(ip);
  if (until && until > now) return refuse(429, Math.ceil((until - now) / 1000));

  if (req.method === "OPTIONS") return NextResponse.next();
  if (req.method !== "POST") {
    strike(ip, now);
    return refuse(405);
  }
  const ua = req.headers.get("user-agent") || "";
  if (!ua || TOOL_UA.test(ua)) {
    strike(ip, now, STRIKES_TO_PENALTY);        // a scanner: straight into the penalty box
    return refuse(403);
  }
  if (!sameOrigin(req)) {
    strike(ip, now, 2);
    return refuse(403);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/api/:path*"] };
