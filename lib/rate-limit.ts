import { NextRequest, NextResponse } from "next/server";

/* ═══════════════════════════════════════════════════════════════════════
   Abuse protection for the public API routes that spend a paid key
   (Mistral, Groq, ElevenLabs) or send real email.

   Every policy has two layers:
     • perIp  — one or more sliding windows per client IP (a short burst
                window plus a longer hourly one), so a single script can't
                hammer a route;
     • global — a ceiling on the route as a whole, so many IPs together
                still can't run the bill up without limit.

   HONEST LIMITATION: the counters live in this server instance's memory
   (no Redis on this deploy). On serverless each warm instance has its own
   counters and a cold start resets them, so this is a real speed bump
   against scripts and floods — not a hard guarantee against a determined
   attacker spread across many IPs. The stronger layer is a Vercel
   Firewall rate-limit rule in the dashboard (it counts across every
   instance); this file is written so a shared store can replace the Map
   later without touching any route.

   Rejected requests are NOT counted, so someone who backs off is let back
   in when the window frees up rather than staying locked out. ═════════ */

export type Window = { max: number; windowMs: number };
export type Policy = { perIp: Window[]; global?: Window };
export type LimitResult = { ok: true } | { ok: false; retryAfterSec: number };

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
export const windows = { perMinute: (max: number): Window => ({ max, windowMs: MINUTE }), perHour: (max: number): Window => ({ max, windowMs: HOUR }) };

type Entry = { ts: number[]; keepMs: number };
const hits = new Map<string, Entry>();
const MAX_KEYS = 10_000;
let lastSweep = 0;

/* Drop stale keys so a flood of distinct IPs can't grow this Map forever. */
function sweep(now: number) {
  if (now - lastSweep < MINUTE && hits.size < MAX_KEYS) return;
  lastSweep = now;
  for (const [key, e] of hits) {
    const newest = e.ts[e.ts.length - 1];
    if (newest === undefined || now - newest > e.keepMs) hits.delete(key);
  }
  if (hits.size > MAX_KEYS) {
    let excess = hits.size - MAX_KEYS;
    for (const key of hits.keys()) {
      hits.delete(key);
      if (--excess <= 0) break;
    }
  }
}

/* On Vercel, x-real-ip / x-forwarded-for are set by the platform to the
   real client address (a client-supplied value is overwritten, not
   trusted). Locally neither exists, so everything shares one bucket. */
export function clientIp(req: NextRequest): string {
  const real = req.headers.get("x-real-ip")?.trim();
  if (real) return real;
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd || "unknown";
}

export function checkRateLimit(route: string, req: NextRequest, policy: Policy): LimitResult {
  const now = Date.now();
  sweep(now);
  const ip = clientIp(req);

  const checks: { key: string; w: Window }[] = policy.perIp.map((w, i) => ({ key: `${route}|ip:${ip}|${i}`, w }));
  if (policy.global) checks.push({ key: `${route}|global`, w: policy.global });

  let retryAfterSec = 0;
  const pruned: { key: string; w: Window; ts: number[] }[] = [];
  for (const { key, w } of checks) {
    const ts = (hits.get(key)?.ts ?? []).filter((t) => now - t < w.windowMs);
    if (ts.length >= w.max) {
      retryAfterSec = Math.max(retryAfterSec, Math.max(1, Math.ceil((ts[0] + w.windowMs - now) / 1000)));
    }
    pruned.push({ key, w, ts });
  }
  if (retryAfterSec > 0) return { ok: false, retryAfterSec };

  for (const { key, w, ts } of pruned) {
    ts.push(now);
    hits.set(key, { ts, keepMs: w.windowMs });
  }
  return { ok: true };
}

export function tooManyRequests(retryAfterSec: number, body: unknown) {
  return NextResponse.json(body, { status: 429, headers: { "Retry-After": String(retryAfterSec) } });
}

/* Reads the body as text first so the size limit applies to what actually
   arrived (a Content-Length header alone can be absent or wrong), then
   parses it. Callers still validate every field — this only bounds the
   work an oversized or malformed body can cause. */
export async function readJsonBody(
  req: NextRequest,
  maxBytes: number,
): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; status: 400 | 413 }> {
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > maxBytes) return { ok: false, status: 413 };

  let raw: string;
  try {
    raw = await req.text();
  } catch {
    return { ok: false, status: 400 };
  }
  if (raw.length > maxBytes) return { ok: false, status: 413 };

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return { ok: false, status: 400 };
    return { ok: true, body: parsed as Record<string, unknown> };
  } catch {
    return { ok: false, status: 400 };
  }
}
