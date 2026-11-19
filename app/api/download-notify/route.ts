import { NextRequest, NextResponse, after } from "next/server";
import { analyticsChoice, sendVisit, VID_COOKIE } from "@/lib/visit";
import { checkRateLimit, readJsonBody, tooManyRequests, windows } from "@/lib/rate-limit";
import { logError } from "@/lib/safe-log";
import { MAIL_ADDRESS, MAIL_FROM, escapeHtml, isMailConfigured, makeTransporter } from "@/lib/mailer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* ═══════════════════════════════════════════════════════════════════════
   "Someone clicked Download" notification, emailed through the same SMTP
   mailbox as the demo form.

   What it includes: installer version, time, approximate location (the
   country / region / city Vercel derives from the request), browser + OS,
   language, and the page the visitor came from.
   What it deliberately does NOT include: the visitor's IP address, or
   anything that names them — the privacy page promises no persistent
   profile, and an IP in a mailbox forever would break that promise.

   Location, browser and language come from request headers set by the
   platform/browser on the server side — the page can't forge them; the
   only things it supplies are the version and its own referrer, both
   validated below. This counts CLICKS on the button, not completed
   downloads (GitHub's own per-file download count is the exact figure).

   Abuse: this route sends a real email per call, so it is tightly
   limited (3 per visitor per 10 minutes, 60 per hour overall). ════════ */

const RATE_POLICY = { perIp: [{ max: 3, windowMs: 10 * 60_000 }], global: windows.perHour(60) };
const MAX_BODY_BYTES = 2 * 1024;
const VERSION_RE = /^\d+\.\d+\.\d+$/;
const PLATFORM_LABEL: Record<string, string> = { windows: "Windows", mac: "Mac" };

function describeClient(ua: string): string {
  const os = /Windows NT 10\.0/.test(ua)
    ? "Windows 10/11"
    : /Windows NT/.test(ua)
      ? "Windows (older)"
      : /Android/.test(ua)
        ? "Android"
        : /iPhone|iPad|iPod/.test(ua)
          ? "iOS"
          : /Mac OS X|Macintosh/.test(ua)
            ? "macOS"
            : /Linux|X11/.test(ua)
              ? "Linux"
              : "Unknown OS";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Chrome\/|CriOS\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : "Unknown browser";
  return `${browser} on ${os}`;
}

function countryName(code: string | null): string | null {
  if (!code || !/^[A-Z]{2}$/.test(code)) return null;
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

function decodeHeader(value: string | null): string | null {
  if (!value) return null;
  try {
    return decodeURIComponent(value).slice(0, 80);
  } catch {
    return value.slice(0, 80);
  }
}

/* Origin + path only — query strings and fragments can carry tokens. */
function cleanReferrer(value: unknown): string | null {
  if (typeof value !== "string" || !value || value.length > 500) return null;
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return `${u.origin}${u.pathname}`.slice(0, 200);
  } catch {
    return null;
  }
}

function row(label: string, value: string | null): string {
  return `<tr>
    <td style="padding:9px 0;width:150px;font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:#7A8090;vertical-align:top;">${escapeHtml(label)}</td>
    <td style="padding:9px 0;font-size:14px;color:#F3F5F9;">${value ? escapeHtml(value) : '<span style="color:#545A69;">not available</span>'}</td>
  </tr>`;
}

export async function POST(req: NextRequest) {
  const limited = checkRateLimit("download-notify", req, RATE_POLICY);
  if (!limited.ok) return tooManyRequests(limited.retryAfterSec, { ok: false });

  const parsed = await readJsonBody(req, MAX_BODY_BYTES);
  if (!parsed.ok) return NextResponse.json({ ok: false }, { status: parsed.status });

  const version = typeof parsed.body.version === "string" ? parsed.body.version : "";
  if (!VERSION_RE.test(version)) return NextResponse.json({ ok: false }, { status: 400 });

  const platformKey = typeof parsed.body.platform === "string" ? parsed.body.platform : "";
  const platformLabel = PLATFORM_LABEL[platformKey] ?? "Unknown platform";

  // Site analytics (lib/visit.ts, /privacy): the click counts as a download on the admin console's Analytics page,
  // whether or not the email below is configured. After the response, so the visitor never waits for it.
  {
    const { allowed } = analyticsChoice(req.cookies, req.headers.get("x-vercel-ip-country"));
    const vid = allowed ? (req.cookies.get(VID_COOKIE)?.value || "") : "";
    const ip = req.headers.get("x-real-ip")?.trim() || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "";
    const headers = new Headers(req.headers);
    after(() => sendVisit(headers, ip, { kind: "download", path: "/download", platform: platformKey.slice(0, 12), vid }));
  }

  if (!isMailConfigured()) return NextResponse.json({ ok: true, sent: false });

  const h = req.headers;
  const country = countryName(h.get("x-vercel-ip-country"));
  const region = decodeHeader(h.get("x-vercel-ip-country-region"));
  const city = decodeHeader(h.get("x-vercel-ip-city"));
  const location = [city, region, country].filter(Boolean).join(", ") || null;
  const timezone = decodeHeader(h.get("x-vercel-ip-timezone"));
  const client = describeClient(h.get("user-agent") ?? "");
  const language = h.get("accept-language")?.split(",")[0]?.trim().slice(0, 20) || null;
  const referrer = cleanReferrer(parsed.body.referrer);
  const source = parsed.body.source === "live" ? "GitHub API (live)" : "fallback values";

  const now = new Date();
  const ist = now.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><title>Kryex Code download</title></head>
<body style="margin:0;padding:0;background:#06070A;font-family:Inter,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#06070A;padding:40px 20px;">
    <tr><td align="center">
      <table width="520" cellpadding="0" cellspacing="0" style="background:#0F1116;border-radius:14px;overflow:hidden;">
        <tr><td style="padding:22px 32px;border-bottom:1px solid #1A1D25;">
          <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#2E90FF;">Download</p>
          <h1 style="margin:6px 0 0;font-size:18px;font-weight:700;color:#F3F5F9;">Someone clicked Download for ${escapeHtml(platformLabel)}</h1>
        </td></tr>
        <tr><td style="padding:20px 32px 8px;">
          <table width="100%" cellpadding="0" cellspacing="0">
            ${row("Platform", platformLabel)}
            ${row("Version", `v${version}`)}
            ${row("Time", `${ist} IST · ${now.toISOString()}`)}
            ${row("Location (approx.)", location)}
            ${row("Their timezone", timezone)}
            ${row("Browser / OS", client)}
            ${row("Language", language)}
            ${row("Came from", referrer)}
            ${row("Release data", source)}
          </table>
        </td></tr>
        <tr><td style="padding:8px 32px 24px;">
          <p style="margin:0;font-size:11.5px;line-height:1.6;color:#545A69;">This is a click on the download button, not a confirmed download — GitHub's own per-file download count is the exact figure. No IP address or personal details are included.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  const text = [
    `Someone clicked Download for ${platformLabel}`,
    `Platform: ${platformLabel}`,
    `Version: v${version}`,
    `Time: ${ist} IST (${now.toISOString()})`,
    `Location (approx.): ${location ?? "not available"}`,
    `Their timezone: ${timezone ?? "not available"}`,
    `Browser / OS: ${client}`,
    `Language: ${language ?? "not available"}`,
    `Came from: ${referrer ?? "not available"}`,
    `Release data: ${source}`,
  ].join("\n");

  const transport = makeTransporter();
  try {
    await transport.sendMail({
      from: MAIL_FROM,
      to: MAIL_ADDRESS,
      subject: `Kryex Code download (${platformLabel}) — v${version}${country ? ` (${country})` : ""}`,
      html,
      text,
    });
  } catch (err) {
    logError("download-notify: email failed", err);
    return NextResponse.json({ ok: false }, { status: 502 });
  } finally {
    transport.close();
  }

  return NextResponse.json({ ok: true });
}
