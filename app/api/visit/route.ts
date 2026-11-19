import { NextRequest, NextResponse, after } from "next/server";
import { checkRateLimit, readJsonBody, windows } from "@/lib/rate-limit";
import { analyticsChoice, BOT_UA, sendVisit, VID_COOKIE } from "@/lib/visit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* ═══════════════════════════════════════════════════════════════════════
   One page actually shown in a browser (components/VisitTracker posts it on
   every page load and client-side navigation) -> Kryex Cloud's site
   analytics (lib/visit.ts, /privacy). Counted here rather than in the
   middleware because Next strips its prefetch headers before the
   middleware runs, so background prefetches looked like visits.
   Only this site's own pages may post (same-origin), at a sane rate. ═══ */

const RATE_POLICY = { perIp: [windows.perMinute(60)], global: windows.perMinute(3000) };
const MAX_BODY_BYTES = 1024;

function sameOrigin(req: NextRequest): boolean {
  if (req.headers.get("sec-fetch-site") === "same-origin") return true;
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try {
    const u = new URL(origin);
    return u.host === req.nextUrl.host || /(^|\.)kryexlabs\.com$/.test(u.hostname) || u.hostname === "localhost" || u.hostname === "127.0.0.1";
  } catch {
    return false;
  }
}

const str = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return new NextResponse(null, { status: 204 });
  if (!checkRateLimit("visit", req, RATE_POLICY).ok) return new NextResponse(null, { status: 204 });
  const ua = req.headers.get("user-agent") || "";
  if (!ua || BOT_UA.test(ua)) return new NextResponse(null, { status: 204 });
  const parsed = await readJsonBody(req, MAX_BODY_BYTES);
  if (!parsed.ok) return new NextResponse(null, { status: 204 });
  const b = parsed.body as Record<string, unknown>;
  const path = str(b.path, 200);
  if (!path.startsWith("/") || path.startsWith("/api/")) return new NextResponse(null, { status: 204 });
  let ref = "";
  try {
    const r = str(b.ref, 300);
    if (r) {
      const host = new URL(r).hostname.toLowerCase().replace(/^www\./, "");
      if (host && !/(^|\.)kryexlabs\.com$/.test(host) && host !== req.nextUrl.hostname) ref = host;
    }
  } catch {
    ref = "";
  }
  const { allowed } = analyticsChoice(req.cookies, req.headers.get("x-vercel-ip-country"));
  const vid = allowed ? (req.cookies.get(VID_COOKIE)?.value || "") : "";
  const ip = req.headers.get("x-real-ip")?.trim() || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "";
  const headers = new Headers(req.headers);
  after(() => sendVisit(headers, ip, { kind: "view", path, ref, s: str(b.s, 80), m: str(b.m, 80), c: str(b.c, 120), vid }));
  return new NextResponse(null, { status: 204 });
}
