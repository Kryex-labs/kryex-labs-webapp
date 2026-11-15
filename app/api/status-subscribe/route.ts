import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, readJsonBody, tooManyRequests, windows } from "@/lib/rate-limit";
import { logError } from "@/lib/safe-log";
import { STATUS_API } from "@/lib/status";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* Status page "Subscribe" (components/status/StatusSubscribe.tsx) -> Kryex Cloud POST /v1/status/subscribe, which
   sends the confirmation email (double opt-in) and keeps the list. This route adds the website's own limits and bot
   checks, and passes the visitor's address with the shared website key (KRYEX_EDGE_KEY) so Kryex Cloud can limit
   per visitor rather than seeing every request as Vercel's. */
const RATE_POLICY = { perIp: [{ max: 3, windowMs: 10 * 60_000 }, { max: 8, windowMs: 24 * 60 * 60_000 }], global: windows.perHour(120) };
const MAX_BODY_BYTES = 1024;
const MIN_FILL_TIME_MS = 1500;
const EMAIL_RE = /^[^\s@<>"'(),;:\\]+@[^\s@<>"'(),;:\\]+\.[^\s@<>"'(),;:\\]+$/;

function visitorIp(req: NextRequest): string {
  return (req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0] || "").trim().slice(0, 64);
}

export async function POST(req: NextRequest) {
  try {
    const limited = checkRateLimit("status-subscribe", req, RATE_POLICY);
    if (!limited.ok) return tooManyRequests(limited.retryAfterSec, { error: "Too many tries. Please wait a few minutes." });
    const parsed = await readJsonBody(req, MAX_BODY_BYTES);
    if (!parsed.ok) return NextResponse.json({ error: "Malformed request." }, { status: parsed.status });
    const { website, loadedAt } = parsed.body;
    const email = typeof parsed.body.email === "string" ? parsed.body.email.trim() : "";
    if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }
    if ((typeof website === "string" && website.trim()) ||
        (typeof loadedAt === "number" && Date.now() - loadedAt < MIN_FILL_TIME_MS)) {
      return NextResponse.json({ ok: true });                // bots: a quiet success, nothing sent
    }
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    const key = process.env.KRYEX_EDGE_KEY || "";
    const ip = visitorIp(req);
    if (key && ip) { headers["X-Kryex-Edge-Key"] = key; headers["X-Kryex-Client-IP"] = ip; }
    const r = await fetch(`${STATUS_API}/v1/status/subscribe`, {
      method: "POST", headers, body: JSON.stringify({ email }), signal: AbortSignal.timeout(8000), cache: "no-store",
    });
    if (r.ok) return NextResponse.json({ ok: true });
    if (r.status === 400) return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    if (r.status === 429) return NextResponse.json({ error: "Too many tries. Please wait a few minutes." }, { status: 429 });
    logError("status-subscribe: upstream", `HTTP ${r.status}`);
    return NextResponse.json({ error: "Subscriptions aren't available right now. Please try again shortly." }, { status: 502 });
  } catch (e) {
    logError("status-subscribe", e);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
